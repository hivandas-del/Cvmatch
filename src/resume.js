// Résumé d'une annonce pour la carte Swipe : le poste, les compétences demandées, le télétravail, le salaire.
// Sans IA : lu dans le texte (d'un seul bloc, les retours à la ligne sont perdus à la collecte). Vérif : node scripts/resume-check.mjs
// ponytail: règles FR/EN, l'annonce garde sa langue ; si les résumés sont trop souvent ratés, les faire écrire par la tâche du matin (des tokens).

// ---------- découpage : intertitres connus → sections, puis phrases et puces ----------
const TITRES = {
  missions: "(?:Vos|Tes|Les|Your)(?: principales| main| key)? (?:missions?|responsabilités|responsibilities)(?: principales| will be| seront)?|Votre (?:mission|rôle)|Ta mission|Ton rôle|Missions? principales?|Missions(?= :)|Missions et responsabilités|" +
    "Descriptif du poste|Description du poste|Le poste(?= :)|What [Yy]ou[’']?(?:ll| will) (?:[Dd]o|[Bb]e [Dd]oing)|(?:Key |Main |Essential )?(?:Duties and )?Responsibilities|(?:Your|The|About the) [Rr]ole(?! is\\b)|How you[’']ll make an impact|Job [Dd]escription|Your (?:tasks|impact)",
  profil: "Profil(?: recherché| souhaité|(?= :))|(?:Votre|Ton) profil|Qui êtes-vous|Qualifications?(?= :| [A-Z•-])|Compétences (?:requises|techniques|clés|attendues|recherchées|fonctionnelles)|Who [Yy]ou [Aa]re|(?:Job |Key )?Requirements|What [Yy]ou[’']?(?:ll)? [Bb]ring|What we[’']re looking for|" +
    "Your (?:profile|background|skills)|Skills (?:and|&) [A-Za-z]+|EXPECTED SKILLS AND ABILITIES|About [Yy]ou|Must.have|Nice.to.have",
  autre: "Pourquoi (?:nous )?rejoindre[^.?!:]{0,30}|Ce que nous (?:vous )?(?:offrons|proposons)|Nos (?:engagements|avantages|valeurs)|(?:Vos |Les )?[Aa]vantages(?= :)|Benefits|What [Ww]e [Oo]ffer|Why (?:join|work)[^.?!:]{0,20}|Processus de recrutement|Equal [Oo]pportunit\\w+",
  // Présentation de l'entreprise : le poste est souvent annoncé juste après, sans nouvel intertitre.
  intro: "About (?:us|the company)|À propos(?: de)?|Qui sommes-nous|Notre (?:mission|ambition|conviction|histoire)|Our (?:[Mm]ission|story)|Le contexte|The context",
};
// Suivi d'une minuscule, ce n'est pas un intertitre (« The role of an Analyst… », « Vos missions incluront… »).
const RE_TITRE = new RegExp(`(?<=^|[\\s.:!?•*-])(?:${Object.entries(TITRES).map(([n, r]) => `(?<${n}>${r})`).join("|")})(?=\\s*[:?.!]|\\s*$|\\s+[^a-zà-ÿ\\s])\\s*[:?.!]?\\s*`, "g");

