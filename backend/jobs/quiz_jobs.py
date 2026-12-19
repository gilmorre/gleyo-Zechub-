import json
import time
from datetime import timedelta
from app import app, socketio, get_bot_user, get_community_push_subs
from backend.chat.chat_channel import ChannelReadState
from backend.communities.CommunityUserRole_models import CommunityUserRole
from backend.utils.scheduler import scheduler
from backend.utils.instance import db
from backend.communities.community_models import Community
from backend.chat.comm_message import CommunityMessage
from backend.chat.chat_channel import CommunityChannel
from backend.utils.upload_service import send_push_notification_async
from backend.utils.quiz_emails import send_quiz_emails_async
from backend.utils.quiz_summary import (
    build_leaderboard, leaderboard_message, send_quiz_results_emails_async
)
from backend.chat.quiz_models import Quiz, QuizQuestion, QuizAnswer, utcnow, as_utc, quiz_read_seconds

LETTERS = "ABCD"
REMINDER_MINUTES = 10
RESULT_PAUSE_SECONDS = 5
SITE_URL = "https://gleyo.app"


def _dbg(msg):
    print(f"[QUIZ-DBG {utcnow().strftime('%H:%M:%S.%f')[:-3]}Z] {msg}", flush=True)


def _t():
    return time.perf_counter()


def _ms(start):
    return f"{(time.perf_counter() - start) * 1000:.1f}ms"


def _drift(expected):
    """How late (+) or early (-) we are compared to when the job should have fired."""
    return f"{(utcnow() - as_utc(expected)).total_seconds() * 1000:+.0f}ms"
# ----------------------------------------------------------------------------


def _chat_url(community, channel):
    if channel.category:
        return f"/chat/{community.slug}/{channel.category.uuid}/{channel.uuid}"
    return f"/chat/{community.slug}/{channel.uuid}"


def _reply_preview(parent, bot, text):
    """Same fields the frontend reads in buildReplyFallback()."""
    return {
        "uuid": parent.uuid,
        "username": bot.username,
        "avatar": bot.profile_pic,
        "user_color": "#5865f2",
        "content": text,
        "is_deleted": False,
    }


def _emit_message(community, channel, msg, bot, reply_to=None, preview_text=None):
    t0 = _t()
    payload = {
        "uuid": msg.uuid,
        "type": "community_publish",
        "channel_uuid": channel.uuid,
        "community_id": community.id,
        "content": msg.content,
        "created_at": msg.created_at.isoformat(),
        "user_id": bot.id,
        "username": bot.username,
        "avatar": bot.profile_pic,
        "is_bot": True,
        "sender_role": "bot",
        "is_creator": False,
        "user_color": "#5865f2",
        "reactions": [],
        "files": [],
        "audio": None,
        "reply_to": reply_to.uuid if reply_to else None,
        "reply_preview": (
            _reply_preview(reply_to, bot, preview_text or "") if reply_to else None
        ),
        "is_mention": False,
    }
    socketio.emit("community_notification", payload, room=f"community_{community.id}")
    _dbg(f"SOCKET EMIT community_notification room=community_{community.id} "
         f"msg={msg.uuid} reply_to={payload['reply_to']} "
         f"content='{msg.content[:30]}' took={_ms(t0)}")


def _bump_badges(community, channel):
    member_ids = db.session.query(CommunityUserRole.user_id).filter(
        CommunityUserRole.community_id == community.id,
        CommunityUserRole.banned == False,
    )
    readers = db.session.query(ChannelReadState.user_id).filter(
        ChannelReadState.channel_id == channel.id,
        ChannelReadState.user_id.in_(member_ids),
    ).all()

    for (uid,) in readers:
        socketio.emit(
            "chat_badge_increment",
            {"community_slug": community.slug, "amount": 1},
            room=f"user_{uid}",
        )
    _dbg(f"BADGE increment channel={channel.id} users={len(readers)}")


