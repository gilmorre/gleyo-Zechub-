import logging
from flask import current_app

logger = logging.getLogger("gleyo.ws")


def notify_tx_update(user_id, kind, status, *, tx_id=None, reference=None,
                     tx_hash=None, failure_reason=None, new_balance=None):
    """kind = 'withdraw' | 'convert'. Call AFTER db.session.commit()."""
    try:
        sio = current_app.extensions["socketio"]
        sio.emit(
            "zec_tx_update",
            {
                "kind": kind,
                "status": status,
                "tx_id": tx_id,
                "reference": reference,
                "tx_hash": tx_hash,
                "failure_reason": failure_reason,
                "new_balance": new_balance,
            },
            room=f"user_{user_id}",
        )
        print(f"📡 zec_tx_update -> user_{user_id} kind={kind} status={status}")
    except Exception:
        logger.exception("ws notify failed")