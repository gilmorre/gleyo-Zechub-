;(function () {
  if (window.__GLEYO_NY__) return;
  window.__GLEYO_NY__ = true;

  const inSeason = () => {
    const d = new Date();
    return (d.getMonth() === 11 && d.getDate() >= 26) || (d.getMonth() === 0 && d.getDate() <= 6);
  };
  if (!inSeason()) return;

  const ON_KEY = "gleyo_ny_on", POS_KEY = "gleyo_snow_btn", SEEN_KEY = "gleyo_newyear_seen", ASK_KEY = "gleyo_ny_asked";
  const COLORS = ["#ffd36b", "#fff1c4", "#7c6fff", "#4fd1c5", "#ff7ab6"];
  const QUIET = /(^|\/)(login|loginoauth|signin|signup|register|create-account|auth|oauth|billing|pricing|subscription|convert|enterprise|checkout|settings)(\/|$)/i;
  const SIZE = 44, GAP = 12;

  const OCEANIA = ["Dance Monkey", "Tones and I"];
  const SONGS = {
    Africa: ["For My Hand", "Burna Boy"], Asia: ["Die With A Smile", "Bruno Mars"],
    Europe: ["Viva La Vida", "Coldplay"], America: ["Blinding Lights", "The Weeknd"],
    Australia: OCEANIA, Pacific: OCEANIA,
  };
  let zone = "";
  try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch (_) {}
  const PICK = SONGS[zone === "Pacific/Honolulu" ? "America" : zone.split("/")[0]] || SONGS.Africa;

  const read = (k) => { try { return localStorage.getItem(k); } catch (_) { return null; } };
  const write = (k, v) => { try { localStorage.setItem(k, v); } catch (_) {} };
  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
  const color = () => COLORS[Math.floor(Math.random() * COLORS.length)];
  const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const newYear = () => { const d = new Date(); return d.getFullYear() + (d.getMonth() === 11 ? 1 : 0); };

  // viewBox is cropped to the artwork so the icon fills the button
  const ICON = '<svg xmlns="http://www.w3.org/2000/svg" width="30" height="30" viewBox="190 200 645 645" fill="#FF6440" aria-hidden="true" style="pointer-events:none;flex-shrink:0"><path d="M600.18 502.98c67.47 62.54 114.75 126.34 114.75 232.39 0 27.25-21.77 49.32-48.61 49.32s-48.61-22.07-48.61-49.32c0-79.57-16.01-178.16-62.25-221.04-10.52-9.75-10.7-22.34-4.12-29.27 9.94-10.49 39.56 9.3 48.85 17.92zM423.36 507.12l-3.04 1.59-2.49 1.46-8.63 5.43-8.44 5.48c-2.79 1.84-5.54 3.7-8.26 5.58l-8.08 5.65c-57.15 40.86-99.2 89.89-115.53 172.71-4.98 25.23 11.2 49.55 36.12 54.33s49.14-11.81 54.12-37.04l0.97-4.83 2.12-9.76c0.72-3.27 1.49-6.57 2.3-9.87l2.51-9.96c16.6-63.23 45.68-129.08 86.95-157.11l3.29-2.13c11.55-7.17 14.01-18.79 9.17-26.39-4.44-6.97-17.65-4.89-29.62-0.77l-4.16 1.53-5.84 2.46-3.48 1.66h0.01zM414.86 460.37l-1.15-0.23c-29.41-5.6-54.09-7.75-81.92-2.81-20.18 3.57-46.69 14.06-60.44 25.42-11.87 9.64-13.96 26.95-4.73 39.14 9.17 12.44 26.94 12.35 36.9 1.17 32.51-36.46 65.56-40.78 105.69-41.52 0.88-0.01 1.86 0.01 2.93 0.09l3.43 0.3 11.66 1.39c7.1 0.74 10.89-3.9 11.29-6.72 1.07-7.47-9.43-12.25-17.75-14.74l-3.17-0.88-2.74-0.64zM590.32 389.52c24.36-17.67 45.84-30.19 73.09-37.63 19.76-5.38 48.11-7.22 65.27-2.76 14.85 3.85 23.62 18.3 20.42 33.53-3.19 15.23-17.97 20.2-32.96 16.86-45.03-10.01-77.78-9.68-114.46 6.83l-2.86 1.36-6.62 3.31-3.48 1.68c-6.37 2.95-12.38 5.05-14.06 2.4-3.86-6.02 2.8-14.33 9.06-20.13l2.45-2.18 2.25-1.84 1.9-1.44zM597.51 430.92c38.81-5.23 74.8-4.31 110.36 6.1 26.5 7.74 60.03 23.61 77.15 39.43 14.81 13.69 20.91 41.6 8.02 57.2-12.91 15.6-40.59 16.37-54.95 2.3l-8.31-8.12-5.56-5.33-5.59-5.23c-0.93-0.87-1.87-1.73-2.81-2.59l-5.73-5.08c-28.8-25.04-61.98-45.07-116.8-49.96l-8.02-0.7-4.11-0.44c-8.81-1.05-16.74-2.92-17.25-7.83-0.81-7.65 11.7-13.75 22.38-17.11l3.67-1.07c0.58-0.15 1.16-0.3 1.74-0.44l3.16-0.71c0.97-0.19 1.87-0.34 2.64-0.45zM423.39 395.68c-34.48-18.89-68.5-31-105.39-34.1-27.48-2.31-64.39 0.42-85.93 9.02-18.63 7.46-34.05 31.35-27.41 50.59 6.64 19.23 32.28 29.93 50.61 21.97l10.6-4.6 7.05-2.97 7.06-2.87 7.08-2.76c36.72-13.86 75.5-21.6 130.26-5.91l9.73 2.79c9.33 2.52 18.51 4.16 20.87-0.57 3.42-6.86-6.16-17.08-14.98-24.06l-3.06-2.33c-0.49-0.35-0.98-0.7-1.47-1.04l-2.72-1.8c-0.76-0.48-1.53-0.93-2.31-1.36zM538.54 352.94l4.49-8.69c16.49-31.39 33.61-58.12 68.79-90.34 19.84-18.17 55.6-32.83 78.19-37.99 19.54-4.47 45.58 6.47 50.78 26.14 5.2 19.68-10.07 43.13-29.66 47-50.61 9.99-101.34 34.64-148.52 91.64l-5.61 6.88-2.89 3.37c-5.3 5.99-10.7 10.59-15.57 9.02-11.72-3.78-8.75-22.32-4.56-35.47l1.21-3.58 0.62-1.66 1.17-2.96 1.08-2.41 0.47-0.96zM498.71 367.48l-0.12-3.35c-0.9-25.94-6.42-55.31-27.41-85.79-10.83-15.74-35.85-39.23-51.15-44.22-22.93-7.47-38.14 3.67-44.81 16.42-6.68 12.75 0.05 35.47 12.96 41.32 32.19 14.54 60.78 39.17 83.95 83.04l3.34 6.52 2.4 4.85c3 5.87 6.31 11.11 10.41 10.78 7.83-0.63 9.93-11.77 10.38-21.18l0.1-3.65-0.05-4.74h0.01zM477.68 680.52c22.8 3.52 42.09-17.67 42.09-42.07s0.96-115.09-14.6-115.09-52.74 83.45-55.7 108.13c-2.97 24.68 5.41 45.5 28.2 49.04zM387.1 765.46c0 22.05 17.6 39.94 39.34 39.95 21.74 0 39.36-17.86 39.37-39.91v-0.04c0-22.05-17.6-39.94-39.34-39.95-21.74 0-39.36 17.86-39.37 39.91v0.04zM301.14 319.42c21.73 0 39.36-17.89 39.36-39.93s-17.62-39.94-39.36-39.94-39.36 17.9-39.36 39.94 17.62 39.93 39.36 39.93zM728.17 628.27c-0.01 18.37 14.66 33.28 32.77 33.29 18.11 0.01 32.81-14.87 32.82-33.25v-0.05c0.01-18.37-14.66-33.28-32.77-33.29-18.11-0.01-32.81 14.87-32.82 33.25v0.05zM773.53 391.76c0 14.7 11.75 26.62 26.24 26.62s26.24-11.92 26.24-26.62-11.75-26.62-26.24-26.62-26.24 11.92-26.24 26.62zM471.76 451.86c0 18.92 15.12 34.26 33.76 34.26s33.76-15.34 33.76-34.26-15.12-34.26-33.76-34.26-33.76 15.34-33.76 34.26zM199.95 579.45c0 18.57 14.84 33.63 33.14 33.63s33.14-15.06 33.14-33.63-14.84-33.63-33.14-33.64c-18.31 0-33.15 15.05-33.15 33.63zM503.85 252.27c-0.01 14.7 11.73 26.63 26.22 26.64 14.49 0.01 26.25-11.9 26.26-26.6v-0.04c0-14.7-11.75-26.62-26.24-26.62s-26.24 11.92-26.24 26.62zM537.19 707.18c0 14.7 11.75 26.62 26.24 26.62s26.24-11.92 26.24-26.62-11.75-26.62-26.24-26.62-26.24 11.92-26.24 26.62z"/></svg>';

  function start() {
    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden", "true");
    canvas.style.cssText = "position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:999990";
    const btn = document.createElement("button");
    btn.type = "button";
    btn.innerHTML = ICON;
    btn.setAttribute("aria-label", "Toggle New Year effects");
    btn.style.cssText = `position:fixed;width:${SIZE}px;height:${SIZE}px;border-radius:50%;border:1px solid rgba(255,255,255,.35);
      background:rgba(38,39,60,.75);padding:0;display:flex;align-items:center;justify-content:center;z-index:999995;touch-action:none;user-select:none;cursor:grab`;
    document.body.append(canvas, btn);
    const ctx = canvas.getContext("2d");

    let w, h, confetti = [], sparks = [], show = null, on, frame, last = 0;

    const piece = (y) => ({
      x: rand(0, w), y: y ?? rand(0, h), size: rand(3, 7), speed: rand(22, 48),
      phase: rand(0, 6.3), spin: rand(1.5, 4), color: color(),
    });

    function resize() {
      const dpr = window.devicePixelRatio || 1;
      w = innerWidth; h = innerHeight;
      canvas.width = w * dpr; canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      confetti = Array.from({ length: clamp(Math.round(w / 18), 25, 70) }, () => piece());
    }

    function firework(x, y, count = 40) {
      const c = color();
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2, v = rand(60, 190);
        sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(0.7, 1.3), color: c });
      }
    }

    function draw(time) {
      const dt = clamp((time - last) / 1000, 0, 0.05);
      last = time;
      ctx.clearRect(0, 0, w, h);
      if (show) drawShow(dt);
      else for (const p of confetti) {
        p.y += p.speed * dt; p.phase += p.spin * dt;
        if (p.y > h + 8) Object.assign(p, piece(-8));
        ctx.globalAlpha = 0.75;
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x + Math.sin(p.phase * 0.5) * 12, p.y, p.size, p.size * Math.abs(Math.cos(p.phase)) + 1);
      }
      sparks = sparks.filter((s) => (s.life -= dt) > 0);
      for (const s of sparks) {
        s.vy += 120 * dt;
        s.x += s.vx * dt; s.y += s.vy * dt;
        ctx.globalAlpha = clamp(s.life, 0, 1);
        ctx.fillStyle = s.color;
        ctx.beginPath(); ctx.arc(s.x, s.y, 2.2, 0, 6.3); ctx.fill();
      }
      frame = requestAnimationFrame(draw);
    }

    function setOn(value) {
      on = value;
      cancelAnimationFrame(frame);
      btn.style.opacity = on ? "1" : ".55";
      btn.setAttribute("aria-pressed", String(on));
      canvas.style.display = on ? "block" : "none";
      if (!on) { endShow(); sparks = []; return; }
      last = performance.now();
      frame = requestAnimationFrame(draw);
    }

    /* ---------- greeting ---------- */

    function textDots(lines) {
      const off = document.createElement("canvas");
      off.width = w; off.height = h;
      const o = off.getContext("2d");
      const font = (s) => `700 ${s}px Georgia, serif`;
      o.textAlign = "center"; o.textBaseline = "middle";
      const sizes = lines.map((t) => {
        o.font = font(100);
        return Math.min((w * 0.86 / o.measureText(t).width) * 100, h * 0.15, 140);
      });
      let y = h * 0.45 - sizes.reduce((a, b) => a + b * 1.15, 0) / 2;
      lines.forEach((t, i) => {
        o.font = font(sizes[i]);
        o.fillText(t, w / 2, y + sizes[i] * 0.57);
        y += sizes[i] * 1.15;
      });
      const data = o.getImageData(0, 0, w, h).data, dots = [];
      const step = w < 640 ? 4 : 6;
      for (let py = 0; py < h; py += step)
        for (let px = 0; px < w; px += step)
          if (data[(py * w + px) * 4 + 3] > 128) dots.push({ tx: px, ty: py, x: rand(0, w), y: h + rand(0, 200) });
      return dots;
    }

    function setStage(i) {
      const head = w < 640 ? ["Happy", "New Year", String(newYear())] : ["Happy New Year", String(newYear())];
      const label = show.labels[i];
      const dots = textDots(label ? [...head, label.slice(0, 28)] : head);
      // reuse old dot positions so the words reshape smoothly
      dots.forEach((d, n) => { const old = show.dots[n]; if (old) { d.x = old.x; d.y = old.y; } });
      Object.assign(show, { stage: i, stageAt: show.t, dots });
    }

    function drawShow(dt) {
      show.t += dt;
      ctx.globalAlpha = Math.min(show.t, 1) * 0.94;
      ctx.fillStyle = "#0d0e1a";
      ctx.fillRect(0, 0, w, h);

      const k = 1 - Math.exp(-4 * dt);
      for (const d of show.dots) {
        d.x += (d.tx - d.x) * k; d.y += (d.ty - d.y) * k;
        ctx.globalAlpha = rand(0.75, 1);
        ctx.fillStyle = "#ffe3a1";
        ctx.fillRect(d.x, d.y, 3, 3);
      }

      if ((show.next -= dt) <= 0) {
        firework(rand(w * 0.1, w * 0.9), rand(h * 0.08, h * 0.35), 56);
        show.next = rand(0.4, 1);
      }

      if (!show.seen && show.t > 8 && !show.preview) {
        show.seen = true;
        write(SEEN_KEY, String(newYear()));
      }

      const isLast = show.stage === show.labels.length - 1;
      if (show.t - show.stageAt >= (isLast ? 10 : 5)) {
        if (isLast) endShow();
        else setStage(show.stage + 1);
      }
    }

    async function getNames() {
      try {
        const res = await fetch("/api/xmas-communities", { credentials: "same-origin", signal: AbortSignal.timeout(4000) });
        if (!res.ok) return [];
        return ((await res.json()).communities || []).slice(0, 6);
      } catch (_) { return []; }
    }

    async function showGreeting(preview) {
      const names = await getNames();
      if (show || !on) return stopSong();
      const user = (document.body.dataset.username || "").trim();
      show = { t: 0, next: 0.3, dots: [], preview, labels: [...names, user.charAt(0).toUpperCase() + user.slice(1)] };
      setStage(0);
      canvas.style.pointerEvents = "auto";
    }

    function endShow() {
      if (show && !show.preview) write(SEEN_KEY, String(newYear()));
      show = null;
      canvas.style.pointerEvents = "none";
      stopSong();
    }

    /* ---------- song ---------- */

    let audio = null, gate = null, songTimer, gateTimer, loading = false;

    async function loadSong() {
      try {
        const res = await fetch("/xmas-song?term=" + encodeURIComponent(PICK[1] + " " + PICK[0]), { signal: AbortSignal.timeout(6000) });
        const plain = (t) => String(t || "").toLowerCase().replace(/[^a-z0-9]/g, "");
        const track = (await res.json()).results.find((r) =>
          r.previewUrl && plain(r.artistName).includes(plain(PICK[1])) && plain(r.trackName).startsWith(plain(PICK[0])));
        if (!track) return null;
        const a = new Audio(track.previewUrl);
        a.loop = true; a.volume = 0.6;
        return a;
      } catch (_) { return null; }
    }

    function stopSong() {
      clearTimeout(songTimer); clearTimeout(gateTimer);
      if (audio) audio.pause();
      if (gate) gate.remove();
      audio = gate = null;
    }

    async function play(a) {
      stopSong();
      audio = a;
      await a.play();
      if (audio !== a) return a.pause();
      songTimer = setTimeout(stopSong, 60000);
    }

    function askForTap(a, preview) {
      gate = document.createElement("button");
      gate.type = "button";
      gate.textContent = "Tap to open your New Year surprise";
      gate.insertAdjacentHTML("afterbegin", ICON);
      gate.style.cssText = `position:fixed;left:50%;bottom:80px;transform:translateX(-50%);z-index:999993;width:max-content;
        max-width:calc(100vw - 32px);padding:18px 28px;border-radius:999px;border:1px solid rgba(255,255,255,.4);
        background:rgba(38,39,60,.92);color:#fff;font:600 15px system-ui,sans-serif;cursor:pointer;display:flex;align-items:center;gap:10px`;
      gate.onclick = (e) => {
        e.stopPropagation();
        gate.remove(); gate = null;
        clearTimeout(gateTimer);
        play(a).catch(() => {});
        loading = true;
        showGreeting(preview).finally(() => { loading = false; });
      };
      document.body.appendChild(gate);
      gateTimer = setTimeout(stopSong, 20000);
    }

    async function open(preview) {
      if (loading || show || gate) return;
      loading = true;
      try { await begin(preview); }
      finally { loading = false; }
    }

    async function begin(preview) {
      const a = await loadSong();
      if (!a) return showGreeting(preview);
      try { await play(a); }
      catch (_) {
        let asked = 0;
        try { asked = Number(sessionStorage.getItem(ASK_KEY)) || 0; } catch (__) {}
        if (!preview && asked >= 2) return;
        try { if (!preview) sessionStorage.setItem(ASK_KEY, String(asked + 1)); } catch (__) {}
        return askForTap(a, preview);
      }
      await showGreeting(preview);
    }

    // checked every 3 seconds, so an open app still gets it at midnight
    let lastAction = 0;
    setInterval(() => {
      const d = new Date();
      if (!inSeason() || d.getMonth() !== 0 || read(SEEN_KEY) === String(d.getFullYear())) return;
      if (!on || document.hidden || reduced() || QUIET.test(location.pathname) || Date.now() - lastAction < 5000) return;
      const el = document.activeElement;
      if (el && (el.value || (el.isContentEditable && el.textContent.trim()))) return;
      if ([...document.querySelectorAll("video, audio")].some((m) => !m.paused && !m.muted)) return;
      if ([...document.querySelectorAll('dialog[open], [aria-modal="true"]')].some((m) => m.offsetHeight)) return;
      open(false);
    }, 3000);

    /* ---------- input ---------- */

    for (const type of ["pointerdown", "keydown", "touchmove", "wheel"])
      document.addEventListener(type, () => { lastAction = Date.now(); }, { capture: true, passive: true });

    document.addEventListener("click", (e) => {
      if (!on || show || e.target === canvas || reduced()) return;
      if (e.target.closest("a,button,input,textarea,select,label,[contenteditable],[role=button]")) return;
      firework(e.clientX, e.clientY);
    }, true);
    canvas.addEventListener("click", (e) => { e.stopPropagation(); if (show && show.t > 1.5) endShow(); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && show) endShow(); });

    let pos = { side: "right", ratio: 0.65 }, drag = null, moved = false, hold;
    try { const s = JSON.parse(read(POS_KEY)); if (s && s.side) pos = s; } catch (_) {}

    function place() {
      const maxX = innerWidth - SIZE - GAP, maxY = innerHeight - SIZE - GAP;
      let x = clamp(pos.ratio * innerWidth, GAP, maxX), y = clamp(pos.ratio * innerHeight, GAP, maxY);
      if (pos.side === "left") x = GAP;
      if (pos.side === "right") x = maxX;
      if (pos.side === "top") y = GAP;
      if (pos.side === "bottom") y = maxY;
      btn.style.left = x + "px"; btn.style.top = y + "px";
    }

    btn.addEventListener("pointerdown", (e) => {
      drag = { x: e.clientX, y: e.clientY };
      moved = false;
      btn.setPointerCapture(e.pointerId);
      hold = setTimeout(() => { moved = true; drag = null; window.gleyoNewYear(); }, 1200);
    });
    btn.addEventListener("pointermove", (e) => {
      if (!drag || (!moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6)) return;
      moved = true;
      clearTimeout(hold);
      btn.style.left = clamp(e.clientX - SIZE / 2, GAP, innerWidth - SIZE - GAP) + "px";
      btn.style.top = clamp(e.clientY - SIZE / 2, GAP, innerHeight - SIZE - GAP) + "px";
    });
    const endDrag = () => {
      clearTimeout(hold);
      if (!drag) return;
      drag = null;
      if (!moved) return;
      const r = btn.getBoundingClientRect();
      const gaps = { left: r.left, right: innerWidth - r.right, top: r.top, bottom: innerHeight - r.bottom };
      const side = Object.keys(gaps).sort((a, b) => gaps[a] - gaps[b])[0];
      pos = { side, ratio: side === "left" || side === "right" ? r.top / innerHeight : r.left / innerWidth };
      write(POS_KEY, JSON.stringify(pos));
      place();
    };
    btn.addEventListener("pointerup", endDrag);
    btn.addEventListener("pointercancel", endDrag);
    btn.addEventListener("contextmenu", (e) => e.preventDefault());
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (moved) { moved = false; return; }
      setOn(!on);
      write(ON_KEY, on ? "1" : "0");
      if (on && !reduced()) firework(btn.offsetLeft, btn.offsetTop);
    });

    addEventListener("resize", () => { resize(); place(); if (show) setStage(show.stage); });

    // preview: hold the button, or run gleyoNewYear() in the console
    window.gleyoNewYear = () => { if (loading || show) return; if (!on) setOn(true); stopSong(); open(true); };

    resize();
    place();
    const saved = read(ON_KEY);
    setOn(saved === null ? !reduced() : saved === "1");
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

  if (!location.pathname.split("/").includes("zechub")) return;

  const t = (s) => (window.__t ? window.__t(s) : s);
  const key = (id) => `gleyo_sprint_feedback_closed_zechub_${id}`;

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
    .sf-scale button::before,
    .sf-choice button::before {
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

    .sf-scale,
    .sf-choice {
      display: grid;
      gap: 8px;
    }

    .sf-scale { grid-template-columns: repeat(5, 1fr); }
    .sf-choice { grid-template-columns: repeat(3, 1fr); margin-bottom: 16px; }

    .sf-scale button,
    .sf-choice button {
      position: relative;
      min-height: 42px;
      border: 0;
      border-radius: 12px;
      background: var(--sf-fill);
      color: #e5e7eb;
      font-size: 15px;
      cursor: pointer;
    }

    /* selected option: see-through blue with edge border */
    .sf-box button[aria-checked="true"] {
      background: rgba(72, 136, 240, 0.25);
      color: #fff;
    }

    .sf-box button[aria-checked="true"]::before {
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

    .sf-box label,
    .sf-label {
      display: block;
      margin-bottom: 8px;
      font-size: 14px;
      line-height: 1.4;
    }

    .sf-box textarea {
      display: block;
      width: 100%;
      height: 80px !important;
      min-height: 0 !important;
      margin-bottom: 14px;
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
      margin: 0 0 6px;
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
      console.log("[feedback] status code:", res.status);
      if (!res.ok) return;

      const data = await res.json();
      console.log("[feedback] server said:", data);

      if (!data.show) {
        console.log("[feedback] hidden: server said no (logged out, no zechub community, or already answered)");
        return;
      }
      if (isClosed(data.sprint_id)) {
        console.log("[feedback] hidden: you closed it in this tab. Run sessionStorage.clear()");
        return;
      }
      if (document.getElementById("skills-prompt-modal")) {
        console.log("[feedback] hidden: skills popup is open");
        return;
      }

      console.log("[feedback] showing popup");
      show(data.sprint_id);
    } catch (err) {
      console.error("Sprint feedback check failed:", err);
    }
  }

  function show(sprintId) {
    let rating = null;
    let difficulty = null;

    const overlay = document.createElement("div");
    overlay.id = "sprint-feedback-modal";
    overlay.innerHTML = `
      <style>${CSS}</style>
      <div class="sf-box" role="dialog" aria-modal="true" aria-labelledby="sf-title">
        <button type="button" class="sf-close">✕</button>
        <h2 id="sf-title"></h2>

        <div class="sf-label" id="sf-diff-label"></div>
        <div class="sf-choice" role="radiogroup" aria-labelledby="sf-diff-label"></div>

        <div class="sf-label" id="sf-rate-label"></div>
        <div class="sf-scale" role="radiogroup" aria-labelledby="sf-rate-label"></div>
        <div class="sf-ends"><span></span><span></span></div>

        <label for="sf-text"></label>
        <textarea id="sf-text" maxlength="2000"></textarea>

        <label for="sf-bugs"></label>
        <textarea id="sf-bugs" maxlength="2000"></textarea>

        <div class="sf-error" aria-live="polite"></div>
        <button type="button" class="sf-send" disabled></button>
      </div>`;

    const $ = (s) => overlay.querySelector(s);
    const send = $(".sf-send");
    const [low, high] = overlay.querySelectorAll(".sf-ends span");

    $("h2").textContent = t("How was the ZecHub sprint?");
    $("#sf-diff-label").textContent = t("Were the quests hard?");
    $("#sf-rate-label").textContent = t("Rate your experience");
    $('label[for="sf-text"]').textContent = t("Any feedback about the sprint? (optional)");
    $('label[for="sf-bugs"]').textContent = t("Did you run into any bugs? (optional)");
    low.textContent = t("Poor");
    high.textContent = t("Excellent");
    $(".sf-close").setAttribute("aria-label", t("Close"));
    send.textContent = t("Send feedback");

    // Both the difficulty and the rating are required
    const refresh = () => { send.disabled = !(rating && difficulty); };

    function addRadios(group, options, onPick) {
      options.forEach(([value, text]) => {
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = text;
        b.setAttribute("role", "radio");
        b.setAttribute("aria-checked", "false");
        b.onclick = () => {
          group.querySelectorAll("button").forEach((x) => x.setAttribute("aria-checked", String(x === b)));
          onPick(value);
          refresh();
        };
        group.appendChild(b);
      });
    }

    addRadios(
      $(".sf-choice"),
      [["easy", t("Easy")], ["okay", t("Just right")], ["hard", t("Hard")]],
      (v) => { difficulty = v; }
    );
    addRadios(
      $(".sf-scale"),
      Array.from({ length: 10 }, (_, i) => [i + 1, i + 1]),
      (v) => { rating = v; }
    );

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
          body: JSON.stringify({
            sprint_id: sprintId,
            rating,
            difficulty,
            suggestion: $("#sf-text").value,
            bugs: $("#sf-bugs").value,
          }),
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