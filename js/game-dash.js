"use strict";
/* ---------------- Spiel: Aqua Dash ----------------
   Nach dem Vorbild von Geometry Dash: Ein Eiswürfel rast automatisch nach rechts. Tippen oder gedrückt
   halten lässt ihn springen. Stacheln und Blockkanten sind tödlich, auf Blöcken kann man landen.
   Gelbe Sprungplatten und Ringe schleudern hoch, im U-Boot-Modus steigt man, solange man drückt.
   Drei feste Level (jeder Versuch ist gleich, man lernt die Strecke), Fortschritt in Prozent, Musik im Takt. */
const DASH_DAILY_MAX = 60;
const DASH_REWARD = { 1: 10, 2: 15, 3: 25 };
const SOUND_KEY = "aqua-sound";
const DASH = { G: 88, JUMP: 19.2, PAD: 27, ORB: 19.4, SHIP_ACC: 58, SHIP_MAX: 9.5, STEP: 1 / 240, CEIL: 14 };
const DASH_LEVELS = [
  { id: 1, name: "Tropfen-Tal", diff: "Leicht", speed: 10.4, len: 360, seed: 7, gap: [5, 8], ships: [], bpm: 128,
    pats: ["s1", "s1", "s2", "s2", "blk", "stair", "pad", "blkS", "isl"],
    col: { top: "#0F4C81", bot: "#1FA2D6", ground: "#0B3A63", line: "#7FE3FF", fill: "#0E2F4F", glow: "#7FE3FF" } },
  { id: 2, name: "Eiszeit", diff: "Mittel", speed: 11.2, len: 500, seed: 21, gap: [5, 7], ships: [{ at: 0.5, len: 46, gap: 4 }], bpm: 138,
    pats: ["s1", "s2", "s2", "s3", "blk", "stair", "pad", "blkS", "isl", "topS", "orbS", "orbW", "padPit", "rhythm"],
    col: { top: "#2E1F7A", bot: "#3FB6E8", ground: "#1E1650", line: "#E0F7FF", fill: "#1A1446", glow: "#BDEBFF" } },
  { id: 3, name: "Sturmflut", diff: "Schwer", speed: 12.6, len: 640, seed: 4, gap: [6, 8], ships: [{ at: 0.28, len: 50, gap: 3.4 }, { at: 0.7, len: 56, gap: 3.4 }], bpm: 150,
    pats: ["s2", "s3", "s3", "blkS", "isl", "topS", "orbS", "orbW", "padPit", "rhythm", "plat", "tower", "stair"],
    col: { top: "#120E2E", bot: "#7A1F5C", ground: "#0B0820", line: "#FF7AC8", fill: "#140F2E", glow: "#FF9FD8" } }
];

// Namen als feste Texte, damit sie übersetzt werden
const dashName = (L) => ({ 1: t("Tropfen-Tal"), 2: t("Eiszeit"), 3: t("Sturmflut") }[L.id]);
const dashDiff = (L) => ({ 1: t("Leicht"), 2: t("Mittel"), 3: t("Schwer") }[L.id]);

/* ---------- Level bauen (immer gleich, weil mit festem Startwert) ---------- */
function dashRng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function buildDashLevel(def) {
  const R = dashRng(def.seed), objs = [], add = (o) => objs.push(o);
  const S = (x, y = 0) => add({ t: "spike", x, y, w: 1 });
  const jumpLen = Math.ceil(def.speed * 2 * DASH.JUMP / DASH.G) + 1;
  const B = (x, y, w = 1, h = 1) => add({ t: "block", x, y, w, h });
  const PAT = {
    s1: (x) => { S(x); return 1; },
    s2: (x) => { S(x); S(x + 1); return 2; },
    s3: (x) => { S(x); S(x + 1); S(x + 2); return 3; },
    blk: (x) => { B(x, 0, 2, 1); return 2; },
    stair: (x) => { B(x, 0, 2, 1); B(x + 2, 0, 2, 2); B(x + 4, 0, 2, 1); return 6; },
    pad: (x) => { add({ t: "pad", x, y: 0, w: 1 }); B(x + 3, 0, 1, 3); return 4; },
    blkS: (x) => { B(x, 0, 3, 1); S(x + 3); return 4; },
    isl: (x) => { S(x); B(x + 1, 0, 2, 1); S(x + 3); S(x + 4); return 5; },
    topS: (x) => { B(x, 0, 5, 1); S(x + 2, 1); return 5; },
    orbS: (x) => { for (let i = 0; i < 6; i++) S(x + i); add({ t: "orb", x: x + 2, y: 2.4, w: 1 }); return 6; },
    orbW: (x) => { add({ t: "orb", x: x + 1, y: 1.4, w: 1 }); B(x + 3, 0, 1, 3); return 4; },
    // so viele Stacheln, dass man nach dem Sprung von der Platte mit Abstand dahinter landet
    padPit: (x) => { add({ t: "pad", x, y: 0, w: 1 }); const last = Math.floor(def.speed * 2 * DASH.PAD / DASH.G - 2.94); for (let i = 2; i <= last; i++) S(x + i); return last + 1; },
    rhythm: (x) => { S(x); S(x + jumpLen); S(x + 2 * jumpLen); return 2 * jumpLen + 1; },
    plat: (x) => { for (let i = 0; i < 9; i++) S(x + i); B(x + 2, 1, 2, 1); B(x + 6, 1, 2, 1); return 9; },
    tower: (x) => { B(x, 0, 2, 1); S(x + 2); B(x + 3, 0, 2, 2); S(x + 5); B(x + 6, 0, 3, 3); return 9; }
  };
  const ships = def.ships.map((s) => ({ ...s, x: Math.round(def.len * s.at) }));
  let x = 16, si = 0;
  while (x < def.len - 22) {
    if (si < ships.length && x >= ships[si].x) {
      const sh = ships[si++], x0 = x;
      add({ t: "portal", x: x0, y: 0, w: 1, mode: "ship" });
      B(x0 + 3, 9, sh.len + 2, 1); // Decke
      let c = 3;
      for (let gx = x0 + 10; gx < x0 + sh.len - 5; gx += 7 + Math.floor(R() * 3)) {
        c = Math.max(sh.gap / 2 + 0.6, Math.min(9 - sh.gap / 2 - 0.6, c + (R() * 2 - 1) * 2.2));
        const lo = Math.round((c - sh.gap / 2) * 2) / 2, hi = lo + sh.gap;
        if (lo > 0) B(gx, 0, 1, lo);
        if (hi < 9) B(gx, hi, 1, 9 - hi);
      }
      add({ t: "portal", x: x0 + sh.len, y: 0, w: 1, mode: "cube" });
      sh.end = x0 + sh.len;
      x = x0 + sh.len + 9;
      continue;
    }
    const p = def.pats[Math.floor(R() * def.pats.length)];
    x += PAT[p](x);
    x += def.gap[0] + Math.floor(R() * (def.gap[1] - def.gap[0] + 1));
  }
  objs.sort((a, b) => a.x - b.x);
  return { def, objs, len: def.len, speed: def.speed, ships };
}

