"use strict";
/* ---------------- Spiel: Aqua Rush ----------------
   Endlos-Läufer nach dem Vorbild bekannter Handy-Spiele: Ein Wassertropfen surft auf drei Bahnen
   einen Fluss entlang. Wischen nach links/rechts wechselt die Bahn, nach oben wird gesprungen,
   nach unten getaucht. Tropfen sammeln, Hindernissen ausweichen, Power-ups holen.
   Gezeichnet in Pseudo-3D auf einem Canvas, Musik und Geräusche mit WebAudio. */
const RUSH_ROUND_MAX = 25;   // höchstens so viele App-Punkte pro Runde
const RUSH_DAILY_MAX = 60;   // und pro Tag, damit das Gewinnspiel fair bleibt
const SOUND_KEY = "aqua-sound";
const LANE = 1.7;            // Abstand der Bahnen
const ZP = 3;                // Abstand des Spielers zur Kamera
const ZFAR = 72;             // Sichtweite
const CAM_Y = 4.5;           // Kamerahöhe
const GRAV = 38, JUMP_V = 12.5, DIVE_T = 0.8;
const RIVER = 2.75;          // halbe Flussbreite
const FONT = '"Atkinson Hyperlegible Next", system-ui, sans-serif';
const OBST = {
  barrel: { len: 0.9, h: 1.0, jump: true },
  rock: { len: 1.3, h: 2.6 },
  boat: { len: 3.0, h: 1.7, moves: 7 },
  log: { len: 0.8, h: 0.75, all: true, jump: true },
  bridge: { len: 0.9, bottom: 0.32, all: true, dive: true }
};
const POWER = {
  magnet: { dur: 10, color: "#E53935" },
  shield: { dur: 15, color: "#7E57C2" },
  double: { dur: 10, color: "#F5B700" },
  wave: { dur: 5, color: "#00A3E0" }
};

