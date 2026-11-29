"""
Convert (ZEC -> local bank / mobile money) routes.

Register in your app factory:
    from convert_bp import convert_bp, csrf_exempt_convert
    app.register_blueprint(convert_bp)
    csrf_exempt_convert(csrf)          # only the provider webhook is exempt

Env:
    PAYSTACK_SECRET_KEY=sk_live_...

NOTE: Paystack's /bank/resolve only works with a LIVE secret key (sk_live_...).
With sk_test_ keys, account-name lookup fails; this file then falls back to
"name check unavailable" so you can still test the rest of the flow.
"""
import hashlib
import hmac
import os
import re
import time
import uuid
from datetime import datetime
from decimal import Decimal, ROUND_DOWN

import requests
from flask import Blueprint, current_app, jsonify, request, session
from flask_login import current_user, login_required

from backend.models.models import Users
from backend.utils.instance import db


convert_bp = Blueprint("convert", __name__)

# ═══════════════════════════════════════════════════════════
# ADAPT THESE: the only parts that depend on your app
# ═══════════════════════════════════════════════════════════

# Name of the column on your Users model that holds the ZEC balance
# (the same value the page shows as `zec_balance`). CHANGE IF DIFFERENT.
BALANCE_ATTR = "zec_balance"

_price_cache = {"exp": 0, "val": None}


def get_zec_price_usd() -> Decimal:
    """
    ZEC price in USD, cached 30s.
    Self-contained (CoinGecko). If you already have a server-side function
    behind /api/zec-price, replace the body with:
        return Decimal(str(your_function()))
    """
    now = time.time()
    if _price_cache["val"] is not None and _price_cache["exp"] > now:
        return _price_cache["val"]
    r = requests.get(
        "https://api.coingecko.com/api/v3/simple/price",
        params={"ids": "zcash", "vs_currencies": "usd"},
        timeout=8,
    )
    r.raise_for_status()
    val = Decimal(str(r.json()["zcash"]["usd"]))
    if val <= 0:
        raise ValueError("bad ZEC price")
    _price_cache.update(exp=now + 30, val=val)
    return val


_fx_cache = {}   # currency -> (expires_ts, Decimal)


def get_usd_fx(currency: str) -> Decimal:
    """Local currency units per 1 USD (NGN, GHS, IDR, XOF). Cached ~60s."""
    hit = _fx_cache.get(currency)
    if hit and hit[0] > time.time():
        return hit[1]
    r = requests.get("https://open.er-api.com/v6/latest/USD", timeout=8)
    r.raise_for_status()
    val = Decimal(str(r.json()["rates"][currency]))
    if val <= 0:
        raise ValueError("bad fx rate")
    _fx_cache[currency] = (time.time() + 60, val)
    return val


def lock_user(user_id):
    """Return the user row locked FOR UPDATE."""
    return Users.query.filter_by(id=user_id).with_for_update().first()


def get_zec_balance(user) -> Decimal:
    return Decimal(str(getattr(user, BALANCE_ATTR) or 0))


def debit_zec(user, amount: Decimal) -> None:
    setattr(user, BALANCE_ATTR, get_zec_balance(user) - amount)


def credit_zec(user, amount: Decimal) -> None:
    setattr(user, BALANCE_ATTR, get_zec_balance(user) + amount)


# ═══════════════════════════════════════════════════════════
# Config
# ═══════════════════════════════════════════════════════════

CV_FEE = Decimal("0.03")
ZEC_MIN = Decimal("0.0007")
RATE_TOLERANCE = Decimal("0.01")      # 1% drift allowed between what the user saw and now
TOTP_WINDOW_SECONDS = 120             # how fresh the 2FA check must be

COUNTRIES = {
    "NG": {"currency": "NGN", "dp": 2, "paystack_country": "nigeria"},
    "GH": {"currency": "GHS", "dp": 2, "paystack_country": "ghana"},
    "ID": {"currency": "IDR", "dp": 0, "paystack_country": None},   # needs another provider
    "TG": {"currency": "XOF", "dp": 0, "paystack_country": None},   # needs another provider
}

# server-side copy of the client's account-number rules
ACCT_RULES = {
    "NG": {"bank": r"^\d{10}$",       "mobile_money": r"^\d{10}$"},
    "GH": {"bank": r"^\d{10,16}$",    "mobile_money": r"^0\d{9}$"},
    "ID": {"bank": r"^\d{8,16}$",     "mobile_money": r"^0?8\d{8,12}$"},
    "TG": {"bank": r"^\d{10,24}$",    "mobile_money": r"^\d{8}$"},
}

PAYSTACK = "https://api.paystack.co"


# ═══════════════════════════════════════════════════════════
# Model
# ═══════════════════════════════════════════════════════════

