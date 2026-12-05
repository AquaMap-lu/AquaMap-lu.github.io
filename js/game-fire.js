"use strict";
/* ---------------- Spiel: Wasser marsch! ----------------
   Geschicklichkeitsspiel ohne Rätsel. In der Stadt brennt es: Mit dem Schlauch des Feuerwehrautos
   wird gelöscht, bevor ein Feuer zu groß wird. Katzen retten, die Regenwolke treffen, Turbo-Strahl holen.
   Der Wasserstrahl fliegt im Bogen „in das Bild hinein“ und landet genau dort, wo der Finger ist. */
const FIRE_ROUND_MAX = 25;   // höchstens so viele App-Punkte pro Runde
const FIRE_DAILY_MAX = 60;   // und pro Tag, damit das Gewinnspiel fair bleibt
const SOUND_KEY = "aqua-sound";
const G = 900;               // Schwerkraft für den Wasserstrahl (px/s²)
const HOUSES = [             // Breite und Höhe relativ, Fensterreihen fest (damit Feuer beim Drehen des Handys bleiben)
  { rows: 3, h: 0.62, color: "#F2C14E", roof: "#B5483B" },
  { rows: 4, h: 0.82, color: "#8FC3E0", roof: "#3D5A80" },
  { rows: 3, h: 0.56, color: "#F4A6A0", roof: "#7A4E3A" }
];

/* ---------- Töne: kleine Synthesizer-Geräusche, erst nach dem Antippen von „Los“ ---------- */
const sfx = {
  ctx: null, noise: null, spray: null,
  on: () => store.get(SOUND_KEY, true) !== false,
  init() {
    if (!this.ctx) { try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { this.ctx = null; } }
    if (!this.ctx) return;
    if (this.ctx.state === "suspended") this.ctx.resume();
    if (!this.noise) {
      const c = this.ctx, b = c.createBuffer(1, c.sampleRate, c.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.noise = b;
    }
  },
  tone(type, f1, f2, dur, vol = 0.16, delay = 0) {
    if (!this.on() || !this.ctx) return;
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(), t0 = c.currentTime + delay;
    o.type = type; o.frequency.setValueAtTime(f1, t0); o.frequency.exponentialRampToValueAtTime(Math.max(30, f2), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(c.destination); o.start(t0); o.stop(t0 + dur + 0.02);
  },
  hiss(dur, freq, vol, q = 1) {
    if (!this.on() || !this.ctx || !this.noise) return;
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t0 = c.currentTime;
    s.buffer = this.noise; f.type = "bandpass"; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f).connect(g).connect(c.destination); s.start(t0, Math.random() * 0.5); s.stop(t0 + dur + 0.02);
  },
  // Rauschen des Schlauchs, solange gespritzt wird
  sprayOn(on, turbo) {
    if (!this.ctx || !this.noise) return;
    if (!this.spray) {
      const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      s.buffer = this.noise; s.loop = true; f.type = "bandpass"; f.frequency.value = 1700; f.Q.value = 0.7; g.gain.value = 0;
      s.connect(f).connect(g).connect(c.destination); s.start();
      this.spray = { s, f, g };
    }
    const target = on && this.on() ? (turbo ? 0.11 : 0.075) : 0;
    this.spray.g.gain.setTargetAtTime(target, this.ctx.currentTime, 0.05);
    this.spray.f.frequency.setTargetAtTime(turbo ? 2300 : 1700, this.ctx.currentTime, 0.1);
  },
  sizzle() { this.hiss(0.12, 5200, 0.05, 2); },
  out() { this.hiss(0.35, 3400, 0.12, 0.8); [0, 0.08].forEach((d, i) => this.tone("triangle", 660 * (1 + i * 0.5), 990 * (1 + i * 0.5), 0.12, 0.09, d)); },
  boom() { this.tone("sine", 140, 38, 0.5, 0.32); this.hiss(0.4, 400, 0.22, 0.6); },
  meow() { this.tone("sine", 620, 880, 0.12, 0.12); this.tone("sine", 880, 560, 0.22, 0.12, 0.12); },
  rain() { this.hiss(1.6, 2600, 0.06, 0.5); },
  turbo() { [0, 0.08, 0.16, 0.24].forEach((d, i) => this.tone("square", 440 * (1 + i * 0.25), 520 * (1 + i * 0.25), 0.1, 0.05, d)); },
  empty() { this.tone("square", 220, 140, 0.12, 0.05); },
  // Tatütata zum Start
  siren() { [0, 0.42, 0.84].forEach((d) => { this.tone("triangle", 466, 466, 0.38, 0.07, d); this.tone("triangle", 622, 622, 0.38, 0.07, d + 0.21); }); },
  stop() { if (this.spray) this.spray.g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.03); }
};

let fire = null; // laufender Spielstand

function fireStats() { return profile.fire && typeof profile.fire === "object" ? profile.fire : { day: "", pts: 0, best: 0 }; }

function renderFire() {
  const best = fireStats().best || 0;
  $("#games-body").innerHTML = `${gameBack()}
    <div class="drops-head"><h3 class="g-title">${esc(t("Wasser marsch!"))}</h3>
      <button type="button" class="icon-btn" id="dsound" aria-pressed="${sfx.on()}" aria-label="${esc(t("Ton"))}">${soundIcon(sfx.on())}</button></div>
    <div class="drops-wrap fire-wrap" id="dwrap">
      <canvas id="dcanvas" role="img" aria-label="${esc(t("Spielfeld: Häuser brennen, lösch sie mit dem Wasserstrahl."))}"></canvas>
      <div class="drops-over" id="dover"></div>
      <p class="sr-only" id="dlive" aria-live="polite"></p>
    </div>
    <p class="fine">${esc(t("Halt den Finger oder die Maus auf ein Feuer, dann spritzt der Schlauch dorthin. Am Computer geht es auch mit den Pfeiltasten und der Leertaste."))}</p>`;
  $("#dsound").onclick = (e) => {
    const on = !sfx.on(); store.set(SOUND_KEY, on); e.currentTarget.setAttribute("aria-pressed", String(on)); e.currentTarget.innerHTML = soundIcon(on);
    if (on) { sfx.init(); sfx.out(); } else sfx.stop();
  };
  setupFire();
  showFireStart(best);
}
const soundIcon = (on) => `<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor"/>${on
  ? '<path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'
  : '<path d="m16 9.5 5 5m0-5-5 5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'}</svg>`;