/* ---------- Töne und Musik ---------- */
const sfx = {
  ctx: null, noise: null, master: null,
  on: () => store.get(SOUND_KEY, true) !== false,
  init() {
    if (!this.ctx) { try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { this.ctx = null; } }
    if (!this.ctx) return;
    if (this.ctx.state === "suspended") this.ctx.resume();
    if (!this.noise) {
      const c = this.ctx, b = c.createBuffer(1, c.sampleRate, c.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.noise = b; this.master = c.createGain(); this.master.gain.value = 1; this.master.connect(c.destination);
    }
  },
  tone(type, f1, f2, dur, vol = 0.14, at = null) {
    if (!this.on() || !this.ctx) return;
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(), t0 = at != null ? at : c.currentTime;
    o.type = type; o.frequency.setValueAtTime(f1, t0); o.frequency.exponentialRampToValueAtTime(Math.max(30, f2), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(this.master); o.start(t0); o.stop(t0 + dur + 0.02);
  },
  hiss(dur, freq, vol, q = 1, at = null, type = "bandpass") {
    if (!this.on() || !this.ctx || !this.noise) return;
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t0 = at != null ? at : c.currentTime;
    s.buffer = this.noise; f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f).connect(g).connect(this.master); s.start(t0, Math.random() * 0.5); s.stop(t0 + dur + 0.02);
  },
  coin(n) { const f = 988 * Math.pow(2, Math.min(n, 14) / 12); this.tone("triangle", f, f * 1.02, 0.09, 0.09); this.tone("sine", f * 2, f * 2, 0.06, 0.04); },
  gold() { [0, 0.06, 0.12].forEach((d, i) => this.tone("triangle", 1320 * (1 + i * 0.25), 1500 * (1 + i * 0.25), 0.1, 0.08, this.ctx && this.ctx.currentTime + d)); },
  jump() { this.tone("sine", 330, 720, 0.16, 0.1); this.hiss(0.18, 1800, 0.05, 0.7); },
  dive() { this.tone("sine", 260, 90, 0.22, 0.14); this.hiss(0.3, 600, 0.08, 0.6); },
  land() { this.hiss(0.22, 1300, 0.08, 0.6); },
  lane() { this.hiss(0.09, 2600, 0.035, 1.2); },
  power() { if (!this.ctx) return; [0, 0.07, 0.14, 0.21].forEach((d, i) => this.tone("square", 523 * Math.pow(2, [0, 4, 7, 12][i] / 12), 523 * Math.pow(2, [0, 4, 7, 12][i] / 12), 0.1, 0.05, this.ctx.currentTime + d)); },
  pop() { this.tone("sine", 900, 200, 0.15, 0.12); this.hiss(0.15, 3000, 0.06); },
  crash() { this.tone("sine", 160, 40, 0.5, 0.3); this.hiss(0.5, 900, 0.2, 0.5); }
};
// kleine Schleife: Bass, Bassdrum, Hi-Hat und eine Melodie in a-Moll, 124 Schläge pro Minute
const music = {
  timer: null, step: 0, next: 0,
  bass: [55, 0, 55, 55, 0, 55, 65.41, 0, 43.65, 0, 43.65, 43.65, 0, 49, 49, 0],
  lead: [880, 0, 0, 1046.5, 0, 987.8, 0, 880, 0, 0, 783.99, 0, 659.25, 0, 783.99, 0],
  start() {
    this.stop();
    if (!sfx.on() || !sfx.ctx) return;
    this.step = 0; this.next = sfx.ctx.currentTime + 0.08;
    this.timer = setInterval(() => this.tick(), 25);
  },
  stop() { if (this.timer) clearInterval(this.timer); this.timer = null; },
  tick() {
    const c = sfx.ctx; if (!c || !sfx.on()) return this.stop();
    const spb = 60 / 124 / 2;
    while (this.next < c.currentTime + 0.12) { this.play(this.step, this.next); this.next += spb; this.step = (this.step + 1) % 64; }
  },
  play(i, at) {
    const s = i % 16, bar = Math.floor(i / 16);
    if (s % 4 === 0) sfx.tone("sine", 150, 42, 0.16, 0.22, at);
    if (s % 4 === 2) sfx.hiss(0.03, 8000, 0.03, 0.5, at, "highpass");
    if (s % 8 === 4) sfx.hiss(0.12, 1900, 0.05, 0.8, at);
    const b = this.bass[s]; if (b) sfx.tone("triangle", b * 2, b * 2, 0.2, 0.08, at);
    const l = this.lead[s]; if (l && bar % 2 === 1) sfx.tone("square", l / 2, l / 2, 0.11, 0.025, at);
  }
};

let rush = null; // laufender Spielstand

function rushStats() { return profile.rush && typeof profile.rush === "object" ? profile.rush : { day: "", pts: 0, best: 0 }; }

function renderRush() {
  const best = rushStats().best || 0;
  $("#games-body").innerHTML = `${gameBack()}
    <div class="drops-head"><h3 class="g-title">Aqua Rush</h3>
      <button type="button" class="icon-btn" id="dsound" aria-pressed="${sfx.on()}" aria-label="${esc(t("Ton und Musik"))}">${soundIcon(sfx.on())}</button></div>
    <div class="drops-wrap rush-wrap" id="dwrap">
      <canvas id="dcanvas" role="img" aria-label="${esc(t("Spielfeld: Ein Wassertropfen surft auf einem Fluss."))}"></canvas>
      <div class="drops-over" id="dover"></div>
      <p class="sr-only" id="dlive" aria-live="polite"></p>
    </div>
    <p class="fine">${esc(t("Wischen oder auf den Rand tippen. Am Computer mit den Pfeiltasten."))}</p>`;
  $("#dsound").onclick = (e) => {
    const on = !sfx.on(); store.set(SOUND_KEY, on); e.currentTarget.setAttribute("aria-pressed", String(on)); e.currentTarget.innerHTML = soundIcon(on);
    if (on) { sfx.init(); sfx.coin(0); if (rush && rush.running) music.start(); } else music.stop();
  };
  setupRush();
  showRushStart(best);
}
const soundIcon = (on) => `<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor"/>${on
  ? '<path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'
  : '<path d="m16 9.5 5 5m0-5-5 5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'}</svg>`;

function rushLegendHTML() {
  const chip = (icon, label) => `<li><span class="dl-ic">${icon}</span><span>${esc(label)}</span></li>`;
  return `<ul class="drops-legend">
    ${chip("↔️", t("Nach links oder rechts wischen: Bahn wechseln"))}
    ${chip("⬆️", t("Nach oben wischen: über Fässer und Baumstämme springen"))}
    ${chip("⬇️", t("Nach unten wischen: unter Stegen durchtauchen"))}
    ${chip("💧", t("Tropfen sammeln, Goldtropfen sind 25 Punkte wert"))}
    ${chip("🧲", t("Power-ups: Magnet, Schutzblase, doppelte Punkte, Riesenwelle"))}
  </ul>`;
}
function showRushStart(best) {
  const o = $("#dover"); o.hidden = false;
  o.innerHTML = `<div class="dover-card"><p class="dover-t">Aqua Rush</p>
    <p>${esc(t("Surf als Wassertropfen den Fluss entlang. Je weiter du kommst, desto schneller wird es."))}</p>
    ${rushLegendHTML()}
    ${best ? `<p class="fine">${esc(t("Dein Rekord: {n}", { n: num(best) }))}</p>` : ""}
    <button type="button" class="act primary wide" id="dgo">${esc(t("Los geht's!"))}</button></div>`;
  $("#dgo").onclick = () => { sfx.init(); startRush(); };
  $("#dgo").focus({ preventScroll: true });
}

/* ---------- Aufbau ---------- */
function setupRush() {
  stopRush();
  const cv = $("#dcanvas"), wrap = $("#dwrap");
  const fit = () => {
    if (!rush || !cv.isConnected) return;
    const w = Math.min(560, wrap.clientWidth), h = Math.round(Math.max(460, Math.min(680, window.innerHeight - 280)));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); cv.style.width = w + "px"; cv.style.height = h + "px";
    rush.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    rush.W = w; rush.H = h; rush.hy = Math.round(h * 0.3);
    rush.F = (h - 118 - rush.hy) * ZP / CAM_Y;
    // nicht breiter als das Bild
    rush.F = Math.min(rush.F, (w * 0.29) * ZP / LANE);
    drawRush();
  };
  rush = { cv, ctx: cv.getContext("2d"), W: 0, H: 0, running: false, over: false, keys: {}, raf: 0, last: 0, t: 0, dist: 0, objs: [], scen: [], fx: [],
    p: { lane: 0, x: 0, y: 0, vy: 0, dive: 0, air: false, spin: 0, lean: 0 }, camX: 0, speed: 14,
    pw: { magnet: 0, shield: 0, double: 0, wave: 0 }, score: 0, drops: 0, inv: 0, crash: 0, hint: null, shake: 0, flash: 0 };
  for (let s0 = 0; s0 < ZFAR + 20; s0 += 7) scenery(s0); // Landschaft schon hinter dem Startbildschirm
  fit();
  rush.fit = fit;
  window.addEventListener("resize", fit);
  // Wischen und Tippen
  let g = null;
  cv.addEventListener("pointerdown", (e) => { if (!rush || !rush.running) return; g = { x: e.clientX, y: e.clientY, t: performance.now(), done: false }; cv.setPointerCapture && cv.setPointerCapture(e.pointerId); e.preventDefault(); });
  cv.addEventListener("pointermove", (e) => {
    if (!g || g.done || !rush || !rush.running) return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 26) return;
    g.done = true;
    if (Math.abs(dx) > Math.abs(dy)) act(dx < 0 ? "left" : "right"); else act(dy < 0 ? "up" : "down");
  });
  cv.addEventListener("pointerup", (e) => {
    if (g && !g.done && rush && rush.running && performance.now() - g.t < 350) {
      const r = cv.getBoundingClientRect(), x = (e.clientX - r.left) / r.width;
      act(x < 0.33 ? "left" : x > 0.67 ? "right" : "up");
    }
    g = null;
  });
  cv.addEventListener("pointercancel", () => { g = null; });
  rush.onKey = (e) => {
    if (!rush || view !== "games" || !game || game.mode !== "rush" || e.type !== "keydown") return;
    const map = { ArrowLeft: "left", a: "left", ArrowRight: "right", d: "right", ArrowUp: "up", w: "up", " ": "up", ArrowDown: "down", s: "down" };
    if (map[e.key] && rush.running) { e.preventDefault(); act(map[e.key]); }
    if ((e.key === "p" || e.key === "Escape") && rush.running) pauseRush();
  };
  document.addEventListener("keydown", rush.onKey);
}
function stopRush() {
  if (!rush) return;
  cancelAnimationFrame(rush.raf); rush.running = false; music.stop();
  window.removeEventListener("resize", rush.fit);
  document.removeEventListener("keydown", rush.onKey);
  rush = null;
}
function startRush() {
  const r = rush;
  Object.assign(r, { running: true, over: false, t: 0, dist: 0, speed: 14, objs: [], scen: [], fx: [], score: 0, drops: 0, streak: 0, lastCoin: -9,
    pw: { magnet: 0, shield: 0, double: 0, wave: 0 }, inv: 0, crash: 0, genS: 26, scenS: 0, archS: 260, hint: null, shake: 0, flash: 0 });
  r.p = { lane: 0, x: 0, y: 0, vy: 0, dive: 0, air: false, spin: 0, lean: 0 };
  r.camX = 0;
  r.tutorial = (rushStats().best || 0) < 400;
  r.genS = 40;
  if (r.tutorial) {
    // Einstieg: jede Bewegung einmal üben
    row(34, [["barrel", 0]], [[-1, 0.5, 4]], "up");
    row(62, [["rock", 0], ["rock", -1]], [[1, 0.5, 5]], "right");
    row(92, [["bridge", null]], [[0, -0.35, 3]], "down");
    row(118, [["rock", 1], ["barrel", 0]], [[-1, 0.5, 5]], "left");
    r.genS = 146;
  }
  for (let s = 0; s < ZFAR + 20; s += 7) scenery(s);
  r.scenS = Math.ceil((ZFAR + 20) / 7) * 7; // nicht doppelt pflanzen
  $("#dover").hidden = true;
  music.start();
  r.last = performance.now();
  r.raf = requestAnimationFrame(rushLoop);
}
function pauseRush() {
  if (!rush || !rush.running) return;
  rush.running = false; cancelAnimationFrame(rush.raf); music.stop();
  const o = $("#dover"); if (!o) return;
  o.hidden = false;
  o.innerHTML = `<div class="dover-card"><p class="dover-t">${esc(t("Pause"))}</p><p>${esc(t("Der Fluss wartet auf dich."))}</p>
    <button type="button" class="act primary wide" id="dgo">${esc(t("Weiter"))}</button></div>`;
  $("#dgo").onclick = () => { sfx.init(); o.hidden = true; rush.running = true; music.start(); rush.last = performance.now(); rush.raf = requestAnimationFrame(rushLoop); };
}
document.addEventListener("visibilitychange", () => { if (document.hidden) pauseRush(); });

function act(dir) {
  const r = rush, p = r.p; if (r.crash) return;
  if (dir === "left" && p.lane > -1) { p.lane--; sfx.lane(); }
  else if (dir === "right" && p.lane < 1) { p.lane++; sfx.lane(); }
  else if (dir === "up" && !p.air && r.pw.wave <= 0) { p.air = true; p.vy = JUMP_V; p.dive = 0; p.spin = 0; sfx.jump(); }
  else if (dir === "down" && r.pw.wave <= 0) {
    if (p.air) { p.vy = -26; p.wantDive = true; } // schnell runter und gleich abtauchen
    else { p.dive = DIVE_T; sfx.dive(); splash(0, 0.1, 8); }
  }
  if (r.hint && r.hint.need === dir) r.hint.ok = true;
}

