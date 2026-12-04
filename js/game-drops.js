"use strict";
/* ---------------- Spiel: Gluck-Gluck! ----------------
   Geschicklichkeitsspiel ohne Rätsel: Die Flasche fängt Regentropfen und weicht Müll aus.
   Gezeichnet auf einem Canvas, gesteuert mit dem Finger, der Maus oder den Pfeiltasten. */
const DROPS_ROUND_MAX = 25;   // höchstens so viele App-Punkte pro Runde
const DROPS_DAILY_MAX = 60;   // und pro Tag, damit das Gewinnspiel fair bleibt
const SOUND_KEY = "aqua-sound";
const DROP_KINDS = {
  drop: { w: 30, weight: 62, good: true, pts: 1 },
  gold: { w: 34, weight: 6, good: true, pts: 5 },
  duck: { w: 42, weight: 3, good: true, pts: 10, emoji: "🦆" },
  ice: { w: 34, weight: 5, ice: true },
  sock: { w: 40, weight: 8, bad: true, emoji: "🧦" },
  can: { w: 38, weight: 7, bad: true, emoji: "🥫" },
  banana: { w: 40, weight: 6, bad: true, emoji: "🍌" },
  boot: { w: 40, weight: 4, bad: true, emoji: "🥾" }
};
const BAD_SAY = { sock: () => t("Igitt, eine Socke!"), can: () => t("Bäh, eine Dose!"), banana: () => t("Bananenschale? Echt jetzt?"), boot: () => t("Ein alter Stiefel!") };
const BAD_END = {
  sock: () => t("Deine Flasche hat eine Socke verschluckt."),
  can: () => t("Zu viel Blech im Wasser."),
  banana: () => t("Ausgerutscht auf der Bananenschale."),
  boot: () => t("Der Stiefel war zu groß für deine Flasche.")
};