function fireLegendHTML() {
  const chip = (icon, label) => `<li><span class="dl-ic">${icon}</span><span>${esc(label)}</span></li>`;
  return `<ul class="drops-legend">
    ${chip("🔥", t("Lösch jedes Feuer: 10 Punkte, schnell gelöscht noch mehr"))}
    ${chip("⏱️", t("Brennt ein Feuer zu lange, platzt das Fenster: ein Herz weg"))}
    ${chip("🐱", t("Katze retten: 30 Punkte"))}
    ${chip("☁️", t("Triff die Wolke, dann regnet es"))}
    ${chip("⚡", t("5 Feuer hintereinander: Turbo-Strahl"))}
  </ul>`;
}
function showFireStart(best) {
  const o = $("#dover"); o.hidden = false;
  o.innerHTML = `<div class="dover-card"><p class="dover-t">${esc(t("Feuer in der Stadt!"))}</p>
    <p>${esc(t("Die Feuerwehr braucht dich. Lösch die Brände, bevor sie zu groß werden. Lass zwischendurch los, damit sich der Tank wieder füllt."))}</p>
    ${fireLegendHTML()}
    ${best ? `<p class="fine">${esc(t("Dein Rekord: {n}", { n: num(best) }))}</p>` : ""}
    <button type="button" class="act primary wide" id="dgo">${esc(t("Los geht's!"))}</button></div>`;
  $("#dgo").onclick = () => { sfx.init(); startFire(); };
  $("#dgo").focus({ preventScroll: true });
}

/* ---------- Aufbau ---------- */
function layoutCity(f) {
  const W = f.W, H = f.H, ground = H - 104, pad = 10, gap = 8;
  const hw = (W - pad * 2 - gap * (HOUSES.length - 1)) / HOUSES.length;
  const maxH = ground - 86;
  f.ground = ground;
  f.houses = HOUSES.map((h, i) => {
    const x = pad + i * (hw + gap), hh = Math.round(maxH * h.h), y = ground - hh;
    return { ...h, x, y, w: hw, hh };
  });
  // Fenster: je Haus 2 Spalten, die unterste Etage hat die Tür
  const old = f.windows || [];
  f.windows = [];
  f.houses.forEach((h, hi) => {
    const ww = Math.min(40, (h.w - 3 * 12) / 2), wh = Math.min(34, ww * 0.9);
    const usable = h.hh - 58, step = usable / h.rows;
    for (let r = 0; r < h.rows; r++) for (let col = 0; col < 2; col++) {
      const cx = h.x + h.w * (col === 0 ? 0.3 : 0.7);
      const w = { house: hi, r, col, x: cx - ww / 2, y: h.y + 14 + r * step + (step - wh) / 2, w: ww, h: wh };
      const prev = old[f.windows.length];
      w.fire = prev ? prev.fire : null; w.broken = prev ? prev.broken : 0;
      f.windows.push(w);
    }
  });
  // Feuerwehrauto unten in der Mitte
  const tw = Math.min(250, W * 0.66);
  f.truck = { x: W / 2 - tw / 2, y: H - 74, w: tw, h: 46 };
  f.nozzle = { x: W / 2 - tw * 0.12, y: H - 86 };
}
function setupFire() {
  stopFire();
  const cv = $("#dcanvas"), wrap = $("#dwrap");
  const fit = () => {
    if (!fire || !cv.isConnected) return;
    const w = Math.min(560, wrap.clientWidth), h = Math.round(Math.max(430, Math.min(640, window.innerHeight - 290)));
    const dpr = Math.min(2, window.devicePixelRatio || 1), ow = fire.W || w, oh = fire.H || h;
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); cv.style.width = w + "px"; cv.style.height = h + "px";
    fire.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    fire.ax *= w / ow; fire.ay *= h / oh;
    fire.W = w; fire.H = h; layoutCity(fire);
    fire.water = []; fire.fx = []; fire.smoke = [];
    drawFire();
  };
  fire = { cv, ctx: cv.getContext("2d"), W: 0, H: 0, running: false, over: false, ax: 0, ay: 0, spraying: false, keys: {}, raf: 0, last: 0,
    water: [], fx: [], smoke: [], windows: [], houses: [], t: 0 };
  fit(); fire.ax = fire.W / 2; fire.ay = fire.H * 0.4;
  fire.fit = fit;
  window.addEventListener("resize", fit);
  // Steuerung: Finger oder Maus gedrückt halten = spritzen, wohin der Finger zeigt
  const aim = (e) => {
    if (!fire) return;
    const r = cv.getBoundingClientRect();
    fire.ax = Math.max(6, Math.min(fire.W - 6, e.clientX - r.left));
    fire.ay = Math.max(20, Math.min(fire.ground - 6, e.clientY - r.top - (e.pointerType === "touch" ? 18 : 0)));
    fire.pointer = true;
  };
  cv.addEventListener("pointerdown", (e) => { if (!fire || !fire.running) return; cv.setPointerCapture && cv.setPointerCapture(e.pointerId); aim(e); fire.spraying = true; e.preventDefault(); });
  cv.addEventListener("pointermove", (e) => { if (fire && (fire.spraying || e.pointerType === "mouse")) aim(e); });
  const up = () => { if (fire) fire.spraying = false; };
  cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up); cv.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") up(); });
  fire.onKey = (e) => {
    if (!fire || view !== "games" || !game || game.mode !== "fire") return;
    const down = e.type === "keydown";
    if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", " "].includes(e.key)) { fire.keys[e.key] = down; if (fire.running) e.preventDefault(); }
    if (down && (e.key === "p" || e.key === "Escape") && fire.running) pauseFire();
  };
  document.addEventListener("keydown", fire.onKey);
  document.addEventListener("keyup", fire.onKey);
}
function stopFire() {
  if (!fire) return;
  cancelAnimationFrame(fire.raf); fire.running = false; sfx.stop();
  window.removeEventListener("resize", fire.fit);
  document.removeEventListener("keydown", fire.onKey); document.removeEventListener("keyup", fire.onKey);
  fire = null;
}
function startFire() {
  Object.assign(fire, { running: true, over: false, water: [], fx: [], smoke: [], score: 0, lives: 3, t: 0, tank: 100, idle: 0, emit: 0,
    combo: 0, lastOut: -9, turbo: 0, spawnIn: 1.2, cloud: null, cloudIn: 14, shake: 0, out: 0, cats: 0, lastSizzle: 0, emptyT: 0, lastBoom: "", spraying: false });
  fire.windows.forEach((w) => { w.fire = null; w.broken = 0; });
  // zwei kleine Brände zum Start
  ignite(randomWindow(), 0.3); ignite(randomWindow(), 0.22);
  $("#dover").hidden = true;
  sfx.siren();
  fire.last = performance.now();
  fire.raf = requestAnimationFrame(fireLoop);
}
function pauseFire() {
  if (!fire || !fire.running) return;
  fire.running = false; fire.spraying = false; cancelAnimationFrame(fire.raf); sfx.stop();
  const o = $("#dover"); if (!o) return;
  o.hidden = false;
  o.innerHTML = `<div class="dover-card"><p class="dover-t">${esc(t("Pause"))}</p><p>${esc(t("Die Feuer warten auf dich."))}</p>
    <button type="button" class="act primary wide" id="dgo">${esc(t("Weiter"))}</button></div>`;
  $("#dgo").onclick = () => { sfx.init(); o.hidden = true; fire.running = true; fire.last = performance.now(); fire.raf = requestAnimationFrame(fireLoop); };
}
document.addEventListener("visibilitychange", () => { if (document.hidden) pauseFire(); });