/* ---------- Physik (feste Schritte, damit jeder Versuch genau gleich abläuft) ---------- */
function dashNewRun() { return { x: 0, y: 0, vy: 0, mode: "cube", ground: true, dead: false, done: false, i0: 0, used: new Set(), jumps: 0, t: 0 }; }
function dashStep(st, L, hold) {
  const dt = DASH.STEP, py0 = st.y;
  st.t += dt;
  st.x += L.speed * dt;
  if (st.mode === "cube") {
    if (hold && st.ground) { st.vy = DASH.JUMP; st.ground = false; st.jumps++; st.justJumped = true; }
    st.vy = Math.max(-30, st.vy - DASH.G * dt);
  } else {
    st.vy = Math.max(-DASH.SHIP_MAX, Math.min(DASH.SHIP_MAX, st.vy + (hold ? DASH.SHIP_ACC : -DASH.SHIP_ACC) * dt));
  }
  st.y += st.vy * dt;
  let grounded = false;
  if (st.y <= 0) { st.y = 0; if (st.vy < 0) st.vy = 0; grounded = true; }
  if (st.y > DASH.CEIL - 1) { st.y = DASH.CEIL - 1; if (st.vy > 0) st.vy = 0; }
  const objs = L.objs;
  while (st.i0 < objs.length && objs[st.i0].x + objs[st.i0].w + 60 < st.x) st.i0++; // breite Decken-Blöcke bleiben drin
  for (let i = st.i0; i < objs.length; i++) {
    const o = objs[i];
    if (o.x > st.x + 1.5) break;
    if (o.t === "block") {
      if (st.x + 1 <= o.x || st.x >= o.x + o.w || st.y + 1 <= o.y || st.y >= o.y + o.h) continue;
      const top = o.y + o.h;
      if (py0 >= top - 0.32 && st.vy <= 0.5) { st.y = top; if (st.vy < 0) st.vy = 0; grounded = true; }
      else if (st.mode === "ship" && py0 + 1 <= o.y + 0.32 && st.vy >= -0.5) { st.y = o.y - 1; if (st.vy > 0) st.vy = 0; }
      else { st.dead = true; st.deathBy = "block"; return; }
    } else if (o.t === "spike") {
      if (st.x + 0.86 > o.x + 0.32 && st.x + 0.14 < o.x + 0.68 && st.y + 0.86 > o.y && st.y + 0.1 < o.y + 0.56) { st.dead = true; st.deathBy = "spike"; return; }
    } else if (o.t === "pad") {
      if (st.mode === "cube" && st.x + 1 > o.x + 0.1 && st.x < o.x + 0.9 && st.y < o.y + 0.32 && st.y + 1 > o.y && st.vy <= 0.5) { st.vy = DASH.PAD; grounded = false; st.padHit = i; }
    } else if (o.t === "orb") {
      const dx = st.x + 0.5 - (o.x + 0.5), dy = st.y + 0.5 - (o.y + 0.5);
      if (st.mode === "cube" && hold && !st.used.has(i) && dx * dx + dy * dy < 0.95 * 0.95) { st.used.add(i); st.vy = DASH.ORB; grounded = false; st.orbHit = i; }
    } else if (o.t === "portal") {
      if (!st.used.has(i) && st.x + 0.5 >= o.x + 0.5) { st.used.add(i); if (st.mode !== o.mode) { st.mode = o.mode; st.vy = Math.min(st.vy, 3); st.portalHit = i; } }
    }
  }
  st.ground = grounded && st.mode === "cube";
  if (st.x >= L.len) st.done = true;
}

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
      this.noise = b; this.master = c.createGain(); this.master.gain.value = 0.9; this.master.connect(c.destination);
    }
  },
  tone(type, f1, f2, dur, vol = 0.14, at = null) {
    if (!this.on() || !this.ctx) return;
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(), t0 = at != null ? at : c.currentTime;
    o.type = type; o.frequency.setValueAtTime(f1, t0); o.frequency.exponentialRampToValueAtTime(Math.max(30, f2), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(this.master); o.start(t0); o.stop(t0 + dur + 0.02);
  },
  hiss(dur, freq, vol, q = 1, at = null, type = "bandpass") {
    if (!this.on() || !this.ctx || !this.noise) return;
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t0 = at != null ? at : c.currentTime;
    s.buffer = this.noise; f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f).connect(g).connect(this.master); s.start(t0, Math.random() * 0.5); s.stop(t0 + dur + 0.02);
  },
  crash() { this.tone("sawtooth", 220, 40, 0.35, 0.12); this.hiss(0.4, 1200, 0.22, 0.4); },
  win() { if (!this.ctx) return; [0, 4, 7, 12, 16, 19, 24].forEach((n, i) => this.tone("square", 523.25 * Math.pow(2, n / 12), 523.25 * Math.pow(2, n / 12), 0.14, 0.05, this.ctx.currentTime + i * 0.08)); }
};
// Musik: Bassdrum, Snare, Hi-Hats, Bass und eine Melodie; jedes Level hat seine eigene Tonfolge
const DASH_SONGS = {
  1: { bass: [55, 55, 0, 55, 65.4, 0, 73.4, 0], lead: [440, 0, 523.3, 0, 659.3, 587.3, 523.3, 0, 440, 0, 392, 0, 440, 0, 0, 0] },
  2: { bass: [41.2, 0, 41.2, 49, 0, 55, 49, 0], lead: [659.3, 0, 784, 659.3, 0, 587.3, 0, 523.3, 659.3, 0, 880, 0, 784, 0, 659.3, 0] },
  3: { bass: [36.7, 36.7, 0, 36.7, 43.65, 0, 49, 41.2], lead: [587.3, 698.5, 880, 0, 784, 698.5, 587.3, 0, 523.3, 587.3, 698.5, 0, 880, 0, 1046.5, 0] }
};
const music = {
  timer: null, step: 0, next: 0, kicks: [], song: null, bpm: 128,
  start(lvl, bpm) {
    this.stop(); this.song = DASH_SONGS[lvl]; this.bpm = bpm; this.kicks = [];
    if (!sfx.on() || !sfx.ctx) return;
    this.step = 0; this.next = sfx.ctx.currentTime + 0.05;
    this.timer = setInterval(() => this.tick(), 25);
  },
  stop() { if (this.timer) clearInterval(this.timer); this.timer = null; },
  tick() {
    const c = sfx.ctx; if (!c || !sfx.on()) return this.stop();
    const spb = 60 / this.bpm / 2;
    while (this.next < c.currentTime + 0.12) { this.play(this.step, this.next); this.next += spb; this.step = (this.step + 1) % 64; }
  },
  play(i, at) {
    const s = i % 16, bar = Math.floor(i / 16), song = this.song;
    if (s % 4 === 0) { sfx.tone("sine", 160, 40, 0.18, 0.26, at); this.kicks.push(at); if (this.kicks.length > 8) this.kicks.shift(); }
    if (s % 8 === 4) sfx.hiss(0.14, 1800, 0.09, 0.7, at);
    sfx.hiss(0.025, 9000, s % 2 ? 0.025 : 0.04, 0.6, at, "highpass");
    const b = song.bass[s % 8]; if (b) sfx.tone("sawtooth", b * 2, b * 2, 0.16, 0.05, at);
    const l = song.lead[s]; if (l && bar > 0) sfx.tone("square", l, l, 0.12, 0.028, at);
    if (bar === 3 && s % 2 === 0) sfx.tone("triangle", (song.lead[(s + 4) % 16] || 880) * 2, (song.lead[(s + 4) % 16] || 880) * 2, 0.08, 0.02, at);
  },
  pulse() { // 1 direkt auf dem Schlag, fällt danach ab
    if (!sfx.ctx || !this.timer) return 0;
    const now = sfx.ctx.currentTime; let last = -9;
    for (const k of this.kicks) if (k <= now) last = k;
    return Math.exp(-(now - last) * 7);
  }
};

