/* Lädt die Skripte in der richtigen Reihenfolge. */
(function () {
  const sb = window.CONFIG && window.CONFIG.speicher === "supabase" ? ["assets/vendor/supabase.js"] : [];
  const files = sb.concat(["assets/core.js", "assets/exercises.js", "assets/outsiders-core.js", "kurse/outsiders.js"]).concat(window.PAGE_SCRIPTS || []);
  (function next(i) {
    if (i >= files.length) return;
    const s = document.createElement("script");
    s.src = files[i];
    s.onload = () => next(i + 1);
    s.onerror = () => document.body.insertAdjacentHTML("afterbegin", `<p style="padding:20px;background:#fbe9e6;color:#c8463a;font-weight:700">Datei konnte nicht geladen werden: ${files[i]}</p>`);
    document.body.appendChild(s);
  })(0);
})();
