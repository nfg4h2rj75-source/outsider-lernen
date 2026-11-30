/* ============================================================
   ÜBUNGSTYPEN – fächerunabhängig und wiederverwendbar.
   Jeder Typ wird über ein Objekt im Kurs beschrieben, z. B.
   { id:"k1", typ:"mc", titel:"…", fragen:[…] }
   Verfügbare Typen: mc, wf, luecke, zuordnen, reihenfolge, karte,
   koordinaten, schieber, memory, duell, offen, analog
   ============================================================ */
(function () {
  const { h, $, $$, shuffle, norm, num, esc } = LP;
  const EX = (LP.EX = {});

  const TYP_LABEL = {
    mc: "Quiz", wf: "Wahr oder falsch", luecke: "Lückentext", zuordnen: "Zuordnen", reihenfolge: "Ordnen",
    karte: "Kartenspiel", koordinaten: "Koordinaten lesen", ortfinden: "Orte finden", schieber: "Schätzen", memory: "Memory", duell: "Partner-Duell",
    offen: "Nachdenken & Schreiben", analog: "Arbeitsblatt",
  };
  LP.TYP_LABEL = TYP_LABEL;

  /* ---------- Weltkarte als SVG ---------- */
  const KONT_FARBE = { asien: "#e9a23b", europa: "#5b7bd5", afrika: "#d9644a", nordamerika: "#4fa36b", suedamerika: "#2e8b80", australien: "#b45fa8", antarktis: "#c9d3dc" };
  LP.KONT_NAME = { asien: "Asien", europa: "Europa", afrika: "Afrika", nordamerika: "Nordamerika", suedamerika: "Südamerika", australien: "Australien", antarktis: "Antarktis" };
  LP.OZEAN_NAME = { pazifik: "Pazifik", atlantik: "Atlantik", indik: "Indischer Ozean", arktis: "Nordpolarmeer", suedpolarmeer: "Südpolarmeer" };
  LP.KONT_FARBE = KONT_FARBE;

  LP.mapSVG = function (proj, opts = {}) {
    const W = window.WORLD[proj];
    const p = W.paths;
    const fill = opts.fill || ((k) => (opts.farbig ? KONT_FARBE[k] : "#e8dfc9"));
    let s = `<svg class="map ${opts.cls || ""}" viewBox="0 0 ${W.w} ${W.h}" role="img" aria-label="${esc(opts.label || "Weltkarte")}">`;
    s += `<defs><clipPath id="sph-${proj}"><path d="${p._sphere}"/></clipPath></defs>`;
    s += `<path class="map-sea" d="${p._sphere}"/>`;
    if (opts.grat !== false) {
      if (proj === "eq") {
        // eigenes Gradnetz mit 10°-Linien, Äquator & Nullmeridian hervorgehoben
        let g = "";
        for (let lon = -180; lon <= 180; lon += 10) { const x = ((lon + 180) / 360) * W.w; g += `<line x1="${x}" y1="0" x2="${x}" y2="${W.h}" class="${lon === 0 ? "gr-main" : lon % 30 ? "gr-minor" : "gr"}"/>`; }
        for (let lat = -90; lat <= 90; lat += 10) { const y = ((90 - lat) / 180) * W.h; g += `<line x1="0" y1="${y}" x2="${W.w}" y2="${y}" class="${lat === 0 ? "gr-main" : lat % 30 ? "gr-minor" : "gr"}"/>`; }
        s += `<g class="grat">${g}</g>`;
      } else s += `<path class="grat-path" d="${p._grat}" clip-path="url(#sph-${proj})"/>`;
    }
    for (const k of Object.keys(KONT_FARBE)) {
      s += `<path class="land" data-k="${k}" d="${p[k]}" fill="${fill(k)}"/>`;
    }
    if (opts.labels) {
      for (const [k, [x, y]] of Object.entries(W.anchors)) s += `<text class="map-label" x="${x}" y="${y}">${LP.KONT_NAME[k]}</text>`;
    }
    if (opts.nummern) {
      const order = opts.nummern; // ["nordamerika", ...]
      order.forEach((k, i) => { const [x, y] = W.anchors[k]; s += `<g class="map-num"><circle cx="${x}" cy="${y}" r="17"/><text x="${x}" y="${y + 6}">${i + 1}</text></g>`; });
    }
    if (opts.achsen && proj === "eq") {
      let a = "";
      for (let lon = -150; lon <= 150; lon += 30) { const x = ((lon + 180) / 360) * W.w; a += `<text class="ax" x="${x}" y="${W.h - 6}">${Math.abs(lon)}°${lon < 0 ? "W" : lon > 0 ? "E" : ""}</text>`; }
      for (let lat = -60; lat <= 60; lat += 30) { const y = ((90 - lat) / 180) * W.h; a += `<text class="ax ax-l" x="6" y="${y - 4}">${Math.abs(lat)}°${lat < 0 ? "S" : lat > 0 ? "N" : ""}</text>`; }
      s += `<g>${a}</g>`;
    }
    s += `<g class="map-overlay"></g></svg>`;
    return s;
  };
  LP.eqXY = (lat, lon) => [((lon + 180) / 360) * 1000, ((90 - lat) / 180) * 500];
  LP.eqLatLon = (x, y) => [90 - (y / 500) * 180, (x / 1000) * 360 - 180];
  LP.svgPoint = (svg, evt) => {
    const pt = svg.createSVGPoint(); pt.x = evt.clientX; pt.y = evt.clientY;
    return pt.matrixTransform(svg.getScreenCTM().inverse());
  };
  // grobe Einteilung der Weltmeere nach Länge/Breite (für Klick-Spiele ausreichend)
  LP.ozeanAt = (lat, lon) => {
    if (lat > 66) return "arktis";
    if (lat < -60) return "suedpolarmeer";
    if (lon >= 20 && lon < 100 && lat <= 30) return "indik";
    if (lon >= 100 && lon < 147 && lat < -2) return "indik";
    if (lon >= 100) return "pazifik";
    if (lat >= 8) { if (lon < -100) return "pazifik"; if (lon < -83 && lat < 15) return "pazifik"; return "atlantik"; }
    if (lon < -70) return "pazifik";
    if (lon < 20) return "atlantik";
    return "indik";
  };
  LP.fmtCoord = (lat, lon) => `${Math.abs(Math.round(lat))}° ${lat >= 0 ? "N" : "S"} / ${Math.abs(Math.round(lon))}° ${lon >= 0 ? "E" : "W"}`;
  // Grad mit Minuten, z. B. 46° 30′ N (für feine Gradnetz-Beschriftung)
  LP.fmtGrad = (v, pos, neg) => {
    const a = Math.abs(v); let d = Math.floor(a + 1e-9), m = Math.round((a - d) * 60);
    if (m === 60) { d++; m = 0; }
    const hs = v > 1e-9 ? pos : v < -1e-9 ? neg : "";
    return (m ? `${d}° ${String(m).padStart(2, "0")}′` : `${d}°`) + (hs ? " " + hs : "");
  };

  /* ---------- Zoom-Weltkarte (Gradnetz verfeinert sich beim Hineinzoomen) ----------
     LP.zoomMap({ onTap(lat, lon, x, y, evt) }) → { box, svg, ov, reset() }
     - Zoomen: Knöpfe +/−, zwei Finger, Trackpad-Pinch oder Ctrl/⌘ + Mausrad
     - Verschieben: ziehen (wenn hineingezoomt)
     - Alles in .map-overlay (Pins, Treffer) bleibt beim Zoomen gleich gross. */
  LP.zoomMap = function (opts = {}) {
    const W = 1000, H = 500, NS = "http://www.w3.org/2000/svg", MAXZ = opts.maxZoom || 20;
    const box = h("div", { class: "map-box zm", html: LP.mapSVG("eq", { grat: false, farbig: !!opts.farbig }) });
    const svg = $("svg", box), ov = $(".map-overlay", svg);
    svg.setAttribute("preserveAspectRatio", "none");
    const grid = document.createElementNS(NS, "g"); grid.setAttribute("class", "zm-grid");
    const zero = document.createElementNS(NS, "g"); zero.setAttribute("class", "zm-zero");
    // Gradnetz über den Kontinenten zeichnen, damit die Linien auch auf dem Land sichtbar sind
    ov.before(grid); ov.before(zero);
    const labs = h("div", { class: "zm-labs" });
    const lvl = h("span", { class: "zm-lvl" }, "1×");
    const btn = (t, a, f) => h("button", { type: "button", class: "zm-btn", "aria-label": a, title: a, onclick: (e) => { e.stopPropagation(); f(); } }, t);
    const ctrls = h("div", { class: "zm-ctrl" }, btn("+", "Hineinzoomen", () => zoomAt(1.6)), btn("−", "Herauszoomen", () => zoomAt(1 / 1.6)), btn("⤢", "Ganze Welt zeigen", () => reset()));
    box.append(labs, lvl, ctrls, h("span", { class: "zm-hint" }, "Zoomen: + / − oder zwei Finger"));
    let vb = { x: 0, y: 0, w: W, h: H };
    const toXY = (lat, lon) => [((lon + 180) / 360) * W, ((90 - lat) / 180) * H];
    const toLL = (x, y) => [90 - (y / H) * 180, (x / W) * 360 - 180];
    const step = (span) => { for (const s of [30, 10, 5, 2, 1, 0.5]) if (span / s >= 4) return s; return 0.5; };
    const ln = (x1, y1, x2, y2, c) => { const l = document.createElementNS(NS, "line"); l.setAttribute("x1", x1); l.setAttribute("y1", y1); l.setAttribute("x2", x2); l.setAttribute("y2", y2); l.setAttribute("class", c); return l; };
    function clamp() {
      vb.w = Math.min(W, Math.max(W / MAXZ, vb.w)); vb.h = vb.w / 2;
      vb.x = Math.min(W - vb.w, Math.max(0, vb.x)); vb.y = Math.min(H - vb.h, Math.max(0, vb.y));
    }
    function scalePins() {
      const k = vb.w / W;
      ov.querySelectorAll(":scope > g").forEach((g) => {
        const c = g.querySelector("circle"); if (!c) return;
        const x = +c.getAttribute("cx"), y = +c.getAttribute("cy");
        g.setAttribute("transform", k === 1 ? "" : `translate(${x} ${y}) scale(${k}) translate(${-x} ${-y})`);
      });
    }
    function draw() {
      clamp();
      svg.setAttribute("viewBox", `${vb.x} ${vb.y} ${vb.w} ${vb.h}`);
      const z = W / vb.w; lvl.textContent = (z < 1.95 ? z.toFixed(1).replace(".0", "") : Math.round(z)) + "×";
      box.classList.toggle("zoomed", z > 1.01);
      grid.replaceChildren(); zero.replaceChildren(); labs.replaceChildren();
      const [latT, lonL] = toLL(vb.x, vb.y), [latB, lonR] = toLL(vb.x + vb.w, vb.y + vb.h);
      const sLon = step(lonR - lonL), sLat = step(latT - latB);
      const major = (v, s) => (s >= 10 ? Math.abs(v % 30) < 1e-6 : s >= 2 ? Math.abs(v % 10) < 1e-6 : Math.abs(v % 5) < 1e-6);
      const r = box.getBoundingClientRect(), bw = r.width || 600, bh = r.height || 300;
      for (let lon = Math.ceil((lonL - 1e-9) / sLon) * sLon; lon <= lonR + 1e-9; lon += sLon) {
        const [x] = toXY(0, lon);
        grid.append(ln(x, vb.y, x, vb.y + vb.h, major(lon, sLon) ? "zg major" : "zg"));
        const px = ((x - vb.x) / vb.w) * bw;
        if (px > 34 && px < bw - 34) labs.append(h("span", { class: "zm-lab b", style: `left:${px}px` }, LP.fmtGrad(lon, "E", "W")));
      }
      for (let lat = Math.ceil((latB - 1e-9) / sLat) * sLat; lat <= latT + 1e-9; lat += sLat) {
        const [, y] = toXY(lat, 0);
        grid.append(ln(vb.x, y, vb.x + vb.w, y, major(lat, sLat) ? "zg major" : "zg"));
        const py = ((y - vb.y) / vb.h) * bh;
        if (py > 14 && py < bh - 26) labs.append(h("span", { class: "zm-lab l", style: `top:${py}px` }, LP.fmtGrad(lat, "N", "S")));
      }
      zero.append(ln(vb.x, H / 2, vb.x + vb.w, H / 2, "zg zero"), ln(W / 2, vb.y, W / 2, vb.y + vb.h, "zg zero"));
      scalePins();
    }
    function pt(e) { const r = box.getBoundingClientRect(); return [vb.x + ((e.clientX - r.left) / r.width) * vb.w, vb.y + ((e.clientY - r.top) / r.height) * vb.h]; }
    function zoomAt(f, cx = vb.x + vb.w / 2, cy = vb.y + vb.h / 2) {
      const nw = Math.min(W, Math.max(W / MAXZ, vb.w / f)), k = nw / vb.w;
      vb.x = cx - (cx - vb.x) * k; vb.y = cy - (cy - vb.y) * k; vb.w = nw; vb.h = nw / 2; draw();
    }
    function reset() { vb = { x: 0, y: 0, w: W, h: H }; draw(); }
    // Mausrad nur mit Ctrl/⌘ (Trackpad-Pinch sendet ctrlKey) – sonst scrollt die Seite normal
    box.addEventListener("wheel", (e) => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); const [x, y] = pt(e); zoomAt(Math.exp(-e.deltaY * 0.01), x, y); }, { passive: false });
    const ptrs = new Map(); let start = null, moved = false, pinch = null;
    box.addEventListener("pointerdown", (e) => {
      if (e.target.closest(".zm-ctrl")) return;
      ptrs.set(e.pointerId, e);
      if (ptrs.size === 1) { start = { cx: e.clientX, cy: e.clientY, x: vb.x, y: vb.y }; moved = false; }
      if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1, w: vb.w }; moved = true; try { box.setPointerCapture(e.pointerId); } catch {} }
    });
    box.addEventListener("pointermove", (e) => {
      if (!ptrs.has(e.pointerId)) return;
      ptrs.set(e.pointerId, e);
      if (ptrs.size === 2 && pinch) {
        const [a, b] = [...ptrs.values()]; const d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
        const [mx, my] = pt({ clientX: (a.clientX + b.clientX) / 2, clientY: (a.clientY + b.clientY) / 2 });
        zoomAt((vb.w / pinch.w) * (d / pinch.d), mx, my); return;
      }
      if (start && W / vb.w > 1.01) {
        const r = box.getBoundingClientRect(), dx = e.clientX - start.cx, dy = e.clientY - start.cy;
        if (!moved && Math.abs(dx) + Math.abs(dy) > 6) { moved = true; box.classList.add("drag"); try { box.setPointerCapture(e.pointerId); } catch {} }
        if (moved) { vb.x = start.x - (dx / r.width) * vb.w; vb.y = start.y - (dy / r.height) * vb.h; draw(); }
      } else if (start && Math.abs(e.clientX - start.cx) + Math.abs(e.clientY - start.cy) > 10) moved = true;
    });
    const up = (e) => {
      const tap = ptrs.size === 1 && start && !moved && e.type === "pointerup";
      ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch = null;
      if (!ptrs.size) { start = null; box.classList.remove("drag"); }
      if (tap && opts.onTap && !e.target.closest(".zm-ctrl")) { const [x, y] = pt(e); const [la, lo] = toLL(x, y); opts.onTap(la, lo, x, y, e); }
    };
    box.addEventListener("pointerup", up); box.addEventListener("pointercancel", up);
    new MutationObserver(scalePins).observe(ov, { childList: true });
    if (window.ResizeObserver) new ResizeObserver(() => draw()).observe(box);
    draw();
    return { box, svg, ov, reset, toXY, toLL };
  };

  /* ---------- gemeinsames: Aufdeck-Knopf ---------- */
  function revealBtn(onClick) {
    return h("button", { class: "reveal", type: "button", title: "Lösung für dieses Feld aufdecken (max. 50 Aura)", onclick: onClick }, "👁 aufdecken");
  }
  function mark(el, ok) { el.classList.remove("ok", "bad"); if (ok != null) el.classList.add(ok ? "ok" : "bad"); }

  /* ====================== MC ====================== */
  EX.mc = {
    mount(body, ex, ctx) {
      const items = ex.fragen.map((f, qi) => {
        const opts = f.mischen === false ? f.o.map((t, i) => ({ t, i })) : shuffle(f.o.map((t, i) => ({ t, i })));
        let chosen = null;
        const wrap = h("div", { class: "q" });
        wrap.append(h("div", { class: "q-text", html: `<span class="q-nr">${qi + 1}</span>${f.f}` }));
        if (f.bild) wrap.append(h("div", { class: "q-img", html: f.bild }));
        const list = h("div", { class: "opts" });
        const btns = opts.map((o) => {
          const b = h("button", { class: "opt", type: "button", onclick: () => { if (wrap.dataset.lock) return; chosen = o.i; btns.forEach((x) => x.classList.remove("sel", "ok", "bad")); b.classList.add("sel"); mark(wrap, null); } }, h("span", { class: "dot" }), o.t);
          b.dataset.i = o.i; return b;
        });
        list.append(...btns); wrap.append(list);
        const fb = h("div", { class: "q-fb" }); wrap.append(fb);
        return {
          el: wrap, check(silent) {
            const ok = chosen === f.a;
            if (!silent) { btns.forEach((b) => b.classList.remove("ok", "bad")); const sel = btns.find((b) => +b.dataset.i === chosen); if (sel) sel.classList.add(ok ? "ok" : "bad"); mark(wrap, ok); fb.innerHTML = ok && f.warum ? `💡 ${f.warum}` : ""; }
            return ok;
          },
          reveal() { chosen = f.a; btns.forEach((b) => b.classList.toggle("sel", +b.dataset.i === f.a)); },
          answer: () => chosen, set: (v) => { chosen = v; btns.forEach((b) => b.classList.toggle("sel", +b.dataset.i === v)); }, filled: () => chosen != null,
          lock() { wrap.dataset.lock = 1; }, fbEl: fb,
        };
      });
      items.forEach((it) => body.append(it.el));
      return std(items);
    },
  };

  /* ====================== Wahr / Falsch ====================== */
  EX.wf = {
    mount(body, ex, ctx) {
      const items = ex.aussagen.map((a, i) => {
        let v = null;
        const row = h("div", { class: "wf-row" });
        const bw = h("button", { class: "wf-b", type: "button", onclick: () => set(true) }, "wahr");
        const bf = h("button", { class: "wf-b", type: "button", onclick: () => set(false) }, "falsch");
        const fb = h("div", { class: "q-fb" });
        function set(x) { if (row.dataset.lock) return; v = x; bw.classList.toggle("sel", x === true); bf.classList.toggle("sel", x === false); mark(row, null); }
        row.append(h("div", { class: "wf-s", html: a.s }), h("div", { class: "wf-btns" }, bw, bf), fb);
        return {
          el: row, check(silent) { const ok = v === a.a; if (!silent) { mark(row, ok); fb.innerHTML = ok && a.warum ? `💡 ${a.warum}` : ""; } return ok; },
          reveal() { set(a.a); }, answer: () => v, set, filled: () => v != null, lock() { row.dataset.lock = 1; }, fbEl: fb,
        };
      });
      items.forEach((it) => body.append(it.el));
      return std(items);
    },
  };

  /* ====================== Lückentext ======================
     [[Antwort|Alternative]]   -> Eingabefeld
     [[?falsch|*richtig|falsch]] -> Auswahl
     [[#12.5~0.5]]              -> Zahl mit Toleranz            */
  EX.luecke = {
    mount(body, ex, ctx) {
      const items = [];
      const box = h("div", { class: "cloze" });
      const html = ex.text.replace(/\[\[(.+?)\]\]/g, (_, spec) => `<span class="blank" data-spec="${esc(spec)}"></span>`);
      box.innerHTML = html;
      $$(".blank", box).forEach((span) => {
        const spec = span.dataset.spec.replace(/&amp;/g, "&");
        let input, correct, solution;
        if (spec.startsWith("?")) {
          const opts = spec.slice(1).split("|");
          solution = opts.find((o) => o.startsWith("*")).slice(1);
          input = h("select", { class: "c-in" }, h("option", { value: "" }, "…"), ...opts.map((o) => h("option", { value: o.replace(/^\*/, "") }, o.replace(/^\*/, ""))));
          correct = () => input.value === solution;
        } else if (spec.startsWith("#")) {
          const [val, tol] = spec.slice(1).split("~");
          solution = val; const v = num(val), t = tol ? num(tol) : 0;
          input = h("input", { class: "c-in num", inputmode: "decimal", autocomplete: "off", style: `width:${Math.max(4, val.length + 2)}ch` });
          correct = () => { const x = num(input.value); return !isNaN(x) && Math.abs(x - v) <= t + 1e-9; };
        } else {
          const alts = spec.split("|"); solution = alts[0];
          input = h("input", { class: "c-in", autocomplete: "off", spellcheck: "false", style: `width:${Math.max(5, solution.length + 2)}ch` });
          correct = () => alts.some((a) => norm(a) === norm(input.value));
        }
        const wrap = h("span", { class: "c-wrap" }, input);
        input.addEventListener("input", () => mark(wrap, null));
        span.replaceWith(wrap);
        items.push({ el: wrap, check(silent) { const ok = correct(); if (!silent) mark(wrap, ok); return ok; }, reveal() { input.value = solution; }, answer: () => input.value, set: (v) => (input.value = v ?? ""), filled: () => String(input.value).trim() !== "", lock() { input.disabled = true; }, inline: true });
      });
      body.append(box);
      return std(items);
    },
  };

  /* ====================== Zuordnen (Kategorien) ====================== */
  EX.zuordnen = {
    mount(body, ex, ctx) {
      const kats = ex.kategorien;
      if (ex.karteNummern) body.append(h("div", { class: "map-box", html: LP.mapSVG("ne", { nummern: ex.karteNummern }) }));
      const list = h("div", { class: "assign " + (kats.length <= 3 ? "few" : "many") });
      const order = ex.mischen === false ? ex.items : shuffle(ex.items);
      const items = order.map((it) => {
        let v = null;
        const row = h("div", { class: "as-row" });
        const chips = kats.map((k, ki) => h("button", { class: "chip", type: "button", onclick: () => { if (row.dataset.lock) return; v = ki; chips.forEach((c, j) => c.classList.toggle("sel", j === ki)); mark(row, null); } }, k));
        row.append(h("div", { class: "as-t", html: it.t }), h("div", { class: "chips" }, chips));
        const target = typeof it.k === "number" ? it.k : kats.indexOf(it.k);
        return { el: row, check(silent) { const ok = v === target; if (!silent) mark(row, ok); return ok; }, reveal() { v = target; chips.forEach((c, j) => c.classList.toggle("sel", j === target)); }, answer: () => v, set: (x) => { v = x; chips.forEach((c, j) => c.classList.toggle("sel", j === x)); }, filled: () => v != null, lock() { row.dataset.lock = 1; } };
      });
      items.forEach((i) => list.append(i.el));
      body.append(list);
      return std(items);
    },
  };

  /* ====================== Reihenfolge ====================== */
  EX.reihenfolge = {
    mount(body, ex, ctx) {
      const correct = ex.items.slice();
      let cur = shuffle(correct);
      if (cur.every((x, i) => x === correct[i])) cur.reverse();
      const ol = h("ol", { class: "order" });
      const top = h("div", { class: "order-cap" }, "▲ ", ex.oben || "oben");
      const bot = h("div", { class: "order-cap" }, "▼ ", ex.unten || "unten");
      let dragIdx = null, locked = false, results = null;
      function render() {
        ol.innerHTML = "";
        cur.forEach((t, i) => {
          const li = h("li", { class: "ord-item", draggable: "true" },
            h("span", { class: "grip" }, "⠿"), h("span", { class: "ord-t", html: t }),
            h("span", { class: "ord-btns" },
              h("button", { type: "button", class: "mini", "aria-label": "nach oben", onclick: () => move(i, -1) }, "▲"),
              h("button", { type: "button", class: "mini", "aria-label": "nach unten", onclick: () => move(i, 1) }, "▼")));
          if (results) mark(li, results[i]);
          li.addEventListener("dragstart", () => { dragIdx = i; li.classList.add("drag"); });
          li.addEventListener("dragend", () => li.classList.remove("drag"));
          li.addEventListener("dragover", (e) => e.preventDefault());
          li.addEventListener("drop", (e) => { e.preventDefault(); if (dragIdx == null || locked) return; const [m] = cur.splice(dragIdx, 1); cur.splice(i, 0, m); dragIdx = null; results = null; render(); });
          ol.append(li);
        });
      }
      function move(i, d) { if (locked) return; const j = i + d; if (j < 0 || j >= cur.length) return; [cur[i], cur[j]] = [cur[j], cur[i]]; results = null; render(); }
      render();
      body.append(top, ol, bot);
      return {
        check(silent) { const r = cur.map((t, i) => t === correct[i]); if (!silent) { results = r; render(); } return r; },
        revealAll() { cur = correct.slice(); results = null; render(); },
        answer: () => cur.slice(), set: (v) => { if (Array.isArray(v)) { cur = v.slice(); render(); } }, lock() { locked = true; },
        count: () => correct.length,
      };
    },
  };

  /* ====================== Schieber / Schätzen ====================== */
  EX.schieber = {
    mount(body, ex, ctx) {
      const start = ex.start ?? Math.round((ex.min + ex.max) / 2);
      const out = h("output", { class: "sl-out" }, `${start} ${ex.einheit || ""}`);
      const range = h("input", { type: "range", min: ex.min, max: ex.max, step: ex.schritt || 1, value: start, class: "slider" });
      const vis = h("div", { class: "sl-vis" });
      function draw() {
        const v = +range.value;
        out.textContent = `${v.toLocaleString("de-CH")} ${ex.einheit || ""}`;
        if (ex.visual === "kreis") {
          const a = (v / 100) * 360, r = 70, cx = 80, cy = 80;
          const rad = ((a - 90) * Math.PI) / 180, x = cx + r * Math.cos(rad), y = cy + r * Math.sin(rad);
          const large = a > 180 ? 1 : 0;
          vis.innerHTML = `<svg viewBox="0 0 160 160" class="pie"><circle cx="80" cy="80" r="70" fill="#d8c79f"/>${v >= 100 ? '<circle cx="80" cy="80" r="70" fill="#2f7fa3"/>' : v > 0 ? `<path d="M80 80 L80 10 A70 70 0 ${large} 1 ${x.toFixed(1)} ${y.toFixed(1)} Z" fill="#2f7fa3"/>` : ""}</svg><div class="pie-leg"><span class="sw sea"></span>${ex.labelA || "Wasser"} ${v} %<br><span class="sw land"></span>${ex.labelB || "Land"} ${100 - v} %</div>`;
        }
      }
      range.addEventListener("input", () => { draw(); mark(wrap, null); });
      const wrap = h("div", { class: "sl" }, h("div", { class: "q-text", html: ex.frage }), h("div", { class: "sl-row" }, h("span", { class: "sl-min" }, ex.min), range, h("span", { class: "sl-max" }, ex.max)), out, vis);
      body.append(wrap); draw();
      const item = { el: wrap, check(silent) { const ok = Math.abs(+range.value - ex.a) <= (ex.toleranz || 0); if (!silent) mark(wrap, ok); return ok; }, reveal() { range.value = ex.a; draw(); }, answer: () => +range.value, set: (v) => { if (v != null) { range.value = v; draw(); } }, lock() { range.disabled = true; } };
      return std([item]);
    },
  };

  /* ====================== Koordinaten ablesen ====================== */
  EX.koordinaten = {
    mount(body, ex, ctx) {
      const zm = LP.zoomMap();
      body.append(zm.box);
      const ov = zm.ov;
      const letters = "ABCDEFGHIJ";
      ex.punkte.forEach((p, i) => {
        const [x, y] = LP.eqXY(p.lat, p.lon);
        ov.insertAdjacentHTML("beforeend", `<g class="pin"><circle cx="${x}" cy="${y}" r="7"/><text x="${x + 11}" y="${y - 8}">${letters[i]}</text></g>`);
      });
      const tol = ex.toleranz ?? 3;
      const grid = h("div", { class: "coord-grid" });
      const items = ex.punkte.map((p, i) => {
        const la = h("input", { class: "c-in num", inputmode: "numeric", style: "width:5ch", "aria-label": "Breite in Grad" });
        const ns = h("select", { class: "c-in" }, h("option", { value: "" }, "N/S"), h("option", { value: "N" }, "N"), h("option", { value: "S" }, "S"));
        const lo = h("input", { class: "c-in num", inputmode: "numeric", style: "width:5ch", "aria-label": "Länge in Grad" });
        const ew = h("select", { class: "c-in" }, h("option", { value: "" }, "E/W"), h("option", { value: "E" }, "E"), h("option", { value: "W" }, "W"));
        const row = h("div", { class: "coord-row" }, h("b", {}, letters[i] + (p.name && ex.namenZeigen ? ` – ${p.name}` : "")), la, "°", ns, h("span", { class: "sep" }, ";"), lo, "°", ew);
        [la, lo, ns, ew].forEach((e) => e.addEventListener("input", () => mark(row, null)));
        grid.append(row);
        const sol = () => { const lat = Math.abs(p.lat), lon = Math.abs(p.lon); return [Math.round(lat), p.lat >= 0 ? "N" : "S", Math.round(lon), p.lon >= 0 ? "E" : "W"]; };
        return {
          el: row,
          check(silent) {
            const vlat = num(la.value) * (ns.value === "S" ? -1 : 1), vlon = num(lo.value) * (ew.value === "W" ? -1 : 1);
            const nsOk = Math.abs(p.lat) < 1 || ns.value === (p.lat >= 0 ? "N" : "S");
            const ewOk = Math.abs(p.lon) < 1 || Math.abs(Math.abs(p.lon) - 180) < 1 || ew.value === (p.lon >= 0 ? "E" : "W");
            const ok = nsOk && ewOk && Math.abs(vlat - p.lat) <= tol && Math.abs(vlon - p.lon) <= tol;
            if (!silent) mark(row, ok); return ok;
          },
          reveal() { const s = sol(); la.value = s[0]; ns.value = s[1]; lo.value = s[2]; ew.value = s[3]; },
          answer: () => [la.value, ns.value, lo.value, ew.value], set: (v) => { if (v) { [la.value, ns.value, lo.value, ew.value] = v; } },
          filled: () => la.value.trim() !== "" && lo.value.trim() !== "" && (Math.abs(p.lat) < 1 || num(la.value) === 0 || ns.value !== "") && (Math.abs(p.lon) < 1 || num(lo.value) === 0 || ew.value !== ""),
          lock() { [la, lo, ns, ew].forEach((e) => (e.disabled = true)); },
        };
      });
      body.append(grid);
      return std(items);
    },
  };

  /* ====================== Orte zu Koordinaten finden ======================
     Lernende wählen einen Buchstaben und klicken auf die Karte.
     Auch in der Lernkontrolle nutzbar (kein Spiel, normales Prüfen). */
  EX.ortfinden = {
    mount(body, ex, ctx) {
      const letters = "ABCDEFGHIJ";
      const tol = ex.toleranz ?? 5;
      let aktiv = 0, locked = false;
      const pos = ex.ziele.map(() => null);
      const auswahl = h("div", { class: "of-pick" });
      const zm = LP.zoomMap({ onTap(la, lo, x, y) {
        if (locked) return;
        pos[aktiv] = [x, y];
        rows[aktiv].classList.remove("ok", "bad");
        const next = pos.findIndex((p) => !p); if (next >= 0) aktiv = next;
        draw();
      } });
      body.append(auswahl, zm.box);
      const ov = zm.ov;
      const rows = ex.ziele.map((z, i) => {
        const b = h("button", { type: "button", class: "chip of-chip", onclick: () => { if (locked) return; aktiv = i; draw(); } }, h("b", {}, letters[i]), " ", h("span", { class: "mono" }, LP.fmtCoord(z.lat, z.lon)));
        auswahl.append(b); return b;
      });
      function draw() {
        rows.forEach((b, i) => { b.classList.toggle("sel", i === aktiv); b.classList.toggle("placed", !!pos[i]); });
        ov.innerHTML = pos.map((p, i) => p ? `<g class="pin"><circle cx="${p[0]}" cy="${p[1]}" r="7"/><text x="${p[0] + 10}" y="${p[1] - 8}">${letters[i]}</text></g>` : "").join("");
      }
      draw();
      const items = ex.ziele.map((z, i) => ({
        el: rows[i],
        check(silent) {
          if (!pos[i]) { if (!silent) mark(rows[i], false); return false; }
          const [lat, lon] = LP.eqLatLon(pos[i][0], pos[i][1]);
          const ok = Math.abs(lat - z.lat) <= tol && Math.abs(lon - z.lon) <= tol;
          if (!silent) mark(rows[i], ok); return ok;
        },
        reveal() { pos[i] = LP.eqXY(z.lat, z.lon); draw(); },
        answer: () => (pos[i] ? LP.eqLatLon(pos[i][0], pos[i][1]).map((v) => Math.round(v)) : null),
        set: (v) => { if (v) { pos[i] = LP.eqXY(v[0], v[1]); draw(); } },
        filled: () => !!pos[i],
        lock() { locked = true; },
        inline: true,
      }));
      return std(items);
    },
  };

  /* ====================== Karten-Klickspiel (Spiel) ====================== */
  EX.karte = {
    game: true,
    mount(body, ex, ctx) {
      const modus = ex.modus; // "kontinente" | "ozeane" | "koordinaten"
      const proj = modus === "kontinente" ? "ne" : "eq";
      const ziele = ex.mischen === false ? ex.ziele : shuffle(ex.ziele);
      const prompt = h("div", { class: "game-prompt" });
      const status = h("div", { class: "game-status" });
      const koord = modus === "koordinaten";
      const zm = koord ? LP.zoomMap({ onTap: (la, lo, x, y) => tapKoord(la, lo, x, y) }) : null;
      const mapBox = koord ? zm.box : h("div", { class: "map-box clickable", html: LP.mapSVG(proj, { farbig: !!ex.farbig }) });
      const help = h("button", { class: "reveal", type: "button", style: "display:none", onclick: showMe }, "👁 Zeig's mir (max. 50 Aura)");
      body.append(prompt, mapBox, h("div", { class: "game-foot" }, status, help));
      const svg = $("svg", mapBox), ov = $(".map-overlay", mapBox);
      // Treffer bleiben mit Namen auf der Karte stehen (Koordinaten-Modus)
      function bleibt(z) {
        const [x, y] = LP.eqXY(z.lat, z.lon);
        ov.insertAdjacentHTML("beforeend", `<g class="pin hit"><circle cx="${x}" cy="${y}" r="7"/>${z.name ? `<text x="${x > 820 ? x - 11 : x + 11}" y="${y + 6}" text-anchor="${x > 820 ? "end" : "start"}">${esc(z.name)}</text>` : ""}</g>`);
      }
      function tapKoord(lat, lon, x, y) {
        if (fertig || ctx.locked) return;
        const z = ziele[idx]; const tol = z.toleranz ?? ex.toleranz ?? 2;
        const dLat = lat - z.lat, dLon = lon - z.lon;
        if (Math.abs(dLat) <= tol && Math.abs(dLon) <= tol) { bleibt(z); status.textContent = ""; next(true); return; }
        flash(x, y, false, LP.fmtCoord(lat, lon));
        wrong();
        const tipp = [];
        if (Math.abs(dLat) > tol) tipp.push(dLat > 0 ? "weiter nach Süden" : "weiter nach Norden");
        if (Math.abs(dLon) > tol) tipp.push(dLon > 0 ? "weiter nach Westen" : "weiter nach Osten");
        status.textContent = `Daneben – ${tipp.join(" und ")}. (Fehlklicks: ${fehler})`;
      }
      let idx = 0, fehler = 0, falschHier = 0, aufgedeckt = false, fertig = false;
      const fehlerProZiel = [];
      function show() {
        const z = ziele[idx];
        const txt = modus === "koordinaten" ? `Klicke auf <b class="mono">${LP.fmtCoord(z.lat, z.lon)}</b>${z.frage ? ` – ${z.frage}` : ""}` : `Klicke auf: <b>${z.name || (modus === "kontinente" ? LP.KONT_NAME[z.key] : LP.OZEAN_NAME[z.key])}</b>`;
        prompt.innerHTML = `<span class="game-step">${idx + 1}/${ziele.length}</span> ${txt}`;
        status.textContent = fehler ? `Fehlklicks: ${fehler}` : "";
        help.style.display = "none"; falschHier = 0;
      }
      function flash(x, y, ok, label) {
        const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
        g.setAttribute("class", "flash " + (ok ? "ok" : "bad"));
        g.innerHTML = `<circle cx="${x}" cy="${y}" r="9"/>${label ? `<text x="${x + 13}" y="${y + 5}">${esc(label)}</text>` : ""}`;
        ov.append(g); setTimeout(() => g.remove(), ok ? 1600 : 1400);
      }
      function next(ok) {
        fehlerProZiel.push(falschHier);
        idx++;
        if (idx >= ziele.length) { fertig = true; prompt.innerHTML = "🏁 Geschafft!"; help.style.display = "none"; ctx.finish({ fehler, aufgedeckt, items: fehlerProZiel.map((f) => f === 0) }); }
        else setTimeout(show, ok ? 500 : 900);
      }
      function wrong() { fehler++; falschHier++; status.textContent = `Fehlklicks: ${fehler}`; if (falschHier >= 2) help.style.display = ""; }
      function showMe() {
        aufgedeckt = true; const z = ziele[idx];
        if (modus === "kontinente") { const pth = $(`.land[data-k="${z.key}"]`, svg); pth.classList.add("hint"); setTimeout(() => pth.classList.remove("hint"), 2000); }
        else if (modus === "koordinaten") { const [x, y] = LP.eqXY(z.lat, z.lon); flash(x, y, true, z.name || "hier"); }
        else { const c = { pazifik: [-150, 0], atlantik: [-35, 15], indik: [75, -20], arktis: [0, 80], suedpolarmeer: [0, -68] }[z.key]; const [x, y] = LP.eqXY(c[1], c[0]); flash(x, y, true, LP.OZEAN_NAME[z.key]); }
      }
      if (!koord) svg.addEventListener("click", (e) => {
        if (fertig || ctx.locked) return;
        const z = ziele[idx]; const pt = LP.svgPoint(svg, e);
        if (modus === "kontinente") {
          const k = e.target?.dataset?.k;
          if (!k) { flash(pt.x, pt.y, false, "Meer"); wrong(); return; }
          if (k === z.key) { e.target.classList.add("found"); flash(pt.x, pt.y, true, LP.KONT_NAME[k]); next(true); }
          else { flash(pt.x, pt.y, false, LP.KONT_NAME[k]); wrong(); }
        } else if (modus === "ozeane") {
          if (e.target?.dataset?.k) { flash(pt.x, pt.y, false, "Land"); wrong(); return; }
          const [lat, lon] = LP.eqLatLon(pt.x, pt.y); const o = LP.ozeanAt(lat, lon);
          if (o === z.key) { flash(pt.x, pt.y, true, LP.OZEAN_NAME[o]); next(true); } else { flash(pt.x, pt.y, false, LP.OZEAN_NAME[o]); wrong(); }
        } else {
          const [lat, lon] = LP.eqLatLon(pt.x, pt.y); const tol = z.toleranz ?? ex.toleranz ?? 6;
          const ok = Math.abs(lat - z.lat) <= tol && Math.abs(lon - z.lon) <= tol;
          flash(pt.x, pt.y, ok, ok ? (z.name || "✓") : LP.fmtCoord(lat, lon));
          if (ok) next(true); else wrong();
        }
      });
      show();
      return { lock() { fertig = true; }, restartable: true };
    },
  };

  /* ====================== Memory (Spiel) ====================== */
  EX.memory = {
    game: true,
    mount(body, ex, ctx) {
      const cards = shuffle(ex.paare.flatMap(([a, b], i) => [{ t: a, p: i, s: "a" }, { t: b, p: i, s: "b" }]));
      const grid = h("div", { class: "memory" });
      const info = h("div", { class: "game-status" }, "Züge: 0");
      let open = [], moves = 0, found = 0, busy = false;
      cards.forEach((c) => {
        const el = h("button", { class: "mem-card " + c.s, type: "button" }, h("span", { class: "mem-back" }, "?"), h("span", { class: "mem-front", html: c.t }));
        el.addEventListener("click", () => {
          if (busy || el.classList.contains("open") || el.classList.contains("done")) return;
          el.classList.add("open"); open.push({ el, c });
          if (open.length === 2) {
            moves++; info.textContent = `Züge: ${moves}`;
            const [x, y] = open;
            if (x.c.p === y.c.p) { x.el.classList.add("done"); y.el.classList.add("done"); open = []; found++;
              if (found === ex.paare.length) { const extra = moves - ex.paare.length; const f = extra <= 3 ? 0 : extra <= 6 ? 1 : extra <= 9 ? 2 : extra <= 13 ? 3 : 4; setTimeout(() => ctx.finish({ fehler: f, aufgedeckt: false, info: `${moves} Züge` }), 500); }
            } else { busy = true; setTimeout(() => { x.el.classList.remove("open"); y.el.classList.remove("open"); open = []; busy = false; }, 1100); }
          }
        });
        grid.append(el);
      });
      body.append(h("p", { class: "hint-line" }, `Finde die ${ex.paare.length} Paare. Je weniger Züge, desto mehr Aura (perfekt: ${ex.paare.length + 3} Züge oder weniger).`), grid, info);
      return { lock() { busy = true; } };
    },
  };

  /* ====================== Partner-Duell (Spiel) ====================== */
  EX.duell = {
    game: true,
    mount(body, ex, ctx) {
      const setup = h("div", { class: "duell-setup" });
      const mail = LP.emailModus();
      const p2 = h("input", { class: "c-in", placeholder: mail ? "E-Mail deiner Partnerin / deines Partners" : "Code deiner Partnerin / deines Partners", style: "width:26ch", autocomplete: "off", autocapitalize: "none" });
      const nm = (c) => (mail ? LP.nameAusEmail(c) : c);
      const start = h("button", { class: "btn primary", type: "button" }, "Duell starten");
      setup.append(h("p", {}, "Setzt euch zu zweit an ein Gerät. Ihr beantwortet abwechselnd je eine Frage. Jede richtige Antwort gibt 10 Aura – für beide!"),
        h("div", { class: "duell-p" }, h("span", { class: "pl a" }, "Spieler:in 1: ", h("b", {}, nm(ctx.code))), h("span", { class: "pl b" }, "Spieler:in 2: ", p2)), start);
      body.append(setup);
      start.addEventListener("click", () => {
        const code2 = mail ? LP.normEmail(p2.value) : LP.cleanCode(p2.value);
        if (!(mail ? LP.emailOk(code2) : LP.validCode(code2)) || code2 === ctx.code) { p2.classList.add("bad"); p2.placeholder = mail ? "Schul-E-Mail eingeben (Vorname.Nachname reicht)" : "gültigen Code eingeben, z. B. FUCHS-42"; p2.value = ""; return; }
        setup.remove(); play(code2);
      });
      function play(code2) {
        const qs = shuffle(ex.fragen).slice(0, ex.runden || 10);
        const score = [0, 0]; let i = 0;
        const board = h("div", { class: "duell-board" });
        const stage = h("div", { class: "duell-stage" });
        body.append(board, stage);
        const names = [nm(ctx.code), nm(code2)];
        function drawBoard() { board.innerHTML = `<div class="sc ${i % 2 === 0 ? "turn" : ""}"><span>${names[0]}</span><b>${score[0]}</b></div><div class="vs">⚔️</div><div class="sc ${i % 2 === 1 ? "turn" : ""}"><span>${names[1]}</span><b>${score[1]}</b></div>`; }
        function q() {
          drawBoard();
          if (i >= qs.length) {
            const t = score[0] === score[1] ? "Unentschieden – stark!" : `${names[score[0] > score[1] ? 0 : 1]} gewinnt das Duell!`;
            stage.innerHTML = `<div class="duell-end"><div class="big">🏆</div><p><b>${t}</b></p><p>${names[0]}: +${score[0] * 10} Aura · ${names[1]}: +${score[1] * 10} Aura</p></div>`;
            ctx.finish({ auraFix: score[0] * 10, partner: { code: code2, aura: score[1] * 10 }, fehler: 0, aufgedeckt: false });
            return;
          }
          const f = qs[i]; const who = i % 2;
          stage.innerHTML = "";
          stage.append(h("div", { class: "duell-who" }, `${names[who]} ist dran`), h("div", { class: "q-text", html: f.f }));
          const opts = shuffle(f.o.map((t, k) => ({ t, k })));
          const list = h("div", { class: "opts" });
          opts.forEach((o) => list.append(h("button", { class: "opt", type: "button", onclick: (ev) => {
            const ok = o.k === f.a; if (ok) score[who]++;
            $$(".opt", list).forEach((b) => (b.disabled = true));
            ev.currentTarget.classList.add(ok ? "ok" : "bad");
            if (!ok) $$(".opt", list).find((b) => b.textContent.trim() === f.o[f.a])?.classList.add("ok");
            i++; setTimeout(q, ok ? 900 : 1700);
          } }, h("span", { class: "dot" }), o.t)));
          stage.append(list);
        }
        q();
      }
      return { lock() {} };
    },
  };

  /* ---------- Standard-Paket für Formular-Typen ---------- */
  function std(items) {
    return {
      items,
      check(silent) { return items.map((it) => it.check(silent)); },
      empties() { return items.filter((it) => it.filled && !it.filled()); },
      markEmpty(list) { items.forEach((it) => it.el.classList.toggle("empty", list.includes(it))); },
      lock() { items.forEach((it) => it.lock && it.lock()); },
      answer() { return items.map((it) => it.answer && it.answer()); },
      set(arr) { if (Array.isArray(arr)) items.forEach((it, i) => it.set && it.set(arr[i])); },
      showReveal(results, onReveal) {
        items.forEach((it, i) => {
          if (it._rv) { it._rv.remove(); it._rv = null; }
          if (results[i] === false) {
            const b = revealBtn(() => { it.reveal(); b.remove(); it._rv = null; onReveal(); it.check(false); });
            it._rv = b;
            if (it.inline) it.el.after(b); else it.el.append(b);
          }
        });
      },
      clearReveal() { items.forEach((it) => { if (it._rv) { it._rv.remove(); it._rv = null; } }); },
    };
  }

  /* ============================================================
     RAHMEN: baut eine Aufgaben-Karte inkl. Prüfen, Aura, Speichern
     ctx: { code, ergebnis, loesungFrei, onResult(res), onOpen(res), onAnalog(), creditPartner }
     ============================================================ */
  LP.mountExercise = function (container, ex, ctx) {
    container.innerHTML = "";
    const done = ctx.ergebnis;
    const card = h("article", { class: `ex ex-${ex.typ}`, id: "ex-" + ex.id });
    const badge = h("span", { class: "aura-badge" });
    const head = h("header", { class: "ex-head" },
      h("div", { class: "ex-meta" }, h("span", { class: "ex-type" }, TYP_LABEL[ex.typ] || ex.typ), ex.zusatz ? h("span", { class: "tag zusatz" }, "Zusatz") : null, ex.partner ? h("span", { class: "tag partner" }, "👥 Partnerarbeit") : null, ex.dauer ? h("span", { class: "tag" }, "⏱ " + ex.dauer) : null),
      h("h4", { class: "ex-title" }, ex.titel), badge);
    card.append(head);
    if (ex.auftrag) card.append(h("div", { class: "ex-task", html: ex.auftrag }));
    if (ex.atlas) card.append(LP.atlasHint(ex.atlas));
    if (ex.tipp) card.append(h("details", { class: "tipp" }, h("summary", {}, "💡 Tipp"), h("div", { html: ex.tipp })));
    const body = h("div", { class: "ex-body" });
    card.append(body);
    const foot = h("footer", { class: "ex-foot" });
    card.append(foot);
    container.append(card);

    const setBadge = (txt, cls) => { badge.textContent = txt; badge.className = "aura-badge " + (cls || ""); };

    /* --- Offene Aufgabe ---
       ex.felder: ["Idee 1", …] oder [{ label, platzhalter }] → je ein Feld, alle müssen ausgefüllt sein
       ohne felder: ein Textfeld mit ex.min Zeichen (Standard 20)
       ex.kriterien: Liste für Lehrperson und KI-Rückmeldung */
    if (ex.typ === "offen") {
      const st = ctx.offen;
      const felder = (ex.felder || []).map((f) => (typeof f === "string" ? { label: f } : f));
      const minFeld = ex.minFeld || 6;
      let tas;
      if (felder.length) {
        tas = felder.map((f, i) => {
          const ta = h("textarea", { class: "open-ta feld", rows: f.zeilen || 2, placeholder: f.platzhalter || "…" });
          if (st?.felder) ta.value = st.felder[i] || "";
          body.append(h("label", { class: "open-feld" }, h("span", { class: "open-lbl" }, f.label), ta));
          return ta;
        });
      } else {
        const ta = h("textarea", { class: "open-ta", rows: ex.zeilen || 5, placeholder: ex.platzhalter || "Schreibe hier…" });
        if (st) ta.value = st.text || "";
        body.append(ta); tas = [ta];
      }
      const min = ex.min || 20;
      const voll = () => (felder.length ? tas.filter((t) => t.value.trim().length >= minFeld).length : 0);
      const ok = () => (felder.length ? voll() === felder.length : tas[0].value.trim().length >= min);
      const text = () => (felder.length ? felder.map((f, i) => `${f.label}: ${tas[i].value.trim()}`).join("\n") : tas[0].value.trim());
      const cnt = h("span", { class: "muted small" });
      const upd = () => { cnt.classList.remove("warn"); cnt.textContent = felder.length ? `${voll()} von ${felder.length} Feldern ausgefüllt` : (tas[0].value.trim().length >= min ? "✓ bereit" : "Schreib ein paar Sätze."); };
      tas.forEach((t) => t.addEventListener("input", upd)); upd();
      const btn = h("button", { class: "btn primary", type: "button" }, st ? "Antwort aktualisieren" : "Abschicken");
      btn.addEventListener("click", () => {
        if (!ok()) { cnt.classList.add("warn"); cnt.textContent = felder.length ? `Fülle alle ${felder.length} Felder aus (${voll()} von ${felder.length}).` : "Das ist noch etwas kurz – schreib ein paar Sätze."; return; }
        ctx.onOpen({ text: text(), felder: felder.length ? tas.map((t) => t.value.trim()) : undefined }); setBadge(`✓ +${LP.AURA.offen} Aura`, "won"); btn.textContent = "Antwort aktualisieren";
      });
      // KI-Rückmeldung (falls eingerichtet)
      if (ctx.ki && ex.ki !== false) {
        const MAX = 3;
        const verlauf = (st?.ki || []).slice();
        const kiBox = h("div", { class: "ki-box" });
        const kiBtn = h("button", { class: "btn ghost", type: "button" });
        const zeig = () => {
          kiBox.innerHTML = "";
          verlauf.forEach((k, i) => kiBox.append(h("div", { class: "ki-msg" }, h("b", {}, `🤖 Rückmeldung ${i + 1}`), h("div", { class: "ki-txt" }, k.text))));
          const rest = MAX - verlauf.length;
          kiBtn.textContent = rest > 0 ? `🤖 Rückmeldung holen (noch ${rest})` : "🤖 Keine Rückmeldungen mehr";
          kiBtn.disabled = rest <= 0;
        };
        kiBtn.addEventListener("click", async () => {
          if (!text().replace(/^[^:]*:\s*$/gm, "").trim()) { cnt.classList.add("warn"); cnt.textContent = "Schreib zuerst etwas – dann gibt es eine Rückmeldung."; return; }
          kiBtn.disabled = true; kiBtn.textContent = "🤖 Die KI liest deine Antwort …";
          const r = await ctx.ki({ aufgabe: ex.id, titel: ex.titel, auftrag: (ex.auftrag || "").replace(/<[^>]+>/g, " "), kriterien: ex.kriterien || ex.raster || [], musterloesung: (ex.loesung || "").replace(/<[^>]+>/g, " "), text: text() });
          if (r?.text) { verlauf.push({ text: r.text, ts: Date.now() }); ctx.onKi && ctx.onKi(verlauf, text()); zeig(); }
          else { zeig(); kiBox.append(h("div", { class: "ki-msg err" }, r?.fehler || "Keine Rückmeldung erhalten.")); }
        });
        zeig();
        body.append(h("p", { class: "ki-info muted small" }, "Tipp: Hol dir eine Rückmeldung der KI, verbessere deine Antwort und schick sie dann ab. Die KI gibt keine Noten – deine Lehrperson sieht deine Antwort."), kiBox);
        foot.append(cnt, kiBtn, btn);
      } else foot.append(cnt, btn);
      if (st) setBadge(`✓ +${LP.AURA.offen} Aura`, "won"); else setBadge(`+${LP.AURA.offen} Aura`);
      if (ex.loesung) addSolution(card, ex, ctx, "Mögliche Antworten");
      return;
    }

    /* --- Analoge Aufgabe (Arbeitsblatt) --- */
    if (ex.typ === "analog") {
      const st = ctx.analog; // {status:'abgegeben'|'geprueft'}
      if (ex.material?.length) body.append(materialRow(ex.material));
      if (ex.blattSeite) body.append(h("p", { class: "dossier-ref" }, "📄 ", h("b", {}, "Dossier: "), ex.blattSeite));
      const info = h("span", { class: "muted small" });
      const selbst = !!ex.selbstkontrolle;
      const btn = h("button", { class: "btn", type: "button" }, ex.knopf || (selbst ? "✓ Erledigt und korrigiert" : "✏️ Erledigt – ich gebe ab"));
      function upd(s) {
        if (s && selbst) { setBadge(`✓ +${LP.AURA.analogAbgegeben + LP.AURA.analogGeprueft}`, "won"); info.textContent = "Erledigt. Stark!"; btn.remove(); return; }
        if (!s) { setBadge(`+${LP.AURA.analogAbgegeben + LP.AURA.analogGeprueft} Aura`); info.textContent = ex.hinweisFertig || (selbst ? "Wenn du fertig bist und alles korrigiert ist, melde es hier." : "Wenn du fertig bist, gib das Blatt ab und melde es hier."); }
        else if (s.status === "geprueft") { setBadge(`✓ geprüft +${LP.AURA.analogAbgegeben + LP.AURA.analogGeprueft}`, "won"); info.textContent = "Von deiner Lehrperson abgehakt. Super!"; btn.remove(); }
        else { setBadge(`⏳ +${LP.AURA.analogAbgegeben} · wartet`, "wait"); info.textContent = "Abgegeben. Sobald deine Lehrperson es abhakt, gibt's +" + LP.AURA.analogGeprueft + " Aura."; btn.textContent = "✓ abgegeben"; btn.disabled = true; }
      }
      btn.addEventListener("click", () => { ctx.onAnalog({ selbst }); upd({ status: selbst ? "geprueft" : "abgegeben" }); });
      upd(st);
      foot.append(info, btn);
      if (ex.loesung) addSolution(card, ex, ctx, "Lösung");
      return;
    }

    /* --- Auto-korrigierte Aufgaben --- */
    const T = EX[ex.typ];
    if (!T) { body.append(h("p", {}, "Unbekannter Aufgabentyp: " + ex.typ)); return; }
    let practice = !!done;
    function start(asPractice) {
      body.innerHTML = ""; foot.innerHTML = "";
      practice = asPractice;
      let firstErrors = null, revealed = false, finished = false;
      if (done && asPractice) setBadge(`✓ +${done.aura} Aura · Übungsmodus`, "won");
      else setBadge("bis +100 Aura");
      const fb = h("div", { class: "ex-fb", role: "status" });
      const inst = T.mount(body, ex, {
        code: ctx.code, locked: false,
        finish(res) { // nur für Spiele
          if (finished) return; finished = true;
          complete(res.fehler || 0, res.aufgedeckt, res);
        },
      });
      function complete(errors, rev, extra = {}) {
        const aura = extra.auraFix != null ? extra.auraFix : LP.auraFor(errors, rev);
        inst.lock && inst.lock();
        if (practice) { fb.innerHTML = `<b>Gut geübt!</b> ${errors ? `${errors} Fehler beim ersten Versuch.` : "Fehlerfrei!"} (Übungsmodus: keine neuen Aura-Punkte)`; fb.className = "ex-fb good"; }
        else {
          const res = { aura, fehler: errors, aufgedeckt: !!rev, fertig: true, ts: Date.now(), antwort: inst.answer ? inst.answer() : null, info: extra.info };
          if (extra.partner) res.partner = extra.partner.code;
          ctx.onResult(res, extra);
          setBadge(`✓ +${aura} Aura`, "won");
          fb.innerHTML = (errors === 0 && !rev ? "🎯 <b>Volltreffer!</b> " : rev ? "<b>Geschafft</b> – mit Hilfe. " : "<b>Geschafft!</b> ") + `+${aura} Aura` + (extra.info ? ` · ${extra.info}` : "");
          fb.className = "ex-fb good";
        }
        foot.innerHTML = "";
        foot.append(fb, h("button", { class: "btn ghost", type: "button", onclick: () => start(true) }, "↻ Nochmals üben"));
      }
      if (T.game) { foot.append(fb); return; }
      const btn = h("button", { class: "btn primary", type: "button" }, "Prüfen");
      btn.addEventListener("click", () => {
        if (inst.empties) {
          const leer = inst.empties();
          inst.markEmpty(leer);
          if (leer.length) {
            fb.className = "ex-fb hint";
            fb.innerHTML = `Noch <b>${leer.length}</b> ${leer.length === 1 ? "Feld" : "Felder"} leer (gelb gestrichelt). Fülle zuerst alles aus – erst dann wird geprüft.`;
            return;
          }
        }
        let res = inst.check(false);
        const total = Array.isArray(res) ? res.length : 0;
        const errors = res.filter((x) => !x).length;
        if (firstErrors == null) firstErrors = errors;
        if (errors === 0) { inst.clearReveal && inst.clearReveal(); complete(firstErrors, revealed); return; }
        fb.className = "ex-fb bad";
        fb.innerHTML = `<b>${total - errors} von ${total}</b> richtig. Korrigiere die rot markierten Stellen und prüfe nochmals.` + (firstErrors != null ? ` <span class="muted">(Aura gesichert: ${LP.auraFor(firstErrors, revealed)})</span>` : "");
        if (inst.showReveal) inst.showReveal(res, () => { revealed = true; fb.innerHTML += ' <span class="muted">· aufgedeckt → max. 50</span>'; });
        if (inst.revealAll && !foot.querySelector(".reveal")) foot.insertBefore(h("button", { class: "reveal", type: "button", onclick: (e) => { inst.revealAll(); revealed = true; e.currentTarget.remove(); } }, "👁 Lösung zeigen (max. 50 Aura)"), btn);
      });
      foot.append(fb, btn);
    }
    if (done) {
      // bereits gelöst: Zusammenfassung + Möglichkeit zum Üben
      setBadge(`✓ +${done.aura} Aura`, "won");
      body.append(h("div", { class: "done-box" }, h("div", { class: "done-big" }, done.fehler === 0 && !done.aufgedeckt ? "🎯" : "✅"),
        h("div", {}, h("b", {}, "Erledigt "), `· ${done.fehler} Fehler beim ersten Prüfen${done.aufgedeckt ? " · mit Aufdecken" : ""}${done.info ? " · " + done.info : ""}`, h("br"), h("span", { class: "muted small" }, LP.fmtDate(done.ts)))));
      foot.append(h("button", { class: "btn ghost", type: "button", onclick: () => start(true) }, "↻ Nochmals üben (ohne Aura)"));
    } else start(false);
  };

  function addSolution(card, ex, ctx, label) {
    const box = h("div", { class: "solution" });
    if (ctx.loesungFrei) {
      box.append(h("details", {}, h("summary", {}, "🔓 " + label + " anzeigen"), h("div", { class: "sol-body", html: ex.loesung })));
    } else box.append(h("div", { class: "sol-locked" }, "🔒 " + label + ": wird von deiner Lehrperson freigegeben. Sag ihr Bescheid, wenn du fertig bist."));
    card.append(box);
  }
  // Atlas-Hinweis: Seitenzahl kommt aus config.js (atlasSeiten), sonst Suchhinweis
  LP.atlasHint = function (a) {
    const seite = window.CONFIG?.atlasSeiten?.[a.key];
    const ausgabe = window.CONFIG?.atlas && window.CONFIG.atlas !== "offen" && !/\(/.test(String(seite || "")) ? ` (${window.CONFIG.atlas})` : "";
    return h("div", { class: "atlas-hint" }, "📕 ", h("b", {}, "Hilfe im Atlas: "), a.karte, a.key === "register" ? null : seite ? h("span", {}, " – ", h("b", {}, "Seite " + seite), ausgabe) : h("span", { class: "muted" }, " – suche sie im Inhaltsverzeichnis vorne im Atlas"), a.text ? h("div", { class: "small" }, a.text) : null);
  };
  function materialRow(list) {
    return h("div", { class: "mat-row" }, list.map((m) => { const M = LP.MATERIAL[m] || { icon: "•", label: m }; return h("span", { class: "mat-chip" }, M.icon + " " + M.label); }));
  }
  LP.materialRow = materialRow;
})();