/* ---------- Spielstand im Profil ---------- */
function dashStats() {
  const d = profile.dash && typeof profile.dash === "object" ? profile.dash : {};
  return { day: d.day || "", pts: d.pts || 0, best: d.best || {}, done: d.done || {}, att: d.att || {}, paid: d.paid || {} };
}
function saveDash(d) { profile.dash = d; saveProfile(); }

/* ---------- Oberfläche ---------- */
let dash = null;
const soundIcon = (on) => `<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor"/>${on
  ? '<path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'
  : '<path d="m16 9.5 5 5m0-5-5 5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'}</svg>`;

function renderDash() {
  stopDash();
  const st = dashStats();
  const face = (id) => ({ 1: "🙂", 2: "😬", 3: "😈" }[id]);
  $("#games-body").innerHTML = `${gameBack()}
    <div class="drops-head"><h3 class="g-title">Aqua Dash</h3>
      <button type="button" class="icon-btn" id="dsound" aria-pressed="${sfx.on()}" aria-label="${esc(t("Ton und Musik"))}">${soundIcon(sfx.on())}</button></div>
    <p class="g-sub">${esc(t("Tippen oder gedrückt halten zum Springen. Jeder Versuch ist gleich: Merk dir die Strecke und schaff es bis 100 %."))}</p>
    <ul class="dash-levels">${DASH_LEVELS.map((L) => {
      const best = st.best[L.id] || 0, done = !!st.done[L.id];
      return `<li><button type="button" class="dash-lvl lvl-${L.id}" data-lvl="${L.id}">
        <span class="dl-face" aria-hidden="true">${face(L.id)}</span>
        <span class="dl-main"><span class="dl-name">${esc(dashName(L))}</span><span class="dl-diff">${esc(dashDiff(L))}${st.att[L.id] ? ` · ${esc(st.att[L.id] === 1 ? t("1 Versuch") : t("{n} Versuche", { n: num(st.att[L.id]) }))}` : ""}</span>
          <span class="dl-bar" aria-hidden="true"><i style="width:${best}%"></i></span></span>
        <span class="dl-pct">${done ? "✓" : `${best} %`}</span></button></li>`;
    }).join("")}</ul>
    <p class="fine">${esc(t("Ein geschafftes Level bringt Punkte fürs Profil: 10, 15 oder 25, einmal pro Tag und Level."))}</p>`;
  $("#dsound").onclick = (e) => {
    const on = !sfx.on(); store.set(SOUND_KEY, on); e.currentTarget.setAttribute("aria-pressed", String(on)); e.currentTarget.innerHTML = soundIcon(on);
    if (on) sfx.init(); else music.stop();
  };
  document.querySelectorAll(".dash-lvl").forEach((b) => { b.onclick = () => { sfx.init(); playDash(+b.dataset.lvl); }; });
}

