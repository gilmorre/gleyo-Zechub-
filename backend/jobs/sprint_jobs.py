import logging
from datetime import timedelta
from sqlalchemy import inspect
from app import (
    app, socketio, get_bot_user, get_community_push_subs,
    send_quest_emails_async, send_discord_message_async, DiscordNotificationSetting,
)
from backend.utils.scheduler import scheduler
from backend.utils.instance import db
from backend.communities.community_models import Community
from backend.quests.sprint_models import Sprint
from backend.chat.comm_message import CommunityMessage
from backend.chat.chat_channel import CommunityChannel
from backend.chat.quiz_models import utcnow, as_utc
from backend.utils.upload_service import send_push_notification_async
from backend.jobs.expire_subquests import expire_one_subquest
from backend.quests.sub_quest_models import Subquest

logger = logging.getLogger("backend.jobs.sprint_jobs")


def _job_id(sprint_id):
    return f"sprint_start_{sprint_id}"


def schedule_sprint_jobs(sprint, action="scheduled"):
    job_id = _job_id(sprint.id)
    existing = scheduler.get_job(job_id)

    if sprint.started:
        if existing:
            scheduler.remove_job(job_id)
            logger.info(
                "🧹 [SPRINT %s] %s: sprint already started, removed pending start job %s",
                sprint.id, action, job_id
            )
        else:
            logger.info(
                "⏭️ [SPRINT %s] %s: sprint already started, no start job needed (title=%r)",
                sprint.id, action, sprint.title
            )
        return

    start_at = as_utc(sprint.start_date)
    run_at = max(start_at, utcnow() + timedelta(seconds=2))
    in_seconds = (run_at - utcnow()).total_seconds()

    job = scheduler.add_job(
        func=sprint_start,
        trigger="date",
        run_date=run_at,
        args=[sprint.id],
        id=job_id,
        replace_existing=True,
        misfire_grace_time=None,
    )

    verb = "UPDATED" if existing else "ADDED"
    logger.info(
        "🗓️ [SPRINT %s] %s: start job %s %s | title=%r start_date=%s end_date=%s run_at=%s (in %.1fs) job_id=%s",
        sprint.id, action, job_id, verb, sprint.title,
        start_at.isoformat(), as_utc(sprint.end_date).isoformat() if sprint.end_date else None,
        run_at.isoformat(), in_seconds, job.id
    )
    if start_at < utcnow():
        logger.warning(
            "⚠️ [SPRINT %s] start_date %s is already in the past, job will fire in ~2s",
            sprint.id, start_at.isoformat()
        )


def restore_sprint_jobs():
    with app.app_context():
        try:
            columns = {c["name"] for c in inspect(db.engine).get_columns("sprints")}
        except Exception as e:
            logger.error("❌ [SPRINT RESTORE] skipped, could not inspect sprints table: %s", e)
            return

        if "started" not in columns:
            logger.warning("⚠️ [SPRINT RESTORE] skipped: sprints.started column missing, run the migration script first")
            return

        sprints = Sprint.query.filter_by(started=False).all()
        logger.info("🔁 [SPRINT RESTORE] found %d unstarted sprint(s)", len(sprints))
        for sprint in sprints:
            schedule_sprint_jobs(sprint, action="restored")


def sprint_start(sprint_id):
    with app.app_context():
        logger.info("🚀 [SPRINT %s] start job FIRED at %s", sprint_id, utcnow().isoformat())

        sprint = db.session.get(Sprint, sprint_id)
        if not sprint:
            logger.warning("⚠️ [SPRINT %s] start skipped: sprint not found", sprint_id)
            return
        if sprint.started:
            logger.info("⏭️ [SPRINT %s] start skipped: already started", sprint_id)
            return

        drift = (utcnow() - as_utc(sprint.start_date)).total_seconds()
        if drift < -1:
            logger.warning(
                "⏭️ [SPRINT %s] start skipped: start_date %s is still %.1fs away (date was moved, a newer job will handle it)",
                sprint_id, as_utc(sprint.start_date).isoformat(), -drift
            )
            return

        sprint.started = True
        db.session.commit()
        logger.info("✅ [SPRINT %s] marked started=True (title=%r, drift=%+.1fs)", sprint_id, sprint.title, drift)

        community = db.session.get(Community, sprint.community_id)
        if not community:
            logger.warning("⚠️ [SPRINT %s] community %s not found, nothing to publish", sprint_id, sprint.community_id)
            return

        drafts = Subquest.query.filter_by(sprint_id=sprint.id, is_draft=True).all()
        draft_ids = [s.id for s in drafts]
        logger.info(
            "📋 [SPRINT %s] community=%s (%s) has %d draft subquest(s) to publish: %s",
            sprint_id, community.id, community.slug, len(draft_ids), draft_ids
        )

        published = 0
        failed = 0
        for subquest_id in draft_ids:
            try:
                if _publish_one(subquest_id, community, sprint_id):
                    published += 1
            except Exception as e:
                failed += 1
                db.session.rollback()
                logger.exception("❌ [SPRINT %s] failed to publish subquest %s: %s", sprint_id, subquest_id, e)

        logger.info(
            "🏁 [SPRINT %s] start finished: %d published, %d failed, %d total drafts",
            sprint_id, published, failed, len(draft_ids)
        )


