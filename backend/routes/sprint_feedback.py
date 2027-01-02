# backend/routes/sprint_feedback.py
from datetime import datetime

from flask import Blueprint, jsonify, request
from flask_login import current_user
from sqlalchemy.exc import IntegrityError

from backend.utils.instance import db
from backend.communities.community_models import Community
from backend.quests.sprint_models import Sprint  # change to where your Sprint model lives
from backend.models.sprint_feedback_model import SprintFeedback

sprint_feedback_bp = Blueprint("sprint_feedback", __name__)

FEEDBACK_SLUG = "zechub"
DIFFICULTIES = {"easy", "okay", "hard"}


def pending_sprint():
    """The sprint running now, if this user hasn't given feedback on it."""
    if not current_user.is_authenticated:
        return None

    community = Community.query.filter_by(slug=FEEDBACK_SLUG).first()
    if not community:
        return None

    now = datetime.utcnow()
    sprint = (
        Sprint.query
        .filter(Sprint.community_id == community.id,
                Sprint.start_date <= now,
                Sprint.end_date >= now)
        .order_by(Sprint.start_date.desc())
        .first()
    )
    if not sprint:
        return None

    answered = SprintFeedback.query.filter_by(
        user_id=current_user.id, sprint_id=sprint.id
    ).first()
    return None if answered else sprint

@sprint_feedback_bp.get("/api/sprint-feedback/status")
def status():
    sprint = pending_sprint()
    if not sprint:
        return jsonify(show=False)
    return jsonify(show=True, sprint_id=sprint.id)


@sprint_feedback_bp.post("/api/sprint-feedback")
def submit():
    sprint = pending_sprint()
    data = request.get_json(silent=True) or {}

    if not sprint or data.get("sprint_id") != sprint.id:
        return jsonify(ok=False, error="Feedback for this sprint is closed."), 403

    rating = data.get("rating")
    if type(rating) is not int or not 1 <= rating <= 10:
        return jsonify(ok=False, error="Pick a rating from 1 to 10."), 400

    difficulty = data.get("difficulty")
    if not isinstance(difficulty, str) or difficulty not in DIFFICULTIES:
        return jsonify(ok=False, error="Tell us how hard the quests were."), 400

    suggestion = str(data.get("suggestion") or "").strip()[:2000]
    bugs = str(data.get("bugs") or "").strip()[:2000]

    db.session.add(SprintFeedback(
        user_id=current_user.id,
        community_id=sprint.community_id,
        sprint_id=sprint.id,
        rating=rating,
        difficulty=difficulty,
        suggestion=suggestion or None,
        bugs=bugs or None,
    ))
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return jsonify(ok=False, error="Could not save your feedback."), 409
    return jsonify(ok=True)