"use strict";
/* ---------------- Spiel: Aqua Slots ----------------
   Spielautomat mit den Wasser-Wesen aus Aqua Merge. Gespielt wird nur mit Spielgeld (Muscheln):
   nichts zu kaufen, nichts auszuzahlen, zählt nicht für Punkte oder Rangliste.
   Jede Walze hat 35 Felder, jeder Stopp ist gleich wahrscheinlich. Auszahlungsquote 97 %,
   in etwa jeder dritten Runde gibt es etwas, der Jackpot kommt etwa einmal in 5.359 Runden. */
const SL_START = 100, SL_BETS = [1, 2, 5, 10, 20], SL_BREAK = 40;
const SL_SYM = [0, 2, 4, 5, 6, 9, 10, 1]; // Tropfen, Eiswürfel, Goldfisch, Frosch, Qualle, Hai, Mega-Wal, Blase (Joker)
const SL_D = 0, SL_W = 6, SL_J = 7;
const SL_COUNT = [9, 7, 6, 4, 3, 2, 2, 2];
const SL_PAY3 = [4, 7, 10, 15, 30, 75, 250, 25];
const SL_PAY2 = 2, SL_PAY1 = 1;
function slStrip(seed) {
  const r = musicRng(seed), s = [];
  SL_COUNT.forEach((n, k) => { for (let i = 0; i < n; i++) s.push(k); });
  for (let tries = 0; tries < 400; tries++) {
    for (let i = s.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [s[i], s[j]] = [s[j], s[i]]; }
    if (s.every((v, i) => v !== s[(i + 1) % s.length])) break;
  }
  return s;
}
const SL_STRIPS = [slStrip(11), slStrip(23), slStrip(37)], SL_LEN = SL_STRIPS[0].length;
const slName = (s) => (s === SL_J ? t("Joker") : mgName(SL_SYM[s]));
// Gewinnlinie auswerten: drei gleiche (Joker ersetzt alles außer dem Wal), Tropfen links zahlen auch
function slEval(line) {
  const [a, b, c] = line, J = SL_J, D = SL_D, W = SL_W;
  if (a === W && b === W && c === W) return { mult: SL_PAY3[W], cells: [0, 1, 2], sym: W, jackpot: true };
  if (a === J && b === J && c === J) return { mult: SL_PAY3[J], cells: [0, 1, 2], sym: J };
  const base = line.find((s) => s !== J);
  if (base !== W && line.every((s) => s === base || s === J)) return { mult: SL_PAY3[base], cells: [0, 1, 2], sym: base };
  if ((a === D || a === J) && (b === D || b === J)) return { mult: SL_PAY2, cells: [0, 1], sym: D };
  if (a === D) return { mult: SL_PAY1, cells: [0], sym: D };
  return null;
}
function slRand(n) {
  try { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; } catch (e) { return Math.floor(Math.random() * n); }
}

/* ---------- Spielstand ---------- */
function slStats() {
  const d = profile.slots && typeof profile.slots === "object" ? profile.slots : {};
  return { coins: Number.isFinite(d.coins) ? Math.max(0, Math.floor(d.coins)) : SL_START, day: d.day || "", spins: d.spins | 0, best: d.best | 0,
    jackpots: d.jackpots | 0, bet: SL_BETS.includes(d.bet) ? d.bet : 1 };
}
function slSaveStats(s) { profile.slots = s; saveProfile(); }

/* ---------- Töne ---------- */
const slSnd = {
  lastTick: 0,
  lever() { sfx.tone("square", 170, 80, 0.09, 0.05); sfx.hiss(0.12, 900, 0.08, 1); },
  tick() { if (!sfx.ctx) return; const n = sfx.ctx.currentTime; if (n - this.lastTick < 0.05) return; this.lastTick = n; sfx.tone("triangle", 1500, 1300, 0.018, 0.022); },
  stop(i) { sfx.tone("sine", 240 - i * 25, 80, 0.13, 0.17); sfx.hiss(0.05, 1800, 0.07, 1); },
  win(m) {
    if (!sfx.ctx) return; const n = sfx.ctx.currentTime, notes = m >= 10 ? [0, 4, 7, 12, 16] : m >= 2 ? [0, 4, 7, 12] : [0, 7];
    notes.forEach((s, i) => sfx.tone("triangle", 523 * Math.pow(2, s / 12), 523 * Math.pow(2, s / 12), 0.16, 0.1, n + i * 0.075));
  },
  big() {
    if (!sfx.ctx) return; const n = sfx.ctx.currentTime;
    [[0, 0.12], [4, 0.12], [7, 0.12], [12, 0.25], [7, 0.12], [12, 0.6]].reduce((at, [s, d]) => { sfx.tone("square", 392 * Math.pow(2, s / 12), 392 * Math.pow(2, s / 12), d, 0.06, n + at); sfx.tone("triangle", 784 * Math.pow(2, s / 12), 784 * Math.pow(2, s / 12), d, 0.07, n + at); return at + d * 0.9; }, 0);
  },
  coin() { if (!sfx.ctx) return; const n = sfx.ctx.currentTime; if (n - this.lastTick < 0.045) return; this.lastTick = n; sfx.tone("triangle", 1900 + Math.random() * 300, 1900, 0.035, 0.035); }
};