function randomWindow() {
  const free = fire.windows.filter((w) => !w.fire);
  return free.length ? free[Math.floor(Math.random() * free.length)] : null;
}
function ignite(w, i = 0.25) {
  if (!w || w.fire) return;
  w.fire = { i, t0: fire.t, hot: 0, ph: Math.random() * 6, cat: Math.random() < 0.13 && fire.t > 4 };
}
function neighbours(w) { return fire.windows.filter((o) => o !== w && o.house === w.house && Math.abs(o.r - w.r) + Math.abs(o.col - w.col) === 1); }

/* ---------- Spielschleife ---------- */
function fireLoop(now) {
  const f = fire; if (!f || !f.running) return;
  if (view !== "games" || !game || game.mode !== "fire" || !f.cv.isConnected) { pauseFire(); return; }
  const dt = Math.min(0.05, (now - f.last) / 1000); f.last = now; f.t += dt;
  // Zielen mit Tasten
  const kx = (f.keys.ArrowRight ? 1 : 0) - (f.keys.ArrowLeft ? 1 : 0), ky = (f.keys.ArrowDown ? 1 : 0) - (f.keys.ArrowUp ? 1 : 0);
  if (kx || ky) { f.ax = Math.max(6, Math.min(f.W - 6, f.ax + kx * 380 * dt)); f.ay = Math.max(20, Math.min(f.ground - 6, f.ay + ky * 380 * dt)); f.pointer = true; }
  const wantSpray = f.spraying || !!f.keys[" "];
  // Tank: spritzen braucht Wasser, Pause füllt ihn wieder
  const turbo = f.turbo > 0;
  if (turbo) f.turbo -= dt;
  let spraying = false;
  if (wantSpray && (f.tank > 0.5 || turbo)) {
    spraying = true; f.idle = 0;
    if (!turbo) f.tank = Math.max(0, f.tank - 23 * dt);
  } else {
    f.idle += dt;
    if (f.idle > 0.3) f.tank = Math.min(100, f.tank + 17 * dt);
    if (wantSpray && f.tank <= 0.5 && f.t - f.emptyT > 1.2) { f.emptyT = f.t; sfx.empty(); say(t("Tank leer! Kurz loslassen."), f.W / 2, f.ground - 20, "#C0392B", true); }
  }
  sfx.sprayOn(spraying, turbo);
  f.isSpraying = spraying;
  if (spraying) {
    f.emit += (turbo ? 250 : 140) * dt;
    while (f.emit >= 1) { f.emit--; shoot(turbo); }
  } else f.emit = 0;
  // Wasser fliegt; landet es, wird geprüft, was getroffen wurde
  for (const p of f.water) {
    p.vy += G * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.age += dt;
    if (p.age >= p.T) { p.dead = true; land(p); }
  }
  f.water = f.water.filter((p) => !p.dead);
  // Feuer wachsen, breiten sich aus, platzen
  const grow = 0.085 + f.t / 950, flash = Math.max(2.3, 3.8 - f.t / 90);
  for (const w of f.windows) {
    const fi = w.fire; if (!fi) continue;
    if (fi.wet > 0) fi.wet -= dt;
    else fi.i = Math.min(1, fi.i + grow * dt);
    if (Math.random() < fi.i * 3 * dt && f.smoke.length < 90) f.smoke.push({ x: w.x + w.w / 2 + (Math.random() - 0.5) * w.w * 0.6, y: w.y - 6, r: 6 + Math.random() * 6, vx: 8 + Math.random() * 10, vy: -26 - Math.random() * 18, life: 2.4, max: 2.4 });
    if (fi.i > 0.8 && Math.random() < 0.045 * dt * (1 + f.t / 60)) ignite(neighbours(w).filter((o) => !o.fire)[0], 0.2);
    if (fi.i >= 1) {
      fi.hot += dt;
      if (fi.hot >= flash) flashover(w);
    } else fi.hot = Math.max(0, fi.hot - dt * 0.5);
  }
  // Neue Brände
  f.spawnIn -= dt;
  if (f.spawnIn <= 0) {
    ignite(randomWindow(), 0.2 + Math.random() * 0.1);
    f.spawnIn = Math.max(0.8, 2.5 - f.t / 38) * (0.7 + Math.random() * 0.6);
  }
  // Regenwolke
  f.cloudIn -= dt;
  if (!f.cloud && f.cloudIn <= 0) {
    const fromLeft = Math.random() < 0.5;
    f.cloud = { x: fromLeft ? -60 : f.W + 60, y: 44 + Math.random() * 24, vx: (fromLeft ? 1 : -1) * (26 + Math.random() * 12), hits: 0, rain: 0, done: false };
  }
  if (f.cloud) {
    const c = f.cloud;
    c.x += c.vx * dt * (c.rain > 0 ? 0.35 : 1);
    if (c.rain > 0) {
      c.rain -= dt;
      for (const w of f.windows) if (w.fire && Math.abs(w.x + w.w / 2 - c.x) < 70) { w.fire.i -= 0.75 * dt; w.fire.wet = 0.4; if (w.fire.i <= 0) putOut(w, true); }
      if (Math.random() < 0.9) f.fx.push({ type: "rain", x: c.x + (Math.random() - 0.5) * 110, y: c.y + 20, vy: 520, life: 0.9, max: 0.9 });
    }
    if (c.x < -90 || c.x > f.W + 90) { f.cloud = null; f.cloudIn = 18 + Math.random() * 10; }
  }
  // Effekte
  f.fx = f.fx.filter((p) => (p.life -= dt) > 0);
  f.fx.forEach((p) => { p.y += (p.vy || 0) * dt; p.x += (p.vx || 0) * dt; if (p.g) p.vy += p.g * dt; if (p.grow) p.r += p.grow * dt; });
  f.smoke = f.smoke.filter((s) => (s.life -= dt) > 0);
  f.smoke.forEach((s) => { s.x += s.vx * dt; s.y += s.vy * dt; s.r += 9 * dt; });
  if (f.shake > 0) f.shake -= dt;
  drawFire();
  if (f.lives <= 0) return endFire();
  f.raf = requestAnimationFrame(fireLoop);
}
function shoot(turbo) {
  const f = fire, n = f.nozzle;
  const tx = f.ax + (Math.random() - 0.5) * (turbo ? 30 : 18), ty = f.ay + (Math.random() - 0.5) * (turbo ? 30 : 18);
  const dx = tx - n.x, dy = ty - n.y, dist = Math.hypot(dx, dy);
  const T = Math.max(0.28, Math.min(0.85, dist / 640));
  f.water.push({ x: n.x, y: n.y, vx: dx / T, vy: dy / T - 0.5 * G * T, age: 0, T, turbo });
  f.nozzleAng = Math.atan2(dy / T - 0.5 * G * T, dx / T);
}
function land(p) {
  const f = fire;
  // Wolke getroffen?
  const c = f.cloud;
  if (c && !c.rain && Math.hypot(p.x - c.x, p.y - c.y) < 46) {
    c.hits++;
    if (c.hits >= 24) { c.rain = 3.6; sfx.rain(); say(t("Es regnet!"), c.x, c.y + 54, "#006E9E", true); }
    return;
  }
  // Brennendes Fenster getroffen? (Fenster und die Flammen darüber zählen)
  for (const w of f.windows) {
    const fi = w.fire; if (!fi) continue;
    const top = w.y - 10 - 34 * fi.i;
    if (p.x > w.x - 8 && p.x < w.x + w.w + 8 && p.y > top && p.y < w.y + w.h + 6) {
      fi.i -= p.turbo ? 0.014 : 0.0105; fi.wet = 0.35;
      if (Math.random() < 0.22 && f.fx.length < 260) f.fx.push({ type: "steam", x: p.x, y: p.y, vx: (Math.random() - 0.5) * 20, vy: -40 - Math.random() * 30, r: 5 + Math.random() * 5, grow: 18, life: 0.9, max: 0.9 });
      if (f.t - f.lastSizzle > 0.12) { f.lastSizzle = f.t; sfx.sizzle(); }
      if (fi.i <= 0) putOut(w, false);
      return;
    }
  }
  // sonst: Spritzer an der Wand oder in der Luft
  if (f.fx.length < 260) for (let i = 0; i < 2; i++) f.fx.push({ type: "drop", x: p.x, y: p.y, vx: (Math.random() - 0.5) * 80, vy: -40 - Math.random() * 50, g: 700, life: 0.45, max: 0.45 });
}
function putOut(w, byRain) {
  const f = fire, fi = w.fire; if (!fi) return;
  w.fire = null;
  const quick = f.t - fi.t0 < 3;
  f.combo = f.t - f.lastOut < 3.2 ? f.combo + 1 : 1; f.lastOut = f.t;
  const mult = Math.min(4, 1 + Math.floor((f.combo - 1) / 3));
  let pts = (10 + (quick ? 5 : 0)) * mult;
  if (fi.cat) { pts += 30; f.cats++; sfx.meow(); say(t("Miau! Katze gerettet!"), w.x + w.w / 2, w.y - 34, "#B5483B", true); }
  f.score += pts; f.out++;
  sfx.out();
  for (let i = 0; i < 7; i++) f.fx.push({ type: "steam", x: w.x + w.w / 2 + (Math.random() - 0.5) * w.w, y: w.y + w.h / 2, vx: (Math.random() - 0.5) * 40, vy: -50 - Math.random() * 40, r: 7 + Math.random() * 6, grow: 22, life: 1.1, max: 1.1 });
  say(quick && !byRain ? t("Blitzschnell! +{n}", { n: pts }) : `+${pts}`, w.x + w.w / 2, w.y - 8, "#006E9E", quick);
  if (f.combo === 5 && !f.turbo) { f.turbo = 6; sfx.turbo(); say(t("Turbo-Strahl!"), f.W / 2, f.H * 0.42, "#B07A00", true); }
  else if (mult > 1 && f.combo % 3 === 1) say(t("Combo ×{n}!", { n: mult }), f.W / 2, f.H * 0.36, "#006E9E", true);
}
function flashover(w) {
  const f = fire, fi = w.fire;
  f.lives--; f.shake = 0.45; w.broken = 1;
  fi.hot = 0; fi.i = 0.7;
  sfx.boom(); if (navigator.vibrate) navigator.vibrate(90);
  if (fi.cat) { fi.cat = false; say(t("Die Katze springt aufs Dach!"), w.x + w.w / 2, w.y - 40, "#4A6178"); }
  say(t("Fenster geplatzt!"), Math.min(f.W - 80, Math.max(80, w.x + w.w / 2)), w.y - 14, "#C0392B", true);
  for (let i = 0; i < 12; i++) f.fx.push({ type: "glass", x: w.x + w.w / 2, y: w.y + w.h / 2, vx: (Math.random() - 0.5) * 260, vy: -80 - Math.random() * 160, g: 700, life: 0.9, max: 0.9, rot: Math.random() * 6 });
  neighbours(w).filter((o) => !o.fire).slice(0, 2).forEach((o) => ignite(o, 0.45));
  const live = $("#dlive"); if (live) live.textContent = t("Noch {n} Herzen", { n: f.lives });
}
function say(text, x, y, color = "#13304D", big = false) {
  // frische Texte in der Nähe schieben den neuen nach oben, damit nichts übereinander steht
  x = Math.max(70, Math.min(fire.W - 70, x));
  for (let k = 0; k < 4; k++) {
    const hit = fire.fx.some((p) => p.type === "text" && p.life > p.max - 0.7 && Math.abs(p.x - x) < 130 && Math.abs(p.y - y) < 24);
    if (!hit) break; y -= 26;
  }
  fire.fx.push({ type: "text", text, x, y, vy: -42, life: 1.2, max: 1.2, color, big });
}

