from flask import Blueprint, jsonify
from flask_login import current_user

xmas_bp = Blueprint("xmas", __name__)


@xmas_bp.route("/api/xmas-communities")
def xmas_communities():
    """Names of the communities the logged-in user is an admin of."""
    if not current_user.is_authenticated:
        return jsonify(communities=[])

    roles = sorted(current_user.roles, key=lambda r: r.joined_at)
    banned_ids = {r.community_id for r in roles if r.banned}

    admin_of = [
        r.community for r in roles
        if r.role.lower() == "admin" and not r.banned
    ]
    created = [
        c for c in current_user.communities_created
        if c.id not in banned_ids
    ]

    names, seen = [], set()
    for community in admin_of + created: 
        if community.id in seen or community.deletion_requested_at:
            continue
        seen.add(community.id)
        names.append(community.name)

    return jsonify(communities=names)