function playDash(id) {
  stopDash();
  const def = DASH_LEVELS.find((L) => L.id === id), L = buildDashLevel(def);
  $("#games-body").innerHTML = `<button type="button" class="back" id="dlist"><svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4 7 12l8 8" stroke="currentColor" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>${esc(t("Alle Level"))}</button>
    <div class="drops-head"><h3 class="g-title">${esc(dashName(def))}</h3>
      <span class="dash-btns"><button type="button" class="icon-btn" id="dpause" aria-label="${esc(t("Pause"))}"><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor"/><rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor"/></svg></button>
      <button type="button" class="icon-btn" id="dsound" aria-pressed="${sfx.on()}" aria-label="${esc(t("Ton und Musik"))}">${soundIcon(sfx.on())}</button></span></div>
    <div class="drops-wrap dash-wrap" id="dwrap">
      <canvas id="dcanvas" role="img" aria-label="${esc(t("Spielfeld: Ein Eiswürfel springt über Stacheln und Blöcke."))}"></canvas>
      <div class="drops-over" id="dover" hidden></div>
      <p class="sr-only" id="dlive" aria-live="polite"></p>
    </div>
    <p class="fine">${esc(t("Am Computer: Leertaste, Pfeil nach oben oder Maustaste. P oder Esc für Pause."))}</p>`;
  $("#dlist").onclick = () => { stopDash(); renderDash(); };
  $("#dpause").onclick = () => pauseDash();
  $("#dsound").onclick = (e) => {
    const on = !sfx.on(); store.set(SOUND_KEY, on); e.currentTarget.setAttribute("aria-pressed", String(on)); e.currentTarget.innerHTML = soundIcon(on);
    if (on) { sfx.init(); if (dash && dash.running) music.start(def.id, def.bpm); } else music.stop();
  };
  const cv = $("#dcanvas"), wrap = $("#dwrap");
  dash = { cv, ctx: cv.getContext("2d"), L, def, W: 0, H: 0, u: 30, hold: false, running: false, raf: 0, last: 0, acc: 0, attempt: 0, fx: [], trail: [], camX: 0, camY: 0, rot: 0, deadT: 0, st: dashNewRun(), best: dashStats().best[id] || 0 };
  const fit = () => {
    if (!dash || !cv.isConnected) return;
    const w = Math.min(760, wrap.clientWidth), h = Math.round(Math.max(380, Math.min(540, window.innerHeight - 300, w * 1.12)));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); cv.style.width = w + "px"; cv.style.height = h + "px";
    dash.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    dash.W = w; dash.H = h; dash.u = Math.min(w / 10.5, h / 11.5); dash.groundY = h - 1.4 * dash.u;
    drawDash();
  };
  dash.fit = fit;
  window.addEventListener("resize", fit);
  fit();
  // Steuerung: drücken = springen, halten = immer wieder springen
  const down = (e) => { if (!dash) return; if (e) e.preventDefault(); dash.hold = true; dash.buffer = 0.1; };
  const up = () => { if (dash) dash.hold = false; };
  cv.addEventListener("pointerdown", (e) => { cv.setPointerCapture && cv.setPointerCapture(e.pointerId); down(e); });
  cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
  dash.onKey = (e) => {
    if (!dash || view !== "games") return;
    if ([" ", "ArrowUp", "w", "W"].includes(e.key)) { e.preventDefault(); if (e.type === "keydown") { if (!e.repeat) down(); } else up(); }
    if (e.type === "keydown" && (e.key === "p" || e.key === "Escape")) { if (dash.running) pauseDash(); }
  };
  document.addEventListener("keydown", dash.onKey); document.addEventListener("keyup", dash.onKey);
  newAttempt();
}
function stopDash() {
  if (!dash) return;
  cancelAnimationFrame(dash.raf); dash.running = false; music.stop();
  window.removeEventListener("resize", dash.fit);
  document.removeEventListener("keydown", dash.onKey); document.removeEventListener("keyup", dash.onKey);
  dash = null;
}
function newAttempt() {
  const d = dash; if (!d) return;
  d.attempt++; d.st = dashNewRun(); d.fx = []; d.trail = []; d.rot = 0; d.deadT = 0; d.camY = 0; d.flash = 0; d.newBest = false;
  const s = dashStats(); s.att[d.def.id] = (s.att[d.def.id] || 0) + 1; saveDash(s);
  d.running = true; d.last = performance.now(); d.acc = 0;
  music.start(d.def.id, d.def.bpm);
  cancelAnimationFrame(d.raf); d.raf = requestAnimationFrame(dashLoop);
}
function pauseDash() {
  const d = dash; if (!d || !d.running) return;
  d.running = false; cancelAnimationFrame(d.raf); music.stop(); d.hold = false;
  const o = $("#dover"); o.hidden = false;
  o.innerHTML = `<div class="dover-card"><p class="dover-t">${esc(t("Pause"))}</p><p>${esc(t("{p} % geschafft, Versuch {n}", { p: pct(d), n: d.attempt }))}</p>
    <div class="row2"><button type="button" class="act" id="dquit">${esc(t("Alle Level"))}</button><button type="button" class="act primary" id="dgo">${esc(t("Weiter"))}</button></div></div>`;
  $("#dgo").onclick = () => { sfx.init(); o.hidden = true; d.running = true; music.start(d.def.id, d.def.bpm); d.last = performance.now(); d.raf = requestAnimationFrame(dashLoop); };
  $("#dquit").onclick = () => { stopDash(); renderDash(); };
  $("#dgo").focus({ preventScroll: true });
}
document.addEventListener("visibilitychange", () => { if (document.hidden) pauseDash(); });
const pct = (d) => Math.max(0, Math.min(100, Math.floor(d.st.x / d.L.len * 100)));

