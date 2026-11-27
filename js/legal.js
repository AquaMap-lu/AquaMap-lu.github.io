"use strict";
/* Rechtsseiten: Sprache wählen, Betreiberangaben aus js/operator.js einsetzen, Sprungmarken */
(function () {
  var LANGS = ["de", "fr", "en", "pt"];
  var asked = new URLSearchParams(location.search).get("lang");
  var saved = null;
  try { saved = JSON.parse(localStorage.getItem("aqua-lang") || "null"); } catch (e) { /* ohne Speicher */ }
  var wanted = asked || saved || (navigator.language || "de").slice(0, 2).toLowerCase();
  var note = document.getElementById("lbnote");
  if (wanted === "lb" && note) note.hidden = false;
  var lang = LANGS.indexOf(wanted) >= 0 ? wanted : "de";

  // Betreiberangaben einsetzen; Platzhalter in eckigen Klammern gelb markieren
  var op = typeof OPERATOR === "object" ? OPERATOR : {};
  document.querySelectorAll("[data-op]").forEach(function (el) {
    var v = op[el.getAttribute("data-op")];
    if (v) el.textContent = v;
    el.classList.toggle("todo", /^\[/.test(el.textContent));
  });
  document.querySelectorAll("[data-op-mail]").forEach(function (a) {
    var m = op.email || "";
    a.textContent = m || a.textContent;
    if (m && !/^\[/.test(m)) a.href = "mailto:" + m; else { a.removeAttribute("href"); a.classList.add("todo"); }
  });

  function show(l) {
    lang = l;
    document.documentElement.lang = l;
    var current = null;
    document.querySelectorAll("article[data-lang]").forEach(function (a) {
      var on = a.getAttribute("data-lang") === l;
      a.hidden = !on;
      if (on) current = a;
      // Sprungmarken (z. B. #gewinnspiel) nur in der sichtbaren Sprache vergeben
      a.querySelectorAll("[data-id]").forEach(function (el) { if (on) el.id = el.getAttribute("data-id"); else el.removeAttribute("id"); });
      // Links zu den anderen Rechtsseiten behalten die Sprache
      a.querySelectorAll("a[href]").forEach(function (link) {
        var h = link.getAttribute("href");
        if (!/^[a-z-]+\.html(\?|#|$)/.test(h)) return;
        var parts = h.split("#");
        link.setAttribute("href", parts[0].split("?")[0] + "?lang=" + l + (parts[1] ? "#" + parts[1] : ""));
      });
    });
    if (current) document.title = current.getAttribute("data-title");
    document.querySelectorAll(".lg-lang button").forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-l") === l)); });
    if (note && l !== "de") note.hidden = true;
  }
  document.querySelectorAll(".lg-lang button").forEach(function (b) {
    b.addEventListener("click", function () {
      show(b.getAttribute("data-l"));
      var u = new URL(location.href); u.searchParams.set("lang", lang); history.replaceState(null, "", u);
    });
  });
  show(lang);
  if (location.hash) {
    var target = document.getElementById(location.hash.slice(1));
    if (target) setTimeout(function () { target.scrollIntoView(); }, 0);
  }
})();