/* Töne: winzige Synthesizer-Geräusche, nur nach dem Antippen von „Los“ */
const sfx = {
  ctx: null,
  on: () => store.get(SOUND_KEY, true) !== false,
  init() { if (!this.ctx) { try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { this.ctx = null; } } if (this.ctx && this.ctx.state === "suspended") this.ctx.resume(); },
  tone(type, f1, f2, dur, vol = 0.18, delay = 0) {
    if (!this.on() || !this.ctx) return;
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(), t0 = c.currentTime + delay;
    o.type = type; o.frequency.setValueAtTime(f1, t0); o.frequency.exponentialRampToValueAtTime(Math.max(30, f2), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(c.destination); o.start(t0); o.stop(t0 + dur + 0.02);
  },
  plop() { this.tone("sine", 520 + Math.random() * 160, 1100, 0.09, 0.16); },
  gold() { [0, 0.07, 0.14].forEach((d, i) => this.tone("triangle", 880 * (1 + i * 0.26), 1400 * (1 + i * 0.26), 0.12, 0.12, d)); },
  quack() { this.tone("sawtooth", 420, 260, 0.11, 0.1); this.tone("sawtooth", 400, 230, 0.13, 0.09, 0.13); },
  bonk() { this.tone("square", 180, 60, 0.22, 0.12); },
  gulp() { [0, 0.11, 0.22].forEach((d) => this.tone("sine", 300, 140, 0.09, 0.2, d)); this.tone("triangle", 160, 90, 0.18, 0.12, 0.38); },
  brr() { this.tone("triangle", 1300, 700, 0.3, 0.06); }
};

let drops = null; // Laufender Spielstand

function renderDrops() {
  const best = (profile.arcade && profile.arcade.best) || 0;
  $("#games-body").innerHTML = `${gameBack()}
    <div class="drops-head"><h3 class="g-title">${esc(t("Gluck-Gluck!"))}</h3>
      <button type="button" class="icon-btn" id="dsound" aria-pressed="${sfx.on()}" aria-label="${esc(t("Ton"))}">${soundIcon(sfx.on())}</button></div>
    <div class="drops-wrap" id="dwrap">
      <canvas id="dcanvas" role="img" aria-label="${esc(t("Spielfeld: Fang die Tropfen mit der Flasche."))}"></canvas>
      <div class="drops-over" id="dover"></div>
      <p class="sr-only" id="dlive" aria-live="polite"></p>
    </div>
    <p class="fine">${esc(t("Zieh mit dem Finger oder der Maus, um die Flasche zu bewegen. Mit den Pfeiltasten geht es auch."))}</p>`;
  $("#dsound").onclick = (e) => { const on = !sfx.on(); store.set(SOUND_KEY, on); e.currentTarget.setAttribute("aria-pressed", String(on)); e.currentTarget.innerHTML = soundIcon(on); if (on) { sfx.init(); sfx.plop(); } };
  setupDrops();
  showDropsStart(best);
}
const soundIcon = (on) => `<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor"/>${on
  ? '<path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'
  : '<path d="m16 9.5 5 5m0-5-5 5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'}</svg>`;

function legendHTML() {
  const chip = (icon, label) => `<li><span class="dl-ic">${icon}</span><span>${esc(label)}</span></li>`;
  const dropIc = (fill) => `<svg width="20" height="24" viewBox="0 0 20 24" aria-hidden="true"><path d="M10 1C7 6 2 11 2 15.5a8 8 0 0 0 16 0C18 11 13 6 10 1z" fill="${fill}"/></svg>`;
  return `<ul class="drops-legend">
    ${chip(dropIc("#00A3E0"), t("Tropfen: 1 Punkt"))}
    ${chip(dropIc("#F5B700"), t("Goldtropfen: 5 Punkte"))}
    ${chip("🦆", t("Ente: 10 Punkte"))}
    ${chip(`<svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><rect x="2" y="2" width="16" height="16" rx="4" fill="#BFE6F6" stroke="#7CC8E8" stroke-width="2"/></svg>`, t("Eiswürfel: Hirnfrost!"))}
    ${chip("🧦🥫🍌", t("Müll: kostet ein Herz"))}
  </ul>`;
}
function showDropsStart(best) {
  const o = $("#dover"); o.hidden = false;
  o.innerHTML = `<div class="dover-card"><p class="dover-t">${esc(t("Fang die Tropfen!"))}</p>
    <p>${esc(t("Deine Flasche hat Durst. Fang Regentropfen, aber lass den Müll fallen. Du hast drei Herzen."))}</p>
    ${legendHTML()}
    ${best ? `<p class="fine">${esc(t("Dein Rekord: {n}", { n: num(best) }))}</p>` : ""}
    <button type="button" class="act primary wide" id="dgo">${esc(t("Los geht's!"))}</button></div>`;
  $("#dgo").onclick = () => { sfx.init(); startDrops(); };
  $("#dgo").focus({ preventScroll: true });
}

function setupDrops() {
  stopDrops();
  const cv = $("#dcanvas"), wrap = $("#dwrap");
  const fit = () => {
    if (!drops || !cv.isConnected) return;
    const w = Math.min(560, wrap.clientWidth), h = Math.round(Math.max(380, Math.min(620, window.innerHeight - 300)));
    const dpr = Math.min(2, window.devicePixelRatio || 1), ow = drops.W || w;
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); cv.style.width = w + "px"; cv.style.height = h + "px";
    drops.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const k = w / ow; drops.W = w; drops.H = h;
    drops.bx *= k; drops.tx *= k; drops.items.forEach((it) => { it.x *= k; });
    drawDrops();
  };
  drops = { cv, ctx: cv.getContext("2d"), W: 0, H: 0, running: false, over: false, items: [], fx: [], bx: 0, tx: 0, score: 0, lives: 3,
    fill: 0, combo: 0, t: 0, spawnIn: 0.6, frozen: 0, mood: "happy", moodT: 0, last: 0, raf: 0, keys: {}, lastBad: "sock", caught: 0, cloudX: 0.5, gulpT: 0 };
  fit(); drops.bx = drops.tx = drops.W / 2;
  drops.fit = fit;
  window.addEventListener("resize", fit);
  // Steuerung: Finger oder Maus irgendwo auf dem Spielfeld
  const aim = (e) => {
    if (!drops || !drops.running) return;
    const r = cv.getBoundingClientRect(); let x = e.clientX - r.left;
    if (drops.frozen > 0) x = drops.W - x; // Hirnfrost: alles verkehrt herum
    drops.tx = Math.max(34, Math.min(drops.W - 34, x));
  };
  cv.addEventListener("pointerdown", (e) => { cv.setPointerCapture && cv.setPointerCapture(e.pointerId); aim(e); });
  cv.addEventListener("pointermove", aim);
  drops.onKey = (e) => {
    if (!drops || view !== "games" || !game || game.mode !== "drops") return;
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") { drops.keys[e.key] = e.type === "keydown"; if (drops.running) e.preventDefault(); }
    if (e.type === "keydown" && (e.key === "p" || e.key === "Escape") && drops.running) pauseDrops();
  };
  document.addEventListener("keydown", drops.onKey);
  document.addEventListener("keyup", drops.onKey);
}
function stopDrops() {
  if (!drops) return;
  cancelAnimationFrame(drops.raf); drops.running = false;
  window.removeEventListener("resize", drops.fit);
  document.removeEventListener("keydown", drops.onKey); document.removeEventListener("keyup", drops.onKey);
  drops = null;
}
function startDrops() {
  Object.assign(drops, { running: true, over: false, items: [], fx: [], score: 0, lives: 3, fill: 0, combo: 0, t: 0, spawnIn: 0.5, frozen: 0, mood: "happy", moodT: 0, caught: 0, gulpT: 0 });
  drops.bx = drops.tx = drops.W / 2;
  $("#dover").hidden = true;
  drops.last = performance.now();
  drops.raf = requestAnimationFrame(dropsLoop);
}
function pauseDrops() {
  if (!drops || !drops.running) return;
  drops.running = false; cancelAnimationFrame(drops.raf);
  const o = $("#dover"); if (!o) return;
  o.hidden = false;
  o.innerHTML = `<div class="dover-card"><p class="dover-t">${esc(t("Pause"))}</p><p>${esc(t("Deine Flasche wartet auf dich."))}</p>
    <button type="button" class="act primary wide" id="dgo">${esc(t("Weiter"))}</button></div>`;
  $("#dgo").onclick = () => { o.hidden = true; drops.running = true; drops.last = performance.now(); drops.raf = requestAnimationFrame(dropsLoop); };
}
document.addEventListener("visibilitychange", () => { if (document.hidden) pauseDrops(); });