function sections(txt) {
  const l = [];
  let nom = "intro", i = 0;
  for (const m of txt.matchAll(RE_TITRE)) {
    l.push({ nom, texte: txt.slice(i, m.index) });
    nom = Object.keys(m.groups).find((k) => m.groups[k]);
    i = m.index + m[0].length;
  }
  l.push({ nom, texte: txt.slice(i) });
  return l;
}
// Puces « • », « - », « o » (Word), « ; » et fins de phrase.
const phrases = (t) => t.split(/\s*[•●▪◦➜➔→►✓✔⭐️🎯]+\s*|\s+[-–*o]\s+(?=[A-ZÀ-Ý])|\s*;\s+|(?<=(?:[a-zà-ÿ0-9)»”%]|[A-Z]{2})[.!?])\s+(?=["«A-ZÀ-Ý0-9])/u)
  .map((x) => x.replace(/^[\s:,.–-]+/, "").replace(/\s+([,.)])/g, "$1").replace(/[\s:;,-]+$/, "").trim()).map((x) => x.charAt(0).toUpperCase() + x.slice(1)).filter((x) => x.length > 24);
const couper = (s, n) => (s.length <= n ? s : `${s.slice(0, n).replace(/[\s,;:(]+\S*$/, "")}…`);
const sansAccents = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// ---------- le poste ----------
// Phrase qui dit ce qu'on fera (« X recrute un… », « En tant que… », « As a…, you will »).
const ACCROCHE = /\brecrut(?:e|ons)\b|recherch(?:e|ons)\b|en tant qu|rattach[ée]|vous (?:serez|rejoindrez|int[ée]gr|interviend|aurez|accompagn)|tu (?:seras|rejoindras|intégreras|auras)|looking for|seeking|\bas an? [^.]{3,60}\byou\b|you(?:[’']ll| will| would)|is responsible for|will be responsible|this role|missions? (?:seront|incluront|consist\w+|will)|le\/la titulaire|au sein d/i;
// Présentation de l'entreprise, process, diversité : jamais dans le résumé.
const BLABLA = /\b(?:fond[ée]e? en|founded|leader|leading|est un groupe|is the (?:platform|essential|first)|pr[ée]sent dans|collaborateurs|employees|teammates|chiffre d.affaires|backed by|[ée]galit[ée]|handicap|diversit|inclusi|equal|regardless|race|candidature|candidat\(s\)|apply|postule|entretien avec|processus|https?:|cookies|we believe|nous croyons|notre (?:ambition|conviction|histoire|mission)|vous (?:recherchez|souhaitez|cherchez))/i;
// Dit ailleurs sur la carte (profil, télétravail, salaire) : pas une mission.
const PAS_MISSION = /\b(?:requiert|requires|s.adresse à|is for you|dipl[ôo]m\w*|masters?|mba|souhaitée?s?|bac\s?\+|t[ée]l[ée]travail|remote|statut cadre|r[ée]mun[ée]ration|salaire|salary|formations?|candidats?|ans d.exp[ée]rience|years of|rejoignez|join us|contrat|vous (?:êtes doté|avez)|votre curiosité|you have)\b/i;

function lePoste(secs, titre) {
  const mots = sansAccents(titre).split(/[^a-z]+/).filter((m) => m.length > 3);
  const tout = secs.flatMap((s) => phrases(s.texte).map((t) => ({ t, nom: s.nom })));
  const note = ({ t, nom }) => {
    const bas = sansAccents(t);
    return (ACCROCHE.test(t) ? 3 : 0) + Math.min(2, mots.filter((m) => bas.includes(m)).length) + (nom === "missions" ? 2 : 0)
      - (nom === "profil" ? 4 : 0) - (nom === "autre" ? 5 : 0) - (BLABLA.test(t) ? 4 : 0) - (t.length < 50 ? 1 : 0);
  };
  const notes = tout.map(note);
  const meilleur = Math.max(...notes);
  if (!tout.length || meilleur < 0) return { poste: null, missions: [] };
  const i = notes.indexOf(meilleur);
  // Les missions : la section du même nom si elle existe, sinon les phrases qui suivent l'accroche.
  const utile = (t) => !BLABLA.test(t) && !PAS_MISSION.test(t);
  // Le poste continue tant que ce sont de vraies phrases de la même section (une puce n'a pas de point final).
  let poste = tout[i].t, fin = i;
  for (let n; (n = tout[fin + 1]) && n.nom === tout[i].nom && /[.!?]$/.test(tout[fin].t) && /[.!?]$/.test(n.t) && utile(n.t) && poste.length + n.t.length < 420; fin++) poste += ` ${n.t}`;
  const enSection = tout.filter((x, j) => x.nom === "missions" && (j < i || j > fin));
  const suite = (enSection.length ? enSection : tout.slice(fin + 1).filter((x) => x.nom === "intro")).map((x) => x.t).filter(utile);
  return { poste: couper(poste, 420), missions: suite.slice(0, 5).map((t) => couper(t, 160)) };
}

// ---------- compétences demandées ----------
const OUTILS = [
  ["Python", /\bpython\b/i], ["SQL", /\b(?:my|postgre|no|t-|pl\/)?sql\b/i], ["R", /\b(?:python|sql|sas)\s*(?:,|\/|et|ou|and|or)\s*R\b|\bR\s*(?:,|\/|et|ou|and|or)\s*(?:python|sql|sas)\b/i],
  // « SAS » est aussi une forme de société : seulement à côté d'un autre langage.
  ["SAS", /\b(?:python|sql|r|vba|dataiku)\s*(?:,|\/|-|et|ou|and|or)\s*SAS\b|\bSAS\s*(?:,|\/|et|ou|and|or)\s*(?:python|sql|r|vba)\b/i],
  ["Excel", /\bExcel\b|\bMS Office\b|\bPack Office\b/], ["VBA", /\bVBA\b/], ["Power BI", /\bpower\s?bi\b/i], ["DAX", /\bDAX\b/], ["Tableau", /\bTableau(?= ?(?:,|\/|\)|\.|et |ou |and |or |software|desktop))/],
  ["Looker", /\blooker\b/i], ["Qlik", /\bqlik/i], ["Metabase", /\bmetabase\b/i], ["Power Automate", /\bpower automate\b/i], ["Power Apps", /\bpower ?apps\b/i], ["Power Query", /\bpower query\b/i],
  ["Alteryx", /\balteryx\b/i], ["Dataiku", /\bdataiku\b/i], ["n8n", /\bn8n\b/i], ["Make", /\bMake(?:\.com)?(?=,? (?:ou|or|et|and|n8n|Zapier)\b)(?=.{0,15}(?:n8n|Zapier))/], ["Zapier", /\bzapier\b/i], ["UiPath", /\bui ?path\b/i], ["RPA", /\bRPA\b/],
  ["Snowflake", /\bsnowflake\b/i], ["BigQuery", /\bbig ?query\b/i], ["Databricks", /\bdatabricks\b/i], ["dbt", /\bdbt\b/i], ["Airflow", /\bairflow\b/i], ["Spark", /\b(?:py)?spark\b/i], ["Kafka", /\bkafka\b/i], ["Fabric", /\b(?:microsoft|ms) fabric\b|\bfabric\b(?= ?[,/])/i],
  ["Azure", /\bazure\b/i], ["AWS", /\bAWS\b|amazon web services/i], ["GCP", /\bGCP\b|google cloud/i], ["Docker", /\bdocker\b/i], ["Kubernetes", /\bkubernetes\b|\bk8s\b/i], ["Git", /\bgit(?:hub|lab)?\b/i], ["CI/CD", /\bCI ?\/ ?CD\b/i], ["API", /\bAPIs?\b/],
  ["ETL", /\bE[TL][TL]\b/], ["SAP", /\bSAP\b/], ["Salesforce", /\bsalesforce\b/i], ["Jira", /\bjira\b/i], ["Confluence", /\bConfluence\b/], ["Figma", /\bfigma\b/i],
  ["JavaScript", /\bjavascript\b|\btypescript\b/i], ["React", /\breact(?:\.?js)?\b(?= ?[,/).])/i], ["Java", /\bjava\b/i], ["Scala", /\bscala\b/i],
  ["LLM", /\bLLMs?\b|large language model/i], ["IA générative", /\b(?:IA|AI) g[ée]n[ée]rative\b|\bgen(?:erative)?[ -]?AI\b/i], ["RAG", /\bRAG\b/], ["Agents IA", /\bagents? (?:IA|AI)\b|\b(?:IA|AI) agents?\b|\bIA agentique\b|\bagentic\b/i], ["LangChain", /\blang(?:chain|graph)\b/i],
  ["Copilot", /\bcopilot\b/i], ["Claude", /\bclaude\b/i], ["Prompt engineering", /\bprompt(?:ing| engineering)\b/i], ["Machine learning", /\bmachine learning\b|\bML\b/i], ["Deep learning", /\bdeep learning\b/i], ["NLP", /\bNLP\b/], ["MLOps", /\bMLOps\b/i],
  ["Statistiques", /\bstatisti(?:ques?|cs|cal)\b/i], ["Data viz", /\bdata ?vi[sz]|visuali[sz]ation (?:de|des) données|\bdata visuali[sz]ation/i], ["Modélisation", /mod[ée]lisation (?:de |des )?données|\bdata model/i], ["Gouvernance data", /gouvernance (?:de la |des |de )?(?:data|données)|\bdata governance\b/i],
  ["Qualité des données", /qualité (?:de la |des )(?:data|données)|\bdata quality\b/i], ["Agile / Scrum", /\bagile\b|\bscrum\b/i], ["Gestion de projet", /gestion de projets?|\bproject management\b|pilotage de projets?/i], ["Conduite du changement", /conduite du changement|\bchange management\b/i],
  ["Recueil des besoins", /recueil(?:lir)?[^.]{0,30}besoins?|\brequirements? gathering\b/i], ["BPMN", /\bBPMN\b/], ["AMOA", /\bAMOA\b/],
];
const LANGUES = [["Anglais", "anglais\\w*", "English"], ["Allemand", "allemand", "German"], ["Néerlandais", "n[ée]erlandais", "Dutch"], ["Espagnol", "espagnol", "Spanish"], ["Italien", "italien", "Italian"]];
const NIVEAU = "courante?|courant|couramment|professionnel\\w*|op[ée]rationnel\\w*|bilingue|ma[iî]tris\\w+|parl\\w+|lu|[ée]crit|niveau|requis|exig[ée]|indispensable|[BC][12]";
const LEVEL = "fluen\\w+|proficien\\w+|command|speak\\w*|native|required|mandatory|written|verbal|[BC][12]|a must";

function competences(secs) {
  const txt = secs.filter((s) => s.nom !== "autre").map((s) => s.texte).join(" \n ");
  const base = [];
  const exp = /(\d{1,2})\s*(?:(?:à|-|–|to|ou)\s*(\d{1,2}))?\s*\+?\s*(?:ans?|années?|years?)(?:[’']s?)?\b[^.]{0,45}?exp[ée]rien/i.exec(txt)
    ?? /exp[ée]rien\w*[^.\d]{0,45}?(\d{1,2})\s*(?:(?:à|-|–|to|ou)\s*(\d{1,2}))?\s*\+?\s*(?:ans?|années?|years?)\b/i.exec(txt);
  if (exp && +exp[1] >= 1 && +exp[1] <= 15) base.push(`${exp[1]}${+exp[2] > +exp[1] ? `–${exp[2]}` : ""} an${+exp[1] > 1 || exp[2] ? "s" : ""} d'expérience${exp[2] ? "" : " min."}`);
  else if (/d[ée]butant\S* accept|jeunes? dipl[ôo]m[ée]|entry.level|recent graduate/i.test(txt)) base.push("Débutant accepté");
  const bac = /\bbac\s?\+\s?(\d)(?:\s?(?:\/|à|-|ou)\s?\+?(\d))?/i.exec(txt);
  if (bac) base.push(`Bac +${bac[1]}${bac[2] ? `/${bac[2]}` : ""}`);
  else if (/\bmaster[’']?s?\b[^.]{0,20}\b(?:degree|in)\b|\bmaster 2\b|dipl[ôo]me d.ing[ée]nieur|[ée]cole d.ing[ée]nieur/i.test(txt)) base.push("Bac +5");
  else if (/\bbachelor/i.test(txt)) base.push("Bachelor");
  for (const [nom, fr, en] of LANGUES)
    if (new RegExp(`\\b${fr}\\b[^.]{0,25}\\b(?:${NIVEAU})\\b|\\b(?:${NIVEAU})\\b[^.]{0,35}\\b${fr}\\b`, "i").test(txt) || new RegExp(`\\b${en}\\b[^.]{0,25}\\b(?:${LEVEL})\\b|\\b(?:${LEVEL})\\b[^.]{0,35}\\b${en}\\b`, "i").test(txt)) base.push(nom);
  return [...base, ...OUTILS.filter(([, re]) => re.test(txt)).map(([n]) => n)];
}

// ---------- télétravail et salaire ----------
const CHIFFRES = { un: 1, une: 1, one: 1, deux: 2, two: 2, trois: 3, three: 3, quatre: 4, four: 4 };
function teletravail(brut, { remote, source }) {
  const txt = brut.replace(/\b(une?|one|deux|two|trois|three|quatre|four)(?= (?:jours?|days?)\b)/gi, (m) => CHIFFRES[m.toLowerCase()]);
  if (/(?:pas de|sans|aucun) t[ée]l[ée]travail|t[ée]l[ée]travail (?:non|impossible|pas )|no remote|not (?:a )?remote|(?:100\s?%|fully|full) (?:on.?site|présentiel)/i.test(txt)) return "Non";
  const TT = "t[ée]l[ée]travail|remote|distanciel|home.?office|work(?:ing)? from home|[àa] distance";
  const SITE = "office|on.?site|bureau|sur site|sur place|pr[ée]sentiel";
  const N = "(\\d(?:[,.]\\d)?)", JOURS = `(?<![\\d,.])${N}\\s*(?:(?:à|-|–|to|ou)\\s*${N}\\s*)?(?:jours?|j|days?)\\b`;
  // « 2 jours de télétravail » ou « télétravail : 2 jours », mais pas « 3 days in the office, 2 remote ».
  const j = new RegExp(`${JOURS}(?:(?!${SITE}|\\d)[^.;]){0,35}?(?:${TT})`, "i").exec(txt)
    ?? new RegExp(`(?:${TT})[^.;\\d]{0,40}?${JOURS}(?![^.;]{0,25}(?:${SITE}))`, "i").exec(txt);
  if (j && parseFloat(j[1].replace(",", ".")) <= 5) return `${j[1]}${j[2] ? `–${j[2]}` : ""} j/semaine`;
  if (/full.?remote|fully remote|100\s?% (?:remote|t[ée]l[ée]travail|[àa] distance)|t[ée]l[ée]travail (?:total|complet|int[ée]gral)|remote.first/i.test(txt)) return "Total";
  if (new RegExp(`t[ée]l[ée]travail (?:partiel|hybride|occasionnel)|#LI-hybrid|(?:mode|travail|format|organisation|poste|environnement) hybride|hybrid (?:work|office|model|role|position|set|environment|schedule|policy)|(?:work\\w*|flexible)[^.]{0,15} hybrid\\b|${JOURS}[^.;]{0,20}(?:${SITE})`, "i").test(txt)) return "Partiel";
  if (remote && /^(?:Himalayas|Jobicy|Welcome)/.test(source ?? "")) return "Total"; // ces sources ne marquent que le télétravail complet
  if (remote || /t[ée]l[ée]travail|remote work|work(?:ing)? remotely|work(?:ing)? from home|home.?office|#LI-remote/i.test(txt)) return "Possible";
  return null;
}

// Salaire écrit dans l'annonce : un montant annuel plausible, à côté d'un mot de paie (sinon c'est un budget, un CA…).
const MONTANT = "(\\d{2,3})(?:[ .,’'\u00a0\u202f]?(000|\\d00)|\\s?[kK])?";
const DEV = "€|EUR|euros?|CHF|£|GBP|\\$|USD|CAD|SGD|AED";
const RE_SAL = new RegExp(`(?<d1>${DEV})?\\s?${MONTANT}\\s?(?<k1>[kK])?\\s?(?<d2>${DEV})?(?:\\s*(?:-|–|—|à|et|to|and)\\s*(?:${DEV})?\\s?${MONTANT}\\s?(?<k2>[kK])?\\s?(?<d3>${DEV})?)?`, "g");
const PAIE = /salaire|r[ée]mun[ée]ration|salary|compensation|package|\bbruts?\b|gross|\bOTE\b|pay range|base pay|fixe/i;
function salaireTexte(txt) {
  for (const m of txt.matchAll(RE_SAL)) {
    const dev = m.groups.d1 ?? m.groups.d2 ?? m.groups.d3;
    if (!dev) continue;
    const enK = /[kK]/.test(m[0].replace(/[^\dkK]/g, ""));
    const val = (n, s) => (n ? (s ? +`${n}${s}` : enK ? +n * 1000 : +n) : null);
    const a = val(m[2], m[3]), b = val(m[6], m[7]);
    if (a < 20000 || a > 500000 || (b && (b < a || b > 500000)) || /^\s?(?:M|millions?|milliards?)\b/.test(txt.slice(m.index + m[0].length))) continue;
    if (!PAIE.test(txt.slice(Math.max(0, m.index - 80), m.index + m[0].length + 40))) continue;
    const k = (n) => `${Math.round(n / 1000)}k`;
    return `${k(a)}${b && b !== a ? `–${k(b)}` : ""} ${/€|eur/i.test(dev) ? "€" : dev}`;
  }
  return null;
}

// `o` = offre avec sa description.
export function resumer(o = {}) {
  const txt = String(o.description ?? "").replace(/\s+/g, " ").trim();
  const secs = sections(txt);
  // HelloWork ne donne qu'une phrase (« X H/F à Paris, pour un CDI, Télétravail partiel ») : rien à résumer.
  const { poste, missions } = txt.length < 200 ? { poste: null, missions: [] } : lePoste(secs, o.title);
  return { poste, missions, competences: competences(secs), teletravail: teletravail(txt, o), salaire: salaireTexte(txt) };
}
