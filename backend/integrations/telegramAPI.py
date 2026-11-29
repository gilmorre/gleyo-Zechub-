from flask import Blueprint, request, jsonify
from flask_login import current_user, login_required

from datetime import datetime
import hmac
import hashlib
import os
import time

from backend.utils.instance import db
from backend.models.models import Users
from backend.auth.usertelegram import UserTelegram
from backend.utils.utils import csrf


telegram_bp = Blueprint("telegram", __name__, url_prefix="/telegram")
bot_token = os.getenv("TELEGRAM_BOT_TOKEN")

AUTH_MAX_AGE_SECONDS = 86400  # reject Telegram payloads older than 24h


def verify_telegram_auth(data: dict, bot_token: str) -> bool:
    if not data or not bot_token:
        return False

    check_hash = data.get("hash")
    if not check_hash:
        return False

    # do not mutate the original payload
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

    return hmac.compare_digest(computed_hash, str(check_hash))


@telegram_bp.route("/connect", methods=["POST"])
@csrf.exempt
def telegram_connect():
    # return JSON (not a redirect/HTML page) so the callback page can read it
    if not current_user.is_authenticated:
        return jsonify({"error": "Please log in to connect Telegram."}), 401

    data = request.get_json(silent=True)
    if not verify_telegram_auth(data, bot_token):
        return jsonify({"error": "Invalid Telegram auth"}), 403

    # freshness check (stops replay of an old valid payload)
    try:
        auth_ts = int(data.get("auth_date", 0))
    except (TypeError, ValueError):
        return jsonify({"error": "Invalid Telegram auth"}), 403

    if auth_ts <= 0 or (time.time() - auth_ts) > AUTH_MAX_AGE_SECONDS:
        return jsonify({"error": "Telegram login expired. Please try again."}), 403

    auth_date = datetime.utcfromtimestamp(auth_ts)

    telegram_user_id = str(data.get("id"))
    tusername = data.get("username")
    phone_number = data.get("phone_number")

    # look at ANY row for this telegram id (connected or disconnected)
    existing = (
        UserTelegram.query
        .filter_by(telegram_user_id=telegram_user_id)
        .order_by(UserTelegram.timestamp.desc())
        .first()
    )

    # block only if it is actively linked to someone else
    if (
        existing
        and existing.action == "connected"
        and existing.user_id != current_user.id
    ):
        return jsonify({
            "error": "This Telegram account is already linked to another user"
        }), 400

    if not existing:
        user_telegram = UserTelegram(
            user_id=current_user.id,
            telegram_user_id=telegram_user_id,
            tusername=tusername,
            phone_number=phone_number,
            action="connected",
            photo_url=data.get("photo_url"),
            auth_date=auth_date,
            hash=data.get("hash"),
            timestamp=datetime.utcnow(),
        )
        db.session.add(user_telegram)
    else:
        user_telegram = existing
        user_telegram.user_id = current_user.id
        user_telegram.action = "connected"
        user_telegram.tusername = tusername
        user_telegram.phone_number = phone_number
        user_telegram.auth_date = auth_date
        user_telegram.photo_url = data.get("photo_url")
        user_telegram.hash = data.get("hash")
        user_telegram.timestamp = datetime.utcnow()

    db.session.commit()

    label = f"@{tusername}" if tusername else "account"
    return jsonify({"success": True, "message": f"Telegram {label} connected"})


@telegram_bp.route("/disconnect", methods=["GET"])
@login_required
def telegram_disconnect():
    # only ever disconnect the CURRENT user's currently-connected record
    user_telegram = (
        UserTelegram.query.filter_by(user_id=current_user.id, action="connected")
        .order_by(UserTelegram.timestamp.desc())
        .first()
    )

    if not user_telegram:
        return jsonify({
            "success": False,
            "message": "No connected Telegram account found"
        }), 404

    user_telegram.action = "disconnected"
    user_telegram.timestamp = datetime.utcnow()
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