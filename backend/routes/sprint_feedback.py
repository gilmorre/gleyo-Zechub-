# backend/routes/sprint_feedback.py
from flask import Blueprint, jsonify, request
from flask_login import current_user
from sqlalchemy.exc import IntegrityError

from backend.utils.instance import db
from backend.communities.community_models import Community
from backend.models.sprint_feedback_model import SprintFeedback

sprint_feedback_bp = Blueprint("sprint_feedback", __name__)

FEEDBACK_SLUG = "gleyo"  # testing only, change back to "zcashnigeria"
FEEDBACK_ID = 0  # not tied to one sprint; use a new number to ask everybody again


def pending_community():
    """The feedback community, if this user never answer yet."""
    if not current_user.is_authenticated:
        return None

    community = Community.query.filter_by(slug=FEEDBACK_SLUG).first()
    if not community:
        print(f"[feedback] no community with slug {FEEDBACK_SLUG!r}")
        return None

    answered = SprintFeedback.query.filter_by(
        user_id=current_user.id, sprint_id=FEEDBACK_ID
    ).first()
    if answered:
        print("[feedback] you already answered")
        return None
    return community


@sprint_feedback_bp.get("/api/sprint-feedback/status")
def status():
    if not pending_community():
        return jsonify(show=False)
    return jsonify(show=True, sprint_id=FEEDBACK_ID)


@sprint_feedback_bp.post("/api/sprint-feedback")
def submit():
    community = pending_community()
    if not community:
        return jsonify(ok=False, error="You already sent your feedback."), 403

    data = request.get_json(silent=True) or {}
    rating = data.get("rating")
    if type(rating) is not int or not 1 <= rating <= 10:
        return jsonify(ok=False, error="Pick a rating from 1 to 10."), 400

    suggestion = str(data.get("suggestion") or "").strip()[:2000]
    db.session.add(SprintFeedback(
        user_id=current_user.id,
        community_id=community.id,
        sprint_id=FEEDBACK_ID,
        rating=rating,
        suggestion=suggestion or None,
    ))
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()  # double submit
    return jsonify(ok=True)