/* ---------- Oberfläche ---------- */
let sl = null;
function slPayHTML() {
  const ic = (s) => `<img src="${mgIcon(SL_SYM[s])}" alt="">`;
  const row = (cells, label, mult) => `<tr><td class="sp-ic">${cells}</td><td>${esc(label)}</td><td class="sp-x">${mult}×</td></tr>`;
  const rows = [SL_W, 5, 4, SL_J, 3, 2, 1, 0].map((s) => row(ic(s) + ic(s) + ic(s), s === SL_W ? t("3 Mega-Wale: Jackpot") : t("3 × {name}", { name: slName(s) }), SL_PAY3[s]));
  rows.push(row(ic(SL_D) + ic(SL_D), t("Tropfen auf Walze 1 und 2"), SL_PAY2), row(ic(SL_D), t("Tropfen auf Walze 1"), SL_PAY1));
  return `<table class="sl-paytab"><tbody>${rows.join("")}</tbody></table>
    <p class="fine">${esc(t("Gezählt wird die mittlere Reihe. Der Joker (Blase) ersetzt jedes Wesen außer dem Mega-Wal. Gewinn = Einsatz mal Faktor."))}</p>`;
}
function renderSlots() {
  stopSlots();
  const st = slStats();
  let topped = 0;
  if (st.day !== today()) { if (st.coins < SL_START) { topped = SL_START - st.coins; st.coins = SL_START; } st.day = today(); slSaveStats(st); }
  $("#games-body").innerHTML = `${gameBack()}
    <div class="drops-head"><h3 class="g-title">Aqua Slots</h3>
      <span class="dash-btns"><button type="button" class="icon-btn" id="ssound" aria-pressed="${sfx.on()}" aria-label="${esc(t("Soundeffekte"))}" title="${esc(t("Soundeffekte"))}">${soundIcon(sfx.on())}</button></span></div>
    <div class="mg-hud sl-hud">
      <div><span class="mg-lbl">${esc(t("Muscheln"))}</span><strong id="scoins">${num(st.coins)}</strong></div>
      <div><span class="mg-lbl">${esc(t("Letzter Gewinn"))}</span><strong id="swin">0</strong></div>
    </div>
    <div class="drops-wrap sl-wrap" id="swrap">
      <canvas id="scanvas" role="img" aria-label="${esc(t("Spielautomat mit drei Walzen"))}"></canvas>
      <div class="drops-over" id="sover" hidden></div>
      <p class="sr-only" id="slive" aria-live="polite"></p>
    </div>
    <div class="sl-ctrl">
      <div class="sl-bet" role="group" aria-label="${esc(t("Einsatz"))}">
        <button type="button" class="icon-btn" id="sbetm" aria-label="${esc(t("Weniger Einsatz"))}">−</button>
        <span><small>${esc(t("Einsatz"))}</small><strong id="sbet">${st.bet}</strong></span>
        <button type="button" class="icon-btn" id="sbetp" aria-label="${esc(t("Mehr Einsatz"))}">+</button>
      </div>
      <button type="button" class="act primary sl-spin" id="sspin">${esc(t("Drehen"))}</button>
    </div>
    <details class="sl-pay"><summary>${esc(t("Gewinntabelle"))}</summary>${slPayHTML()}</details>
    <p class="fine">${esc(t("Nur zum Spaß: Muscheln sind Spielgeld. Du kannst sie nicht kaufen und nicht auszahlen, und sie zählen nicht für Punkte oder die Rangliste."))}</p>
    <section class="sl-earn"><h4>${esc(t("Mehr Muscheln mit Aqua Merge"))}</h4>
      <p>${esc(t("Erreichst du in einer Runde Aqua Merge diese Punkte, bekommst du Muscheln dazu:"))}</p>
      <ul>${MG_SHELLS.map(([p, n]) => `<li><span>${esc(t("{p} Punkte", { p: num(p) }))}</span><strong>+${n}</strong></li>`).join("")}</ul>
      <button type="button" class="act wide" id="smerge">${esc(t("Aqua Merge spielen"))}</button>
    </section>
    <p class="fine">${esc(t("Jeden Tag füllen wir auf 100 Muscheln auf. Am Computer: Leertaste zum Drehen, Pfeiltasten für den Einsatz."))}</p>`;
  const cv = $("#scanvas"), wrap = $("#swrap");
  sl = { cv, ctx: cv.getContext("2d"), st, bet: st.bet, p: [slRand(SL_LEN), slRand(SL_LEN), slRand(SL_LEN)], reels: [], spinning: false, raf: 0, last: 0, time: 0,
    win: null, winT: 0, fx: [], shake: 0, lever: 0, leverDrag: null, msg: topped ? t("+{n} Muscheln für heute!", { n: topped }) : t("Viel Glück!"), msgCol: "#FFD23F",
    shown: st.coins, sprites: {}, w: 0, h: 0, k: 1, ox: 0, oy: 0, session: 0, banner: null };
  sl.reels = sl.p.map((p) => ({ p, v: 0, state: "idle" }));
  const fit = () => {
    if (!sl || !cv.isConnected) return;
    const w = Math.min(520, wrap.clientWidth);
    const nav = document.getElementById("nav"), navTop = nav ? nav.getBoundingClientRect().top : window.innerHeight;
    const page = document.getElementById("page-games"), scrolled = page ? page.scrollTop : 0, ctrl = document.querySelector(".sl-ctrl");
    const avail = Math.min(window.innerHeight, navTop > 0 ? navTop : window.innerHeight) - (wrap.getBoundingClientRect().top + scrolled) - (ctrl ? ctrl.offsetHeight + 16 : 80) - 6;
    const h = Math.round(Math.max(250, Math.min(w * 0.92, avail)));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); cv.style.width = w + "px"; cv.style.height = h + "px";
    sl.ctx.setTransform(dpr, 0, 0, dpr, 0, 0); sl.dpr = dpr;
    sl.w = w; sl.h = h; sl.k = Math.min(w / 100, h / 92); sl.ox = (w - 100 * sl.k) / 2; sl.oy = (h - 92 * sl.k) / 2;
    sl.sprites = {};
  };
  sl.fit = fit; window.addEventListener("resize", fit); fit();
  // Hebel: ziehen oder antippen
  const at = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left - sl.ox) / sl.k, (e.clientY - r.top - sl.oy) / sl.k]; };
  cv.addEventListener("pointerdown", (e) => {
    if (!sl) return; const [x, y] = at(e);
    if (x > 82 && y > 10 && y < 75) { e.preventDefault(); sfx.init(); sl.leverDrag = { y0: y, moved: false }; cv.setPointerCapture && cv.setPointerCapture(e.pointerId); }
  });
  cv.addEventListener("pointermove", (e) => {
    if (!sl || !sl.leverDrag) return; const [, y] = at(e);
    sl.lever = Math.max(0, Math.min(1, (y - sl.leverDrag.y0) / 34)); if (sl.lever > 0.15) sl.leverDrag.moved = true;
    if (sl.lever >= 0.85) { sl.leverDrag = null; slSpin(); }
  });
  const up = () => { if (!sl || !sl.leverDrag) return; const d = sl.leverDrag; sl.leverDrag = null; if (!d.moved) slSpin(); };
  cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", () => { if (sl) sl.leverDrag = null; });
  sl.onKey = (e) => {
    if (!sl || view !== "games" || !$("#scanvas")) return;
    if (e.target && /^(INPUT|TEXTAREA|SELECT|BUTTON|SUMMARY)$/.test(e.target.tagName)) return;
    if (e.key === " " || e.key === "Enter") { e.preventDefault(); sfx.init(); slSpin(); }
    else if (e.key === "ArrowUp" || e.key === "ArrowRight" || e.key === "+") { e.preventDefault(); slBet(1); }
    else if (e.key === "ArrowDown" || e.key === "ArrowLeft" || e.key === "-") { e.preventDefault(); slBet(-1); }
  };
  document.addEventListener("keydown", sl.onKey);
  $("#sspin").onclick = () => { sfx.init(); slSpin(); };
  $("#smerge").onclick = () => { game = { mode: "merge" }; renderGame(); };
  $("#sbetm").onclick = () => slBet(-1);
  $("#sbetp").onclick = () => slBet(1);
  $("#ssound").onclick = (e) => {
    const on = !sfx.on(); store.set(SOUND_KEY, on); e.currentTarget.setAttribute("aria-pressed", String(on)); e.currentTarget.innerHTML = soundIcon(on); if (on) sfx.init();
  };
  slUI();
  sl.last = performance.now(); sl.raf = requestAnimationFrame(slLoop);
}
function stopSlots() {
  if (!sl) return;
  if (sl.spinning) slFinish(true);
  cancelAnimationFrame(sl.raf);
  window.removeEventListener("resize", sl.fit); document.removeEventListener("keydown", sl.onKey);
  sl = null;
}
function slUI() {
  if (!sl) return;
  const bet = $("#sbet"); if (!bet) return;
  bet.textContent = sl.bet;
  $("#sbetm").disabled = sl.spinning || sl.bet <= SL_BETS[0];
  $("#sbetp").disabled = sl.spinning || sl.bet >= SL_BETS[SL_BETS.length - 1] || SL_BETS[SL_BETS.indexOf(sl.bet) + 1] > sl.st.coins;
  const sp = $("#sspin"); sp.setAttribute("aria-disabled", String(sl.spinning)); sp.classList.toggle("busy", sl.spinning);
  sp.textContent = sl.st.coins < SL_BETS[0] ? t("Keine Muscheln") : t("Drehen ({n})", { n: sl.bet });
}
function slBet(d) {
  if (!sl || sl.spinning) return;
  const i = SL_BETS.indexOf(sl.bet), n = SL_BETS[Math.max(0, Math.min(SL_BETS.length - 1, i + d))];
  if (n > sl.st.coins && d > 0) return;
  sl.bet = n; sl.st.bet = n; slSaveStats(sl.st); sfx.tone("triangle", 900 + SL_BETS.indexOf(n) * 120, 900 + SL_BETS.indexOf(n) * 120, 0.05, 0.05); slUI();
}
function slSpin() {
  if (!sl || sl.spinning) return;
  const st = sl.st;
  if (st.coins < SL_BETS[0]) { slBroke(); return; }
  if (sl.bet > st.coins) { sl.bet = [...SL_BETS].reverse().find((b) => b <= st.coins); st.bet = sl.bet; }
  if (sl.session > 0 && sl.session % SL_BREAK === 0 && !sl.breakShown) { sl.breakShown = true; slDrinkBreak(); return; }
  sl.breakShown = false;
  st.coins -= sl.bet; st.spins++; sl.session++; slSaveStats(st); sl.shown = st.coins;
  sl.target = [slRand(SL_LEN), slRand(SL_LEN), slRand(SL_LEN)];
  sl.spinning = true; sl.win = null; sl.winT = 0; sl.spinT = 0; sl.lever = Math.max(sl.lever, 0.01); sl.leverAnim = 0;
  sl.msg = t("Die Walzen drehen…"); sl.msgCol = "#7FE3FF"; sl.banner = null;
  sl.reels.forEach((r, i) => { r.state = "start"; r.t = 0; r.p0 = r.p; r.stopAt = 0.55 + i * 0.38; });
  slSnd.lever(); slUI(); $("#scoins").textContent = num(st.coins); $("#swin").textContent = "0";
}
function slFinish(instant) {
  const st = sl.st, line = sl.target.map((s, i) => SL_STRIPS[i][s]), res = slEval(line);
  sl.spinning = false;
  sl.reels.forEach((r, i) => { r.p = sl.target[i]; r.state = "idle"; r.v = 0; });
  const names = line.map(slName).join(", ");
  if (res) {
    const won = res.mult * sl.bet; st.coins += won; if (won > st.best) st.best = won; if (res.jackpot) st.jackpots++;
    sl.win = Object.assign({ won }, res); sl.winT = 0;
    if (!instant) {
      const big = res.jackpot || res.mult >= 15;
      sl.msg = res.jackpot ? t("Jackpot! +{n}", { n: num(won) }) : res.mult === 1 ? t("Einsatz zurück") : "+" + num(won);
      sl.msgCol = res.jackpot ? "#FF7AC8" : "#FFD23F";
      sl.banner = res.jackpot ? { text: t("Jackpot!"), sub: t("Drei Mega-Wale!"), life: 3.2, max: 3.2 } : res.mult >= 50 ? { text: t("Mega-Gewinn!"), sub: slQuip(res.mult), life: 2.4, max: 2.4 } : res.mult >= 15 ? { text: t("Großer Gewinn!"), sub: slQuip(res.mult), life: 2.2, max: 2.2 } : null;
      if (!sl.banner && res.mult >= 2) slSay(slQuip(res.mult));
      if (big) { slSnd.big(); sl.shake = reduceMotion ? 0 : (res.jackpot ? 0.8 : 0.4); if (navigator.vibrate) navigator.vibrate(res.jackpot ? [80, 50, 80, 50, 200] : [60, 40, 120]); }
      else slSnd.win(res.mult);
      slShells(Math.min(60, 4 + Math.round(Math.sqrt(won) * 3)), res.jackpot);
      if (res.jackpot) { const got = checkBadges(); if (got.length) { saveProfile(); toast(t("Abzeichen erhalten: {names}", { names: got.map((b) => t(b.name)).join(", ") })); } }
    }
    $("#swin").textContent = num(won);
    const live = $("#slive"); if (live) live.textContent = names + ". " + t("Gewonnen: {n} Muscheln.", { n: num(won) });
  } else {
    if (!instant) { sl.msg = st.coins >= SL_BETS[0] ? t("Nochmal?") : t("Keine Muscheln mehr"); sl.msgCol = "#7FE3FF"; }
    const live = $("#slive"); if (live) live.textContent = names + ". " + t("Diesmal nichts.");
  }
  slSaveStats(st);
  if (instant) sl.shown = st.coins;
  slUI();
  if (!instant && st.coins < SL_BETS[0]) setTimeout(() => { if (sl && !sl.spinning) slBroke(); }, 1200);
}
function slQuip(m) {
  if (m >= 75) return t("Peak!");
  if (m >= 15) return t("Aura +1000");
  if (m >= 4) return t("Das crazy!");
  return t("Nice!");
}
function slSay(text) { sl.fx.push({ type: "text", text, x: 43, y: 47, vy: -8, life: 1.3, max: 1.3 }); }
function slShells(n, jackpot) {
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2, v = 30 + Math.random() * 55;
    sl.fx.push({ type: "shell", x: 43 + (Math.random() - 0.5) * 50, y: 47, vx: Math.cos(a) * v * 0.6, vy: Math.sin(a) * v, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 10, s: 2.2 + Math.random() * 1.6,
      col: jackpot && i % 3 === 0 ? "#FFD23F" : ["#FFB5C8", "#FFD6A5", "#FFC1E3", "#FFE0B2"][i % 4], life: 1.6 + Math.random() * 0.8, max: 2.4, delay: i * (jackpot ? 0.03 : 0.015) });
  }
}
function slOverlay(html, bind) {
  const o = $("#sover"); if (!o) return; o.hidden = false; o.innerHTML = `<div class="dover-card">${html}</div>`; bind(o);
}
function slDrinkBreak() {
  slOverlay(`<p class="dover-t">${esc(t("Trinkpause!"))}</p><p>${esc(t("Du hast {n} Mal gedreht. Zeit für einen Schluck Wasser.", { n: sl.session }))}</p>
    <div class="row2"><button type="button" class="act" id="sbmap">${esc(t("Wasser in der Nähe"))}</button><button type="button" class="act primary" id="sbgo">${esc(t("Weiterspielen"))}</button></div>`, () => {
    $("#sbgo").onclick = () => { $("#sover").hidden = true; slSpin(); };
    $("#sbmap").onclick = () => { $("#sover").hidden = true; go("map"); };
    $("#sbgo").focus({ preventScroll: true });
  });
}
function slBroke() {
  slOverlay(`<p class="dover-t">${esc(t("Keine Muscheln mehr"))}</p><p>${esc(t("Morgen füllen wir wieder auf 100 Muscheln auf. Oder du holst dir jetzt neue in Aqua Merge, ab 250 Punkten."))}</p>
    <div class="row2"><button type="button" class="act" id="sbclose">${esc(t("Schließen"))}</button><button type="button" class="act primary" id="sbmerge">${esc(t("Aqua Merge spielen"))}</button></div>`, () => {
    $("#sbclose").onclick = () => { $("#sover").hidden = true; };
    $("#sbmerge").onclick = () => { game = { mode: "merge" }; renderGame(); };
    $("#sbmerge").focus({ preventScroll: true });
  });
}

