"use strict";
/* ---------------- Musik ----------------
   Eigene Hintergrundmusik für Aqua Map. Sie entsteht live im Browser aus Klangbausteinen
   (keine Dateien, keine fremden Songs) und läuft nur, wenn man sie einschaltet.
   Drei Sender: Chill (Lo-fi), Sonne (fröhlich), Tiefsee (ruhig). */
const MUSIC_KEY = "aqua-music";
let _actx = null;
function audioCtx() {
  if (!_actx) { try { _actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { _actx = null; } }
  if (_actx && _actx.state === "suspended") { try { const p = _actx.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* egal */ } }
  return _actx;
}
const midiHz = (n) => 440 * Math.pow(2, (n - 69) / 12);
function musicRng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// Swing: Achtel auf der unbetonten Zählzeit kommen etwas später
const swingAt = (x, s) => { const f = x % 1; return Math.floor(x) + (Math.abs(f - 0.5) < 1e-6 ? s : f); };

const MUSIC_ST = {
  chill: {
    bpm: 78, swing: 0.6, gain: 1,
    // ii–V–I–vi in F mit Jazz-Akkorden: [Bass, E-Piano-Töne]
    chords: [[43, [58, 62, 65, 69]], [48, [58, 64, 69, 74]], [41, [57, 64, 67, 72]], [50, [60, 64, 65, 69]],
      [46, [57, 62, 65, 72]], [45, [55, 60, 64, 71]], [43, [58, 62, 65, 69]], [48, [58, 65, 67, 74]]],
    scale: [65, 67, 69, 72, 74, 77, 79, 81, 84],
    buses: (M) => ({ ep: M.bus(1.0, 0.26, 0, 3600), bass: M.bus(0.42, 0, 0, 650), drum: M.bus(0.6, 0.05, 0, 3800), lead: M.bus(0.6, 0.38, 0.3, 4800), fx: M.bus(0.4, 0.75, 0.25) }),
    crackle: 0.045,
    bar(M, i, t0, b) {
      const B = M.B, [bn, ch] = this.chords[i % 8], at = (x) => t0 + swingAt(x, this.swing) * b;
      ch.forEach((n, k) => M.ep(B.ep, t0 + k * 0.014, n, b * 1.8, 0.6));
      ch.forEach((n, k) => M.ep(B.ep, at(2.5) + k * 0.01, n, b * 1.1, 0.33));
      if (i % 2) ch.slice(2).forEach((n) => M.ep(B.ep, at(3.5), n, b * 0.45, 0.22));
      M.bass(B.bass, t0, bn, b * 1.6, 0.9); M.bass(B.bass, at(2.5), bn, b * 0.4, 0.55); M.bass(B.bass, t0 + 3 * b, bn + 7, b * 0.8, 0.6);
      if (i >= 2) {
        M.kick(B.drum, t0, 0.9); M.kick(B.drum, at(2.5), 0.75); if (i % 2) M.kick(B.drum, at(1.5) + b * 0.25, 0.45);
        M.snare(B.drum, t0 + b, 0.7); M.snare(B.drum, t0 + 3 * b, 0.75);
        for (let k = 0; k < 8; k++) M.hat(B.drum, at(k / 2), k % 2 ? 0.28 : 0.45, false);
      }
      if (i >= 4 && M.rnd() < 0.7) {
        const R = [[0, 0.5, 1.5], [2, 2.5, 3], [0.5, 1, 2.5, 3.5], [1, 1.5, 3], [0, 1, 1.5, 2.5]][Math.floor(M.rnd() * 5)];
        let j = 2 + Math.floor(M.rnd() * 4);
        for (const x of R) { j = Math.max(0, Math.min(this.scale.length - 1, j + Math.floor(M.rnd() * 5) - 2)); M.pluck(B.lead, at(x), this.scale[j], b * 0.9, 0.55); }
      }
      if (M.rnd() < 0.4) M.plip(B.fx, t0 + M.rnd() * 4 * b, 0.5);
    }
  },
  sonne: {
    bpm: 104, swing: 0.5, gain: 1.05,
    // vi–IV–I–V in G
    chords: [[40, [64, 67, 71, 74]], [48, [64, 67, 71, 72]], [43, [62, 67, 71, 74]], [50, [62, 66, 69, 74]],
      [40, [64, 67, 71, 74]], [48, [64, 67, 71, 72]], [43, [62, 67, 71, 74]], [42, [62, 66, 69, 74]]],
    scale: [74, 76, 79, 81, 83, 86, 88],
    buses: (M) => ({ mar: M.bus(0.85, 0.22, 0.12, 6000), stab: M.bus(0.5, 0.2, 0, 2600), bass: M.bus(0.4, 0, 0, 700), drum: M.bus(0.55, 0.05, 0, 9000), lead: M.bus(0.55, 0.35, 0.35, 6000), fx: M.bus(0.4, 0.7, 0.2) }),
    crackle: 0,
    bar(M, i, t0, b) {
      const B = M.B, [bn, ch] = this.chords[i % 8];
      const arp = [0, 2, 1, 3, 2, 1];
      [0, 0.75, 1.5, 2, 2.75, 3.5].forEach((x, k) => M.pluck(B.mar, t0 + x * b, ch[arp[k]] + 12, b * 0.7, 0.5));
      for (const x of [0.5, 1.5, 2.5, 3.5]) M.stab(B.stab, t0 + x * b, ch, b * 0.28, 0.5);
      [[0, 0], [0.75, 0], [1.5, 12], [2, 0], [2.75, 0], [3.5, 12]].forEach(([x, o]) => M.bass(B.bass, t0 + x * b, bn + o, b * 0.4, 0.8));
      if (i >= 1) {
        for (let k = 0; k < 4; k++) M.kick(B.drum, t0 + k * b, 0.7);
        M.clap(B.drum, t0 + b, 0.55); M.clap(B.drum, t0 + 3 * b, 0.55);
        for (let k = 0; k < 16; k++) M.shaker(B.drum, t0 + k * b / 4, k % 2 ? 0.35 : 0.6);
        for (const x of [0.5, 1.5, 2.5, 3.5]) M.hat(B.drum, t0 + x * b, 0.3, true);
      }
      if (i % 16 >= 4 && i % 16 < 12 && M.rnd() < 0.8) {
        const R = [[0, 1, 1.5, 2.5], [0.5, 1.5, 2, 3], [0, 0.75, 1.5, 3]][Math.floor(M.rnd() * 3)];
        let j = 1 + Math.floor(M.rnd() * 3);
        R.forEach((x, k) => { j = Math.max(0, Math.min(this.scale.length - 1, j + Math.floor(M.rnd() * 3) - 1)); M.lead(B.lead, t0 + x * b, this.scale[j], (k === R.length - 1 ? 1 : 0.45) * b, 0.5); });
      }
      if (M.rnd() < 0.3) M.plip(B.fx, t0 + M.rnd() * 4 * b, 0.45);
    }
  },
  tiefsee: {
    bpm: 64, swing: 0.5, gain: 1.4,
    // ruhige Flächen in D, jeder Akkord zwei Takte
    chords: [[38, [62, 66, 69, 73, 76]], [35, [62, 66, 69, 71, 76]], [43, [59, 62, 66, 69, 74]], [45, [61, 64, 66, 69, 71]]],
    scale: [74, 76, 78, 81, 83, 86, 88, 90],
    buses: (M) => ({ pad: M.bus(0.9, 0.6, 0, 2600), bell: M.bus(0.75, 0.7, 0.35), bass: M.bus(0.22, 0.1, 0, 300), fx: M.bus(0.45, 0.8, 0.3) }),
    crackle: 0,
    bar(M, i, t0, b) {
      const B = M.B, [bn, ch] = this.chords[Math.floor(i / 2) % 4], bar = 4 * b;
      if (i % 2 === 0) { M.pad(B.pad, t0, ch, bar * 2, 0.55); M.bass(B.bass, t0, bn, bar * 1.9, 0.7); }
      const n = 1 + Math.floor(M.rnd() * 3);
      for (let k = 0; k < n; k++) M.bell(B.bell, t0 + Math.floor(M.rnd() * 8) * b / 2, this.scale[Math.floor(M.rnd() * this.scale.length)], 0.4 + M.rnd() * 0.3);
      if (M.rnd() < 0.3) { const s = t0 + M.rnd() * 2 * b; for (let k = 0; k < 5; k++) M.plip(B.fx, s + k * 0.09, 0.3, 700 + k * 160); }
    }
  }
};
const MUSIC_NAMES = () => ({ chill: t("Chill"), sonne: t("Sonne"), tiefsee: t("Tiefsee") });

const Music = {
  c: null, playing: false, timer: null, bar: 0, nextBar: 0, B: null, track: null, rnd: Math.random, crk: null, resume: false,
  settings() {
    const s = store.get(MUSIC_KEY, null) || {};
    return { on: !!s.on, station: MUSIC_ST[s.station] ? s.station : "chill", vol: typeof s.vol === "number" && isFinite(s.vol) ? Math.min(1, Math.max(0, s.vol)) : 0.7 };
  },
  save(p) { store.set(MUSIC_KEY, Object.assign(this.settings(), p)); },
  build() {
    const c = audioCtx(); if (!c) return false;
    if (this.c === c && this.master) return true;
    this.c = c;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 4; comp.attack.value = 0.01; comp.release.value = 0.25;
    comp.connect(c.destination);
    const hp = c.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 32; hp.connect(comp);
    this.master = c.createGain(); this.master.gain.value = 0; this.master.connect(hp);
    this.dry = c.createGain(); this.dry.connect(this.master);
    // Hall aus einer selbst berechneten Raumantwort
    this.verb = c.createConvolver(); this.verb.buffer = this.ir(c, 2.8);
    const vg = c.createGain(); vg.gain.value = 0.8; this.verb.connect(vg).connect(this.master);
    // Echo
    this.dly = c.createDelay(1.5); const fb = c.createGain(), dl = c.createBiquadFilter();
    fb.gain.value = 0.34; dl.type = "lowpass"; dl.frequency.value = 2600;
    this.dly.connect(dl); dl.connect(fb); fb.connect(this.dly); dl.connect(this.master);
    const len = c.sampleRate, nb = c.createBuffer(1, len, c.sampleRate), d = nb.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noise = nb;
    return true;
  },
  ir(c, sec) {
    const n = Math.floor(c.sampleRate * sec), b = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch); let y = 0;
      for (let i = 0; i < n; i++) { const k = i / n; y = y * (0.35 + 0.5 * k) + (Math.random() * 2 - 1) * (0.65 - 0.5 * k); d[i] = y * Math.pow(1 - k, 2.4) * (i < 200 ? i / 200 : 1); }
    }
    return b;
  },
  // Kanal mit Lautstärke, Hall- und Echo-Anteil und Tiefpass
  bus(gain, rev, echo, lpf) {
    const c = this.c, i = c.createGain(); i.gain.value = gain;
    let o = i; if (lpf) { const f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = lpf; i.connect(f); o = f; }
    o.connect(this.dry);
    if (rev) { const r = c.createGain(); r.gain.value = rev; o.connect(r); r.connect(this.verb); }
    if (echo) { const e = c.createGain(); e.gain.value = echo; o.connect(e); e.connect(this.dly); }
    this.nodes.push(i); return i;
  },
  env(g, t, peak, a, dur, rel) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.setTargetAtTime(0.0001, t + a, dur); if (rel != null) g.gain.setTargetAtTime(0.0001, rel, 0.06); },
  osc(type, f, t, end, out) { const o = this.c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.connect(out); o.start(t); o.stop(end); return o; },
  // E-Piano (FM): weicher Ton mit kurzem Anschlag
  ep(bus, t, n, dur, v) {
    const c = this.c, f = midiHz(n), g = c.createGain(), mg = c.createGain();
    this.env(g, t, 0.13 * v, 0.006, dur * 0.5, t + dur);
    const car = this.osc("sine", f, t, t + dur + 0.5, g), mod = this.osc("sine", f, t, t + dur + 0.5, mg);
    mg.gain.setValueAtTime(f * 1.5 * v, t); mg.gain.setTargetAtTime(f * 0.12, t, 0.25); mg.connect(car.frequency);
    const tg = c.createGain(); tg.gain.setValueAtTime(0.03 * v, t); tg.gain.setTargetAtTime(0.0001, t, 0.03); this.osc("sine", f * 4, t, t + 0.3, tg); tg.connect(bus);
    g.connect(bus); void mod;
  },
  pad(bus, t, notes, dur, v) {
    const c = this.c, f = c.createBiquadFilter(), g = c.createGain();
    f.type = "lowpass"; f.frequency.value = 1500; f.Q.value = 0.4; f.connect(g); g.connect(bus);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.05 * v, t + 1.6); g.gain.setValueAtTime(0.05 * v, t + dur - 0.2); g.gain.linearRampToValueAtTime(0.0001, t + dur + 1.4);
    for (const n of notes) for (const dt of [-7, 7]) { const o = this.osc("sawtooth", midiHz(n), t, t + dur + 1.5, f); o.detune.value = dt; }
  },
  stab(bus, t, notes, dur, v) {
    const c = this.c, f = c.createBiquadFilter(), g = c.createGain();
    f.type = "lowpass"; f.frequency.setValueAtTime(3000, t); f.frequency.exponentialRampToValueAtTime(700, t + dur); f.connect(g); g.connect(bus);
    this.env(g, t, 0.045 * v, 0.004, dur * 0.4, t + dur);
    for (const n of notes) this.osc("sawtooth", midiHz(n), t, t + dur + 0.3, f);
  },
  bass(bus, t, n, dur, v) {
    const c = this.c, g = c.createGain(), f = midiHz(n);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.32 * v, t + 0.012); g.gain.setTargetAtTime(0.2 * v, t + 0.02, 0.2); g.gain.setTargetAtTime(0.0001, t + dur, 0.05);
    this.osc("sine", f, t, t + dur + 0.4, g);
    const h = c.createGain(); h.gain.value = 0.5; h.connect(g); this.osc("triangle", f * 2, t, t + dur + 0.4, h);
    g.connect(bus);
  },
  pluck(bus, t, n, dur, v) {
    const c = this.c, g = c.createGain(), f = midiHz(n);
    this.env(g, t, 0.12 * v, 0.003, Math.min(0.35, dur * 0.35));
    this.osc("sine", f, t, t + dur + 0.6, g);
    const k = c.createGain(); k.gain.setValueAtTime(0.05 * v, t); k.gain.setTargetAtTime(0.0001, t, 0.015); this.osc("sine", f * 4, t, t + 0.15, k); k.connect(bus);
    g.connect(bus);
  },
  lead(bus, t, n, dur, v) {
    const c = this.c, g = c.createGain(), f = midiHz(n);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.09 * v, t + 0.04); g.gain.setValueAtTime(0.09 * v, t + dur); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.12);
    const o = this.osc("sine", f, t, t + dur + 0.2, g);
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 5.5; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * 0.007, t + 0.25);
    lfo.connect(lg).connect(o.frequency); lfo.start(t); lfo.stop(t + dur + 0.2);
    this.noiseHit(g, t, 0.05, 2500, 0.03 * v, "bandpass", 1);
    g.connect(bus);
  },
  bell(bus, t, n, v) {
    const c = this.c, g = c.createGain(), f = midiHz(n);
    this.env(g, t, 0.07 * v, 0.004, 0.9);
    this.osc("sine", f, t, t + 4, g);
    const h = c.createGain(); h.gain.setValueAtTime(0.35, t); h.gain.setTargetAtTime(0.0001, t, 0.3); h.connect(g); this.osc("sine", f * 2.76, t, t + 2, h);
    g.connect(bus);
  },
  noiseHit(out, t, dur, freq, vol, type = "bandpass", q = 1) {
    const c = this.c, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(out); s.start(t, Math.random() * 0.8); s.stop(t + dur + 0.02);
  },
  kick(bus, t, v) {
    const c = this.c, g = c.createGain(), o = c.createOscillator();
    o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(46, t + 0.11);
    g.gain.setValueAtTime(0.55 * v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
    o.connect(g).connect(bus); o.start(t); o.stop(t + 0.36);
  },
  snare(bus, t, v) {
    this.noiseHit(bus, t, 0.17, 1900, 0.22 * v, "bandpass", 0.8);
    const g = this.c.createGain(); g.gain.setValueAtTime(0.14 * v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09); this.osc("sine", 190, t, t + 0.1, g); g.connect(bus);
  },
  clap(bus, t, v) { for (const d of [0, 0.011, 0.022]) this.noiseHit(bus, t + d, d === 0.022 ? 0.16 : 0.02, 1500, 0.18 * v, "bandpass", 1.2); },
  hat(bus, t, v, open) { this.noiseHit(bus, t, open ? 0.2 : 0.035, 8000, 0.07 * v, "highpass", 0.7); },
  shaker(bus, t, v) { this.noiseHit(bus, t, 0.05, 6000, 0.05 * v, "bandpass", 1.4); },
  // Wassertropfen: kurzer Ton mit steigender Höhe
  plip(bus, t, v, base) {
    const c = this.c, g = c.createGain(), o = c.createOscillator(), f = base || 800 + this.rnd() * 900;
    o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 2.3, t + 0.06);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.12 * v, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    o.connect(g).connect(bus); o.start(t); o.stop(t + 0.14);
  },
  // Knistern wie bei einer Schallplatte (nur beim Chill-Sender)
  crackleOn(level) {
    const c = this.c, n = c.sampleRate * 3, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() < 0.00035 ? (Math.random() * 2 - 1) * 0.9 : 0) + (Math.random() * 2 - 1) * 0.006;
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = b; s.loop = true; f.type = "lowpass"; f.frequency.value = 5000; g.gain.value = level;
    s.connect(f).connect(g).connect(this.master); s.start(); this.crk = s;
  },
  tick() {
    const c = this.c; if (!this.playing || !c) return;
    const b = 60 / this.track.bpm;
    if (this.nextBar < c.currentTime) this.nextBar = c.currentTime + 0.05;
    while (this.nextBar < c.currentTime + 0.4) { try { this.track.bar(this, this.bar, this.nextBar, b); } catch (e) { /* ein Takt fällt aus */ } this.nextBar += 4 * b; this.bar++; }
  },
  start() {
    if (this.playing) return;
    if (!this.build()) { toast(t("Musik geht auf diesem Gerät leider nicht.")); return; }
    const s = this.settings(), c = this.c;
    this.track = MUSIC_ST[s.station]; this.nodes = []; this.B = this.track.buses(this);
    this.dly.delayTime.value = (60 / this.track.bpm) * 0.75;
    this.rnd = musicRng((Math.random() * 1e9) | 0);
    this.bar = 0; this.nextBar = c.currentTime + 0.15; this.playing = true;
    if (this.track.crackle) this.crackleOn(this.track.crackle);
    const g = this.master.gain; g.cancelScheduledValues(c.currentTime); g.setValueAtTime(Math.max(0.0001, g.value), c.currentTime); g.linearRampToValueAtTime(this.level(s.vol), c.currentTime + 1.2);
    clearInterval(this.timer); this.timer = setInterval(() => this.tick(), 90); this.tick();
    musicUI();
  },
  stop(fade = 0.5) {
    if (!this.playing) { musicUI(); return; }
    this.playing = false; clearInterval(this.timer); this.timer = null;
    const c = this.c, g = this.master.gain, old = this.nodes, crk = this.crk; this.crk = null;
    g.cancelScheduledValues(c.currentTime); g.setValueAtTime(g.value, c.currentTime); g.linearRampToValueAtTime(0, c.currentTime + fade);
    setTimeout(() => { if (crk) { try { crk.stop(); } catch (e) { /* schon aus */ } } for (const n of old) { try { n.disconnect(); } catch (e) { /* egal */ } } }, (fade + 0.6) * 1000);
    musicUI();
  },
  level(v) { return 0.85 * v * ((this.track && this.track.gain) || 1); },
  toggle() {
    if (this.playing) { this.save({ on: false }); this.stop(); return; }
    this.save({ on: true }); this.start();
    if (this.playing && !store.get("aqua-music-hint", false)) { store.set("aqua-music-hint", true); toast(t("Musik an. Sender und Lautstärke findest du unter Profil, Einstellungen.")); }
  },
  setStation(k) {
    if (!MUSIC_ST[k]) return; this.save({ station: k });
    if (this.playing) { this.stop(0.35); setTimeout(() => { if (this.settings().on) this.start(); }, 420); }
  },
  setVol(v) {
    this.save({ vol: v });
    if (this.playing && this.c) { const g = this.master.gain; g.cancelScheduledValues(this.c.currentTime); g.setTargetAtTime(this.level(v), this.c.currentTime, 0.05); }
  }
};