/* ---------- Strecke erzeugen ---------- */
function row(s, obst, drops, hint) {
  const r = rush;
  for (const [kind, lane] of obst) r.objs.push({ kind, lane, s, hit: false });
  for (const [lane, y, n] of drops) for (let i = 0; i < n; i++) r.objs.push({ kind: "drop", lane, s: s - 2 - i * 1.6, y, gold: false });
  if (hint) r.objs.push({ kind: "hint", s, need: hint });
}
function genRow(s) {
  const r = rush, lanes = [-1, 0, 1], pick = () => lanes[Math.floor(Math.random() * 3)];
  const others = (l) => lanes.filter((x) => x !== l);
  const lvl = Math.min(1, r.t / 120), roll = r.t < 8 ? (Math.random() < 0.6 ? Math.random() * 0.22 : 0.8 + Math.random() * 0.1) : Math.random();
  let len = 0;
  if (roll < 0.22) {                                  // ein Hindernis
    const l = pick(), [a, b] = others(l);
    r.objs.push({ kind: Math.random() < 0.55 ? "barrel" : "rock", lane: l, s });
    line(Math.random() < 0.5 ? a : b, s - 4, 6, 0.5);
  } else if (roll < 0.42 + lvl * 0.08) {              // zwei Hindernisse, eine Bahn frei
    const free = pick(), [a, b] = others(free);
    r.objs.push({ kind: Math.random() < 0.6 ? "rock" : "barrel", lane: a, s });
    r.objs.push({ kind: Math.random() < 0.6 ? "rock" : "barrel", lane: b, s: s + (Math.random() < 0.4 ? 3 : 0) });
    line(free, s - 3, 5, 0.5);
    if (Math.random() < 0.08 + lvl * 0.04) powerup(free, s + 4);
  } else if (roll < 0.56) {                           // Fässer oder Baumstamm: springen
    if (Math.random() < 0.5) r.objs.push({ kind: "log", lane: null, s });
    else lanes.forEach((l) => r.objs.push({ kind: "barrel", lane: l, s }));
    arc(pick(), s, 7);
  } else if (roll < 0.68) {                           // Steg: tauchen
    r.objs.push({ kind: "bridge", lane: null, s });
    line(pick(), s + 1.5, 4, -0.35);
  } else if (roll < 0.8) {                            // Boot kommt entgegen
    const l = pick();
    // das Boot fährt entgegen: so weit hinten starten, dass es den Spieler ungefähr bei s trifft
    r.objs.push({ kind: "boat", lane: l, s: (s * (r.speed + OBST.boat.moves) - OBST.boat.moves * r.dist) / r.speed });
    line(others(l)[Math.floor(Math.random() * 2)], s, 8, 0.5);
    len = 6;
  } else if (roll < 0.9) {                            // Slalom aus Tropfen, kurz durchatmen
    let l = pick();
    for (let i = 0; i < 10; i++) { if (i % 4 === 3) l = Math.max(-1, Math.min(1, l + (Math.random() < 0.5 ? -1 : 1))); r.objs.push({ kind: "drop", lane: l, s: s - i * 1.6, y: 0.5, gold: Math.random() < 0.04 }); }
    if (Math.random() < 0.3) powerup(pick(), s + 6);
    len = 6;
  } else {                                            // Felsen links und rechts, Fass in der Mitte
    r.objs.push({ kind: "rock", lane: -1, s }, { kind: "rock", lane: 1, s }, { kind: "barrel", lane: 0, s });
    arc(0, s, 7);
  }
  return len;
}
function line(lane, s, n, y) { for (let i = 0; i < n; i++) rush.objs.push({ kind: "drop", lane, s: s - i * 1.6, y, gold: Math.random() < 0.03 }); }
function arc(lane, s, n) { for (let i = 0; i < n; i++) { const k = i / (n - 1); rush.objs.push({ kind: "drop", lane, s: s - 4.5 + k * 9, y: 0.5 + Math.sin(k * Math.PI) * 1.7, gold: i === Math.floor(n / 2) && Math.random() < 0.35 }); } }
function powerup(lane, s) { const kinds = Object.keys(POWER); rush.objs.push({ kind: "power", p: kinds[Math.floor(Math.random() * kinds.length)], lane, s, y: 0.75 }); }
function scenery(s) {
  const r = rush;
  [-1, 1].forEach((side) => {
    const k = Math.random();
    if (k < 0.55) r.scen.push({ kind: "tree", x: side * (3.9 + Math.random() * 1.2), s: s + Math.random() * 3, v: Math.random() });
    else if (k < 0.75) r.scen.push({ kind: "lamp", x: side * 3.25, s });
    if (Math.random() < 0.35) r.scen.push({ kind: "house", x: side * (6.4 + Math.random() * 1.5), s: s + Math.random() * 4, v: Math.floor(Math.random() * 5) });
  });
}