/* ---------- Ablauf ---------- */
const SL_V = 22; // Symbole pro Sekunde
const slBack = (u) => { const c1 = 1.1, c3 = c1 + 1; return 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2); };
function slLoop(now) {
  if (!sl) return;
  if (view !== "games" || !game || game.mode !== "slots" || !sl.cv.isConnected) { stopSlots(); return; }
  const dt = Math.min(0.05, (now - sl.last) / 1000); sl.last = now; sl.time += dt;
  if (sl.spinning) {
    sl.spinT += dt; let all = true;
    sl.reels.forEach((r, i) => {
      r.t += dt;
      if (r.state === "start") {
        // kurzer Ruck nach oben, dann Vollgas
        const u = r.t;
        r.p = u < 0.12 ? r.p0 - 0.25 * Math.sin(u / 0.12 * Math.PI / 2) : r.p0 - 0.25 + (u - 0.12) * SL_V * Math.min(1, (u - 0.12) / 0.25) * 0.7;
        if (u >= 0.37) { r.state = "spin"; r.v = SL_V; }
      } else if (r.state === "spin") {
        const before = Math.floor(r.p); r.p += r.v * dt; if (Math.floor(r.p) !== before && i === 0) slSnd.tick();
        if (sl.spinT >= r.stopAt) {
          const f = r.p - Math.floor(r.p), dist = 4 - f; r.from = sl.target[i] - dist; r.dist = dist; r.p = r.from; r.state = "stop"; r.t = 0; r.dur = 4 * dist / SL_V; r.thud = false;
        }
      } else if (r.state === "stop") {
        const u = Math.min(1, r.t / r.dur); r.p = r.from + r.dist * slBack(u);
        if (!r.thud && u > 0.62) { r.thud = true; slSnd.stop(i); }
        if (u >= 1) { r.p = sl.target[i]; r.state = "done"; }
      }
      if (r.state !== "done") all = false;
    });
    if (all) slFinish(false);
  }
  // Hebel federt zurück
  if (!sl.leverDrag) {
    if (sl.spinning && sl.spinT < 0.15) sl.lever = Math.min(1, sl.lever + dt * 8);
    else sl.lever = Math.max(0, sl.lever - dt * 3);
  }
  // Muschel-Zähler läuft hoch
  if (sl.shown < sl.st.coins && !sl.spinning) {
    const step = Math.max(1, Math.ceil((sl.st.coins - sl.shown) * dt * 4)); sl.shown = Math.min(sl.st.coins, sl.shown + step); slSnd.coin();
    $("#scoins").textContent = num(sl.shown);
  } else if (sl.shown > sl.st.coins) { sl.shown = sl.st.coins; $("#scoins").textContent = num(sl.shown); }
  if (sl.win) sl.winT += dt;
  for (const p of sl.fx) {
    if (p.delay > 0) { p.delay -= dt; continue; }
    p.life -= dt;
    if (p.type === "shell") { p.vy += 70 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt; }
    else p.y += p.vy * dt;
  }
  sl.fx = sl.fx.filter((p) => p.life > 0);
  if (sl.banner && (sl.banner.life -= dt) <= 0) sl.banner = null;
  if (sl.shake > 0) sl.shake = Math.max(0, sl.shake - dt);
  slDraw();
  sl.raf = requestAnimationFrame(slLoop);
}