function endFire() {
  const f = fire; f.running = false; f.over = true; f.spraying = false; cancelAnimationFrame(f.raf); sfx.stop();
  const today0 = today();
  const old = fireStats();
  const a = old.day === today0 ? { ...old } : { day: today0, pts: 0, best: old.best || 0 };
  const isBest = f.score > (a.best || 0);
  if (isBest) a.best = f.score;
  const want = Math.min(FIRE_ROUND_MAX, Math.floor(f.score / 12));
  const pts = Math.max(0, Math.min(want, FIRE_DAILY_MAX - a.pts));
  a.pts += pts; profile.fire = a;
  if (pts > 0) award(pts, t("im Spiel Wasser marsch!")); else saveProfile();
  const o = $("#dover"); o.hidden = false;
  o.innerHTML = `<div class="dover-card"><p class="dover-t">${esc(isBest && f.score > 0 ? t("Neuer Rekord!") : t("Einsatz vorbei!"))}</p>
    <p>${esc(t("Ein Feuer ist zu groß geworden."))}</p>
    <p class="dover-score"><strong>${num(f.score)}</strong> ${esc(t("Punkte im Einsatz"))}</p>
    <p class="fire-stats">${esc(f.out === 1 ? t("1 Feuer gelöscht") : t("{n} Feuer gelöscht", { n: f.out }))}${f.cats ? ` · ${esc(f.cats === 1 ? t("1 Katze gerettet") : t("{n} Katzen gerettet", { n: f.cats }))}` : ""}</p>
    <p class="fine">${esc(pts > 0 ? t("+{n} Punkte für dein Profil", { n: pts }) : want > 0 ? t("Für heute hast du in diesem Spiel alle Punkte gesammelt. Spiel einfach zum Spaß weiter!") : t("Lösch mindestens ein Feuer, um Punkte fürs Profil zu bekommen."))}</p>
    ${!isBest && a.best ? `<p class="fine">${esc(t("Dein Rekord: {n}", { n: num(a.best) }))}</p>` : ""}
    <div class="row2"><button type="button" class="act" id="dback">${esc(t("Alle Spiele"))}</button><button type="button" class="act primary" id="dgo">${esc(t("Nochmal"))}</button></div></div>`;
  $("#dgo").onclick = () => { sfx.init(); startFire(); };
  $("#dback").onclick = () => { stopFire(); game = null; renderGames(); };
  $("#dgo").focus({ preventScroll: true });
  const live = $("#dlive"); if (live) live.textContent = t("Einsatz vorbei. {n} Punkte.", { n: f.score });
}

