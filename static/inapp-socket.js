;(function () {
  if (window.__GLEYO_SNOW__) return;
  window.__GLEYO_SNOW__ = true;

  const now = new Date();
  if (!(now.getMonth() === 11 || (now.getMonth() === 0 && now.getDate() <= 6))) return;

  const ON_KEY = "gleyo_snow_on";
  const POS_KEY = "gleyo_snow_btn";
  const XMAS_KEY = "gleyo_snow_xmas";
  const ASK_KEY = "gleyo_snow_asked";
  const SIZE = 44;
  const GAP = 12;
  const PILE_ON = ".tnmr-chat-input-container";
  const CELL = 6;
  const PILE_MAX = 30;
  const GROW = 2.4;
  const BALL_MAX = 32;
  const FLING = 1.1;        // finger speed (px per ms) that throws snow away
  const SMASH_SPEED = 600;  // ball impact speed (px per s) that bursts both
  const BOUNCE = 0.5;

  const GATHER = 2.6;
  const HOLD = 24.2;
  const OUTRO = 3.2;
  const DIM = 0.95;

  const QUIET_ROUTES = /(^|\/)(login|loginoauth|signin|signup|register|create-account|auth|oauth|billing|pricing|subscription|convert|enterprise|checkout|settings)(\/|$)/i;
  const SEEN_AFTER = 8;
  const ASK_LIMIT = 2;
  const ASK_SECONDS = 20;

  const OCEANIA = {
    title: "Dance Monkey",
    by: ["Tones and I", "Tones & I"]
  };

  const SONGS = {
    Africa:    { title: "For My Hand", by: ["Burna Boy", "Ed Sheeran", "Burna"] },
    Asia:      { title: "Die With A Smile", by: ["Bruno Mars", "Lady Gaga"] },
    Europe:    { title: "Viva La Vida", by: ["Coldplay"] },
    America:   { title: "Blinding Lights", by: ["The Weeknd", "Weeknd"] },
    Australia: OCEANIA,
    Pacific:   OCEANIA,
  };

  const SONG_SECONDS = 60;   // safety stop, the greeting fades it out earlier
  const NAMES_URL = "/api/xmas-communities";
  const NAMES_TOTAL = 30;    // seconds shared by all the community names
  const NAMES_MAX = 6;
  const LAST_HOLD = 10;      // seconds on the username after the communities

  const AREA_ALIASES = {
    US: "America", Canada: "America", Mexico: "America", Brazil: "America", Chile: "America",
    Atlantic: "Europe", Arctic: "Europe", Indian: "Africa",
  };

  function findContinent() {
    let zone = "";
    try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch (_) {}
    if (zone === "Pacific/Honolulu") return "America";
    const area = zone.split("/")[0];
    return AREA_ALIASES[area] || area;
  }

  const PICK = SONGS[findContinent()] || SONGS.Africa;

  const ease = (k) => k * k * (3 - 2 * k);

  const read = (k) => { try { return localStorage.getItem(k); } catch (_) { return null; } };
  const write = (k, v) => { try { localStorage.setItem(k, v); } catch (_) {} };
  const clamp = (v, min, max) => Math.min(Math.max(v, min), max);
  const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function start() {

    const style = document.createElement("style");
    style.textContent = `
      .gleyo-glass {
        border: 0;
        border-radius: 999px;
        color: #fff;
        background: var(--card-bg-glassy, rgba(38,39,60,.55));
        -webkit-backdrop-filter: blur(14px) saturate(140%);
        backdrop-filter: blur(14px) saturate(140%);
        box-shadow: 0 8px 24px rgba(0,0,0,.35);
      }
      .gleyo-glass::before {
        content: "";
        position: absolute;
        inset: 0;
        padding: 1px;
        border-radius: inherit;
        background: linear-gradient(135deg,
          rgba(255,255,255,.9) 0%,
          rgba(255,255,255,.25) 30%,
          rgba(255,255,255,.25) 70%,
          rgba(255,255,255,.9) 100%);
        -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
        -webkit-mask-composite: xor;
        mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
        mask-composite: exclude;
        pointer-events: none;
      }`;
    document.head.appendChild(style);

    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden", "true");
    canvas.style.cssText =
      "position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:999990;";
    document.body.appendChild(canvas);
    const ctx = canvas.getContext("2d");

    let w = 0, h = 0, flakes = [], frame = null, last = 0;
    let on, sucked = [], lastGulp = 0;
    let show = null;
    const btn = document.createElement("button");

    const makeFlake = (y) => {
      const r = (Math.random() < 0.15
        ? Math.random() * 0.4 + 1.2
        : Math.random() * 0.35 + 0.65) * (w < 640 ? 1.6 : 1);
      const points = 5 + Math.floor(Math.random() * 3);
      const shape = Array.from({ length: points }, (_, i) => {
        const angle = (i / points) * Math.PI * 2;
        const d = r * (0.55 + Math.random() * 0.9);
        return [Math.cos(angle) * d, Math.sin(angle) * d];
      });
      return {
        x: Math.random() * w,
        y: y ?? Math.random() * h,
        shape,
        speed: Math.random() * 18 + 12,
        sway: Math.random() * 10 + 3,
        phase: Math.random() * Math.PI * 2,
        alpha: Math.random() * 0.45 + 0.35,
      };
    };

    function drawShape(shape, x, y, scale = 1) {
      ctx.beginPath();
      for (const [sx, sy] of shape) ctx.lineTo(x + sx * scale, y + sy * scale);
      ctx.closePath();
      ctx.fill();
    }

    function drawDot(x, y, r) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    function mouth() {
      const r = btn.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }

    function pulse(scale, duration) {
      if (btn.animate) {
        btn.animate(
          [{ transform: "scale(1)" }, { transform: `scale(${scale})` }, { transform: "scale(1)" }],
          { duration, easing: "ease-out" });
      }
    }

    function collect(add) {
      for (const f of flakes) {
        add(f.cx ?? f.x, f.cy ?? f.y, { shape: f.shape, alpha: f.alpha });
      }

      if (pile) {
        heights.forEach((v, i) => {
          const x = Math.min(pile.left + i * CELL, pile.left + pile.width);
          for (let d = 0; d < v; d += 6) {
            add(x + (Math.random() - 0.5) * CELL, baseAt(x) - d, { r: 2.5 + Math.random() * 1.5 });
          }
        });
      }

      for (const b of balls) {
        if (b.falling) add(b.falling.x, b.falling.y, { r: b.r });
        else if (pile) add(pile.left + b.u, ballY(b), { r: b.r });
      }

      for (const c of chunks) add(c.x, c.y, { r: c.r, alpha: clamp(c.life, 0, 1) });

      flakes = [];
      chunks = [];
      balls = [];
      heights = [];
      held = null;
      px = null;
    }

    function suck() {
      const m = mouth();
      const reach = Math.hypot(window.innerWidth, window.innerHeight);
      const add = (x, y, extra) => {
        const dist = Math.hypot(m.x - x, m.y - y);
        sucked.push({
          x, y,
          t: 0,
          delay: (dist / reach) * 0.45 + Math.random() * 0.15,
          dur: 0.55 + Math.random() * 0.3,
          swirl: 0.2 + Math.random() * 0.2,
          alpha: 1,
          r: 2,
          ...extra,
        });
      };

      outro = null;

      if (show) {
        for (const d of show.dots) add(d.x, d.y, { r: d.r });
        show = null;
      }
      collect(add);
    }

    function drawSuction(dt) {
      const m = mouth();
      let arrived = false;
      ctx.fillStyle = "#e8e8ea";
      sucked = sucked.filter((p) => {
        p.t += dt;
        const k = clamp((p.t - p.delay) / p.dur, 0, 1);
        if (k >= 1) { arrived = true; return false; }

        const e = k * k * k;
        const dx = m.x - p.x, dy = m.y - p.y;
        const cx = p.x + dx * 0.5 - dy * p.swirl;
        const cy = p.y + dy * 0.5 + dx * p.swirl;
        const at = (q) => [
          (1 - q) * (1 - q) * p.x + 2 * (1 - q) * q * cx + q * q * m.x,
          (1 - q) * (1 - q) * p.y + 2 * (1 - q) * q * cy + q * q * m.y,
        ];
        const [x, y] = at(e);
        const scale = 1 - e * 0.6;

        if (e > 0.02) {
          const [tx, ty] = at(Math.max(e - 0.06, 0));
          ctx.globalAlpha = p.alpha * 0.35;
          ctx.strokeStyle = "#e8e8ea";
          ctx.lineWidth = Math.min(p.r, 3) * scale;
          ctx.beginPath();
          ctx.moveTo(tx, ty);
          ctx.lineTo(x, y);
          ctx.stroke();
        }

        ctx.globalAlpha = p.alpha;
        if (p.shape) drawShape(p.shape, x, y, scale * 1.4);
        else drawDot(x, y, p.r * scale);
        return true;
      });

      if (arrived && performance.now() - lastGulp > 130) {
        lastGulp = performance.now();
        pulse(1.14, 130);
      }
    }

    function launchFrom(m) {
      for (const f of flakes) {
        f.launch = {
          x: m.x,
          y: m.y,
          t: -Math.random() * 0.25,
          dur: 0.7 + Math.random() * 0.6,
          lift: 40 + Math.random() * 140,
        };
      }
    }

    function burstOut() {
      const m = mouth();
      launchFrom(m);
      for (let n = 0; n < 70; n++) {
        const a = Math.random() * Math.PI * 2;
        const v = 120 + Math.random() * 280;
        chunks.push({
          x: m.x,
          y: m.y,
          vx: Math.cos(a) * v,
          vy: Math.sin(a) * v - 120,
          r: Math.random() * 2.4 + 1,
          life: 0.7 + Math.random() * 0.7,
        });
      }
      pulse(1.35, 320);
    }

    function textPoints(label, part) {
      const dpr = window.devicePixelRatio || 1;
      const small = w < 640;
      const off = document.createElement("canvas");
      off.width = Math.round(w * dpr);
      off.height = Math.round(h * dpr);
      const o = off.getContext("2d");
      o.scale(dpr, dpr);
      const lines = w < 640 ? ["Merry", "Christmas"] : ["Merry Christmas"];
      const font = (size) => `italic 700 ${size}px Georgia, "Times New Roman", serif`;

      o.font = font(100);
      const widest = Math.max(...lines.map((t) => o.measureText(t).width));
      const size = Math.min((w * 0.86 / widest) * 100, h * 0.22, 170);

      o.font = font(size);
      o.textAlign = "center";
      o.textBaseline = "middle";
      o.fillStyle = "#ffedbe";
      const top = h * 0.45 - ((lines.length - 1) * size * 1.1) / 2;
      if (part === "head") lines.forEach((t, i) => o.fillText(t, w / 2, top + i * size * 1.1));

      // community name or username, on up to two lines
      const limit = small ? 18 : 34;
      const sub = [];
      for (const word of String(label || "").split(/\s+/).filter(Boolean)) {
        const joined = sub.length ? sub[sub.length - 1] + " " + word : word;
        if (sub.length && joined.length <= limit) sub[sub.length - 1] = joined;
        else sub.push(word);
      }
      if (sub.length > 2) sub.splice(2, sub.length - 2, "…");
      const shown = sub.map((t) => (t.length > limit ? t.slice(0, limit - 1) + "…" : t));
      if (part === "sub" && shown.length) {
        o.font = font(100);
        const subWidest = Math.max(...shown.map((t) => o.measureText(t).width));
        const subSize = Math.min((w * 0.8 / subWidest) * 100, size * 0.65);
        o.font = font(subSize);
        const subTop = top + (lines.length - 1) * size * 1.1 + size * 0.6 + subSize * 0.7;
        shown.forEach((t, i) => o.fillText(t, w / 2, subTop + i * subSize * 1.15));
      }

      const data = o.getImageData(0, 0, off.width, off.height).data;
      let step = Math.max(3, Math.round(size / 28));
      let points;
      do {
        points = [];
        for (let y = 0; y < h; y += step) {
          for (let x = 0; x < w; x += step) {
            const i = (Math.floor(y * dpr) * off.width + Math.floor(x * dpr)) * 4 + 3;
            if (data[i] > 128) points.push({ x, y });
          }
        }
        step++;
      } while (points.length > (part === "head" ? (small ? 2200 : 1200) : (small ? 1400 : 800)));
      const gap = step - 1;

      const glow = document.createElement("canvas");
      glow.width = off.width;
      glow.height = off.height;
      const g = glow.getContext("2d");
      g.shadowColor = "#ffdf9e";
      g.shadowBlur = (small ? 22 : 36) * dpr;
      g.drawImage(off, 0, 0);
      g.drawImage(off, 0, 0);
      g.globalCompositeOperation = "destination-out";
      g.globalAlpha = 0.75;
      g.drawImage(off, 0, 0);

      return { points, glow, text: off, size, gap, small };
    }

    let names = [], namesReady = null;

    // communities this person is an admin of
    function loadNames() {
      if (namesReady) return namesReady;
      const stop = new AbortController();
      const timer = setTimeout(() => stop.abort(), 4000);
      namesReady = fetch(NAMES_URL, { credentials: "same-origin", signal: stop.signal })
        .then((res) => {
          if (!res.ok) throw new Error("Community names failed");
          return res.json();
        })
        .then((data) => { names = (data.communities || []).slice(0, NAMES_MAX); })
        .catch((err) => { console.warn(err.message); namesReady = null; })
        .finally(() => clearTimeout(timer));
      return namesReady;
    }

    const userName = () => {
      const raw = (document.body.dataset.username || "").trim();
      return raw.charAt(0).toUpperCase() + raw.slice(1);
    };

    const makeDot = (from, p, gap, small, isSub) => ({
      sub: isSub,
      sx: from.x, sy: from.y,
      x: from.x, y: from.y,
      tx: p.x, ty: p.y,
      r: small ? gap * (0.34 + Math.random() * 0.1) : Math.random() * 1.2 + 1.3,
      star: Math.random() < (small ? 0.08 : 0.25),
      delay: Math.random() * 0.8,
      swirl: (Math.random() - 0.5) * 0.7,
      phase: Math.random() * Math.PI * 2,
    });

    // only the name changes; "Merry Christmas" stays where it is
    function nextStage() {
      show.stage++;
      show.stageAt = show.t;
      const next = textPoints(show.labels[show.stage], "sub");
      const head = show.dots.filter((d) => !d.sub);
      const old = show.dots.filter((d) => d.sub).sort(() => Math.random() - 0.5);
      const from = old.length ? old : head;
      show.prev = show.name;
      show.name = { glow: next.glow, text: next.text };
      show.dots = head.concat(next.points.map((p, i) =>
        makeDot(old[i] || from[Math.floor(Math.random() * from.length)],
                p, next.gap, next.small, true)));
    }

    function startXmas() {
      pile = findPile();
      const labels = [...names, userName()];
      const slot = names.length ? clamp(NAMES_TOTAL / names.length, 5, 15) : 0;
      const lastHold = names.length ? LAST_HOLD : GATHER + HOLD;
      const head = textPoints("", "head");
      const name = textPoints(labels[0], "sub");
      if (!head.points.length) return false;

      const sources = [];
      collect((x, y) => sources.push({ x, y }));
      sources.sort(() => Math.random() - 0.5);

      let used = 0;
      const build = (layer, isSub) => layer.points.map((p) =>
        makeDot(sources[used++] || { x: Math.random() * w, y: -Math.random() * h * 0.5 },
                p, layer.gap, layer.small, isSub));
      const dots = build(head, false).concat(build(name, true));

      show = { t: 0, dots, size: head.size, small: head.small, seen: false,
               head: { glow: head.glow, text: head.text },
               name: { glow: name.glow, text: name.text },
               labels, slot, lastHold, stage: 0, stageAt: 0, prev: null };
      return true;
    }

    function markSeen() {
      if (show && show.preview) return;
      write(XMAS_KEY, String(new Date().getFullYear()));
    }

    function startOutro() {
      markSeen();
      canvas.style.pointerEvents = "none";
      fadeSong();
      const centre = { x: w / 2, y: h * 0.45 };
      for (const d of show.dots) {
        const a = Math.atan2(d.y - centre.y, d.x - centre.x) + (Math.random() - 0.5) * 1.2;
        const v = 15 + Math.random() * 55;
        d.vx = Math.cos(a) * v;
        d.vy = Math.sin(a) * v - 10;
        d.alpha = 0.8 + 0.2 * Math.sin(show.t * 5 + d.phase);
      }
      outro = { ...show, t: 0, glowAlpha: 0.8 + 0.2 * Math.sin(show.t * 4) };
      show = null;
      seed();
    }

    function dismiss() {
      if (!show || show.t < 1.5) return;
      startOutro();
    }

    let outro = null;

    function drawBackdrop(alpha) {
      ctx.globalAlpha = alpha;
      ctx.fillStyle = "#0d0e1a";
      ctx.fillRect(0, 0, w, h);
    }

    function drawOutroWords(dt) {
      outro.t += dt;
      const k = clamp(outro.t / OUTRO, 0, 1);

      const words = 1 - ease(clamp(k / 0.6, 0, 1));
      for (const layer of [outro.head, outro.name]) {
        ctx.globalAlpha = outro.glowAlpha * words;
        ctx.drawImage(layer.glow, 0, 0, w, h);
        ctx.globalAlpha = words;
        ctx.drawImage(layer.text, 0, 0, w, h);
      }

      ctx.fillStyle = "#fff";
      for (const d of outro.dots) {
        d.vy += 28 * dt;
        d.x += (d.vx + Math.sin(outro.t * 2 + d.phase) * 8) * dt;
        d.y += d.vy * dt;
        ctx.globalAlpha = d.alpha * (1 - ease(k));
        drawDot(d.x, d.y, d.r * (1 - k * 0.4));
      }

      if (k >= 1) {
        outro = null;
        stopSong();
        place();
      }
    }

    function drawXmas(dt) {
      show.t += dt;
      const t = show.t;
      const isLast = show.stage === show.labels.length - 1;
      if (!isLast && t - show.stageAt >= show.slot) nextStage();
      const mt = t - show.stageAt; // time since this name started forming
      const litAt = (time) => clamp((time - GATHER * 0.7) / 0.8, 0, 1);

      if (!show.seen && t >= SEEN_AFTER) {
        show.seen = true;
        markSeen();
      }

      drawBackdrop(ease(clamp(t / 1.4, 0, 1)) * DIM);

      if (show.prev && mt < 0.5) {
        ctx.globalAlpha = 1 - mt / 0.5;
        ctx.drawImage(show.prev.glow, 0, 0, w, h);
        ctx.drawImage(show.prev.text, 0, 0, w, h);
      }

      for (const [layer, lit] of [[show.head, litAt(t)], [show.name, litAt(mt)]]) {
        ctx.globalAlpha = lit * (0.8 + 0.2 * Math.sin(t * 4));
        ctx.drawImage(layer.glow, 0, 0, w, h);
        ctx.globalAlpha = lit;
        ctx.drawImage(layer.text, 0, 0, w, h);
      }

      const sweep = ((t - GATHER) / 1.6) % 1.4 * (w + 300) - 150;

      for (const d of show.dots) {
        const time = d.sub ? mt : t;
        const k = clamp((time - d.delay) / (GATHER - 0.8), 0, 1);
        const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
        const bend = Math.sin(Math.PI * e) * d.swirl;
        d.x = d.sx + (d.tx - d.sx) * e - (d.ty - d.sy) * bend;
        d.y = d.sy + (d.ty - d.sy) * e + (d.tx - d.sx) * bend;

        const near = time > GATHER ? clamp(1 - Math.abs(d.x - sweep) / 70, 0, 1) : 0;
        const twinkle = Math.sin(t * 5 + d.phase);
        ctx.globalAlpha = 0.8 + 0.2 * twinkle;
        ctx.fillStyle = near > 0.2 ? "#ffc23d" : "#fff";
        drawDot(d.x, d.y, d.r + near * (show.small ? 0.4 : 1.2));

        if (litAt(time) === 1 && twinkle > 0.995 && d.star) {
          const arm = show.small ? 4 : 7;
          ctx.fillRect(d.x - arm, d.y - 0.6, arm * 2, 1.2);
          ctx.fillRect(d.x - 0.6, d.y - arm, 1.2, arm * 2);
        }
      }

      if (show.stage === show.labels.length - 1 && mt >= show.lastHold) startOutro();
    }

    let loading = false, lastAction = Date.now(), lastKey = 0;

    function due() {
      const today = new Date();
      const isDay = today.getMonth() === 11 && today.getDate() >= 25;
      return isDay && read(XMAS_KEY) !== String(today.getFullYear());
    }

    function isVisible(el) {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return false;
      if (r.bottom <= 0 || r.right <= 0 || r.top >= window.innerHeight || r.left >= window.innerWidth) return false;
      if (el.checkVisibility) return el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
      const style = getComputedStyle(el);
      return style.visibility !== "hidden" && style.opacity !== "0";
    }

    function busy() {
      const time = Date.now();
      if (time - lastAction < 3000 || time - lastKey < 8000) return true;

      const el = document.activeElement;
      if (el && el.matches("input, textarea, [contenteditable]:not([contenteditable='false'])") &&
          (el.value || el.textContent || "").trim()) return true;

      if ([...document.querySelectorAll("video, audio")].some((m) => !m.paused && !m.muted)) return true;

      return [...document.querySelectorAll('dialog[open], [aria-modal="true"], [role="dialog"], [class*="modal"]')]
        .some(isVisible);
    }

    const canShow = () =>
      on && !show && !outro && !document.hidden && !reduced() &&
      !QUIET_ROUTES.test(location.pathname) && !busy();

    function showGreeting(preview = false) {
      if (!startXmas()) { stopSong(); return; }
      show.preview = preview;
      park();
      canvas.style.pointerEvents = "auto";
    }

    async function tryXmas() {
      if (loading || gate || !due() || !canShow()) return;

      loading = true;
      const [loaded] = await Promise.all([loadSong(), loadNames()]);
      loading = false;
      if (!canShow()) return;
      if (!loaded) return showGreeting();

      try { await startSong(loaded); }
      catch (_) { return askForTap(loaded); }
      if (!canShow()) return stopSong();
      showGreeting();
    }

    let song = null, songTimer = null, songCredit = null, gate = null, gateTimer = null, fadeTimer = null, ready = null, songError = "";

    const plain = (t) => String(t || "").toLowerCase().replace(/[^a-z0-9]/g, "");

    function searchApple(term) {
      return new Promise((resolve, reject) => {
        const name = "gleyoSong" + Date.now();
        const script = document.createElement("script");
        const done = () => { clearTimeout(timer); delete window[name]; script.remove(); };
        const timer = setTimeout(() => { done(); reject(new Error("Song search timed out")); }, 8000);

        window[name] = (data) => { done(); resolve(data); };
        script.onerror = () => { done(); reject(new Error("Song search blocked or offline")); };
        script.src = "https://itunes.apple.com/search?media=music&entity=song&limit=25&term=" +
          encodeURIComponent(term) + "&callback=" + name;
        document.head.appendChild(script);
      });
    }

    function searchSong(term) {
      return fetch("/xmas-song?term=" + encodeURIComponent(term))
        .then((res) => {
          if (!res.ok) throw new Error("Server song search failed");
          return res.json();
        })
        .catch(() => searchApple(term));
    }

    function findTrack(pick) {
      return searchSong(pick.by[0] + " " + pick.title).then((data) => {
        const mine = (data.results || []).filter((r) =>
          r.previewUrl && pick.by.some((a) => plain(r.artistName).includes(plain(a))));
        const title = plain(pick.title);
        const track = mine.find((r) => plain(r.trackName) === title) ||
                      mine.find((r) => plain(r.trackName).startsWith(title));
        if (!track) throw new Error("Song not found: " + pick.title);
        return track;
      });
    }

    function showCredit(track) {
      const link = document.createElement("a");
      link.href = track.trackViewUrl;
      link.target = "_blank";
      link.rel = "noopener";
      link.textContent = "\u266B " + track.trackName + " \u00B7 " + track.artistName + " \u00B7 Apple Music";
      link.style.cssText =
        "position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:999992;" +
        "max-width:90vw;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" +
        "font:13px system-ui,sans-serif;color:#fff;text-decoration:none;" +
        "background:rgba(38,39,60,.9);padding:8px 14px;border-radius:999px;";
      document.body.appendChild(link);
      songCredit = link;
    }

    function note(text) {
      const el = document.createElement("div");
      el.textContent = text;
      el.style.cssText =
        "position:fixed;left:16px;right:16px;bottom:16px;z-index:999994;text-align:center;" +
        "font:13px system-ui,sans-serif;color:#fff;background:#8b2e2e;" +
        "padding:10px 14px;border-radius:12px;";
      document.body.appendChild(el);
      setTimeout(() => el.remove(), 12000);
    }

    function fadeSong() {
      if (!song) return;
      const audio = song;
      const from = audio.volume;
      const steps = 18;
      let n = 0;
      clearInterval(fadeTimer);
      fadeTimer = setInterval(() => {
        n++;
        audio.volume = Math.max(0, from * (1 - n / steps));
        if (n >= steps) stopSong();
      }, 100);
    }

    function stopSong() {
      clearInterval(fadeTimer);
      clearTimeout(songTimer);
      clearTimeout(gateTimer);
      if (song) song.pause();
      if (songCredit) songCredit.remove();
      if (gate) gate.remove();
      song = songCredit = gate = null;
    }

    function loadSong() {
      if (ready) return ready;
      ready = findTrack(PICK).then((track) => new Promise((resolve, reject) => {
        const audio = new Audio();
        const done = () => { clearTimeout(timer); resolve({ audio, track }); };
        const timer = setTimeout(done, 6000);
        audio.addEventListener("canplaythrough", done, { once: true });
        audio.addEventListener("error", () => {
          clearTimeout(timer);
          reject(new Error("Song file could not be loaded"));
        }, { once: true });
        audio.preload = "auto";
        audio.volume = 0.6;
        audio.src = track.previewUrl;
        audio.load();
      })).catch((err) => {
        console.warn(err.message);
        songError = err.message;
        ready = null;
        return null;
      });
      return ready;
    }

    function startSong({ audio, track }) {
      stopSong();
      audio.currentTime = 0;
      audio.volume = 0.6;
      audio.loop = true;
      return audio.play().then(() => {
        song = audio;
        showCredit(track);
        songTimer = setTimeout(stopSong, SONG_SECONDS * 1000);
      });
    }

    function timesAsked() {
      try { return Number(sessionStorage.getItem(ASK_KEY)) || 0; } catch (_) { return 0; }
    }

    function askForTap(loaded, preview = false) {
      if (!preview) {
        const asked = timesAsked();
        if (asked >= ASK_LIMIT) return;
        try { sessionStorage.setItem(ASK_KEY, String(asked + 1)); } catch (_) {}
      }

      gate = document.createElement("button");
      gate.type = "button";
      gate.textContent = "\uD83C\uDF84 Tap to open your Christmas surprise";
      gate.className = "gleyo-glass";
      gate.style.cssText =
        "position:fixed;left:50%;bottom:80px;transform:translateX(-50%);z-index:999993;" +
        "width:max-content;max-width:calc(100vw - 32px);cursor:pointer;" +
        "font:600 15px system-ui,sans-serif;padding:20px 34px;";
      gate.addEventListener("click", (e) => {
        e.stopPropagation();
        startSong(loaded).catch((err) => {
          console.warn(err.message);
          if (preview) note("No sound: " + err.name + " " + err.message);
        });
        if (on && !show && !outro) showGreeting(preview);
      });
      document.body.appendChild(gate);
      gateTimer = setTimeout(stopSong, ASK_SECONDS * 1000);
    }

    let pile = null, heights = [], chunks = [];

    function findPile() {
      const el = document.querySelector(PILE_ON);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      if (r.width < 40 || r.height === 0) return null;
      const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (top && !el.contains(top) && top !== canvas) return null;
      const radius = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, r.height / 2, r.width / 2);
      const count = Math.ceil(r.width / CELL) + 1;
      if (heights.length !== count) {
        const old = heights;
        heights = Array.from({ length: count }, (_, i) =>
          old.length ? old[Math.floor((i / count) * old.length)] : 0);
      }
      return { left: r.left, top: r.top, width: r.width, radius };
    }

    function baseAt(x) {
      const edge = clamp(Math.min(x - pile.left, pile.left + pile.width - x), 0, pile.radius);
      const rest = pile.radius - edge;
      return pile.top + pile.radius - Math.sqrt(pile.radius * pile.radius - rest * rest);
    }

    function capAt(i) {
      const edge = Math.max(Math.min(i * CELL, pile.width - i * CELL), 0);
      const lumps = 0.75 + 0.25 * Math.sin(i * 0.37) * Math.sin(i * 0.11 + 2);
      return PILE_MAX * lumps * Math.min(1, Math.sqrt(edge / 36));
    }

    function cellAt(x) {
      return clamp(Math.round((x - pile.left) / CELL), 0, heights.length - 1);
    }

    function deposit(x) {
      const mid = cellAt(x);
      for (let k = -4; k <= 4; k++) {
        const i = mid + k;
        if (i < 0 || i >= heights.length) continue;
        heights[i] = Math.min(capAt(i), heights[i] + GROW * Math.exp((-k * k) / 6));
      }
    }

    function settle() {
      for (let i = 0; i < heights.length - 1; i++) {
        const diff = heights[i] - heights[i + 1];
        if (Math.abs(diff) > 2.5) {
          const move = (Math.abs(diff) - 2.5) * 0.2 * Math.sign(diff);
          heights[i] -= move;
          heights[i + 1] += move;
        }
      }
    }

    function drawPile() {
      if (!heights.some((v) => v > 0.6)) return;
      const end = pile.left + pile.width;
      const pts = heights.map((v, i) => {
        const x = Math.min(pile.left + i * CELL, end);
        return [x, baseAt(x) - v];
      });
      ctx.globalAlpha = 1;
      ctx.fillStyle = "#e8e8ea";
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) {
        const [ax, ay] = pts[i - 1];
        const [x, y] = pts[i];
        ctx.quadraticCurveTo(ax, ay, (ax + x) / 2, (ay + y) / 2);
      }
      ctx.lineTo(end, baseAt(end));
      for (let i = heights.length - 1; i >= 0; i--) {
        const x = Math.min(pile.left + i * CELL, end);
        ctx.lineTo(x, baseAt(x) + Math.min(heights[i], 3));
      }
      ctx.closePath();
      ctx.fill();
    }

    function drawChunks(dt) {
      ctx.fillStyle = "#e8e8ea";
      chunks = chunks.filter((c) => c.life > 0 && c.y < h + 10);
      for (const c of chunks) {
        c.vy += 500 * dt;
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.life -= dt;
        ctx.globalAlpha = clamp(c.life, 0, 1);
        drawDot(c.x, c.y, c.r);
      }
    }

    function smash(x, y) {
      if (!on || !(pile = findPile())) return;
      if (x < pile.left || x > pile.left + pile.width) return;
      const base = baseAt(x);
      const height = heights[cellAt(x)];
      if (height < 2 || y < base - height - 12 || y > base + 4) return;
      const mid = cellAt(x);
      for (let k = -8; k <= 8; k++) {
        const i = mid + k;
        if (i < 0 || i >= heights.length) continue;
        const lost = heights[i] * (1 - (k * k) / 90);
        heights[i] -= lost;
        for (let n = 0; n < lost / 7; n++) {
          chunks.push({
            x: pile.left + i * CELL,
            y: baseAt(pile.left + i * CELL) - Math.random() * lost,
            vx: k * 9 + (Math.random() - 0.5) * 80,
            vy: -60 - Math.random() * 120,
            r: Math.random() * 2.2 + 1,
            life: 0.7 + Math.random() * 0.6,
          });
        }
      }
    }

    let balls = [], held = null, press = null, px = null, py = 0, pt = 0, grip = false;

    function burst(x, y, r) {
      for (let n = 0; n < r * 1.4; n++) {
        chunks.push({
          x: x + (Math.random() - 0.5) * r,
          y: y + (Math.random() - 0.5) * r,
          vx: (Math.random() - 0.5) * 200,
          vy: -40 - Math.random() * 140,
          r: Math.random() * 2.4 + 1,
          life: 0.7 + Math.random() * 0.6,
        });
      }
    }

    function ballY(b) {
      const x = pile.left + b.u;
      return baseAt(x) - heights[cellAt(x)] - b.r * 0.8;
    }

    function makeBall(x) {
      const b = {
        u: x - pile.left,
        v: 0,
        r: 4,
        angle: 0,
        edge: Array.from({ length: 16 }, () => 0.94 + Math.random() * 0.1),
      };
      balls.push(b);
      if (balls.length > 4) balls.shift();
      return b;
    }

    function release() {
      if (held && held.r < 6) balls = balls.filter((b) => b !== held);
      held = null;
    }

    const ballNear = (x, pad) =>
      balls.find((b) => !b.falling && Math.abs(pile.left + b.u - x) < b.r + pad);

    function inZone(x, y) {
      if (x < pile.left - 24 || x > pile.left + pile.width + 24) return false;
      const near = clamp(x, pile.left, pile.left + pile.width);
      const base = baseAt(near);
      const ball = held || ballNear(near, 12);
      const tall = Math.max(heights[cellAt(near)], ball ? ball.r * 1.8 : 0);
      return y >= base - tall - 16 && y <= base + 6;
    }

    const where = (b) => b.falling
      ? { x: b.falling.x, y: b.falling.y }
      : { x: pile.left + b.u, y: ballY(b) };

    // a resting ball pushed past the end of the input drops off
    function dropIfOff(b) {
      if (b.falling || (b.u >= 0 && b.u <= pile.width)) return;
      const x = pile.left + b.u;
      b.falling = { x, y: baseAt(clamp(x, pile.left, pile.left + pile.width)) - b.r, vx: b.v, vy: 0 };
      if (held === b) held = null;
    }

    function shift(b, dx, dy) {
      if (b.falling) {
        b.falling.x += dx;
        b.falling.y += dy;
      } else {
        b.u += dx;
      }
    }

    function push(b, dvx, dvy) {
      if (b.falling) {
        b.falling.vx += dvx;
        b.falling.vy += dvy;
      } else {
        b.v += dvx;
      }
    }

    // balls never sit inside each other: hard hits burst both, soft hits shove
    function collide() {
      if (!pile) return;
      const dead = new Set();

      for (let pass = 0; pass < 3; pass++) {
        for (let i = 0; i < balls.length; i++) {
          for (let j = i + 1; j < balls.length; j++) {
            const a = balls[i], b = balls[j];
            if (dead.has(a) || dead.has(b)) continue;

            const pa = where(a), pb = where(b);
            const dx = pb.x - pa.x, dy = pb.y - pa.y;
            const dist = Math.hypot(dx, dy);
            const min = a.r + b.r;
            if (dist >= min - 0.5) continue;

            const nx = dist ? dx / dist : 1;
            const ny = dist ? dy / dist : 0;
            const va = a.falling ? [a.falling.vx, a.falling.vy] : [a.v, 0];
            const vb = b.falling ? [b.falling.vx, b.falling.vy] : [b.v, 0];
            const impact = (va[0] - vb[0]) * nx + (va[1] - vb[1]) * ny;

            if (impact > SMASH_SPEED) {
              burst(pa.x, pa.y, a.r);
              burst(pb.x, pb.y, b.r);
              dead.add(a);
              dead.add(b);
              continue;
            }

            // the ball under your finger stays put, the other one moves
            const ia = a === held ? 0 : 1 / (a.r * a.r);
            const ib = b === held ? 0 : 1 / (b.r * b.r);
            const shareA = ia / (ia + ib);

            if (!a.falling && !b.falling) {
              const need = Math.sqrt(Math.max(min * min - dy * dy, 0)) - Math.abs(dx);
              const dir = Math.sign(dx) || 1;
              shift(a, -dir * need * shareA, 0);
              shift(b, dir * need * (1 - shareA), 0);
            } else {
              // a resting ball holds its ground; the flying one bounces off
              let share = shareA;
              if (a.falling && !b.falling) share = 1;
              if (b.falling && !a.falling) share = 0;
              const overlap = min - dist;
              shift(a, -nx * overlap * share, -ny * overlap * share);
              shift(b, nx * overlap * (1 - share), ny * overlap * (1 - share));
            }

            if (impact > 0) {
              const force = ((1 + BOUNCE) * impact) / (ia + ib);
              push(a, -force * ia * nx, -force * ia * ny);
              push(b, force * ib * nx, force * ib * ny);
            }

            dropIfOff(a);
            dropIfOff(b);
          }
        }
      }

      if (dead.size) {
        balls = balls.filter((b) => !dead.has(b));
        if (dead.has(held)) held = null;
      }
    }

    function stepBalls(dt) {
      for (const b of balls) {
        if (b.falling) continue;
        if (b === held) { b.v *= Math.exp(-10 * dt); continue; }
        if (Math.abs(b.v) < 4) { b.v = 0; continue; }
        b.u += b.v * dt;
        b.angle += (b.v * dt) / b.r;
        b.v *= Math.exp(-3 * dt);
        dropIfOff(b);
      }
      collide();
    }

    // a hard swipe throws the snow and any balls in its path into the air
    function fling(x0, x1, speed) {
      const vx = clamp(speed, -2.5, 2.5) * 320;
      const lo = Math.min(x0, x1), hi = Math.max(x0, x1);
      const first = Math.max(cellAt(lo) - 2, 0);
      const lastCell = Math.min(cellAt(hi) + 2, heights.length - 1);

      for (let i = first; i <= lastCell; i++) {
        const lost = heights[i];
        if (lost < 1) continue;
        heights[i] = 0;
        const x = pile.left + i * CELL;
        for (let n = 0; n < lost / 5; n++) {
          chunks.push({
            x,
            y: baseAt(x) - Math.random() * lost,
            vx: vx * (0.4 + Math.random() * 0.9),
            vy: -140 - Math.random() * 320,
            r: Math.random() * 2.6 + 1,
            life: 1 + Math.random() * 0.9,
          });
        }
      }

      for (const b of balls) {
        if (b.falling) continue;
        const x = pile.left + b.u;
        if (x < lo - b.r - 12 || x > hi + b.r + 12) continue;
        b.falling = { x, y: ballY(b), vx: vx * 1.4, vy: -260 - Math.random() * 160 };
        if (held === b) held = null;
      }
    }

    function roll(x, y, time) {
      const from = px, fromY = py;
      const since = Math.max(time - pt, 8);
      px = x;
      py = y;
      pt = time;
      if (!on || show || from === null || !(pile = findPile())) return false;

      const speed = (x - from) / since;
      if (Math.abs(speed) >= FLING && Math.abs(x - from) > 6) {
        // a fast finger jumps far between events, so check the whole path
        const crossed = [0, 0.25, 0.5, 0.75, 1].some((k) =>
          inZone(from + (x - from) * k, fromY + (y - fromY) * k));
        if (crossed) {
          if (heights.some((v) => v > 2) || balls.length) grip = true;
          fling(from, x, speed);
          return true;
        }
      }

      if (!inZone(x, y)) { release(); return false; }
      if (held && (!balls.includes(held) || Math.abs(pile.left + held.u - x) > 70)) release();
      if (!held) {
        held = ballNear(x, 12) || null;
        if (!held && x > pile.left && x < pile.left + pile.width && heights[cellAt(x)] > 3) {
          held = makeBall(x);
        }
      }
      if (!held) return false;
      grip = true;

      const ball = held;
      const old = pile.left + ball.u;
      ball.u = x - pile.left;
      ball.v = ((x - old) / since) * 1000;
      ball.angle += (x - old) / ball.r;

      // stop a quick roll from skipping through another ball
      for (const b of balls) {
        if (b === ball || b.falling) continue;
        const at = pile.left + b.u;
        if ((at - old) * (at - x) < 0) b.u = ball.u + Math.sign(x - old);
      }

      if (x < pile.left || x > pile.left + pile.width) {
        dropIfOff(ball);
        return true;
      }

      const first = cellAt(Math.min(old, x));
      const lastCell = cellAt(Math.max(old, x));
      for (let i = first; i <= lastCell && ball.r < BALL_MAX; i++) {
        const take = heights[i] * 0.75;
        heights[i] -= take;
        ball.r = Math.min(BALL_MAX, Math.sqrt(ball.r * ball.r + (take * CELL) / Math.PI));
      }
      collide();
      return true;
    }

    function tap(x, y) {
      if (!on || show || !(pile = findPile())) return;
      const hit = balls.find((b) => !b.falling && Math.hypot(pile.left + b.u - x, ballY(b) - y) < b.r + 6);
      if (hit) {
        burst(x, y, hit.r);
        balls = balls.filter((b) => b !== hit);
        if (held === hit) held = null;
        return;
      }
      smash(x, y);
    }

    function drawBalls(dt) {
      balls = balls.filter((b) => {
        let x, y;
        if (b.falling) {
          const f = b.falling;
          f.vy += 700 * dt;
          f.x += f.vx * dt;
          f.y += f.vy * dt;
          b.angle += (f.vx * dt) / b.r;
          x = f.x;
          y = f.y;
          if (x < -b.r || x > w + b.r) return false;
          if (y > h - b.r) { burst(x, h - b.r, b.r); return false; }
        } else {
          if (!pile) return true;
          x = pile.left + b.u;
          y = ballY(b);
        }
        ctx.globalAlpha = 1;
        ctx.fillStyle = "#eeeef0";
        ctx.beginPath();
        b.edge.forEach((k, i) => {
          const a = b.angle + (i / b.edge.length) * Math.PI * 2;
          ctx.lineTo(x + Math.cos(a) * b.r * k, y + Math.sin(a) * b.r * k);
        });
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "#cfd0d6";
        for (const [turn, far, size] of [[0, 0.6, 0.09], [1.1, 0.3, 0.05], [3.6, 0.65, 0.06]]) {
          const a = b.angle + turn;
          drawDot(x + Math.cos(a) * b.r * far, y + Math.sin(a) * b.r * far, b.r * size);
        }
        return true;
      });
    }

    const acted = () => { lastAction = Date.now(); };
    for (const type of ["pointerdown", "wheel", "touchmove"]) {
      document.addEventListener(type, acted, { capture: true, passive: true });
    }

    document.addEventListener("keydown", (e) => {
      lastKey = Date.now();
      if (e.key === "Escape") dismiss();
    }, true);

    canvas.addEventListener("click", (e) => {
      e.stopPropagation();
      dismiss();
    });

    document.addEventListener("pointerdown", (e) => {
      press = { x: e.clientX, y: e.clientY };
      px = e.clientX;
      py = e.clientY;
      pt = e.timeStamp;
      grip = false;
    }, true);

    document.addEventListener("pointermove", (e) => roll(e.clientX, e.clientY, e.timeStamp), true);

    document.addEventListener("pointerup", (e) => {
      if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) < 6) tap(e.clientX, e.clientY);
      press = null;
      grip = false;
      if (e.pointerType === "touch") { release(); px = null; }
    }, true);

    document.addEventListener("pointercancel", () => { press = null; px = null; grip = false; release(); }, true);

    document.addEventListener("touchmove", (e) => {
      if ((held || grip) && e.cancelable) e.preventDefault();
    }, { passive: false });

    function resize() {
      const dpr = window.devicePixelRatio || 1;
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (on !== false) seed();
    }

    function seed() {
      const count = Math.round(clamp(w / 12, 35, 130));
      flakes = Array.from({ length: count }, () => makeFlake());
    }

    function draw(time) {
      const dt = clamp((time - last) / 1000, 0, 0.05);
      last = time;
      ctx.clearRect(0, 0, w, h);

      if (!on) {
        drawSuction(dt);
        if (sucked.length) frame = requestAnimationFrame(draw);
        else canvas.style.display = "none";
        return;
      }

      if (show) {
        drawXmas(dt);
        frame = requestAnimationFrame(draw);
        return;
      }

      pile = findPile();

      const back = outro ? ease(clamp(outro.t / OUTRO, 0, 1)) : 1;
      if (outro) drawBackdrop((1 - back) * DIM);

      const zones = [...document.querySelectorAll("[data-snow], [data-snows]")]
        .map((el) => el.getBoundingClientRect())
        .filter((r) => r.width > 0 && r.height > 0);

      ctx.save();
      if (zones.length) {
        ctx.beginPath();
        for (const r of zones) ctx.rect(r.left, r.top, r.width, r.height);
        ctx.clip();
      }

      ctx.fillStyle = "#ddd";
      const launching = [];

      for (const f of flakes) {
        if (f.launch) { launching.push(f); continue; }
        const before = f.y;
        f.y += f.speed * dt;
        f.phase += dt * 0.6;
        if (f.y > h + 4) Object.assign(f, makeFlake(-4));

        const x = f.x + Math.sin(f.phase) * f.sway;
        if (pile && x >= pile.left && x <= pile.left + pile.width) {
          const surface = baseAt(x) - heights[cellAt(x)];
          if (before < surface && f.y >= surface) {
            deposit(x);
            Object.assign(f, makeFlake(-4));
            continue;
          }
        }
        f.cx = x;
        f.cy = f.y;
        ctx.globalAlpha = f.alpha * back;
        drawShape(f.shape, x, f.y);
      }
      ctx.restore();

      for (const f of launching) {
        const l = f.launch;
        l.t += dt;
        const k = clamp(l.t / l.dur, 0, 1);
        const e = 1 - Math.pow(1 - k, 3);
        const tx = f.x + Math.sin(f.phase) * f.sway;
        f.cx = l.x + (tx - l.x) * e;
        f.cy = l.y + (f.y - l.y) * e - Math.sin(Math.PI * k) * l.lift;
        if (k >= 1) f.launch = null;
        if (l.t < 0) continue;
        ctx.fillStyle = "#fff";
        ctx.globalAlpha = f.alpha + (1 - f.alpha) * (1 - k);
        drawShape(f.shape, f.cx, f.cy, 1 + (1 - k) * 1.2);
      }

      if (pile) {
        settle();
        drawPile();
        stepBalls(dt);
      }
      drawBalls(dt);
      drawChunks(dt);
      if (outro) drawOutroWords(dt);
      frame = requestAnimationFrame(draw);
    }

    btn.type = "button";
    btn.setAttribute("aria-label", "Toggle snow");
    btn.innerHTML = `
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor"
           stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
        <path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7M9 3.5l3 2.5 3-2.5M9 20.5l3-2.5 3 2.5
                 M3 10.5l3.5-1.5L6 5M18 19l-.5-4 3.5-1.5M3 13.5L6.5 15 6 19M18 5l-.5 4 3.5 1.5"/>
      </svg>`;
    btn.className = "gleyo-glass";
    btn.style.cssText = `
      position:fixed;width:${SIZE}px;height:${SIZE}px;border-radius:50%;padding:0;
      display:flex;align-items:center;justify-content:center;cursor:grab;
      z-index:999995;touch-action:none;-webkit-touch-callout:none;user-select:none;-webkit-user-select:none;`;
    document.body.appendChild(btn);

    function setSnow(value, animate) {
      const moving = animate && !reduced();
      cancelAnimationFrame(frame);

      if (!value && moving) suck();

      on = value;
      btn.setAttribute("aria-pressed", String(on));
      btn.style.opacity = on ? "1" : ".55";

      if (!on) {
        if (show || btn.style.top === GAP + "px") setTimeout(place, 1500);
        stopSong();
        canvas.style.pointerEvents = "none";
        show = null;
        outro = null;
      }

      if (on) {
        sucked = [];
        if (moving) {
          seed();
          chunks = [];
          burstOut();
        } else if (!flakes.length) {
          seed();
        }
      }

      canvas.style.display = on || sucked.length ? "block" : "none";
      if (on || sucked.length) {
        last = performance.now();
        frame = requestAnimationFrame(draw);
      }
    }

    let pos = { side: "right", ratio: 0.65 };
    try {
      const saved = JSON.parse(read(POS_KEY));
      if (saved && saved.side) pos = saved;
    } catch (_) {}

    function place() {
      const maxX = window.innerWidth - SIZE - GAP;
      const maxY = window.innerHeight - SIZE - GAP;
      let x = clamp(pos.ratio * window.innerWidth, GAP, maxX);
      let y = clamp(pos.ratio * window.innerHeight, GAP, maxY);
      if (pos.side === "left") x = GAP;
      if (pos.side === "right") x = maxX;
      if (pos.side === "top") y = GAP;
      if (pos.side === "bottom") y = maxY;
      btn.style.left = x + "px";
      btn.style.top = y + "px";
    }

    function park() {
      btn.style.transition = "left .3s ease, top .3s ease";
      btn.style.left = window.innerWidth - SIZE - GAP + "px";
      btn.style.top = GAP + "px";
    }

    let drag = null, moved = false, hold = null;

    btn.addEventListener("contextmenu", (e) => e.preventDefault());

    btn.addEventListener("pointerdown", (e) => {
      const r = btn.getBoundingClientRect();
      drag = { sx: e.clientX, sy: e.clientY, dx: e.clientX - r.left, dy: e.clientY - r.top };
      moved = false;
      btn.style.transition = "none";
      btn.setPointerCapture(e.pointerId);
      clearTimeout(hold);
      hold = setTimeout(() => {
        moved = true;
        drag = null;
        pulse(1.3, 300);
        window.gleyoXmas();
      }, 1200);
    });

    btn.addEventListener("pointermove", (e) => {
      if (!drag) return;
      if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 6) moved = true;
      if (!moved) return;
      clearTimeout(hold);
      btn.style.cursor = "grabbing";
      btn.style.left = clamp(e.clientX - drag.dx, GAP, window.innerWidth - SIZE - GAP) + "px";
      btn.style.top = clamp(e.clientY - drag.dy, GAP, window.innerHeight - SIZE - GAP) + "px";
    });

    function endDrag() {
      clearTimeout(hold);
      if (!drag) return;
      drag = null;
      btn.style.cursor = "grab";
      if (!moved) return;

      const r = btn.getBoundingClientRect();
      const distance = {
        left: r.left,
        right: window.innerWidth - r.right,
        top: r.top,
        bottom: window.innerHeight - r.bottom,
      };
      const side = Object.keys(distance).sort((a, b) => distance[a] - distance[b])[0];
      const ratio = side === "left" || side === "right"
        ? r.top / window.innerHeight
        : r.left / window.innerWidth;

      pos = { side, ratio };
      write(POS_KEY, JSON.stringify(pos));
      btn.style.transition = "left .3s ease, top .3s ease";
      place();
    }

    btn.addEventListener("pointerup", endDrag);
    btn.addEventListener("pointercancel", endDrag);

    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (moved) { moved = false; return; }
      setSnow(!on, true);
      write(ON_KEY, on ? "1" : "0");
    });

    window.addEventListener("resize", () => {
      resize();
      place();
      if (show || outro) park();
    });

    resize();
    place();

    const saved = read(ON_KEY);
    setSnow(saved === null ? !reduced() : saved === "1", false);

    const d = new Date();
    if (due() || (d.getMonth() === 11 && d.getDate() === 24)) {
      loadSong();
      loadNames();
    }

    setInterval(tryXmas, 3000);

    window.gleyoXmas = async () => {
      if (show || outro) return;
      if (!on) setSnow(true, false);
      stopSong();
      const [loaded] = await Promise.all([loadSong(), loadNames()]);
      if (show || gate) return;
      if (!loaded) {
        showGreeting(true);
        return note("No sound: " + songError);
      }
      askForTap(loaded, true);
    };
  }

  if (document.body) start();
  else document.addEventListener("DOMContentLoaded", start);
})();

