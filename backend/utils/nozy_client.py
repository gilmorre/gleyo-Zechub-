import os
import time
import secrets
import string
import threading
import requests
from datetime import datetime
from backend.utils.instance import db
from backend.communities.community_models import CommunityWallet, CommunityWalletTransaction


NOZY_API_URL = os.environ.get("NOZY_API_URL", "http://127.0.0.1:3000")
NOZY_API_KEY = os.environ.get("NOZY_API_KEY")
NOZY_WALLET_PASSWORD = os.getenv("NOZY_WALLET_PASSWORD")

_nozy_lock = threading.Lock()
_history_lock = threading.Lock()
_history_cache = {"at": 0.0, "txs": None}
HISTORY_CACHE_SECONDS = 5


def _nozy_sync():
    try:
        sync_resp = requests.post(
            f"{NOZY_API_URL}/api/sync",
            json={"password": NOZY_WALLET_PASSWORD},
            headers={"X-API-Key": NOZY_API_KEY},
            timeout=120
        )
        if sync_resp.status_code != 200:
            return False, f"Sync failed: HTTP {sync_resp.status_code}"

        data = sync_resp.json()
        if 'balance_zec' not in data:
            return False, "Sync response missing balance_zec"

        return True, None
    except Exception as e:
        return False, f"Sync failed: {str(e)}"


def _nozy_send(address, amount_zec, memo=None):
    if not _nozy_lock.acquire(blocking=False):
        return None, "Another withdrawal is already in progress, please wait"
    try:
        payload = {
            "recipient": address,
            "amount": float(amount_zec),
            "password": NOZY_WALLET_PASSWORD,
        }
        if memo:
            payload["memo"] = memo

        # never log the password
        safe_payload = {k: v for k, v in payload.items() if k != "password"}
        print("=== SENDING TO NOZY ===", safe_payload)

        response = requests.post(
            f"{NOZY_API_URL}/api/transaction/send",
            json=payload,
            headers={"X-API-Key": NOZY_API_KEY},
            timeout=180
        )
        print("STATUS:", response.status_code)
        print("BODY:", response.text)

        if response.status_code != 200:
            try:
                body = response.json()
                msg = body.get("error") or body.get("message") or response.text
            except Exception:
                msg = response.text
            return None, f"Nozy API error {response.status_code}: {str(msg)[:300]}"

        try:
            data = response.json()
        except Exception:
            # 200 but unreadable body: we can't tell if it sent, so this must
            # NOT look like a definite rejection (goes to review)
            return None, "Nozy returned invalid JSON"
        print("PARSED:", data)

        if not data.get("success"):
            msg = data.get("error") or data.get("message") or "Unknown error"
            return None, f"Nozy API error 200: {str(msg)[:300]}"

        txid = data.get("txid")
        if not txid:
            return None, "No txid returned"
        return txid, None

    except Exception as e:
        # timeout / connection drop: result unknown, goes to review
        print("NOZY ERROR:", str(e))
        return None, str(e)
    finally:
        _nozy_lock.release()
        
def fetch_nozy_balance():
    try:
        resp = requests.get(
            f"{NOZY_API_URL}/api/balance",
            headers={"X-API-Key": NOZY_API_KEY},
            timeout=30
        )
        return resp.json().get('balance_zec', 0.0)
    except Exception as e:
        print(f"⚠️ Could not fetch Nozy balance: {e}")
        return 0.0


def _random_token(length):
    alphabet = string.ascii_lowercase + string.digits
    return ''.join(secrets.choice(alphabet) for _ in range(length))


def generate_payment_memo(community_slug):
    return f"{community_slug}-{_random_token(14)}-{_random_token(11)}"


def fetch_nozy_history(force=False):
    with _history_lock:
        if (not force and _history_cache["txs"] is not None
                and time.time() - _history_cache["at"] < HISTORY_CACHE_SECONDS):
            return _history_cache["txs"]

        headers = {"X-API-Key": NOZY_API_KEY}

        try:
            sync_resp = requests.post(
                f"{NOZY_API_URL}/api/sync",
                json={"password": NOZY_WALLET_PASSWORD},
                headers=headers,
                timeout=120
            )
            if sync_resp.status_code != 200:
                print(f"⚠️ Nozy sync not OK (HTTP {sync_resp.status_code}), still reading history")
        except Exception as e:
            print(f"⚠️ Nozy sync failed: {e} (still reading history)")

        try:
            hist_resp = requests.get(
                f"{NOZY_API_URL}/api/transaction/history",
                headers=headers,
                timeout=30
            )
        except Exception as e:
            raise RuntimeError(f"Nozy history failed: {e}")

        if hist_resp.status_code != 200:
            raise RuntimeError(f"Nozy history failed: HTTP {hist_resp.status_code}")

        try:
            raw = hist_resp.json().get("transactions") or []
        except Exception:
            raise RuntimeError("Nozy history returned invalid JSON")

        txs = []
        for t in raw:
            try:
                zat = int(t.get("amount_zatoshis") or 0)
            except Exception:
                zat = 0
            try:
                confs = int(t.get("confirmations") or 0)
            except Exception:
                confs = 0
            status = str(t.get("status") or "").lower()
            txs.append({
                "txid": t.get("txid"),
                "type": str(t.get("type") or t.get("transaction_type") or "").lower(),
                "zat": zat,
                "is_change": bool(t.get("is_change")),
                "memo": t.get("memo") or "",
                "confirmed": status == "confirmed" or confs >= 1,
            })

        _history_cache["txs"] = txs
        _history_cache["at"] = time.time()
        return txs