/* ---------- Zeichnen ---------- */
function slSprite(sym, mood, size) {
  const key = sym + mood + size, cache = sl.sprites;
  if (cache[key]) return cache[key];
  const px = Math.round(size * sl.dpr), cv = document.createElement("canvas"); cv.width = cv.height = px;
  const c = cv.getContext("2d"), l = SL_SYM[sym], r = 1, s = px * 0.32;
  c.translate(px / 2, px / 2 + (l === 0 ? px * 0.05 : 0)); c.scale(s, s);
  if (sym === SL_J) { // Joker: goldener Ring um die Blase
    c.strokeStyle = "#FFD23F"; c.lineWidth = 0.16; c.beginPath(); c.arc(0, 0, 1.22, 0, 7); c.stroke();
  }
  mgDrawKind(c, l, r, { t: 0.3, look: [0, 0.15], mood, blink: false, id: sym });
  if (sym === SL_J) { c.font = `800 0.5px ${MFONT}`; c.textAlign = "center"; c.textBaseline = "middle"; c.lineWidth = 0.14; c.strokeStyle = MINK; c.strokeText("Joker", 0, 1.32); c.fillStyle = "#FFD23F"; c.fillText("Joker", 0, 1.32); }
  return (cache[key] = cv);
}
function slRR(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
function slDraw() {
  const S = sl, c = S.ctx, k = S.k; if (!S.w) return;
  c.save(); c.clearRect(0, 0, S.w, S.h);
  if (S.shake > 0) c.translate((Math.random() - 0.5) * S.shake * 12, (Math.random() - 0.5) * S.shake * 8);
  c.translate(S.ox, S.oy); c.scale(k, k);
  const T = S.time, hot = S.spinning || (S.win && S.winT < 2.5);
  // Gehäuse
  const g = c.createLinearGradient(0, 0, 0, 92); g.addColorStop(0, "#155E8C"); g.addColorStop(1, "#0B2A4A");
  slRR(c, 2, 2, 82, 88, 6); c.fillStyle = g; c.fill(); c.lineWidth = 1.4; c.strokeStyle = "#5FE1FF"; c.stroke();
  // Bläschen im Gehäuse
  c.fillStyle = "rgba(127,227,255,.18)";
  for (let i = 0; i < 9; i++) { const y = 88 - ((T * (3 + i % 3) + i * 11) % 80), x = 6 + ((i * 37) % 74) + Math.sin(T + i) * 1.2; c.beginPath(); c.arc(x, y, 0.6 + (i % 3) * 0.4, 0, 7); c.fill(); }
  // Schild oben mit Lauflichtern
  slRR(c, 6, 5, 74, 15, 4); const mg = c.createLinearGradient(0, 5, 0, 20); mg.addColorStop(0, "#2A1458"); mg.addColorStop(1, "#4B1A6E"); c.fillStyle = mg; c.fill();
  c.lineWidth = 0.8; c.strokeStyle = "#FF5FA8"; c.stroke();
  const nb = 22, speed = hot ? 14 : 4;
  for (let i = 0; i < nb; i++) {
    const per = 2 * (74 + 15), d = (i / nb) * per; let x, y;
    if (d < 74) { x = 6 + d; y = 5; } else if (d < 89) { x = 80; y = 5 + d - 74; } else if (d < 163) { x = 80 - (d - 89); y = 20; } else { x = 6; y = 20 - (d - 163); }
    const on = (Math.floor(T * speed) + i) % 3 === 0;
    c.fillStyle = on ? "#FFE680" : "rgba(255,230,128,.25)"; c.beginPath(); c.arc(x, y, on ? 1 : 0.75, 0, 7); c.fill();
  }
  c.textAlign = "center"; c.textBaseline = "middle"; c.font = `800 8.5px ${MFONT}`;
  c.lineWidth = 1.6; c.strokeStyle = "#13304D"; c.strokeText("Aqua Slots", 43, 12.8);
  c.shadowColor = "#FF5FA8"; c.shadowBlur = 6 * k; c.fillStyle = "#FFD23F"; c.fillText("Aqua Slots", 43, 12.8); c.shadowBlur = 0;
  // Walzenfenster
  const wx = 8, wy = 24, ww = 70, wh = 46, gap = 1.5, rw = (ww - 2 * gap) / 3, ch = wh / 3;
  slRR(c, wx - 1.2, wy - 1.2, ww + 2.4, wh + 2.4, 3); c.fillStyle = "#06192E"; c.fill();
  const size = Math.round(Math.min(rw, ch) * k);
  S.reels.forEach((r, i) => {
    const x0 = wx + i * (rw + gap);
    c.save(); slRR(c, x0, wy, rw, wh, 2); c.clip();
    const bg = c.createLinearGradient(0, wy, 0, wy + wh); bg.addColorStop(0, "#CFEFFF"); bg.addColorStop(0.5, "#FFFFFF"); bg.addColorStop(1, "#CFEFFF"); c.fillStyle = bg; c.fillRect(x0, wy, rw, wh);
    const fast = r.state === "spin" || (r.state === "start" && r.t > 0.2) || (r.state === "stop" && r.t / r.dur < 0.35);
    const base = Math.floor(r.p), cy = wy + wh / 2;
    for (let j = base - 2; j <= base + 2; j++) {
      const sym = SL_STRIPS[i][((j % SL_LEN) + SL_LEN) % SL_LEN], y = cy + (r.p - j) * ch;
      if (y < wy - ch || y > wy + wh + ch) continue;
      const winCell = S.win && !S.spinning && Math.abs(r.p - j) < 0.01 && S.win.cells.includes(i);
      const spr = slSprite(sym, winCell ? "happy" : "norm", size), sw = size / k;
      if (fast) { c.globalAlpha = 0.55; c.drawImage(spr, x0 + (rw - sw) / 2, y - sw * 0.65, sw, sw * 1.3); c.globalAlpha = 0.25; c.drawImage(spr, x0 + (rw - sw) / 2, y - sw * 0.65 - ch * 0.3, sw, sw * 1.3); c.globalAlpha = 1; }
      else {
        let sc = 1; if (winCell) sc = 1 + 0.08 * Math.max(0, Math.sin(S.winT * 9)) * Math.max(0, 1 - S.winT / 3);
        if (winCell) { c.fillStyle = `rgba(255,210,63,${0.35 + 0.2 * Math.sin(S.winT * 8)})`; c.fillRect(x0, y - ch / 2, rw, ch); }
        c.drawImage(spr, x0 + (rw - sw * sc) / 2, y - sw * sc / 2, sw * sc, sw * sc);
      }
    }
    // Schatten oben und unten für Tiefe
    const sh = c.createLinearGradient(0, wy, 0, wy + wh); sh.addColorStop(0, "rgba(6,25,46,.55)"); sh.addColorStop(0.22, "rgba(6,25,46,0)"); sh.addColorStop(0.78, "rgba(6,25,46,0)"); sh.addColorStop(1, "rgba(6,25,46,.55)");
    c.fillStyle = sh; c.fillRect(x0, wy, rw, wh);
    c.restore();
  });
  // Gewinnlinie
  const ly = wy + wh / 2, lineHot = S.win && !S.spinning && S.winT < 3;
  c.strokeStyle = lineHot ? (Math.sin(S.winT * 12) > 0 ? "#FFD23F" : "#FF5FA8") : "rgba(255,95,168,.75)"; c.lineWidth = lineHot ? 0.9 : 0.5;
  c.setLineDash(lineHot ? [] : [1.5, 1.2]); c.beginPath(); c.moveTo(wx, ly); c.lineTo(wx + ww, ly); c.stroke(); c.setLineDash([]);
  c.fillStyle = "#FF5FA8";
  c.beginPath(); c.moveTo(wx - 4.2, ly - 2); c.lineTo(wx - 1.6, ly); c.lineTo(wx - 4.2, ly + 2); c.fill();
  c.beginPath(); c.moveTo(wx + ww + 4.2, ly - 2); c.lineTo(wx + ww + 1.6, ly); c.lineTo(wx + ww + 4.2, ly + 2); c.fill();
  // Anzeige unten
  slRR(c, 8, 74, 70, 12, 3); c.fillStyle = "#06192E"; c.fill(); c.strokeStyle = "rgba(95,225,255,.5)"; c.lineWidth = 0.5; c.stroke();
  c.font = `800 5.6px ${MFONT}`; c.shadowColor = S.msgCol; c.shadowBlur = 5 * k; c.fillStyle = S.msgCol;
  c.fillText(S.msg, 43, 80.3, 66); c.shadowBlur = 0;
  // Hebel
  const lv = S.lever, ky = 22 + lv * 36;
  slRR(c, 85, 46, 9, 14, 2.5); c.fillStyle = "#0B2A4A"; c.fill(); c.strokeStyle = "#5FE1FF"; c.lineWidth = 0.8; c.stroke();
  c.strokeStyle = "#C9D6E3"; c.lineWidth = 2.2; c.lineCap = "round"; c.beginPath(); c.moveTo(89.5, 53); c.lineTo(89.5, ky); c.stroke();
  c.strokeStyle = "#13304D"; c.lineWidth = 0.6; c.beginPath(); c.moveTo(90.6, 53); c.lineTo(90.6, ky); c.stroke();
  const kg = c.createRadialGradient(88.4, ky - 1.4, 0.5, 89.5, ky, 4.6); kg.addColorStop(0, "#FFB3D1"); kg.addColorStop(1, "#E8336B");
  c.fillStyle = kg; c.beginPath(); c.arc(89.5, ky, 4.4, 0, 7); c.fill(); c.strokeStyle = "#13304D"; c.lineWidth = 0.7; c.stroke();
  if (!S.spinning && S.time < 6 && !S.st.spins) { c.font = `700 3.2px ${MFONT}`; c.fillStyle = "rgba(255,255,255,.9)"; c.fillText(t("Ziehen"), 89.5, 15 + Math.sin(T * 4) * 0.8); }
  // Muscheln und Sprüche
  for (const p of S.fx) {
    if (p.delay > 0) continue;
    const a = Math.min(1, p.life / 0.4);
    if (p.type === "shell") { c.save(); c.globalAlpha = a; c.translate(p.x, p.y); c.rotate(p.rot); slShell(c, p.s, p.col); c.restore(); }
    else { c.globalAlpha = a; c.font = `800 7px ${MFONT}`; c.lineWidth = 1.5; c.strokeStyle = "#13304D"; c.strokeText(p.text, p.x, p.y, 70); c.fillStyle = "#FFD23F"; c.fillText(p.text, p.x, p.y, 70); c.globalAlpha = 1; }
  }
  // Großes Banner
  if (S.banner) {
    const B = S.banner, u = 1 - B.life / B.max, a = Math.min(1, B.life / 0.3), sc = u < 0.12 ? 0.6 + u / 0.12 * 0.4 : 1;
    c.globalAlpha = a; c.save(); c.translate(43, 47); c.scale(sc, sc);
    slRR(c, -36, -12, 72, 24, 5); c.fillStyle = "rgba(42,20,88,.92)"; c.fill(); c.lineWidth = 1; c.strokeStyle = "#FFD23F"; c.stroke();
    c.font = `800 10px ${MFONT}`; c.lineWidth = 1.8; c.strokeStyle = "#13304D"; c.strokeText(B.text, 0, -3, 66);
    c.shadowColor = "#FF5FA8"; c.shadowBlur = 8 * k; c.fillStyle = "#FFD23F"; c.fillText(B.text, 0, -3, 66); c.shadowBlur = 0;
    c.font = `700 4.6px ${MFONT}`; c.fillStyle = "#FFFFFF"; c.fillText(B.sub, 0, 6.5, 66);
    c.restore(); c.globalAlpha = 1;
  }
  c.restore();
}
function slShell(c, s, col) {
  c.fillStyle = col; c.strokeStyle = "#13304D"; c.lineWidth = s * 0.14;
  c.beginPath(); c.moveTo(0, s * 0.55);
  for (let i = 0; i <= 6; i++) { const a = Math.PI + (i / 6) * Math.PI, r = s * (i % 2 ? 0.95 : 1.05); c.lineTo(Math.cos(a) * r, Math.sin(a) * r * 0.9); }
  c.closePath(); c.fill(); c.stroke();
  c.lineWidth = s * 0.09; for (const a of [-0.9, -0.3, 0.3, 0.9]) { c.beginPath(); c.moveTo(0, s * 0.45); c.lineTo(Math.sin(a) * s * 0.85, -Math.cos(a) * s * 0.8); c.stroke(); }
}
