import os
import secrets
import hashlib
import base64
import urllib.parse
import requests
import logging
from flask import Blueprint, session, redirect, url_for, request, flash, jsonify

from backend.utils.instance import db
from backend.utils.utils import is_safe_url
from backend.communities.community_models import Community
from backend.integrations.twitter_models import CommunityTwitter

logger = logging.getLogger(__name__)

community_twitter_bp = Blueprint("community_twitter", __name__)


def _env(name):
    value = os.getenv(name)
    if value is None:
        return None
    return value.strip().strip('"').strip("'").strip()


def _fingerprint(value):
    if not value:
        return "MISSING"
    return f"len={len(value)} sha8={hashlib.sha256(value.encode()).hexdigest()[:8]}"


CLIENT_ID = _env("COMM_TWITTER_CLIENT_ID")
CLIENT_SECRET = _env("COMM_TWITTER_CLIENT_SECRET")
REDIRECT_URI = _env("COMM_TWITTER_REDIRECT_URI")

SCOPES = ["tweet.read", "users.read", "offline.access"]

AUTH_URL = "https://twitter.com/i/oauth2/authorize"
TOKEN_URL = "https://api.twitter.com/2/oauth2/token"
ME_URL = "https://api.twitter.com/2/users/me?user.fields=username"

logger.warning(
    "Community Twitter config loaded: client_id=[%s] secret=[%s] redirect_uri=%s",
    _fingerprint(CLIENT_ID),
    _fingerprint(CLIENT_SECRET),
    REDIRECT_URI,
)


def _pkce_pair() -> tuple[str, str]:
    verifier = secrets.token_urlsafe(64)
    challenge = base64.urlsafe_b64encode(
        hashlib.sha256(verifier.encode()).digest()
    ).rstrip(b"=").decode()
    return verifier, challenge


def _new_state() -> str:
    return secrets.token_urlsafe(24)


def _basic_auth_header():
    if not CLIENT_SECRET:
        return None
    raw = f"{CLIENT_ID}:{CLIENT_SECRET}".encode()
    return "Basic " + base64.b64encode(raw).decode()


def build_authorize_url(sess) -> str:
    code_verifier, code_challenge = _pkce_pair()
    sess["tw_code_verifier"] = code_verifier
    state = _new_state()
    sess["tw_state"] = state

    params = {
        "response_type": "code",
        "client_id": CLIENT_ID,
        "redirect_uri": REDIRECT_URI,
        "scope": " ".join(SCOPES),
        "state": state,
        "code_challenge": code_challenge,
        "code_challenge_method": "S256",
    }
    return AUTH_URL + "?" + urllib.parse.urlencode(params)


def exchange_code_for_token(code: str, code_verifier: str) -> dict:
    data = {
        "grant_type": "authorization_code",
        "code": code,
        "redirect_uri": REDIRECT_URI,
        "code_verifier": code_verifier,
    }
    headers = {"Content-Type": "application/x-www-form-urlencoded"}

    basic = _basic_auth_header()
    if basic:
        headers["Authorization"] = basic
        auth_mode = "basic"
    else:
        data["client_id"] = CLIENT_ID
        auth_mode = "body_client_id"

    logger.info(
        "Community Twitter token exchange: auth_mode=%s client_id=[%s] secret=[%s] redirect_uri=%s",
        auth_mode,
        _fingerprint(CLIENT_ID),
        _fingerprint(CLIENT_SECRET),
        REDIRECT_URI,
    )

    resp = requests.post(TOKEN_URL, data=data, headers=headers, timeout=20)
    if not resp.ok:
        logger.error(
            "Community Twitter token exchange failed: status=%s body=%s auth_mode=%s",
            resp.status_code,
            resp.text[:500],
            auth_mode,
        )
        raise RuntimeError(f"Token error {resp.status_code}: {resp.text}")
    logger.info("Community Twitter token exchange OK")
    return resp.json()


def fetch_current_user(access_token: str) -> dict:
    headers = {"Authorization": f"Bearer {access_token}"}
    resp = requests.get(ME_URL, headers=headers, timeout=15)
    if not resp.ok:
        logger.error(
            "Community Twitter /users/me failed: status=%s body=%s",
            resp.status_code,
            resp.text[:500],
        )
        raise RuntimeError(f"/users/me error {resp.status_code}: {resp.text}")
    return resp.json()["data"]


@community_twitter_bp.route("/community-twitter-login/<int:community_id>")
def community_twitter_login(community_id):
    comm = Community.query.get(community_id)
    if not comm:
        logger.warning("Community Twitter login: community %s not found", community_id)
        flash("Community not found.", "error")
        return redirect(url_for("dashboard"))

    session["linking_community_id"] = community_id
    next_url = request.args.get("next")
    if next_url and is_safe_url(next_url):
        session["twitter_next_url"] = next_url

    try:
        auth_url = build_authorize_url(session)
        logger.info("Community Twitter login start: community=%s", community_id)
        return redirect(auth_url)
    except Exception as e:
        logger.exception("Failed to start community Twitter login")
        flash(f"Failed to start Twitter login: {e}", "error")
        return redirect(url_for("setup1", community_slug=comm.slug))


