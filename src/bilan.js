// Suivi : quels sites et quelles notes donnent des réponses ? (calcul sans IA, sur les candidatures envoyées)
// ponytail: on ne connaît que le statut actuel. Un entretien suivi d'un refus compte comme « réponse », plus comme
// « entretien » ; il faudrait une colonne « a eu un entretien » pour être exact.
const REPONSES = ["Entretien", "Refusée", "Offre"];
const ENTRETIENS = ["Entretien", "Offre"];
const site = (c) => (!c || c === "—" ? "Non précisé" : c.startsWith("Carrières") ? "Sites carrières" : c);
const note = (s) => (s == null ? "Non notée" : s >= 75 ? "75 et plus" : s >= 60 ? "60 à 74" : "Moins de 60");
const ORDRE_NOTES = ["75 et plus", "60 à 74", "Moins de 60", "Non notée"];

export function bilan(candidatures) {
  const envoyees = candidatures.filter((c) => c.statut !== "À postuler");
  const compter = (cle) => {
    const m = new Map();
    for (const c of envoyees) {
      const k = cle(c), l = m.get(k) ?? { nom: k, envoyees: 0, reponses: 0, entretiens: 0 };
      l.envoyees++;
      if (REPONSES.includes(c.statut)) l.reponses++;
      if (ENTRETIENS.includes(c.statut)) l.entretiens++;
      m.set(k, l);
    }
    return [...m.values()];
  };
  return {
    total: compter(() => "Total")[0] ?? { nom: "Total", envoyees: 0, reponses: 0, entretiens: 0 },
    sites: compter((c) => site(c.canal)).sort((a, b) => b.envoyees - a.envoyees),
    notes: compter((c) => note(c.score)).sort((a, b) => ORDRE_NOTES.indexOf(a.nom) - ORDRE_NOTES.indexOf(b.nom)),
  };
}