def _bot_post(community, channel, content, reply_to=None, preview_text=None):
    t0 = _t()
    bot = get_bot_user()
    msg = CommunityMessage(
        channel_id=channel.id,
        user_id=bot.id,
        content=content,
        reply_to_id=reply_to.id if reply_to else None,   # survives a refresh
    )
    db.session.add(msg)
    db.session.commit()
    _dbg(f"DB SAVED bot message msg={msg.uuid} content='{content[:30]}' took={_ms(t0)}")
    _emit_message(community, channel, msg, bot, reply_to, preview_text)
    _bump_badges(community, channel)
    _dbg(f"BOT POST total (save + emit) = {_ms(t0)}")
    return msg


def _add_job(func, run_date, args, job_id):
    scheduler.add_job(
        func=func, trigger="date", run_date=run_date, args=args,
        id=job_id, replace_existing=True, misfire_grace_time=None,
    )
    in_s = (as_utc(run_date) - utcnow()).total_seconds()
    _dbg(f"JOB SCHEDULED id={job_id} run_date={as_utc(run_date).isoformat()} (in {in_s:.1f}s)")


def _card_content(quiz, status):
    starts = int(as_utc(quiz.starts_at).timestamp())
    return f"quiz|{quiz.uuid}|{status}|{starts}|{len(quiz.questions)}|{quiz.question_seconds}"


def _post_countdown_card(quiz, community, channel):
    msg = _bot_post(community, channel, _card_content(quiz, "scheduled"))
    quiz.announce_message_uuid = msg.uuid
    db.session.commit()


def _set_card_status(quiz, community, channel, status):
    if not quiz.announce_message_uuid:
        return

    t0 = _t()
    msg = CommunityMessage.query.filter_by(uuid=quiz.announce_message_uuid).first()
    if not msg:
        return

    msg.content = _card_content(quiz, status)
    db.session.commit()
    _dbg(f"DB SAVED card status={status} msg={msg.uuid} took={_ms(t0)}")

    t1 = _t()
    socketio.emit("quiz_status_update", {
        "message_uuid": msg.uuid,
        "channel_uuid": channel.uuid,
        "community_id": community.id,
        "status": status,
        "content": msg.content,
    }, room=f"community_{community.id}")
    _dbg(f"SOCKET EMIT quiz_status_update status={status} room=community_{community.id} took={_ms(t1)}")


def schedule_quiz_jobs(quiz):
    starts_at = as_utc(quiz.starts_at)
    remind_at = starts_at - timedelta(minutes=REMINDER_MINUTES)

    _dbg(f"QUIZ SAVED/SCHEDULING quiz={quiz.id} uuid={quiz.uuid} "
         f"starts_at={starts_at.isoformat()} remind_at={remind_at.isoformat()} "
         f"questions={len(quiz.questions)} q_seconds={quiz.question_seconds}")

    if not quiz.reminder_sent and remind_at > utcnow():
        _add_job(quiz_send_reminder, remind_at, [quiz.id], f"quiz_remind_{quiz.id}")
    else:
        _dbg(f"reminder NOT scheduled quiz={quiz.id} "
             f"(reminder_sent={quiz.reminder_sent}, remind_at_in_past={remind_at <= utcnow()})")

    _add_job(quiz_start, starts_at, [quiz.id], f"quiz_start_{quiz.id}")


def restore_quiz_jobs():
    with app.app_context():
        now = utcnow()
        _dbg("RESTORE quiz jobs on startup")

        for quiz in Quiz.query.filter_by(status="scheduled").all():
            if as_utc(quiz.starts_at) > now:
                schedule_quiz_jobs(quiz)
            else:
                _dbg(f"RESTORE quiz={quiz.id} start time already passed -> cancelled")
                quiz.status = "cancelled"
        db.session.commit()

        for quiz in Quiz.query.filter_by(status="running").all():
            pos = quiz.current_position
            q = next((x for x in quiz.questions if x.position == pos), None)
            soon = now + timedelta(seconds=5)

            if not q or not q.posted_at:
                _dbg(f"RESTORE running quiz={quiz.id} resuming at position {pos + 1}")
                _add_job(quiz_next, soon, [quiz.id, pos + 1], f"quiz_q_{quiz.id}_{pos + 1}")
                continue

            closes = as_utc(q.posted_at) + timedelta(seconds=quiz.question_seconds)
            _dbg(f"RESTORE running quiz={quiz.id} closing position {pos}")
            _add_job(quiz_close, max(closes, soon), [quiz.id, pos], f"quiz_close_{quiz.id}_{pos}")


