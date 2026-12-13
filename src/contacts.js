// Contacts d'une offre : qui est le plus probablement LA bonne personne, et pourquoi.
// Sans IA : indices lus dans l'annonce, le titre du poste et le lieu. Vérif : node scripts/contacts-check.mjs
// ponytail: heuristique sur les intitulés ; si elle se trompe souvent, faire trancher CV MATCH (~1 min, des tokens).

const sansAccents = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const echapper = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const contient = (txt, mot) => new RegExp(`(^|[^a-z0-9])${echapper(mot)}([^a-z0-9]|$)`).test(txt);

// Mots trop généraux pour dire « même équipe » (on garde ceux qui précisent : platform, analytics, genai…).
const VIDES = new Set(("head of the and for de du des la le les et en a au aux manager director directeur directrice responsable lead " +
  "senior junior chief officer vp vice president principal global group groupe team equipe data donnees ia ai h f hf m w x cdi cdd " +
  "stage stagiaire alternance alternant intern internship vie business").split(" "));
const motsUtiles = (s) => sansAccents(s).split(/[^a-z0-9]+/).filter((m) => m.length > 2 && !VIDES.has(m));

const TECH = /\b(tech|it|data|ia|ai|digital|numerique|informatique|engineering|ingenieur|software|product|cloud|analytics|cyber)\b/;
const RECRUTE = /recrut|talent|sourc|acquisition/;
// Pas des noms de personne, même avec une majuscule.
const PAS_NOM = new Set(("service equipe team talent acquisition ressources humaines human resources recrutement recruitment direction " +
  "departement department madame monsieur mme mr mrs ms rh hr manager responsable charge chargee the our notre votre your groupe group " +
  "data head chief lead director directeur officer senior centre center us").split(" "));

// Personnes nommées dans l'annonce près d'un mot de contact (« Contact : Julie Martin », « rattaché à Marc Petit »).
export function nomsAnnonce(txt) {
  txt = txt ?? "";
  // Le nom suit directement « report to », « rattaché à », « please contact »… ou un « : » après « Contact », « Recruiter »…
  // (vu sur les annonces en base : sinon « Lead Data », « Recruiter Technical Interview » passent pour des noms).
  // Majuscule ou non sur le mot de contact (pas de drapeau i : les noms se repèrent à leur majuscule).
  const re = /((?:[Rr]eporting|[Rr]eport) to|[Rr]attach[ée]e? [àa]|[Ss]ous la responsabilit[ée] de|[Pp]lease contact|[Cc]ontactez|[Vv]euillez contacter|(?:[Cc]ontact(?: person)?|[Ii]nterlocut\w*|[Rr]ecrut\w*|[Rr]ecruiter|[Hh]iring manager|[Mm]anager)\s*[:–-])\s*([A-ZÉÈ][a-zéèëïîôç]+(?:-[A-ZÉÈ][a-zéèëïîôç]+)?(?: [A-ZÉÈ][A-Za-zéèëïîôç'-]+){1,2})/g;
  const noms = new Set();
  for (const m of txt.matchAll(re)) {
    const nom = m[2].trim();
    if (!nom.split(" ").some((w) => PAS_NOM.has(sansAccents(w)))) noms.add(nom);
  }
  return [...noms].slice(0, 3);
}

// Trie un groupe (rh ou managers) : le premier est « le plus probable », avec `exact` et `raisons`.
export function classer(personnes = [], offre = {}, groupe = "rh") {
  const annonce = sansAccents(offre.description);
  const ville = sansAccents((offre.location ?? "").split(/[,(]/)[0]).trim();
  const motsPoste = motsUtiles(offre.title);
  return personnes.map((p, i) => {
    const poste = sansAccents(p.poste);
    const raisons = [];
    let score = 0;
    const exact = !!p.nom && contient(annonce, sansAccents(p.nom));
    if (exact) { score += 100; raisons.push("citée dans l'annonce"); }
    if (groupe === "rh") {
      if (TECH.test(poste)) { score += 3; raisons.push("recrute pour la tech / data"); }
      if (RECRUTE.test(poste)) score += 1; // recruteur plutôt que RH généraliste
    } else {
      const communs = motsPoste.filter((m) => contient(poste, m));
      if (communs.length) { score += 2 * communs.length; raisons.push(`même domaine que le poste (${communs.join(", ")})`); }
    }
    if (ville.length > 2 && sansAccents(p.lieu).includes(ville)) { score += 2; raisons.push("même ville que l'offre"); }
    return { ...p, exact, raisons, score, i };
  }).sort((a, b) => b.score - a.score || a.i - b.i);
}
