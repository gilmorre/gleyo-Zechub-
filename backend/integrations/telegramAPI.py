from flask import Blueprint, request, jsonify
from flask_login import current_user, login_required

from datetime import datetime
import hmac
import hashlib
import os

from backend.utils.instance import db
from backend.models.models import Users
from backend.auth.usertelegram import UserTelegram
from backend.utils.utils import csrf


telegram_bp = Blueprint("telegram", __name__, url_prefix="/telegram")
bot_token = os.getenv("TELEGRAM_BOT_TOKEN")


def verify_telegram_auth(data: dict, bot_token: str) -> bool:
    if not data or not bot_token:
        return False

    check_hash = data.get("hash")
    if not check_hash:
        return False

    # 🔥 DO NOT mutate original
    data_for_check = {
        k: str(v)
        for k, v in data.items()
        if k != "hash" and v is not None
    }

    data_check_string = "\n".join(
        f"{k}={v}" for k, v in sorted(data_for_check.items())
    )

    secret_key = hashlib.sha256(bot_token.encode()).digest()

    computed_hash = hmac.new(
        secret_key,
        data_check_string.encode(),
        hashlib.sha256
    ).hexdigest()

    return computed_hash == check_hash


@telegram_bp.route("/connect", methods=["POST"])
@csrf.exempt
def telegram_connect():
    data = request.get_json()
    if not verify_telegram_auth(data, bot_token):
        return jsonify({"error": "Invalid Telegram auth"}), 403

    telegram_user_id = str(data.get("id"))
    tusername = data.get("username")
    phone_number = data.get("phone_number")
    auth_date = datetime.fromtimestamp(int(data.get("auth_date", 0)))

    user_telegram = UserTelegram.query.filter_by(
        telegram_user_id=telegram_user_id,
        action="connected"
    ).first()
    if user_telegram and user_telegram.user_id != current_user.id:
        return jsonify({
            "error": "This Telegram account is already linked to another user"
        }), 400
    if not user_telegram:
        user_telegram = UserTelegram(
            user_id=current_user.id,
            telegram_user_id=str(telegram_user_id),
            tusername=tusername,
            phone_number=None,
            action="connected",
            photo_url=data.get("photo_url"),
            auth_date=auth_date,
            hash=data.get("hash")
        )
        db.session.add(user_telegram)
    else:
        user_telegram.user_id = current_user.id
        user_telegram.action = "connected"
        user_telegram.tusername = tusername
        user_telegram.phone_number = phone_number
        user_telegram.auth_date = auth_date
        user_telegram.photo_url = data.get("photo_url")
        user_telegram.hash = data.get("hash")

    db.session.commit()
    return jsonify({"success": True, "message": f"Telegram {tusername} connected"})


@telegram_bp.route("/disconnect", methods=["GET"])
@login_required
def telegram_disconnect():
    # Only ever disconnect the CURRENT user's currently-connected record.
    # Previously this took user_id from the URL (no auth check — anyone
    # could disconnect anyone else's Telegram) and used .first() with no
    # order_by, which could grab a stale already-disconnected row instead
    # of the real active one, making disconnect silently do nothing.
    user_telegram = (
        UserTelegram.query.filter_by(user_id=current_user.id, action="connected")
        .order_by(UserTelegram.timestamp.desc())
        .first()
    )

    if not user_telegram:
        return jsonify({"error": "No connected Telegram account found"}), 404

    user_telegram.action = "disconnected"
    db.session.commit()
    return jsonify({
        "success": True,
        "message": f"Telegram {user_telegram.tusername} disconnected"
    })

@telegram_bp.route("/callback")
def telegram_callback():
    return """
        <script>
            (function () {
                const FALLBACK = "/settings/linked-accounts";

                function getNext() {
                    let next = null;
                    try {
                        next = sessionStorage.getItem("tg_next");
                        sessionStorage.removeItem("tg_next");
                    } catch (_) {}

                    // same-site relative paths only (prevents open redirect)
                    if (!next || !next.startsWith("/") || next.startsWith("//")) {
                        next = FALLBACK;
                    }
                    return next;
                }

                function finish(ok, message) {
                    const next = getNext();

                    // tell the destination page what happened
                    try {
                        sessionStorage.setItem(
                            "tg_result",
                            JSON.stringify({ ok: ok, message: message || "" })
                        );
                    } catch (_) {}

                    window.location.replace(next);
                }

                function decodeBase64Url(str) {
                    str = str.replace(/-/g, "+").replace(/_/g, "/");
                    const pad = str.length % 4;
                    if (pad) str += "=".repeat(4 - pad);
                    return atob(str);
                }

                const hash = window.location.hash.substring(1);
                let data;

                try {
                    if (hash.startsWith("tgAuthResult=")) {
                        const raw = hash.replace("tgAuthResult=", "");
                        data = JSON.parse(decodeBase64Url(raw));
                    } else {
                        const params = new URLSearchParams(hash);
                        data = {};
                        for (const [key, value] of params.entries()) {
                            data[key] = value;
                        }
                    }
                } catch (e) {
                    console.error("DECODE FAILED", e);
                    finish(false, "Telegram response could not be read.");
                    return;
                }

                // nothing to connect (user cancelled / empty hash)
                if (!data || !data.hash) {
                    finish(false, "Telegram connection was cancelled.");
                    return;
                }

                fetch("/telegram/connect", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    credentials: "include",
                    body: JSON.stringify(data)
                })
                .then(async (res) => {
                    let result = {};
                    try { result = await res.json(); } catch (_) {}

                    if (res.ok) {
                        finish(true, result.message || "Telegram connected.");
                    } else {
                        finish(false, result.error || "Telegram connect failed.");
                    }
                })
                .catch((err) => {
                    console.error(err);
                    finish(false, "Something went wrong. Please try again.");
                });
            })();
        </script>
    """