def quiz_send_reminder(quiz_id):
    with app.app_context():
        t_all = _t()
        quiz = db.session.get(Quiz, quiz_id)
        if not quiz or quiz.status != "scheduled" or quiz.reminder_sent:
            _dbg(f"REMINDER skipped quiz={quiz_id} (missing/not scheduled/already sent)")
            return

        remind_at = as_utc(quiz.starts_at) - timedelta(minutes=REMINDER_MINUTES)
        _dbg(f"REMINDER FIRED quiz={quiz_id} drift={_drift(remind_at)}")

        quiz.reminder_sent = True
        db.session.commit()

        community = db.session.get(Community, quiz.community_id)
        channel = db.session.get(CommunityChannel, quiz.channel_id)

        _post_countdown_card(quiz, community, channel)

        chat_path = _chat_url(community, channel)

        t_push = _t()
        subs = get_community_push_subs(community.id)
        if subs:
            send_push_notification_async(
                subs,
                title=community.name,
                body=f"⏰ Quiz starts in {REMINDER_MINUTES} minutes",
                data={
                    "url": chat_path,
                    "type": "quiz_reminder",
                    "community_slug": community.slug,
                    "channel_uuid": channel.uuid,
                },
            )
        _dbg(f"PUSH dispatched subs={len(subs) if subs else 0} took={_ms(t_push)}")

        t_mail = _t()
        _dbg(f"EMAIL dispatch START quiz={quiz_id} community={community.id}")
        send_quiz_emails_async(community, channel, quiz, f"{SITE_URL}{chat_path}")
        _dbg(f"EMAIL dispatch DONE (async handoff) took={_ms(t_mail)}")

        _dbg(f"REMINDER total (fired -> everything dispatched) = {_ms(t_all)}")


def quiz_start(quiz_id):
    with app.app_context():
        t_all = _t()
        quiz = db.session.get(Quiz, quiz_id)
        if not quiz or quiz.status != "scheduled":
            _dbg(f"START skipped quiz={quiz_id} (missing/not scheduled)")
            return

        _dbg(f"QUIZ START FIRED quiz={quiz_id} drift={_drift(quiz.starts_at)}")

        quiz.status = "running"
        db.session.commit()

        community = db.session.get(Community, quiz.community_id)
        channel = db.session.get(CommunityChannel, quiz.channel_id)

        _set_card_status(quiz, community, channel, "running")
        _post_question(quiz, community, channel, 1)
        _dbg(f"QUIZ START total (fired -> Q1 emitted) = {_ms(t_all)}")


def quiz_close(quiz_id, position):
    """Time is up: post the result, then schedule the next question after a pause."""
    with app.app_context():
        quiz = db.session.get(Quiz, quiz_id)
        if not quiz or quiz.status != "running" or quiz.current_position != position:
            _dbg(f"CLOSE skipped quiz={quiz_id} pos={position} (state mismatch)")
            return

        community = db.session.get(Community, quiz.community_id)
        channel = db.session.get(CommunityChannel, quiz.channel_id)

        _post_results(quiz, community, channel, position)

        _add_job(quiz_next, utcnow() + timedelta(seconds=RESULT_PAUSE_SECONDS),
                 [quiz.id, position + 1], f"quiz_q_{quiz.id}_{position + 1}")