function dashLoop(now) {
  const d = dash; if (!d || !d.running) return;
  if (view !== "games" || !game || game.mode !== "dash" || !d.cv.isConnected) { pauseDash(); return; }
  const dt = Math.min(0.05, (now - d.last) / 1000); d.last = now;
  const st = d.st;
  if (st.dead) {
    d.deadT += dt; stepFx(d, dt); drawDash();
    if (d.deadT > 0.75) { newAttempt(); return; }
    d.raf = requestAnimationFrame(dashLoop); return;
  }
  d.acc += dt;
  while (d.acc >= DASH.STEP && !st.dead && !st.done) {
    d.acc -= DASH.STEP;
    const wasGround = st.ground;
    dashStep(st, d.L, d.hold || d.buffer > 0);
    if (d.buffer > 0) d.buffer -= DASH.STEP;
    if (st.justJumped) { st.justJumped = false; }
    if (!wasGround && st.ground) { d.rot = Math.round(d.rot / (Math.PI / 2)) * (Math.PI / 2); land(d); }
    if (st.padHit != null) { burst(d, st.x + 0.5, st.y, "#FFD400", 8); st.padHit = null; }
    if (st.orbHit != null) { const o = d.L.objs[st.orbHit]; burst(d, o.x + 0.5, o.y + 0.5, "#FFD400", 10); st.orbHit = null; }
    if (st.portalHit != null) { d.flash = 0.25; burst(d, st.x + 0.5, st.y + 0.5, st.mode === "ship" ? "#FF5CB8" : "#4CF08A", 14); st.portalHit = null; }
  }
  // Drehung: in der Luft dreht sich der Würfel, am Boden rastet er auf 90° ein
  if (st.mode === "cube") {
    if (!st.ground) d.rot += dt * Math.PI / (2 * DASH.JUMP / DASH.G) * 1.0;
    else d.rot += (Math.round(d.rot / (Math.PI / 2)) * (Math.PI / 2) - d.rot) * Math.min(1, dt * 25);
  } else d.rot = -Math.atan2(st.vy, d.L.speed) * 0.8;
  // Spur
  d.trail.push({ x: st.x + 0.5, y: st.y + 0.5, life: 0.35 });
  d.trail = d.trail.filter((p) => (p.life -= dt) > 0);
  if (st.dead) { die(d); }
  else if (st.done) { finish(d); return; }
  stepFx(d, dt);
  drawDash();
  d.raf = requestAnimationFrame(dashLoop);
}
function land(d) { for (let i = 0; i < 4; i++) d.fx.push({ type: "dust", x: d.st.x + 0.5 + (Math.random() - 0.5) * 0.8, y: d.st.y, vx: (Math.random() - 0.5) * 2, vy: 0.6 + Math.random(), life: 0.35, max: 0.35 }); }
function burst(d, x, y, color, n) { for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, v = 2 + Math.random() * 4; d.fx.push({ type: "spark", x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.45, max: 0.45, color }); } }
function stepFx(d, dt) {
  d.fx = d.fx.filter((f) => (f.life -= dt) > 0);
  for (const f of d.fx) { f.x += f.vx * dt; f.y += f.vy * dt; if (f.type === "shard") { f.vy -= 30 * dt; f.r += f.vr * dt; } }
  if (d.flash > 0) d.flash -= dt;
}
function die(d) {
  const st = d.st, p = pct(d);
  music.stop(); sfx.crash(); if (navigator.vibrate) navigator.vibrate(60);
  for (let i = 0; i < 18; i++) { const a = Math.random() * Math.PI * 2, v = 3 + Math.random() * 7; d.fx.push({ type: "shard", x: st.x + 0.5, y: st.y + 0.5, vx: Math.cos(a) * v, vy: Math.sin(a) * v + 3, r: Math.random() * 6, vr: (Math.random() - 0.5) * 20, life: 0.8, max: 0.8 }); }
  const s = dashStats();
  if (p > (s.best[d.def.id] || 0)) { s.best[d.def.id] = p; saveDash(s); d.newBest = p >= 10 ? p : false; d.best = p; }
  const live = $("#dlive"); if (live) live.textContent = t("{p} % geschafft", { p });
}
function finish(d) {
  const st = d.st; d.running = false; music.stop(); sfx.win(); cancelAnimationFrame(d.raf);
  const s = dashStats(), id = d.def.id, firstEver = !s.done[id];
  s.best[id] = 100; s.done[id] = true;
  if (s.day !== today()) { s.day = today(); s.pts = 0; s.paid = {}; }
  let pts = 0;
  if (!s.paid[id]) { pts = Math.max(0, Math.min(DASH_REWARD[id], DASH_DAILY_MAX - s.pts)); s.pts += pts; s.paid[id] = true; }
  saveDash(s);
  if (pts > 0) award(pts, t("im Spiel Aqua Dash"));
  for (let i = 0; i < 40; i++) burst(d, st.x + Math.random() * 6 - 1, 2 + Math.random() * 6, ["#FFD400", "#4CF08A", "#7FE3FF", "#FF5CB8"][i % 4], 1);
  drawDash();
  const next = DASH_LEVELS.find((L) => L.id === id + 1);
  const o = $("#dover"); o.hidden = false;
  o.innerHTML = `<div class="dover-card"><p class="dover-t">${esc(t("Level geschafft!"))}</p>
    <p>${esc(firstEver ? t("Zum ersten Mal bis zum Ziel. Stark!") : t("Wieder bis zum Ziel."))}</p>
    <p class="fire-stats">${esc(t("Versuch {n}", { n: d.attempt }))} · ${esc(t("{n} Sprünge", { n: st.jumps }))}</p>
    <p class="fine">${esc(pts > 0 ? t("+{n} Punkte für dein Profil", { n: pts }) : t("Heute gab es für dieses Level schon Punkte."))}</p>
    <div class="row2"><button type="button" class="act" id="dagain">${esc(t("Nochmal"))}</button>${next ? `<button type="button" class="act primary" id="dnext">${esc(t("Nächstes Level"))}</button>` : `<button type="button" class="act primary" id="dquit">${esc(t("Alle Level"))}</button>`}</div></div>`;
  $("#dagain").onclick = () => { sfx.init(); o.hidden = true; dash.attempt = 0; newAttempt(); };
  if (next) $("#dnext").onclick = () => { sfx.init(); playDash(next.id); };
  else $("#dquit").onclick = () => { stopDash(); renderDash(); };
  const live = $("#dlive"); if (live) live.textContent = t("Level geschafft!");
}