/* ---------- Spielschleife ---------- */
function rushLoop(now) {
  const r = rush; if (!r || !r.running) return;
  if (view !== "games" || !game || game.mode !== "rush" || !r.cv.isConnected) { pauseRush(); return; }
  const dt = Math.min(0.04, (now - r.last) / 1000); r.last = now;
  if (r.crash) {
    r.crash -= dt; r.p.y += r.p.vy * dt; r.p.vy -= GRAV * dt; r.p.spin += dt * 9;
    stepFx(dt); drawRush();
    if (r.crash <= 0) return endRush();
    r.raf = requestAnimationFrame(rushLoop); return;
  }
  r.t += dt;
  const wave = r.pw.wave > 0;
  r.speed = Math.min(34, 14 + r.t * 0.16) * (wave ? 1.45 : 1);
  const ds = r.speed * dt; r.dist += ds;
  const mult = r.pw.double > 0 ? 2 : 1;
  r.score += ds * mult;
  for (const k in r.pw) if (r.pw[k] > 0) { r.pw[k] -= dt; if (r.pw[k] <= 0 && k === "wave") { r.p.air = true; r.p.vy = 2; } }
  if (r.inv > 0) r.inv -= dt;
  if (r.flash > 0) r.flash -= dt;
  if (r.shake > 0) r.shake -= dt;
  // Spieler
  const p = r.p, tx = p.lane * LANE;
  p.lean = (tx - p.x) * 0.5;
  p.x += (tx - p.x) * Math.min(1, dt * 15);
  if (wave) { p.y += (1.7 - p.y) * Math.min(1, dt * 6); p.air = false; p.dive = 0; }
  else if (p.air) {
    p.vy -= GRAV * dt; p.y += p.vy * dt; p.spin += dt * 9.6;
    if (p.y <= 0) { p.y = 0; p.vy = 0; p.air = false; p.spin = 0; sfx.land(); splash(p.x, 0.1, 10); if (p.wantDive) { p.wantDive = false; p.dive = DIVE_T; sfx.dive(); } }
  } else if (p.y > 0) p.y = Math.max(0, p.y - dt * 6);
  if (p.dive > 0) p.dive -= dt;
  r.camX += (p.x * 0.55 - r.camX) * Math.min(1, dt * 6);
  // Strecke nachliefern
  while (r.genS - r.dist < ZFAR + 6) { const extra = genRow(r.genS); r.genS += Math.max(10, r.speed * 0.62) + extra + Math.random() * 6; }
  while (r.scenS - r.dist < ZFAR + 6) { scenery(r.scenS); r.scenS += 7; }
  if (r.archS - r.dist < ZFAR) { r.scen.push({ kind: "arch", x: 0, s: r.archS }); r.archS += 380 + Math.random() * 200; }
  // Boote fahren entgegen
  for (const o of r.objs) if (o.kind === "boat") o.s -= OBST.boat.moves * dt;
  // Zusammenstöße und Einsammeln
  const py = p.dive > 0 ? -0.55 : p.y;
  for (const o of r.objs) {
    if (o.hit) continue;
    const dz = o.s - r.dist;
    if (o.kind === "hint") { if (dz < 24 && dz > 0 && !r.hint) { o.hit = true; r.hint = { need: o.need, until: o.s + 1 }; } continue; }
    if (o.kind === "drop" || o.kind === "power") {
      const near = Math.abs(o.lane * LANE - p.x) < 0.9 && Math.abs(dz) < 0.75 && Math.abs((o.y || 0.5) - Math.max(py, 0)) < 1.15;
      const pull = (r.pw.magnet > 0 || wave) && o.kind === "drop" && dz < 9 && dz > -0.5;
      if (pull) { o.lane += (p.x / LANE - o.lane) * Math.min(1, dt * 9); o.y = (o.y || 0.5) + (Math.max(py, 0) + 0.5 - (o.y || 0.5)) * Math.min(1, dt * 9); }
      if (near || (pull && Math.abs(dz) < 0.9)) { o.hit = true; collect(o); }
      continue;
    }
    const def = OBST[o.kind]; if (!def) continue;
    if (Math.abs(dz) > def.len / 2 + 0.35) continue;
    if (!def.all && Math.abs(o.lane * LANE - p.x) > 0.95) continue;
    if (wave || r.inv > 0) continue;
    let safe = false;
    if (def.jump && py > def.h - 0.12) safe = true;
    if (def.dive && p.dive > 0) safe = true;
    if (!safe) { o.hit = true; hitObstacle(o); if (!r.running || r.crash) break; }
  }
  r.objs = r.objs.filter((o) => o.s - r.dist > -4 && !(o.hit && (o.kind === "drop" || o.kind === "power" || o.kind === "hint")));
  r.scen = r.scen.filter((o) => o.s - r.dist > -3);
  if (r.hint && (r.dist > r.hint.until || r.hint.ok)) r.hint = null;
  // Gischt hinter dem Brett
  if (!p.air && p.dive <= 0 && Math.random() < 0.9) r.fx.push({ type: "spray", x: p.x + (Math.random() - 0.5) * 0.9, y: 0.05, z: ZP - 0.2, vx: (Math.random() - 0.5) * 3, vy: 1.5 + Math.random() * 2, vz: -2, life: 0.4, max: 0.4 });
  if (p.dive > 0) for (let i = 0; i < 2; i++) r.fx.push({ type: "bubble", x: p.x + (Math.random() - 0.5) * 0.9, y: -0.05, z: ZP - 0.1, vx: (Math.random() - 0.5) * 0.8, vy: 0.9 + Math.random(), vz: -1.5, life: 0.5, max: 0.5 });
  stepFx(dt);
  drawRush();
  r.raf = requestAnimationFrame(rushLoop);
}
function stepFx(dt) {
  const r = rush;
  r.fx = r.fx.filter((f) => (f.life -= dt) > 0);
  for (const f of r.fx) {
    if (f.type === "text") { f.sy -= 40 * dt; continue; }
    f.x += (f.vx || 0) * dt; f.y += (f.vy || 0) * dt; f.z += (f.vz || 0) * dt;
    if (f.type !== "bubble") f.vy -= 9 * dt;
  }
}
function splash(x, y, n) { for (let i = 0; i < n; i++) rush.fx.push({ type: "spray", x: x + (Math.random() - 0.5) * 0.8, y, z: ZP + (Math.random() - 0.5) * 0.5, vx: (Math.random() - 0.5) * 6, vy: 2 + Math.random() * 4, vz: 0, life: 0.6, max: 0.6 }); }
function popText(text, color, big) {
  const r = rush; let sy = r.H * 0.36;
  // nicht über einen Text schreiben, der noch frisch ist
  for (let k = 0; k < 3 && r.fx.some((f) => f.type === "text" && f.life > f.max - 0.8 && Math.abs(f.sy - sy) < 32); k++) sy += 36;
  r.fx.push({ type: "text", text, color, big, sx: r.W / 2, sy, life: 1.1, max: 1.1 });
}
function collect(o) {
  const r = rush, mult = r.pw.double > 0 ? 2 : 1;
  if (o.kind === "drop") {
    r.streak = r.t - r.lastCoin < 0.6 ? r.streak + 1 : 0; r.lastCoin = r.t;
    r.drops += o.gold ? 5 : 1; r.score += (o.gold ? 25 : 5) * mult;
    if (o.gold) { sfx.gold(); popText(`+${25 * mult}`, "#F5B700", false); } else sfx.coin(r.streak);
    r.fx.push({ type: "spark", x: o.lane * LANE, y: o.y || 0.5, z: ZP, life: 0.3, max: 0.3, gold: o.gold });
    return;
  }
  const def = POWER[o.p];
  r.pw[o.p] = def.dur; sfx.power(); r.flash = 0.25;
  popText({ magnet: t("Magnet!"), shield: t("Schutzblase!"), double: t("Doppelte Punkte!"), wave: t("Riesenwelle!") }[o.p], def.color, true);
}
function hitObstacle(o) {
  const r = rush;
  if (r.pw.shield > 0) {
    r.pw.shield = 0; r.inv = 1.2; sfx.pop(); r.shake = 0.25; splash(r.p.x, 0.5, 16);
    popText(t("Blase geplatzt!"), "#7E57C2", true);
    return;
  }
  // Platsch: kurze Absturz-Animation, dann vorbei
  r.crash = 1.1; r.p.vy = 7; r.p.air = true; r.shake = 0.5; sfx.crash(); music.stop(); splash(r.p.x, 0.3, 24);
  if (navigator.vibrate) navigator.vibrate(120);
  r.crashedBy = o.kind;
  popText(t("Platsch!"), "#C0392B", true);
}
function endRush() {
  const r = rush; r.running = false; r.over = true; cancelAnimationFrame(r.raf); music.stop();
  const score = Math.floor(r.score), meters = Math.floor(r.dist);
  const today0 = today(), old = rushStats();
  const a = old.day === today0 ? { ...old } : { day: today0, pts: 0, best: old.best || 0 };
  const isBest = score > (a.best || 0);
  if (isBest) a.best = score;
  const want = Math.min(RUSH_ROUND_MAX, Math.floor(score / 60));
  const pts = Math.max(0, Math.min(want, RUSH_DAILY_MAX - a.pts));
  a.pts += pts; profile.rush = a;
  if (pts > 0) award(pts, t("im Spiel Aqua Rush")); else saveProfile();
  const why = { barrel: t("Gegen ein Fass gesurft."), rock: t("Volle Kanne gegen einen Felsen."), boat: t("Das Boot war schneller."), log: t("Über den Baumstamm gestolpert."), bridge: t("Den Steg nicht gesehen.") }[r.crashedBy] || "";
  const o = $("#dover"); o.hidden = false;
  o.innerHTML = `<div class="dover-card"><p class="dover-t">${esc(isBest && score > 0 ? t("Neuer Rekord!") : t("Platsch!"))}</p>
    <p>${esc(why)}</p>
    <p class="dover-score"><strong>${num(score)}</strong> ${esc(t("Punkte"))}</p>
    <p class="fire-stats">${esc(t("{m} Meter gesurft", { m: num(meters) }))} · ${esc(r.drops === 1 ? t("1 Tropfen gesammelt") : t("{n} Tropfen gesammelt", { n: num(r.drops) }))}</p>
    <p class="fine">${esc(pts > 0 ? t("+{n} Punkte für dein Profil", { n: pts }) : want > 0 ? t("Für heute hast du in diesem Spiel alle Punkte gesammelt. Spiel einfach zum Spaß weiter!") : t("Ab 60 Punkten gibt es Punkte fürs Profil."))}</p>
    ${!isBest && a.best ? `<p class="fine">${esc(t("Dein Rekord: {n}", { n: num(a.best) }))}</p>` : ""}
    <div class="row2"><button type="button" class="act" id="dback">${esc(t("Alle Spiele"))}</button><button type="button" class="act primary" id="dgo">${esc(t("Nochmal"))}</button></div></div>`;
  $("#dgo").onclick = () => { sfx.init(); startRush(); };
  $("#dback").onclick = () => { stopRush(); game = null; renderGames(); };
  $("#dgo").focus({ preventScroll: true });
  const live = $("#dlive"); if (live) live.textContent = t("Spiel vorbei. {n} Punkte.", { n: score });
}

