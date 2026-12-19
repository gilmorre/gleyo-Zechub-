from datetime import datetime, timezone
import uuid as uuid_lib
from sqlalchemy import UniqueConstraint
from backend.utils.instance import db
READ_SECONDS = 15

def quiz_read_seconds(quiz):
    """Locked 'reading' phase. Never eats the whole question time."""
    return min(READ_SECONDS, max(quiz.question_seconds - 5, 0))

def utcnow():
    """Timezone-aware current time in UTC."""
    return datetime.now(timezone.utc)


def as_utc(dt):
    """Return dt as aware UTC. Naive values (SQLite/MySQL) are treated as UTC."""
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


class Quiz(db.Model):
    __tablename__ = "quizzes"

    id = db.Column(db.Integer, primary_key=True)
    uuid = db.Column(db.String(36), unique=True, nullable=False,
                     default=lambda: str(uuid_lib.uuid4()))

    community_id = db.Column(db.Integer, db.ForeignKey("communities.id", ondelete="CASCADE"),
                             nullable=False, index=True)
    channel_id = db.Column(db.Integer, db.ForeignKey("community_channels.id", ondelete="CASCADE"),
                           nullable=False, index=True)
    created_by_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="SET NULL"),
                              nullable=True)

    starts_at = db.Column(db.DateTime(timezone=True), nullable=False, index=True)
    question_seconds = db.Column(db.Integer, nullable=False, default=30)

    # scheduled -> running -> finished   (or cancelled)
    status = db.Column(db.String(20), nullable=False, default="scheduled", index=True)
    current_position = db.Column(db.Integer, nullable=False, default=0)   # last question posted
    reminder_sent = db.Column(db.Boolean, nullable=False, default=False)

    # the countdown card message in chat (same message is updated: started / finished)
    announce_message_uuid = db.Column(db.String(36), nullable=True)

    created_at = db.Column(db.DateTime(timezone=True), default=utcnow)

    # relationships (needed by Flask-Admin: community.name, channel.name, created_by.username)
    community = db.relationship("Community", foreign_keys=[community_id])
    channel = db.relationship("CommunityChannel", foreign_keys=[channel_id])
    created_by = db.relationship("Users", foreign_keys=[created_by_id])

    questions = db.relationship(
        "QuizQuestion", back_populates="quiz",
        order_by="QuizQuestion.position", cascade="all, delete-orphan"
    )


class QuizQuestion(db.Model):
    __tablename__ = "quiz_questions"
    __table_args__ = (UniqueConstraint("quiz_id", "position", name="uq_quiz_question_position"),)

    id = db.Column(db.Integer, primary_key=True)
    quiz_id = db.Column(db.Integer, db.ForeignKey("quizzes.id", ondelete="CASCADE"),
                        nullable=False, index=True)
    message_uuid = db.Column(db.String(36), nullable=True)
    position = db.Column(db.Integer, nullable=False)
    text = db.Column(db.Text, nullable=False)
    options = db.Column(db.JSON, nullable=False)
    correct_index = db.Column(db.Integer, nullable=False)
    posted_at = db.Column(db.DateTime(timezone=True), nullable=True)

    quiz = db.relationship("Quiz", back_populates="questions")



class QuizAnswer(db.Model):
    __tablename__ = "quiz_answers"
    __table_args__ = (UniqueConstraint("question_id", "user_id", name="uq_quiz_answer_user"),)

    id = db.Column(db.Integer, primary_key=True)
    quiz_id = db.Column(db.Integer, db.ForeignKey("quizzes.id", ondelete="CASCADE"),
                        nullable=False, index=True)
    question_id = db.Column(db.Integer, db.ForeignKey("quiz_questions.id", ondelete="CASCADE"),
                            nullable=False, index=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"),
                        nullable=False, index=True)

    selected_index = db.Column(db.Integer, nullable=False)
    is_correct = db.Column(db.Boolean, nullable=False, index=True)
    answered_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)  # server time
    response_ms = db.Column(db.Integer, nullable=False)  # time since answering opened

    user = db.relationship("Users", foreign_keys=[user_id])


class QuizReport(db.Model):
    __tablename__ = "quiz_reports"
    __table_args__ = (UniqueConstraint("community_id", "slug", name="uq_quiz_report_slug"),)

    id = db.Column(db.Integer, primary_key=True)
    community_id = db.Column(db.Integer, db.ForeignKey("communities.id", ondelete="CASCADE"),
                             nullable=False, index=True)
    created_by_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="SET NULL"),
                              nullable=True)
    slug = db.Column(db.String(60), nullable=False)
    start_date = db.Column(db.Date, nullable=False)
    end_date = db.Column(db.Date, nullable=False)   # included in the report
    created_at = db.Column(db.DateTime(timezone=True), default=utcnow)

    community = db.relationship("Community", foreign_keys=[community_id])