class ConvertOrder(db.Model):
    __tablename__ = "convert_orders"

    id             = db.Column(db.Integer, primary_key=True)
    user_id        = db.Column(db.Integer, nullable=False, index=True)
    reference      = db.Column(db.String(64), unique=True, nullable=False)
    country        = db.Column(db.String(2), nullable=False)
    currency       = db.Column(db.String(3), nullable=False)
    bank_code      = db.Column(db.String(32), nullable=False)
    bank_name      = db.Column(db.String(120), nullable=False)
    bank_type      = db.Column(db.String(20), nullable=False)
    account_number = db.Column(db.String(32), nullable=False)
    account_name   = db.Column(db.String(160))
    zec_amount     = db.Column(db.Numeric(18, 8), nullable=False)
    fee_zec        = db.Column(db.Numeric(18, 8), nullable=False)
    rate           = db.Column(db.Numeric(24, 8), nullable=False)   # local per 1 ZEC
    payout_amount  = db.Column(db.Numeric(24, 2), nullable=False)   # in major units
    status         = db.Column(db.String(20), default="pending", nullable=False)  # pending|processing|paid|failed
    provider_ref   = db.Column(db.String(64))
    failure_reason = db.Column(db.String(255))
    created_at     = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at     = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


# ═══════════════════════════════════════════════════════════
# Helpers
# ═══════════════════════════════════════════════════════════

def _headers():
    return {"Authorization": f"Bearer {os.environ['PAYSTACK_SECRET_KEY']}"}


def _err(msg, code=400, **extra):
    return jsonify({"error": msg, **extra}), code


def _floor(value: Decimal, dp: int) -> Decimal:
    return value.quantize(Decimal(1).scaleb(-dp), rounding=ROUND_DOWN)


def _rate(currency: str) -> Decimal:
    """Local currency per 1 ZEC."""
    return get_zec_price_usd() * get_usd_fx(currency)


_banks_cache = {}   # country -> (expires_ts, [banks])


def _load_banks(country: str):
    cfg = COUNTRIES.get(country)
    if not cfg or not cfg["paystack_country"]:
        return None
    hit = _banks_cache.get(country)
    if hit and hit[0] > time.time():
        return hit[1]

    banks, cursor = [], None
    while True:
        params = {"country": cfg["paystack_country"], "perPage": 100}
        if cursor:
            params["next"] = cursor
        r = requests.get(f"{PAYSTACK}/bank", headers=_headers(), params=params, timeout=10)
        r.raise_for_status()
        body = r.json()
        for b in body.get("data", []):
            if b.get("active") is False or b.get("is_deleted"):
                continue
            banks.append({
                "code": b["code"],
                "name": b["name"],
                "type": "mobile_money" if b.get("type") == "mobile_money" else "bank",
                "paystack_type": b.get("type"),      # nuban | ghipss | mobile_money
            })
        cursor = (body.get("meta") or {}).get("next")
        if not cursor:
            break

    banks.sort(key=lambda b: b["name"].lower())
    _banks_cache[country] = (time.time() + 6 * 3600, banks)
    return banks


def _find_bank(country, code):
    for b in _load_banks(country) or []:
        if b["code"] == code:
            return b
    return None


def _acct_ok(country, bank_type, acct):
    pattern = ACCT_RULES[country]["mobile_money" if bank_type == "mobile_money" else "bank"]
    return bool(re.match(pattern, acct or ""))


def _can_resolve(country, bank):
    """Paystack name lookup only works for Nigerian NUBAN bank accounts."""
    return country == "NG" and bank["type"] != "mobile_money"


def _resolve_name(code, acct):
    """
    Ask Paystack for the account holder name.
    Returns (state, name_or_message):
      "ok"          -> name resolved
      "not_found"   -> Paystack says the account does not exist
      "unavailable" -> provider/config problem (test key, feature not enabled,
                       rate limit, network). Name check can't be done right now.
    """
    try:
        r = requests.get(
            f"{PAYSTACK}/bank/resolve",
            headers=_headers(),
            params={"account_number": acct, "bank_code": code},
            timeout=10,
        )
        body = r.json()
    except Exception:
        current_app.logger.exception("paystack resolve request failed")
        return "unavailable", "Could not reach provider"

    current_app.logger.warning(
        "paystack resolve: http=%s bank=%s acct=****%s body=%s",
        r.status_code, code, acct[-4:], body,
    )

    if r.status_code == 200 and body.get("status"):
        return "ok", body["data"]["account_name"]

    msg = (body.get("message") or "").strip()
    low = msg.lower()

    # config / provider problems (NOT a bad account)
    if (
        r.status_code in (401, 403, 429)
        or r.status_code >= 500
        or "test mode" in low
        or "not enabled" in low
        or "invalid key" in low
        or "rate limit" in low
        or "too many" in low
    ):
        return "unavailable", msg or "Provider unavailable"

    return "not_found", msg or "Account not found — check the number and bank"


