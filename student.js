/* ============================================================
   SCHÜLER-ANSICHT – Die Outsider
   ============================================================ */
(function () {
  const { h, $ } = LP;
  const K = window.KURS, C = window.CONFIG;
  const store = LP.createStore(K.id);
  const app = $("#app");
  const ZIEL = C.notenziel || 8500;
  let code = null, P = null, CH = {};

  window.addEventListener("lp-netz", (e) => {
    let b = $("#netz"); if (!b) { b = h("div", { id: "netz", class: "netz", role: "status" }, "⚠️ Keine Verbindung zum Server. Dein Fortschritt ist auf diesem Gerät zwischengespeichert und wird später übertragen."); document.body.append(b); }
    b.hidden = e.detail.ok;
  });

  /* ---------- Start ---------- */
  async function boot() {
    document.title = `${K.titel} · ${K.fach}`;
    if (store.sitzung) { const me = await store.sitzung(); if (me) await loadUser(me.email); }
    else { try { code = localStorage.getItem(`lp:${K.id}:current`); } catch (e) {} if (code) await loadUser(code); }
    window.addEventListener("hashchange", route);
    window.addEventListener("focus", async () => { if (code) { await ladeKapitel(); route(true); } });
    route();
  }
  async function ladeKapitel() { const k = await store.getKapitel(); if (k) CH = k; }
  async function loadUser(c) {
    code = c;
    const vorhanden = await store.getProgress(c);
    P = vorhanden || LP.emptyProgress(c);
    P.text ||= {}; P.ergebnisse ||= {}; P.stempel ||= []; P.abzeichen ||= []; P.verlauf ||= [];
    if (!vorhanden && store.sitzung) await store.saveProgress(c, P);
    await ladeKapitel();
    try { localStorage.setItem(`lp:${K.id}:current`, c); } catch (e) {}
  }
  const save = () => store.saveProgress(code, P);
  async function logout() { if (store.abmelden) await store.abmelden(); try { localStorage.removeItem(`lp:${K.id}:current`); } catch (e) {} code = null; P = null; CH = {}; location.hash = ""; route(); }

  /* ---------- Hilfen ---------- */
  const tasksOf = (id) => (CH[id]?.bloecke || []).filter((b) => b.typ === "aufgabe").map((b) => b.ex);
  const isDone = (ex) => (ex.typ === "text" ? !!P.text[ex.id]?.versuche?.length : !!P.ergebnisse[ex.id]?.fertig);
  function status(id) {
    const t = tasksOf(id).filter((e) => !e.zusatz), d = t.filter(isDone).length;
    return { total: t.length, done: d, pct: t.length ? Math.round((d / t.length) * 100) : 0, komplett: t.length > 0 && d === t.length };
  }
  const stationById = (id) => K.stationen.find((s) => s.id === id);

  function route(still) {
    if (!still) window.scrollTo(0, 0);
    if (!code) return viewLogin();
    renderTop();
    const [v, id] = location.hash.replace(/^#\/?/, "").split("/");
    if (v === "kapitel" && stationById(id)) return viewKapitel(id);
    if (v === "pass") return viewPass();
    return viewHome();
  }

  function renderTop() {
    const bar = $("#topbar"), r = LP.rangFor(P.aura);
    bar.innerHTML = "";
    bar.append(
      h("a", { class: "brand", href: "#" }, h("span", { class: "brand-mark" }, "◎"), h("span", {}, h("b", {}, K.titel), h("small", {}, K.fach))),
      h("div", { class: "top-right" },
        h("a", { class: "aura-pill", href: "#pass", title: "Dein Aura-Pass" }, h("span", { class: "orb" }), h("b", { id: "auraNum" }, P.aura.toLocaleString("de-CH")), h("span", { class: "lbl" }, "Aura")),
        h("span", { class: "rank-pill", title: "Dein Rang" }, r.icon + " " + r.titel),
        h("span", { class: "code-pill", title: code }, store.sitzung ? LP.nameAusEmail(code) : code),
        h("button", { class: "btn ghost small", type: "button", onclick: logout }, "Abmelden")));
    bar.hidden = false;
  }

  /* ---------- Login ---------- */
  function viewLogin() {
    $("#topbar").hidden = true;
    const err = h("p", { class: "login-err", role: "alert" });
    const card = h("div", { class: "login-card" }, h("p", { class: "eyebrow" }, `${C.schule || ""} · ${K.fach}`), h("h1", {}, K.titel), h("p", { class: "lead" }, K.untertitel));
    if (store.sitzung) {
      let neu = false;
      const d = C.schulDomain || "";
      const em = h("input", { class: "login-in", type: "email", placeholder: d ? `vorname.nachname@${d}` : "Schul-E-Mail", autocomplete: "username", autocapitalize: "none", spellcheck: "false" });
      const pw = h("input", { class: "login-in", type: "password", placeholder: "Passwort", autocomplete: "current-password" });
      const pw2 = h("input", { class: "login-in", type: "password", placeholder: "Passwort nochmals", autocomplete: "new-password", hidden: true });
      const info = h("p", { class: "muted small" }), btn = h("button", { class: "btn primary", type: "button" }), um = h("button", { class: "linkbtn", type: "button" }), lbl = h("label", { class: "lbl" });
      const setMode = (n) => { neu = n; err.textContent = ""; pw2.hidden = !n; lbl.textContent = n ? "Konto erstellen (nur beim ersten Mal)" : "Anmelden"; btn.textContent = n ? "Konto erstellen →" : "Los geht's →"; um.textContent = n ? "Ich habe schon ein Konto – anmelden" : "Zum ersten Mal hier? Konto erstellen"; info.textContent = n ? "Wähle ein eigenes Passwort (mind. 6 Zeichen), nicht dein Schul-Passwort. Schreib es dir auf." : "Passwort vergessen? Deine Lehrperson kann es zurücksetzen."; };
      const go = async () => {
        const e = LP.normEmail(em.value);
        if (!LP.emailOk(e)) { err.textContent = d ? `Bitte deine Schul-E-Mail eingeben (…@${d}).` : "Bitte eine gültige E-Mail eingeben."; return; }
        if (pw.value.length < 6) { err.textContent = "Das Passwort hat mindestens 6 Zeichen."; return; }
        if (neu && pw.value !== pw2.value) { err.textContent = "Die beiden Passwörter sind nicht gleich."; return; }
        btn.disabled = true; err.textContent = "";
        const r = neu ? await store.registrieren(e, pw.value) : await store.anmelden(e, pw.value);
        btn.disabled = false;
        if (r.fehler) { err.textContent = r.fehler; return; }
        await loadUser(r.ich.email); location.hash = ""; route();
      };
      btn.addEventListener("click", go); um.addEventListener("click", () => setMode(!neu));
      [em, pw, pw2].forEach((x) => x.addEventListener("keydown", (ev) => { if (ev.key === "Enter") go(); }));
      setMode(false);
      card.append(lbl, h("div", { class: "stack" }, em, pw, pw2, btn), err, um, info);
    } else {
      const inp = h("input", { class: "login-in", placeholder: "Dein Name (Testmodus)", autocomplete: "off" });
      const go = async () => { const c = inp.value.trim().toLowerCase(); if (!c) return; await loadUser(c); location.hash = ""; route(); };
      inp.addEventListener("keydown", (e) => e.key === "Enter" && go());
      card.append(h("div", { class: "stack" }, inp, h("button", { class: "btn primary", onclick: go }, "Los geht's →")), h("p", { class: "muted small" }, "Testmodus ohne Server."));
    }
    app.innerHTML = "";
    app.append(h("section", { class: "login" }, h("div", { class: "login-art" }, h("img", { src: "assets/bilder/cover-outsider.jpg", alt: "Buchcover «Die Outsider»", style: "max-width:260px;width:60%;border-radius:6px;box-shadow:0 12px 34px rgba(0,0,0,.3);transform:rotate(-3deg)" }), h("p", { class: "muted small", style: "text-align:center" }, "Cover: dtv")), card));
  }

  /* ---------- Startseite ---------- */
  function viewHome() {
    $("#topbar").hidden = false;
    const r = LP.rangFor(P.aura), pct = Math.min(100, Math.round((P.aura / ZIEL) * 100));
    app.innerHTML = "";
    const grid = h("div", { class: "kap-grid" });
    for (const s of K.stationen) {
      const d = CH[s.id], titel = d?.titel;
      if (!d) { grid.append(h("div", { class: "kap zu" }, h("span", { class: "ic" }, "🔒"), h("span", { class: "nr" }, s.nr === "★" ? "Zum Schluss" : "Kapitel " + s.nr), h("h3", {}, s.nr === "★" ? "Schlussaufgabe" : "Noch nicht freigegeben"), h("small", {}, "Deine Lehrperson schaltet es frei."))); continue; }
      const st = status(s.id);
      grid.append(h("a", { class: "kap" + (P.stempel.includes(s.id) ? " fertig" : ""), href: "#kapitel/" + s.id },
        h("span", { class: "ic" }, P.stempel.includes(s.id) ? "🏁" : d.icon || s.icon), h("span", { class: "nr" }, s.nr === "★" ? "Zum Schluss" : "Kapitel " + s.nr), h("h3", {}, titel || s.titel),
        h("div", { class: "st-progress" }, h("div", { class: "bar" }, h("i", { style: `width:${st.pct}%` })), h("small", {}, `${st.done} von ${st.total} Aufgaben`))));
    }
    app.append(h("section", { class: "wrap" },
      h("div", { class: "hero" },
        h("img", { src: "assets/bilder/cover-outsider.jpg", alt: "Buchcover «Die Outsider»" }),
        h("div", {}, h("h1", {}, K.titel), h("p", {}, K.untertitel), h("p", { class: "quelle" }, "Cover: dtv"),
          h("div", { class: "goal" }, h("b", {}, `${r.icon} ${r.titel}`), h("div", { class: "bar" }, h("i", { style: `width:${pct}%` })), h("small", {}, `${P.aura.toLocaleString("de-CH")} Aura gesammelt`)))),
      h("figure", { class: "gang" }, h("img", { src: "assets/bilder/gang.jpg", alt: "Die Gang: Steve, Darry, Johnny, Dally, Ponyboy, Soda und Two-Bit" })),
      h("h2", {}, "Deine Kapitel"),
      h("p", { class: "muted" }, "Lies zuerst das Kapitel im Buch. Dann löst du die Aufgaben hier. Neue Kapitel schaltet deine Lehrperson frei."),
      grid,
      h("p", { style: "margin-top:20px" }, h("a", { class: "btn", href: "#pass" }, "🏅 Mein Aura-Pass"))));
  }

  /* ---------- Kapitel ---------- */
  function viewKapitel(id) {
    const d = CH[id], s = stationById(id);
    app.innerHTML = "";
    if (!d) { app.append(h("section", { class: "panel center" }, h("h1", {}, "🔒 Noch nicht freigegeben"), h("p", {}, "Deine Lehrperson schaltet dieses Kapitel frei."), h("a", { class: "btn", href: "#" }, "Zurück"))); return; }
    const st = status(id);
    const toc = h("ul", { class: "kap-toc" });
    const wrap = h("section", { class: "wrap" },
      h("p", {}, h("a", { href: "#" }, "← Alle Kapitel")),
      h("div", { class: "kap-head" },
        h("p", { class: "eyebrow" }, s.nr === "★" ? "Schlussaufgabe" : `Kapitel ${s.nr} · ${K.fach}`), h("h1", {}, d.titel),
        d.intro ? h("div", { html: d.intro }) : null,
        h("p", { class: "buch-regel " + (d.buch === "erlaubt" ? "ja" : "nein") }, d.buch === "erlaubt" ? "📖 In diesem Kapitel ist das Buch erlaubt." : "🙈 In diesem Kapitel löst du alles ohne Buch."),
        h("div", { class: "st-progress" }, h("div", { class: "bar" }, h("i", { style: `width:${st.pct}%` })), h("span", { class: "muted small" }, `${st.done} / ${st.total} Aufgaben`)),
        toc));
    app.append(wrap);
    (d.bloecke || []).forEach((b) => {
      if (b.typ === "text") wrap.append(h("div", { class: "block" }, b.titel ? h("h3", {}, b.titel) : null, h("div", { html: b.html })));
      else if (b.typ === "merke") wrap.append(h("div", { class: "merke" }, h("span", { class: "merke-l" }, b.label || "Merke"), h("div", { html: b.html })));
      else if (b.typ === "aufgabe") {
        const holder = h("div", { class: "block", id: "blk-" + b.ex.id }); wrap.append(holder); mountEx(holder, b.ex, id);
        toc.append(h("li", {}, h("a", { id: "t-" + b.ex.id, href: "#", onclick: (e) => { e.preventDefault(); holder.scrollIntoView({ behavior: "smooth" }); } }, (isDone(b.ex) ? "✅ " : "") + b.ex.titel)));
      }
    });
    wrap.append(h("div", { class: "kap-done", id: "kap-done", hidden: !P.stempel.includes(id) }, h("div", { class: "big" }, "🏁"), h("b", {}, "Kapitel geschafft!"), h("p", { class: "muted" }, `+${LP.AURA.kapitelBonus} Aura Bonus. Bereit fürs nächste Kapitel im Buch?`), h("a", { class: "btn primary", href: "#" }, "Zur Übersicht")));
  }

  function mountEx(holder, ex, kapId) {
    LP.mountExercise(holder, ex, {
      code, kapitel: kapId,
      ergebnis: P.ergebnisse[ex.id],
      get text() { return P.text[ex.id]; },
      loesungFrei: false,
      bewerten: (payload) => store.bewerten(payload),
      async onBewertet(e) {
        const stt = (P.text[ex.id] ||= { versuche: [], aura: 0 });
        stt.versuche.push(e);
        const best = Math.max(...stt.versuche.map((v) => v.punkte));
        const auraMax = ex.aura || LP.AURA.textMax;
        const neu = Math.round((best / e.max) * auraMax), delta = neu - (stt.aura || 0);
        stt.aura = neu; stt.max = e.max; stt.best = best;
        if (delta > 0) addAura(delta, ex.titel);
        await afterChange(kapId, ex);
      },
      async onResult(res) {
        if (P.ergebnisse[ex.id]?.fertig) return;
        P.ergebnisse[ex.id] = res;
        addAura(res.aura, ex.titel);
        if (res.fehler === 0 && !res.aufgedeckt) P.serie = (P.serie || 0) + 1; else P.serie = 0;
        if (!res.aufgedeckt) P.ohneHilfe = (P.ohneHilfe || 0) + 1;
        if (P.serie === 3) addAura(LP.AURA.serieBonus, "Bonus: 3 in Folge fehlerfrei 🔥");
        if (res.fehler === 0 && !res.aufgedeckt) confetti();
        await afterChange(kapId, ex);
      },
    });
  }

  function addAura(n, text) {
    if (!n) return;
    P.aura += n; P.verlauf.unshift({ ts: Date.now(), aura: n, text }); P.verlauf = P.verlauf.slice(0, 80);
    floatAura(n);
  }
  async function afterChange(kapId, ex) {
    const st = status(kapId);
    if (st.komplett && !P.stempel.includes(kapId)) {
      P.stempel.push(kapId);
      addAura(LP.AURA.kapitelBonus, `Kapitel «${CH[kapId]?.titel || kapId}» geschafft 🏁`);
      toast(`🏁 Kapitel geschafft! +${LP.AURA.kapitelBonus} Aura Bonus.`); confetti(true);
      const kd = $("#kap-done"); if (kd) kd.hidden = false;
    }
    checkBadges();
    await save(); renderTop();
    const bar = $(".kap-head .bar i"); if (bar) bar.style.width = st.pct + "%";
    const sp = $(".kap-head .st-progress span"); if (sp) sp.textContent = `${st.done} / ${st.total} Aufgaben`;
    const a = document.getElementById("t-" + ex.id); if (a && !a.textContent.startsWith("✅")) a.textContent = "✅ " + ex.titel;
  }
  function checkBadges() {
    const has = new Set(P.abzeichen);
    const give = (id) => { if (!has.has(id)) { has.add(id); P.abzeichen.push(id); const a = LP.ABZEICHEN.find((x) => x.id === id); if (a) toast(`${a.icon} Neues Abzeichen: <b>${a.titel}</b> – ${a.text}`); } };
    const res = Object.values(P.ergebnisse).filter((r) => r.fertig);
    if (res.length + Object.keys(P.text).length >= 1) give("erster-schritt");
    if (res.some((r) => r.fehler === 0 && !r.aufgedeckt)) give("volltreffer");
    if ((P.serie || 0) >= 3) give("serie");
    if ((P.ohneHilfe || 0) >= 10) give("ohne-hilfe");
    if (Object.values(P.text).some((t) => t.max && t.best / t.max >= 0.8)) give("schreiber");
    if (Object.keys(P.ergebnisse).some((k) => /^k\d\d-kw/.test(k) && P.ergebnisse[k].fertig)) give("detektiv");
    const kaps = P.stempel.filter((x) => x !== "k13").length;
    if (kaps >= 1) give("kapitel"); if (kaps >= 6) give("halbzeit"); if (kaps >= 12) give("golden");
  }

  /* ---------- Aura-Pass ---------- */
  function viewPass() {
    $("#topbar").hidden = false;
    const r = LP.rangFor(P.aura);
    app.innerHTML = "";
    app.append(h("section", { class: "wrap" },
      h("p", {}, h("a", { href: "#" }, "← Alle Kapitel")),
      h("h1", {}, "🏅 Dein Aura-Pass"),
      h("div", { class: "panel" }, h("h2", {}, `${r.icon} ${r.titel}`), h("p", {}, h("b", {}, P.aura.toLocaleString("de-CH")), " Aura gesammelt. ", r.next ? `Noch ${(r.next.ab - P.aura).toLocaleString("de-CH")} bis «${r.next.titel}».` : "Höchster Rang erreicht!"),
        h("div", { class: "bar" }, h("i", { style: `width:${Math.min(100, Math.round((P.aura / ZIEL) * 100))}%` })), h("small", { class: "muted" }, `Ziel: ${ZIEL.toLocaleString("de-CH")} Aura`)),
      h("h2", {}, "Abzeichen"),
      h("div", { class: "badges" }, LP.ABZEICHEN.map((a) => h("div", { class: "badge" + (P.abzeichen.includes(a.id) ? " got" : ""), title: a.text }, h("span", { class: "b-ic" }, a.icon), h("b", {}, a.titel), h("small", {}, a.text)))),
      h("h2", {}, "So sammelst du Aura"),
      h("ul", { class: "rules" },
        h("li", {}, h("b", {}, "bis 100"), " Quiz und Rätsel: Fehler beim ersten Prüfen kosten 10 Aura."),
        h("li", {}, h("b", {}, "bis 150"), " Schreibaufgaben: Die KI bewertet, ob du das Buch verstanden hast. Die Rechtschreibung zählt nicht. Du hast 2 Versuche, der beste zählt."),
        h("li", {}, h("b", {}, "+50"), " Kapitel komplett."),
        h("li", {}, h("b", {}, "+30"), " 3 Aufgaben in Folge fehlerfrei.")),
      h("h2", {}, "Verlauf"),
      h("ul", { class: "verlauf" }, P.verlauf.slice(0, 25).map((v) => h("li", {}, h("b", {}, "+" + v.aura), " " + v.text, h("span", { class: "muted small" }, " · " + LP.fmtDate(v.ts)))))));
  }

  function floatAura(n) {
    const el = h("div", { class: "float-aura" }, `+${n} Aura`); document.body.append(el); setTimeout(() => el.remove(), 1800);
    const num = $("#auraNum"); if (num) { num.textContent = P.aura.toLocaleString("de-CH"); num.parentElement.classList.remove("pulse"); void num.offsetWidth; num.parentElement.classList.add("pulse"); }
  }
  function toast(html) { let w = $("#toasts"); if (!w) { w = h("div", { id: "toasts" }); document.body.append(w); } const t = h("div", { class: "toast", html }); w.append(t); setTimeout(() => t.classList.add("out"), 4800); setTimeout(() => t.remove(), 5400); }
  function confetti(big) {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const colors = ["#e8661f", "#1f6fb5", "#ffd36b", "#fff", "#2a9d8f"], n = big ? 90 : 40;
    for (let i = 0; i < n; i++) { const c = h("i", { class: "confetti", style: `left:${50 + (Math.random() - 0.5) * (big ? 90 : 40)}vw;background:${colors[i % colors.length]};--dx:${(Math.random() - 0.5) * 300}px;--r:${Math.random() * 720}deg;animation-delay:${Math.random() * 0.2}s` }); document.body.append(c); setTimeout(() => c.remove(), 2200); }
  }

  boot();
})();
