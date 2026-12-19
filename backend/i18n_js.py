"""Serves JS translations. In app.py:  from backend.i18n_js import init_i18n_js; init_i18n_js(app)"""
import json, re
from flask import Response
from flask_babel import get_locale, get_translations
from backend.i18n_js_strings import STRINGS

_JS = """window.__I18N = %s;
window.__t = function (s) { return window.__I18N[s] || s; };
window.__th = function (s) {
  return window.__t(s).replace(/[&<>"']/g, function (c) {
    return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];
  });
};"""


def init_i18n_js(app):
    @app.get("/_i18n.js")
    def _i18n_js():
        tr = get_translations()
        data = {s: tr.gettext(s) for s in STRINGS}
        r = Response(_JS % json.dumps(data), mimetype="text/javascript")
        r.headers["Cache-Control"] = "no-store"
        return r

    @app.after_request
    def _add_i18n_js(resp):
        if resp.mimetype == "text/html" and not resp.direct_passthrough and not resp.is_streamed:
            body = resp.get_data(as_text=True)
            if "/_i18n.js" not in body:
                tag = '<script src="/_i18n.js?l=%s"></script>' % get_locale()
                new = re.sub(r"<head(\s[^>]*)?>", lambda m: m.group(0) + tag, body, count=1, flags=re.I)
                if new != body:
                    resp.set_data(new)
        return resp
