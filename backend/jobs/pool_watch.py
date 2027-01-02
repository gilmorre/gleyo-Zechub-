import time
import traceback

import greenlet
from flask import has_request_context, request
from sqlalchemy import event

HELD = {}
LIMIT = 60  


def _describe():
    if not has_request_context():
        return "background job"
    socket_event = getattr(request, "event", None)
    if socket_event:
        return f"socket event: {socket_event.get('message')}"
    return f"{request.method} {request.path}"


def _format(frames):
    app_frames = [
        f for f in frames
        if "/gleyo/" in f.filename
        and "/venv/" not in f.filename
        and not f.filename.endswith("pool_watch.py")
    ]
    return "\n".join(f"    {f.filename}:{f.lineno} {f.name}" for f in app_frames)


def install(app, db, socketio):
    with app.app_context():
        engine = db.engine

    @event.listens_for(engine, "checkout")
    def on_checkout(dbapi_conn, record, proxy):
        HELD[id(record)] = {
            "time": time.time(),
            "what": _describe(),
            "taken": _format(traceback.extract_stack()),
            "greenlet": greenlet.getcurrent(),
            "reported": False,
        }

    @event.listens_for(engine, "checkin")
    def on_checkin(dbapi_conn, record):
        HELD.pop(id(record), None)

    def report(item, age):
        g = item["greenlet"]
        if g.dead:
            stuck = "    code don finish but e no return the connection"
        elif g.gr_frame is None:
            stuck = "    no stack available"
        else:
            frames = traceback.extract_stack(g.gr_frame)
            last = "\n".join(
                f"    {f.filename}:{f.lineno} {f.name}" for f in frames[-6:]
            )
            stuck = _format(frames) + "\n  last calls:\n" + last
        print(
            f"POOL HELD {age}s (in use: {len(HELD)}) | {item['what']}\n"
            f"  taken at:\n{item['taken']}\n"
            f"  stuck at:\n{stuck}",
            flush=True,
        )

    def watch():
        while True:
            socketio.sleep(20)
            now = time.time()
            for item in list(HELD.values()):
                if not item["reported"] and now - item["time"] > LIMIT:
                    item["reported"] = True
                    report(item, int(now - item["time"]))

    socketio.start_background_task(watch)