function pickKind(t) {
  // Am Anfang mehr Tropfen, später mehr Müll
  const bad = Math.min(1.8, 1 + t / 60);
  const list = Object.entries(DROP_KINDS).map(([k, v]) => [k, v.bad ? v.weight * bad : v.weight]);
  let r = Math.random() * list.reduce((a, [, w]) => a + w, 0);
  for (const [k, w] of list) { if ((r -= w) <= 0) return k; }
  return "drop";
}
function dropsLoop(now) {
  const d = drops; if (!d || !d.running) return;
  if (view !== "games" || !game || game.mode !== "drops" || !d.cv.isConnected) { pauseDrops(); return; }
  const dt = Math.min(0.05, (now - d.last) / 1000); d.last = now; d.t += dt;
  const speed = Math.min(2.6, 1 + d.t / 45);
  // Flasche bewegen
  const dir = (d.keys.ArrowRight ? 1 : 0) - (d.keys.ArrowLeft ? 1 : 0);
  if (dir) d.tx = Math.max(34, Math.min(d.W - 34, d.tx + dir * (d.frozen > 0 ? -1 : 1) * 560 * dt));
  d.bx += (d.tx - d.bx) * Math.min(1, dt * 16);
  // Neue Dinge fallen aus der Wolke
  d.cloudX = 0.5 + Math.sin(d.t * 0.7) * 0.32;
  d.spawnIn -= dt;
  if (d.spawnIn <= 0) {
    const kind = pickKind(d.t), k = DROP_KINDS[kind];
    const x = Math.max(24, Math.min(d.W - 24, d.cloudX * d.W + (Math.random() - 0.5) * d.W * 0.55));
    d.items.push({ kind, x, y: 70, vy: (150 + Math.random() * 70) * speed * (k.bad ? 0.9 : 1), sway: k.bad ? Math.random() * 6 : 0, ph: Math.random() * 6, rot: (Math.random() - 0.5) * 0.6, spin: k.emoji ? (Math.random() - 0.5) * 3 : 0 });
    d.spawnIn = Math.max(0.3, 0.85 - d.t / 90) * (0.7 + Math.random() * 0.6);
  }
  if (d.frozen > 0) d.frozen -= dt;
  if (d.moodT > 0) { d.moodT -= dt; if (d.moodT <= 0) d.mood = "happy"; }
  if (d.gulpT > 0) d.gulpT -= dt;
  // Fallen und Fangen
  const top = d.H - 132, half = 34;
  for (const it of d.items) {
    it.y += it.vy * dt; it.ph += dt * 3; it.x += Math.sin(it.ph) * it.sway * dt * 10; it.rot += it.spin * dt;
    const k = DROP_KINDS[it.kind], r = k.w / 2;
    if (!it.done && it.y + r * 0.6 >= top && it.y - r <= top + 26 && Math.abs(it.x - d.bx) < half + r * 0.45) { it.done = true; catchItem(it); }
    if (!it.done && it.y - r > d.H) { it.done = true; if (k.good && it.kind === "drop") { d.combo = 0; } }
  }
  d.items = d.items.filter((it) => !it.done);
  d.fx = d.fx.filter((f) => (f.life -= dt) > 0);
  d.fx.forEach((f) => { f.y += f.vy * dt; f.x += (f.vx || 0) * dt; if (f.g) f.vy += f.g * dt; });
  drawDrops();
  if (d.lives <= 0) return endDrops();
  d.raf = requestAnimationFrame(dropsLoop);
}
function say(text, x, y, color = "#13304D", big = false) { drops.fx.push({ type: "text", text, x, y, vy: -46, life: 1.1, max: 1.1, color, big }); }
function splash(x, y, color) { for (let i = 0; i < 8; i++) { const a = Math.PI + (i / 7) * Math.PI; drops.fx.push({ type: "dot", x, y, vx: Math.cos(a) * 90, vy: Math.sin(a) * 120, g: 420, life: 0.5, max: 0.5, color }); } }
function catchItem(it) {
  const d = drops, k = DROP_KINDS[it.kind], bx = d.bx, by = d.H - 140;
  if (k.good) {
    d.combo++;
    const mult = d.combo >= 25 ? 3 : d.combo >= 10 ? 2 : 1;
    d.score += k.pts * mult; d.caught++;
    d.mood = "yum"; d.moodT = 0.35;
    if (it.kind === "drop") { sfx.plop(); splash(bx, by + 10, "#7FD3F2"); say(mult > 1 ? `+${mult}` : "+1", bx, by - 10); d.fill += 1; }
    if (it.kind === "gold") { sfx.gold(); splash(bx, by + 10, "#F5C842"); say(t("+{n} Gold!", { n: 5 * mult }), bx, by - 14, "#B07A00", true); d.fill += 2; }
    if (it.kind === "duck") { sfx.quack(); say(t("Quak! +{n}", { n: 10 * mult }), bx, by - 16, "#B07A00", true); d.mood = "love"; d.moodT = 1; }
    if (d.combo === 10 || d.combo === 25) { say(t("Combo ×{n}!", { n: mult }), d.W / 2, d.H * 0.38, "#006E9E", true); }
    if (d.fill >= 10) {
      // Flasche voll: austrinken, Bonus, „Hicks!“
      d.fill = 0; d.score += 5 * mult; d.gulpT = 0.9; sfx.gulp();
      say(t("Gluck gluck! +{n}", { n: 5 * mult }), bx, by - 40, "#006E9E", true);
      setTimeout(() => { if (drops && drops.running) say(t("Hicks!"), drops.bx + 30, drops.H - 190, "#4A6178"); }, 650);
    }
  } else if (k.ice) {
    sfx.brr(); d.frozen = 3.2; d.mood = "cold"; d.moodT = 3.2;
    say(t("Brrr! Hirnfrost!"), bx, by - 18, "#2B7FB0", true);
  } else {
    d.lives--; d.combo = 0; d.lastBad = it.kind; sfx.bonk(); d.mood = "yuck"; d.moodT = 1.1;
    if (navigator.vibrate) navigator.vibrate(70);
    say(BAD_SAY[it.kind](), Math.min(d.W - 90, Math.max(90, bx)), by - 18, "#C0392B", true);
    const live = $("#dlive"); if (live) live.textContent = t("Noch {n} Herzen", { n: d.lives });
  }
}
function endDrops() {
  const d = drops; d.running = false; d.over = true; cancelAnimationFrame(d.raf);
  const today0 = today();
  const a = profile.arcade && profile.arcade.day === today0 ? profile.arcade : { day: today0, pts: 0, best: (profile.arcade && profile.arcade.best) || 0 };
  const isBest = d.score > (a.best || 0);
  if (isBest) a.best = d.score;
  const want = Math.min(DROPS_ROUND_MAX, Math.floor(d.score / 8));
  const pts = Math.max(0, Math.min(want, DROPS_DAILY_MAX - a.pts));
  a.pts += pts; profile.arcade = a;
  if (pts > 0) award(pts, t("im Spiel Gluck-Gluck")); else saveProfile();
  const o = $("#dover"); o.hidden = false;
  o.innerHTML = `<div class="dover-card"><p class="dover-t">${esc(isBest && d.score > 0 ? t("Neuer Rekord!") : t("Flasche leer!"))}</p>
    <p>${esc((BAD_END[d.lastBad] || BAD_END.sock)())}</p>
    <p class="dover-score"><strong>${num(d.score)}</strong> ${esc(t("Tropfen-Punkte"))}</p>
    <p class="fine">${esc(pts > 0 ? t("+{n} Punkte für dein Profil", { n: pts }) : want > 0 ? t("Für heute hast du in diesem Spiel alle Punkte gesammelt. Spiel einfach zum Spaß weiter!") : t("Sammle mindestens 8 Tropfen-Punkte, um Punkte fürs Profil zu bekommen."))}</p>
    ${!isBest && a.best ? `<p class="fine">${esc(t("Dein Rekord: {n}", { n: num(a.best) }))}</p>` : ""}
    <div class="row2"><button type="button" class="act" id="dback">${esc(t("Alle Spiele"))}</button><button type="button" class="act primary" id="dgo">${esc(t("Nochmal"))}</button></div></div>`;
  $("#dgo").onclick = () => { sfx.init(); startDrops(); };
  $("#dback").onclick = () => { stopDrops(); game = null; renderGames(); };
  $("#dgo").focus({ preventScroll: true });
  const live = $("#dlive"); if (live) live.textContent = t("Spiel vorbei. {n} Tropfen-Punkte.", { n: d.score });
}