def _memo_matches(tx_memo, payment_memo):
    if not tx_memo or not payment_memo:
        return False
    return payment_memo.strip().lower() in tx_memo.strip().lower()


def _claimed_among(payment, txids):
    if not txids:
        return set()

    Model = type(payment)
    used = {
        r[0] for r in db.session.query(Model.tx)
        .filter(Model.tx.in_(txids), Model.id != payment.id).all()
    }

    try:
        from backend.models.models import UserTransaction
        used |= {
            r[0] for r in db.session.query(UserTransaction.tx_hash)
            .filter(UserTransaction.tx_hash.in_(txids)).all()
        }
    except Exception as e:
        print(f"⚠️ Could not read user deposit claims: {e}")

    try:
        from backend.billing.crypto_models import CryptoCheckout
        used |= {
            r[0] for r in db.session.query(CryptoCheckout.tx_ref)
            .filter(CryptoCheckout.tx_ref.in_(txids)).all()
        }
    except Exception as e:
        print(f"⚠️ Could not read crypto checkout claims: {e}")

    return used


def verify_zec_payment(payment):
    if payment.status == 'paid':
        return {'status': 'paid'}

    memo = (payment.memo or '').strip()
    if not memo:
        return {'status': 'pending', 'error': 'Payment has no memo'}

    try:
        history = fetch_nozy_history()
    except Exception as e:
        return {'status': 'pending', 'error': str(e)}

    candidates = [
        t for t in history
        if t["type"] == "received"
        and not t["is_change"]
        and t["zat"] > 0
        and t["txid"]
        and _memo_matches(t["memo"], memo)
    ]

    if not candidates:
        return {'status': 'pending'}

    claimed = _claimed_among(payment, [t["txid"] for t in candidates])
    candidates = [t for t in candidates if t["txid"] not in claimed]

    if not candidates:
        return {'status': 'pending'}

    confirmed = [t for t in candidates if t["confirmed"]]
    if not confirmed:
        return {'status': 'pending', 'stage': 'seen'}

    required_zat = int(round(float(payment.amount) * 100_000_000))
    match = next((t for t in confirmed if t["zat"] >= required_zat), None)
    if not match:
        print(f"⚠️ ZEC payment {payment.id} underpaid — requested {required_zat} zat")
        return {'status': 'pending', 'stage': 'underpaid'}

    Model = type(payment)
    locked = Model.query.filter_by(id=payment.id).with_for_update().first()
    if not locked:
        db.session.rollback()
        return {'status': 'pending'}
    if locked.status == 'paid':
        db.session.rollback()
        return {'status': 'paid'}

    clash = Model.query.filter(Model.id != locked.id, Model.tx == match["txid"]).first()
    if clash:
        db.session.rollback()
        return {'status': 'pending'}

    amount_zatoshi = match["zat"]

    locked.status = 'paid'
    locked.paid_at = datetime.utcnow()
    locked.tx = match["txid"]

    wallet = CommunityWallet.query.filter_by(
        community_id=locked.community_id,
        currency='ZEC'
    ).first()
    if wallet:
        wallet.available_balance += amount_zatoshi
        wallet.updated_at = datetime.utcnow()
    else:
        wallet = CommunityWallet(
            community_id=locked.community_id,
            available_balance=amount_zatoshi,
            locked_balance=0,
            currency='ZEC'
        )
        db.session.add(wallet)
        db.session.flush()

    db.session.add(CommunityWalletTransaction(
        wallet_id=wallet.id,
        amount=amount_zatoshi,
        type='deposit',
        reference=f"payment:{locked.id}"
    ))

    db.session.commit()
    print(f"✅ ZEC payment {locked.id} confirmed — tx {match['txid']}, "
          f"credited: {amount_zatoshi} zatoshi, memo: {memo}")

    return {'status': 'paid'}