/* ============================================================
   LEHRER-BEREICH – Die Outsider
   Übersicht und Note, Kapitel freigeben, Kapitel hochladen, KI-Bewertungen prüfen
   ============================================================ */
(function () {
  const { h, $ } = LP;
  const K = window.KURS, C = window.CONFIG;
  const store = LP.createStore(K.id, { rolle: "lehrer" });
  const app = $("#app");
  const ZIEL = C.notenziel || 8500;
  let ALL = [], REL = null, BEW = [], KAPS = [], tab = "uebersicht", msg = "";
  const kaps = () => K.stationen;

  async function gate() {
    if (store.art !== "supabase") return start();
    const me = await store.sitzung();
    if (me?.lehrer) return start();
    if (me) await store.abmelden();
    const em = h("input", { type: "email", class: "login-in", placeholder: "E-Mail", autocomplete: "username" });
    const pw = h("input", { type: "password", class: "login-in", placeholder: "Passwort", autocomplete: "current-password" });
    const err = h("p", { class: "login-err" });
    const btn = h("button", { class: "btn primary", onclick: async () => {
      btn.disabled = true; err.textContent = "";
      const r = await store.anmelden(em.value.trim(), pw.value); btn.disabled = false;
      if (r.fehler) { err.textContent = r.fehler; pw.value = ""; return; }
      if (!r.ich?.lehrer) { await store.abmelden(); err.textContent = "Dieses Konto ist kein Lehrer-Konto."; pw.value = ""; return; }
      start();
    } }, "Anmelden");
    [em, pw].forEach((x) => x.addEventListener("keydown", (e) => e.key === "Enter" && btn.click()));
    app.innerHTML = ""; app.append(h("section", { class: "login" }, h("div", { class: "login-card narrow" }, h("p", { class: "eyebrow" }, "Lehrer-Bereich"), h("h1", {}, K.titel), h("div", { class: "stack" }, em, pw, btn), err)));
  }

  async function load() {
    ALL = await store.allProgress();
    REL = await store.getReleases(); REL.kapitel ||= {}; REL.kapitel["*"] ||= {};
    try { BEW = await store.alleBewertungen(); } catch (e) { console.warn(e); BEW = []; }
    try { KAPS = await store.kapitelListe(); } catch (e) { console.warn(e); KAPS = []; }
  }
  async function start() { await load(); window.addEventListener("focus", async () => { await load(); render(); }); render(); }

  const name = (c) => (String(c).includes("@") ? LP.nameAusEmail(c) : c);
  const eff = (b) => (b.manuell != null ? Number(b.manuell) : Number(b.punkte));
  // beste Server-Punkte pro Kind und Aufgabe
  function serverBest(email) {
    const m = {};
    BEW.filter((b) => b.email === email).forEach((b) => { const v = eff(b); if (!m[b.aufgabe] || v > m[b.aufgabe].p) m[b.aufgabe] = { p: v, max: Number(b.max) }; });
    return m;
  }
  const clientBest = (p) => Object.fromEntries(Object.entries(p.text || {}).map(([k, t]) => [k, { p: t.best || 0, max: t.max }]));

  function render() {
    const bar = $("#topbar"); bar.hidden = false; bar.innerHTML = "";
    const tabs = [["uebersicht", "📊 Übersicht"], ["freigaben", "🔓 Kapitel freigeben"], ["bewertungen", "🤖 KI-Bewertungen"], ["konten", "👥 Konten"]];
    bar.append(h("a", { class: "brand", href: "lehrer.html" }, h("span", { class: "brand-mark" }, "◎"), h("span", {}, h("b", {}, "Lehrer-Bereich"), h("small", {}, `${K.fach} · ${K.titel}`))),
      h("nav", { class: "top-right" }, tabs.map(([k, t]) => h("button", { class: "btn small " + (tab === k ? "primary" : "ghost"), onclick: () => { tab = k; msg = ""; render(); } }, t)), store.abmelden ? h("button", { class: "btn ghost small", onclick: async () => { await store.abmelden(); location.reload(); } }, "Abmelden") : null));
    app.innerHTML = "";
    const w = h("section", { class: "wrap" }); app.append(w);
    if (msg) w.append(h("div", { class: "notice" }, msg));
    ({ uebersicht, freigaben, bewertungen, konten })[tab](w);
  }

  /* ----- Übersicht ----- */
  function uebersicht(w) {
    const rows = ALL.map((p) => {
      const sb = serverBest(p.code), cb = clientBest(p);
      const sumS = Object.values(sb).reduce((s, x) => s + x.p, 0), sumC = Object.values(cb).reduce((s, x) => s + x.p, 0);
      const abw = Object.keys(cb).filter((k) => cb[k].p > (sb[k]?.p ?? 0) + 0.01).length;
      return { p, kaps: (p.stempel || []).filter((x) => x !== "k13").length, aura: p.aura || 0, sumS, sumC, abw };
    }).sort((a, b) => b.aura - a.aura);
    const avg = rows.length ? Math.round(rows.reduce((s, r) => s + r.aura, 0) / rows.length) : 0;
    w.append(h("h1", {}, "Übersicht"),
      h("div", { class: "kpis" }, kpi(rows.length, "Lernende"), kpi(avg.toLocaleString("de-CH"), "Ø Aura"), kpi(Object.values(REL.kapitel["*"]).filter(Boolean).length + " / 13", "Kapitel frei")),
      h("p", { class: "muted small" }, `Note = 1 + 5 × Aura / ${ZIEL.toLocaleString("de-CH")}, auf 0.5 gerundet (Ziel in config.js änderbar). Die Note ist der aktuelle Stand, nicht die Endnote.`),
      h("table", { class: "tbl" }, h("thead", {}, h("tr", {}, ["Name", "Aura", "Note (Stand)", "Rang", "Kapitel komplett", "KI-Punkte Server", "KI-Punkte Browser", "Kontrolle"].map((t) => h("th", {}, t)))),
        h("tbody", {}, rows.map((r) => h("tr", {}, h("td", {}, h("b", {}, name(r.p.code))), h("td", { class: "num" }, r.aura.toLocaleString("de-CH")), h("td", { class: "num" }, LP.notePro(r.aura, ZIEL)), h("td", {}, LP.rangFor(r.aura).icon + " " + LP.rangFor(r.aura).titel), h("td", { class: "num" }, r.kaps + " / 12"), h("td", { class: "num" }, r.sumS), h("td", { class: "num" }, r.sumC),
          h("td", {}, r.abw ? h("span", { class: "pill warn", title: "Im Browser stehen mehr Punkte als der Server vergeben hat" }, `⚠ ${r.abw} Abweichung(en)`) : h("span", { class: "pill ok" }, "ok")))))),
      rows.length ? null : h("p", { class: "muted" }, "Noch keine Lernenden."));
  }
  const kpi = (v, l) => h("div", { class: "kpi" }, h("b", {}, v), h("span", {}, l));

  function buchWahl(id, aktuell) {
    const sel = h("select", { class: "buch-sel", title: "Gilt für alle Aufgaben im Kapitel" },
      h("option", { value: "nein" }, "🙈 Ohne Buch"), h("option", { value: "erlaubt" }, "📖 Buch erlaubt"));
    sel.value = aktuell === "erlaubt" ? "erlaubt" : "nein";
    sel.addEventListener("change", async () => {
      sel.disabled = true;
      try { await store.kapitelBuchRegel(id, sel.value); KAPS = await store.kapitelListe(); msg = "Buch-Regel für " + id.toUpperCase() + " gespeichert."; } catch (e) { msg = "Speichern hat nicht geklappt: " + (e.message || e); }
      render();
    });
    return h("div", { style: "margin-top:6px" }, sel);
  }

  /* ----- Freigaben und Upload ----- */
  function freigaben(w) {
    const geladen = new Map(KAPS.map((k) => [k.id, k]));
    w.append(h("h1", {}, "Kapitel freigeben"), h("p", { class: "muted" }, "Schalter an = alle Lernenden sehen das Kapitel. Ein Kapitel kann nur freigegeben werden, wenn der Inhalt hochgeladen ist."));
    kaps().forEach((s) => {
      const da = geladen.get(s.id), an = !!REL.kapitel["*"][s.id];
      const sw = h("input", { type: "checkbox", class: "switch", checked: an, disabled: !da && !an, title: da ? "" : "Zuerst Inhalt hochladen" });
      sw.addEventListener("change", async () => { REL.kapitel["*"][s.id] = sw.checked; try { await store.saveReleases(REL); msg = ""; } catch (e) { msg = "Speichern der Freigabe hat nicht geklappt: " + (e.message || e); } render(); });
      w.append(h("div", { class: "frei-row" }, h("div", {}, h("b", {}, s.nr === "★" ? "Schlussaufgabe" : "Kapitel " + s.nr), da?.titel ? " · " + da.titel : "", h("br"), da ? h("span", { class: "pill ok" }, "Inhalt hochgeladen") : h("span", { class: "pill" }, "Inhalt fehlt"), da ? buchWahl(s.id, da.buch) : null), sw, h("span", { class: "muted small" }, an ? "frei" : "gesperrt")));
    });
    const inp = h("input", { type: "file", accept: ".json,application/json", multiple: true });
    const out = h("div", {});
    inp.addEventListener("change", async () => {
      out.innerHTML = "";
      for (const f of inp.files) {
        try {
          const d = JSON.parse(await f.text());
          if (!/^k\d\d$/.test(d.id || "") || !Array.isArray(d.bloecke)) throw new Error("Das ist keine Kapitel-Datei (id oder bloecke fehlt).");
          await store.kapitelHochladen(d.id, d);
          out.append(h("p", {}, "✅ " + f.name + " → " + (d.titel || d.id) + " hochgeladen."));
        } catch (e) { out.append(h("p", { class: "login-err" }, "⚠️ " + f.name + ": " + (e.message || e))); }
      }
      KAPS = await store.kapitelListe(); setTimeout(render, 1500);
    });
    w.append(h("div", { class: "panel" }, h("h2", {}, "📥 Kapitel hochladen oder aktualisieren"), h("p", {}, "Wähle die Datei(en) aus dem Ordner «Kapitel-Inhalte» (z. B. k01.json). Du kannst mehrere auf einmal wählen. Neu hochladen ersetzt die alte Fassung."), inp, out));
  }

  /* ----- KI-Bewertungen ----- */
  function bewertungen(w) {
    w.append(h("h1", {}, "KI-Bewertungen"), h("p", { class: "muted" }, "Hier siehst du jeden bewerteten Text. Du kannst die Punkte ändern, dann zählt deine Zahl."));
    if (!BEW.length) { w.append(h("p", { class: "muted" }, "Noch keine Bewertungen.")); return; }
    BEW.slice(0, 150).forEach((b) => {
      const inp = h("input", { type: "number", step: "0.5", min: 0, max: b.max, value: b.manuell ?? "", placeholder: String(b.punkte), style: "width:70px" });
      const bt = h("button", { class: "btn small", onclick: async () => { try { await store.bewertungManuell(b.id, inp.value === "" ? null : Number(inp.value)); BEW = await store.alleBewertungen(); msg = "Gespeichert."; render(); } catch (e) { msg = "Fehler: " + (e.message || e); render(); } } }, "Punkte setzen");
      w.append(h("div", { class: "panel" }, h("p", {}, h("b", {}, name(b.email)), ` · ${b.aufgabe} · Versuch ${b.versuch} · `, h("b", {}, `${b.punkte} von ${b.max}`), b.manuell != null ? h("span", { class: "pill warn" }, " von dir: " + b.manuell) : null, h("span", { class: "muted small" }, " · " + LP.fmtDate(new Date(b.ts).getTime()))),
        h("div", { class: "antwort-box" }, b.antwort), h("p", { class: "small" }, "🤖 ", [b.rueckmeldung?.stark, b.rueckmeldung?.fehlt, b.rueckmeldung?.tipp].filter(Boolean).join(" · ")), h("p", {}, "Eigene Punkte: ", inp, " ", bt)));
    });
  }

  /* ----- Konten ----- */
  function konten(w) {
    w.append(h("h1", {}, "Konten"));
    if (!store.passwortSetzen) { w.append(h("p", { class: "muted" }, "Nur mit Server verfügbar.")); return; }
    if (!ALL.length) w.append(h("p", { class: "muted" }, "Noch keine Lernenden."));
    ALL.forEach((p) => w.append(h("div", { class: "frei-row" }, h("b", {}, p.code),
      h("button", { class: "btn small", onclick: async () => { const pw = prompt("Neues Passwort für " + p.code + " (mind. 6 Zeichen):"); if (!pw) return; try { await store.passwortSetzen(p.code, pw); msg = "Passwort gesetzt."; } catch (e) { msg = "Fehler: " + (e.message || e); } render(); } }, "Passwort setzen"),
      h("button", { class: "btn small danger", onclick: async () => { if (!confirm("Konto von " + p.code + " samt Fortschritt löschen?")) return; try { await store.kontoLoeschen(p.code); await load(); msg = "Gelöscht."; } catch (e) { msg = "Fehler: " + (e.message || e); } render(); } }, "Konto löschen"))));
  }

  gate();
})();
