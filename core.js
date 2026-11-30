/* ============================================================
   KERN der Lernplattform – fächerunabhängig.
   Enthält: Hilfsfunktionen, Datenspeicher, Aura-Regeln, Ränge, Abzeichen.
   Inhalte (Texte, Aufgaben) stehen NICHT hier, sondern in kurse/*.js
   ============================================================ */
(function () {
  const LP = (window.LP = window.LP || {});

  /* ---------- kleine Helfer ---------- */
  LP.$ = (sel, root = document) => root.querySelector(sel);
  LP.$$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  LP.h = function (tag, attrs, ...kids) {
    const el = document.createElement(tag);
    if (attrs) for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === "class") el.className = v;
      else if (k === "html") el.innerHTML = v;
      else if (k === "text") el.textContent = v;
      else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? "" : v);
    }
    for (const kid of kids.flat()) {
      if (kid == null || kid === false) continue;
      el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
    }
    return el;
  };
  LP.esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  LP.shuffle = (arr, seed) => {
    const a = arr.slice();
    let s = seed ?? Math.floor(Math.random() * 1e9);
    const rnd = () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  };
  LP.norm = (s) => String(s ?? "")
    .toLowerCase()
    .replace(/[’'`´]/g, "'")
    .replace(/\s+/g, " ")
    .replace(/[«»"„“.!?]/g, "")
    .trim();
  // Zahlen tolerant lesen: 0,5 / 0.5 / 1'000 / 1 000
  LP.num = (s) => {
    const t = String(s ?? "").replace(/[\s'’]/g, "").replace(",", ".").replace(/[^0-9.\-]/g, "");
    if (t === "" || t === "-" || t === ".") return NaN;
    return parseFloat(t);
  };
  LP.fmtDate = (ts) => {
    if (!ts) return "–";
    const d = new Date(ts);
    return d.toLocaleDateString("de-CH", { day: "2-digit", month: "2-digit" }) + " " + d.toLocaleTimeString("de-CH", { hour: "2-digit", minute: "2-digit" });
  };
  LP.ytId = (url) => { const m = String(url).match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([\w-]{11})/); return m ? m[1] : null; };

  /* ---------- Codes für Lernende ---------- */
  const TIERE = ["ADLER","BIBER","DACHS","DELFIN","ELCH","EULE","FALKE","FUCHS","GEPARD","IGEL","JAGUAR","KOALA","KRANICH","LACHS","LUCHS","MARDER","MOEWE","OTTER","PANDA","PINGUIN","PUMA","RABE","ROBBE","SPECHT","STEINBOCK","TIGER","WAL","WOLF","ZEBRA","GAMS","HUSKY","KOLIBRI","LAMA","MURMELTIER","ORCA","PELIKAN","SALAMANDER","TUKAN","YAK","FLAMINGO"];
  LP.makeCode = (taken = []) => {
    for (let i = 0; i < 500; i++) {
      // Mit Server: 4 Ziffern (schwerer zu erraten), lokal: 2 Ziffern.
      const vier = window.CONFIG?.speicher === "supabase";
      const c = TIERE[Math.floor(Math.random() * TIERE.length)] + "-" + String(vier ? 1000 + Math.floor(Math.random() * 9000) : 10 + Math.floor(Math.random() * 90));
      if (!taken.includes(c)) return c;
    }
    return "CODE-" + Date.now() % 10000;
  };
  LP.cleanCode = (s) => String(s || "").toUpperCase().replace(/Ö/g, "OE").replace(/Ä/g, "AE").replace(/Ü/g, "UE").replace(/\s+/g, "").replace(/[–—_]/g, "-");
  LP.validCode = (s) => /^[A-Z]{2,14}-\d{2,4}$/.test(s);

  /* ============================================================
     DATENSPEICHER
     Alle Funktionen sind async, damit später ein Server (Supabase)
     ohne Umbau der restlichen Seite angeschlossen werden kann.
     Der Server kennt NUR Codes – Namen bleiben im Lehrer-Browser.
     ============================================================ */
  function localStore(kursId) {
    const k = (s) => `lp:${kursId}:${s}`;
    const read = (key, fb) => { try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fb; } catch (e) { return fb; } };
    const write = (key, val) => { try { localStorage.setItem(key, JSON.stringify(val)); return true; } catch (e) { console.warn("Speichern nicht möglich", e); return false; } };
    return {
      art: "lokal",
      async getProgress(code) { return read(k("p:" + code), null); },
      async saveProgress(code, data) { data.code = code; data.updated = Date.now(); return write(k("p:" + code), data); },
      async allProgress() {
        const out = [];
        try {
          for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (key && key.startsWith(k("p:"))) out.push(read(key, null));
          }
        } catch (e) {}
        return out.filter(Boolean);
      },
      async deleteProgress(code) { try { localStorage.removeItem(k("p:" + code)); } catch (e) {} },
      async getReleases() { return read(k("releases"), { loesungen: {}, lk: {}, lkErgebnis: {}, global: {} }); },
      async saveReleases(r) { return write(k("releases"), r); },
      // Nur Lehrer: Klassenliste mit Namen. Bleibt IMMER lokal, auch mit Server.
      getRoster() { return read(k("roster"), []); },
      saveRoster(r) { return write(k("roster"), r); },
    };
  }
  /* ---------- 3-Wege-Zusammenführung ----------
     base = Stand beim letzten Laden, mine = eigene Änderungen, theirs = aktueller Serverstand.
     So gehen weder Schüler- noch Lehrer-Änderungen verloren, wenn beide gleichzeitig arbeiten
     (z. B. Lehrer hakt Arbeitsblatt ab, während das Kind eine Aufgabe löst). */
  const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);
  const sortiert = (x) => (Array.isArray(x) ? x.map(sortiert) : isObj(x) ? Object.keys(x).sort().reduce((o, k) => ((o[k] = sortiert(x[k])), o), {}) : x);
  const J = (x) => (x === undefined ? "∅" : JSON.stringify(sortiert(x)));   // Vergleich unabhängig von der Reihenfolge der Felder
  // Ziel-Objekt in place an Quelle angleichen (Verweise der Seite auf Unterobjekte bleiben gültig)
  function patch(t, src) {
    if (Array.isArray(t) && Array.isArray(src)) {
      t.length = src.length;
      src.forEach((v, i) => { if ((isObj(v) && isObj(t[i])) || (Array.isArray(v) && Array.isArray(t[i]))) patch(t[i], v); else if (J(t[i]) !== J(v)) t[i] = v; });
      return;
    }
    Object.keys(t).forEach((k) => { if (!(k in src)) delete t[k]; });
    Object.keys(src).forEach((k) => {
      const v = src[k];
      if ((isObj(v) && isObj(t[k])) || (Array.isArray(v) && Array.isArray(t[k]))) patch(t[k], v);
      else if (J(t[k]) !== J(v)) t[k] = v;
    });
  }
  function merge3(base, mine, theirs) {
    if (J(mine) === J(base)) return theirs;
    if (J(theirs) === J(base) || J(theirs) === J(mine)) return mine;
    if (typeof mine === "number" && typeof base === "number" && typeof theirs === "number") return theirs + (mine - base);
    if (Array.isArray(mine) && Array.isArray(theirs)) {
      const b = new Set((Array.isArray(base) ? base : []).map(J)), t = new Set(theirs.map(J));
      return mine.filter((x) => !b.has(J(x)) && !t.has(J(x))).concat(theirs);
    }
    if (isObj(mine) && isObj(theirs)) {
      const b = isObj(base) ? base : {}, out = {};
      new Set([...Object.keys(b), ...Object.keys(mine), ...Object.keys(theirs)]).forEach((k) => {
        const v = merge3(b[k], mine[k], theirs[k]);
        if (v !== undefined) out[k] = v;
      });
      return out;
    }
    return mine;
  }
  LP.merge3 = merge3;

  /* ---------- Gemeinsamer Speicher: Supabase (Server in Zürich) ----------
     Lernende melden sich mit Schul-E-Mail + eigenem Passwort an und sehen nur ihre eigene Zeile.
     Die Lehrperson (Tabelle lp_lehrer) sieht alle Lernenden ihres Kurses.
     Die «code»-Kennung der restlichen Seite ist in diesem Modus die E-Mail-Adresse. */
  LP.nameAusEmail = (e) => {
    const s = String(e || "");
    if (!s.includes("@")) return s;
    return s.split("@")[0].replace(/[^\p{L}\p{N}._-]/gu, "").split(/[._-]+/).filter(Boolean).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
  };
  LP.emailModus = () => window.CONFIG?.speicher === "supabase";
  LP.normEmail = (s) => {
    let e = String(s || "").trim().toLowerCase().replace(/\s+/g, "");
    const d = (window.CONFIG?.schulDomain || "").toLowerCase();
    if (e && !e.includes("@") && d) e += "@" + d;
    return e;
  };
  LP.emailOk = (e) => {
    const d = (window.CONFIG?.schulDomain || "").toLowerCase();
    return /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(e) && (!d || e.endsWith("@" + d));
  };
  const authFehler = (error) => {
    const m = String(error?.message || error || "");
    if (/invalid login|invalid_credentials/i.test(m)) return "E-Mail oder Passwort stimmt nicht.";
    if (/already registered|already exists/i.test(m)) return "Für diese Adresse gibt es schon ein Konto. Melde dich mit deinem Passwort an.";
    if (/database error saving new user|LP_NUR_SCHULADRESSE/i.test(m)) return `Nur Schul-Adressen sind erlaubt (…@${window.CONFIG?.schulDomain || "schule.ch"}).`;
    if (/at least 6|weak_password|password should/i.test(m)) return "Das Passwort muss mindestens 6 Zeichen lang sein.";
    if (/email not confirmed/i.test(m)) return "Konto noch nicht bestätigt. Lehrperson: In Supabase «Confirm email» ausschalten.";
    if (/signups not allowed|signup is disabled/i.test(m)) return "Neue Konten sind gesperrt. Lehrperson: In Supabase «Allow new users to sign up» einschalten.";
    if (/fetch|network/i.test(m)) return "Keine Verbindung zum Server. Ist das Internet an?";
    return "Das hat nicht geklappt: " + m;
  };

  function supabaseStore(kursId, cfg, opt = {}) {
    const base = localStore(kursId);
    if (!window.supabase || !cfg?.url || !cfg?.anonKey) {
      console.warn("Supabase ist nicht vollständig eingerichtet (url/anonKey in config.js) – es wird lokal gespeichert.");
      return Object.assign({}, base, { art: "lokal (Supabase nicht eingerichtet)" });
    }
    const lehrer = opt.rolle === "lehrer";
    const sb = window.supabase.createClient(cfg.url, cfg.anonKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: lehrer ? "lp-login-lehrer" : "lp-login" },
    });
    let ich = null;                        // { id, email } der angemeldeten Person
    const snap = {};                      // email → letzter bekannter Serverstand (als Text)
    let relSnap;
    const clone = (x) => (x == null ? x : JSON.parse(JSON.stringify(x)));
    const leer = () => ({ loesungen: {}, lk: {} });
    const setOnline = (ok) => { LP.offline = !ok; window.dispatchEvent(new CustomEvent("lp-netz", { detail: { ok } })); };
    const check = ({ data, error }) => { if (error) throw error; return data; };
    // Fremde Änderungen (vom Server) in das Objekt übernehmen, das die Seite gerade benutzt –
    // ohne Änderungen zu verlieren, die während des Speicherns schon dazugekommen sind.
    const intoPlace = (target, sent, merged) => {
      const s2 = Object.assign(clone(sent), { updated: merged.updated });
      if (J(s2) === J(merged)) { target.updated = merged.updated; return; }
      patch(target, merge3(s2, Object.assign(clone(target), { updated: merged.updated }), merged));
    };
    const queue = {};                     // Speichervorgänge pro Person nacheinander ausführen
    const nacheinander = (key, fn) => (queue[key] = (queue[key] || Promise.resolve()).catch(() => {}).then(fn));
    async function zeile(email) {
      const rows = check(await sb.from("lp_progress").select("data").eq("kurs", kursId).eq("email", email));
      return rows.length ? rows[0].data : undefined;
    }
    const nachLogin = async (session) => {
      if (!session) { ich = null; return null; }
      const email = String(session.user.email || "").toLowerCase();
      const { data: istLehrer, error } = await sb.rpc("lp_ist_lehrer");
      if (error) throw error;
      ich = { id: session.user.id, email, lehrer: !!istLehrer };
      return ich;
    };

    return {
      art: "supabase",
      lehrer,
      _sb: sb,
      // ----- Anmeldung -----
      async sitzung() {
        try { const { data } = await sb.auth.getSession(); return await nachLogin(data?.session); }
        catch (e) { console.warn(e); setOnline(false); return null; }
      },
      async anmelden(email, pw) {
        const { data, error } = await sb.auth.signInWithPassword({ email: LP.normEmail(email), password: pw });
        if (error) return { fehler: authFehler(error) };
        return { ich: await nachLogin(data.session) };
      },
      async registrieren(email, pw) {
        const e = LP.normEmail(email);
        if (!LP.emailOk(e)) return { fehler: authFehler("LP_NUR_SCHULADRESSE") };
        const { data, error } = await sb.auth.signUp({ email: e, password: pw });
        if (error) return { fehler: authFehler(error) };
        if (!data.session) return { fehler: authFehler("email not confirmed") };
        if (data.user && Array.isArray(data.user.identities) && !data.user.identities.length) return { fehler: authFehler("already registered") };
        return { ich: await nachLogin(data.session) };
      },
      async abmelden() { await sb.auth.signOut(); ich = null; },
      // ----- Lernstand -----
      async getProgress(email) {
        try {
          const data = await zeile(email);
          snap[email] = J(data ?? null);
          if (data) base.saveProgress(email, clone(data));      // Kopie für Notfälle (offline)
          setOnline(true);
          return data || null;
        } catch (e) {
          console.warn("Server nicht erreichbar – lokale Kopie", e); setOnline(false);
          return base.getProgress(email);
        }
      },
      saveProgress(email, data) { data.code = email; return nacheinander("p:" + email, () => this._save(email, data)); },
      async _save(email, data) {
        const mine = clone(data);
        try {
          const theirs = await zeile(email);
          const b = snap[email] !== undefined ? JSON.parse(snap[email]) : undefined;
          const merged = b !== undefined && theirs ? merge3(b, mine, theirs) : clone(mine);
          merged.code = email; merged.updated = Date.now();
          const row = { kurs: kursId, email, data: merged, updated: new Date().toISOString() };
          if (!lehrer && ich) row.uid = ich.id;
          check(await sb.from("lp_progress").upsert(row, { onConflict: "kurs,email" }));
          snap[email] = J(merged);
          intoPlace(data, mine, merged);
          base.saveProgress(email, clone(merged));
          setOnline(true);
          return true;
        } catch (e) {
          console.warn("Speichern auf dem Server fehlgeschlagen", e); setOnline(false);
          data.updated = Date.now(); base.saveProgress(email, clone(data));
          return false;
        }
      },
      async getReleases() {
        try {
          if (lehrer) {
            const rows = check(await sb.from("lp_releases").select("data").eq("kurs", kursId));
            const rel = Object.assign(leer(), rows[0]?.data || {});
            relSnap = J(rel);
            return rel;
          }
          return Object.assign(leer(), check(await sb.rpc("lp_meine_freigaben", { p_kurs: kursId })) || {});
        } catch (e) { console.warn(e); setOnline(false); return leer(); }
      },
      async partnerGutschrift(email2, aura, text) {
        try { return !!check(await sb.rpc("lp_partner_gutschrift", { p_kurs: kursId, p_partner: email2, p_aura: aura, p_text: text })); }
        catch (e) { console.warn(e); return false; }
      },
      // ----- nur Lehrperson -----
      async allProgress() {
        // eigene Zeile der Lehrperson (z. B. vom Ausprobieren der Kinderseite) nicht als Lernende zählen
        const rows = check(await sb.from("lp_progress").select("email,uid,data,updated").eq("kurs", kursId)).filter((r) => r.email !== ich?.email);
        rows.forEach((r) => (snap[r.email] = J(r.data ?? null)));
        this.konten = rows.map((r) => ({ email: r.email, echt: !!r.uid, updated: r.updated }));
        return rows.filter((r) => r.data).map((r) => Object.assign(r.data, { code: r.email }));
      },
      async deleteProgress(email) {
        const k = (this.konten || []).find((x) => x.email === email);
        // Echte Konten behalten ihre Zeile (nur Fortschritt leeren), Demo-Einträge verschwinden ganz.
        if (k?.echt) check(await sb.from("lp_progress").update({ data: null, updated: new Date().toISOString() }).eq("kurs", kursId).eq("email", email));
        else check(await sb.from("lp_progress").delete().eq("kurs", kursId).eq("email", email));
        delete snap[email];
        base.deleteProgress(email);
      },
      saveReleases(rel) { return nacheinander("rel", () => this._saveRel(rel)); },
      async _saveRel(rel) {
        const mine = clone(rel);
        const rows = check(await sb.from("lp_releases").select("data").eq("kurs", kursId));
        const theirs = rows[0]?.data;
        const merged = relSnap !== undefined && theirs ? merge3(JSON.parse(relSnap), mine, theirs) : clone(mine);
        check(await sb.from("lp_releases").upsert({ kurs: kursId, data: merged, updated: new Date().toISOString() }, { onConflict: "kurs" }));
        relSnap = J(merged);
        if (J(merged) !== J(mine)) patch(rel, merge3(mine, clone(rel), merged));
        return true;
      },
      async passwortSetzen(email, pw) {
        const { data, error } = await sb.rpc("lp_passwort_setzen", { p_email: email, p_passwort: pw });
        return error ? authFehler(error) : data ? null : "Kein Konto mit dieser Adresse gefunden.";
      },
      async kontoLoeschen(email) {
        const { error } = await sb.rpc("lp_konto_loeschen", { p_email: email });
        return error ? authFehler(error) : null;
      },
      // ----- Aura über alle Themen (Weltreise-Pass) und Klassenziel -----
      async alleAura() {
        try {
          if (!ich) return null;
          const rows = check(await sb.from("lp_progress").select("kurs, aura:data->aura").eq("email", ich.email));
          return rows.map((r) => ({ kurs: r.kurs, aura: +r.aura || 0 }));
        } catch (e) { console.warn(e); return null; }
      },
      async klassenAura() {
        try { const d = check(await sb.rpc("lp_klassen_aura", { p_kurs: kursId })); return d && typeof d === "object" ? { summe: +d.summe || 0, anzahl: +d.anzahl || 0 } : null; }
        catch (e) { console.warn("Klassenziel: Funktion lp_klassen_aura fehlt noch in Supabase", e); return null; }
      },
      // ----- KI-Rückmeldung zu Schreibaufträgen (Supabase Edge Function «lp-rueckmeldung») -----
      async kiRueckmeldung(payload) {
        try {
          const { data, error } = await sb.functions.invoke("lp-rueckmeldung", { body: Object.assign({ kurs: kursId }, payload) });
          if (error) {
            let msg = ""; try { msg = (await error.context?.json())?.fehler || ""; } catch {}
            return { fehler: msg || "Die Rückmeldung ist im Moment nicht verfügbar. Versuch es später nochmals." };
          }
          return data?.text ? { text: data.text } : { fehler: data?.fehler || "Keine Rückmeldung erhalten." };
        } catch (e) { console.warn(e); return { fehler: "Keine Verbindung zum Server." }; }
      },
      getRoster: base.getRoster,          // optional: eigene Anzeigenamen (nur in diesem Browser)
      saveRoster: base.saveRoster,
    };
  }
  LP.createStore = (kursId, opt) => (window.CONFIG?.speicher === "supabase" ? supabaseStore(kursId, window.CONFIG.supabase, opt) : localStore(kursId));

  /* ============================================================
     AURA – Belohnungsregeln (hier zentral anpassbar)
     ============================================================ */
  LP.AURA = {
    // Fehler beim ERSTEN Prüfen -> Punkte
    proFehler: [100, 90, 80, 70, 60],      // 0 Fehler = 100, 1 Fehler = 90, … ab 4 Fehlern = 60
    mitAufdecken: 50,                      // Lösung/Feld aufgedeckt -> höchstens 50
    analogAbgegeben: 20,                   // Arbeitsblatt als erledigt gemeldet
    analogGeprueft: 80,                    // Lehrperson hat es abgehakt (zusätzlich)
    offen: 30,                             // Nachdenk-/Schreibauftrag
    selbsteinschaetzung: 20,               // Lernziele vorher + nachher eingeschätzt
    stationBonus: 50,                      // alle Pflichtaufgaben einer Station erledigt
    serieBonus: 30,                        // 3 Aufgaben in Folge fehlerfrei
  };
  LP.auraFor = (fehler, aufgedeckt) => {
    const t = LP.AURA.proFehler;
    let p = t[Math.min(fehler, t.length - 1)];
    if (aufgedeckt) p = Math.min(p, LP.AURA.mitAufdecken);
    return p;
  };

  // Ränge (Schwellen in Aura-Punkten)
  LP.RAENGE = [
    { ab: 0, titel: "Landratte", icon: "🧭" },
    { ab: 300, titel: "Spurensucher:in", icon: "👣" },
    { ab: 800, titel: "Kartenleser:in", icon: "🗺️" },
    { ab: 1500, titel: "Navigator:in", icon: "🧭" },
    { ab: 2500, titel: "Kapitän:in", icon: "⚓" },
    { ab: 3600, titel: "Weltenbummler:in", icon: "🌍" },
    { ab: 5000, titel: "Legende der Längengrade", icon: "✨" },
    // weitere Ränge für die Gesamt-Aura über mehrere Themen (Weltreise-Pass)
    { ab: 7000, titel: "Sternennavigator:in", icon: "🌟" },
    { ab: 9500, titel: "Polarforscher:in", icon: "🧊" },
    { ab: 12500, titel: "Erdumsegler:in", icon: "⛵" },
    { ab: 16000, titel: "Atlas auf zwei Beinen", icon: "📕" },
    { ab: 20000, titel: "Weltwunder", icon: "🏆" },
  ];
  LP.rangFor = (aura) => {
    let r = LP.RAENGE[0], next = null;
    for (let i = 0; i < LP.RAENGE.length; i++) {
      if (aura >= LP.RAENGE[i].ab) { r = LP.RAENGE[i]; next = LP.RAENGE[i + 1] || null; }
    }
    return { ...r, next };
  };

  // Abzeichen: werden in student.js geprüft
  LP.ABZEICHEN = [
    { id: "erster-schritt", titel: "Erster Schritt", text: "Erste Aufgabe gelöst", icon: "👟" },
    { id: "volltreffer", titel: "Volltreffer", text: "Eine Aufgabe ohne Fehler", icon: "🎯" },
    { id: "serie", titel: "Heisse Serie", text: "3 Aufgaben in Folge fehlerfrei", icon: "🔥" },
    { id: "ohne-hilfe", titel: "Ohne Netz", text: "10 Aufgaben ohne Aufdecken", icon: "🪂" },
    { id: "teamplayer", titel: "Teamplayer", text: "Partneraufgabe gemacht", icon: "🤝" },
    { id: "kinofan", titel: "Kinofan", text: "3 Videoaufträge erledigt", icon: "🎬" },
    { id: "analog", titel: "Stift-Profi", text: "3 Arbeitsblätter abgegeben", icon: "✏️" },
    { id: "nachdenker", titel: "Nachdenker:in", text: "Lernziele vorher und nachher eingeschätzt", icon: "💭" },
    { id: "zielstrebig", titel: "Zielstrebig", text: "Eine Station komplett", icon: "🏁" },
    { id: "weltreise", titel: "Weltreise", text: "Alle Pflicht-Stationen komplett", icon: "🌐" },
  ];

  /* ---------- Fortschritt: leeres Objekt ---------- */
  LP.emptyProgress = (code) => ({
    code, aura: 0, ergebnisse: {}, analog: {}, offen: {}, selbst: {}, abzeichen: [], stempel: [], serie: 0, ohneHilfe: 0, verlauf: [], lk: null, created: Date.now(),
  });

  /* ---------- Kurs-Auswertung (für Lernende UND Lehrperson) ---------- */
  // Liefert alle Aufgaben eines Kurses flach: [{station, ex}]
  LP.allTasks = (kurs) => {
    const out = [];
    for (const st of kurs.stationen) for (const b of st.bloecke) if (b.typ === "aufgabe") out.push({ station: st, ex: b.ex });
    return out;
  };
  LP.taskDone = (p, ex) => {
    if (!p) return false;
    if (ex.typ === "analog") return !!p.analog?.[ex.id];
    if (ex.typ === "offen") return !!p.offen?.[ex.id]?.ts;
    return !!p.ergebnisse?.[ex.id]?.fertig;
  };
  LP.stationStatus = (kurs, st, p) => {
    const tasks = st.bloecke.filter((b) => b.typ === "aufgabe").map((b) => b.ex);
    const pflicht = tasks.filter((t) => !t.zusatz);
    const done = pflicht.filter((t) => LP.taskDone(p, t)).length;
    const scores = tasks.filter((t) => !["analog", "offen"].includes(t.typ)).map((t) => p?.ergebnisse?.[t.id]).filter((r) => r?.fertig);
    const avg = scores.length ? Math.round(scores.reduce((s, r) => s + r.aura, 0) / scores.length) : null;
    const zusatz = tasks.filter((t) => t.zusatz && LP.taskDone(p, t)).length;
    return { total: pflicht.length, done, pct: pflicht.length ? Math.round((done / pflicht.length) * 100) : 0, avg, zusatz, komplett: pflicht.length > 0 && done === pflicht.length };
  };
  // "bereit für die Lernkontrolle": alle Pflichtstationen komplett und Schnitt >= 75
  LP.lkBereit = (kurs, p) => {
    const st = kurs.stationen.filter((s) => !s.optional);
    const stats = st.map((s) => LP.stationStatus(kurs, s, p));
    const allDone = stats.every((s) => s.komplett);
    const avgs = stats.map((s) => s.avg).filter((a) => a != null);
    const avg = avgs.length ? avgs.reduce((a, b) => a + b, 0) / avgs.length : 0;
    return { bereit: allDone && avg >= 75, allDone, avg: Math.round(avg) };
  };
  // Lernkontrolle: automatische Punkte + von der Lehrperson vergebene Punkte für Textaufgaben
  LP.lkScore = (kurs, lk) => {
    if (!lk) return null;
    const offen = kurs.lernkontrolle.aufgaben.filter((ex) => ex.typ === "offen");
    let auto = 0, max = 0;
    for (const ex of kurs.lernkontrolle.aufgaben) {
      if (ex.typ === "offen") { max += ex.punkte || 1; continue; }
      const d = lk.details?.[ex.id] || []; auto += d.filter(Boolean).length; max += d.length;
    }
    const man = lk.manuell || {};
    const ungeprueft = offen.filter((ex) => man[ex.id] == null).length;
    const punkte = auto + offen.reduce((s, ex) => s + (man[ex.id] || 0), 0);
    return { punkte, max, auto, ungeprueft, fertig: ungeprueft === 0 };
  };
  // Note nach Notenskala der Schule (config.js → notenSkala, Niveau "S" oder "R"), sonst linear
  LP.note = (pts, max, niveau) => {
    if (!max) return null;
    const sk = window.CONFIG?.notenSkala;
    if (sk && niveau && sk[niveau]) {
      const pct = Math.round((100 * pts) / max);
      const z = sk[niveau].find(([ab]) => pct >= ab);
      return z ? z[1] : 1;
    }
    const r = window.CONFIG?.notenRundung || 0.5;
    const raw = 1 + (5 * pts) / max;
    return Math.round(raw / r) * r;
  };
  // Punkte pro Aufgabe der Lernkontrolle: [{ ex, got, max, offen, ungeprueft }]
  LP.lkProAufgabe = (kurs, lk) => kurs.lernkontrolle.aufgaben.map((ex) => {
    if (ex.typ === "offen") { const m = lk.manuell?.[ex.id]; return { ex, got: m ?? 0, max: ex.punkte || 1, offen: true, ungeprueft: m == null }; }
    const d = lk.details?.[ex.id] || [];
    return { ex, got: d.filter(Boolean).length, max: d.length, items: d };
  });
  // Lernziel-Ampel: pro Lernziel Punkte aus den zugeordneten (Teil-)Aufgaben (kurs.lernkontrolle.lernziele)
  LP.lkLernziele = (kurs, lk) => {
    const map = kurs.lernkontrolle.lernziele || {}, acc = {};
    const add = (key, got, max) => { const a = (acc[key] ||= { got: 0, max: 0 }); a.got += got; a.max += max; };
    LP.lkProAufgabe(kurs, lk).forEach((r) => {
      const m = map[r.ex.id]; if (!m) return;
      if (r.offen || !Array.isArray(m)) return add(Array.isArray(m) ? m[0] : m, r.got, r.max);
      r.items.forEach((ok, i) => add(m[Math.min(i, m.length - 1)], ok ? 1 : 0, 1));
    });
    const out = [];
    kurs.stationen.forEach((s) => (s.lernziele || []).forEach((z, i) => {
      const a = acc[s.id + "#" + i]; if (!a || !a.max) return;
      const q = a.got / a.max;
      out.push({ station: s, text: z, got: a.got, max: a.max, stufe: q >= 0.8 ? 2 : q >= 0.5 ? 1 : 0 });
    }));
    return out;
  };
  LP.NIVEAU = { S: "Sek", R: "Real" };
  // Text für die Note: mit Niveau «Note 5 (Sek)», ohne Niveau beide Varianten «S 5 · R 5.5»
  LP.noteText = (pts, max, niveau) => {
    const sk = window.CONFIG?.notenSkala;
    if (!sk) return "Note " + LP.note(pts, max);
    const f = (n) => String(n).replace(".", ",");
    if (niveau && sk[niveau]) return `Note ${f(LP.note(pts, max, niveau))} (${LP.NIVEAU[niveau] || niveau})`;
    return Object.keys(sk).map((n) => `${n} ${f(LP.note(pts, max, n))}`).join(" · ");
  };

  // Seitenzahl der Druckvorlagen (für die Kopierliste)
  LP.SHEET_PAGES = { schulweg: 1, stummeKarte: 2, diagramme: 2, kompassia: 2, atlas: 1, schiffe: 1, koordAtlas: 1 };

  /* ---------- Material-Symbole ---------- */
  LP.MATERIAL = {
    atlas: { icon: "📕", label: "Atlas" },
    dossier: { icon: "📄", label: "Dossier" },
    stifte: { icon: "🖍️", label: "Farbstifte" },
    lineal: { icon: "📏", label: "Lineal" },
    geodreieck: { icon: "📐", label: "Geodreieck / Winkelmesser" },
    kopfhoerer: { icon: "🎧", label: "Kopfhörer" },
    partner: { icon: "👥", label: "Partner:in" },
    geraet: { icon: "💻", label: "Laptop / Tablet" },
    heft: { icon: "🗂️", label: "RZG-Ordner" },
    zirkel: { icon: "⭕", label: "Zirkel" },
  };

  /* Bild-Lupe: Bilder und Grafiken in figure.bild antippen = gross anzeigen */
  LP.lupe = function (el) {
    const h = LP.h;
    const alt = document.querySelector(".lupe-bg"); if (alt) alt.remove();
    let inhalt;
    if (el.tagName === "IMG") inhalt = h("img", { src: el.dataset.gross || el.currentSrc || el.src, alt: el.alt || "" });
    else { inhalt = el.cloneNode(true); inhalt.removeAttribute("width"); inhalt.removeAttribute("height"); }
    const cap = el.closest("figure")?.querySelector("figcaption");
    const zu = () => { bg.remove(); document.removeEventListener("keydown", esc); document.body.classList.remove("lupe-offen"); };
    const esc = (e) => { if (e.key === "Escape") zu(); };
    const x = h("button", { class: "lupe-x", type: "button", "aria-label": "Schliessen", onclick: zu }, "✕");
    const box = h("div", { class: "lupe-box" }, inhalt);
    const bg = h("div", { class: "lupe-bg", role: "dialog", "aria-modal": "true" }, x, box, cap ? h("div", { class: "lupe-cap", html: cap.innerHTML }) : null);
    bg.addEventListener("click", (e) => { if (e.target === bg || e.target === box) zu(); });
    document.addEventListener("keydown", esc);
    document.body.classList.add("lupe-offen");
    document.body.append(bg); x.focus();
  };
  document.addEventListener("click", (e) => {
    if (e.target.closest(".lupe-bg")) return;
    const el = e.target.closest("figure.bild img, figure.bild > svg, figure.bild > .cards2 svg");
    if (!el || el.closest("[data-keinelupe]")) return;
    LP.lupe(el);
  });
})();
