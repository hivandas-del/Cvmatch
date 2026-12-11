// Assistant de CVMatch : comprend une demande écrite ou dictée (« les offres avec Power BI en Suisse »)
// et la traduit en filtres. Tout tourne dans le navigateur, sans appel à une IA : instantané et gratuit.
// ponytail: règles + mots-clés, pas un vrai modèle ; une demande hors de ces cas → passer par CV MATCH (≈1 min).

const PAYS = {
  france: "FR", suisse: "CH", luxembourg: "LU", belgique: "BE", singapour: "SG", allemagne: "DE",
  "royaume-uni": "GB", "royaume uni": "GB", angleterre: "GB", londres: "GB", "pays-bas": "NL", "pays bas": "NL",
  canada: "CA", "etats-unis": "US", "etats unis": "US", usa: "US", espagne: "ES", italie: "IT",
  emirats: "AE", dubai: "AE", irlande: "IE", portugal: "PT", monaco: "MC", japon: "JP",
};
const ONGLETS = { suivi: "suivi", profil: "profil", analyse: "analyse", message: "message", refonte: "refonte", offres: "radar" };
// Mots qui ne disent rien sur le contenu de l'annonce : ce qui reste après eux = mots à chercher.
const VIDES = new Set(`je j tu il elle on me m moi te t mes mon ma les le la l des de du d un une au aux a et ou en dans sur pour par
  avec sans que qu qui quoi ou y ce ces cet cette celles ceux celle celui ca ça est sont soit
  montre montres montrez affiche affiches filtre filtres filtrer trouve trouves trouver cherche cherches chercher
  sors sort sortir donne donnes donner liste lister garde garder veux voudrais voir vois peux peut fais faire
  offres offre annonces annonce postes poste jobs job emplois emploi boulots taf
  seulement uniquement juste que slt stp svp plait plaît s il te vous merci
  parlent parle parlant mentionnent mentionne mentionnant contiennent contient contenant contenir
  inscrit inscrite inscrits ecrit ecrite ecrits marque marqué dedans demandent demande demandant exigent
  ont a ayant mot mots cle cles clé clés competence competences compétence compétences
  toutes tous tout les meilleures meilleurs bonnes bons nouvelles nouveaux recentes récentes`.split(/\s+/));

const sansAccents = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "");

