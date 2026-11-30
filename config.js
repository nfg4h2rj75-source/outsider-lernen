/* ============================================================
   EINSTELLUNGEN – Die Outsider
   ============================================================ */
window.CONFIG = {
  schule: "Schule Laupen",
  klasse: "Deutsch",
  // Datenspeicher: "supabase" = gemeinsamer Speicher (Betrieb), "lokal" = nur zum Testen im Browser
  speicher: "supabase",
  // Diese zwei Werte dürfen öffentlich sein (gleich wie bei den anderen Themen). NIE den «secret»/«service_role»-Key eintragen!
  supabase: { url: "https://kjmzblcqbbekgntalotz.supabase.co", anonKey: "sb_publishable_FRecdNv0dRQUpCFpYB6iZg_pnu_xPqY" },
  schulDomain: "schulelaupen.ch",
  // Aura-Ziel für die Note 6 (Note = 1 + 5 × Aura / Ziel, auf 0.5 gerundet)
  notenziel: 8500,
};
