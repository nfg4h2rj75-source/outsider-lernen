/* Öffentliches Gerüst des Kurses: nur Nummern, KEINE Aufgaben und keine Inhalte.
   Die Kapitel selbst liegen in Supabase und kommen erst nach der Freigabe. */
window.KURS = {
  id: "outsiders",
  fach: "Deutsch",
  titel: "Die Outsider",
  untertitel: "Greaser, Socs und ein Sommer, der alles verändert. Löse die Aufgaben Kapitel für Kapitel und sammle Aura.",
  stationen: [
    ...Array.from({ length: 12 }, (_, i) => ({ id: "k" + String(i + 1).padStart(2, "0"), nr: i + 1, titel: "Kapitel " + (i + 1), icon: "📖" })),
    { id: "k13", nr: "★", titel: "Schlussaufgabe", icon: "🏁" },
  ],
};
