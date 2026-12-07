import hashlib
import hmac
import os
import queue
import re
import threading
import time
import uuid
from datetime import datetime, timedelta
from decimal import Decimal, ROUND_DOWN
from backend.utils.utils import csrf
import requests
from flask import Blueprint, current_app, jsonify, request, session
from flask_login import current_user, login_required

from backend.models.models import UserBalance
from backend.utils.instance import db
from backend.utils.nozy_client import _nozy_sync, _nozy_send
from backend.utils.ws_notify import notify_tx_update
from functools import wraps


def convert_available(user_id) -> bool:
    from app import get_user_country_code
    code = get_user_country_code(user_id)
    return bool(code) and code.upper() in COUNTRIES


def country_gate(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        if not convert_available(current_user.id):
            return _err("Convert isn't available in your country yet", 403,
                        code="country_restricted")
        return fn(*args, **kwargs)
    return wrapper


convert_bp = Blueprint("convert", __name__)


class SendError(Exception):
    pass


def send_zec_to_paj(address: str, amount: Decimal) -> str:
    synced, err = _nozy_sync()
    if not synced:
        raise SendError(err or "wallet sync failed")

    for attempt in range(12):
        txid, err = _nozy_send(address, amount)
        if not err:
            return txid
        if "already in progress" in err:
            time.sleep(10)
            continue
        if err.startswith("Nozy API error"):
            raise SendError(err)
        raise RuntimeError(err)
    raise SendError("Treasury wallet busy, try again")


_price_cache = {"exp": 0, "val": None}


def get_zec_price_usd() -> Decimal:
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


def lock_user(user_id):
    return UserBalance.query.filter_by(user_id=user_id).with_for_update().first()


def get_zec_balance(row) -> Decimal:
    return Decimal(str(row.balance or 0))


def debit_zec(row, amount: Decimal) -> None:
    row.balance = get_zec_balance(row) - amount


def credit_zec(row, amount: Decimal) -> None:
    row.balance = get_zec_balance(row) + amount


CV_FEE = Decimal("0.03")
ZEC_MIN = Decimal("0.0007")
RATE_TOLERANCE = Decimal("0.01")
TOTP_WINDOW_SECONDS = 120

PAJ = "https://api.paj.cash/pub/v2"
PAJ_CHAIN = "ZCASH"
PAJ_WEBHOOK_TOLERANCE = 300

# --- reconciliation (polling) settings ---
RECONCILE_INTERVAL = int(os.environ.get("CONVERT_RECONCILE_INTERVAL", "30"))
RECONCILE_MIN_AGE_SECONDS = 20          # don't poll an order the instant it is funded
# Verified working: GET /transaction/{id}. {id} is replaced with order.provider_ref
PAJ_ORDER_STATUS_PATH = os.environ.get("PAJ_ORDER_STATUS_PATH", "/transaction/{id}")
# PAJ statuses seen: INIT (nothing received yet), PROCESSING, COMPLETED
PAJ_DONE_STATES = {"COMPLETED"}
PAJ_ERROR_STATES = {"ERROR"}

COUNTRIES = {
    "NG": {"currency": "NGN", "dp": 2},
}

ACCT_RULES = {
    "NG": {"bank": r"^\d{10}$", "mobile_money": r"^\d{10}$"},
}


class ConvertOrder(db.Model):
    __tablename__ = "convert_orders"

    id              = db.Column(db.Integer, primary_key=True)
    user_id         = db.Column(db.Integer, nullable=False, index=True)
    reference       = db.Column(db.String(64), unique=True, nullable=False)
    country         = db.Column(db.String(2), nullable=False)
    currency        = db.Column(db.String(3), nullable=False)
    bank_code       = db.Column(db.String(32), nullable=False)
    bank_name       = db.Column(db.String(120), nullable=False)
    bank_type       = db.Column(db.String(20), nullable=False)
    account_number  = db.Column(db.String(32), nullable=False)
    account_name    = db.Column(db.String(160))
    zec_amount      = db.Column(db.Numeric(18, 8), nullable=False)
    fee_zec         = db.Column(db.Numeric(18, 8), nullable=False)
    rate            = db.Column(db.Numeric(24, 8), nullable=False)
    payout_amount   = db.Column(db.Numeric(24, 2), nullable=False)
    status          = db.Column(db.String(20), default="pending", nullable=False)
    provider_ref    = db.Column(db.String(64))
    deposit_address = db.Column(db.String(128))
    funded_at       = db.Column(db.DateTime)
    failure_reason  = db.Column(db.String(255))
    created_at      = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at      = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class PajError(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status
        self.message = message


def _paj_headers():
    return {"x-api-key": os.environ["PAJ_API_KEY"], "Content-Type": "application/json"}


def _paj_message(body, fallback):
    if isinstance(body, dict):
        m = body.get("message")
        if isinstance(m, list):
            m = ", ".join(str(x) for x in m)
        if m:
            return str(m)
    return fallback


def _paj(method, path, timeout=15, **kw):
    r = requests.request(method, f"{PAJ}{path}", headers=_paj_headers(), timeout=timeout, **kw)
    try:
        body = r.json()
    except ValueError:
        body = None
    if r.status_code >= 400:
        raise PajError(r.status_code, _paj_message(body, f"PAJ error {r.status_code}"))
    return body


def _paj_offramp_call(payload):
    for attempt in range(3):
        try:
            return _paj("POST", "/offramp", timeout=30, json=payload)
        except requests.exceptions.ConnectionError as e:
            if "Failed to resolve" in str(e) and attempt < 2:
                print(f"paj dns lookup failed, retrying ({attempt + 1}/2)")
                time.sleep(2)
                continue
            raise


def _err(msg, status=400, **extra):
    return jsonify({"error": msg, **extra}), status


def _floor(value: Decimal, dp: int) -> Decimal:
    return value.quantize(Decimal(1).scaleb(-dp), rounding=ROUND_DOWN)


_paj_rate_cache = {}


def _paj_offramp_rate(currency: str) -> Decimal:
    hit = _paj_rate_cache.get(currency)
    if hit and hit[0] > time.time():
        return hit[1]
    body = _paj("GET", "/rate", timeout=8, params={"currency": currency})
    val = Decimal(str(body["offRampRate"]["rate"]))
    if val <= 0:
        raise ValueError("bad PAJ rate")
    _paj_rate_cache[currency] = (time.time() + 60, val)
    return val


def _rate(currency: str) -> Decimal:
    return get_zec_price_usd() * _paj_offramp_rate(currency)


_banks_cache = {}


def _load_banks(country: str):
    if country not in COUNTRIES:
        return None
    hit = _banks_cache.get(country)
    if hit and hit[0] > time.time():
        return hit[1]

    data = _paj("GET", "/bank", timeout=12, params={"country": country})
    banks, seen = [], set()
    for b in data or []:
        code = str(b.get("code") or "").strip()
        name = str(b.get("name") or "").strip()
        if not code or not name or code in seen:
            continue
        seen.add(code)
        banks.append({"code": code, "name": name, "type": "bank", "logo": b.get("logo")})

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


_name_cache = {}
_NAME_TTL = 24 * 3600
_resolve_hits = {}
_resolve_lock = threading.Lock()
RESOLVE_PER_MINUTE = 20


def _resolve_allowed(user_id) -> bool:
    now = time.time()
    with _resolve_lock:
        hits = [t for t in _resolve_hits.get(user_id, []) if now - t < 60]
        if len(hits) >= RESOLVE_PER_MINUTE:
            _resolve_hits[user_id] = hits
            return False
        hits.append(now)
        _resolve_hits[user_id] = hits
        return True


def _resolve_name(code, acct):
    key = (code, acct)
    hit = _name_cache.get(key)
    if hit and hit[0] > time.time():
        return "ok", hit[1]

    try:
        body = _paj("POST", "/bank-account", timeout=25,
                    json={"bankCode": code, "accountNumber": acct})
    except PajError as e:
        current_app.logger.warning("paj bank-account: http=%s bank=%s acct=****%s msg=%s",
                                   e.status, code, acct[-4:], e.message)
        if e.status in (400, 404):
            return "not_found", "Account not found — check the number and bank"
        return "unavailable", "Provider unavailable"
    except Exception:
        current_app.logger.exception("paj bank-account request failed")
        return "unavailable", "Could not reach provider"

    name = str((body or {}).get("accountName") or "").strip()
    if not name:
        return "not_found", "Account not found — check the number and bank"

    if len(_name_cache) > 5000:
        _name_cache.clear()
    _name_cache[key] = (time.time() + _NAME_TTL, name)
    return "ok", name


@convert_bp.route("/api/wallet/zec/convert/banks", methods=["GET"])
@login_required
@country_gate
@csrf.exempt
def convert_banks():
    country = (request.args.get("country") or "NG").upper()
    cfg = COUNTRIES.get(country)
    if not cfg:
        return _err("Unsupported country")
    try:
        banks = _load_banks(country)
    except Exception:
        current_app.logger.exception("convert banks failed")
        return _err("Could not load banks", 502)

    resp = jsonify({
        "country": country,
        "currency": cfg["currency"],
        "banks": banks,
    })
    resp.headers["Cache-Control"] = "private, max-age=3600"
    return resp


@convert_bp.route("/api/wallet/zec/convert/rate", methods=["GET"])
@login_required
@csrf.exempt
def convert_rate():
    currency = (request.args.get("currency") or "").upper()
    if currency not in {c["currency"] for c in COUNTRIES.values()}:
        return _err("Unsupported currency")
    try:
        return jsonify({"rate": float(_rate(currency)), "currency": currency})
    except Exception:
        current_app.logger.exception("convert rate failed")
        return _err("Rate unavailable", 502)


@convert_bp.route("/api/wallet/zec/convert/resolve-account", methods=["POST"])
@login_required
def convert_resolve_account():
    data = request.get_json(silent=True) or {}
    country = (data.get("country") or "").upper()
    code = str(data.get("bank_code") or "")
    acct = re.sub(r"\D", "", str(data.get("account_number") or ""))

    if country not in COUNTRIES:
        return _err("Unsupported country")

    try:
        bank = _find_bank(country, code)
    except Exception:
        current_app.logger.exception("bank lookup failed")
        return _err("Could not load banks", 502)
    if not bank:
        return _err("Unknown bank")
    if not _acct_ok(country, bank["type"], acct):
        return _err("Invalid account number format")

    cached = _name_cache.get((code, acct))
    if not (cached and cached[0] > time.time()) and not _resolve_allowed(current_user.id):
        return _err("Too many lookups — wait a moment", 429)

    state, value = _resolve_name(code, acct)
    if state == "ok":
        return jsonify({"valid": True, "account_name": value})
    if state == "unavailable":
        return jsonify({"valid": False, "unsupported": True})
    return jsonify({"valid": False, "error": value}), 404


@convert_bp.route("/api/wallet/zec/convert/create", methods=["POST"])
@login_required
def convert_create():
    from app import is_demo_user

    data = request.get_json(silent=True) or {}

    if not is_demo_user(current_user) and \
       time.time() - float(session.get("totp_ok_at", 0)) > TOTP_WINDOW_SECONDS:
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
    if data.get("currency") and str(data["currency"]).upper() != cfg["currency"]:
        return _err("Currency does not match country")
    if amount < ZEC_MIN:
        return _err(f"Minimum is {ZEC_MIN} ZEC")

    try:
        bank = _find_bank(country, code)
    except Exception:
        current_app.logger.exception("bank lookup failed in create")
        return _err("Could not load banks", 502)
    if not bank:
        return _err("Unknown bank")
    if not _acct_ok(country, bank["type"], acct):
        return _err("Invalid account number format")

    account_name = None
    state, value = _resolve_name(code, acct)
    if state == "ok":
        account_name = value
    elif state == "not_found":
        return _err(value)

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

    try:
        user = lock_user(current_user.id)
        if not user:
            db.session.rollback()
            return _err("Balance record not found")
        if get_zec_balance(user) < amount:
            db.session.rollback()
            return _err("Insufficient balance")
        debit_zec(user, amount)

        order = ConvertOrder(
            user_id=user.user_id,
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

    session.pop("totp_ok_at", None)

    order_id, reference = order.id, order.reference

    enqueue_convert_payout(order_id)

    bal = UserBalance.query.filter_by(user_id=current_user.id).first()
    return jsonify({
        "ok": True,
        "reference": reference,
        "status": "pending",
        "new_balance": float(get_zec_balance(bal)) if bal else None,
    })


def _lock_order(order_id):
    return ConvertOrder.query.filter_by(id=order_id).with_for_update().first()


def _start_payout(order_id):
    order = _lock_order(order_id)
    if not order or order.status != "pending":
        db.session.rollback()
        return
    order.status = "starting"
    db.session.commit()

    net = Decimal(order.zec_amount) - Decimal(order.fee_zec)

    try:
        body = _paj_offramp_call({
            "bankCode": order.bank_code,
            "accountNumber": order.account_number,
            "currency": order.currency,
            "amount": float(net),
            "chain": PAJ_CHAIN,
            "mint": os.environ.get("PAJ_ZEC_MINT", "ZEC"),
            "referenceId": order.reference,
            "narration": "Gleyo ZEC conversion",
            "senderName": "Gleyo",
        })
        address = str((body or {}).get("address") or "")
        paj_id = str((body or {}).get("id") or "")
        if not address or not paj_id:
            raise PajError(502, "PAJ returned no funding address")
    except PajError as e:
        current_app.logger.warning("paj offramp rejected %s: %s %s", order.reference, e.status, e.message)
        return _fail_and_refund(order, e.message)
    except Exception:
        current_app.logger.exception("paj offramp failed for %s", order.reference)
        return _fail_and_refund(order, "Payout provider unavailable")

    print(f"paj offramp ok order={order.reference} paj_id={paj_id} address={address}")

    order = _lock_order(order_id)
    order.provider_ref = paj_id[:64]
    order.deposit_address = address[:128]
    db.session.commit()

    try:
        txid = send_zec_to_paj(address, net)
    except SendError as e:
        current_app.logger.warning("treasury send rejected for %s: %s", order.reference, e)
        return _fail_and_refund(
            _lock_order(order_id),
            "Payout temporarily unavailable. Your ZEC has been refunded.",
        )
    except Exception:
        current_app.logger.exception("treasury send ambiguous for %s", order.reference)
        order = _lock_order(order_id)
        order.status = "review"
        order.failure_reason = "ZEC send result unknown, check treasury wallet"
        db.session.commit()
        _push_order(order)
        return

    print(f"convert {order.reference} funded: tx={txid}")

    order = _lock_order(order_id)
    order.funded_at = datetime.utcnow()
    if order.status == "starting":
        order.status = "processing"
    db.session.commit()
    _push_order(order)


def _fail_and_refund(order, reason):
    if order is None:
        db.session.rollback()
        return
    if order.status in ("failed", "paid"):
        db.session.rollback()
        return
    if order.funded_at:
        order.status = "review"
        order.failure_reason = (reason or "")[:255]
        db.session.commit()
        _push_order(order)
        return
    user = lock_user(order.user_id)
    credit_zec(user, Decimal(order.zec_amount))
    order.status = "failed"
    order.failure_reason = (reason or "")[:255]
    db.session.commit()
    _push_order(order)


def _push_order(order):
    try:
        bal = UserBalance.query.filter_by(user_id=order.user_id).first()
        notify_tx_update(
            order.user_id, "convert", order.status,
            reference=order.reference,
            failure_reason=order.failure_reason if order.status in ("failed", "review") else None,
            new_balance=float(get_zec_balance(bal)) if bal else None,
        )
    except Exception:
        current_app.logger.exception("push order failed")


# ---------------------------------------------------------------------------
# Shared status handling (used by BOTH the webhook and the poller)
# `order` must already be row-locked (with_for_update) by the caller.
# Returns True if the order changed.
# ---------------------------------------------------------------------------
def _apply_paj_status(order, status, data, source="webhook"):
    status = (status or "").upper()
    paj_id = data.get("id") or order.provider_ref

    if status in PAJ_DONE_STATES and order.status in ("starting", "processing", "review"):
        print(f"🔁 [{source}] {order.reference}: {order.status} -> paid")
        order.status = "paid"
        order.failure_reason = None
        order.funded_at = order.funded_at or datetime.utcnow()
        try:
            fiat = Decimal(str(data.get("fiatAmount")))
            if fiat > 0:
                order.payout_amount = fiat
        except Exception:
            pass
        db.session.commit()
        _push_order(order)
        return True

    if status in PAJ_ERROR_STATES and order.status not in ("paid", "failed", "review"):
        print(f"🔁 [{source}] {order.reference}: {order.status} -> review")
        order.status = "review"
        order.funded_at = order.funded_at or datetime.utcnow()
        order.failure_reason = "PAJ reported an error, contact PAJ with order " + str(paj_id or "")
        db.session.commit()
        _push_order(order)
        return True

    db.session.rollback()
    return False


# ---------------------------------------------------------------------------
# Reconciliation poller: asks PAJ about orders stuck in processing/review
# ---------------------------------------------------------------------------
def _reconcile_once():
    cutoff = datetime.utcnow() - timedelta(seconds=RECONCILE_MIN_AGE_SECONDS)
    rows = ConvertOrder.query.filter(
        ConvertOrder.status.in_(("processing", "review")),
        ConvertOrder.provider_ref.isnot(None),
        ConvertOrder.updated_at < cutoff,
    ).with_entities(ConvertOrder.id, ConvertOrder.reference, ConvertOrder.provider_ref).all()
    db.session.rollback()

    if rows:
        print(f"🔎 reconcile: checking {len(rows)} order(s)")

    for order_id, reference, provider_ref in rows:
        try:
            path = PAJ_ORDER_STATUS_PATH.replace("{id}", provider_ref)
            body = _paj("GET", path, timeout=10)

            data = body.get("data") if isinstance(body, dict) and isinstance(body.get("data"), dict) else (body or {})
            status = str(data.get("status") or "").upper()
            print(f"🔎 reconcile {reference}: PAJ status={status or 'UNKNOWN'}")

            order = _lock_order(order_id)
            if not order:
                db.session.rollback()
                continue
            _apply_paj_status(order, status, data, source="poller")
        except PajError as e:
            db.session.rollback()
            print(f"🔎 reconcile {reference}: PAJ http={e.status} msg={e.message}")
        except Exception:
            db.session.rollback()
            current_app.logger.exception("reconcile failed for %s", reference)


def _reconcile_loop(app):
    print(f"🔄 reconcile loop running every {RECONCILE_INTERVAL}s")
    sio = app.extensions.get("socketio")
    while True:
        if sio:
            sio.sleep(RECONCILE_INTERVAL)
        else:
            time.sleep(RECONCILE_INTERVAL)
        try:
            with app.app_context():
                try:
                    _reconcile_once()
                finally:
                    db.session.remove()
        except Exception:
            print("❌ reconcile loop iteration crashed")
            try:
                app.logger.exception("reconcile loop crashed")
            except Exception:
                pass


_convert_queue = queue.Queue()
_convert_started = False
_convert_start_lock = threading.Lock()


def enqueue_convert_payout(order_id):
    _convert_queue.put(order_id)
    print(f"📥 convert enqueued order_id={order_id} depth={_convert_queue.qsize()}")


def start_convert_worker(app):
    global _convert_started
    with _convert_start_lock:
        if _convert_started:
            print("convert worker already started")
            return
        with app.app_context():
            for o in ConvertOrder.query.filter_by(status="pending").order_by(ConvertOrder.id).all():
                _convert_queue.put(o.id)
                print(f"♻️ convert requeued order_id={o.id}")

            stuck = ConvertOrder.query.filter_by(status="starting").all()
            for o in stuck:
                o.status = "review"
                o.failure_reason = "Server restarted mid-payout, check PAJ and treasury wallet"
                print(f"⚠️ convert {o.reference} stuck in starting at restart")
            db.session.commit()

        sio = app.extensions.get("socketio")
        if sio:
            sio.start_background_task(_convert_loop, app)
            sio.start_background_task(_reconcile_loop, app)
        else:
            threading.Thread(target=_convert_loop, args=(app,), daemon=True).start()
            threading.Thread(target=_reconcile_loop, args=(app,), daemon=True).start()
        _convert_started = True
        print("🟢 convert worker + reconcile poller started")


def _convert_loop(app):
    print("🔄 convert loop running")
    while True:
        order_id = _convert_queue.get()
        print(f"▶️ convert processing order_id={order_id}")
        try:
            with app.app_context():
                try:
                    _start_payout(order_id)
                    print(f"✅ convert finished order_id={order_id}")
                except Exception:
                    db.session.rollback()
                    app.logger.exception("convert worker failed for order %s", order_id)
                    print(f"❌ convert crashed order_id={order_id}")
                finally:
                    db.session.remove()
        finally:
            _convert_queue.task_done()


def _verify_paj_signature(raw: bytes, headers) -> bool:
    secret = os.environ.get("PAJ_WEBHOOK_SECRET", "")
    ts = headers.get("X-PAJ-Timestamp", "")
    sig = headers.get("X-PAJ-Signature", "")
    if not secret:
        _wh_log("verify: PAJ_WEBHOOK_SECRET not set")
        return False
    if not ts or not sig:
        _wh_log("verify: missing header ts=%r sig=%r", ts, sig)
        return False
    try:
        skew = abs(time.time() - int(ts))
    except ValueError:
        _wh_log("verify: timestamp not integer %r", ts)
        return False
    if skew > PAJ_WEBHOOK_TOLERANCE:
        _wh_log("verify: timestamp skew too big %ss", int(skew))
        return False
    expected = hmac.new(secret.encode(), ts.encode() + b"." + raw, hashlib.sha256).hexdigest()
    candidates = re.findall(r"v1=([0-9a-fA-F]+)", sig)
    _wh_log("verify: candidates=%s expected=%s...", len(candidates), expected[:10])
    if not candidates:
        _wh_log("verify: no v1= in signature header")
        return False
    ok = any(hmac.compare_digest(c.lower(), expected) for c in candidates)
    if not ok:
        _wh_log("verify: signature mismatch")
    return ok


def _wh_log(msg, *args):
    text = msg % args if args else msg
    print(f"🪝 paj webhook: {text}", flush=True)
    current_app.logger.warning("paj webhook: %s", text)


@convert_bp.route("/api/webhooks/paj/convert", methods=["POST"])
@csrf.exempt
def convert_webhook():
    raw = request.get_data()
    _wh_log("RECEIVED method=%s path=%s ip=%s len=%s",
            request.method, request.path,
            request.headers.get("X-Forwarded-For", request.remote_addr), len(raw))
    _wh_log("HEADERS %s", {
        k: v[:100] for k, v in request.headers.items()
        if k.lower() not in ("cookie", "authorization", "x-api-key")
    })
    _wh_log("RAW BODY %s", raw[:1000])

    secret_set = bool(os.environ.get("PAJ_WEBHOOK_SECRET"))
    _wh_log("secret_set=%s ts_header=%r sig_header=%r",
            secret_set,
            request.headers.get("X-PAJ-Timestamp"),
            (request.headers.get("X-PAJ-Signature") or "")[:80])

    if not _verify_paj_signature(raw, request.headers):
        _wh_log("SIGNATURE FAILED -> returning 401")
        return "", 401
    _wh_log("signature OK")

    event = request.get_json(silent=True) or {}
    _wh_log("parsed event keys=%s", list(event.keys()) if isinstance(event, dict) else type(event))
    data = event.get("data") if isinstance(event.get("data"), dict) else event
    ref = data.get("referenceId")
    paj_id = data.get("id")
    status = str(data.get("status") or "").upper()
    _wh_log("extracted ref=%s paj_id=%s status=%s fiatAmount=%s",
            ref, paj_id, status, data.get("fiatAmount"))

    try:
        q = ConvertOrder.query
        if ref:
            order = q.filter_by(reference=str(ref)).with_for_update().first()
        elif paj_id:
            order = q.filter_by(provider_ref=str(paj_id)).with_for_update().first()
        else:
            _wh_log("no referenceId and no id in payload")
            order = None

        if not order:
            db.session.rollback()
            _wh_log("NO ORDER FOUND for ref=%s paj_id=%s -> 200", ref, paj_id)
            return "", 200

        _wh_log("order found id=%s ref=%s db_status=%s", order.id, order.reference, order.status)

        changed = _apply_paj_status(order, status, data, source="webhook")
        if not changed:
            _wh_log("NO CHANGE: paj_status=%s db_status=%s", status, order.status)

    except Exception:
        db.session.rollback()
        current_app.logger.exception("paj webhook handling failed")
        _wh_log("EXCEPTION during handling -> 500")
        return "", 500

    _wh_log("DONE -> 200")
    return "", 200


def csrf_exempt_convert(csrf):
    csrf.exempt(convert_webhook)