const musicNote = `<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18.5V6.2l10-2.2v12.3" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="6.6" cy="18.6" r="2.6" fill="currentColor"/><circle cx="16.6" cy="16.4" r="2.6" fill="currentColor"/></svg>`;
const musicBars = `<span class="mbars" aria-hidden="true"><i></i><i></i><i></i><i></i></span>`;
function musicBtnHTML(cls) { return `<button type="button" class="${cls} musicbtn" data-music aria-pressed="false" aria-label="${esc(t("Musik"))}" title="${esc(t("Musik"))}">${musicNote}</button>`; }
function musicUI() {
  const on = Music.playing;
  document.querySelectorAll("[data-music]").forEach((b) => {
    b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on));
    b.innerHTML = on ? musicBars : musicNote;
    b.setAttribute("aria-label", on ? t("Musik ausschalten") : t("Musik einschalten"));
    b.title = on ? t("Musik ausschalten") : t("Musik einschalten");
  });
  const sw = document.getElementById("smusic"); if (sw) sw.checked = Music.settings().on;
}
function musicHeads() {
  document.querySelectorAll(".page-head").forEach((h) => {
    if (h.querySelector("[data-music]") || h.closest("#page-admin")) return;
    if (h.classList.contains("head-row")) { h.insertAdjacentHTML("beforeend", musicBtnHTML("icon-btn")); const g = h.querySelector(".gear"); if (g) h.insertBefore(h.lastElementChild, g); }
    else { h.classList.add("has-music"); h.insertAdjacentHTML("afterbegin", musicBtnHTML("icon-btn head-music")); }
  });
  musicUI();
}
// Einstellungen: Karte im Profil
function musicSettingsHTML() {
  const s = Music.settings(), N = MUSIC_NAMES();
  return `<section class="card"><h3 class="card-t">${esc(t("Musik"))}</h3>
    <label class="switch"><input type="checkbox" id="smusic" ${s.on ? "checked" : ""}><span>${esc(t("Hintergrundmusik"))}</span></label>
    <div class="seg" role="radiogroup" aria-label="${esc(t("Sender"))}">${Object.keys(MUSIC_ST).map((k) => `<label><input type="radio" name="sstation" value="${k}" ${k === s.station ? "checked" : ""}><span>${esc(N[k])}</span></label>`).join("")}</div>
    <label class="mvol"><span>${esc(t("Lautstärke"))}</span><input type="range" id="smvol" min="0" max="100" step="5" value="${Math.round(s.vol * 100)}"></label>
    <p class="fine">${esc(t("Die Musik ist eigens für Aqua Map gemacht und entsteht live auf deinem Gerät. Auf dem iPhone hörst du sie nur, wenn der Stummschalter aus ist."))}</p>
  </section>`;
}
function musicSettingsBind() {
  const sw = document.getElementById("smusic"); if (!sw) return;
  sw.onchange = () => { if (sw.checked !== Music.playing) Music.toggle(); else Music.save({ on: sw.checked }); };
  document.querySelectorAll('input[name="sstation"]').forEach((r) => { r.onchange = () => { Music.setStation(r.value); if (!Music.playing && !Music.settings().on) { Music.save({ on: true }); Music.start(); } }; });
  const v = document.getElementById("smvol"); v.oninput = () => Music.setVol(v.value / 100);
}

document.addEventListener("click", (e) => { const b = e.target.closest("[data-music]"); if (b) { e.preventDefault(); Music.toggle(); } });
// War die Musik an, startet sie bei der ersten Berührung wieder (Browser erlauben vorher keinen Ton)
const musicKick = () => { if (Music.settings().on && !Music.playing) Music.start(); };
document.addEventListener("pointerdown", (e) => { if (!e.target.closest("[data-music]")) musicKick(); }, { once: true, capture: true });
document.addEventListener("keydown", musicKick, { once: true, capture: true });
document.addEventListener("visibilitychange", () => {
  if (document.hidden) { if (Music.playing) { Music.resume = true; Music.stop(0.15); } }
  else if (Music.resume) { Music.resume = false; if (Music.settings().on) Music.start(); }
});
