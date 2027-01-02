# backend/models/sprint_feedback_model.py
from datetime import datetime

from backend.utils.instance import db


class SprintFeedback(db.Model):
    __tablename__ = "sprint_feedback"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    community_id = db.Column(db.Integer, db.ForeignKey("communities.id", ondelete="CASCADE"), nullable=False, index=True)
    # no FK here, so feedback stays even if the sprint is deleted
    sprint_id = db.Column(db.Integer, nullable=False, index=True)
    rating = db.Column(db.SmallInteger, nullable=False)
    suggestion = db.Column(db.Text)
    created_at = db.Column(db.DateTime, default=datetime.utcnow, nullable=False)
    difficulty = db.Column(db.String(10), nullable=True)
    bugs = db.Column(db.Text, nullable=True)
    __table_args__ = (
        db.UniqueConstraint("user_id", "sprint_id", name="uq_sprint_feedback_user_sprint"),
        db.CheckConstraint("rating BETWEEN 1 AND 10", name="ck_sprint_feedback_rating"),
    )