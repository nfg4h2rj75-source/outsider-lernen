/* ============================================================
   DIE OUTSIDER – Erweiterungen zum Grundgerüst
   Aura-Regeln, Ränge, Abzeichen, Speicher für Kapitel und KI-Bewertung,
   Aufgabentypen «text» (KI-bewertet) und «kreuzwort».
   ============================================================ */
(function () {
  const { h, $, $$ } = LP;

  /* ---------- Regeln ---------- */
  LP.AURA = {
    proFehler: [100, 80, 60, 40, 20],   // 0 Fehler = 100, 1 = 80, 2 = 60, 3 = 40, ab 4 Fehlern = 20
    mitAufdecken: 10,
    textMax: 150,                        // Standard für Textaufgaben (pro Aufgabe einstellbar: ex.aura)
    kapitelBonus: 50,
    serieBonus: 30,
  };
  LP.RAENGE = [
    { ab: 0, titel: "Fremde:r im Viertel", icon: "🚶" },
    { ab: 700, titel: "Greaser-Lehrling", icon: "🧴" },
    { ab: 1500, titel: "Kinofan wie Ponyboy", icon: "🎬" },
    { ab: 2500, titel: "Mechaniker:in bei Steve", icon: "🔧" },
    { ab: 3600, titel: "Spassvogel wie Two-Bit", icon: "😎" },
    { ab: 5000, titel: "Sonnenuntergang-Beobachter:in", icon: "🌇" },
    { ab: 6500, titel: "Bruder oder Schwester wie Soda", icon: "🤝" },
    { ab: 8500, titel: "Bleib golden", icon: "✨" },
  ];
  LP.ABZEICHEN = [
    { id: "erster-schritt", titel: "Erster Schritt", text: "Erste Aufgabe gelöst", icon: "👟" },
    { id: "volltreffer", titel: "Volltreffer", text: "Eine Aufgabe ohne Fehler", icon: "🎯" },
    { id: "serie", titel: "Heisse Serie", text: "3 Aufgaben in Folge fehlerfrei", icon: "🔥" },
    { id: "ohne-hilfe", titel: "Ohne Netz", text: "10 Aufgaben ohne Aufdecken", icon: "🪂" },
    { id: "schreiber", titel: "Gute Schreiber:in", text: "Eine Textaufgabe mit mindestens 80 % bewertet", icon: "✍️" },
    { id: "detektiv", titel: "Buchdetektiv:in", text: "Ein Kreuzworträtsel gelöst", icon: "🔎" },
    { id: "kapitel", titel: "Kapitel geschafft", text: "Ein Kapitel komplett", icon: "🏁" },
    { id: "halbzeit", titel: "Halbzeit", text: "6 Kapitel komplett", icon: "⏱️" },
    { id: "golden", titel: "Bleib golden", text: "Alle 12 Kapitel komplett", icon: "✨" },
  ];
  LP.emptyProgress = (code) => ({ code, aura: 0, ergebnisse: {}, text: {}, abzeichen: [], stempel: [], serie: 0, ohneHilfe: 0, verlauf: [], created: Date.now() });
  LP.TYP_LABEL.text = "Schreiben";
  LP.TYP_LABEL.kreuzwort = "Kreuzworträtsel";
  LP.notePro = (aura, ziel) => {
    const z = ziel || window.CONFIG?.notenziel || 8500;
    return Math.min(6, Math.max(1, Math.round((1 + (5 * aura) / z) * 2) / 2));
  };

  /* ---------- Speicher: Kapitel, Bewertung ---------- */
  const orig = LP.createStore;
  LP.createStore = function (kursId, opt) {
    const s = orig(kursId, opt);
    const sb = s._sb;
    const lk = (k) => `lp:${kursId}:${k}`;
    const rd = (k, fb) => { try { const v = localStorage.getItem(lk(k)); return v ? JSON.parse(v) : fb; } catch (e) { return fb; } };
    const wr = (k, v) => { try { localStorage.setItem(lk(k), JSON.stringify(v)); } catch (e) {} };
    const fehlerText = async (error) => { let m = ""; try { m = (await error.context?.json())?.fehler || ""; } catch (e) {} return m; };

    // Lernende: freigegebene Kapitel (id → Inhalt). null = nicht erreichbar.
    s.getKapitel = async function () {
      if (sb) {
        try { const { data, error } = await sb.rpc("lp_meine_kapitel", { p_kurs: kursId }); if (error) throw error; return data || {}; }
        catch (e) { console.warn("Kapitel konnten nicht geladen werden", e); return null; }
      }
      // Testmodus ohne Server: Inhalte aus dem Ordner kapitel-inhalte/ (nur zum Testen)
      const rel = await s.getReleases();
      const frei = Object.assign({}, rel?.kapitel?.["*"] || {});
      const out = {};
      const lok = rd("inhalt", {});
      for (const st of window.KURS.stationen) if (frei[st.id] && lok[st.id]) out[st.id] = lok[st.id];
      else if (frei[st.id]) { try { const r = await fetch(`kapitel-inhalte/${st.id}.json`); if (r.ok) out[st.id] = await r.json(); } catch (e) {} }
      return out;
    };
    // Lehrperson: Kapitel hochladen / auflisten
    s.kapitelHochladen = async function (id, data) {
      if (sb) { const { error } = await sb.from("lp_inhalt").upsert({ kurs: kursId, kapitel: id, data, updated: new Date().toISOString() }, { onConflict: "kurs,kapitel" }); if (error) throw error; return true; }
      const all = rd("inhalt", {}); all[id] = data; wr("inhalt", all); return true;
    };
    s.kapitelListe = async function () {
      if (sb) { const { data, error } = await sb.from("lp_inhalt").select("kapitel,updated,data->titel,data->buch").eq("kurs", kursId); if (error) throw error; return data.map((r) => ({ id: r.kapitel, updated: r.updated, titel: r.titel, buch: r.buch })); }
      return Object.entries(rd("inhalt", {})).map(([id, d]) => ({ id, titel: d.titel, buch: d.buch, updated: null }));
    };
    // Lehrer: Buch-Regel eines Kapitels ändern (gilt für alle Aufgaben darin)
    s.kapitelBuchRegel = async function (id, regel) {
      let d;
      if (sb) { const { data, error } = await sb.from("lp_inhalt").select("data").eq("kurs", kursId).eq("kapitel", id).single(); if (error) throw error; d = data.data; }
      else d = rd("inhalt", {})[id];
      if (!d) throw new Error("Kapitel nicht gefunden");
      d.buch = regel; (d.bloecke || []).forEach((b) => { if (b.typ === "aufgabe") b.ex.buch = regel; });
      return s.kapitelHochladen(id, d);
    };
    // Lernende: Text bewerten lassen (KI, auf dem Server)
    s.bewerten = async function (payload) {
      if (sb) {
        try {
          const { data, error } = await sb.functions.invoke("lp-bewerten", { body: Object.assign({ kurs: kursId }, payload) });
          if (error) return { fehler: (await fehlerText(error)) || "Die Bewertung ist im Moment nicht verfügbar. Versuch es später nochmals." };
          return data?.max ? data : { fehler: data?.fehler || "Keine Bewertung erhalten." };
        } catch (e) { console.warn(e); return { fehler: "Keine Verbindung zum Server." }; }
      }
      // Testmodus: einfache Näherung, KEINE echte KI
      const n = String(payload.text || "").split(/\s+/).filter(Boolean).length, max = payload.testMax || 6;
      const vers = (rd("testbew", {})[payload.aufgabe] || 0) + 1;
      if (vers > 2) return { fehler: "Du hast diese Aufgabe schon 2-mal bewerten lassen. Der beste Versuch zählt." };
      const all = rd("testbew", {}); all[payload.aufgabe] = vers; wr("testbew", all);
      const punkte = Math.min(max, Math.round(Math.min(1, n / 40) * max * 2) / 2);
      return { punkte, max, versuch: vers, versucheMax: 2, stark: "Testmodus: Das ist eine Näherung, keine echte KI.", fehlt: n < 40 ? "Etwas mehr Details wären gut." : "", tipp: n < 40 ? "Schreib ein paar Sätze mehr." : "", test: true };
    };
    // Lehrperson: alle KI-Bewertungen
    s.alleBewertungen = async function () {
      if (sb) { const { data, error } = await sb.from("lp_bewertungen").select("*").eq("kurs", kursId).order("ts", { ascending: false }).limit(2000); if (error) throw error; return data; }
      return [];
    };
    s.bewertungManuell = async function (id, punkte) {
      if (!sb) return false;
      const { error } = await sb.from("lp_bewertungen").update({ manuell: punkte }).eq("id", id); if (error) throw error; return true;
    };
    return s;
  };

  /* ---------- Buch-Hinweis bei jeder Aufgabe ---------- */
  function buchTag(ex) {
    if (ex.buch === "erlaubt") return h("span", { class: "tag buch" }, "📖 Buch erlaubt");
    if (ex.buch === "nein") return h("span", { class: "tag ohne" }, "🧠 Ohne Buch");
    return null;
  }

  /* ---------- Textaufgabe (KI-bewertet) ---------- */
  function mountText(container, ex, ctx) {
    container.innerHTML = "";
    const stf = () => ctx.text;                            // { versuche: [...] } (immer der aktuelle Stand)
    const max = (ex.bewertung?.kriterien || []).reduce((s, c) => s + c.punkte, 0) || 1;
    const auraMax = ex.aura || LP.AURA.textMax;
    const auraFuer = (p) => Math.round((p / max) * auraMax);
    const card = h("article", { class: "ex ex-text", id: "ex-" + ex.id });
    const badge = h("span", { class: "aura-badge" });
    card.append(h("header", { class: "ex-head" },
      h("div", { class: "ex-meta" }, h("span", { class: "ex-type" }, LP.TYP_LABEL.text), buchTag(ex), ex.dauer ? h("span", { class: "tag" }, "⏱ " + ex.dauer) : null),
      h("h4", { class: "ex-title" }, ex.titel), badge));
    if (ex.auftrag) card.append(h("div", { class: "ex-task", html: ex.auftrag }));
    card.append(h("p", { class: "muted small spell-note" }, "✍️ Die Rechtschreibung zählt hier nicht. Bewertet wird, ob du das Buch verstanden hast."));
    if (ex.zeigeKriterien !== false) card.append(h("details", { class: "tipp" }, h("summary", {}, "🎯 Worauf wird geachtet?"), h("ul", { class: "krit" }, ex.bewertung.kriterien.map((c) => h("li", {}, c.text)))));
    const body = h("div", { class: "ex-body" }), foot = h("footer", { class: "ex-foot" }), res = h("div", { class: "bew-box" });
    card.append(body, res, foot);
    container.append(card);

    const felder = (ex.felder || []).map((f) => (typeof f === "string" ? { label: f } : f));
    const letzter = stf()?.versuche?.[stf().versuche.length - 1];
    let tas;
    if (felder.length) tas = felder.map((f, i) => { const ta = h("textarea", { class: "open-ta feld", rows: f.zeilen || 2, placeholder: f.platzhalter || "…" }); if (letzter?.felder) ta.value = letzter.felder[i] || ""; body.append(h("label", { class: "open-feld" }, h("span", { class: "open-lbl" }, f.label), ta)); return ta; });
    else { const ta = h("textarea", { class: "open-ta", rows: ex.zeilen || 6, placeholder: ex.platzhalter || "Schreibe hier…" }); if (letzter) ta.value = letzter.text || ""; body.append(ta); tas = [ta]; }
    const minF = ex.minFeld || 5, minT = ex.min || 40;
    const ok = () => (felder.length ? tas.every((t) => t.value.trim().length >= minF) : tas[0].value.trim().length >= minT);
    const inhalt = () => ({ text: felder.length ? felder.map((f, i) => `${f.label}: ${tas[i].value.trim()}`).join("\n") : tas[0].value.trim(), felder: felder.length ? tas.map((t) => t.value.trim()) : undefined });
    const cnt = h("span", { class: "muted small" });
    const btn = h("button", { class: "btn primary", type: "button" });
    const zeigeErgebnis = (r) => {
      res.innerHTML = "";
      const voll = r.punkte >= r.max;
      res.append(h("div", { class: "bew-head" }, h("b", {}, `${r.punkte} von ${r.max} Punkten`), h("span", { class: "muted" }, ` · Versuch ${r.versuch ?? (stf()?.versuche?.length || 1)} von ${r.versucheMax || 2}` + (r.test ? " · Testmodus" : ""))));
      if (r.stark) res.append(h("p", { class: "bew-s" }, "👍 " + r.stark));
      if (r.fehlt) res.append(h("p", { class: "bew-f" }, "🔎 " + r.fehlt));
      if (r.tipp) res.append(h("p", { class: "bew-t" }, "💡 " + r.tipp));
      const best = Math.max(...(stf()?.versuche || []).map((v) => v.punkte), r.punkte);
      res.append(h("p", { class: "muted small" }, `Es zählt dein bester Versuch: ${best} von ${r.max} Punkten = +${auraFuer(best)} Aura.`));
      setBadge(`✓ +${auraFuer(best)} Aura`, "won");
    };
    const setBadge = (t, c) => { badge.textContent = t; badge.className = "aura-badge " + (c || ""); };
    const nochMal = () => (stf()?.versuche?.length || 0) < 2 && !((stf()?.versuche || []).some((v) => v.punkte >= v.max));
    const updBtn = () => {
      const n = stf()?.versuche?.length || 0;
      if (n >= 2 || (stf()?.versuche || []).some((v) => v.punkte >= v.max)) { btn.remove(); tas.forEach((t) => (t.readOnly = true)); return; }
      btn.textContent = n ? "Verbessern und nochmals bewerten (Versuch 2 von 2)" : "Abgeben und bewerten (Versuch 1 von 2)";
    };
    if (stf()?.versuche?.length) { const sv = stf().versuche; const b = sv.reduce((a, v) => (v.punkte > a.punkte ? v : a), sv[0]); setBadge(`✓ +${auraFuer(b.punkte)} Aura`, "won"); zeigeErgebnis(Object.assign({}, letzter, { max })); } else setBadge(`bis +${auraMax} Aura`);
    updBtn();
    const musterZeigen = () => {
      if (!ex.bewertung?.muster || card.querySelector(".muster")) return;
      if (stf()?.versuche?.length >= 2 || (stf()?.versuche || []).some((v) => v.punkte >= v.max)) card.append(h("details", { class: "solution muster" }, h("summary", {}, "💬 So könnte eine gute Antwort aussehen"), h("div", { class: "sol-body", html: ex.bewertung.muster })));
    };
    musterZeigen();
    btn.addEventListener("click", async () => {
      if (!ok()) { cnt.classList.add("warn"); cnt.textContent = felder.length ? "Fülle zuerst alle Felder aus." : "Das ist noch etwas kurz. Schreib ein paar Sätze."; return; }
      cnt.classList.remove("warn"); cnt.textContent = "";
      btn.disabled = true; btn.textContent = "🤖 Die KI liest deine Antwort …";
      const inh = inhalt();
      const r = await ctx.bewerten(Object.assign({ aufgabe: ex.id, kapitel: ctx.kapitel, testMax: max }, inh));
      btn.disabled = false;
      if (r.fehler) { res.innerHTML = ""; res.append(h("div", { class: "ki-msg err" }, r.fehler)); updBtn(); return; }
      const eintrag = { ts: Date.now(), punkte: r.punkte, max: r.max, text: inh.text, felder: inh.felder, stark: r.stark, fehlt: r.fehlt, tipp: r.tipp };
      await ctx.onBewertet(eintrag);
      zeigeErgebnis(Object.assign({}, r, { versuch: (ctx.text?.versuche?.length) || r.versuch }));
      updBtn(); musterZeigen();
    });
    foot.append(cnt, btn);
  }

  const origMount = LP.mountExercise;
  LP.mountExercise = function (container, ex, ctx) {
    if (ex.typ === "text") return mountText(container, ex, ctx);
    const r = origMount(container, ex, ctx);
    const meta = container.querySelector(".ex-meta"), tag = buchTag(ex);
    if (meta && tag) meta.append(tag);
    return r;
  };

  /* ---------- Kreuzworträtsel ----------
     ex.woerter: [{ wort, hinweis, x, y, r: "h"|"v" }]  ex.breite, ex.hoehe
     (Die Anordnung erzeugt tools/kreuzwort.js, nicht von Hand.) */
  LP.EX.kreuzwort = {
    mount(body, ex) {
      const W = ex.woerter.map((w, i) => ({ ...w, i, wort: w.wort.toUpperCase() }));
      const cells = new Map();
      W.forEach((w) => { for (let k = 0; k < w.wort.length; k++) { const x = w.x + (w.r === "h" ? k : 0), y = w.y + (w.r === "v" ? k : 0), key = x + "," + y; if (!cells.has(key)) cells.set(key, { x, y, ch: w.wort[k], ws: [] }); cells.get(key).ws.push(w.i); } });
      const starts = [...new Set(W.map((w) => w.x + "," + w.y))].sort((a, b) => { const [ax, ay] = a.split(",").map(Number), [bx, by] = b.split(",").map(Number); return ay - by || ax - bx; });
      W.forEach((w) => (w.nr = starts.indexOf(w.x + "," + w.y) + 1));
      const grid = h("div", { class: "kw-grid", style: `grid-template-columns:repeat(${ex.breite}, var(--kw))` });
      let act = 0;
      const inputs = new Map();
      const posOf = (w, k) => (w.r === "h" ? [w.x + k, w.y] : [w.x, w.y + k]);
      const hl = () => { inputs.forEach((c) => c.box.classList.remove("act")); const w = W[act]; for (let k = 0; k < w.wort.length; k++) inputs.get(posOf(w, k).join(","))?.box.classList.add("act"); };
      const focusAt = (key) => inputs.get(key)?.inp.focus();
      for (let y = 0; y < ex.hoehe; y++) for (let x = 0; x < ex.breite; x++) {
        const key = x + "," + y, c = cells.get(key);
        if (!c) { grid.append(h("div", { class: "kw-e" })); continue; }
        const nr = W.filter((w) => w.x === x && w.y === y).map((w) => w.nr)[0];
        const inp = h("input", { class: "kw-in", maxlength: 1, autocomplete: "off", autocapitalize: "characters", spellcheck: "false", "aria-label": `Feld ${x + 1}/${y + 1}` });
        const box = h("div", { class: "kw-c" }, nr ? h("span", { class: "kw-n" }, nr) : null, inp);
        inputs.set(key, { inp, box, c });
        inp.addEventListener("focus", () => { if (!c.ws.includes(act)) act = c.ws[0]; hl(); });
        inp.addEventListener("click", () => { if (c.ws.length > 1 && document.activeElement === inp && inp.dataset.f === "1") act = c.ws.find((i) => i !== act) ?? act; inp.dataset.f = "1"; hl(); });
        inp.addEventListener("blur", () => { inp.dataset.f = ""; });
        inp.addEventListener("input", () => {
          inp.value = inp.value.toUpperCase().replace(/[^A-ZÄÖÜ]/g, "").slice(-1);
          box.classList.remove("ok", "bad");
          if (inp.value) { const w = W[act]; const k = w.r === "h" ? x - w.x : y - w.y; if (k + 1 < w.wort.length) focusAt(posOf(w, k + 1).join(",")); }
        });
        inp.addEventListener("keydown", (e) => {
          const w = W[act], k = w.r === "h" ? x - w.x : y - w.y;
          if (e.key === "Backspace" && !inp.value && k > 0) { focusAt(posOf(w, k - 1).join(",")); }
          const d = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[e.key];
          if (d) { e.preventDefault(); let nx = x + d[0], ny = y + d[1]; while (nx >= 0 && ny >= 0 && nx < ex.breite && ny < ex.hoehe && !cells.has(nx + "," + ny)) { nx += d[0]; ny += d[1]; } if (cells.has(nx + "," + ny)) focusAt(nx + "," + ny); }
        });
        grid.append(box);
      }
      const clue = (r) => h("div", {}, h("h5", {}, r === "h" ? "Waagerecht →" : "Senkrecht ↓"), h("ol", { class: "kw-clues" }, W.filter((w) => w.r === r).sort((a, b) => a.nr - b.nr).map((w) => h("li", { value: w.nr, html: `${w.hinweis} <span class="muted">(${w.wort.length} Buchstaben)</span>` }))));
      body.append(h("div", { class: "kw-wrap" }, grid), h("div", { class: "kw-clue-wrap" }, clue("h"), clue("v")));
      const lettersOf = (w) => Array.from({ length: w.wort.length }, (_, k) => inputs.get(posOf(w, k).join(",")).inp.value);
      const items = W.map((w) => ({ el: grid }));
      return {
        items,
        check(silent) {
          const res = W.map((w) => lettersOf(w).join("") === w.wort);
          if (!silent) cells.forEach((c, key) => { const box = inputs.get(key).box, v = inputs.get(key).inp.value; box.classList.remove("ok", "bad"); const richt = c.ws.some((i) => res[i]); if (richt) box.classList.add("ok"); else if (v) box.classList.add("bad"); });
          return res;
        },
        empties() { return [...inputs.values()].filter((o) => !o.inp.value).map((o) => ({ el: o.box })); },
        markEmpty(list) { inputs.forEach((o) => o.box.classList.toggle("empty", list.some((x) => x.el === o.box))); },
        lock() { inputs.forEach((o) => (o.inp.readOnly = true)); },
        answer() { const a = {}; inputs.forEach((o, k) => { if (o.inp.value) a[k] = o.inp.value; }); return a; },
        set(a) { if (a) inputs.forEach((o, k) => { if (a[k]) o.inp.value = a[k]; }); },
        revealAll() { cells.forEach((c, k) => { inputs.get(k).inp.value = c.ch; }); },
        clearReveal() {},
      };
    },
  };
})();
