"use strict";
/* ---------------- Spiel: Aqua Merge ----------------
   Nach dem Vorbild der beliebten Merge-Spiele: Wasser-Wesen fallen in ein Glas. Berühren sich zwei gleiche,
   verschmelzen sie zum nächstgrößeren Wesen, vom Tropfen bis zum Mega-Wal. Ragt etwas länger als drei
   Sekunden über den Glasrand, ist das Glas voll und die Runde vorbei. Der Spielstand bleibt gespeichert. */
const MERGE_DAILY_MAX = 60;
const MERGE_SAVE = "aqua-merge-save";
const SOUND_KEY = "aqua-sound";
const MG = { W: 10, H: 11, TOP: 2.75, SIDE: 0.4, BOT: 0.45, G: 34, STEP: 1 / 180, ITER: 4, VMAX: 26, LINE_T: 3, CD: 0.42, HOLD_Y: -1.45 };
// Wesen: Radius (Glas ist 10 breit), Farbe, dunkle Farbe
const MG_KINDS = [
  { r: 0.42, c: "#4FC3FF", d: "#1C86CC" }, // Tropfen
  { r: 0.56, c: "#BFF0FF", d: "#4DB8E0" }, // Blase
  { r: 0.72, c: "#E9FAFF", d: "#86CDEB" }, // Eiswürfel
  { r: 0.88, c: "#5E7A3A", d: "#36491C" }, // Kaulquappe
  { r: 1.06, c: "#FF9A2E", d: "#DD5A14" }, // Goldfisch
  { r: 1.26, c: "#6CD15A", d: "#2E9636" }, // Frosch
  { r: 1.47, c: "#FF92D2", d: "#C24C9E" }, // Qualle
  { r: 1.70, c: "#FFD43B", d: "#DB9A00" }, // Kugelfisch
  { r: 1.96, c: "#FF6B5E", d: "#C2342C" }, // Krake
  { r: 2.26, c: "#86A9CB", d: "#4A6E92" }, // Hai
  { r: 2.62, c: "#3D7FEA", d: "#1D4DAE" }  // Mega-Wal
];
const MG_PTS = [1, 3, 6, 10, 15, 21, 28, 36, 45, 55, 66];
// Muscheln für Aqua Slots: einmal pro Runde für jede erreichte Punktzahl
const MG_SHELLS = [[250, 10], [500, 20], [1000, 40], [2000, 60], [3000, 100]];
function mgGiveShells(n) {
  if (typeof slStats !== "function") return;
  const st = slStats(); st.coins += n; slSaveStats(st);
}
const MG_SPAWN = [30, 26, 20, 14, 10]; // Wahrscheinlichkeit in % für die fünf kleinsten Wesen
const mgName = (l) => [t("Tropfen"), t("Blase"), t("Eiswürfel"), t("Kaulquappe"), t("Goldfisch"), t("Frosch"), t("Qualle"), t("Kugelfisch"), t("Krake"), t("Hai"), t("Mega-Wal")][l];
const mgCombo = (n) => n >= 7 ? t("Unaufhaltbar!") : [null, null, t("Doppel-Blubb!"), t("Dreifach!"), t("Das crazy!"), t("Aura +1000"), t("Peak!")][n];
function mgRoll() { let x = Math.random() * 100; for (let i = 0; i < MG_SPAWN.length; i++) if ((x -= MG_SPAWN[i]) < 0) return i; return 0; }

/* ---------- Physik ---------- */
let mgUid = 0;
function mgBody(l, x, y) {
  return { id: ++mgUid, l, x, y, px: x, py: y, vx: 0, vy: 0, a: (Math.random() - 0.5) * 0.5, age: 0, grow: 1, sq: 0,
    blinkT: 1 + Math.random() * 4, blink: 0, happy: 0, m: false, dead: false, floor: false };
}
const mgEase = (k) => 1 - Math.pow(1 - k, 3);
const mgR = (b) => MG_KINDS[b.l].r * (b.grow >= 1 ? 1 : 0.55 + 0.45 * mgEase(b.grow));
// Ein Zeitschritt: Bewegung vorhersagen, Überlappungen auflösen, Geschwindigkeit aus der Bewegung ableiten
function mgStep(S, dt) {
  const B = S.bodies, n = B.length, W = MG.W, H = MG.H;
  for (const b of B) {
    b.age += dt; if (b.grow < 1) b.grow = Math.min(1, b.grow + dt / 0.15);
    b.px = b.x; b.py = b.y; b.floor = false;
    b.vy += MG.G * dt;
    b.x += b.vx * dt; b.y += b.vy * dt;
  }
  const R = new Float64Array(n);
  for (let i = 0; i < n; i++) R[i] = mgR(B[i]);
  const merges = [];
  for (let it = 0; it < MG.ITER; it++) {
    for (let i = 0; i < n; i++) {
      const a = B[i]; if (a.dead) continue; const ra = R[i];
      for (let j = i + 1; j < n; j++) {
        const b = B[j]; if (b.dead) continue;
        const rb = R[j], rr = ra + rb, dx = b.x - a.x, dy = b.y - a.y;
        if (dx >= rr || -dx >= rr || dy >= rr || -dy >= rr) continue;
        const d2 = dx * dx + dy * dy; if (d2 >= rr * rr) continue;
        if (a.l === b.l && !a.m && !b.m) { a.m = b; b.m = a; merges.push([a, b]); }
        if (a.m === b) continue;
        const d = Math.sqrt(d2), nx = d > 1e-6 ? dx / d : 0, ny = d > 1e-6 ? dy / d : 1;
        const ma = ra * ra, mb = rb * rb, k = (rr - d) / (ma + mb) * 0.85;
        a.x -= nx * k * mb; a.y -= ny * k * mb; b.x += nx * k * ma; b.y += ny * k * ma;
      }
    }
    for (let i = 0; i < n; i++) {
      const b = B[i], r = R[i];
      if (b.x < r) b.x = r; else if (b.x > W - r) b.x = W - r;
      if (b.y > H - r) { b.y = H - r; b.floor = true; }
    }
  }
  let hit = 0;
  for (let i = 0; i < n; i++) {
    const b = B[i];
    let vx = (b.x - b.px) / dt, vy = (b.y - b.py) / dt;
    const imp = Math.hypot(vx - b.vx, vy - b.vy);
    if (imp > 5 && b.age > 0.08) { b.sq = Math.max(b.sq, Math.min(1, (imp - 5) / 12)); if (imp > hit) hit = imp; }
    if (b.floor) vx *= 0.97;
    const sp = Math.hypot(vx, vy); if (sp > MG.VMAX) { vx *= MG.VMAX / sp; vy *= MG.VMAX / sp; }
    b.vx = vx * 0.999; b.vy = vy * 0.999;
    b.a += vx * dt / R[i];
    if (b.sq > 0) b.sq = Math.max(0, b.sq - dt * 4);
  }
  return { merges, hit };
}
// Zwei gleiche werden eins; zwei Mega-Wale platzen mit Bonus
function mgMergePairs(S, merges) {
  const out = [];
  for (const [a, b] of merges) {
    if (a.dead || b.dead) continue;
    a.dead = b.dead = true;
    const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2;
    if (a.l === MG_KINDS.length - 1) { out.push({ l: a.l, nl: -1, x, y, pts: 100 }); continue; }
    const nb = mgBody(a.l + 1, x, y);
    nb.vx = (a.vx + b.vx) / 2; nb.vy = (a.vy + b.vy) / 2 - 1.5; nb.grow = 0; nb.happy = 0.9; nb.age = 0.3; nb.a = (a.a + b.a) / 2;
    S.bodies.push(nb);
    out.push({ l: a.l, nl: nb.l, x, y, pts: MG_PTS[nb.l], body: nb });
  }
  S.bodies = S.bodies.filter((b) => !b.dead);
  for (const b of S.bodies) b.m = false;
  return out;
}
function mgNewState() { return { bodies: [], score: 0, cur: mgRoll(), next: mgRoll(), aim: MG.W / 2, cd: 0, danger: 0, over: false, shakes: 3, shIdx: 0, shGot: 0, maxL: 0, combo: 0, comboT: 0, drops: 0 }; }