# ═══════════════════════════════════════════════════════════
# 1) Banks
# ═══════════════════════════════════════════════════════════

@convert_bp.route("/api/wallet/zec/convert/banks", methods=["GET"])
@login_required
def convert_banks():
    country = (request.args.get("country") or "").upper()
    if country not in COUNTRIES:
        return _err("Unsupported country")
    try:
        banks = _load_banks(country)
    except Exception:
        current_app.logger.exception("convert banks failed")
        return _err("Could not load banks", 502)
    if banks is None:
        return _err(f"Payouts to {country} are not available yet", 503)
    # strip internal field
    return jsonify({"banks": [{k: b[k] for k in ("code", "name", "type")} for b in banks]})


# ═══════════════════════════════════════════════════════════
# 2) Rate
# ═══════════════════════════════════════════════════════════

@convert_bp.route("/api/wallet/zec/convert/rate", methods=["GET"])
@login_required
def convert_rate():
    currency = (request.args.get("currency") or "").upper()
    if currency not in {c["currency"] for c in COUNTRIES.values()}:
        return _err("Unsupported currency")
    try:
        return jsonify({"rate": float(_rate(currency)), "currency": currency})
    except Exception:
        current_app.logger.exception("convert rate failed")
        return _err("Rate unavailable", 502)


# ═══════════════════════════════════════════════════════════
# 3) Resolve account name
# ═══════════════════════════════════════════════════════════

@convert_bp.route("/api/wallet/zec/convert/resolve-account", methods=["POST"])
@login_required
def convert_resolve_account():
    data = request.get_json(silent=True) or {}
    country = (data.get("country") or "").upper()
    code = str(data.get("bank_code") or "")
    acct = re.sub(r"\D", "", str(data.get("account_number") or ""))

    if country not in COUNTRIES:
        return _err("Unsupported country")

    bank = _find_bank(country, code)
    if not bank:
        return _err("Unknown bank")
    if not _acct_ok(country, bank["type"], acct):
        return _err("Invalid account number format")

    # Paystack only resolves Nigerian bank accounts reliably.
    # Everything else: tell the UI it can't verify the name, and let the user continue.
    if not _can_resolve(country, bank):
        return jsonify({"valid": False, "unsupported": True})

    state, value = _resolve_name(code, acct)
    if state == "ok":
        return jsonify({"valid": True, "account_name": value})
    if state == "unavailable":
        # provider/config problem: let the UI continue with a warning
        return jsonify({"valid": False, "unsupported": True})
    return jsonify({"valid": False, "error": value}), 404


# ═══════════════════════════════════════════════════════════
# 4) Create conversion
# ═══════════════════════════════════════════════════════════

@convert_bp.route("/api/wallet/zec/convert/create", methods=["POST"])
@login_required
def convert_create():
    data = request.get_json(silent=True) or {}

    # 2FA must have been verified recently (your /api/verify-totp success path
    # MUST do: session["totp_ok_at"] = time.time())
    if time.time() - float(session.get("totp_ok_at", 0)) > TOTP_WINDOW_SECONDS:
        return _err("2FA verification required", 403, code="2fa_required")

    country = (data.get("country") or "").upper()
    code = str(data.get("bank_code") or "")
    acct = re.sub(r"\D", "", str(data.get("account_number") or ""))
    try:
        amount = Decimal(str(data.get("amount"))).quantize(Decimal("0.00000001"), rounding=ROUND_DOWN)
        client_rate = Decimal(str(data.get("rate")))
    except Exception:
        return _err("Invalid amount")

    cfg = COUNTRIES.get(country)
    if not cfg:
        return _err("Unsupported country")
    if data.get("currency") and data["currency"].upper() != cfg["currency"]:
        return _err("Currency does not match country")
    if amount < ZEC_MIN:
        return _err(f"Minimum is {ZEC_MIN} ZEC")

    bank = _find_bank(country, code)
    if not bank:
        return _err("Unknown bank")
    if not _acct_ok(country, bank["type"], acct):
        return _err("Invalid account number format")

    # Don't trust the account name the browser sends: re-resolve server-side where possible.
    account_name = None
    if _can_resolve(country, bank):
        state, value = _resolve_name(code, acct)
        if state == "ok":
            account_name = value
        elif state == "not_found":
            return _err(value or "Account not found — check the number and bank")
        # "unavailable": proceed without a verified name

    # the server's own rate always wins; the client's is only a drift check
    try:
        rate = _rate(cfg["currency"])
    except Exception:
        current_app.logger.exception("rate failed in create")
        return _err("Rate unavailable, try again", 502)
    if client_rate <= 0 or abs(rate - client_rate) / client_rate > RATE_TOLERANCE:
        return _err("Rate changed", 409, rate=float(rate))

    fee = (amount * CV_FEE).quantize(Decimal("0.00000001"), rounding=ROUND_DOWN)
    net = amount - fee
    payout = _floor(net * rate, cfg["dp"])
    if payout <= 0:
        return _err("Amount too small after fees")

    # debit atomically: lock the row, re-check balance, write the order in the same transaction
    try:
        user = lock_user(current_user.id)
        if get_zec_balance(user) < amount:
            db.session.rollback()
            return _err("Insufficient balance")
        debit_zec(user, amount)

        order = ConvertOrder(
            user_id=user.id,
            reference=f"cv_{uuid.uuid4().hex[:24]}",
            country=country, currency=cfg["currency"],
            bank_code=code, bank_name=bank["name"], bank_type=bank["type"],
            account_number=acct,
            account_name=account_name,
            zec_amount=amount, fee_zec=fee, rate=rate, payout_amount=payout,
            status="pending",
        )
        db.session.add(order)
        db.session.commit()
    except Exception:
        db.session.rollback()
        current_app.logger.exception("convert create failed")
        return _err("Could not create conversion", 500)

    # one-time use: force a fresh 2FA code for the next cash-out
    session.pop("totp_ok_at", None)

    # kick off the payout. Move this into your job runner if you prefer.
    try:
        _start_payout(order.id)
    except Exception:
        current_app.logger.exception("payout start failed for %s", order.reference)
        # order stays 'pending'; your retry job / admin can pick it up

    return jsonify({"ok": True, "reference": order.reference, "status": order.status})