/* ---------- Zeichnen ---------- */
function drawDrops() {
  const d = drops; if (!d || !d.W) return;
  const c = d.ctx, W = d.W, H = d.H, dark = document.documentElement.getAttribute("data-theme") === "dark";
  // Himmel
  const sky = c.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, dark ? "#123049" : "#CFEFFC"); sky.addColorStop(1, dark ? "#0B1C2B" : "#F4FBFF");
  c.fillStyle = sky; c.fillRect(0, 0, W, H);
  // leichter Nieselregen im Hintergrund
  c.strokeStyle = dark ? "rgba(140,200,230,.18)" : "rgba(0,110,158,.10)"; c.lineWidth = 1.5;
  for (let i = 0; i < 14; i++) { const x = (i * 97 + d.t * 40) % W, y = (i * 53 + d.t * 260) % H; c.beginPath(); c.moveTo(x, y); c.lineTo(x - 3, y + 12); c.stroke(); }
  // Pfütze
  c.fillStyle = dark ? "#1C4A66" : "#9ED8F0";
  c.beginPath(); c.ellipse(W / 2, H - 22, W * 0.46, 16, 0, 0, Math.PI * 2); c.fill();
  drawCloud(c, d.cloudX * W, 46, d);
  // fallende Dinge
  for (const it of d.items) drawItem(c, it);
  drawBottle(c, d.bx, H - 140, d);
  // Effekte
  for (const f of d.fx) {
    const a = Math.max(0, f.life / f.max);
    if (f.type === "dot") { c.globalAlpha = a; c.fillStyle = f.color; c.beginPath(); c.arc(f.x, f.y, 3.5, 0, Math.PI * 2); c.fill(); c.globalAlpha = 1; }
    else {
      c.globalAlpha = a; c.font = `800 ${f.big ? 21 : 17}px "Atkinson Hyperlegible Next", system-ui, sans-serif`; c.textAlign = "center";
      c.lineWidth = 4; c.strokeStyle = dark ? "rgba(11,28,43,.85)" : "rgba(255,255,255,.9)"; c.strokeText(f.text, f.x, f.y);
      c.fillStyle = dark && f.color === "#13304D" ? "#E4EDF3" : f.color; c.fillText(f.text, f.x, f.y); c.globalAlpha = 1;
    }
  }
  // Anzeige: Herzen, Punkte, Hirnfrost
  c.font = "22px system-ui, sans-serif"; c.textAlign = "left";
  for (let i = 0; i < 3; i++) { c.globalAlpha = i < d.lives ? 1 : 0.22; c.fillText("❤️", 12 + i * 28, 32); }
  c.globalAlpha = 1;
  c.textAlign = "right"; c.font = `800 26px "Atkinson Hyperlegible Next", system-ui, sans-serif`;
  c.fillStyle = dark ? "#E4EDF3" : "#13304D"; c.fillText(num(d.score), W - 14, 34);
  if (d.combo >= 10) { c.font = `800 14px "Atkinson Hyperlegible Next", system-ui, sans-serif`; c.fillStyle = "#006E9E"; c.fillText(`×${d.combo >= 25 ? 3 : 2}`, W - 14, 54); }
  if (d.frozen > 0) {
    c.fillStyle = "rgba(191,230,246,.22)"; c.fillRect(0, 0, W, H);
    c.textAlign = "center"; c.font = `800 15px "Atkinson Hyperlegible Next", system-ui, sans-serif`; c.fillStyle = "#2B7FB0";
    c.fillText(t("Steuerung verkehrt herum!"), W / 2, H - 12);
  }
}
function dropPath(c, x, y, s) {
  c.beginPath(); c.moveTo(x, y - s); c.bezierCurveTo(x + s * 0.2, y - s * 0.55, x + s * 0.75, y - s * 0.05, x + s * 0.75, y + s * 0.32);
  c.arc(x, y + s * 0.32, s * 0.75, 0, Math.PI); c.bezierCurveTo(x - s * 0.75, y - s * 0.05, x - s * 0.2, y - s * 0.55, x, y - s); c.closePath();
}
function drawItem(c, it) {
  const k = DROP_KINDS[it.kind], s = k.w / 2;
  if (it.kind === "drop" || it.kind === "gold") {
    const g = c.createLinearGradient(it.x - s, it.y - s, it.x + s, it.y + s);
    if (it.kind === "gold") { g.addColorStop(0, "#FFE27A"); g.addColorStop(1, "#E0A100"); } else { g.addColorStop(0, "#6FD0F5"); g.addColorStop(1, "#0089C2"); }
    dropPath(c, it.x, it.y, s); c.fillStyle = g; c.fill();
    c.fillStyle = "rgba(255,255,255,.75)"; c.beginPath(); c.ellipse(it.x - s * 0.32, it.y + s * 0.05, s * 0.12, s * 0.22, -0.4, 0, Math.PI * 2); c.fill();
    // kleines Gesicht
    c.fillStyle = "#0B2A40"; c.beginPath(); c.arc(it.x - s * 0.22, it.y + s * 0.3, 1.8, 0, Math.PI * 2); c.arc(it.x + s * 0.22, it.y + s * 0.3, 1.8, 0, Math.PI * 2); c.fill();
    c.strokeStyle = "#0B2A40"; c.lineWidth = 1.4; c.beginPath(); c.arc(it.x, it.y + s * 0.42, s * 0.16, 0.2, Math.PI - 0.2); c.stroke();
    if (it.kind === "gold") { c.fillStyle = "#fff"; const tw = 2 + Math.sin(it.ph * 3) * 1.5; c.fillRect(it.x + s * 0.55, it.y - s * 0.6, 1.5, tw * 3); c.fillRect(it.x + s * 0.55 - tw, it.y - s * 0.6 + tw * 1.5 - 0.75, tw * 2 + 1.5, 1.5); }
    return;
  }
  if (it.kind === "ice") {
    c.save(); c.translate(it.x, it.y); c.rotate(it.rot);
    c.fillStyle = "rgba(205,238,250,.95)"; c.strokeStyle = "#7CC8E8"; c.lineWidth = 2;
    c.beginPath(); c.roundRect ? c.roundRect(-s, -s, s * 2, s * 2, 7) : c.rect(-s, -s, s * 2, s * 2); c.fill(); c.stroke();
    c.fillStyle = "rgba(255,255,255,.9)"; c.fillRect(-s * 0.6, -s * 0.6, s * 0.5, s * 0.22);
    c.fillStyle = "#2B7FB0"; c.font = `800 ${Math.round(s)}px system-ui, sans-serif`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("❄", 0, s * 0.12);
    c.restore(); c.textBaseline = "alphabetic"; return;
  }
  c.save(); c.translate(it.x, it.y); c.rotate(it.rot);
  c.font = `${k.w}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",system-ui,sans-serif`; c.textAlign = "center"; c.textBaseline = "middle";
  c.fillText(k.emoji, 0, 0); c.restore(); c.textBaseline = "alphabetic";
}
function drawCloud(c, x, y, d) {
  const dark = document.documentElement.getAttribute("data-theme") === "dark";
  c.fillStyle = dark ? "#D7E6EF" : "#FFFFFF";
  c.beginPath();
  [[-38, 8, 22], [-14, -6, 28], [16, -2, 26], [40, 10, 20], [0, 14, 24]].forEach(([dx, dy, r]) => { c.moveTo(x + dx + r, y + dy); c.arc(x + dx, y + dy, r, 0, Math.PI * 2); });
  c.fill();
  // Gesicht: schaut der Flasche hinterher
  const look = Math.max(-3, Math.min(3, (d.bx - x) / 60));
  c.fillStyle = "#13304D";
  c.beginPath(); c.arc(x - 11 + look, y + 6, 3.2, 0, Math.PI * 2); c.arc(x + 11 + look, y + 6, 3.2, 0, Math.PI * 2); c.fill();
  c.fillStyle = "rgba(255,120,140,.45)"; c.beginPath(); c.arc(x - 22, y + 14, 5, 0, Math.PI * 2); c.arc(x + 22, y + 14, 5, 0, Math.PI * 2); c.fill();
  c.strokeStyle = "#13304D"; c.lineWidth = 2; c.beginPath();
  if (d.mood === "yuck") c.arc(x + look, y + 22, 5, Math.PI + 0.3, -0.3); else c.arc(x + look, y + 14, 6, 0.25, Math.PI - 0.25);
  c.stroke();
}
function drawBottle(c, x, y, d) {
  const w = 64, h = 98, shiver = d.frozen > 0 ? Math.sin(d.t * 60) * 1.6 : 0, tilt = d.gulpT > 0 ? Math.sin((0.9 - d.gulpT) / 0.9 * Math.PI) * -0.5 : 0;
  c.save(); c.translate(x + shiver, y + h / 2); c.rotate(tilt + (d.tx - d.bx) * 0.0016); c.translate(0, -h / 2);
  const dark = document.documentElement.getAttribute("data-theme") === "dark";
  // Deckel und Hals
  c.fillStyle = "#00A3E0"; c.beginPath(); c.roundRect ? c.roundRect(-13, -14, 26, 11, 4) : c.rect(-13, -14, 26, 11); c.fill();
  c.fillStyle = dark ? "#2A4C63" : "#DDF1FA"; c.fillRect(-11, -4, 22, 8);
  // Körper
  // Umriss als eigener Pfad: wird gefüllt, zum Zuschneiden des Wassers benutzt und am Ende nachgezogen
  const body = new Path2D();
  body.moveTo(-14, 4); body.lineTo(14, 4); body.quadraticCurveTo(w / 2, 10, w / 2, 26); body.lineTo(w / 2, h - 14); body.quadraticCurveTo(w / 2, h, w / 2 - 14, h);
  body.lineTo(-w / 2 + 14, h); body.quadraticCurveTo(-w / 2, h, -w / 2, h - 14); body.lineTo(-w / 2, 26); body.quadraticCurveTo(-w / 2, 10, -14, 4); body.closePath();
  c.fillStyle = d.frozen > 0 ? "rgba(210,240,252,.96)" : d.mood === "yuck" ? "rgba(214,240,200,.96)" : dark ? "rgba(214,236,247,.92)" : "rgba(255,255,255,.95)";
  c.fill(body);
  // Wasserstand
  c.save(); c.clip(body);
  const lvl = d.gulpT > 0 ? d.gulpT / 0.9 : Math.min(1, d.fill / 10);
  const wy = h - 6 - (h - 30) * lvl;
  c.fillStyle = "#00A3E0"; c.beginPath(); c.moveTo(-w, h + 4);
  for (let i = -w; i <= w; i += 6) c.lineTo(i, wy + Math.sin(i / 7 + d.t * 6) * 2.2);
  c.lineTo(w, h + 4); c.closePath(); c.fill();
  c.restore();
  c.strokeStyle = d.frozen > 0 ? "#7CC8E8" : "#13304D"; c.lineWidth = 3; c.stroke(body);
  // Gesicht
  const ey = 40, look = Math.max(-3, Math.min(3, nearestDx(d) / 40));
  c.fillStyle = "#fff"; c.beginPath(); c.arc(-11, ey, 8, 0, Math.PI * 2); c.arc(11, ey, 8, 0, Math.PI * 2); c.fill();
  c.strokeStyle = "#13304D"; c.lineWidth = 2; c.stroke();
  c.fillStyle = "#13304D";
  if (d.mood === "yuck") { c.lineWidth = 2.4; [[-11, ey], [11, ey]].forEach(([ex, eyy]) => { c.beginPath(); c.moveTo(ex - 4, eyy - 4); c.lineTo(ex + 4, eyy + 4); c.moveTo(ex + 4, eyy - 4); c.lineTo(ex - 4, eyy + 4); c.stroke(); }); }
  else if (d.mood === "love") { c.fillStyle = "#E23C5B"; [[-11, ey], [11, ey]].forEach(([ex, eyy]) => { c.beginPath(); c.moveTo(ex, eyy + 4); c.bezierCurveTo(ex - 7, eyy - 1, ex - 3, eyy - 7, ex, eyy - 3); c.bezierCurveTo(ex + 3, eyy - 7, ex + 7, eyy - 1, ex, eyy + 4); c.fill(); }); }
  else { c.beginPath(); c.arc(-11 + look, ey + 1, 3.6, 0, Math.PI * 2); c.arc(11 + look, ey + 1, 3.6, 0, Math.PI * 2); c.fill(); }
  c.fillStyle = "rgba(255,120,140,.5)"; c.beginPath(); c.arc(-20, ey + 13, 5, 0, Math.PI * 2); c.arc(20, ey + 13, 5, 0, Math.PI * 2); c.fill();
  c.strokeStyle = "#13304D"; c.lineWidth = 2.4; c.beginPath();
  if (d.mood === "yum" || d.gulpT > 0) { c.fillStyle = "#13304D"; c.ellipse(0, ey + 17, 5, 6, 0, 0, Math.PI * 2); c.fill(); }
  else if (d.mood === "yuck") { c.moveTo(-8, ey + 18); for (let i = -8; i <= 8; i += 4) c.lineTo(i, ey + 18 + (((i + 8) / 4) % 2 ? -3 : 3)); c.stroke(); }
  else if (d.mood === "cold") { c.moveTo(-8, ey + 17); c.lineTo(8, ey + 17); c.stroke(); c.fillStyle = "#fff"; c.fillRect(-6, ey + 15, 12, 3); }
  else { c.arc(0, ey + 13, 7, 0.2, Math.PI - 0.2); c.stroke(); }
  c.restore();
}
function nearestDx(d) {
  let best = null;
  for (const it of d.items) if (DROP_KINDS[it.kind].good && (!best || it.y > best.y)) best = it;
  return best ? best.x - d.bx : 0;
}