/* ---------- Töne und Musik ---------- */
const sfx = {
  ctx: null, noise: null, master: null, lastHit: 0,
  on: () => store.get(SOUND_KEY, true) !== false,
  init() {
    if (!this.ctx) this.ctx = audioCtx();
    if (!this.ctx) return;
    if (this.ctx.state === "suspended") this.ctx.resume();
    if (!this.noise) {
      const c = this.ctx, b = c.createBuffer(1, c.sampleRate, c.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.noise = b; this.master = c.createGain(); this.master.gain.value = 0.9; this.master.connect(c.destination);
    }
  },
  tone(type, f1, f2, dur, vol = 0.14, at = null) {
    if (!this.on() || !this.ctx || !this.master) return;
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
  drop() { this.tone("sine", 640, 300, 0.09, 0.1); },
  hit(e) {
    if (!this.ctx) return; const now = this.ctx.currentTime; if (now - this.lastHit < 0.07) return; this.lastHit = now;
    this.tone("sine", 150 + e * 5, 70, 0.07, Math.min(0.13, e * 0.007));
  },
  merge(l, combo) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime, f = 900 * Math.pow(2, -l / 7) * Math.pow(2, Math.min(combo - 1, 8) * 2 / 12);
    this.tone("sine", f, f * 1.9, 0.12, 0.17); this.tone("sine", f * 1.5, f * 2.8, 0.08, 0.08, now + 0.045); this.hiss(0.08, 2600, 0.05, 2);
  },
  whale() {
    if (!this.ctx) return; const now = this.ctx.currentTime;
    [0, 4, 7, 12, 16].forEach((s, i) => this.tone("triangle", 392 * Math.pow(2, s / 12), 392 * Math.pow(2, s / 12), 0.3, 0.09, now + i * 0.07));
    this.hiss(0.7, 500, 0.25, 0.5, now, "lowpass");
  },
  shells() { if (!this.ctx) return; const now = this.ctx.currentTime; [0, 4, 7, 12].forEach((s, i) => this.tone("triangle", 1046 * Math.pow(2, s / 12), 1046 * Math.pow(2, s / 12), 0.12, 0.07, now + 0.15 + i * 0.06)); },
  discover() { if (!this.ctx) return; const now = this.ctx.currentTime; this.tone("square", 660, 660, 0.1, 0.05, now); this.tone("square", 990, 990, 0.22, 0.05, now + 0.1); },
  tick() { this.tone("square", 990, 990, 0.05, 0.05); },
  rumble() { this.hiss(0.55, 180, 0.35, 0.7, null, "lowpass"); this.tone("sine", 70, 45, 0.45, 0.15); },
  pop(i) { this.tone("sine", 500 + (i % 8) * 60, 900 + (i % 8) * 60, 0.06, 0.06); },
  over() { // trauriges Posaunen-Wah-wah
    if (!this.ctx) return; const now = this.ctx.currentTime;
    [[392, 380], [370, 358], [349, 338], [330, 280]].forEach(([a, b], i) => this.tone("triangle", a, b, i === 3 ? 0.95 : 0.32, 0.16, now + i * 0.36));
  }
};
/* ---------- Spielstand ---------- */
function mgStats() {
  const d = profile.merge && typeof profile.merge === "object" ? profile.merge : {};
  return { best: d.best || 0, games: d.games || 0, max: d.max || 0, seen: d.seen || {}, day: d.day || "", pts: d.pts || 0 };
}
function saveMergeStats(s) { profile.merge = s; saveProfile(); }
function mgSave() {
  const S = mrg && mrg.S; if (!S || S.over) return;
  store.set(MERGE_SAVE, { v: 1, score: S.score, cur: S.cur, next: S.next, shakes: S.shakes, maxL: S.maxL, drops: S.drops, sh: S.shIdx, sg: S.shGot,
    b: S.bodies.map((b) => [Math.round(b.x * 1000) / 1000, Math.round(b.y * 1000) / 1000, b.l, Math.round(b.a * 100) / 100]) });
}
function mgLoad() {
  const d = store.get(MERGE_SAVE, null);
  if (!d || d.v !== 1 || !Array.isArray(d.b) || !d.b.length) return null;
  const ok = (v, lo, hi) => typeof v === "number" && isFinite(v) && v >= lo && v <= hi;
  const S = mgNewState();
  S.score = ok(d.score, 0, 1e7) ? Math.floor(d.score) : 0;
  S.cur = ok(d.cur, 0, 4) ? d.cur | 0 : mgRoll(); S.next = ok(d.next, 0, 4) ? d.next | 0 : mgRoll();
  S.shakes = ok(d.shakes, 0, 5) ? d.shakes | 0 : 3; S.maxL = ok(d.maxL, 0, 10) ? d.maxL | 0 : 0; S.drops = ok(d.drops, 0, 1e6) ? d.drops | 0 : 0;
  // ältere Spielstände: schon erreichte Stufen nicht nachträglich auszahlen
  S.shIdx = ok(d.sh, 0, MG_SHELLS.length) ? d.sh | 0 : MG_SHELLS.filter(([p]) => S.score >= p).length; S.shGot = ok(d.sg, 0, 1e6) ? d.sg | 0 : 0;
  for (const x of d.b.slice(0, 120)) {
    if (!Array.isArray(x) || !ok(x[0], -5, 15) || !ok(x[1], -5, 15) || !ok(x[2], 0, 10)) continue;
    const b = mgBody(x[2] | 0, x[0], x[1]); b.age = 5; if (ok(x[3], -1e4, 1e4)) b.a = x[3]; S.bodies.push(b);
  }
  return S.bodies.length ? S : null;
}
const mgClearSave = () => { try { localStorage.removeItem(MERGE_SAVE); } catch (e) { /* egal */ } };

/* ---------- Oberfläche ---------- */
let mrg = null;
const soundIcon = (on) => `<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor"/>${on
  ? '<path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'
  : '<path d="m16 9.5 5 5m0-5-5 5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'}</svg>`;
const shakeIcon = `<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5h8l-1 15H9z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M9.3 12h5.4" stroke="currentColor" stroke-width="2"/><path d="M4 8 2.5 10 4 12M20 8l1.5 2L20 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const restartIcon = `<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12a7 7 0 1 0 2.2-5.1" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M6.5 3v4.5H11" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

// Kleine Bilder der Wesen für die Sammlung und die Vorschau
const mgIcons = {};
function mgIcon(l) {
  if (mgIcons[l]) return mgIcons[l];
  const cv = document.createElement("canvas"), px = 96; cv.width = cv.height = px;
  const c = cv.getContext("2d"), r = MG_KINDS[l].r, s = px / (r * 3.3);
  c.translate(px / 2, px / 2 + r * 0.15 * s); c.scale(s, s);
  mgDrawKind(c, l, r, { t: 0, look: [0.2, 0.1], mood: "norm", blink: false, id: l });
  return (mgIcons[l] = cv.toDataURL());
}
function mgChainHTML() {
  const s = mgStats(), n = Object.keys(s.seen).length;
  return `<p class="mg-chain-t">${esc(t("Sammlung: {n} von 11", { n }))}</p>
    <ol>${MG_KINDS.map((K, l) => { const lbl = s.seen[l] ? mgName(l) : t("Noch nicht entdeckt"); return `<li class="${s.seen[l] ? "" : "no"}"><img src="${mgIcon(l)}" alt="${esc(lbl)}" title="${esc(lbl)}"></li>`; }).join("")}</ol>`;
}

function renderMerge() {
  stopMerge();
  const st = mgStats();
  $("#games-body").innerHTML = `${gameBack()}
    <div class="drops-head"><h3 class="g-title">Aqua Merge</h3>
      <span class="dash-btns">
        <button type="button" class="icon-btn mg-shake" id="mshake">${shakeIcon}<span class="mg-n" id="mshaken">3</span></button>
        <button type="button" class="icon-btn" id="mrestart" aria-label="${esc(t("Neues Spiel"))}">${restartIcon}</button>
        <button type="button" class="icon-btn" id="msound" aria-pressed="${sfx.on()}" aria-label="${esc(t("Soundeffekte"))}" title="${esc(t("Soundeffekte"))}">${soundIcon(sfx.on())}</button>
      </span></div>
    <div class="mg-hud">
      <div class="mg-score" id="mscorebox"><span class="mg-lbl">${esc(t("Punkte"))}</span><strong id="mscore">0</strong></div>
      <div class="mg-best"><span class="mg-lbl">${esc(t("Rekord"))}</span><strong id="mbest">${num(st.best)}</strong></div>
      <div class="mg-next"><span class="mg-lbl">${esc(t("Als Nächstes"))}</span><img id="mnext" alt=""></div>
    </div>
    <div class="drops-wrap mg-wrap" id="mwrap">
      <canvas id="mcanvas" role="img" aria-label="${esc(t("Spielfeld: Ein Glas, in das Wasser-Wesen fallen."))}"></canvas>
      <div class="drops-over" id="mover" hidden></div>
      <p class="sr-only" id="mlive" aria-live="polite"></p>
    </div>
    <div class="mg-chain" id="mchain">${mgChainHTML()}</div>
    <p class="fine">${esc(t("Zielen und loslassen: Das Wesen fällt ins Glas. Zwei gleiche verschmelzen zum nächstgrößeren. Ragt etwas zu lange über den Rand, ist das Glas voll."))}</p>
    <p class="fine">${esc(t("Am Computer: Maus oder Pfeiltasten zum Zielen, Klick, Leertaste oder Pfeil nach unten zum Fallenlassen."))} ${esc(t("Je 50 Spielpunkte gibt es 1 Punkt fürs Profil, bis zu 60 pro Tag."))}</p>
    <p class="fine">${esc(t("Muscheln für Aqua Slots gibt es in jeder Runde ab 250 Punkten: {list}.", { list: MG_SHELLS.map(([p, n]) => t("{p} Punkte +{n}", { p: num(p), n })).join(", ") }))}</p>`;
  const cv = $("#mcanvas"), wrap = $("#mwrap");
  const saved = mgLoad();
  mrg = { cv, ctx: cv.getContext("2d"), S: saved || mgNewState(), u: 30, Wc: 0, Hc: 0, ox: 0, oy: 0, running: false, raf: 0, last: 0, acc: 0, time: 0,
    fx: [], texts: [], banner: null, shake: 0, warn: false, keyDir: 0, pressed: false, hitE: 0, popQ: null, popT: 0, amb: [], resumed: !!saved };
  for (let i = 0; i < 14; i++) mrg.amb.push({ x: Math.random() * MG.W, y: Math.random() * MG.H, r: 0.05 + Math.random() * 0.1, v: 0.4 + Math.random() * 0.8, w: Math.random() * 6 });
  const fit = () => {
    const m = mrg; if (!m || !cv.isConnected) return;
    const w = Math.min(560, wrap.clientWidth), uw = MG.W + 2 * MG.SIDE, uh = MG.TOP + MG.H + MG.BOT;
    // so hoch, dass das ganze Glas über der Menüleiste sichtbar ist
    const nav = document.getElementById("nav"), navTop = nav ? nav.getBoundingClientRect().top : window.innerHeight;
    const page = document.getElementById("page-games"), scrolled = page ? page.scrollTop : 0;
    const avail = Math.min(window.innerHeight, navTop > 0 ? navTop : window.innerHeight) - (wrap.getBoundingClientRect().top + scrolled) - 10;
    const u = Math.min(w / uw, Math.max(330, avail) / uh), h = Math.round(u * uh);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); cv.style.width = w + "px"; cv.style.height = h + "px";
    m.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    m.Wc = w; m.Hc = h; m.u = u; m.ox = (w - MG.W * u) / 2; m.oy = MG.TOP * u;
    mgDraw();
  };
  mrg.fit = fit; window.addEventListener("resize", fit); fit();
  mgHud();
  // Steuerung: Ziehen oder Maus bewegen zum Zielen, loslassen oder klicken zum Fallenlassen
  const aimAt = (e) => { const m = mrg; if (!m) return; const rc = cv.getBoundingClientRect(); m.S.aim = (e.clientX - rc.left - m.ox) / m.u; };
  cv.addEventListener("pointerdown", (e) => { if (!mrg || !mrg.running) return; e.preventDefault(); sfx.init(); cv.setPointerCapture && cv.setPointerCapture(e.pointerId); mrg.pressed = true; aimAt(e); });
  cv.addEventListener("pointermove", (e) => { if (mrg && mrg.running && (mrg.pressed || e.pointerType === "mouse")) aimAt(e); });
  cv.addEventListener("pointerup", (e) => { if (!mrg || !mrg.pressed) return; mrg.pressed = false; aimAt(e); mgDrop(); });
  cv.addEventListener("pointercancel", () => { if (mrg) mrg.pressed = false; });
  mrg.onKey = (e) => {
    const m = mrg; if (!m || view !== "games" || !m.running) return;
    if (e.target && /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(e.target.tagName) && e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    const left = e.key === "ArrowLeft" || e.key === "a" || e.key === "A", right = e.key === "ArrowRight" || e.key === "d" || e.key === "D";
    if (left || right) { e.preventDefault(); if (e.type === "keydown") m.keyDir = left ? -1 : 1; else if ((left && m.keyDir < 0) || (right && m.keyDir > 0)) m.keyDir = 0; }
    if (e.type === "keydown" && !e.repeat && [" ", "Enter", "ArrowDown", "s", "S"].includes(e.key)) { e.preventDefault(); sfx.init(); mgDrop(); }
    if (e.type === "keydown" && (e.key === "p" || e.key === "Escape")) mgPause();
  };
  document.addEventListener("keydown", mrg.onKey); document.addEventListener("keyup", mrg.onKey);
  $("#mshake").onclick = (e) => { e.currentTarget.blur(); sfx.init(); mgShake(); };
  $("#mrestart").onclick = () => mgAskRestart();
  $("#msound").onclick = (e) => {
    const on = !sfx.on(); store.set(SOUND_KEY, on); e.currentTarget.setAttribute("aria-pressed", String(on)); e.currentTarget.innerHTML = soundIcon(on);
    if (on) sfx.init();
  };
  if (saved) { mgPause(t("Dein letztes Spiel ist noch da.")); }
  else mgStart();
}
function mgStart() {
  const m = mrg; if (!m) return;
  $("#mover").hidden = true;
  m.running = true; m.last = performance.now(); m.acc = 0;
  cancelAnimationFrame(m.raf); m.raf = requestAnimationFrame(mgLoop);
}
function stopMerge() {
  if (!mrg) return;
  mgSave();
  cancelAnimationFrame(mrg.raf); mrg.running = false;
  window.removeEventListener("resize", mrg.fit);
  document.removeEventListener("keydown", mrg.onKey); document.removeEventListener("keyup", mrg.onKey);
  mrg = null;
}
function mgPause(msg) {
  const m = mrg; if (!m) return;
  if (m.S.over) { cancelAnimationFrame(m.raf); m.running = false; if (m.popQ) { m.popQ = null; m.S.bodies = []; mgShowResult(); } return; }
  m.running = false; m.pressed = false; m.keyDir = 0; cancelAnimationFrame(m.raf); mgSave();
  const o = $("#mover"); if (!o) return; o.hidden = false;
  o.innerHTML = `<div class="dover-card"><p class="dover-t">${esc(msg ? t("Weiterspielen?") : t("Pause"))}</p>${msg ? `<p>${esc(msg)}</p>` : ""}
    <p class="dover-score"><strong>${num(m.S.score)}</strong>${esc(t("Punkte"))}</p>
    <div class="row2"><button type="button" class="act" id="mnew">${esc(t("Neues Spiel"))}</button><button type="button" class="act primary" id="mgo">${esc(t("Weiterspielen"))}</button></div></div>`;
  $("#mgo").onclick = () => { sfx.init(); mgStart(); };
  $("#mnew").onclick = () => { sfx.init(); mgRestart(); };
  $("#mgo").focus({ preventScroll: true });
  mgDraw();
}
function mgAskRestart() {
  const m = mrg; if (!m) return;
  if (m.S.over || !m.S.bodies.length) { mgRestart(); return; }
  m.running = false; cancelAnimationFrame(m.raf);
  const o = $("#mover"); o.hidden = false;
  o.innerHTML = `<div class="dover-card"><p class="dover-t">${esc(t("Neues Spiel starten?"))}</p><p>${esc(t("Dein aktuelles Spiel mit {n} Punkten ist dann weg.", { n: num(m.S.score) }))}</p>
    <div class="row2"><button type="button" class="act" id="mno">${esc(t("Abbrechen"))}</button><button type="button" class="act primary" id="myes">${esc(t("Neu starten"))}</button></div></div>`;
  $("#mno").onclick = () => { sfx.init(); mgStart(); };
  $("#myes").onclick = () => { sfx.init(); mgRestart(); };
  $("#myes").focus({ preventScroll: true });
}
function mgRestart() {
  const m = mrg; if (!m) return;
  mgClearSave();
  m.S = mgNewState(); m.fx = []; m.texts = []; m.banner = null; m.popQ = null; m.shake = 0; m.resumed = false;
  mgHud(); mgStart();
}
document.addEventListener("visibilitychange", () => { if (document.hidden && mrg && mrg.running) mgPause(); });
window.addEventListener("pagehide", () => mgSave());

function mgHud(bump) {
  const m = mrg; if (!m) return;
  const S = m.S, sc = $("#mscore"); if (!sc) return;
  sc.textContent = num(S.score);
  const st = mgStats(); $("#mbest").textContent = num(Math.max(st.best, S.score));
  const nx = $("#mnext"); nx.src = mgIcon(S.next); nx.alt = mgName(S.next);
  const sh = $("#mshake"); $("#mshaken").textContent = S.shakes; sh.disabled = S.shakes <= 0 || S.over;
  sh.setAttribute("aria-label", t("Glas rütteln, noch {n} Mal", { n: S.shakes }));
  if (bump) { const box = $("#mscorebox"); box.classList.remove("bump"); void box.offsetWidth; box.classList.add("bump"); }
}
function mgDrop() {
  const m = mrg; if (!m || !m.running) return;
  const S = m.S; if (S.over || S.cd > 0) return;
  const r = MG_KINDS[S.cur].r, x = Math.max(r, Math.min(MG.W - r, S.aim));
  const b = mgBody(S.cur, x, MG.HOLD_Y); b.vy = 2; S.bodies.push(b);
  const st = mgStats(); if (!st.seen[S.cur]) { st.seen[S.cur] = 1; saveMergeStats(st); mgChain(); }
  S.cur = S.next; S.next = mgRoll(); S.cd = MG.CD; S.drops++;
  sfx.drop(); mgHud(); mgSave();
}
function mgChain() { const el = $("#mchain"); if (el) el.innerHTML = mgChainHTML(); }
function mgShake() {
  const m = mrg; if (!m || !m.running) return;
  const S = m.S; if (S.over || S.shakes <= 0 || !S.bodies.length) return;
  S.shakes--;
  for (const b of S.bodies) { const k = 1 / Math.sqrt(MG_KINDS[b.l].r); b.vx += (Math.random() - 0.5) * 9 * k; b.vy -= (5 + Math.random() * 6) * k; b.sq = 0.6; }
  m.shake = reduceMotion ? 0 : 0.5; sfx.rumble(); if (navigator.vibrate) navigator.vibrate(120);
  mgHud();
}
function mgSay(text, x, y, size, col, kind) {
  if (kind) mrg.texts = mrg.texts.filter((p) => p.kind !== kind); // nur ein Combo-Spruch gleichzeitig
  mrg.texts.push({ text, x, y, size, col, kind, life: 1.1, max: 1.1 });
}
function mgOnMerges(list) {
  const m = mrg, S = m.S;
  for (const e of list) {
    S.combo = S.comboT > 0 ? S.combo + 1 : 1; S.comboT = 1.0;
    const pts = e.pts + (S.combo >= 2 ? (S.combo - 1) * 2 : 0);
    S.score += pts;
    while (S.shIdx < MG_SHELLS.length && S.score >= MG_SHELLS[S.shIdx][0]) {
      const n = MG_SHELLS[S.shIdx][1]; S.shIdx++; S.shGot += n; mgGiveShells(n);
      mgSay(t("+{n} Muscheln", { n }), MG.W / 2, 7, 0.7, "#FFB5C8", "shell"); sfx.shells();
      const live = $("#mlive"); if (live) live.textContent = t("+{n} Muscheln für Aqua Slots", { n });
    }
    const K = MG_KINDS[e.l], R = K.r;
    for (let i = 0; i < 10 + e.l * 2; i++) { const a = Math.random() * Math.PI * 2, v = 2 + Math.random() * 5; m.fx.push({ type: "drop", x: e.x + Math.cos(a) * R * 0.6, y: e.y + Math.sin(a) * R * 0.6, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 2, r: 0.07 + Math.random() * 0.09, col: Math.random() < 0.5 ? K.c : "#BDEBFF", life: 0.6, max: 0.6 }); }
    m.fx.push({ type: "ring", x: e.x, y: e.y, r: R, life: 0.4, max: 0.4, col: "#FFFFFF" });
    mgSay("+" + pts, e.x, e.y - R * 0.6, 0.5 + Math.min(0.4, e.l * 0.04), "#FFFFFF");
    if (S.combo >= 2) mgSay(mgCombo(S.combo), e.x, e.y - R - 0.6, 0.62 + Math.min(0.3, S.combo * 0.04), "#FFE14D", "combo");
    if (S.score % 100 === 67) mgSay("6-7!", MG.W / 2, 3, 1, "#FF7AC8");
    if (e.nl < 0) {
      sfx.whale(); m.shake = reduceMotion ? 0 : 0.6; if (navigator.vibrate) navigator.vibrate([60, 40, 90]);
      m.banner = { text: t("Doppel-Wal! +100"), l: 10, life: 2.2, max: 2.2 };
      for (let i = 0; i < 40; i++) { const a = Math.random() * Math.PI * 2, v = 3 + Math.random() * 8; m.fx.push({ type: "star", x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 3, r: 0.12 + Math.random() * 0.1, col: ["#FFE14D", "#FF7AC8", "#7FE3FF", "#6CD15A"][i % 4], life: 1, max: 1 }); }
      continue;
    }
    sfx.merge(e.nl, S.combo);
    if (navigator.vibrate && e.nl >= 5) navigator.vibrate(e.nl >= 9 ? 70 : 18);
    if (e.nl >= 9) { m.shake = reduceMotion ? 0 : 0.35 + (e.nl - 9) * 0.25; S.shakes = Math.min(5, S.shakes + 1); mgSay(t("+1 Rütteln"), e.x, e.y + R * 0.4, 0.5, "#7FE3FF"); }
    if (e.nl > S.maxL) S.maxL = e.nl;
    const st = mgStats();
    if (!st.seen[e.nl]) {
      st.seen[e.nl] = 1; st.max = Math.max(st.max, e.nl); saveMergeStats(st); mgChain();
      m.banner = { text: e.nl === 10 ? t("Mega-Wal! Legende.") : t("Neu entdeckt: {name}", { name: mgName(e.nl) }), l: e.nl, life: 2.2, max: 2.2 };
      setTimeout(() => sfx.discover(), 120);
      const live = $("#mlive"); if (live) live.textContent = t("Neu entdeckt: {name}", { name: mgName(e.nl) });
      const got = checkBadges(); if (got.length) { saveProfile(); toast(t("Abzeichen erhalten: {names}", { names: got.map((b) => t(b.name)).join(", ") })); }
    } else if (e.nl > st.max) { st.max = e.nl; saveMergeStats(st); }
  }
  mgHud(true);
}
function mgGameOver() {
  const m = mrg, S = m.S; S.over = true; m.pressed = false; m.keyDir = 0;
  mgClearSave(); sfx.over(); if (navigator.vibrate) navigator.vibrate([80, 60, 160]);
  for (const b of S.bodies) if (b.l > S.maxL) S.maxL = b.l;
  m.popQ = S.bodies.slice().sort((a, b) => a.y - b.y); m.popT = 0.5;
  const st = mgStats(), rec = S.score > st.best && S.score > 0;
  st.games++; if (rec) st.best = S.score; st.max = Math.max(st.max, S.maxL);
  if (st.day !== today()) { st.day = today(); st.pts = 0; }
  const pts = Math.max(0, Math.min(MERGE_DAILY_MAX - st.pts, Math.floor(S.score / 50))); st.pts += pts;
  saveMergeStats(st);
  m.result = { score: S.score, rec, pts, maxL: S.maxL, capped: pts === 0 && S.score >= 50, shells: S.shGot };
  if (pts > 0) award(pts, t("im Spiel Aqua Merge"));
  else { const got = checkBadges(); if (got.length) { saveProfile(); toast(t("Abzeichen erhalten: {names}", { names: got.map((b) => t(b.name)).join(", ") })); } }
  mgHud();
  const live = $("#mlive"); if (live) live.textContent = t("Glas voll! {n} Punkte.", { n: num(S.score) });
}
function mgQuip(s) {
  if (s < 200) return t("Crashout! Aber nochmal geht immer.");
  if (s < 600) return t("Solide. Da geht noch mehr.");
  if (s < 1200) return t("Das crazy! Richtig stark.");
  if (s < 2000) return t("Peak! Krasse Aura.");
  return t("Absolute Legende. Mega-Wal-Energie.");
}
function mgShowResult() {
  const m = mrg; if (!m || !m.result) return;
  const R = m.result, o = $("#mover"); o.hidden = false;
  o.innerHTML = `<div class="dover-card"><p class="dover-t">${esc(t("Glas voll!"))}</p>
    <p class="mg-quip">${esc(mgQuip(R.score))}</p>
    <p class="dover-score"><strong>${num(R.score)}</strong>${esc(t("Punkte"))}</p>
    <p class="fire-stats">${R.rec ? esc(t("Neuer Rekord!")) + " · " : ""}${esc(t("Größtes Wesen: {name}", { name: mgName(R.maxL) }))}</p>
    ${R.shells ? `<p class="mg-shells">${esc(t("+{n} Muscheln für Aqua Slots", { n: R.shells }))}</p>` : ""}
    <p class="fine">${esc(R.pts > 0 ? t("+{n} Punkte für dein Profil", { n: R.pts }) : R.capped ? t("Heute hast du schon alle 60 Punkte aus Aqua Merge bekommen.") : t("Ab 50 Spielpunkten gibt es Punkte fürs Profil."))}</p>
    <div class="row2"><button type="button" class="act" id="mshare">${esc(t("Teilen"))}</button><button type="button" class="act primary" id="magain">${esc(t("Nochmal"))}</button></div></div>`;
  $("#magain").onclick = () => { sfx.init(); mgRestart(); };
  $("#mshare").onclick = async () => {
    const text = t("Ich habe {n} Punkte in Aqua Merge geschafft. Schaffst du mehr?", { n: num(R.score) }), url = location.origin + location.pathname;
    try {
      if (navigator.share) await navigator.share({ title: "Aqua Map", text, url });
      else { await navigator.clipboard.writeText(text + " " + url); toast(t("Kopiert")); }
    } catch (e) { /* abgebrochen */ }
  };
  $("#magain").focus({ preventScroll: true });
}

function mgLoop(now) {
  const m = mrg; if (!m || !m.running) return;
  if (view !== "games" || !game || game.mode !== "merge" || !m.cv.isConnected) { mgPause(); return; }
  const dt = Math.min(0.05, (now - m.last) / 1000); m.last = now; m.time += dt;
  const S = m.S;
  if (!S.over) {
    if (m.keyDir) S.aim += m.keyDir * 8 * dt;
    const hr = MG_KINDS[S.cur].r; S.aim = Math.max(hr, Math.min(MG.W - hr, isFinite(S.aim) ? S.aim : MG.W / 2));
    S.cd = Math.max(0, S.cd - dt);
    m.acc += dt; let steps = 0;
    while (m.acc >= MG.STEP && steps < 12) {
      m.acc -= MG.STEP; steps++;
      const res = mgStep(S, MG.STEP);
      if (res.hit > m.hitE) m.hitE = res.hit;
      if (res.merges.length) mgOnMerges(mgMergePairs(S, res.merges));
    }
    if (steps >= 12) m.acc = 0;
    if (m.hitE > 9) sfx.hit(m.hitE); m.hitE = 0;
    if (S.comboT > 0) { S.comboT -= dt; if (S.comboT <= 0) S.combo = 0; }
    // Glasrand: Ragt ein Wesen über den Rand, läuft die Zeit
    let over = false, warn = false;
    for (const b of S.bodies) {
      const top = b.y - mgR(b);
      if (b.age > 1.2 && top < 0) over = true;
      if (b.age > 0.8 && top < 1.4) warn = true;
      if (b.happy > 0) b.happy -= dt;
      b.blinkT -= dt; if (b.blinkT <= 0) { b.blink = 0.12; b.blinkT = 2 + Math.random() * 4; }
      if (b.blink > 0) b.blink -= dt;
    }
    const before = Math.floor(S.danger);
    S.danger = over ? S.danger + dt : Math.max(0, S.danger - dt * 2);
    if (over && Math.floor(S.danger) > before) sfx.tick();
    m.warn = warn || S.danger > 0;
    if (S.danger >= MG.LINE_T) mgGameOver();
  } else if (m.popQ) {
    // Am Ende platzen alle Wesen nacheinander
    m.popT -= dt;
    const gap = Math.max(0.03, Math.min(0.08, 1.4 / Math.max(1, m.popQ.length)));
    while (m.popT <= 0 && m.popQ.length) {
      const b = m.popQ.shift(); m.popT += gap; b.dead = true; sfx.pop(m.popQ.length);
      const K = MG_KINDS[b.l];
      for (let i = 0; i < 6 + b.l; i++) { const a = Math.random() * Math.PI * 2, v = 2 + Math.random() * 4; m.fx.push({ type: "drop", x: b.x, y: b.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 2, r: 0.08 + Math.random() * 0.08, col: K.c, life: 0.6, max: 0.6 }); }
    }
    S.bodies = S.bodies.filter((b) => !b.dead);
    if (!m.popQ.length && m.popT <= -0.5) { m.popQ = null; mgShowResult(); }
  }
  // Effekte
  for (const p of m.fx) { p.life -= dt; if (p.type !== "ring") { p.vy += 18 * dt; p.x += p.vx * dt; p.y += p.vy * dt; } }
  m.fx = m.fx.filter((p) => p.life > 0);
  for (const p of m.texts) { p.life -= dt; p.y -= dt * 1.4; }
  m.texts = m.texts.filter((p) => p.life > 0);
  if (m.banner && (m.banner.life -= dt) <= 0) m.banner = null;
  if (m.shake > 0) m.shake = Math.max(0, m.shake - dt);
  for (const a of m.amb) { a.y -= a.v * dt; if (a.y < 0.3) { a.y = MG.H - 0.2; a.x = Math.random() * MG.W; } }
  mgDraw();
  if (m.running && (!S.over || m.popQ)) m.raf = requestAnimationFrame(mgLoop);
  else m.running = false;
}

/* ---------- Zeichnen ---------- */
const MFONT = '"Atkinson Hyperlegible Next", system-ui, sans-serif';
const MINK = "#13304D";
function mgLight(hex, k = 0.5) {
  const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  return `rgb(${Math.round(r + (255 - r) * k)},${Math.round(g + (255 - g) * k)},${Math.round(b + (255 - b) * k)})`;
}
function mgDraw() {
  const m = mrg; if (!m || !m.Wc) return;
  const c = m.ctx, u = m.u, S = m.S, W = m.Wc, H = m.Hc, gw = MG.W * u, gh = MG.H * u;
  c.save();
  c.clearRect(0, 0, W, H);
  const bg = c.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, "#EAF8FF"); bg.addColorStop(1, "#C9ECFB"); c.fillStyle = bg; c.fillRect(0, 0, W, H);
  // weiche Kreise im Hintergrund
  c.fillStyle = "rgba(255,255,255,.55)";
  for (const [x, y, r] of [[0.08, 0.1, 0.09], [0.92, 0.07, 0.06], [0.85, 0.22, 0.035], [0.15, 0.27, 0.03]]) { c.beginPath(); c.arc(x * W, y * H, r * W, 0, 7); c.fill(); }
  if (m.shake > 0) c.translate((Math.random() - 0.5) * m.shake * 14, (Math.random() - 0.5) * m.shake * 10);
  const ox = m.ox, oy = m.oy, rad = 0.55 * u;
  const glass = () => { c.beginPath(); c.moveTo(ox, oy - 0.15 * u); c.lineTo(ox, oy + gh - rad); c.quadraticCurveTo(ox, oy + gh, ox + rad, oy + gh); c.lineTo(ox + gw - rad, oy + gh); c.quadraticCurveTo(ox + gw, oy + gh, ox + gw, oy + gh - rad); c.lineTo(ox + gw, oy - 0.15 * u); };
  // Wasser im Glas
  const wg = c.createLinearGradient(0, oy, 0, oy + gh);
  const danger = S.danger > 0 && !S.over;
  wg.addColorStop(0, danger ? `rgba(255,120,140,${0.25 + 0.15 * Math.sin(m.time * 12)})` : "rgba(140,225,255,.45)");
  wg.addColorStop(1, "rgba(40,150,215,.55)");
  glass(); c.closePath(); c.fillStyle = wg; c.fill();
  // aufsteigende Bläschen
  c.strokeStyle = "rgba(255,255,255,.6)"; c.lineWidth = 1;
  for (const a of m.amb) { c.beginPath(); c.arc(ox + (a.x + Math.sin(m.time * 2 + a.w) * 0.12) * u, oy + a.y * u, a.r * u, 0, 7); c.stroke(); }
  // Rand-Linie
  c.save(); c.setLineDash([0.35 * u, 0.25 * u]); c.lineWidth = Math.max(2, 0.07 * u);
  c.strokeStyle = danger ? (Math.sin(m.time * 14) > 0 ? "#FF3B5C" : "#FFB3C0") : "rgba(19,48,77,.35)";
  c.beginPath(); c.moveTo(ox + 0.1 * u, oy); c.lineTo(ox + gw - 0.1 * u, oy); c.stroke(); c.restore();
  // nächste Muschel-Stufe oben links
  if (!S.over && S.shIdx < MG_SHELLS.length && typeof slShell === "function") {
    const [p, n] = MG_SHELLS[S.shIdx], fs = Math.round(0.4 * u);
    c.save(); c.translate(ox + 0.45 * u, 0.55 * u); slShell(c, 0.28 * u, "#FFB5C8"); c.restore();
    c.font = `700 ${fs}px ${MFONT}`; c.textAlign = "left"; c.textBaseline = "middle"; c.fillStyle = "rgba(19,48,77,.85)";
    c.fillText(t("+{n} bei {p}", { n, p: num(p) }), ox + 0.9 * u, 0.58 * u);
  }
  // Ziel-Linie und Wesen in der Hand
  if (!S.over) {
    const hr = MG_KINDS[S.cur].r, ax = Math.max(hr, Math.min(MG.W - hr, S.aim));
    if (S.cd <= 0) {
      c.save(); c.setLineDash([0.12 * u, 0.2 * u]); c.lineWidth = Math.max(1.5, 0.05 * u); c.strokeStyle = "rgba(255,255,255,.85)";
      c.beginPath(); c.moveTo(ox + ax * u, oy + (MG.HOLD_Y + hr) * u); c.lineTo(ox + ax * u, oy + gh - 0.1 * u); c.stroke(); c.restore();
    }
    const k = S.cd > 0 ? Math.max(0, 1 - S.cd / MG.CD) : 1;
    if (k > 0.05) {
      c.save(); c.translate(ox + ax * u, oy + (MG.HOLD_Y + Math.sin(m.time * 3) * 0.06) * u); c.scale(u * mgEase(k), u * mgEase(k));
      mgDrawKind(c, S.cur, hr, { t: m.time, look: [0, 1], mood: "norm", blink: false, id: -1 });
      c.restore();
    }
  }
  // Wesen im Glas
  const tx = !S.over ? Math.max(0, Math.min(MG.W, S.aim)) : MG.W / 2, ty = MG.HOLD_Y;
  for (const b of S.bodies) {
    const r = mgR(b), sq = b.sq * 0.16;
    c.save(); c.translate(ox + b.x * u, oy + b.y * u); c.scale(u * (1 + sq), u * (1 - sq)); c.rotate(b.a);
    let dx = tx - b.x, dy = ty - b.y; const dd = Math.hypot(dx, dy) || 1; dx /= dd; dy /= dd;
    const ca = Math.cos(-b.a), sa = Math.sin(-b.a);
    const mood = b.happy > 0 ? "happy" : b.sq > 0.55 ? "squish" : (m.warn && b.y - r < 2.6) || S.over ? "scared" : "norm";
    mgDrawKind(c, b.l, r, { t: m.time, look: [dx * ca - dy * sa, dx * sa + dy * ca], mood, blink: b.blink > 0, id: b.id });
    c.restore();
  }
  // Glas vorne: Wände und Glanz
  glass(); c.lineWidth = Math.max(3, 0.11 * u); c.strokeStyle = MINK; c.lineJoin = "round"; c.stroke();
  c.lineWidth = Math.max(2, 0.06 * u); c.strokeStyle = "rgba(255,255,255,.7)";
  c.beginPath(); c.moveTo(ox + 0.28 * u, oy + 0.5 * u); c.lineTo(ox + 0.28 * u, oy + gh * 0.55); c.stroke();
  c.beginPath(); c.moveTo(ox + 0.28 * u, oy + gh * 0.62); c.lineTo(ox + 0.28 * u, oy + gh * 0.68); c.stroke();
  c.fillStyle = MINK; for (const x of [ox, ox + gw]) { c.beginPath(); c.arc(x, oy - 0.15 * u, Math.max(2, 0.08 * u), 0, 7); c.fill(); }
  // Effekte
  for (const p of m.fx) {
    const a = Math.max(0, p.life / p.max);
    if (p.type === "ring") { c.strokeStyle = `rgba(255,255,255,${a * 0.9})`; c.lineWidth = Math.max(2, 0.1 * u * a); c.beginPath(); c.arc(ox + p.x * u, oy + p.y * u, (p.r + (1 - a) * 1.2) * u, 0, 7); c.stroke(); continue; }
    c.globalAlpha = Math.min(1, a * 1.6); c.fillStyle = p.col;
    if (p.type === "star") { mgStar(c, ox + p.x * u, oy + p.y * u, p.r * u * 1.6, m.time * 6 + p.r * 40); }
    else { c.beginPath(); c.arc(ox + p.x * u, oy + p.y * u, p.r * u, 0, 7); c.fill(); }
    c.globalAlpha = 1;
  }
  c.textAlign = "center"; c.textBaseline = "middle"; c.lineJoin = "round";
  for (const p of m.texts) {
    const a = Math.min(1, p.life / p.max * 2), sc = p.life > p.max - 0.12 ? 0.6 + (p.max - p.life) / 0.12 * 0.4 : 1;
    c.globalAlpha = a; c.font = `800 ${Math.round(p.size * u * sc)}px ${MFONT}`;
    const x = Math.max(ox + 1.2 * u, Math.min(ox + gw - 1.2 * u, ox + p.x * u)), y = oy + p.y * u;
    c.lineWidth = Math.max(3, p.size * u * 0.22); c.strokeStyle = MINK; c.strokeText(p.text, x, y); c.fillStyle = p.col; c.fillText(p.text, x, y);
    c.globalAlpha = 1;
  }
  // Countdown, wenn das Glas überläuft
  if (danger) {
    const n = Math.ceil(MG.LINE_T - S.danger);
    c.font = `800 ${Math.round(2.4 * u)}px ${MFONT}`; c.globalAlpha = 0.85;
    c.lineWidth = 0.25 * u; c.strokeStyle = "#fff"; c.strokeText(String(n), ox + gw / 2, oy + 2.8 * u); c.fillStyle = "#FF3B5C"; c.fillText(String(n), ox + gw / 2, oy + 2.8 * u);
    c.globalAlpha = 1;
  }
  // Hinweis vor dem ersten Wesen
  if (!S.bodies.length && !S.over && !S.drops) {
    c.font = `700 ${Math.round(0.48 * u)}px ${MFONT}`; c.fillStyle = "rgba(19,48,77,.75)";
    c.fillText(t("Zielen und loslassen"), ox + gw / 2, oy + gh * 0.45);
  }
  // Banner für neue Wesen
  if (m.banner) {
    const B = m.banner, a = Math.min(1, B.life / 0.3, (B.max - B.life) / 0.2 + 0.2), cy = oy + gh * 0.3;
    c.globalAlpha = a;
    c.fillStyle = "rgba(19,48,77,.82)"; const bw = Math.min(gw - 0.4 * u, 8.6 * u), bh = 3.3 * u;
    c.beginPath(); c.roundRect ? c.roundRect(ox + (gw - bw) / 2, cy - bh / 2, bw, bh, 0.5 * u) : c.rect(ox + (gw - bw) / 2, cy - bh / 2, bw, bh); c.fill();
    const ir = Math.min(1.0, MG_KINDS[B.l].r);
    c.save(); c.translate(ox + gw / 2, cy - 0.45 * u); const s = u * ir / MG_KINDS[B.l].r * (1 + 0.08 * Math.sin(m.time * 8)); c.scale(s, s);
    mgDrawKind(c, B.l, MG_KINDS[B.l].r, { t: m.time, look: [0, 0.3], mood: "happy", blink: false, id: -2 }); c.restore();
    c.font = `800 ${Math.round(0.55 * u)}px ${MFONT}`; c.fillStyle = "#FFE14D"; c.fillText(B.text, ox + gw / 2, cy + 1.15 * u, bw - 0.4 * u);
    c.globalAlpha = 1;
  }
  c.restore();
}
function mgStar(c, x, y, r, rot) {
  c.beginPath();
  for (let i = 0; i < 10; i++) { const a = rot + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  c.closePath(); c.fill();
}

// Ein Wesen in eigenen Koordinaten zeichnen (Mittelpunkt 0,0, Einheit = Glasbreite/10)
function mgDrawKind(c, l, r, o) {
  const K = MG_KINDS[l], lw = 0.05 + r * 0.025, T = o.t, ph = (o.id || 0) * 1.7;
  c.lineJoin = "round"; c.lineCap = "round";
  const grad = () => { const g = c.createRadialGradient(-r * 0.35, -r * 0.45, r * 0.08, 0, 0, r * 1.1); g.addColorStop(0, mgLight(K.c, 0.55)); g.addColorStop(0.55, K.c); g.addColorStop(1, K.d); return g; };
  // Umriss für mehrere Formen zusammen: erst alle dick umranden, dann alle füllen
  const blob = (shapes, fill) => {
    c.strokeStyle = MINK; c.lineWidth = lw * 2;
    for (const s of shapes) { c.beginPath(); s(); c.stroke(); }
    c.fillStyle = fill || grad();
    for (const s of shapes) { c.beginPath(); s(); c.fill(); }
  };
  const circle = (x, y, rr) => () => c.arc(x, y, rr, 0, Math.PI * 2);
  const ell = (x, y, rx, ry, a = 0) => () => c.ellipse(x, y, rx, ry, a, 0, Math.PI * 2);
  const shine = (x = -0.38, y = -0.5, s = 1) => { c.fillStyle = "rgba(255,255,255,.6)"; c.beginPath(); c.ellipse(r * x, r * y, r * 0.2 * s, r * 0.11 * s, -0.6, 0, Math.PI * 2); c.fill(); };
  const face = (f) => mgFace(c, r, lw, o, f);
  switch (l) {
    case 0: { // Tropfen
      const rb = r * 0.9, cy = r * 0.1;
      blob([() => { c.arc(0, cy, rb, -0.2 * Math.PI, 1.2 * Math.PI); c.quadraticCurveTo(-0.456 * rb, cy - 1.073 * rb, 0, cy - 1.42 * rb); c.quadraticCurveTo(0.456 * rb, cy - 1.073 * rb, 0.809 * rb, cy - 0.588 * rb); c.closePath(); }]);
      shine(-0.35, -0.3, 0.8); face({ ex: 0.32, ey: 0.12, es: 0.21, my: 0.5, mw: 0.2 }); break;
    }
    case 1: { // Blase
      c.fillStyle = "rgba(190,240,255,.55)"; c.strokeStyle = "#2D8FBF"; c.lineWidth = lw * 1.4;
      c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.fill(); c.stroke();
      c.strokeStyle = "rgba(255,255,255,.95)"; c.lineWidth = lw * 1.6; c.beginPath(); c.arc(0, 0, r * 0.72, 1.1 * Math.PI, 1.42 * Math.PI); c.stroke();
      c.fillStyle = "#fff"; c.beginPath(); c.arc(r * 0.45, -r * 0.5, r * 0.08, 0, 7); c.fill();
      face({ ex: 0.3, ey: 0.02, es: 0.2, my: 0.4, mw: 0.18 }); break;
    }
    case 2: { // Eiswürfel
      const h = r * 0.76, cr = r * 0.26;
      const sq = () => { c.moveTo(-h + cr, -h); c.arcTo(h, -h, h, h, cr); c.arcTo(h, h, -h, h, cr); c.arcTo(-h, h, -h, -h, cr); c.arcTo(-h, -h, h, -h, cr); c.closePath(); };
      const g = c.createLinearGradient(-h, -h, h, h); g.addColorStop(0, "#FFFFFF"); g.addColorStop(1, "#A9DEF4");
      blob([sq], g);
      c.strokeStyle = "rgba(255,255,255,.95)"; c.lineWidth = lw; c.beginPath(); c.moveTo(-h * 0.6, -h * 0.75); c.lineTo(h * 0.2, -h * 0.75); c.stroke();
      c.strokeStyle = "rgba(77,184,224,.6)"; c.beginPath(); c.moveTo(h * 0.55, h * 0.2); c.lineTo(h * 0.55, h * 0.6); c.stroke();
      face({ ex: 0.3, ey: -0.05, es: 0.18, my: 0.35, mw: 0.18 }); break;
    }
    case 3: { // Kaulquappe
      const w = Math.sin(T * 9 + ph) * r * 0.28;
      blob([() => { c.moveTo(-r * 0.55, -r * 0.4); c.quadraticCurveTo(-r * 1.25, -r * 0.3 + w, -r * 1.7, w * 1.5); c.quadraticCurveTo(-r * 1.25, r * 0.3 + w, -r * 0.55, r * 0.4); c.closePath(); }], K.d);
      blob([circle(0, 0, r)]);
      shine(); c.save(); c.translate(r * 0.12, 0); face({ ex: 0.33, ey: -0.12, es: 0.27, my: 0.38, mw: 0.2, cheek: "rgba(255,150,120,.35)" }); c.restore(); break;
    }
    case 4: { // Goldfisch
      const w = Math.sin(T * 7 + ph) * 0.12;
      blob([() => { c.moveTo(-r * 0.75, 0); c.lineTo(-r * 1.45, -r * (0.6 + w)); c.quadraticCurveTo(-r * 1.2, 0, -r * 1.45, r * (0.6 - w)); c.closePath(); },
        () => { c.moveTo(-r * 0.45, -r * 0.8); c.quadraticCurveTo(-r * 0.2, -r * 1.35, r * 0.35, -r * 0.88); c.closePath(); }], K.d);
      blob([circle(0, 0, r)]);
      c.strokeStyle = "rgba(255,240,200,.55)"; c.lineWidth = lw;
      for (const [x, y] of [[-0.45, 0.1], [-0.25, 0.45], [-0.55, -0.3]]) { c.beginPath(); c.arc(r * x, r * y, r * 0.14, -0.4 * Math.PI, 0.4 * Math.PI); c.stroke(); }
      shine(); c.save(); c.translate(r * 0.15, 0); face({ ex: 0.3, ey: -0.12, es: 0.22, my: 0.36, mw: 0.18 }); c.restore(); break;
    }
    case 5: { // Frosch
      blob([circle(0, r * 0.06, r * 0.96), circle(-r * 0.43, -r * 0.66, r * 0.32), circle(r * 0.43, -r * 0.66, r * 0.32)]);
      c.fillStyle = "rgba(230,255,200,.55)"; c.beginPath(); c.ellipse(0, r * 0.5, r * 0.58, r * 0.36, 0, 0, 7); c.fill();
      shine(-0.55, -0.15, 0.8);
      face({ ex: 0.43, ey: -0.66, es: 0.2, my: 0.12, mw: 0.42 }); break;
    }
    case 6: { // Qualle
      c.strokeStyle = K.d; c.lineWidth = lw * 1.5;
      for (let i = 0; i < 4; i++) {
        const x = r * (-0.5 + i / 3), w = Math.sin(T * 4 + i + ph) * r * 0.12;
        c.beginPath(); c.moveTo(x, r * 0.2); c.quadraticCurveTo(x + w * 2, r * 0.55, x - w, r * 0.95); c.stroke();
      }
      const dome = () => { c.arc(0, r * 0.12, r * 0.98, Math.PI, 0); for (let i = 0; i < 5; i++) { const x0 = r * (0.98 - i * 0.392); c.quadraticCurveTo(x0 - r * 0.196, r * 0.42, x0 - r * 0.392, r * 0.12); } c.closePath(); };
      const g = c.createRadialGradient(-r * 0.3, -r * 0.4, r * 0.1, 0, 0, r * 1.1); g.addColorStop(0, "rgba(255,225,245,.95)"); g.addColorStop(1, "rgba(240,120,200,.9)");
      blob([dome], g);
      c.fillStyle = "rgba(255,255,255,.35)"; for (const [x, y] of [[0.5, -0.35], [0.62, -0.05], [-0.62, -0.1]]) { c.beginPath(); c.arc(r * x, r * y, r * 0.07, 0, 7); c.fill(); }
      shine(-0.4, -0.55); face({ ex: 0.28, ey: -0.2, es: 0.18, my: 0.06, mw: 0.15 }); break;
    }
    case 7: { // Kugelfisch
      c.fillStyle = "#F2E6B0"; c.strokeStyle = MINK; c.lineWidth = lw;
      for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2 + 0.1; c.beginPath(); c.moveTo(Math.cos(a - 0.12) * r * 0.9, Math.sin(a - 0.12) * r * 0.9); c.lineTo(Math.cos(a) * r * 1.17, Math.sin(a) * r * 1.17); c.lineTo(Math.cos(a + 0.12) * r * 0.9, Math.sin(a + 0.12) * r * 0.9); c.closePath(); c.fill(); c.stroke(); }
      blob([circle(0, 0, r)]);
      c.fillStyle = "rgba(255,250,220,.7)"; c.beginPath(); c.ellipse(0, r * 0.45, r * 0.62, r * 0.38, 0, 0, 7); c.fill();
      c.fillStyle = "rgba(219,154,0,.5)"; for (const [x, y] of [[-0.5, -0.45], [0.05, -0.62], [0.55, -0.4]]) { c.beginPath(); c.arc(r * x, r * y, r * 0.07, 0, 7); c.fill(); }
      shine(-0.45, -0.3, 0.9); face({ ex: 0.32, ey: -0.15, es: 0.2, my: 0.32, mw: 0.2, mouth: "o", cheek: "rgba(255,120,90,.45)", cs: 1.4 }); break;
    }
    case 8: { // Krake
      const arms = [];
      for (let i = 0; i < 5; i++) { const x = r * (-0.68 + i * 0.34), w = Math.sin(T * 3 + i * 1.3 + ph) * 0.25; arms.push(ell(x, r * 0.66, r * 0.17, r * 0.34, (i - 2) * 0.28 + w)); }
      blob([...arms, ell(0, -r * 0.12, r * 0.95, r * 0.82)]);
      c.fillStyle = "rgba(255,210,200,.45)"; for (const [x, y, s] of [[-0.5, -0.45, 0.1], [0.45, -0.55, 0.13], [0.1, -0.75, 0.07], [0.62, -0.2, 0.07]]) { c.beginPath(); c.arc(r * x, r * y, r * s, 0, 7); c.fill(); }
      shine(-0.45, -0.55); face({ ex: 0.3, ey: -0.08, es: 0.18, my: 0.24, mw: 0.16 }); break;
    }
    case 9: { // Hai mit Sonnenbrille
      blob([() => { c.moveTo(-r * 0.3, -r * 0.82); c.quadraticCurveTo(r * 0.05, -r * 1.2, r * 0.18, -r * 1.38); c.quadraticCurveTo(r * 0.3, -r * 1.0, r * 0.5, -r * 0.72); c.closePath(); },
        () => { c.moveTo(-r * 0.9, r * 0.3); c.quadraticCurveTo(-r * 1.32, r * 0.55, -r * 1.25, r * 0.85); c.quadraticCurveTo(-r * 1.0, r * 0.7, -r * 0.7, r * 0.62); c.closePath(); }], K.d);
      blob([circle(0, 0, r)]);
      c.save(); c.beginPath(); c.arc(0, 0, r - lw * 0.5, 0, 7); c.clip(); c.fillStyle = "#F4F8FB"; c.beginPath(); c.ellipse(0, r * 0.82, r * 1.05, r * 0.6, 0, 0, 7); c.fill(); c.restore();
      c.strokeStyle = "rgba(19,48,77,.5)"; c.lineWidth = lw; for (const x of [-0.72, -0.6, -0.48]) { c.beginPath(); c.arc(r * (x - 0.3), 0, r * 0.32, -0.25, 0.25); c.stroke(); }
      shine(-0.35, -0.6); face({ ex: 0.3, ey: -0.12, es: 0.2, my: 0.36, mw: 0.36, glasses: true, mouth: "grin" }); break;
    }
    default: { // Mega-Wal
      blob([() => { c.moveTo(r * 0.55, r * 0.55); c.quadraticCurveTo(r * 1.15, r * 0.6, r * 1.1, r * 1.0); c.quadraticCurveTo(r * 0.8, r * 0.85, r * 0.45, r * 0.8); c.closePath(); }], K.d);
      blob([circle(0, 0, r)]);
      c.save(); c.beginPath(); c.arc(0, 0, r - lw * 0.5, 0, 7); c.clip();
      c.fillStyle = "#CFE4FF"; c.beginPath(); c.ellipse(0, r * 0.85, r * 1.1, r * 0.55, 0, 0, 7); c.fill();
      c.strokeStyle = "rgba(29,77,174,.35)"; c.lineWidth = lw; for (const y of [0.45, 0.6, 0.75]) { c.beginPath(); c.moveTo(-r * 0.6, r * y); c.quadraticCurveTo(0, r * (y + 0.12), r * 0.6, r * y); c.stroke(); }
      c.restore();
      // Fontäne
      c.fillStyle = "#9FE0FF"; c.strokeStyle = MINK; c.lineWidth = lw * 0.8;
      for (let i = 0; i < 3; i++) { const k = (T * 1.6 + i / 3 + ph) % 1, x = (i - 1) * r * 0.28 * (0.4 + k), y = -r * (1.05 + k * 0.45), s = r * 0.1 * (1 - k * 0.5); c.globalAlpha = 1 - k * 0.6; c.beginPath(); c.arc(x, y, s, 0, 7); c.fill(); c.stroke(); }
      c.globalAlpha = 1;
      // Krone
      c.fillStyle = "#FFD43B"; c.beginPath(); const cx = -r * 0.42, cy = -r * 0.88, cw = r * 0.42;
      c.moveTo(cx - cw / 2, cy); c.lineTo(cx - cw / 2, cy - cw * 0.55); c.lineTo(cx - cw / 4, cy - cw * 0.28); c.lineTo(cx, cy - cw * 0.65); c.lineTo(cx + cw / 4, cy - cw * 0.28); c.lineTo(cx + cw / 2, cy - cw * 0.55); c.lineTo(cx + cw / 2, cy); c.closePath();
      c.save(); c.translate(cx, cy); c.rotate(-0.35); c.translate(-cx, -cy); c.fill(); c.lineWidth = lw; c.stroke(); c.restore();
      shine(-0.5, -0.45); face({ ex: 0.32, ey: -0.12, es: 0.17, my: 0.22, mw: 0.3 });
    }
  }
}
function mgFace(c, r, lw, o, f) {
  const ex = r * f.ex, ey = r * f.ey, es = r * f.es, mood = o.mood, look = o.look || [0, 0];
  c.strokeStyle = MINK; c.lineWidth = lw * 1.1; c.lineCap = "round";
  // Wangen
  c.fillStyle = f.cheek || "rgba(255,105,140,.35)";
  for (const s of [-1, 1]) { c.beginPath(); c.ellipse(s * (ex + es * 0.95), ey + es * 1.3, es * 0.55 * (f.cs || 1), es * 0.32 * (f.cs || 1), 0, 0, 7); c.fill(); }
  if (f.glasses && mood !== "squish") {
    c.fillStyle = "#0E1B2A";
    for (const s of [-1, 1]) { c.beginPath(); c.ellipse(s * ex, ey, es * 1.35, es * 0.9, 0, 0, 7); c.fill(); }
    c.lineWidth = lw * 1.3; c.beginPath(); c.moveTo(-ex + es, ey - es * 0.3); c.lineTo(ex - es, ey - es * 0.3); c.stroke();
    c.strokeStyle = "rgba(255,255,255,.75)"; c.lineWidth = lw * 0.9;
    for (const s of [-1, 1]) { c.beginPath(); c.moveTo(s * ex - es * 0.7, ey - es * 0.2); c.lineTo(s * ex - es * 0.2, ey - es * 0.55); c.stroke(); }
    c.strokeStyle = MINK; c.lineWidth = lw * 1.1;
  } else if (mood === "happy") {
    for (const s of [-1, 1]) { c.beginPath(); c.arc(s * ex, ey + es * 0.35, es * 0.7, 1.15 * Math.PI, 1.85 * Math.PI); c.stroke(); }
  } else if (mood === "squish") {
    for (const s of [-1, 1]) { c.beginPath(); c.moveTo(s * ex - s * es * 0.6, ey - es * 0.55); c.lineTo(s * ex + s * es * 0.45, ey); c.lineTo(s * ex - s * es * 0.6, ey + es * 0.55); c.stroke(); }
  } else if (o.blink) {
    for (const s of [-1, 1]) { c.beginPath(); c.moveTo(s * ex - es * 0.7, ey); c.lineTo(s * ex + es * 0.7, ey); c.stroke(); }
  } else {
    const big = mood === "scared" ? 1.12 : 1;
    for (const s of [-1, 1]) {
      c.fillStyle = "#fff"; c.beginPath(); c.arc(s * ex, ey, es * big, 0, 7); c.fill(); c.stroke();
      const pr = es * (mood === "scared" ? 0.3 : 0.56), px = s * ex + look[0] * es * 0.38, py = ey + look[1] * es * 0.38;
      c.fillStyle = MINK; c.beginPath(); c.arc(px, py, pr, 0, 7); c.fill();
      c.fillStyle = "#fff"; c.beginPath(); c.arc(px - pr * 0.35, py - pr * 0.38, pr * 0.36, 0, 7); c.fill();
    }
  }
  // Mund
  const my = r * f.my, mw = r * f.mw;
  c.strokeStyle = MINK; c.lineWidth = lw * 1.1;
  if (mood === "scared" || (f.mouth === "o" && mood !== "happy")) {
    c.fillStyle = "#7A1F3D"; c.beginPath(); c.ellipse(0, my, mw * 0.42, mw * (mood === "scared" ? 0.62 : 0.5), 0, 0, 7); c.fill(); c.stroke();
  } else if (f.mouth === "grin" || mood === "happy" || mood === "squish") {
    c.fillStyle = f.mouth === "grin" && mood === "norm" ? "#fff" : "#7A1F3D";
    c.beginPath(); c.moveTo(-mw, my - mw * 0.15); c.quadraticCurveTo(0, my + mw * 1.1, mw, my - mw * 0.25); c.closePath(); c.fill(); c.stroke();
    if (f.mouth === "grin" && mood === "norm") { c.lineWidth = lw * 0.8; for (const x of [-0.45, 0, 0.45]) { c.beginPath(); c.moveTo(mw * x, my - mw * 0.2); c.lineTo(mw * x, my + mw * 0.28); c.stroke(); } }
  } else {
    c.beginPath(); c.arc(0, my - mw * 0.55, mw, 0.22 * Math.PI, 0.78 * Math.PI); c.stroke();
  }
  // Schweißtropfen
  if (mood === "scared") {
    c.fillStyle = "#9FE6FF"; c.lineWidth = lw * 0.8; const sx = ex + es * 1.5, sy = ey - es * 1.1, sr = es * 0.4;
    c.beginPath(); c.arc(sx, sy, sr, 0.15 * Math.PI, 0.85 * Math.PI); c.lineTo(sx, sy - sr * 2); c.closePath(); c.fill(); c.stroke();
  }
}