# ═══════════════════════════════════════════════════════════
# Payout (Paystack transfer) + refund on failure
# ═══════════════════════════════════════════════════════════

def _start_payout(order_id):
    order = ConvertOrder.query.get(order_id)
    if not order or order.status != "pending":
        return
    bank = _find_bank(order.country, order.bank_code)
    if not bank:
        return _fail_and_refund(order, "Bank no longer available")

    rec = requests.post(
        f"{PAYSTACK}/transferrecipient",
        headers=_headers(),
        json={
            "type": bank.get("paystack_type") or "nuban",
            "name": order.account_name or "RewardsPay user",
            "account_number": order.account_number,
            "bank_code": order.bank_code,
            "currency": order.currency,
        },
        timeout=15,
    ).json()
    if not rec.get("status"):
        return _fail_and_refund(order, rec.get("message", "Recipient rejected"))

    tr = requests.post(
        f"{PAYSTACK}/transfer",
        headers=_headers(),
        json={
            "source": "balance",
            "amount": int(order.payout_amount * 100),     # kobo / pesewas
            "recipient": rec["data"]["recipient_code"],
            "reference": order.reference,                 # doubles as idempotency key
            "reason": "RewardsPay conversion",
        },
        timeout=15,
    ).json()
    if not tr.get("status"):
        return _fail_and_refund(order, tr.get("message", "Transfer rejected"))

    order.status = "processing"
    order.provider_ref = tr["data"].get("transfer_code")
    db.session.commit()


def _fail_and_refund(order, reason):
    """Idempotent: only refunds once, only if not already failed/paid."""
    if order.status in ("failed", "paid"):
        return
    user = lock_user(order.user_id)
    credit_zec(user, Decimal(order.zec_amount))
    order.status = "failed"
    order.failure_reason = (reason or "")[:255]
    db.session.commit()


# ═══════════════════════════════════════════════════════════
# Webhook: Paystack tells us the final transfer result
# ═══════════════════════════════════════════════════════════

@convert_bp.route("/api/webhooks/paystack/convert", methods=["POST"])
def convert_webhook():
    raw = request.get_data()
    sig = request.headers.get("x-paystack-signature", "")
    expected = hmac.new(os.environ["PAYSTACK_SECRET_KEY"].encode(), raw, hashlib.sha512).hexdigest()
    if not hmac.compare_digest(sig, expected):
        return "", 401

    event = request.get_json(silent=True) or {}
    ref = (event.get("data") or {}).get("reference")
    order = ConvertOrder.query.filter_by(reference=ref).first() if ref else None
    if not order:
        return "", 200

    kind = event.get("event")
    if kind == "transfer.success" and order.status in ("pending", "processing"):
        order.status = "paid"
        db.session.commit()
    elif kind in ("transfer.failed", "transfer.reversed"):
        _fail_and_refund(order, (event["data"].get("reason") or kind))
    return "", 200


def csrf_exempt_convert(csrf):
    """Call once with your CSRFProtect instance; the webhook has no CSRF token."""
    csrf.exempt(convert_webhook)