def _publish_one(subquest_id, community, sprint_id):
    subquest = db.session.get(Subquest, subquest_id)
    if not subquest or not subquest.is_draft:
        logger.info("⏭️ [SPRINT %s] subquest %s skipped (missing or no longer draft)", sprint_id, subquest_id)
        return False

    quest = subquest.quest
    should_notify = not subquest.publish_notified

    subquest.is_draft = False
    subquest.add_to_sprint = True
    if should_notify:
        subquest.publish_notified = True
    db.session.commit()
    logger.info(
        "📢 [SPRINT %s] PUBLISHED subquest %s (uuid=%s, name=%r) should_notify=%s",
        sprint_id, subquest.id, subquest.uuid, subquest.name, should_notify
    )

    if subquest.expires_at:
        job = scheduler.add_job(
            func=expire_one_subquest,
            trigger="date",
            run_date=subquest.expires_at,
            args=[subquest.id],
            id=f"expire_subquest_{subquest.id}",
            replace_existing=True,
            misfire_grace_time=None,
        )
        logger.info(
            "🗓️ [SPRINT %s] scheduled expiry for subquest %s at %s UTC job_id=%s",
            sprint_id, subquest.id, subquest.expires_at.isoformat(), job.id
        )

    if not should_notify:
        logger.info("🔕 [SPRINT %s] subquest %s already notified before, skipping notifications", sprint_id, subquest.id)
        return True

    bot_user = get_bot_user()
    quest_channel = CommunityChannel.query.filter_by(
        community_id=community.id,
        is_quest_alert=True
    ).first()

    link = f"/{community.slug}/quest/{quest.uuid}/{subquest.uuid}"

    message = None
    if quest_channel:
        message = CommunityMessage(
            channel_id=quest_channel.id,
            user_id=bot_user.id,
            content=f"🎉 New quest: {subquest.name} | {link}"
        )
        db.session.add(message)
        db.session.commit()
        logger.info("💬 [SPRINT %s] saved quest alert message %s in channel %s", sprint_id, message.uuid, quest_channel.uuid)
    else:
        logger.warning("⚠️ [SPRINT %s] community %s has no quest alert channel, chat message skipped", sprint_id, community.id)

    socketio.emit(
        "community_publish_notification",
        {
            "community_id": community.id,
            "channel_uuid": quest_channel.uuid if quest_channel else None,
            "community_name": community.name,
            "community_logo": community.logo_path,
            "content": "🎉 A new quest has been published",
            "created_at": utcnow().isoformat(),
            "link": link,
        },
        room=f"community_{community.id}"
    )
    logger.info("📡 [SPRINT %s] socket emit community_publish_notification room=community_%s", sprint_id, community.id)

    if quest_channel and message:
        socketio.emit(
            "community_notification",
            {
                "uuid": message.uuid,
                "type": "community_publish",
                "channel_uuid": quest_channel.uuid,
                "community_id": community.id,
                "content": message.content,
                "created_at": message.created_at.isoformat(),
                "user_id": bot_user.id,
                "username": bot_user.username,
                "avatar": bot_user.profile_pic,
                "is_bot": True,
                "sender_role": "bot",
                "is_creator": False,
                "user_color": "#5865f2",
                "reactions": [],
                "files": [],
                "audio": None
            },
            room=f"community_{community.id}"
        )
        logger.info("📡 [SPRINT %s] socket emit community_notification room=community_%s", sprint_id, community.id)

    send_quest_emails_async(community, quest, subquest)
    logger.info("📧 [SPRINT %s] quest emails dispatched for subquest %s", sprint_id, subquest.id)

    if community.discord_guild:
        setting = DiscordNotificationSetting.query.filter_by(
            guild_id=community.discord_guild.id,
            type="new_quest"
        ).first()
        if setting and setting.channel_id:
            role_mention = f"<@&{setting.role_id}>" if setting.role_id else ""
            send_discord_message_async(
                setting.channel_id,
                f"📢 A new quest has been published! {role_mention}"
            )
            logger.info("🎮 [SPRINT %s] discord message dispatched to channel %s", sprint_id, setting.channel_id)
        else:
            logger.info("🎮 [SPRINT %s] discord guild connected but no new_quest channel set, skipped", sprint_id)

    subs = get_community_push_subs(community.id)
    logger.info("📦 [SPRINT %s] push subscription count: %d", sprint_id, len(subs) if subs else 0)
    if subs:
        send_push_notification_async(
            subs,
            title=f"{community.name}",
            body="🎉 A new quest has been published!",
            data={
                "url": link,
                "type": "new_quest",
                "community_slug": community.slug,
                "channel_uuid": quest_channel.uuid if quest_channel else None,
            }
        )
        logger.info("🔔 [SPRINT %s] push notifications dispatched", sprint_id)

    return True