/* ---------- Zeichnen ---------- */
const DFONT = '"Atkinson Hyperlegible Next", system-ui, sans-serif';
function drawDash() {
  const d = dash; if (!d || !d.W) return;
  const c = d.ctx, W = d.W, H = d.H, u = d.u, st = d.st, col = d.def.col;
  // Kamera: Spieler bei 28 % der Breite; nach oben folgen, wenn er hoch steigt
  d.camX = st.x - (W * 0.28) / u;
  const targetY = st.mode === "ship" ? 0 : Math.max(0, st.y - 4.5);
  d.camY += (targetY - d.camY) * 0.12;
  const X = (x) => (x - d.camX) * u, Y = (y) => d.groundY - (y - d.camY) * u;
  const pulse = music.pulse() || (0.5 + 0.5 * Math.cos(st.t * Math.PI * 2 * d.def.bpm / 60)) * 0.25;
  const inShip = st.mode === "ship";
  // Hintergrund
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, inShip ? shade(col.top, -0.25) : col.top); g.addColorStop(1, inShip ? shade(col.bot, -0.3) : col.bot);
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  // große Quadrate im Hintergrund (langsamer als der Vordergrund)
  c.strokeStyle = `rgba(255,255,255,${0.06 + pulse * 0.05})`; c.lineWidth = 2;
  const bs = u * 3.2, off = (d.camX * u * 0.25) % bs;
  for (let x = -off - bs; x < W + bs; x += bs) for (let y = (d.groundY % bs) - bs; y < d.groundY; y += bs) c.strokeRect(x + 6, y + 6, bs - 12, bs - 12);
  // Boden
  const gy = Y(0);
  c.fillStyle = col.ground; c.fillRect(0, gy, W, H - gy + 2);
  c.strokeStyle = "rgba(255,255,255,.08)"; c.lineWidth = 1;
  for (let x = -((d.camX * u) % u); x < W; x += u) { c.beginPath(); c.moveTo(x, gy); c.lineTo(x, H); c.stroke(); }
  c.fillStyle = col.line; c.shadowColor = col.line; c.shadowBlur = 8 + pulse * 10; c.fillRect(0, gy - 1, W, 3); c.shadowBlur = 0;
  // Objekte im Bild
  const objs = d.L.objs, x0 = d.camX - 1, x1 = d.camX + W / u + 1;
  let lo = 0, hi = objs.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (objs[m].x < x0 - 60) lo = m + 1; else hi = m; }
  for (let i = lo; i < objs.length; i++) {
    const o = objs[i]; if (o.x > x1) break; if (o.x + o.w < x0) continue;
    if (o.t === "block") {
      const bx = X(o.x), by = Y(o.y + o.h), bw = o.w * u, bh = o.h * u;
      c.fillStyle = col.fill; c.fillRect(bx, by, bw, bh);
      c.strokeStyle = col.glow; c.lineWidth = 2; c.shadowColor = col.glow; c.shadowBlur = 6 + pulse * 6;
      c.strokeRect(bx + 1, by + 1, bw - 2, bh - 2); c.shadowBlur = 0;
      c.strokeStyle = "rgba(255,255,255,.14)"; c.lineWidth = 1;
      for (let k = 0; k < o.w; k++) for (let j = 0; j < o.h; j++) c.strokeRect(bx + k * u + u * 0.22, by + j * u + u * 0.22, u * 0.56, u * 0.56);
    } else if (o.t === "spike") {
      const sx = X(o.x), sy = Y(o.y);
      c.fillStyle = col.fill; c.strokeStyle = "#fff"; c.lineWidth = 2; c.shadowColor = col.glow; c.shadowBlur = 6 + pulse * 8;
      c.beginPath(); c.moveTo(sx + u * 0.06, sy); c.lineTo(sx + u * 0.5, sy - u * 0.94); c.lineTo(sx + u * 0.94, sy); c.closePath(); c.fill(); c.stroke(); c.shadowBlur = 0;
    } else if (o.t === "pad") {
      const px = X(o.x), py = Y(o.y);
      c.fillStyle = "#FFD400"; c.shadowColor = "#FFD400"; c.shadowBlur = 10;
      c.beginPath(); c.ellipse(px + u / 2, py, u * 0.42, u * 0.22 * (1 + pulse * 0.2), 0, Math.PI, 0); c.fill(); c.shadowBlur = 0;
    } else if (o.t === "orb") {
      const ox = X(o.x + 0.5), oy = Y(o.y + 0.5), used = d.st.used.has(i), r = u * (0.36 + pulse * 0.06);
      c.strokeStyle = used ? "rgba(255,212,0,.35)" : "#FFD400"; c.lineWidth = u * 0.1; c.shadowColor = "#FFD400"; c.shadowBlur = used ? 0 : 12;
      c.beginPath(); c.arc(ox, oy, r, 0, Math.PI * 2); c.stroke();
      c.fillStyle = used ? "rgba(255,212,0,.2)" : "#FFF2A8"; c.beginPath(); c.arc(ox, oy, r * 0.45, 0, Math.PI * 2); c.fill(); c.shadowBlur = 0;
    } else if (o.t === "portal") {
      const pc = o.mode === "ship" ? "#FF5CB8" : "#4CF08A", px = X(o.x + 0.5), py = Y(1.6);
      c.strokeStyle = pc; c.lineWidth = u * 0.22; c.shadowColor = pc; c.shadowBlur = 16;
      c.beginPath(); c.ellipse(px, py, u * 0.45, u * 1.6, 0, 0, Math.PI * 2); c.stroke(); c.shadowBlur = 0;
      c.strokeStyle = "rgba(255,255,255,.75)"; c.lineWidth = 2; c.beginPath(); c.ellipse(px, py, u * 0.25, u * 1.3, 0, 0, Math.PI * 2); c.stroke();
    }
  }
  // Ziel
  if (d.L.len < x1 + 2) {
    const fx = X(d.L.len);
    const fg = c.createLinearGradient(fx - u * 2, 0, fx, 0); fg.addColorStop(0, "rgba(255,255,255,0)"); fg.addColorStop(1, "rgba(255,255,255,.55)");
    c.fillStyle = fg; c.fillRect(fx - u * 2, 0, u * 2, gy); c.fillStyle = "#fff"; c.fillRect(fx, 0, 3, gy);
  }
  // „Versuch N“ wie im Original mitten in der Strecke
  c.font = `800 ${Math.round(u * 0.9)}px ${DFONT}`; c.textAlign = "left"; c.fillStyle = "rgba(255,255,255,.9)";
  c.fillText(t("Versuch {n}", { n: d.attempt }), X(4.5), Y(5.2));
  // Spur und Spieler
  for (const p of d.trail) { c.fillStyle = `rgba(190,240,255,${p.life * 1.6})`; const s = u * 0.32 * p.life / 0.35; c.fillRect(X(p.x) - s / 2, Y(p.y) - s / 2, s, s); }
  if (!st.dead) drawCube(c, X(st.x + 0.5), Y(st.y + 0.5), u, d.rot, st.mode);
  // Effekte
  for (const f of d.fx) {
    const a = Math.max(0, f.life / f.max);
    if (f.type === "shard") { c.save(); c.translate(X(f.x), Y(f.y)); c.rotate(f.r); c.fillStyle = `rgba(207,245,255,${a})`; c.fillRect(-u * 0.12, -u * 0.12, u * 0.24, u * 0.24); c.restore(); }
    else if (f.type === "spark") { c.fillStyle = f.color; c.globalAlpha = a; c.fillRect(X(f.x) - 2, Y(f.y) - 2, 4, 4); c.globalAlpha = 1; }
    else if (f.type === "dust") { c.fillStyle = `rgba(255,255,255,${a * 0.7})`; c.fillRect(X(f.x) - 2, Y(f.y) - 2, 4, 4); }
  }
  if (d.flash > 0) { c.fillStyle = `rgba(255,255,255,${d.flash})`; c.fillRect(0, 0, W, H); }
  // Fortschritt oben
  const p = pct(d), bw = Math.min(260, W * 0.55), bx = (W - bw) / 2;
  c.fillStyle = "rgba(0,0,0,.35)"; c.fillRect(bx, 12, bw, 10);
  c.fillStyle = "#7FFFB0"; c.fillRect(bx, 12, bw * p / 100, 10);
  c.strokeStyle = "rgba(255,255,255,.8)"; c.lineWidth = 1.5; c.strokeRect(bx, 12, bw, 10);
  c.font = `800 15px ${DFONT}`; c.textAlign = "left"; c.fillStyle = "#fff"; c.fillText(`${p} %`, bx + bw + 8, 22);
  if (d.best > 0 && d.best < 100) { c.fillStyle = "#FFD400"; c.fillRect(bx + bw * d.best / 100 - 1, 9, 2, 16); }
  if (st.dead && d.newBest) {
    c.textAlign = "center"; c.font = `800 26px ${DFONT}`; c.lineWidth = 5; c.strokeStyle = "rgba(0,0,0,.45)";
    const txt = t("Neuer Bestwert: {p} %", { p: d.newBest }); c.strokeText(txt, W / 2, H * 0.3); c.fillStyle = "#FFD400"; c.fillText(txt, W / 2, H * 0.3);
  }
}
function drawCube(c, x, y, u, rot, mode) {
  c.save(); c.translate(x, y);
  if (mode === "ship") {
    c.rotate(rot);
    // U-Boot mit dem Eiswürfel in der Kuppel
    c.fillStyle = "#CFF5FF"; c.strokeStyle = "#0B3B5B"; c.lineWidth = 2;
    c.fillRect(-u * 0.22, -u * 0.62, u * 0.44, u * 0.44); c.strokeRect(-u * 0.22, -u * 0.62, u * 0.44, u * 0.44);
    c.fillStyle = "#13304D"; c.fillRect(-u * 0.12, -u * 0.5, u * 0.07, u * 0.09); c.fillRect(u * 0.05, -u * 0.5, u * 0.07, u * 0.09);
    c.fillStyle = "#F5B700"; c.beginPath(); c.ellipse(0, u * 0.05, u * 0.62, u * 0.3, 0, 0, Math.PI * 2); c.fill(); c.stroke();
    c.fillStyle = "#BFE6F6"; [-0.25, 0.05, 0.35].forEach((k) => { c.beginPath(); c.arc(u * k, u * 0.04, u * 0.08, 0, Math.PI * 2); c.fill(); c.stroke(); });
    c.fillStyle = "#13304D"; c.fillRect(-u * 0.78, -u * 0.06, u * 0.16, u * 0.22);
    c.restore(); return;
  }
  c.rotate(rot);
  const s = u * 0.96;
  c.fillStyle = "#CFF5FF"; c.strokeStyle = "#0B3B5B"; c.lineWidth = 2.5; c.shadowColor = "#BFF4FF"; c.shadowBlur = 10;
  c.fillRect(-s / 2, -s / 2, s, s); c.shadowBlur = 0; c.strokeRect(-s / 2, -s / 2, s, s);
  c.fillStyle = "rgba(255,255,255,.85)"; c.fillRect(-s * 0.4, -s * 0.4, s * 0.25, s * 0.1);
  c.strokeStyle = "#7FC8E8"; c.lineWidth = 1.5; c.strokeRect(-s * 0.32, -s * 0.32, s * 0.64, s * 0.64);
  c.fillStyle = "#13304D"; c.fillRect(-s * 0.26, -s * 0.16, s * 0.16, s * 0.2); c.fillRect(s * 0.1, -s * 0.16, s * 0.16, s * 0.2);
  c.fillRect(-s * 0.2, s * 0.14, s * 0.4, s * 0.08);
  c.restore();
}
function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16), f = (v) => Math.max(0, Math.min(255, Math.round(v * (1 + k))));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}