/* ---------- Zeichnen ---------- */
const FONT = '"Atkinson Hyperlegible Next", system-ui, sans-serif';
function drawFire() {
  const f = fire; if (!f || !f.W) return;
  const c = f.ctx, W = f.W, H = f.H, dark = document.documentElement.getAttribute("data-theme") === "dark";
  c.save();
  if (f.shake > 0) c.translate((Math.random() - 0.5) * 10 * f.shake, (Math.random() - 0.5) * 10 * f.shake);
  // Abendhimmel
  const sky = c.createLinearGradient(0, 0, 0, f.ground);
  if (dark) { sky.addColorStop(0, "#0B1626"); sky.addColorStop(0.6, "#2A2C4F"); sky.addColorStop(1, "#5B3A4A"); }
  else { sky.addColorStop(0, "#2B4C7E"); sky.addColorStop(0.55, "#E9886A"); sky.addColorStop(1, "#FFD39A"); }
  c.fillStyle = sky; c.fillRect(-10, -10, W + 20, H + 20);
  if (dark) { c.fillStyle = "rgba(255,255,255,.7)"; for (let i = 0; i < 26; i++) { const x = (i * 137) % W, y = (i * 71) % (f.ground * 0.5); c.fillRect(x, y, 1.6, 1.6); } }
  // Silhouette der Stadt im Hintergrund
  c.fillStyle = dark ? "rgba(10,18,32,.55)" : "rgba(60,50,90,.28)";
  for (let i = 0; i < 9; i++) { const bw = W / 8, x = i * bw - 14, bh = 60 + ((i * 47) % 70); c.fillRect(x, f.ground - bh - 40, bw - 6, bh + 40); }
  if (f.cloud) drawCloudFx(c, f.cloud, dark);
  // Häuser
  f.houses.forEach((h) => drawHouse(c, h, dark));
  // Fenster mit Licht oder Feuer
  for (const w of f.windows) drawWindow(c, w, f);
  // Glühen und Flammen
  c.globalCompositeOperation = "lighter";
  for (const w of f.windows) if (w.fire) {
    const cx = w.x + w.w / 2, cy = w.y + w.h / 2, r = 26 + 46 * w.fire.i;
    const g = c.createRadialGradient(cx, cy, 2, cx, cy, r);
    g.addColorStop(0, `rgba(255,150,60,${0.45 * w.fire.i})`); g.addColorStop(1, "rgba(255,120,40,0)");
    c.fillStyle = g; c.fillRect(cx - r, cy - r, r * 2, r * 2);
  }
  c.globalCompositeOperation = "source-over";
  for (const w of f.windows) if (w.fire) drawFlames(c, w, f.t);
  const help = t("Hilfe!");
  for (const w of f.windows) if (w.fire && w.fire.cat) drawCat(c, w.x + w.w / 2, w.y + w.h - 2, f.t, w.fire.ph, help);
  // Rauch
  for (const s of f.smoke) { const a = s.life / s.max; c.fillStyle = dark ? `rgba(120,120,135,${0.32 * a})` : `rgba(70,70,80,${0.3 * a})`; c.beginPath(); c.arc(s.x, s.y, s.r, 0, Math.PI * 2); c.fill(); }
  // Straße
  c.fillStyle = dark ? "#1A2430" : "#4B5563"; c.fillRect(-10, f.ground, W + 20, H - f.ground + 10);
  c.fillStyle = dark ? "#2A3645" : "#9CA3AF"; c.fillRect(-10, f.ground, W + 20, 6);
  c.fillStyle = "rgba(255,255,255,.55)"; for (let x = 10; x < W; x += 46) c.fillRect(x, H - 16, 24, 4);
  // Wasserstrahl (Tropfen werden kleiner, weil sie „ins Bild“ fliegen)
  c.lineCap = "round";
  for (const p of f.water) {
    const k = 1 - 0.45 * (p.age / p.T);
    c.strokeStyle = p.turbo ? "rgba(140,230,255,.95)" : "rgba(70,190,245,.9)"; c.lineWidth = (p.turbo ? 8 : 6.5) * k;
    c.beginPath(); c.moveTo(p.x - p.vx * 0.026, p.y - p.vy * 0.026); c.lineTo(p.x, p.y); c.stroke();
  }
  // Effekte
  for (const p of f.fx) {
    const a = Math.max(0, p.life / p.max);
    if (p.type === "steam") { c.fillStyle = `rgba(255,255,255,${0.55 * a})`; c.beginPath(); c.arc(p.x, p.y, p.r, 0, Math.PI * 2); c.fill(); }
    else if (p.type === "drop") { c.fillStyle = `rgba(120,210,250,${a})`; c.beginPath(); c.arc(p.x, p.y, 2.6, 0, Math.PI * 2); c.fill(); }
    else if (p.type === "rain") { c.strokeStyle = `rgba(120,200,250,${0.8 * a})`; c.lineWidth = 2; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - 2, p.y + 12); c.stroke(); }
    else if (p.type === "glass") { c.save(); c.translate(p.x, p.y); c.rotate(p.rot + p.life * 8); c.fillStyle = `rgba(200,235,255,${a})`; c.fillRect(-3, -3, 6, 4); c.restore(); }
  }
  drawTruck(c, f, dark);
  // Zielkreuz
  if (f.running && (f.pointer || f.isSpraying)) {
    c.strokeStyle = f.isSpraying ? "rgba(255,255,255,.9)" : "rgba(255,255,255,.55)"; c.lineWidth = 2;
    c.beginPath(); c.arc(f.ax, f.ay, 12, 0, Math.PI * 2); c.moveTo(f.ax - 18, f.ay); c.lineTo(f.ax - 7, f.ay); c.moveTo(f.ax + 7, f.ay); c.lineTo(f.ax + 18, f.ay); c.stroke();
  }
  // Texte
  for (const p of f.fx) if (p.type === "text") {
    const a = Math.max(0, p.life / p.max);
    c.globalAlpha = a; c.font = `800 ${p.big ? 21 : 17}px ${FONT}`; c.textAlign = "center";
    c.lineWidth = 4; c.strokeStyle = "rgba(255,255,255,.92)"; c.strokeText(p.text, p.x, p.y);
    c.fillStyle = p.color; c.fillText(p.text, p.x, p.y); c.globalAlpha = 1;
  }
  c.restore();
  drawHud(c, f, dark);
}
function drawHouse(c, h, dark) {
  c.fillStyle = h.color; c.strokeStyle = "#13304D"; c.lineWidth = 2;
  c.fillRect(h.x, h.y, h.w, h.hh); c.strokeRect(h.x, h.y, h.w, h.hh);
  // Dach mit Schornstein
  c.fillStyle = "#13304D"; c.fillRect(h.x + h.w * 0.68, h.y - 30, 10, 22);
  c.fillStyle = h.roof; c.beginPath(); c.moveTo(h.x - 5, h.y + 1); c.lineTo(h.x + h.w / 2, h.y - 26); c.lineTo(h.x + h.w + 5, h.y + 1); c.closePath(); c.fill(); c.stroke();
  // Tür
  const dw = Math.min(26, h.w * 0.26);
  c.fillStyle = "#5B3A29"; c.fillRect(h.x + h.w / 2 - dw / 2, h.y + h.hh - 38, dw, 38); c.strokeRect(h.x + h.w / 2 - dw / 2, h.y + h.hh - 38, dw, 38);
  c.fillStyle = "#F2C14E"; c.beginPath(); c.arc(h.x + h.w / 2 + dw * 0.28, h.y + h.hh - 18, 2, 0, Math.PI * 2); c.fill();
  if (dark) { c.fillStyle = "rgba(0,0,20,.35)"; c.fillRect(h.x, h.y, h.w, h.hh); }
}
function drawWindow(c, w, f) {
  const fi = w.fire;
  if (fi) {
    const g = c.createLinearGradient(0, w.y, 0, w.y + w.h);
    g.addColorStop(0, "#FFE07A"); g.addColorStop(1, fi.i > 0.6 ? "#FF5A1F" : "#FF9A2E");
    c.fillStyle = g;
  } else c.fillStyle = w.broken ? "#1B1B22" : "#2B4A66";
  c.fillRect(w.x, w.y, w.w, w.h);
  if (!fi && !w.broken) { c.fillStyle = "rgba(255,255,255,.18)"; c.fillRect(w.x + 4, w.y + 4, w.w * 0.28, w.h - 8); }
  if (w.broken) {
    c.strokeStyle = "rgba(255,255,255,.55)"; c.lineWidth = 1.4; c.beginPath();
    c.moveTo(w.x, w.y + 6); c.lineTo(w.x + 7, w.y + 11); c.lineTo(w.x + 3, w.y + 18);
    c.moveTo(w.x + w.w, w.y + 4); c.lineTo(w.x + w.w - 8, w.y + 10); c.lineTo(w.x + w.w - 4, w.y + 15); c.stroke();
  }
  // Fensterkreuz und Rahmen
  c.strokeStyle = "#13304D"; c.lineWidth = 2; c.strokeRect(w.x, w.y, w.w, w.h);
  c.beginPath(); c.moveTo(w.x + w.w / 2, w.y); c.lineTo(w.x + w.w / 2, w.y + w.h); c.stroke();
  // Warnung: gleich platzt das Fenster
  if (fi && fi.hot > 0) {
    const flash = Math.max(2.3, 3.8 - f.t / 90), k = fi.hot / flash, pulse = 0.5 + 0.5 * Math.sin(f.t * (8 + 14 * k));
    c.strokeStyle = `rgba(230,40,40,${0.5 + 0.5 * pulse})`; c.lineWidth = 3;
    c.beginPath(); c.arc(w.x + w.w / 2, w.y + w.h / 2, Math.max(w.w, w.h) * 0.75, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - k)); c.stroke();
  }
}
function drawFlames(c, w, time) {
  const fi = w.fire, base = w.y + w.h * 0.7, n = 3;
  const layers = [["#E8361C", 1], ["#FF8A1E", 0.72], ["#FFD84A", 0.42]];
  for (let k = 0; k < n; k++) {
    const cx = w.x + w.w * (0.2 + 0.3 * k), ph = fi.ph + k * 1.7;
    const hgt = (16 + 44 * fi.i) * (0.8 + 0.35 * Math.sin(ph * 3)) * (1 + 0.14 * Math.sin(time * 11 + ph)), wid = w.w * (0.32 + 0.22 * fi.i);
    for (const [col, s] of layers) {
      const flick = Math.sin(time * 9 + ph) * wid * 0.16, sway = Math.sin(time * 6.5 + ph * 2) * wid * 0.14;
      c.fillStyle = col; c.beginPath();
      c.moveTo(cx - wid / 2 * s, base);
      c.quadraticCurveTo(cx - wid / 2 * s - sway, base - hgt * s * 0.55, cx + flick, base - hgt * s);
      c.quadraticCurveTo(cx + wid / 2 * s + sway, base - hgt * s * 0.55, cx + wid / 2 * s, base);
      c.closePath(); c.fill();
    }
  }
}
function drawCat(c, x, y, time, ph, label) {
  const bob = Math.sin(time * 6 + ph) * 1.5;
  c.save(); c.translate(x, y + bob);
  c.fillStyle = "#3B3B44";
  c.beginPath(); c.ellipse(0, -9, 9, 8, 0, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.moveTo(-8, -13); c.lineTo(-6, -21); c.lineTo(-2, -15); c.moveTo(8, -13); c.lineTo(6, -21); c.lineTo(2, -15); c.fill();
  c.fillStyle = "#9BE36B"; c.beginPath(); c.arc(-3.5, -10, 1.8, 0, Math.PI * 2); c.arc(3.5, -10, 1.8, 0, Math.PI * 2); c.fill();
  // „Hilfe!“-Blase
  if (Math.sin(time * 2 + ph) > 0) {
    c.font = `800 11px ${FONT}`; c.textAlign = "center"; c.fillStyle = "#fff"; c.strokeStyle = "#13304D"; c.lineWidth = 3;
    c.strokeText(label, 0, -27); c.fillText(label, 0, -27);
  }
  c.restore();
}
function drawCloudFx(c, cl, dark) {
  c.fillStyle = cl.rain > 0 ? (dark ? "#7C8FA3" : "#9FB3C8") : (dark ? "#D7E6EF" : "#FFFFFF");
  c.beginPath();
  [[-38, 8, 22], [-14, -6, 28], [16, -2, 26], [40, 10, 20], [0, 14, 24]].forEach(([dx, dy, r]) => { c.moveTo(cl.x + dx + r, cl.y + dy); c.arc(cl.x + dx, cl.y + dy, r, 0, Math.PI * 2); });
  c.fill();
  c.fillStyle = "#13304D"; c.beginPath(); c.arc(cl.x - 10, cl.y + 6, 3, 0, Math.PI * 2); c.arc(cl.x + 10, cl.y + 6, 3, 0, Math.PI * 2); c.fill();
  c.strokeStyle = "#13304D"; c.lineWidth = 2; c.beginPath(); c.arc(cl.x, cl.y + 12, 6, 0.25, Math.PI - 0.25); c.stroke();
  if (!cl.rain) {
    // zeigt, wie oft sie noch getroffen werden muss
    c.fillStyle = "rgba(0,110,158,.9)"; c.fillRect(cl.x - 26, cl.y + 30, 52 * Math.min(1, cl.hits / 24), 4);
    c.strokeStyle = "rgba(255,255,255,.8)"; c.lineWidth = 1; c.strokeRect(cl.x - 26, cl.y + 30, 52, 4);
  }
}
function drawTruck(c, f, dark) {
  const tr = f.truck, x = tr.x, y = tr.y, w = tr.w, h = tr.h;
  // Leiter
  c.fillStyle = "#C9D1D9"; c.fillRect(x + w * 0.08, y - 10, w * 0.56, 6);
  c.strokeStyle = "#8B95A1"; c.lineWidth = 2; for (let i = 0; i < 9; i++) { const lx = x + w * 0.1 + i * (w * 0.52 / 8); c.beginPath(); c.moveTo(lx, y - 10); c.lineTo(lx, y - 4); c.stroke(); }
  // Aufbau und Führerhaus
  c.fillStyle = "#D7263D"; c.strokeStyle = "#13304D"; c.lineWidth = 2;
  c.beginPath(); c.roundRect ? c.roundRect(x, y, w * 0.72, h, 6) : c.rect(x, y, w * 0.72, h); c.fill(); c.stroke();
  c.beginPath(); c.moveTo(x + w * 0.72, y + h); c.lineTo(x + w * 0.72, y - 4); c.lineTo(x + w * 0.9, y - 4); c.lineTo(x + w, y + 14); c.lineTo(x + w, y + h); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = "#F2F2F2"; c.fillRect(x + 6, y + h * 0.55, w * 0.66, 5);
  // Fenster mit dem Feuerwehr-Tropfen
  c.fillStyle = "#BFE6F6"; c.beginPath(); c.moveTo(x + w * 0.75, y + 2); c.lineTo(x + w * 0.88, y + 2); c.lineTo(x + w * 0.97, y + 16); c.lineTo(x + w * 0.75, y + 16); c.closePath(); c.fill(); c.stroke();
  const dx = x + w * 0.83, dy = y + 12;
  c.fillStyle = "#00A3E0"; c.beginPath(); c.arc(dx, dy, 6, 0, Math.PI * 2); c.fill();
  c.fillStyle = "#F2C14E"; c.beginPath(); c.arc(dx, dy - 3, 6.5, Math.PI, 0); c.fill();
  c.fillStyle = "#13304D"; c.fillRect(dx - 3, dy - 1, 1.6, 1.6); c.fillRect(dx + 1.5, dy - 1, 1.6, 1.6);
  // Blaulicht
  const on = Math.floor(f.t * 6) % 2 === 0;
  [[x + w * 0.78, on], [x + w * 0.86, !on]].forEach(([lx, lit]) => {
    c.fillStyle = lit ? "#4FC3FF" : "#1E4E79"; c.beginPath(); c.arc(lx, y - 7, 4, 0, Math.PI * 2); c.fill();
    if (lit && f.running) { c.fillStyle = "rgba(79,195,255,.25)"; c.beginPath(); c.arc(lx, y - 7, 14, 0, Math.PI * 2); c.fill(); }
  });
  // Räder
  [x + w * 0.18, x + w * 0.5, x + w * 0.86].forEach((wx) => { c.fillStyle = "#1F2933"; c.beginPath(); c.arc(wx, y + h, 11, 0, Math.PI * 2); c.fill(); c.fillStyle = "#9CA3AF"; c.beginPath(); c.arc(wx, y + h, 4.5, 0, Math.PI * 2); c.fill(); });
  // Wasserwerfer
  const n = f.nozzle, ang = f.nozzleAng != null ? f.nozzleAng : -Math.PI / 2;
  c.fillStyle = "#4B5563"; c.beginPath(); c.arc(n.x, n.y + 10, 9, 0, Math.PI * 2); c.fill();
  c.save(); c.translate(n.x, n.y + 6); c.rotate(ang);
  c.fillStyle = f.turbo > 0 ? "#F5B700" : "#9CA3AF"; c.strokeStyle = "#13304D"; c.lineWidth = 2;
  c.beginPath(); c.roundRect ? c.roundRect(0, -4.5, 26, 9, 3) : c.rect(0, -4.5, 26, 9); c.fill(); c.stroke();
  c.restore();
  // Tankanzeige auf dem Aufbau
  const gx = x + 8, gy = y + 8, gw = w * 0.36;
  c.fillStyle = "rgba(255,255,255,.85)"; c.fillRect(gx, gy, gw, 10);
  c.fillStyle = f.turbo > 0 ? "#F5B700" : (f.tank != null && f.tank < 20 ? "#E53935" : "#00A3E0"); c.fillRect(gx, gy, gw * ((f.turbo > 0 ? 100 : (f.tank != null ? f.tank : 100)) / 100), 10);
  c.strokeStyle = "#13304D"; c.lineWidth = 1.5; c.strokeRect(gx, gy, gw, 10);
  c.font = `800 10px ${FONT}`; c.fillStyle = "#fff"; c.textAlign = "left"; c.fillText(f.turbo > 0 ? t("TURBO") : t("Tank"), gx + gw + 5, gy + 9);
}
function drawHud(c, f, dark) {
  c.font = "20px system-ui, sans-serif"; c.textAlign = "left";
  for (let i = 0; i < 3; i++) { c.globalAlpha = i < (f.lives != null ? f.lives : 3) ? 1 : 0.25; c.fillText("❤️", 10 + i * 26, 30); }
  c.globalAlpha = 1;
  c.textAlign = "right"; c.font = `800 26px ${FONT}`;
  c.lineWidth = 4; c.strokeStyle = "rgba(19,48,77,.6)"; c.strokeText(num(f.score || 0), f.W - 12, 33);
  c.fillStyle = "#fff"; c.fillText(num(f.score || 0), f.W - 12, 33);
  const mult = Math.min(4, 1 + Math.floor(((f.combo || 1) - 1) / 3));
  if (f.running && mult > 1 && f.t - f.lastOut < 3.2) { c.font = `800 14px ${FONT}`; c.fillStyle = "#FFE07A"; c.fillText(`×${mult}`, f.W - 12, 52); }
}
