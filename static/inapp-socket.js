;(function () {
  if (window.__GLEYO_SNOW__) return;
  window.__GLEYO_SNOW__ = true;

  const now = new Date();
  if (!(now.getMonth() === 11 || (now.getMonth() === 0 && now.getDate() <= 6))) return;

  const ON_KEY = "gleyo_snow_on";
  const POS_KEY = "gleyo_snow_btn";
  const SIZE = 44;
  const GAP = 12;
  const PILE_ON = ".tnmr-chat-input-container";
  const CELL = 6;
  const PILE_MAX = 30;
  const GROW = 2.4;
  const BALL_MAX = 32;

  const read = (k) => { try { return localStorage.getItem(k); } catch (_) { return null; } };
  const write = (k, v) => { try { localStorage.setItem(k, v); } catch (_) {} };
  const clamp = (v, min, max) => Math.min(Math.max(v, min), max);
  const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function start() {

    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden", "true");
    canvas.style.cssText =
      "position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:999990;";
    document.body.appendChild(canvas);
    const ctx = canvas.getContext("2d");

    let w = 0, h = 0, flakes = [], frame = null, last = 0;
    let on, sucked = [], lastGulp = 0;
    const btn = document.createElement("button");

    const makeFlake = (y) => {
      const r = Math.random() < 0.15
        ? Math.random() * 0.4 + 1.2
        : Math.random() * 0.35 + 0.65;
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

    /* ---------- suction and burst ---------- */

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

    // Turns everything on screen into particles that fly into the button.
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

    // Shoots the flakes out of the button, after which they fall as normal.
    function burstOut() {
      const m = mouth();
      for (const f of flakes) {
        f.launch = {
          x: m.x,
          y: m.y,
          t: -Math.random() * 0.25,
          dur: 0.7 + Math.random() * 0.6,
          lift: 40 + Math.random() * 140,
        };
      }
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

    /* ---------- pile ---------- */

    let pile = null, heights = [], chunks = [];

    function findPile() {
      const el = document.querySelector(PILE_ON);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      if (r.width < 40 || r.height === 0) return null;
      const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (top && !el.contains(top)) return null;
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

    /* ---------- snowballs ---------- */

    let balls = [], held = null, press = null, px = null;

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

    function inZone(x, y) {
      if (x < pile.left - 24 || x > pile.left + pile.width + 24) return false;
      const near = clamp(x, pile.left, pile.left + pile.width);
      const base = baseAt(near);
      const tall = Math.max(heights[cellAt(near)], held ? held.r * 1.8 : 0);
      return y >= base - tall - 16 && y <= base + 6;
    }

    function roll(x, y) {
      const from = px;
      px = x;
      if (!on || from === null || !(pile = findPile())) return false;
      if (!inZone(x, y)) { release(); return false; }
      if (held && (!balls.includes(held) || Math.abs(pile.left + held.u - x) > 70)) release();
      if (!held) {
        held = balls.find((b) => Math.abs(pile.left + b.u - x) < b.r + 12) || null;
        if (!held && x > pile.left && x < pile.left + pile.width && heights[cellAt(x)] > 3) {
          held = makeBall(x);
        }
      }
      if (!held) return false;

      const old = pile.left + held.u;
      held.u = x - pile.left;
      held.angle += (x - old) / held.r;

      if (x < pile.left || x > pile.left + pile.width) {
        held.falling = { x, y: baseAt(clamp(x, pile.left, pile.left + pile.width)) - held.r, vx: (x - old) * 8, vy: 0 };
        held = null;
        return true;
      }

      const first = cellAt(Math.min(old, x));
      const lastCell = cellAt(Math.max(old, x));
      for (let i = first; i <= lastCell && held.r < BALL_MAX; i++) {
        const take = heights[i] * 0.75;
        heights[i] -= take;
        held.r = Math.min(BALL_MAX, Math.sqrt(held.r * held.r + (take * CELL) / Math.PI));
      }
      return true;
    }

    function tap(x, y) {
      if (!on || !(pile = findPile())) return;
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

    document.addEventListener("pointerdown", (e) => {
      press = { x: e.clientX, y: e.clientY };
      px = e.clientX;
    }, true);

    document.addEventListener("pointermove", (e) => roll(e.clientX, e.clientY), true);

    document.addEventListener("pointerup", (e) => {
      if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) < 6) tap(e.clientX, e.clientY);
      press = null;
      if (e.pointerType === "touch") { release(); px = null; }
    }, true);

    document.addEventListener("pointercancel", () => { press = null; px = null; release(); }, true);

    document.addEventListener("touchmove", (e) => {
      if (held && e.cancelable) e.preventDefault();
    }, { passive: false });

    /* ---------- main loop ---------- */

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

      // Switched off: only finish the suction, then stop.
      if (!on) {
        drawSuction(dt);
        if (sucked.length) frame = requestAnimationFrame(draw);
        else canvas.style.display = "none";
        return;
      }

      pile = findPile();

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
        ctx.globalAlpha = f.alpha;
        drawShape(f.shape, x, f.y);
      }
      ctx.restore();

      // Bursting flakes are drawn outside the clip so they can leave the button.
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
      }
      drawBalls(dt);
      drawChunks(dt);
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
    btn.style.cssText = `
      position:fixed;width:${SIZE}px;height:${SIZE}px;border-radius:50%;padding:0;
      display:flex;align-items:center;justify-content:center;cursor:grab;
      border:1px solid transparent;
      background:
        linear-gradient(#26273c, #26273c) padding-box,
        linear-gradient(135deg,
          rgba(255,255,255,.9) 0%,
          rgba(255,255,255,.25) 30%,
          rgba(255,255,255,.25) 70%,
          rgba(255,255,255,.9) 100%
        ) border-box;
      color:#fff;box-shadow:0 8px 24px rgba(0,0,0,.35);
      z-index:999991;touch-action:none;user-select:none;-webkit-user-select:none;`;
    document.body.appendChild(btn);

    function setSnow(value, animate) {
      const moving = animate && !reduced();
      cancelAnimationFrame(frame);

      if (!value && moving) suck();

      on = value;
      btn.setAttribute("aria-pressed", String(on));
      btn.style.opacity = on ? "1" : ".55";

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

    /* ---------- draggable button ---------- */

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

    let drag = null, moved = false;

    btn.addEventListener("pointerdown", (e) => {
      const r = btn.getBoundingClientRect();
      drag = { sx: e.clientX, sy: e.clientY, dx: e.clientX - r.left, dy: e.clientY - r.top };
      moved = false;
      btn.style.transition = "none";
      btn.setPointerCapture(e.pointerId);
    });

    btn.addEventListener("pointermove", (e) => {
      if (!drag) return;
      if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 6) moved = true;
      if (!moved) return;
      btn.style.cursor = "grabbing";
      btn.style.left = clamp(e.clientX - drag.dx, GAP, window.innerWidth - SIZE - GAP) + "px";
      btn.style.top = clamp(e.clientY - drag.dy, GAP, window.innerHeight - SIZE - GAP) + "px";
    });

    function endDrag() {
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

    window.addEventListener("resize", () => { resize(); place(); });

    resize();
    place();

    const saved = read(ON_KEY);
    setSnow(saved === null ? !reduced() : saved === "1", false);
  }

  if (document.body) start();
  else document.addEventListener("DOMContentLoaded", start);
})();


/* ==========================================================================
   2. LOGGED IN ONLY: socket, notifications, push, skills popup, feedback
   ========================================================================== */

(function () {
  // The server sets data-auth="1" on the script tag for logged-in users.
  if (document.currentScript?.dataset.auth !== "1") return;

  if (window.__INAPP_JS_LOADED__) {
    console.warn("inapp-socket.js already loaded, skipping duplicate load");
    return;
  }
  window.__INAPP_JS_LOADED__ = true;

  const NOTIFICATION_AUTO_CLOSE_MS = 7000;
  const PUSH_DISMISS_KEY = "gleyo_push_dismissed_at";
  const PUSH_DISMISS_DAYS = 30;

  /* ---------- helpers ---------- */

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

  /* ---------- socket ---------- */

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

  /* ---------- in-app notifications ---------- */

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

  /* ---------- push notifications ---------- */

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

  /* ---------- skills popup ---------- */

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

  /* ---------- sprint feedback ---------- */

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