def quiz_next(quiz_id, position):
    with app.app_context():
        t_all = _t()
        quiz = db.session.get(Quiz, quiz_id)
        if not quiz or quiz.status != "running" or quiz.current_position != position - 1:
            _dbg(f"NEXT skipped quiz={quiz_id} pos={position} (state mismatch)")
            return

        community = db.session.get(Community, quiz.community_id)
        channel = db.session.get(CommunityChannel, quiz.channel_id)

        prev = next((x for x in quiz.questions if x.position == position - 1), None)
        if prev and prev.posted_at:
            expected = as_utc(prev.posted_at) + timedelta(seconds=quiz.question_seconds + RESULT_PAUSE_SECONDS)
            _dbg(f"NEXT FIRED quiz={quiz_id} pos={position} drift={_drift(expected)}")
        else:
            _dbg(f"NEXT FIRED quiz={quiz_id} pos={position}")

        if position > len(quiz.questions):
            quiz.status = "finished"
            db.session.commit()
            _set_card_status(quiz, community, channel, "finished")
            _send_quiz_summary(quiz, community, channel)
            _dbg(f"QUIZ FINISHED quiz={quiz_id} total step = {_ms(t_all)}")
            return

        _post_question(quiz, community, channel, position)
        _dbg(f"NEXT total (fired -> Q{position} emitted) = {_ms(t_all)}")


def _send_quiz_summary(quiz, community, channel):
    """Final list to the chat (save + socket), then email the admins."""
    total = len(quiz.questions)
    board = build_leaderboard(quiz)

    _bot_post(community, channel, leaderboard_message(board, total))

    send_quiz_results_emails_async(
        community, board, total, f"{SITE_URL}{_chat_url(community, channel)}"
    )
    _dbg(f"SUMMARY sent quiz={quiz.id} players={len(board)}")


def _post_question(quiz, community, channel, position):
    q = next((x for x in quiz.questions if x.position == position), None)
    if not q:
        return

    t0 = _t()
    posted = utcnow()
    quiz.current_position = position
    q.posted_at = posted
    db.session.commit()
    _dbg(f"DB SAVED question pos={position} qid={q.id} posted_at={posted.isoformat()} took={_ms(t0)}")

    payload = {
        "quiz": quiz.uuid,
        "qid": q.id,
        "pos": position,
        "total": len(quiz.questions),
        "text": q.text,
        "options": [o for o in q.options],
        "posted_ms": int(as_utc(posted).timestamp() * 1000),
        "read_s": quiz_read_seconds(quiz),
        "total_s": quiz.question_seconds,
    }
    msg = _bot_post(community, channel, "quizq|" + json.dumps(payload))

    # remember the question's chat message so the result can reply to it
    q.message_uuid = msg.uuid
    db.session.commit()

    _dbg(f"QUESTION {position}/{len(quiz.questions)} live: posted_at -> emitted gap = "
         f"{(utcnow() - as_utc(posted)).total_seconds() * 1000:.0f}ms")

    _add_job(quiz_close, posted + timedelta(seconds=quiz.question_seconds),
             [quiz.id, position], f"quiz_close_{quiz.id}_{position}")


def _post_results(quiz, community, channel, position):
    q = next((x for x in quiz.questions if x.position == position), None)
    if not q:
        return

    t0 = _t()
    answers = (QuizAnswer.query.filter_by(question_id=q.id)
               .order_by(QuizAnswer.response_ms.asc()).all())
    right = [a for a in answers if a.is_correct]
    _dbg(f"RESULTS query pos={position} answers={len(answers)} correct={len(right)} took={_ms(t0)}")

    lines = ["⏱ Time's up!",
             f"Correct answer: {LETTERS[q.correct_index]}, {q.options[q.correct_index]}"]
    if right:
        f = right[0]
        lines.append(f"⚡ First correct: @{f.user.username}, answered in {f.response_ms / 1000:.1f}s")
    if answers:
        lines.append(f"✅ {len(right)} of {len(answers)} got it right")
    else:
        lines.append("Nobody answered this one")

    # the question message this result answers (None for old questions)
    parent = (CommunityMessage.query.filter_by(uuid=q.message_uuid).first()
              if q.message_uuid else None)

    _bot_post(
        community, channel, "\n".join(lines),
        reply_to=parent,
        preview_text=f"Question {position}: {q.text}",
    )