@community_twitter_bp.route("/community-twitter-callback")
def community_twitter_callback():
    logger.info("Community Twitter callback triggered. Arg keys: %s", list(request.args.keys()))

    community_id = session.get("linking_community_id")
    comm = Community.query.get(community_id) if community_id else None
    slug = comm.slug if comm else ""

    if "error" in request.args:
        error = request.args.get("error")
        desc = request.args.get("error_description")
        logger.error("Community Twitter OAuth error: %s (%s)", error, desc)
        flash(f"Twitter authorization failed: {desc or error}", "error")
        if comm:
            return redirect(url_for("setup1", community_slug=slug))
        return redirect(url_for("dashboard"))

    state = request.args.get("state")
    saved_state = session.pop("tw_state", None)
    if not state or not saved_state or state != saved_state:
        logger.warning(
            "Community Twitter invalid state: has_state=%s has_saved_state=%s",
            bool(state),
            bool(saved_state),
        )
        flash("Invalid OAuth state.", "error")
        if comm:
            return redirect(url_for("setup1", community_slug=slug))
        return redirect(url_for("dashboard"))

    code = request.args.get("code")
    code_verifier = session.pop("tw_code_verifier", None)
    if not code or not code_verifier:
        logger.warning(
            "Community Twitter invalid payload: has_code=%s has_verifier=%s",
            bool(code),
            bool(code_verifier),
        )
        flash("Invalid callback payload.", "error")
        return redirect(url_for("setup1", community_slug=slug))

    try:
        token_json = exchange_code_for_token(code, code_verifier)
        access_token = token_json.get("access_token")
        refresh_token = token_json.get("refresh_token")
        token_type = token_json.get("token_type")

        if not access_token:
            raise RuntimeError(f"No access_token in response: {token_json}")

        me = fetch_current_user(access_token)
        twitter_id = me["id"]
        twitter_username = me["username"]

    except Exception as e:
        logger.exception("Community Twitter login failed")
        flash(f"Twitter login failed: {e}", "error")
        return redirect(url_for("setup1", community_slug=slug))

    session.pop("linking_community_id", None)
    if not comm:
        logger.warning("Community Twitter callback: no linking_community_id in session")
        flash("Community not found. Please try connecting again.", "error")
        return redirect(url_for("dashboard"))

    try:
        tw = CommunityTwitter.query.filter_by(community_id=comm.id).first()
        if not tw:
            tw = CommunityTwitter(
                community_id=comm.id,
                twitter_user_id=twitter_id,
                xusername=twitter_username,
                action="connected",
                access_token=access_token,
                refresh_token=refresh_token,
                token_type=token_type,
            )
            db.session.add(tw)
        else:
            tw.twitter_user_id = twitter_id
            tw.xusername = twitter_username
            tw.access_token = access_token
            tw.refresh_token = refresh_token
            tw.token_type = token_type
            tw.action = "connected"

        db.session.commit()
        logger.info("Community Twitter connected: community=%s @%s", comm.id, twitter_username)
    except Exception as e:
        db.session.rollback()
        logger.exception("Community Twitter DB save failed for community %s", comm.id)
        flash(f"Could not save Twitter connection: {e}", "error")
        return redirect(url_for("setup1", community_slug=slug))

    flash(f"Community {comm.name} linked to Twitter @{twitter_username}", "success")

    next_url = session.pop("twitter_next_url", None)
    if next_url and is_safe_url(next_url):
        return redirect(next_url)
    return redirect(url_for("setup1", community_slug=comm.slug))




@community_twitter_bp.route("/community-twitter-disconnect/<int:community_id>", methods=["POST"])
def community_twitter_disconnect(community_id):
    comm = Community.query.get(community_id)
    if not comm:
        return jsonify({"ok": False, "error": "Community not found."}), 404


    tw = CommunityTwitter.query.filter_by(
        community_id=community_id, action="connected"
    ).first()

    if tw:
        try:
            tw.action = "disconnected"
            tw.access_token = None
            tw.refresh_token = None
            db.session.commit()
        except Exception as e:
            db.session.rollback()
            logger.exception("Community Twitter disconnect failed for community %s", community_id)
            return jsonify({"ok": False, "error": "Could not disconnect."}), 500

    login_url = url_for(
        "community_twitter.community_twitter_login",
        community_id=comm.id,
        next=url_for("settings_integrations_twitter", community_slug=comm.slug),
    )

    return jsonify({
        "ok": True,
        "message": f"Community {comm.name} disconnected from Twitter.",
        "connect_url": login_url,
    })