import time
from email.message import EmailMessage

from flask import current_app

from backend.utils.upload_service import (
    send_mass_email, get_community_member_emails, email_executor
)


def build_quiz_email(to_email, username, community_name, channel_name,
                     chat_url, starts_label, question_count, question_seconds):
    msg = EmailMessage()
    msg["Subject"] = f"🧠 Quiz starts in 10 minutes in {community_name}"
    msg["From"] = "Gleyo <noreply@gleyo.app>"
    msg["To"] = to_email

    text_content = (
        f"Hey {username},\n\n"
        f"A quiz in {community_name} starts in 10 minutes ({starts_label}).\n"
        f"{question_count} questions, {question_seconds} seconds each.\n"
        f"Join here: {chat_url}\n\n"
        f"— Gleyo"
    )

    html_content = f"""
    <!DOCTYPE html>
    <html lang="en">
    <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Quiz starting soon</title>
    <link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,400;12..96,600&family=Lora:ital,wght@0,400;1,400&family=JetBrains+Mono:wght@400&display=swap" rel="stylesheet">
    <style>
        * {{ margin: 0; padding: 0; box-sizing: border-box; }}
        a {{ text-decoration: none; }}
        body {{ font-family: 'Lora', Georgia, serif; background-color: #0b0b12; }}
        .email-wrapper {{ background-color: #0b0b12; padding: 48px 16px; }}
        .email-card {{ background-color: #222236; border: 1px solid #2f2f4a; border-radius: 14px;
                       max-width: 520px; margin: 0 auto; overflow: hidden; }}
        .header {{ background-color: #0b0b12; padding: 32px 44px 28px; border-bottom: 1px solid #2f2f4a; }}
        .logo-name {{ font-family: 'Bricolage Grotesque', Arial, sans-serif; font-size: 17px;
                      font-weight: 600; color: #e5e7eb; }}
        .body-content {{ padding: 44px 44px 36px; }}
        .eyebrow {{ font-family: 'JetBrains Mono', 'Courier New', monospace; font-size: 11px;
                    letter-spacing: 2.5px; text-transform: uppercase; color: #6366f1; margin-bottom: 14px; }}
        h1 {{ font-family: 'Bricolage Grotesque', Arial, sans-serif; font-size: 27px; font-weight: 600;
              color: #e5e7eb; line-height: 1.3; margin-bottom: 18px; }}
        .intro {{ font-size: 15px; color: #bbbfc7; line-height: 1.7; margin-bottom: 30px; }}
        .intro strong {{ color: #e5e7eb; }}
        .box {{ border: 1px solid #2f2f4a; border-radius: 12px; padding: 18px 22px; margin-bottom: 30px; }}
        .box-label {{ font-family: 'JetBrains Mono', 'Courier New', monospace; font-size: 10.5px;
                      letter-spacing: 1.5px; text-transform: uppercase; color: #6366f1; margin-bottom: 8px; }}
        .box-text {{ font-family: 'Bricolage Grotesque', Arial, sans-serif; font-size: 16px;
                     font-weight: 600; color: #e5e7eb; }}
        .cta-wrap {{ text-align: center; margin-bottom: 32px; }}
        .cta-btn {{ display: inline-block; padding: 13px 32px; background: #6366f1; color: #ffffff !important;
                    font-family: 'Bricolage Grotesque', Arial, sans-serif; font-size: 14.5px;
                    font-weight: 600; border-radius: 10px; }}
        .signature {{ font-size: 14px; color: #bbbfc7; font-style: italic; }}
        .footer {{ background: #0b0b12; padding: 24px 44px; border-top: 1px solid #2f2f4a; }}
        .footer-text {{ font-family: 'JetBrains Mono', 'Courier New', monospace; font-size: 11px;
                        color: #6a6a80; line-height: 1.7; text-align: center; }}
    </style>
    </head>
    <body>
    <div class="email-wrapper">
    <div class="email-card">
        <div class="header"><span class="logo-name">Gleyo</span></div>
        <div class="body-content">
            <p class="eyebrow">Quiz starting soon</p>
            <h1>Your quiz starts<br>in 10 minutes.</h1>
            <p class="intro">
                Hey {username} — a quiz in <strong>{community_name}</strong> is about to begin.
                Be there when it starts.
            </p>
            <div class="box">
                <p class="box-label">Starts at</p>
                <p class="box-text">{starts_label}</p>
                <p class="intro" style="margin:8px 0 0">{question_count} questions · {question_seconds} seconds each</p>
            </div>
            <div class="cta-wrap"><a href="{chat_url}" class="cta-btn">Join the quiz</a></div>
            <p class="signature">— Gleyo</p>
        </div>
        <div class="footer">
            <p class="footer-text">You're receiving this because you're a member of {community_name} on Gleyo.</p>
        </div>
    </div>
    </div>
    </body>
    </html>
    """

    msg.set_content(text_content)
    msg.add_alternative(html_content, subtype="html")
    return msg


def _send_quiz_emails(app, community_id, community_name, channel_name,
                      chat_url, starts_label, question_count, question_seconds):
    with app.app_context():
        members = get_community_member_emails(community_id)
        print(f"📧 Sending quiz reminder to {len(members)} members")

        sent, failed = 0, 0
        for i, (email, username) in enumerate(members, start=1):
            try:
                msg = build_quiz_email(
                    email, username or "there", community_name, channel_name,
                    chat_url, starts_label, question_count, question_seconds
                )
                send_mass_email(msg)
                sent += 1
            except Exception as e:
                failed += 1
                print(f"❌ Failed to email {email}: {e}")

            if i % 8 == 0:      # same pacing as the quest emails
                time.sleep(1)

        print(f"🏁 QUIZ EMAIL BATCH FINISHED — sent={sent} failed={failed}")


def send_quiz_emails_async(community, channel, quiz, chat_url):
    """Takes plain values only, so nothing touches the DB session from another thread."""
    app = current_app._get_current_object()

    starts = quiz.starts_at
    starts_label = starts.strftime("%H:%M") + " UTC"

    args = (
        app, community.id, community.name, channel.name,
        chat_url, starts_label, len(quiz.questions), quiz.question_seconds
    )
    return email_executor.submit(_send_quiz_emails, *args)