export function comprendre(texte) {
  // t (original, accents gardés) et s (sans accents) ont la même longueur : on efface les mêmes positions dans les deux.
  let t = ` ${texte.normalize("NFC").toLowerCase().replace(/[’']/g, " ").replace(/-(moi|nous|les|en|toi|la|le)\b/g, " $1").replace(/[?!.;:]/g, " ")} `;
  let s = sansAccents(t);
  const prendre = (re) => {
    const m = s.match(re);
    if (!m) return null;
    const blanc = " ".repeat(m[0].length);
    t = t.slice(0, m.index) + blanc + t.slice(m.index + m[0].length);
    s = s.slice(0, m.index) + blanc + s.slice(m.index + m[0].length);
    return m;
  };
  const f = {}; // filtres à fusionner
  const autres = {}; // piste, vue, tri, q, mode, onglet, reset
  const dits = []; // ce qu'on a compris, pour la réponse

  if (prendre(/\b(tout effacer|efface tout|reinitialise\w*|reset|enleve (tous )?les filtres|retire (tous )?les filtres|sans filtres?)\b/)) {
    autres.reset = true; dits.push("filtres effacés");
  }
  const onglet = prendre(/\b(ouvre|va|aller|vas|passe|montre)( (dans|sur|a|au|à|vers))?( (le|la|l|mon|ma|mes))? (suivi|profil|analyse|message|refonte|offres)\b/);
  if (onglet) { autres.onglet = ONGLETS[onglet[6]]; dits.push(`onglet ${onglet[6]}`); }
  if (prendre(/\b(mode )?swipe\b/)) { autres.mode = "swipe"; dits.push("mode swipe"); }
  else if (prendre(/\b(mode |en )?liste\b/)) { autres.mode = "liste"; dits.push("mode liste"); }

  const sc = prendre(/\b(?:score|note)?\s*(?:de |d )?(?:plus de|au moins|minimum|min|>=?|superieure? a)\s*(\d{2})\b|\b(\d{2})\s*(?:\+|et plus|ou plus)/);
  if (sc) { f.seuil = Number(sc[1] || sc[2]); dits.push(`${f.seuil}+`); }

  const per = [[/\b(aujourd hui|du jour|24 ?h|dernieres? 24)\b/, 1, "24 h"], [/\b(3|trois) (derniers )?jours\b/, 3, "3 jours"],
    [/\b(cette semaine|7 (derniers )?jours|derniere semaine|semaine)\b/, 7, "7 jours"], [/\b(14 (derniers )?jours|deux semaines|2 semaines)\b/, 14, "14 jours"],
    [/\b(ce mois|30 (derniers )?jours|dernier mois|mois)\b/, 30, "30 jours"]];
  for (const [re, v, l] of per) if (prendre(re)) { f.periode = v; dits.push(l); break; }

  const contrats = [];
  for (const c of ["cdi", "cdd", "vie"]) if (prendre(new RegExp(`\\b(en )?${c}\\b`))) contrats.push(c.toUpperCase());
  if (contrats.length) { f.contrats = contrats; dits.push(contrats.join(" ou ")); }

  if (prendre(/\b(full )?(remote|teletravail|a distance)\b/)) { f.remote = true; dits.push("remote"); }
  if (prendre(/\b(mieux|bien|les plus) payee?s?\b/)) { f.salaire = true; autres.tri = "salaire"; dits.push("triées par salaire"); }
  else if (prendre(/\b(avec )?(le )?salaires? (affiche|indique|visible)s?\b|\bavec (un )?salaire\b/)) { f.salaire = true; dits.push("salaire affiché"); }

  if (prendre(/\b(pas (encore )?notees?|a noter|non notees?)\b/)) { f.note = "pre"; dits.push("pas encore notées"); }
  else if (prendre(/\bnotees?( par l ia)?\b/)) { f.note = "ia"; dits.push("notées par l'IA"); }

  if (prendre(/\b(likees?|aimees?|favoris|coups? de coeur)\b/)) { autres.vue = "likees"; dits.push("likées"); }
  else if (prendre(/\bignorees?\b/)) { autres.vue = "ignore"; dits.push("ignorées"); }

  if (prendre(/\b(a l etranger|international|hors de france)\b/)) { autres.piste = "B"; dits.push("international"); }
  else if (prendre(/\b(ile de france|idf)\b/)) { autres.piste = "A"; dits.push("Île-de-France"); }

  const pays = [];
  for (const [nom, cc] of Object.entries(PAYS)) if (prendre(new RegExp(`\\b(en |au |aux |a )?${nom}\\b`))) pays.push(cc);
  if (pays.length) {
    f.pays = [...new Set(pays)];
    let dn = null;
    try { dn = new Intl.DisplayNames(["fr"], { type: "region" }); } catch { /* vieux navigateur */ }
    dits.push(f.pays.map((cc) => dn?.of(cc) ?? cc).join(", "));
  }
  if (prendre(/\b(a |sur )?paris\b/)) { autres.q = "paris"; dits.push("Paris"); }

  if (prendre(/\b(plus recentes?|recentes?|nouvelles?|dernieres? (offres|publiees))\b/)) { autres.tri = "recent"; dits.push("plus récentes d'abord"); }
  else if (prendre(/\b(meilleures?|meilleurs|top|mieux notees?)\b/)) { autres.tri = "score"; dits.push("meilleur score d'abord"); }

  // Reste = mots à chercher dans l'annonce. « et » / « , » = toutes ; « ou » = l'une ou l'autre.
  const motsDe = (x) => x.split(/\s+/).filter((w) => w && !VIDES.has(sansAccents(w)));
  const mots = [];
  for (const partie of t.split(/,|\bet\b|\bainsi que\b|\bplus\b/)) {
    const groupe = partie.split(/\bou\b/).map((p) => motsDe(p).join(" ")).filter((p) => p.length >= 2);
    if (groupe.length) mots.push(groupe);
  }
  if (mots.length) { f.mots = mots; dits.push(`annonce contient ${mots.map((g) => g.map((p) => `« ${p} »`).join(" ou ")).join(" et ")}`); }

  return { f, ...autres, compris: dits.length > 0, dits };
}