/* ---------- Zeichnen (Pseudo-3D) ---------- */
function proj(x, y, z) { const r = rush, k = r.F / z; return { x: r.W / 2 + (x - r.camX) * k, y: r.hy + (CAM_Y - y) * k, k }; }
function drawRush() {
  const r = rush; if (!r || !r.W) return;
  const c = r.ctx, W = r.W, H = r.H, dark = document.documentElement.getAttribute("data-theme") === "dark";
  c.save();
  if (r.shake > 0) c.translate((Math.random() - 0.5) * 14 * r.shake, (Math.random() - 0.5) * 14 * r.shake);
  drawSky(c, r, dark);
  // Ufer
  const g = c.createLinearGradient(0, r.hy, 0, H);
  g.addColorStop(0, dark ? "#1E3B2C" : "#7CC36B"); g.addColorStop(1, dark ? "#2C5A3E" : "#4E9F3D");
  c.fillStyle = g; c.fillRect(-20, r.hy, W + 40, H - r.hy + 20);
  // Uferweg und Fluss
  quad(c, -RIVER - 0.7, -RIVER, 0.2, dark ? "#6E6254" : "#D9C7A3");
  quad(c, RIVER, RIVER + 0.7, 0.2, dark ? "#6E6254" : "#D9C7A3");
  const zn = 0.9, a = proj(-RIVER, 0, ZFAR), b = proj(RIVER, 0, ZFAR), cc = proj(RIVER, 0, zn), d = proj(-RIVER, 0, zn);
  const wg = c.createLinearGradient(0, r.hy, 0, H);
  wg.addColorStop(0, dark ? "#16466A" : "#5CC6F0"); wg.addColorStop(1, dark ? "#0C2E4A" : "#0E8CC4");
  c.fillStyle = wg; c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.lineTo(cc.x, cc.y); c.lineTo(d.x, d.y); c.closePath(); c.fill();
  // Wellenstreifen, die auf einen zukommen
  const off = r.dist % 4;
  for (let i = 0; i < 18; i++) {
    const z = ZP - 2 + i * 4 - off; if (z < 1) continue;
    const p1 = proj(-RIVER, 0, z), p2 = proj(RIVER, 0, z), p3 = proj(RIVER, 0, z + 0.5), p4 = proj(-RIVER, 0, z + 0.5);
    c.fillStyle = `rgba(255,255,255,${Math.max(0, 0.16 - z / 500)})`;
    c.beginPath(); c.moveTo(p1.x, p1.y); c.lineTo(p2.x, p2.y); c.lineTo(p3.x, p3.y); c.lineTo(p4.x, p4.y); c.closePath(); c.fill();
  }
  // Bojen zwischen den Bahnen
  const boff = r.dist % 5;
  for (let i = 0; i < 14; i++) {
    const z = ZP + i * 5 - boff; if (z < 1.2) continue;
    [-LANE / 2, LANE / 2].forEach((x) => { const q = proj(x, 0.05, z); c.fillStyle = `rgba(255,255,255,${Math.min(0.85, 2.5 / z + 0.1)})`; c.beginPath(); c.ellipse(q.x, q.y, Math.max(1, 0.09 * q.k), Math.max(0.6, 0.04 * q.k), 0, 0, Math.PI * 2); c.fill(); });
  }
  // Alles nach Entfernung sortiert zeichnen, der Spieler dazwischen
  const list = [];
  for (const o of r.objs) { if (o.kind === "hint" || (o.hit && !OBST[o.kind])) continue; const z = ZP + o.s - r.dist; if (z > 0.9 && z < ZFAR) list.push([z, o]); }
  for (const o of r.scen) { const z = ZP + o.s - r.dist; if (z > 0.9 && z < ZFAR + 8) list.push([z, o]); }
  list.push([ZP - 0.001, { kind: "player" }]);
  list.sort((u, v) => v[0] - u[0]);
  for (const [z, o] of list) drawThing(c, o, z, r, dark);
  // Effekte
  for (const f of r.fx) {
    const a2 = Math.max(0, f.life / f.max);
    if (f.type === "text") {
      c.globalAlpha = a2; c.font = `800 ${f.big ? 30 : 22}px ${FONT}`; c.textAlign = "center";
      c.lineWidth = 6; c.strokeStyle = "rgba(19,48,77,.75)"; c.strokeText(f.text, f.sx, f.sy); c.fillStyle = f.color; c.fillText(f.text, f.sx, f.sy); c.globalAlpha = 1; continue;
    }
    const q = proj(f.x, f.y, Math.max(0.95, f.z));
    if (f.type === "spray") { c.fillStyle = `rgba(255,255,255,${0.9 * a2})`; c.beginPath(); c.arc(q.x, q.y, Math.max(1.2, 0.07 * q.k), 0, Math.PI * 2); c.fill(); }
    else if (f.type === "bubble") { c.strokeStyle = `rgba(255,255,255,${a2})`; c.lineWidth = 1.5; c.beginPath(); c.arc(q.x, q.y, Math.max(1.5, 0.06 * q.k), 0, Math.PI * 2); c.stroke(); }
    else if (f.type === "spark") {
      c.strokeStyle = f.gold ? `rgba(255,215,90,${a2})` : `rgba(180,240,255,${a2})`; c.lineWidth = 2.5;
      const rr = (1 - a2) * 0.6 * q.k + 4;
      for (let i = 0; i < 6; i++) { const an = i * Math.PI / 3; c.beginPath(); c.moveTo(q.x + Math.cos(an) * rr * 0.5, q.y + Math.sin(an) * rr * 0.5); c.lineTo(q.x + Math.cos(an) * rr, q.y + Math.sin(an) * rr); c.stroke(); }
    }
  }
  // Riesenwelle: Geschwindigkeitslinien
  if (r.pw.wave > 0 && r.running) {
    c.strokeStyle = "rgba(255,255,255,.35)"; c.lineWidth = 2;
    for (let i = 0; i < 10; i++) { const x = (i * 97 + r.t * 900) % W, y = H * 0.35 + ((i * 53) % (H * 0.5)); c.beginPath(); c.moveTo(x, y); c.lineTo(x + (x - W / 2) * 0.15, y + 30); c.stroke(); }
  }
  if (r.flash > 0) { c.fillStyle = `rgba(255,255,255,${r.flash})`; c.fillRect(0, 0, W, H); }
  c.restore();
  drawHud(c, r);
}
function quad(c, x1, x2, y, color) {
  const a = proj(x1, y, ZFAR), b = proj(x2, y, ZFAR), cc = proj(x2, y, 0.9), d = proj(x1, y, 0.9);
  c.fillStyle = color; c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.lineTo(cc.x, cc.y); c.lineTo(d.x, d.y); c.closePath(); c.fill();
}
function drawSky(c, r, dark) {
  const W = r.W, sky = c.createLinearGradient(0, 0, 0, r.hy);
  if (dark) { sky.addColorStop(0, "#0A1A2E"); sky.addColorStop(1, "#27466B"); } else { sky.addColorStop(0, "#56B4F0"); sky.addColorStop(1, "#CBEFFF"); }
  c.fillStyle = sky; c.fillRect(-20, -20, W + 40, r.hy + 21);
  // Sonne oder Mond
  c.fillStyle = dark ? "#F3F1DA" : "#FFE27A"; c.beginPath(); c.arc(W * 0.78 - r.camX * 4, r.hy * 0.34, 18, 0, Math.PI * 2); c.fill();
  if (dark) { c.fillStyle = "rgba(255,255,255,.7)"; for (let i = 0; i < 24; i++) c.fillRect((i * 131) % W, (i * 37) % (r.hy * 0.8), 1.5, 1.5); }
  // Wolken ziehen langsam
  c.fillStyle = dark ? "rgba(200,215,230,.22)" : "rgba(255,255,255,.9)";
  for (let i = 0; i < 4; i++) {
    const x = ((i * 173 - r.t * (6 + i * 2)) % (W + 160) + W + 160) % (W + 160) - 80, y = 24 + i * 17;
    c.beginPath(); c.ellipse(x, y, 34, 10, 0, 0, Math.PI * 2); c.ellipse(x + 18, y - 6, 22, 10, 0, 0, Math.PI * 2); c.fill();
  }
  // Hügel und Stadt mit Burg am Horizont
  const sx = -r.camX * 10;
  c.fillStyle = dark ? "#1B3550" : "#8DC9A0";
  c.beginPath(); c.moveTo(-20, r.hy); for (let x = -20; x <= W + 20; x += 20) c.lineTo(x, r.hy - 18 - Math.sin((x + sx) / 70) * 10 - Math.sin((x + sx) / 23) * 4); c.lineTo(W + 20, r.hy); c.closePath(); c.fill();
  c.fillStyle = dark ? "#132538" : "#6E9DB8";
  const bx = W * 0.3 + sx * 0.6, by = r.hy;
  [[0, 22, 14], [16, 30, 10], [28, 18, 16], [46, 26, 12], [60, 14, 18]].forEach(([dx, h, w]) => c.fillRect(bx + dx, by - h, w, h));
  c.beginPath(); c.moveTo(bx + 16, by - 30); c.lineTo(bx + 21, by - 40); c.lineTo(bx + 26, by - 30); c.fill();
}
function drawThing(c, o, z, r, dark) {
  if (o.kind === "player") return drawPlayer(c, r, dark);
  const k = r.F / z, fog = Math.min(1, Math.max(0, (z - 40) / 32));
  c.globalAlpha = 1 - fog * 0.75;
  const x = o.kind === "drop" || o.kind === "power" || OBST[o.kind] ? (o.lane == null ? 0 : o.lane * LANE) : o.x;
  const q = proj(x, 0, z);
  switch (o.kind) {
    case "drop": {
      const s = 0.26 * k, y = q.y - ((o.y || 0.5) + Math.sin(r.t * 4 + o.s) * 0.06) * k, sq = Math.abs(Math.cos(r.t * 3 + o.s));
      c.save(); c.translate(q.x, y); c.scale(0.35 + 0.65 * sq, 1);
      c.fillStyle = o.gold ? "#F5B700" : "#1FB2EE"; c.strokeStyle = o.gold ? "#A87400" : "#0B6E9E"; c.lineWidth = Math.max(1, 0.03 * k);
      c.beginPath(); c.moveTo(0, -s); c.bezierCurveTo(s * 0.3, -s * 0.4, s * 0.75, 0, s * 0.75, s * 0.32); c.arc(0, s * 0.32, s * 0.75, 0, Math.PI); c.bezierCurveTo(-s * 0.75, 0, -s * 0.3, -s * 0.4, 0, -s); c.fill(); c.stroke();
      c.fillStyle = "rgba(255,255,255,.75)"; c.beginPath(); c.ellipse(-s * 0.28, s * 0.1, s * 0.12, s * 0.22, -0.4, 0, Math.PI * 2); c.fill();
      c.restore(); break;
    }
    case "power": {
      const def = POWER[o.p], y = q.y - (0.85 + Math.sin(r.t * 3) * 0.1) * k, rad = 0.42 * k;
      c.fillStyle = "rgba(255,255,255,.85)"; c.strokeStyle = def.color; c.lineWidth = Math.max(1.5, 0.06 * k);
      c.beginPath(); c.arc(q.x, y, rad, 0, Math.PI * 2); c.fill(); c.stroke();
      drawPowerIcon(c, o.p, q.x, y, rad * 0.62);
      break;
    }
    case "barrel": {
      const w = 0.9 * k, h = 1.0 * k, x0 = q.x - w / 2, y0 = q.y - h;
      c.fillStyle = "#C0392B"; c.fillRect(x0, y0, w, h);
      c.fillStyle = "#E74C3C"; c.fillRect(x0 + w * 0.1, y0, w * 0.2, h);
      c.fillStyle = "#7B241C"; c.fillRect(x0, y0 + h * 0.28, w, h * 0.08); c.fillRect(x0, y0 + h * 0.64, w, h * 0.08);
      c.fillStyle = "#F5B700"; c.beginPath(); c.moveTo(q.x - w * 0.16, y0 + h * 0.58); c.lineTo(q.x, y0 + h * 0.4); c.lineTo(q.x + w * 0.16, y0 + h * 0.58); c.closePath(); c.fill();
      c.fillStyle = "#922B21"; c.beginPath(); c.ellipse(q.x, y0, w / 2, w * 0.12, 0, 0, Math.PI * 2); c.fill();
      waterLine(c, q.x, q.y, w * 0.62, k); break;
    }
    case "rock": {
      const w = 1.35 * k, h = 2.4 * k;
      c.fillStyle = dark ? "#5B6670" : "#8A949E"; c.strokeStyle = dark ? "#2B333A" : "#4B5563"; c.lineWidth = Math.max(1, 0.04 * k);
      c.beginPath(); c.moveTo(q.x - w / 2, q.y); c.lineTo(q.x - w * 0.46, q.y - h * 0.55); c.lineTo(q.x - w * 0.2, q.y - h); c.lineTo(q.x + w * 0.24, q.y - h * 0.9); c.lineTo(q.x + w / 2, q.y - h * 0.45); c.lineTo(q.x + w * 0.48, q.y); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = "rgba(255,255,255,.22)"; c.beginPath(); c.moveTo(q.x - w * 0.3, q.y - h * 0.5); c.lineTo(q.x - w * 0.16, q.y - h * 0.92); c.lineTo(q.x, q.y - h * 0.6); c.closePath(); c.fill();
      c.fillStyle = dark ? "#3E6B3A" : "#6FAF5B"; c.beginPath(); c.ellipse(q.x + w * 0.05, q.y - h * 0.94, w * 0.18, h * 0.05, 0.2, 0, Math.PI * 2); c.fill();
      waterLine(c, q.x, q.y, w * 0.58, k); break;
    }
    case "boat": {
      const w = 1.45 * k, h = 1.5 * k, y0 = q.y - h;
      c.fillStyle = "#F8F9FA"; c.strokeStyle = "#13304D"; c.lineWidth = Math.max(1, 0.04 * k);
      c.beginPath(); c.moveTo(q.x - w / 2, y0 + h * 0.45); c.lineTo(q.x + w / 2, y0 + h * 0.45); c.lineTo(q.x + w * 0.28, q.y); c.lineTo(q.x - w * 0.28, q.y); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = "#D7263D"; c.fillRect(q.x - w * 0.42, y0 + h * 0.55, w * 0.84, h * 0.1);
      c.fillStyle = "#BFE6F6"; c.beginPath(); c.moveTo(q.x - w * 0.3, y0 + h * 0.45); c.lineTo(q.x - w * 0.2, y0); c.lineTo(q.x + w * 0.2, y0); c.lineTo(q.x + w * 0.3, y0 + h * 0.45); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = "#FFE27A"; c.beginPath(); c.arc(q.x - w * 0.36, y0 + h * 0.36, 0.06 * k, 0, Math.PI * 2); c.arc(q.x + w * 0.36, y0 + h * 0.36, 0.06 * k, 0, Math.PI * 2); c.fill();
      waterLine(c, q.x, q.y, w * 0.7, k, true); break;
    }
    case "log": {
      const l = proj(-RIVER, 0, z), rr = proj(RIVER, 0, z), h = 0.6 * k;
      c.fillStyle = "#8B5A2B"; c.fillRect(l.x, l.y - h, rr.x - l.x, h);
      c.fillStyle = "#A9713A"; c.fillRect(l.x, l.y - h, rr.x - l.x, h * 0.3);
      c.fillStyle = "#6B4220"; for (let i = 1; i < 6; i++) c.fillRect(l.x + (rr.x - l.x) * i / 6, l.y - h * 0.8, Math.max(1, 0.05 * k), h * 0.5);
      c.fillStyle = "#D9A86C"; c.beginPath(); c.ellipse(l.x, l.y - h / 2, h * 0.3, h / 2, 0, 0, Math.PI * 2); c.ellipse(rr.x, rr.y - h / 2, h * 0.3, h / 2, 0, 0, Math.PI * 2); c.fill();
      waterLine(c, (l.x + rr.x) / 2, l.y, (rr.x - l.x) * 0.52, k); break;
    }
    case "bridge": {
      const l = proj(-RIVER - 0.4, 0, z), rr = proj(RIVER + 0.4, 0, z), bottom = 0.32 * k, deck = 0.5 * k, rail = 0.7 * k;
      c.fillStyle = "#6B4220"; [l.x, rr.x].forEach((px) => c.fillRect(px - 0.08 * k, l.y - bottom - deck, 0.16 * k, bottom + deck));
      c.fillStyle = "#A0672F"; c.fillRect(l.x, l.y - bottom - deck, rr.x - l.x, deck);
      c.fillStyle = "#7A4A22"; for (let i = 0; i < 14; i++) c.fillRect(l.x + (rr.x - l.x) * i / 14, l.y - bottom - deck, Math.max(1, 0.03 * k), deck);
      c.strokeStyle = "#5A3618"; c.lineWidth = Math.max(1.5, 0.07 * k);
      c.beginPath(); c.moveTo(l.x, l.y - bottom - deck - rail); c.lineTo(rr.x, rr.y - bottom - deck - rail); c.stroke();
      for (let i = 0; i <= 8; i++) { const px = l.x + (rr.x - l.x) * i / 8; c.beginPath(); c.moveTo(px, l.y - bottom - deck); c.lineTo(px, l.y - bottom - deck - rail); c.stroke(); }
      // Warnschild
      c.fillStyle = "#F5B700"; c.strokeStyle = "#13304D"; c.lineWidth = Math.max(1, 0.03 * k);
      const sx = (l.x + rr.x) / 2, sy = l.y - bottom - deck * 0.5;
      c.beginPath(); c.moveTo(sx, sy - 0.2 * k); c.lineTo(sx + 0.2 * k, sy); c.lineTo(sx, sy + 0.2 * k); c.lineTo(sx - 0.2 * k, sy); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = "#13304D"; c.beginPath(); c.moveTo(sx - 0.08 * k, sy - 0.04 * k); c.lineTo(sx + 0.08 * k, sy - 0.04 * k); c.lineTo(sx, sy + 0.08 * k); c.closePath(); c.fill();
      break;
    }
    case "tree": {
      const h = (2.4 + o.v * 1.2) * k, tw = 0.18 * k;
      c.fillStyle = "#6B4220"; c.fillRect(q.x - tw / 2, q.y - h * 0.45, tw, h * 0.45);
      c.fillStyle = dark ? (o.v > 0.5 ? "#2E5E3B" : "#25503A") : (o.v > 0.5 ? "#3E9B4F" : "#2F8A46");
      if (o.v > 0.62) { c.beginPath(); c.moveTo(q.x, q.y - h); c.lineTo(q.x + 0.7 * k, q.y - h * 0.32); c.lineTo(q.x - 0.7 * k, q.y - h * 0.32); c.closePath(); c.fill(); }
      else { c.beginPath(); c.arc(q.x, q.y - h * 0.68, 0.7 * k, 0, Math.PI * 2); c.arc(q.x - 0.35 * k, q.y - h * 0.55, 0.5 * k, 0, Math.PI * 2); c.arc(q.x + 0.38 * k, q.y - h * 0.56, 0.5 * k, 0, Math.PI * 2); c.fill(); }
      break;
    }
    case "lamp": {
      c.strokeStyle = "#2B3440"; c.lineWidth = Math.max(1, 0.07 * k);
      c.beginPath(); c.moveTo(q.x, q.y); c.lineTo(q.x, q.y - 2.6 * k); c.lineTo(q.x - Math.sign(o.x) * 0.4 * k, q.y - 2.6 * k); c.stroke();
      c.fillStyle = dark ? "#FFE27A" : "#F2F2F2"; c.beginPath(); c.arc(q.x - Math.sign(o.x) * 0.4 * k, q.y - 2.5 * k, 0.12 * k, 0, Math.PI * 2); c.fill();
      if (dark) { c.fillStyle = "rgba(255,226,122,.18)"; c.beginPath(); c.arc(q.x - Math.sign(o.x) * 0.4 * k, q.y - 2.5 * k, 0.5 * k, 0, Math.PI * 2); c.fill(); }
      break;
    }
    case "house": {
      const cols = ["#F2C14E", "#F4A6A0", "#8FC3E0", "#B8D99B", "#E9D5B7"], w = 2.6 * k, h = (3.2 + (o.v % 3) * 0.6) * k;
      c.fillStyle = cols[o.v]; c.fillRect(q.x - w / 2, q.y - h, w, h);
      c.fillStyle = "#9B3D32"; c.beginPath(); c.moveTo(q.x - w * 0.58, q.y - h); c.lineTo(q.x, q.y - h - 1.1 * k); c.lineTo(q.x + w * 0.58, q.y - h); c.closePath(); c.fill();
      c.fillStyle = dark ? "#FFE27A" : "#2B4A66";
      for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) c.fillRect(q.x - w * 0.32 + i * w * 0.4, q.y - h * 0.85 + j * h * 0.36, w * 0.22, h * 0.2);
      if (dark) { c.fillStyle = "rgba(0,0,20,.35)"; c.fillRect(q.x - w / 2, q.y - h, w, h); }
      break;
    }
    case "arch": {
      // große Steinbrücke wie die Adolphe-Brücke, man surft darunter durch
      const l = proj(-RIVER - 1.4, 0, z), rr = proj(RIVER + 1.4, 0, z), top = 7.2 * k, deck = 0.7 * k, pier = 0.9 * k;
      c.fillStyle = dark ? "#6E6A62" : "#CDBFA6"; c.strokeStyle = dark ? "#3D3A35" : "#8E8068"; c.lineWidth = Math.max(1, 0.05 * k);
      c.beginPath();
      c.moveTo(l.x - pier, l.y); c.lineTo(l.x - pier, l.y - top - deck); c.lineTo(rr.x + pier, rr.y - top - deck); c.lineTo(rr.x + pier, rr.y);
      c.lineTo(rr.x, rr.y); c.lineTo(rr.x, rr.y - top * 0.45);
      c.quadraticCurveTo((l.x + rr.x) / 2, l.y - top * 1.32, l.x, l.y - top * 0.45); c.lineTo(l.x, l.y); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = dark ? "#57534D" : "#B5A68B"; c.fillRect(l.x - pier, l.y - top - deck, rr.x - l.x + pier * 2, deck * 0.35);
      c.strokeStyle = dark ? "#3D3A35" : "#8E8068";
      for (let i = 0; i < 10; i++) { const px = l.x - pier + (rr.x - l.x + pier * 2) * i / 9; c.beginPath(); c.moveTo(px, l.y - top - deck); c.lineTo(px, l.y - top - deck - 0.35 * k); c.stroke(); }
      break;
    }
  }
  c.globalAlpha = 1;
}
function waterLine(c, x, y, rw, k, big) {
  c.fillStyle = "rgba(255,255,255,.6)"; c.beginPath(); c.ellipse(x, y, rw, Math.max(1, (big ? 0.1 : 0.07) * k), 0, 0, Math.PI * 2); c.fill();
}
function drawPowerIcon(c, kind, x, y, s) {
  c.save(); c.translate(x, y); c.lineCap = "round"; c.lineJoin = "round";
  if (kind === "magnet") {
    c.strokeStyle = "#E53935"; c.lineWidth = s * 0.45; c.beginPath(); c.arc(0, -s * 0.05, s * 0.55, Math.PI, 0, false); c.moveTo(-s * 0.55, -s * 0.05); c.lineTo(-s * 0.55, s * 0.6); c.moveTo(s * 0.55, -s * 0.05); c.lineTo(s * 0.55, s * 0.6); c.stroke();
    c.strokeStyle = "#E8EEF3"; c.lineWidth = s * 0.45; c.beginPath(); c.moveTo(-s * 0.55, s * 0.45); c.lineTo(-s * 0.55, s * 0.62); c.moveTo(s * 0.55, s * 0.45); c.lineTo(s * 0.55, s * 0.62); c.stroke();
  } else if (kind === "shield") {
    c.strokeStyle = "#7E57C2"; c.lineWidth = s * 0.16; c.beginPath(); c.arc(0, 0, s * 0.8, 0, Math.PI * 2); c.stroke();
    c.fillStyle = "rgba(126,87,194,.25)"; c.fill();
    c.fillStyle = "rgba(255,255,255,.9)"; c.beginPath(); c.ellipse(-s * 0.3, -s * 0.3, s * 0.18, s * 0.1, -0.7, 0, Math.PI * 2); c.fill();
  } else if (kind === "double") {
    c.fillStyle = "#B07A00"; c.font = `800 ${Math.round(s * 1.25)}px ${FONT}`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("×2", 0, s * 0.05); c.textBaseline = "alphabetic";
  } else {
    c.fillStyle = "#00A3E0"; c.beginPath(); c.moveTo(-s * 0.9, s * 0.6); c.quadraticCurveTo(-s * 0.6, -s * 0.9, s * 0.4, -s * 0.7); c.quadraticCurveTo(s * 0.9, -s * 0.5, s * 0.6, 0);
    c.quadraticCurveTo(s * 0.2, -s * 0.4, -s * 0.05, 0); c.quadraticCurveTo(s * 0.3, s * 0.5, s * 0.9, s * 0.6); c.closePath(); c.fill();
  }
  c.restore();
}
function drawPlayer(c, r, dark) {
  const p = r.p, wave = r.pw.wave > 0, diving = p.dive > 0;
  const base = proj(p.x, 0, ZP), k = base.k, py = diving ? -0.45 : p.y;
  const q = proj(p.x, py, ZP);
  // Schatten auf dem Wasser
  if (p.y > 0.05 && !wave) { c.fillStyle = "rgba(0,40,70,.28)"; c.beginPath(); c.ellipse(base.x, base.y, 0.55 * k / (1 + p.y * 0.25), 0.14 * k, 0, 0, Math.PI * 2); c.fill(); }
  // Riesenwelle unter dem Spieler
  if (wave) {
    c.fillStyle = "rgba(0,140,200,.9)"; c.beginPath();
    c.moveTo(base.x - 1.6 * k, base.y + 4); c.quadraticCurveTo(base.x - 0.9 * k, q.y + 0.1 * k, base.x, q.y + 0.18 * k);
    c.quadraticCurveTo(base.x + 0.9 * k, q.y + 0.1 * k, base.x + 1.6 * k, base.y + 4); c.closePath(); c.fill();
    c.fillStyle = "rgba(255,255,255,.85)"; for (let i = -3; i <= 3; i++) { c.beginPath(); c.arc(base.x + i * 0.22 * k, q.y + 0.16 * k + Math.sin(r.t * 12 + i) * 2, 0.07 * k, 0, Math.PI * 2); c.fill(); }
  }
  c.save();
  c.translate(q.x, q.y - 0.45 * k);
  if (r.inv > 0 && Math.floor(r.t * 14) % 2 === 0) c.globalAlpha = 0.45;
  const flip = r.crash ? -p.spin : (p.air && p.spin < Math.PI * 2 ? -p.spin : 0);
  c.rotate(-p.lean * 0.22 + flip);
  c.translate(0, 0.45 * k);
  // Surfbrett (beim Tauchen unter Wasser)
  if (!diving) {
    c.fillStyle = "#F5B700"; c.strokeStyle = "#13304D"; c.lineWidth = Math.max(1.5, 0.035 * k);
    c.beginPath(); c.ellipse(0, -0.04 * k, 0.62 * k, 0.12 * k, 0, 0, Math.PI * 2); c.fill(); c.stroke();
    c.fillStyle = "#D7263D"; c.fillRect(-0.5 * k, -0.07 * k, 1.0 * k, 0.04 * k);
  }
  // Tropfen-Körper
  const s = 0.5 * k, by = -0.15 * k;
  if (diving) { c.save(); c.beginPath(); c.rect(-k, -3 * k, 2 * k, 3 * k + (base.y - q.y)); c.clip(); }
  const g = c.createLinearGradient(-s, by - s * 2, s, by);
  g.addColorStop(0, "#7FDBFF"); g.addColorStop(1, "#008FCC");
  c.fillStyle = g; c.strokeStyle = "#0B3B5B"; c.lineWidth = Math.max(1.5, 0.04 * k);
  c.beginPath(); c.moveTo(0, by - s * 1.9); c.bezierCurveTo(s * 0.35, by - s * 1.25, s * 0.95, by - s * 0.85, s * 0.95, by - s * 0.42);
  c.arc(0, by - s * 0.42, s * 0.95, 0, Math.PI); c.bezierCurveTo(-s * 0.95, by - s * 0.85, -s * 0.35, by - s * 1.25, 0, by - s * 1.9); c.fill(); c.stroke();
  c.fillStyle = "rgba(255,255,255,.7)"; c.beginPath(); c.ellipse(-s * 0.45, by - s * 0.75, s * 0.13, s * 0.28, -0.4, 0, Math.PI * 2); c.fill();
  // Stirnband und Gesicht mit Sonnenbrille
  c.fillStyle = "#D7263D"; c.fillRect(-s * 0.82, by - s * 1.02, s * 1.64, s * 0.16);
  c.beginPath(); c.moveTo(s * 0.78, by - s * 0.98); c.lineTo(s * 1.15, by - s * 1.18 - Math.sin(r.t * 18) * s * 0.06); c.lineTo(s * 1.12, by - s * 0.9); c.closePath(); c.fill();
  if (r.crash) {
    c.strokeStyle = "#0B3B5B"; c.lineWidth = Math.max(1.5, 0.05 * k);
    [[-0.3, -0.65], [0.3, -0.65]].forEach(([ex, ey]) => { c.beginPath(); c.moveTo(s * (ex - 0.12), by + s * (ey - 0.12)); c.lineTo(s * (ex + 0.12), by + s * (ey + 0.12)); c.moveTo(s * (ex + 0.12), by + s * (ey - 0.12)); c.lineTo(s * (ex - 0.12), by + s * (ey + 0.12)); c.stroke(); });
    c.beginPath(); c.arc(0, by - s * 0.28, s * 0.16, 0, Math.PI * 2); c.stroke();
  } else {
    c.fillStyle = "#13304D";
    c.beginPath(); c.roundRect ? c.roundRect(-s * 0.62, by - s * 0.82, s * 0.54, s * 0.3, s * 0.1) : c.rect(-s * 0.62, by - s * 0.82, s * 0.54, s * 0.3); c.fill();
    c.beginPath(); c.roundRect ? c.roundRect(s * 0.08, by - s * 0.82, s * 0.54, s * 0.3, s * 0.1) : c.rect(s * 0.08, by - s * 0.82, s * 0.54, s * 0.3); c.fill();
    c.fillRect(-s * 0.1, by - s * 0.76, s * 0.2, s * 0.06);
    c.fillStyle = "rgba(255,255,255,.55)"; c.fillRect(-s * 0.52, by - s * 0.78, s * 0.14, s * 0.06); c.fillRect(s * 0.18, by - s * 0.78, s * 0.14, s * 0.06);
    c.strokeStyle = "#0B3B5B"; c.lineWidth = Math.max(1.5, 0.045 * k);
    c.beginPath(); c.arc(0, by - s * 0.42, s * 0.28, 0.25, Math.PI - 0.25); c.stroke();
  }
  if (diving) { c.restore(); c.fillStyle = "rgba(255,255,255,.7)"; c.beginPath(); c.ellipse(0, base.y - q.y, 0.6 * k, 0.08 * k, 0, 0, Math.PI * 2); c.fill(); }
  c.restore();
  // Schutzblase
  if (r.pw.shield > 0) {
    c.strokeStyle = `rgba(160,130,230,${0.6 + 0.3 * Math.sin(r.t * 6)})`; c.lineWidth = 3; c.fillStyle = "rgba(160,130,230,.15)";
    c.beginPath(); c.arc(q.x, q.y - 0.5 * k, 0.85 * k, 0, Math.PI * 2); c.fill(); c.stroke();
  }
  // Magnet: kleine Funken um den Spieler
  if (r.pw.magnet > 0) { c.strokeStyle = "rgba(229,57,53,.6)"; c.lineWidth = 2; for (let i = 0; i < 3; i++) { const an = r.t * 5 + i * 2.1; c.beginPath(); c.arc(q.x, q.y - 0.5 * k, 0.75 * k + Math.sin(r.t * 8 + i) * 3, an, an + 0.6); c.stroke(); } }
}
function drawHud(c, r) {
  const W = r.W;
  // Punkte und Tropfen
  c.textAlign = "right"; c.font = `800 28px ${FONT}`; c.lineWidth = 5; c.strokeStyle = "rgba(19,48,77,.7)";
  const sc = num(Math.floor(r.score || 0));
  c.strokeText(sc, W - 12, 36); c.fillStyle = "#fff"; c.fillText(sc, W - 12, 36);
  c.font = `800 17px ${FONT}`; const dr = num(r.drops || 0);
  c.strokeText(dr, W - 30, 60); c.fillStyle = "#BFEFFF"; c.fillText(dr, W - 30, 60);
  c.fillStyle = "#1FB2EE"; c.beginPath(); c.moveTo(W - 20, 45); c.quadraticCurveTo(W - 12, 55, W - 14, 58); c.arc(W - 19, 57, 5, 0, Math.PI); c.quadraticCurveTo(W - 26, 55, W - 20, 45); c.fill();
  if (r.pw && r.pw.double > 0) { c.font = `800 15px ${FONT}`; c.strokeText("×2", W - 12, 82); c.fillStyle = "#FFE27A"; c.fillText("×2", W - 12, 82); }
  // Power-ups mit Restzeit
  let i = 0;
  if (r.pw) for (const k of ["wave", "magnet", "shield", "double"]) {
    const left = r.pw[k]; if (!(left > 0)) continue;
    const x = 26, y = 28 + i * 40, def = POWER[k];
    c.fillStyle = "rgba(255,255,255,.88)"; c.beginPath(); c.arc(x, y, 15, 0, Math.PI * 2); c.fill();
    c.strokeStyle = def.color; c.lineWidth = 4; c.beginPath(); c.arc(x, y, 15, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (left / def.dur)); c.stroke();
    drawPowerIcon(c, k, x, y, 9); i++;
  }
  // Tipp für Anfänger
  if (r.hint && r.running) {
    const txt = { up: t("Nach oben wischen: springen!"), down: t("Nach unten wischen: tauchen!"), left: t("Nach links wischen!"), right: t("Nach rechts wischen!") }[r.hint.need];
    const arrow = { up: "⬆", down: "⬇", left: "⬅", right: "➡" }[r.hint.need];
    const pulse = 1 + Math.sin(r.t * 10) * 0.06;
    c.save(); c.translate(W / 2, r.H * 0.2); c.scale(pulse, pulse);
    c.textAlign = "center"; c.font = `800 40px system-ui, sans-serif`; c.lineWidth = 6; c.strokeStyle = "rgba(19,48,77,.75)"; c.strokeText(arrow, 0, 0); c.fillStyle = "#fff"; c.fillText(arrow, 0, 0);
    c.font = `800 18px ${FONT}`; c.lineWidth = 5; c.strokeText(txt, 0, 30); c.fillText(txt, 0, 30);
    c.restore();
  }
}