(function () {
  if (document.currentScript?.dataset.auth !== "1") return;

  if (window.__INAPP_JS_LOADED__) {
    console.warn("inapp-socket.js already loaded, skipping duplicate load");
    return;
  }
  window.__INAPP_JS_LOADED__ = true;

  const NOTIFICATION_AUTO_CLOSE_MS = 7000;
  const PUSH_DISMISS_KEY = "gleyo_push_dismissed_at";
  const PUSH_DISMISS_DAYS = 30;

  function isPushDismissed() {
    try {
      const raw = localStorage.getItem(PUSH_DISMISS_KEY);
      if (!raw) return false;
      const at = Number(raw);
      if (!at || isNaN(at)) return false;
      const maxAge = PUSH_DISMISS_DAYS * 24 * 60 * 60 * 1000;
      if (Date.now() - at > maxAge) {
        localStorage.removeItem(PUSH_DISMISS_KEY);
        return false;
      }
      return true;
    } catch (_) {
      return !!sessionStorage.getItem("push_dismissed");
    }
  }

  function setPushDismissed() {
    try {
      localStorage.setItem(PUSH_DISMISS_KEY, String(Date.now()));
    } catch (_) {
      try {
        sessionStorage.setItem("push_dismissed", "1");
      } catch (__) {}
    }
  }

  function navigateTo(url) {
    window.location.href = url;
  }
  window.navigateTo = navigateTo;

  function forceReflow() {
    setTimeout(() => {
      window.scrollTo(0, window.scrollY + 1);
      window.scrollTo(0, window.scrollY - 1);
      document.body.style.minHeight = window.innerHeight + "px";
    }, 50);
  }

  function handleFocusOut(e) {
    const el = e.target;

    if (
      el.tagName === "INPUT" ||
      el.tagName === "TEXTAREA" ||
      el.isContentEditable
    ) {
      forceReflow();
    }
  }

  document.addEventListener("focusout", handleFocusOut);

  function ensureEdgeStyles() {
    if (document.getElementById("gl-edge-styles")) return;

    const style = document.createElement("style");
    style.id = "gl-edge-styles";
    style.textContent = `
      .gl-edge::before {
        content: "";
        position: absolute;
        inset: 0;
        padding: 0.3px;
        border-radius: inherit;
        background: linear-gradient(
          135deg,
          var(--edge-hi-strong, rgba(255,255,255,.55)) 0%,
          var(--edge-lo-strong, rgba(255,255,255,.10)) 28%,
          var(--edge-lo-strong, rgba(255,255,255,.10)) 72%,
          var(--edge-hi-strong, rgba(255,255,255,.55)) 100%
        );
        -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
        mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
        -webkit-mask-composite: xor;
        mask-composite: exclude;
        pointer-events: none;
      }
    `;
    document.head.appendChild(style);
  }


  function loadSocketIO() {
    if (window.io) return Promise.resolve();

    return new Promise((resolve) => {
      const s = document.createElement("script");
      s.src = "/static/js/socket.io.js";
      s.onload = resolve;
      document.head.appendChild(s);
    });
  }

  if (!window.__INAPP_SOCKET__) {
    window.__INAPP_SOCKET__ = true;

    loadSocketIO().then(() => {
      const socket = io({
        transports: ["websocket"],
        withCredentials: true,
        upgrade: false,
        rememberUpgrade: true,
        reconnection: true,
        reconnectionAttempts: Infinity,
        reconnectionDelay: 500,
        reconnectionDelayMax: 5000,
        timeout: 10000,
      });

      window.__SOCKET__ = socket;

      let hasConnectedOnce = false;
      let checking = false;
      let lastCheck = 0;

      function emitResync() {
        window.dispatchEvent(new CustomEvent("socket:resync"));
      }

      socket.on("connect", () => {
        console.log("🔌 In-app socket connected:", socket.id);
        if (hasConnectedOnce) {
          emitResync();
        }
        hasConnectedOnce = true;
      });

      socket.on("disconnect", (reason) => {
        console.log("🔌 In-app socket disconnected:", reason);
        if (reason === "io server disconnect") {
          socket.connect();
        }
      });

      function ensureConnected() {
        const now = Date.now();
        if (now - lastCheck < 800) return;
        lastCheck = now;

        if (!socket.connected) {
          socket.connect();
          return;
        }

        if (checking) return;
        checking = true;

        socket.timeout(4000).emit("client_ping", (err) => {
          checking = false;
          if (err) {
            socket.disconnect();
            socket.connect();
          } else {
            emitResync();
          }
        });
      }

      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") {
          ensureConnected();
        }
      });

      window.addEventListener("pageshow", (e) => {
        if (e.persisted) {
          socket.disconnect();
          socket.connect();
        } else {
          ensureConnected();
        }
      });

      window.addEventListener("focus", ensureConnected);
      window.addEventListener("online", () => {
        socket.disconnect();
        socket.connect();
      });

      socket.on("community_publish_notification", (payload) => {
        const active = window.CurrentActiveChat;

        if (!active || !active.communityId) {
          showTopCommunityModal(payload);
          return;
        }

        const sameCommunity =
          String(active.communityId) === String(payload.community_id);

        const isSameChannel =
          sameCommunity &&
          payload.channel_uuid &&
          active.channelUuid &&
          active.channelUuid === payload.channel_uuid;

        if (isSameChannel) return;

        showTopCommunityModal(payload);
      });

      socket.on("community_notification", (payload) => {
        if (payload.type === "community_publish") return;
        const active = window.CurrentActiveChat;

        if (!active || !active.communityId) {
          showTopCommunityModal(payload);
          return;
        }

        const sameCommunity =
          String(active.communityId) === String(payload.community_id);

        const isSameChannelChat =
          sameCommunity &&
          payload.channel_uuid &&
          active.channelUuid &&
          active.channelUuid === payload.channel_uuid;

        const isSameTicketChat =
          sameCommunity &&
          payload.ticket_uuid &&
          active.ticketUuid &&
          active.ticketUuid === payload.ticket_uuid;

        if (isSameChannelChat || isSameTicketChat) {
          return;
        }

        showTopCommunityModal(payload);
      });

      function setOnlineCount(value) {
        const el = document.getElementById("Oniline-counter");
        if (!el) return;

        if (value === null || value === undefined || isNaN(value)) {
          el.textContent = "";
          return;
        }

        el.textContent = `${Number(value).toLocaleString()} Online`;
      }

      socket.on("online_count_update", (data) => {
        const count = data?.count;

        const liveEl = document.getElementById("liveCount");
        if (liveEl) liveEl.textContent = count;

        setOnlineCount(count);
      });
    });
  }


  function getCommunitySlug() {
    const path = window.location.pathname.split("/").filter(Boolean);
    return path.length ? path[0] : null;
  }

  function isPreviewCommunity() {
    const slug = getCommunitySlug();
    return slug === "chat";
  }

  function openFromNotification(data) {
    const { community_id, community_slug, channel_uuid } = data;
    const current = window.CurrentActiveChat || {};

    if (data.ticket_uuid) {
      window.openTicketFromNotification?.(community_id, data.ticket_uuid);
      return;
    }

    if (current.communityId !== community_id) {
      const communityEl = document.querySelector(
        `.logo-communities[data-community-id="${community_id}"]`
      );

      if (communityEl) {
        communityEl.click();
      }
    }

    setTimeout(() => {
      const ch = document.querySelector(
        `.channel[data-channel-uuid="${channel_uuid}"]`
      );

      if (ch) {
        ch.click();
      }
    }, 120);
  }

  function animateModalOut(modal, isDesktop, done) {
    modal._closing = true;
    if (modal._cleanup) modal._cleanup();

    modal.style.opacity = "0";

    if (isDesktop) {
      modal.style.right = "-460px";
    } else {
      modal.style.top = "-140px";
      modal.style.transform = "translateX(-50%)";
    }

    clearInterval(modal._timeInterval);

    setTimeout(() => {
      modal.remove();
      done && done();
    }, 450);
  }

  function handleNotificationNavigation(data) {
    const isPreview = isPreviewCommunity();

    if (isPreview) {
      openFromNotification(data);
      return;
    }

    if (data.ticket_uuid) {
      const base = data.community_slug ? `/chat/${data.community_slug}` : "/chat";
      window.location.href =
        `${base}?community=${data.community_id}&ticket=${encodeURIComponent(data.ticket_uuid)}`;
      return;
    }

    if (data.link) {
      window.location.href = data.link;
    }
  }

  function buildNotificationText(data) {
    const text = (data.content || "").trim();
    const name =
      typeof data.sender_name === "string" ? data.sender_name.trim() : "";
    const files = Array.isArray(data.files) ? data.files : [];

    if (text) {
      return name ? `${name}: ${text}` : text;
    }

    const who = name || "Someone";

    const isVoice =
      !!data.audio ||
      data.message_kind === "voice" ||
      (files.length === 1 && files[0].type === "voice");

    if (isVoice) {
      return `${who} sent a voice message`;
    }

    if (files.length > 1) {
      return `📎 ${who} sent ${files.length} attachments`;
    }

    if (files.length === 1) {
      return `📎 ${who} sent an attachment`;
    }

    return name ? `${name}: ` : "";
  }

  function showTopCommunityModal(data) {
    const existing = document.getElementById("community-top-modal");
    if (existing) {
      const isDesktopExisting =
        window.matchMedia("(min-width: 992px)").matches;

      animateModalOut(existing, isDesktopExisting, () => {
        showTopCommunityModal(data);
      });

      return;
    }

    const isDesktop = window.matchMedia("(min-width: 992px)").matches;

    ensureEdgeStyles();

    const modal = document.createElement("div");
    modal.id = "community-top-modal";
    modal.className = "gl-edge";

    modal.style.cssText = `
      position: fixed;
      width: min(94%, 420px);

      background: linear-gradient(
        180deg,
        rgba(91, 88, 88, 0.16),
        rgba(255, 255, 255, 0.08)
      );

      backdrop-filter: blur(26px) saturate(170%);
      -webkit-backdrop-filter: blur(26px) saturate(170%);
      border: none;

      padding: 16px 16px;
      color: #fff;

      box-shadow: 0 18px 40px rgba(0,0,0,.35);

      z-index: 999999;
      opacity: 0;

      font-family: -apple-system, BlinkMacSystemFont, system-ui, sans-serif;

      transition:
        top .45s cubic-bezier(.2,.8,.2,1),
        right .45s cubic-bezier(.2,.8,.2,1),
        opacity .3s ease;
    `;

    if (isDesktop) {
      modal.style.bottom = "100px";
      modal.style.right = "-460px";
      modal.style.borderRadius = "24px 24px 6px 24px";
    } else {
      modal.style.top = "-120px";
      modal.style.left = "50%";
      modal.style.transform = "translateX(-50%)";
      modal.style.paddingBottom = "15px";
      modal.style.borderRadius = "25px";
    }

    const createdAt = new Date(data.created_at + "Z");

    modal.innerHTML = `
      ${isDesktop ? `
        <button id="community-modal-close" style="
          position:absolute;
          top:10px;
          right:12px;
          width:26px;
          height:26px;
          border-radius:50%;
          border:none;
          background:rgba(255,255,255,.08);
          color:#fff;
          font-size:15px;
          cursor:pointer;
          display:flex;
          align-items:center;
          justify-content:center;
        ">✕</button>
      ` : ""}

      <div style="display:flex; gap:14px; min-width:0; padding:0; margin:0">

        <div style="
          display:flex;
          align-items:center;
          justify-content:center;
          align-self:center;
          flex-shrink:0;
        ">
          <img
            src="${data.community_logo || "/static/img/default-community.png"}"
            style="
              width:40px;
              height:40px;
              border-radius:50%;
              object-fit:cover;
            "
          />
        </div>

        <div style="flex:1; min-width:0; display:flex; flex-direction:column; gap:4px; padding:0; margin:0">

          <div style="
            display:flex;
            align-items:center;
            gap:8px;
            padding-right:${isDesktop ? "34px" : "0"};
          ">
            <div style="
              font-size:14.5px;
              font-weight:600;
              white-space:nowrap;
              overflow:hidden;
              text-overflow:ellipsis;
              flex:1;
            ">${escapeHtml(data.community_name)}</div>

            <div id="community-modal-time" style="font-size:11.5px; opacity:.55; flex-shrink:0;"></div>
          </div>

          <div style="
            font-size:15px;
            opacity:.92;
            display:-webkit-box;
            -webkit-box-orient:vertical;
            -webkit-line-clamp:4;
            padding:0;
            margin:0;
            white-space:pre-wrap;
            overflow:hidden;
            word-break:break-word;
            line-height:1.35;
          ">${escapeHtml(buildNotificationText(data))}</div>

        </div>
      </div>
    `;

    document.body.appendChild(modal);

    const timeEl = modal.querySelector("#community-modal-time");
    function updateTime() {
      timeEl.textContent = formatTimeAgo(createdAt);
    }
    updateTime();
    modal._timeInterval = setInterval(updateTime, 60000);

    function clearAutoClose() {
      if (modal._autoCloseTimeout) {
        clearTimeout(modal._autoCloseTimeout);
        modal._autoCloseTimeout = null;
      }
    }

    function startAutoClose() {
      clearAutoClose();

      if (modal._closing) return;

      if (document.visibilityState !== "visible") return;

      modal._autoCloseTimeout = setTimeout(() => {
        modal._autoCloseTimeout = null;
        if (!modal.isConnected || modal._closing) return;
        animateModalOut(modal, isDesktop);
      }, NOTIFICATION_AUTO_CLOSE_MS);
    }

    function onVisibilityChange() {
      if (modal._closing) return;

      if (document.visibilityState === "visible") {
        updateTime();
        startAutoClose();
      } else {
        clearAutoClose();
      }
    }

    document.addEventListener("visibilitychange", onVisibilityChange);

    modal._cleanup = () => {
      clearAutoClose();
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };

    startAutoClose();

    requestAnimationFrame(() => {
      modal.style.opacity = "1";
      if (isDesktop) {
        modal.style.right = "24px";
      } else {
        modal.style.top = "14px";
      }
    });

    if (isDesktop) {
      modal.querySelector("#community-modal-close").onclick = (e) => {
        e.stopPropagation();
        animateModalOut(modal, isDesktop);
      };
    }

    function lockBodyScrollMain() {
      document.documentElement.style.overflow = "hidden";
      document.body.style.overflow = "hidden";
    }

    function unlockBodyScrollMain() {
      document.documentElement.style.overflow = "";
      document.body.style.overflow = "";
    }

    let didMove = false;

    if (data.link || data.ticket_uuid) {
      modal.style.cursor = "pointer";

      modal.addEventListener("click", () => {
        if (didMove) return;
        if (modal._closing) return;

        handleNotificationNavigation(data);

        if (isPreviewCommunity()) {
          animateModalOut(modal, isDesktop);
        }
      });
    }

    if (!isDesktop) {
      let startY = 0;
      let currentY = 0;
      let isSwiping = false;

      modal.addEventListener(
        "touchstart",
        (e) => {
          startY = e.touches[0].clientY;
          currentY = startY;
          isSwiping = true;
          didMove = false;

          clearAutoClose();

          modal.style.transition = "none";
          lockBodyScrollMain();
        },
        { passive: false }
      );

      modal.addEventListener(
        "touchmove",
        (e) => {
          if (!isSwiping) return;

          currentY = e.touches[0].clientY;
          const delta = startY - currentY;

          if (Math.abs(delta) > 5) didMove = true;

          if (delta > 0) {
            e.preventDefault();

            modal.style.transform = `translateX(-50%) translateY(${-Math.min(
              delta,
              140
            )}px)`;
          }
        },
        { passive: false }
      );

      modal.addEventListener(
        "touchend",
        () => {
          const delta = startY - currentY;
          isSwiping = false;

          modal.style.transition =
            "top .45s cubic-bezier(.2,.8,.2,1), opacity .3s ease, transform .3s ease";

          unlockBodyScrollMain();

          if (delta > 80) {
            animateModalOut(modal, isDesktop);
          } else {
            modal.style.transform = "translateX(-50%) translateY(0)";
            startAutoClose();
          }

          setTimeout(() => {
            didMove = false;
          }, 300);
        },
        { passive: false }
      );

      modal.addEventListener(
        "touchcancel",
        () => {
          unlockBodyScrollMain();
          isSwiping = false;
          startAutoClose();
        },
        { passive: false }
      );
    }
  }

  function formatTimeAgo(date) {
    const diff = Math.floor((Date.now() - date.getTime()) / 1000);
    if (diff < 10) return "now";
    if (diff < 60) return `${diff}s`;
    if (diff < 3600) return `${Math.floor(diff / 60)}m`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h`;
    return `${Math.floor(diff / 86400)}d`;
  }

  function escapeHtml(text) {
    const div = document.createElement("div");
    div.textContent = text || "";
    return div.innerHTML;
  }


  function isIosUnsupportedPush() {
    const ua = navigator.userAgent || navigator.vendor || window.opera;

    const isIOS =
      /iPad|iPhone|iPod/.test(ua) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      window.navigator.standalone === true;

    return isIOS && !isStandalone;
  }

  let swRegistration = null;
  let __pushInitDone = false;

  function initPushSystem() {
    if (__pushInitDone) return;
    __pushInitDone = true;

    if (isIosUnsupportedPush()) {
      console.log("🚫 iOS push not supported in browser — skipping");
      return;
    }
    if (!("serviceWorker" in navigator)) return;

    navigator.serviceWorker
      .register("/static/sw.js")
      .then(async (reg) => {
        swRegistration = reg;
        setTimeout(checkPushState, 1200);
      })
      .catch((err) => console.error("SW failed", err));
  }

  async function checkPushState() {
    try {
      if (typeof Notification === "undefined") return;
      if (Notification.permission === "denied") return;
      if (isPushDismissed()) return;

      let existingSub = null;

      if (swRegistration) {
        existingSub = await swRegistration.pushManager.getSubscription();
      }

      if (existingSub) {
        const res = await fetch("/api/push/check", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(existingSub),
        });

        const data = await res.json();

        if (!data.exists) {
          showPushBanner();
        }

        return;
      }

      showPushBanner();
    } catch (err) {
      console.error("Push check failed:", err);
    }
  }

  function showPushBanner() {
    if (isIosUnsupportedPush()) return;

    if (typeof Notification !== "undefined" && Notification.permission === "denied") return;

    if (isPushDismissed()) return;

    if (document.getElementById("push-banner")) return;

    ensureEdgeStyles();

    const banner = document.createElement("div");
    banner.id = "push-banner";
    banner.className = "gl-edge";

    banner.innerHTML = `
      <button id="push-close-btn">
        <svg width="12" height="12" style="flex-shrink: 0" viewBox="0 0 24 24" fill="none">
          <path d="M6 6L18 18M18 6L6 18" stroke="white" stroke-width="2" stroke-linecap="round"/>
        </svg>
      </button>

      <span id="push-text">
        ${__th("Get alerts for new replies, mentions & quests instantly")}
      </span>

      <button id="enable-push-btn">${__th("Enable")}</button>
    `;

    document.body.appendChild(banner);

    Object.assign(banner.style, {
      position: "fixed",
      bottom: "20px",
      left: "50%",
      transform: "translateX(-50%)",
      background: "rgba(18, 18, 30, 0.88)",
      backdropFilter: "blur(14px)",
      webkitBackdropFilter: "blur(14px)",
      border: "none",
      color: "#e5e7eb",
      boxShadow: "0 10px 40px rgba(0,0,0,0.4)",
      zIndex: "9998",
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      textAlign: "center",
      gap: "12px",
      fontFamily: "'DM Sans', sans-serif",
      padding: "18px 16px 16px",
      width: "calc(100% - 32px)",
      maxWidth: "420px",
      borderRadius: "20px",
      fontSize: "14px",
    });

    const btn = banner.querySelector("#enable-push-btn");
    const closeBtn = banner.querySelector("#push-close-btn");

    Object.assign(btn.style, {
      background: "#7c6fff",
      color: "#fff",
      border: "none",
      cursor: "pointer",
      width: "100%",
      maxWidth: "140px",
      padding: "10px",
      borderRadius: "20px",
      fontSize: "14px",
      transition: "opacity 0.2s",
    });

    btn.addEventListener("mouseenter", () => {
      btn.style.opacity = "0.85";
    });

    btn.addEventListener("mouseleave", () => {
      btn.style.opacity = "1";
    });

    Object.assign(closeBtn.style, {
      position: "absolute",
      top: "10px",
      right: "10px",
      width: "26px",
      height: "26px",
      borderRadius: "50%",
      background: "rgba(255,255,255,0.08)",
      border: "none",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      cursor: "pointer",
      opacity: "0.8",
      transition: "opacity 0.2s, background 0.2s",
    });

    closeBtn.addEventListener("mouseenter", () => {
      closeBtn.style.opacity = "1";
      closeBtn.style.background = "rgba(255,255,255,0.15)";
    });

    closeBtn.addEventListener("mouseleave", () => {
      closeBtn.style.opacity = "0.8";
      closeBtn.style.background = "rgba(255,255,255,0.08)";
    });

    closeBtn.addEventListener("click", () => {
      setPushDismissed();
      banner.remove();
    });

    btn.addEventListener("click", async () => {
      enablePushNotifications();
    });
  }

  function urlBase64ToUint8Array(base64String) {
    const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding)
      .replace(/-/g, "+")
      .replace(/_/g, "/");

    const rawData = atob(base64);
    return Uint8Array.from([...rawData].map((c) => c.charCodeAt(0)));
  }

  async function enablePushNotifications() {
    try {
      if (!swRegistration) return;

      const perm = await Notification.requestPermission();

      if (perm !== "granted") {
        setPushDismissed();

        const banner = document.getElementById("push-banner");
        if (banner) banner.remove();

        return;
      }

      const existing = await swRegistration.pushManager.getSubscription();
      if (existing) {
        await fetch("/api/push/subscribe", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(existing),
        });

        const banner = document.getElementById("push-banner");
        if (banner) banner.remove();

        console.log("✅ Re-synced existing push subscription to server");
        return;
      }

      const VAPID_PUBLIC_KEY =
        "BK1nuMFllNE7v6giIAeMg0Is1Qc9fWWvKMauCQni1fHR8r0AkiLIob50n6dWLBuruQCdfiwTEZYGu3wOAXQ6cJs";

      const sub = await swRegistration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
      });

      await fetch("/api/push/subscribe", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sub),
      });

      const banner = document.getElementById("push-banner");
      if (banner) banner.remove();

      console.log("✅ Push subscribed");
    } catch (err) {
      console.error("❌ Push error:", err);
    }
  }

  function ensureFontLoaded() {
    if (document.getElementById("dm-sans-font")) return;

    const link = document.createElement("link");
    link.id = "dm-sans-font";
    link.rel = "stylesheet";
    link.href =
      "https://fonts.googleapis.com/css2?family=Syne:wght@400;600;700;800&family=DM+Sans:ital,wght@0,300;0,400;0,500;1,300&display=swap";

    document.head.appendChild(link);
  }
  ensureFontLoaded();

  function getCsrfToken() {
    const meta = document.querySelector('meta[name="csrf-token"]');
    if (meta && meta.content) return meta.content;
    const m = document.cookie.match(/(?:^|;\s*)csrf_token=([^;]+)/);
    return m ? decodeURIComponent(m[1]) : "";
  }

  function skillsPromptHeaders() {
    return {
      "Content-Type": "application/json",
      "X-CSRFToken": getCsrfToken(),
      "X-Requested-With": "XMLHttpRequest",
    };
  }

  async function maybeShowSkillsPrompt() {
    try {
      if (document.getElementById("skills-prompt-modal")) return;

      const res = await fetch("/skills/prompt-status", {
        method: "GET",
        credentials: "include",
        cache: "no-store",
        headers: skillsPromptHeaders(),
      });
      if (!res.ok) return;

      const data = await res.json();
      if (!data || data.type !== "skills_prompt" || !data.show) return;

      if (document.getElementById("skills-prompt-modal")) return;
      showSkillsPromptModal(data);
    } catch (err) {
      console.error("Skills prompt check failed:", err);
    }
  }

  async function dismissSkillsPromptForever() {
    try {
      const res = await fetch("/skills/prompt-dismiss", {
        method: "POST",
        credentials: "include",
        headers: skillsPromptHeaders(),
        body: JSON.stringify({}),
      });
      if (!res.ok) {
        console.error("Skills dismiss failed:", res.status, await res.text());
      }
    } catch (err) {
      console.error("Skills prompt dismiss failed:", err);
    }
  }

  function showSkillsPromptModal(data) {
    ensureEdgeStyles();

    const options = Array.isArray(data.options) ? data.options : [];
    const maxSkills = Number(data.max_skills) || 5;
    const selected = new Set();
    let saving = false;

    const overlay = document.createElement("div");
    overlay.id = "skills-prompt-modal";
    Object.assign(overlay.style, {
      position: "fixed",
      inset: "0",
      background: "rgba(0,0,0,.55)",
      backdropFilter: "blur(4px)",
      webkitBackdropFilter: "blur(4px)",
      zIndex: "999998",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      padding: "16px",
      opacity: "0",
      transition: "opacity .3s ease",
      fontFamily: "'DM Sans', -apple-system, system-ui, sans-serif",
    });

    const card = document.createElement("div");
    card.className = "gl-edge";
    Object.assign(card.style, {
      position: "relative",
      width: "100%",
      maxWidth: "420px",
      maxHeight: "90vh",
      display: "flex",
      flexDirection: "column",
      borderRadius: "24px",
      background: "#26273caf",
      color: "#e5e7eb",
      padding: "24px 20px 18px",
      boxShadow: "0 18px 40px rgba(0,0,0,.45)",
      transform: "translateY(12px) scale(.98)",
      transition: "transform .3s cubic-bezier(.2,.8,.2,1)",
    });

    const chipsHtml = options
      .map(
        (o) => `
        <button type="button" class="skills-chip" data-slug="${escapeHtml(o.slug)}" style="
          padding:8px 14px; border-radius:999px; cursor:pointer;
          border:1px solid rgba(255,255,255,.18); background:rgba(255,255,255,.06);
          color:#e5e7eb; font-size:13.5px; font-family:inherit;
          transition:background .15s, border-color .15s, opacity .15s;">
          ${escapeHtml(o.label)}
        </button>`
      )
      .join("");

    card.innerHTML = `
      <style>
        .skills-notify-label {
          display:flex; align-items:center; gap:10px;
          font-size:13.5px; line-height:1.35;
          margin-bottom:10px; padding:11px 14px;
          cursor:pointer; border-radius:20px;
          background:rgba(255,255,255,.07);
          border:1px solid rgba(255,255,255,.1);
          transition:background .2s, border-color .2s;
        }
        .skills-notify-label:hover {
          background:rgba(255,255,255,.1);
        }
        .skills-notify-label:has(input:checked) {
          background:rgba(124,111,255,.18);
          border-color:rgba(124,111,255,.45);
        }
        .skills-notify-check {
          -webkit-appearance:none;
          appearance:none;
          flex-shrink:0;
          width:20px; height:20px; margin:0;
          border-radius:7px;
          border:1.5px solid rgba(255,255,255,.35);
          background:rgba(255,255,255,.06) center/14px 14px no-repeat;
          cursor:pointer;
          transition:background-color .18s, border-color .18s, transform .12s, box-shadow .18s;
        }
        .skills-notify-check:hover {
          border-color:#7c6fff;
        }
        .skills-notify-check:active {
          transform:scale(.9);
        }
        .skills-notify-check:checked {
          background-color:#7c6fff;
          border-color:#7c6fff;
          background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath d='M3.5 8.5l3 3 6-6.5' fill='none' stroke='white' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E");
        }
        .skills-notify-check:focus-visible {
          outline:none;
          box-shadow:0 0 0 3px rgba(124,111,255,.4);
        }
      </style>

      <button id="skills-prompt-x" aria-label="Close" style="
        position:absolute; top:10px; right:10px; width:26px; height:26px;
        border-radius:50%; border:none; background:rgba(255,255,255,.08);
        color:#fff; cursor:pointer; font-size:14px;">✕</button>

      <div style="font-family:'Syne',sans-serif; font-size:20px; font-weight:700;
                  margin-bottom:6px; padding-right:30px;">
        ${__th("What are you good at?")}
      </div>
      <div style="font-size:14px; opacity:.8; line-height:1.45; margin-bottom:14px;">
        Pick up to ${maxSkills} skills so we can match you with the right
        opportunities and people on Gleyo.
      </div>

      <div style="overflow-y:auto; min-height:0; margin-bottom:12px;">
        <div style="display:flex; flex-wrap:wrap; gap:8px;">${chipsHtml}</div>
      </div>

      <label class="skills-notify-label">
        <input type="checkbox" id="skills-prompt-notify" class="skills-notify-check">
        ${__th("Notify me about opportunities that match my skills")}
      </label>

      <div id="skills-prompt-error" style="color:#ff8a8a; font-size:13px;
           margin-bottom:6px; display:none;"></div>

      <button id="skills-prompt-save" disabled style="
        width:100%; padding:12px; border:none; border-radius:20px;
        background:#7c6fff; color:#fff; font-size:15px; font-family:inherit;
        cursor:pointer; margin-bottom:6px; opacity:.5; transition:opacity .2s;">
        ${__th("Pick at least 1 skill")}
      </button>

      <button id="skills-prompt-cancel" style="
        width:100%; padding:10px; border:none; border-radius:20px;
        background:transparent; color:#e5e7eb; opacity:.7;
        font-size:14px; font-family:inherit; cursor:pointer;">${__th("Cancel")}</button>
    `;

    overlay.appendChild(card);
    document.body.appendChild(overlay);

    requestAnimationFrame(() => {
      overlay.style.opacity = "1";
      card.style.transform = "translateY(0) scale(1)";
    });

    const saveBtn = card.querySelector("#skills-prompt-save");
    const errEl = card.querySelector("#skills-prompt-error");
    const notifyEl = card.querySelector("#skills-prompt-notify");
    const chips = Array.from(card.querySelectorAll(".skills-chip"));

    function showError(msg) {
      errEl.textContent = msg;
      errEl.style.display = msg ? "block" : "none";
    }

    function refresh() {
      const n = selected.size;
      const full = n >= maxSkills;

      chips.forEach((chip) => {
        const on = selected.has(chip.dataset.slug);
        chip.style.background = on ? "#7c6fff" : "rgba(255,255,255,.06)";
        chip.style.borderColor = on ? "#7c6fff" : "rgba(255,255,255,.18)";
        chip.style.color = on ? "#fff" : "#e5e7eb";
        chip.style.opacity = !on && full ? ".4" : "1";
      });

      if (saving) return;
      saveBtn.disabled = n === 0;
      saveBtn.style.opacity = n === 0 ? ".5" : "1";
      saveBtn.textContent =
        n === 0 ? __t("Pick at least 1 skill") : `Save skills (${n}/${maxSkills})`;
    }

    chips.forEach((chip) => {
      chip.onclick = () => {
        if (saving) return;
        const slug = chip.dataset.slug;
        showError("");

        if (selected.has(slug)) {
          selected.delete(slug);
        } else {
          if (selected.size >= maxSkills) {
            showError(`You can pick up to ${maxSkills} skills.`);
            return;
          }
          selected.add(slug);
        }
        refresh();
      };
    });

    function close() {
      overlay.style.opacity = "0";
      setTimeout(() => overlay.remove(), 300);
    }

    function cancelForever() {
      if (saving) return;
      dismissSkillsPromptForever();
      close();
    }

    card.querySelector("#skills-prompt-cancel").onclick = cancelForever;
    card.querySelector("#skills-prompt-x").onclick = cancelForever;

    saveBtn.onclick = async () => {
      if (saving || selected.size === 0) return;

      saving = true;
      showError("");
      saveBtn.disabled = true;
      saveBtn.style.opacity = ".7";
      saveBtn.textContent = __t("Saving...");

      try {
        const res = await fetch("/skills", {
          method: "POST",
          credentials: "include",
          headers: skillsPromptHeaders(),
          body: JSON.stringify({
            skills: Array.from(selected),
            notify: notifyEl.checked,
          }),
        });

        let body = null;
        try {
          body = await res.json();
        } catch (_) {}

        if (!res.ok || !body || !body.ok) {
          throw new Error((body && body.error) || "Could not save. Please try again.");
        }

        saveBtn.textContent = __t("Saved ✓");
        window.dispatchEvent(
          new CustomEvent("skills:saved", { detail: { skills: body.skills } })
        );
        setTimeout(close, 700);
      } catch (err) {
        saving = false;
        showError(err.message || __t("Could not save. Please try again."));
        refresh();
      }
    };

    refresh();
  }


  (function () {
    if (window.__SPRINT_FEEDBACK__) return;
    window.__SPRINT_FEEDBACK__ = true;

    if (!location.pathname.split("/").includes("zcashnigeria")) return;

    const t = (s) => (window.__t ? window.__t(s) : s);
    const key = (id) => `gleyo_sprint_feedback_closed_${id}`;

    const CSS = `
      #sprint-feedback-modal {
        --sf-edge: linear-gradient(
          135deg,
          var(--edge-hi, rgba(255, 255, 255, 0.42)) 0%,
          var(--edge-lo, rgba(255, 255, 255, 0.05)) 28%,
          var(--edge-lo, rgba(255, 255, 255, 0.05)) 72%,
          var(--edge-hi, rgba(255, 255, 255, 0.42)) 100%
        );
        --sf-fill: #34354a;
        position: fixed;
        inset: 0;
        z-index: 999997;
        display: flex;
        overflow-y: auto;
        padding: 16px;
        background: rgba(0, 0, 0, 0.6);
        font-family: 'DM Sans', system-ui, sans-serif;
      }

      #sprint-feedback-modal * {
        box-sizing: border-box;
        font-family: inherit;
      }

      .sf-box {
        position: relative;
        width: 100%;
        max-width: 420px;
        height: fit-content;
        margin: auto;
        padding: 24px 20px 18px;
        border-radius: 28px;
        -webkit-backdrop-filter: blur(14px);
        backdrop-filter: blur(14px);
        background: var(--card-bg-glassy, #26273c);
        color: #e5e7eb;
        box-shadow: 0 18px 40px rgba(0, 0, 0, 0.45);
      }

      .sf-box::before,
      .sf-scale button::before {
        content: "";
        position: absolute;
        inset: 0;
        padding: var(--edge-w, 1px);
        border-radius: inherit;
        background: var(--sf-edge);
        -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
        mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
        -webkit-mask-composite: xor;
        mask-composite: exclude;
        pointer-events: none;
      }

      /* edge border for close and send */
      .sf-close,
      .sf-send {
        border: var(--edge-w, 1px) solid transparent;
        background:
          linear-gradient(var(--sf-fill), var(--sf-fill)) padding-box,
          var(--sf-edge) border-box;
      }

      .sf-box h2 {
        margin: 0 34px 14px 0;
        font-size: 20px;
        line-height: 1.3;
      }

      .sf-close {
        position: absolute;
        top: 12px;
        right: 12px;
        width: 28px;
        height: 28px;
        border-radius: 50%;
        color: #fff;
        cursor: pointer;
      }

      .sf-scale {
        display: grid;
        grid-template-columns: repeat(5, 1fr);
        gap: 8px;
      }

      .sf-scale button {
        position: relative;
        height: 42px;
        border: 0;
        border-radius: 12px;
        background: var(--sf-fill);
        color: #e5e7eb;
        font-size: 15px;
        cursor: pointer;
      }

      /* selected number: see-through blue with edge border */
      .sf-scale button[aria-checked="true"] {
        background: rgba(72, 136, 240, 0.25);
        color: #fff;
      }

      .sf-scale button[aria-checked="true"]::before {
        padding: 1.5px;
        background: linear-gradient(
          135deg,
          rgba(160, 200, 255, 0.95) 0%,
          rgba(160, 200, 255, 0.2) 30%,
          rgba(160, 200, 255, 0.2) 70%,
          rgba(160, 200, 255, 0.95) 100%
        );
      }

      .sf-ends {
        display: flex;
        justify-content: space-between;
        margin: 6px 2px 16px;
        font-size: 12px;
        opacity: 0.65;
      }

      .sf-box label {
        display: block;
        margin-bottom: 8px;
        font-size: 14px;
        line-height: 1.4;
      }

      .sf-box textarea {
        display: block;
        width: 100%;
        height: 110px !important;
        min-height: 0 !important;
        padding: 13px 16px;
        border: var(--edge-w, 1px) solid transparent;
        border-radius: 16px;
        outline: none;
        background:
          linear-gradient(var(--bg-surface, #34354a), var(--bg-surface, #34354a)) padding-box,
          linear-gradient(
            135deg,
            var(--edge-hi, rgba(255, 255, 255, 0.42)) 0%,
            var(--edge-lo, rgba(255, 255, 255, 0.05)) 28%,
            var(--edge-lo, rgba(255, 255, 255, 0.05)) 72%,
            var(--edge-hi, rgba(255, 255, 255, 0.42)) 100%
          ) border-box;
        color: var(--text-main, #fff);
        font-size: 16px;
        resize: none;
        transition: --edge-hi 0.2s, --edge-lo 0.2s;
      }

      .sf-box textarea:focus,
      .sf-box textarea:focus-visible {
        --edge-hi: rgba(72, 136, 240, 0.9);
        --edge-lo: rgba(72, 136, 240, 0.2);
        outline: none;
      }

      .sf-error {
        min-height: 18px;
        margin: 6px 0;
        font-size: 13px;
        color: #ff8a8a;
      }

      .sf-send {
        --sf-fill: #7c6fff;
        width: 100%;
        padding: 12px;
        border-radius: 20px;
        color: #fff;
        font-size: 15px;
        cursor: pointer;
      }

      .sf-send:disabled {
        opacity: 0.5;
        cursor: default;
      }
    `;

    function isClosed(id) {
      try { return !!sessionStorage.getItem(key(id)); } catch (_) { return false; }
    }

    async function check() {
      try {
        const res = await fetch("/api/sprint-feedback/status", { credentials: "include", cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json();
        // don't stack on top of the skills popup
        if (data.show && !isClosed(data.sprint_id) && !document.getElementById("skills-prompt-modal")) {
          show(data.sprint_id);
        }
      } catch (err) {
        console.error("Sprint feedback check failed:", err);
      }
    }

    function show(sprintId) {
      let rating = null;
      const overlay = document.createElement("div");
      overlay.id = "sprint-feedback-modal";
      overlay.innerHTML = `
        <style>${CSS}</style>
        <div class="sf-box" role="dialog" aria-modal="true" aria-labelledby="sf-title">
          <button type="button" class="sf-close">✕</button>
          <h2 id="sf-title"></h2>
          <div class="sf-scale" role="radiogroup" aria-labelledby="sf-title"></div>
          <div class="sf-ends"><span></span><span></span></div>
          <label for="sf-text"></label>
          <textarea id="sf-text" maxlength="2000"></textarea>
          <div class="sf-error" aria-live="polite"></div>
          <button type="button" class="sf-send" disabled></button>
        </div>`;

      const $ = (s) => overlay.querySelector(s);
      const [low, high] = overlay.querySelectorAll(".sf-ends span");
      $("h2").textContent = t("How would you rate your sprint experience?");
      low.textContent = t("Poor");
      high.textContent = t("Excellent");
      $("label").textContent = t("What could we improve, or what would you like to see that Gleyo doesn't have yet? (optional)");
      $(".sf-close").setAttribute("aria-label", t("Close"));
      const send = $(".sf-send");
      send.textContent = t("Send feedback");

      for (let n = 1; n <= 10; n++) {
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = n;
        b.setAttribute("role", "radio");
        b.setAttribute("aria-checked", "false");
        b.onclick = () => {
          rating = n;
          $(".sf-scale").querySelectorAll("button").forEach((x) => x.setAttribute("aria-checked", String(x === b)));
          send.disabled = false;
        };
        $(".sf-scale").appendChild(b);
      }

      function close() {
        try { sessionStorage.setItem(key(sprintId), "1"); } catch (_) {}
        document.removeEventListener("keydown", onKey);
        overlay.remove();
      }
      const onKey = (e) => { if (e.key === "Escape") close(); };
      document.addEventListener("keydown", onKey);
      $(".sf-close").onclick = close;

      send.onclick = async () => {
        send.disabled = true;
        $(".sf-error").textContent = "";
        try {
          const res = await fetch("/api/sprint-feedback", {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json", "X-CSRFToken": getCsrfToken() },
            body: JSON.stringify({ sprint_id: sprintId, rating, suggestion: $("textarea").value }),
          });
          const body = await res.json().catch(() => null);
          if (!res.ok || !body || !body.ok) throw new Error(body && body.error);
          send.textContent = t("Thank you ✓");
          setTimeout(close, 900);
        } catch (err) {
          $(".sf-error").textContent = t(err.message || "Could not send. Please try again.");
          send.disabled = false;
        }
      };

      document.body.appendChild(overlay);
    }

    const start = () => setTimeout(check, 4000);
    if (document.readyState === "complete") start();
    else window.addEventListener("load", start);
  })();

  /* ---------- exports and startup ---------- */

  window.maybeShowSkillsPrompt = maybeShowSkillsPrompt;
  window.getCommunitySlug = getCommunitySlug;
  window.isPreviewCommunity = isPreviewCommunity;
  window.openFromNotification = openFromNotification;
  window.handleNotificationNavigation = handleNotificationNavigation;
  window.showTopCommunityModal = showTopCommunityModal;
  window.initPushSystem = initPushSystem;
  window.showPushBanner = showPushBanner;
  window.enablePushNotifications = enablePushNotifications;

  window.addEventListener("load", () => {
    initPushSystem();
    setTimeout(maybeShowSkillsPrompt, 2500);
  });
})();