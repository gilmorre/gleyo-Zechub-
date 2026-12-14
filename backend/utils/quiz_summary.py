import html
import time
from email.message import EmailMessage

from flask import current_app
from sqlalchemy import func, or_

from backend.utils.instance import db
from backend.models.models import Users
from backend.communities.CommunityUserRole_models import CommunityUserRole
from backend.chat.quiz_models import QuizAnswer
from backend.utils.upload_service import send_mass_email, email_executor


MEDALS = ["🥇", "🥈", "🥉"]


def _keycap(digit):
    return f"{digit}\ufe0f\u20e3"


def rank_emoji(position):
    if position <= 3:
        return MEDALS[position - 1]
    if position == 10:
        return "🔟"
    return "".join(_keycap(d) for d in str(position))


def build_leaderboard(quiz):
    """[(username, wins)]. Most wins first; on a tie, who won a question first."""
    question_ids = [q.id for q in quiz.questions]
    answers = (QuizAnswer.query
               .filter(QuizAnswer.question_id.in_(question_ids),
                       QuizAnswer.is_correct.is_(True))
               .order_by(QuizAnswer.answered_at.asc(), QuizAnswer.id.asc())
               .all())

    scores = {}      
    taken = set()    
    for a in answers:
        if a.question_id in taken:
            continue
        taken.add(a.question_id)
        row = scores.setdefault(a.user.username, [0, a.answered_at])
        row[0] += 1

    ranked = sorted(scores.items(), key=lambda item: (-item[1][0], item[1][1]))
    return [(username, row[0]) for username, row in ranked]

def answered_label(count):
    return f"{count} {'question' if count == 1 else 'questions'} won"

def answered_label(count):
    return f"{count} {'question' if count == 1 else 'questions'} answered"


def ranked_lines(board):
    return [
        f"{rank_emoji(i)} @{username} - {answered_label(correct)}"
        for i, (username, correct) in enumerate(board, start=1)
    ]


def leaderboard_message(board, total):
    if not board:
        return "🏁 Quiz finished!\nNobody got a question right."

    return "\n".join(["🏁 Quiz finished!", *ranked_lines(board[:10])])


def _get_admins(community_id):
    return (
        db.session.query(Users.email, Users.username)
        .join(CommunityUserRole, CommunityUserRole.user_id == Users.id)
        .filter(
            CommunityUserRole.community_id == community_id,
            func.lower(CommunityUserRole.role) == "admin",
            or_(CommunityUserRole.banned.is_(None), CommunityUserRole.banned.is_(False)),
        )
        .distinct()
        .all()
    )


def _build_email(to_email, admin_name, community_name, board, total, chat_url):
    msg = EmailMessage()
    msg["Subject"] = f"🏁 Quiz finished in {community_name}"
    msg["From"] = "Gleyo <noreply@gleyo.app>"
    msg["To"] = to_email

    if board:
        lines = ranked_lines(board)
        text_list = "\n".join(lines)
        html_list = "".join(
            f'<tr><td style="padding:8px 0;color:#e5e7eb;">{html.escape(line)}</td></tr>'
            for line in lines
        )
    else:
        text_list = "Nobody got a question right."
        html_list = '<tr><td style="color:#bbbfc7;">Nobody got a question right.</td></tr>'

    msg.set_content(
        f"Hey {admin_name},\n\n"
        f"The quiz in {community_name} has finished. Results:\n\n"
        f"{text_list}\n\n"
        f"Open the chat: {chat_url}\n\n"
        f"— Gleyo"
    )

    msg.add_alternative(f"""
    <div style="background:#0b0b12;padding:40px 16px;font-family:Arial,sans-serif;">
      <div style="max-width:520px;margin:0 auto;background:#222236;border:1px solid #2f2f4a;border-radius:14px;padding:36px;">
        <h1 style="color:#e5e7eb;font-size:24px;margin:0 0 14px;">Quiz finished</h1>
        <p style="color:#bbbfc7;line-height:1.7;">Hey {html.escape(admin_name)}, the quiz in
          <strong>{html.escape(community_name)}</strong> has finished. Here are the results.</p>
        <table style="width:100%;border-collapse:collapse;margin:20px 0 28px;">{html_list}</table>
        <a href="{html.escape(chat_url)}" style="display:inline-block;padding:13px 32px;background:#6366f1;color:#ffffff;border-radius:10px;text-decoration:none;font-weight:600;">Open the chat</a>
      </div>
    </div>
    """, subtype="html")
    return msg


def _send_admin_emails(app, community_id, community_name, board, total, chat_url):
    with app.app_context():
        admins = _get_admins(community_id)
        print(f"📧 Sending quiz results to {len(admins)} admins")

        for i, (email, username) in enumerate(admins, start=1):
            try:
                send_mass_email(_build_email(
                    email, username or "there", community_name, board, total, chat_url
                ))
            except Exception as e:
                print(f"❌ Failed to email admin {email}: {e}")

            if i % 8 == 0:
                time.sleep(1)


def send_quiz_results_emails_async(community, board, total, chat_url):
    """Takes plain values only, so nothing touches the DB session from another thread."""
    app = current_app._get_current_object()
    return email_executor.submit(
        _send_admin_emails, app, community.id, community.name, board, total, chat_url
    )