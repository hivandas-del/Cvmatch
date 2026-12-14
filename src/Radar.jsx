import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import {
  chargerOffres, chargerMeilleuresOffres, chargerDescription, trouverContacts, compterExclues, majMatch, chargerJournal, chargerSites, ajouterSite, majSite, supprimerSite, appelRadar, chercherDansAnnonces,
} from "./supabase";
import { tonScore } from "./ui";
import { classer, nomsAnnonce } from "./contacts";
import { resumer } from "./resume";

// ---------- utilitaires ----------
const PISTES = [["all", "Tout"], ["A", "CDI Île-de-France"], ["B", "International"], ["VIE", "VIE"]];
const SEUILS = [[0, "Tous"], [50, "50+"], [60, "60+"], [70, "70+"], [75, "75+"], [85, "85+"]];
const PERIODES = [[0, "Toutes"], [1, "24 h"], [3, "3 jours"], [7, "7 jours"], [14, "14 jours"], [30, "30 jours"]];
const TRIS = [["score", "Meilleur score"], ["recent", "Plus récentes"], ["salaire", "Meilleur salaire"]];
const CONTRATS = ["CDI", "VIE", "CDD", "—"];
const SOURCES = [["sites", "Sites carrières"], ["Business France VIE", "Business France (VIE)"], ["Adzuna", "Adzuna"], ["JSearch", "JSearch"], ["France Travail", "France Travail"],
  ["Welcome to the Jungle", "Welcome to the Jungle"], ["LinkedIn", "LinkedIn"], ["HelloWork", "HelloWork"], ["Jobijoba", "Jobijoba"],
  ["jobs.ch", "jobs.ch"], ["jobup.ch", "jobup.ch"], ["Job-Room", "Job-Room (CH)"], ["Jobs.lu", "Jobs.lu"], ["Actiris", "Actiris (BE)"], ["ictjob", "ictjob (BE)"],
  ["MyCareersFuture", "MyCareersFuture (SG)"], ["Télétravail", "Télétravail"]];
const NOTES = [["toutes", "Toutes"], ["ia", "Notées par l'IA"], ["pre", "En attente de note"]];
const FILTRES_VIDES = { seuil: 0, periode: 0, contrats: [], sources: [], pays: [], secteurs: [], note: "toutes", salaire: false, remote: false, mots: [] };
// Nouvelle clé : l'ancienne avait mémorisé note = "ia", qui aurait continué à cacher les offres pas encore notées.
const CLE_FILTRES = "cvmatch.filtres.v2";
const famille = (src = "") => (src.startsWith("Carrières") ? "sites" : src.startsWith("JSearch") ? "JSearch" : ["Himalayas", "Jobicy"].includes(src) ? "Télétravail" : src);
const nomPays = (() => {
  let dn = null;
  try { dn = new Intl.DisplayNames(["fr"], { type: "region" }); } catch { /* vieux navigateur */ }
  return (cc) => (cc === "—" ? "Non précisé" : (dn?.of(cc) ?? cc));
})();
const paysOf = (o) => (/^[A-Z]{2}$/.test((o.country ?? "").toUpperCase()) ? o.country.toUpperCase() : "—");
const datePub = (r) => new Date(r.job_offers?.posted_at || r.created_at).getTime() || 0;
const lireFiltres = () => {
  try { return { ...FILTRES_VIDES, ...JSON.parse(localStorage.getItem(CLE_FILTRES) || "{}") }; } catch { return FILTRES_VIDES; }
};
const nbActifs = (f) =>
  (f.seuil ? 1 : 0) + (f.periode ? 1 : 0) + f.contrats.length + f.sources.length + f.pays.length + f.secteurs.length
  + (f.note !== "toutes" ? 1 : 0) + (f.salaire ? 1 : 0) + (f.remote ? 1 : 0) + (f.mots?.length ? 1 : 0);
// [["power bi", "tableau"], ["python"]] → « power bi » ou « tableau » et « python »
const texteMots = (mots) => mots.map((g) => g.map((p) => `« ${p} »`).join(" ou ")).join(" et ");
const VUES = [["a_voir", "À regarder"], ["nouveau", "Nouvelles"], ["likees", "Likées ♥"], ["ajoute", "Ajoutées au suivi"], ["ignore", "Ignorées"]];
const pisteLabel = { A: "CDI IDF", B: "International", VIE: "VIE" };
const API_SOURCES = ["France Travail", "Adzuna", "JSearch", "Business France VIE", "Welcome to the Jungle", "LinkedIn", "HelloWork", "Jobijoba",
  "jobs.ch", "jobup.ch", "Job-Room", "Jobs.lu", "Actiris", "ictjob", "MyCareersFuture", "Télétravail (Himalayas, Jobicy)"];
const NOM_COURT = { "Business France VIE": "Business France", "Welcome to the Jungle": "WTTJ", "Télétravail (Himalayas, Jobicy)": "Télétravail" };
// Note affichée : celle du CV adapté si « Adapter mon CV » a tourné, sinon la note IA du CV de base.
// Le pré-score (mots-clés) n'est JAMAIS une note : il sert seulement à choisir quelles offres l'IA lit en premier.
export const scoreOf = (r) => r.score_cv_adapte ?? (r.scored_by === "ia" ? r.score : null);
const cleScore = (r) => scoreOf(r) ?? -1;
// Dernières données chargées : l'onglet se démonte à chaque changement d'onglet, on évite d'attendre 14 requêtes au retour.
let memo = null;
// Changements faits ici (statut, like, annonce lue) : réappliqués sur toute liste qui arrive ensuite, car elle a pu être lue
// en base juste avant. ponytail: gardés jusqu'au rechargement de la page ; un changement fait entre-temps sur un autre appareil attend ça.
const modifs = new Map();
// Écritures d'une même offre à la file : sinon une ancienne peut finir après la nouvelle et l'écraser en base.
const ecritures = new Map();
const ecrire = (id, p) => {
  const suite = (ecritures.get(id) ?? Promise.resolve()).catch(() => {}).then(() => majMatch(id, p));
  ecritures.set(id, suite);
  return suite;
};
let proprietaire = null; // compte à qui appartiennent memo et modifs
const avecModifs = (l) => l.map((r) => (modifs.has(r.offer_id) ? { ...r, ...modifs.get(r.offer_id) } : r));
function ilYa(d) {
  if (!d) return "";
  const h = Math.max(0, (Date.now() - new Date(d)) / 3600000);
  if (h < 1) return "à l'instant";
  if (h < 24) return `il y a ${Math.round(h)} h`;
  const j = Math.round(h / 24);
  return j < 31 ? `il y a ${j} j` : `il y a ${Math.round(j / 30)} mois`;
}
function salaire(o) {
  if (!o.salary_min && !o.salary_max) return null;
  const k = (n) => (n >= 1000 ? `${Math.round(n / 1000)}k` : n);
  const cur = o.salary_currency && o.salary_currency !== "EUR" ? ` ${o.salary_currency}` : " €";
  return o.salary_min && o.salary_max && o.salary_min !== o.salary_max ? `${k(o.salary_min)}–${k(o.salary_max)}${cur}` : `${k(o.salary_max || o.salary_min)}${cur}`;
}

// Colle l'URL d'une page carrières → ATS + identifiants.
export function parseSiteUrl(raw) {
  let u;
  try { const t = raw.trim(); u = new URL(t.startsWith("http") ? t : `https://${t}`); } catch { return null; }
  const h = u.hostname.toLowerCase();
  const parts = u.pathname.split("/").filter(Boolean);
  if (h.endsWith("greenhouse.io")) {
    const slug = parts[0] === "embed" ? u.searchParams.get("for") : parts[0];
    return slug ? { ats: "greenhouse", config: { slug } } : null;
  }
  if (h.endsWith("lever.co")) return parts[0] ? { ats: "lever", config: { slug: parts[0], ...(h.includes(".eu.") ? { eu: true } : {}) } } : null;
  if (h.endsWith("ashbyhq.com")) return parts[0] ? { ats: "ashby", config: { slug: parts[0] } } : null;
  if (h.endsWith("smartrecruiters.com")) return parts[0] ? { ats: "smartrecruiters", config: { slug: parts[0] } } : null;
  if (h.endsWith("oraclecloud.com")) { const site = u.pathname.match(/\/sites\/([^/]+)/)?.[1]; return site ? { ats: "oracle", config: { host: h, site } } : null; }
  const wd = h.match(/^([a-z0-9-]+)\.(wd\d+)\.myworkdayjobs\.com$/);
  if (wd) {
    const p = parts.filter((x) => !/^[a-z]{2}-[a-z]{2}$/i.test(x));
    return p[0] ? { ats: "workday", config: { host: h, tenant: wd[1], site: p[0] } } : null;
  }
  return null;
}

// ---------- panneau de filtres ----------
function Puce({ actif, onClick, children }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={actif}
      className={`h-9 px-3.5 rounded-full text-[13.5px] font-semibold transition ${actif ? "bg-ink text-white" : "bg-stone-100 text-stone-700 hover:text-ink"}`}>
      {children}
    </button>
  );
}
function Groupe({ titre, children }) {
  return (
    <div className="flex flex-col gap-2 min-w-0">
      <span className="text-[12px] font-semibold uppercase tracking-[0.08em] text-stone-500">{titre}</span>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  );
}
function PanneauFiltres({ f, setF, vue, setVue, tri, setTri, options, total, onFermer }) {
  const bascule = (cle, v) => setF((x) => ({ ...x, [cle]: x[cle].includes(v) ? x[cle].filter((y) => y !== v) : [...x[cle], v] }));
  return (
    <div className="carte p-5 sm:p-6 flex flex-col gap-5">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-8 gap-y-5">
        <Groupe titre="Afficher">
          {VUES.map(([v, l]) => <Puce key={v} actif={vue === v} onClick={() => setVue(v)}>{l}</Puce>)}
        </Groupe>
        <Groupe titre="Trier par">
          {TRIS.map(([v, l]) => <Puce key={v} actif={tri === v} onClick={() => setTri(v)}>{l}</Puce>)}
        </Groupe>
        <Groupe titre="Score minimum">
          {SEUILS.map(([v, l]) => <Puce key={v} actif={f.seuil === v} onClick={() => setF((x) => ({ ...x, seuil: v }))}>{l}</Puce>)}
        </Groupe>
        <Groupe titre="Date de publication">
          {PERIODES.map(([v, l]) => <Puce key={v} actif={f.periode === v} onClick={() => setF((x) => ({ ...x, periode: v }))}>{l}</Puce>)}
        </Groupe>
        <Groupe titre="Contrat">
          {CONTRATS.map((c) => <Puce key={c} actif={f.contrats.includes(c)} onClick={() => bascule("contrats", c)}>{c === "—" ? "Non précisé" : c}</Puce>)}
        </Groupe>
        <Groupe titre="Autres">
          <Puce actif={f.salaire} onClick={() => setF((x) => ({ ...x, salaire: !x.salaire }))}>Salaire affiché</Puce>
          <Puce actif={f.remote} onClick={() => setF((x) => ({ ...x, remote: !x.remote }))}>Remote</Puce>
        </Groupe>
      </div>
      <details open={f.pays.length + f.secteurs.length + f.sources.length > 0 || f.note !== "toutes"}>
        <summary className="cursor-pointer text-sm font-semibold text-stone-600 hover:text-ink">Pays, type d'entreprise, source, note</summary>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-8 gap-y-5 pt-5">
          <Groupe titre="Pays">
            {options.pays.map(([v, n]) => <Puce key={v} actif={f.pays.includes(v)} onClick={() => bascule("pays", v)}>{nomPays(v)} <span className="opacity-50 font-normal">{n}</span></Puce>)}
          </Groupe>
          {options.secteurs.length > 0 && (
            <Groupe titre="Type d'entreprise">
              {options.secteurs.map(([v, n]) => <Puce key={v} actif={f.secteurs.includes(v)} onClick={() => bascule("secteurs", v)}>{v} <span className="opacity-50 font-normal">{n}</span></Puce>)}
            </Groupe>
          )}
          <Groupe titre="Source">
            {SOURCES.map(([v, l]) => <Puce key={v} actif={f.sources.includes(v)} onClick={() => bascule("sources", v)}>{l}</Puce>)}
          </Groupe>
          <Groupe titre="Note">
            {NOTES.map(([v, l]) => <Puce key={v} actif={f.note === v} onClick={() => setF((x) => ({ ...x, note: v }))}>{l}</Puce>)}
          </Groupe>
        </div>
      </details>
      <div className="flex gap-2 pt-1">
        <button type="button" onClick={() => setF(FILTRES_VIDES)} disabled={!nbActifs(f)} className="btn-gris btn-sm">Réinitialiser</button>
        <button type="button" onClick={onFermer} className="btn-noir btn-sm ml-auto">Voir {total} offre{total > 1 ? "s" : ""}</button>
      </div>
    </div>
  );
}

// ---------- carte offre ----------
// Lien de candidature : l'annonce d'origine, sinon une recherche Google du poste.
const lienPostuler = (o) =>
  o.url || `https://www.google.com/search?q=${encodeURIComponent([o.title, o.company, "candidature"].filter(Boolean).join(" "))}`;
// Contacts : recherche de personnes LinkedIn ouverte dans son navigateur (pas de scraping, pas d'API payante).
const rechLinkedIn = (q) => `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(q)}`;
const emailsDe = (txt = "") => [...new Set(txt.match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g) ?? [])].slice(0, 5);

function Coeur({ actif, onClick }) {
  return (
    <button type="button" onClick={(e) => { e.stopPropagation(); onClick(); }} aria-pressed={actif}
      aria-label={actif ? "Retirer des offres likées" : "Liker l'offre"} title={actif ? "Retirer des likées" : "Liker (à garder pour plus tard)"}
      className={`w-10 h-10 shrink-0 -mt-1 -mr-1 rounded-full flex items-center justify-center transition ${actif ? "text-ink" : "text-stone-300 hover:text-stone-500"}`}>
      <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill={actif ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
        <path d="M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2Z" />
      </svg>
    </button>
  );
}

// « Postuler » = Postuler pour moi : CV adapté + ligne du Suivi, le relais du PC remplit et envoie.
function BoutonPostuler({ suivie, onDirect, onPourMoi }) {
  const [enFile, setEnFile] = useState(false);
  if (suivie) return onDirect
    ? <button onClick={onDirect} className="btn h-12 w-full bg-green-50 text-green-800 hover:bg-green-100">Voir où en est ta candidature</button>
    : <span className="btn h-12 w-full bg-green-50 text-green-800">Dans ton suivi ✓</span>;
  return (
    <button onClick={async () => { setEnFile(true); await onPourMoi(); setEnFile(false); }} disabled={enFile}
      title="Claude adapte ton CV, puis ton PC remplit et envoie la candidature (elle passe dans ton Suivi)" className="btn-noir w-full">
      {enFile ? "Mise en file…" : "Postuler"}
    </button>
  );
}

function Pastille({ r, grande }) {
  const pre = r.scored_by !== "ia";
  const s = scoreOf(r);
  const t = tonScore(s);
  return (
    <span className={`${grande ? "w-16 h-16" : "w-14 h-14"} shrink-0 rounded-2xl flex flex-col items-center justify-center leading-none`} style={{ background: t.bg, color: t.fg }}
      title={r.score_cv_adapte != null ? `Note IA avec ton CV adapté (CV de base : ${pre ? "—" : r.score ?? "—"})` : s == null ? r.scored_by === "tri" ? "Passée au tri sur le titre : l'IA la lira en entier un prochain matin" : "Pas encore triée : chaque matin, l'IA trie les titres puis lit en entier celles qui passent" : "Note IA de ton CV de base"}>
      <span className="text-[22px] font-bold tabular-nums">{s ?? "—"}</span>
      {r.score_cv_adapte != null
        ? <span className="text-[9.5px] font-semibold uppercase tracking-wider mt-0.5 opacity-80">{!pre && r.score != null && r.score_cv_adapte > r.score ? `+${r.score_cv_adapte - r.score} CV` : "CV adapté"}</span>
        : s == null && <span className="text-[9.5px] font-semibold uppercase tracking-wider mt-0.5 opacity-80">à noter</span>}
    </span>
  );
}

function Puces({ r }) {
  const o = r.job_offers ?? {};
  const s = scoreOf(r);
  const t = tonScore(s);
  const sal = salaire(o) ?? o.salary_text;
  // Publiée il y a moins de 48 h : postuler tôt augmente les chances d'être lu.
  const heures = o.posted_at ? (Date.now() - new Date(o.posted_at)) / 3600000 : null;
  const fraiche = heures != null && heures >= 0 && heures < 48;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {fraiche && <span className="puce bg-ink text-white font-semibold" title="Publiée il y a moins de 48 h">Tout frais · {ilYa(o.posted_at)}</span>}
      <span className="text-[13px] font-semibold" style={{ color: t.fg }}>{s == null ? "Pas encore notée" : t.label}</span>
      {r.piste && <span className="puce bg-stone-100 font-medium">{pisteLabel[r.piste]}</span>}
      {o.contract && !(pisteLabel[r.piste] ?? "").startsWith(o.contract) && <span className="puce bg-stone-100">{o.contract}</span>}
      {sal && <span className="puce bg-stone-100">{sal}</span>}
      {o.remote && <span className="puce bg-stone-100">Remote</span>}
    </div>
  );
}

function OffreCard({ r, onOuvrir, onLike, onPourMoi, onDirect, onIgnorer, onRestaurer }) {
  const o = r.job_offers ?? {};
  const suivie = r.status === "ajoute";
  const raisons = Array.isArray(r.reasons) ? r.reasons : [];
  const resume = r.verdict || raisons[0];
  return (
    <article onClick={onOuvrir} className="carte p-5 flex flex-col gap-4 min-w-0 cursor-pointer hover:ring-1 hover:ring-stone-300 transition">
      <div className="flex gap-3.5">
        <button type="button" onClick={(e) => { e.stopPropagation(); onOuvrir(); }} className="flex gap-3.5 text-left min-w-0 flex-1">
          <Pastille r={r} />
          <span className="min-w-0 flex-1">
            <span className="flex items-start gap-2">
              <span className="min-w-0 text-[16.5px] font-semibold leading-snug tracking-[-0.01em] break-words">{o.title}</span>
              {r.status === "nouveau" && <span className="mt-2 w-2 h-2 rounded-full bg-ink shrink-0" title="Nouvelle" />}
            </span>
            <span className="block text-sm text-stone-600 mt-0.5 truncate">{o.company || "Entreprise non précisée"}{o.location && ` · ${o.location}`}</span>
          </span>
        </button>
        <Coeur actif={r.liked} onClick={onLike} />
      </div>

      <Puces r={r} />

      {resume && <p className="m-0 text-[14.5px] leading-relaxed text-stone-700 line-clamp-3">{resume}</p>}

      <div className="mt-auto flex flex-col gap-3">
        <span className="text-[12.5px] text-stone-500 truncate">{o.source} · {ilYa(o.posted_at || r.created_at)}</span>
        <div className="flex gap-2" onClick={(e) => e.stopPropagation()}>
          <div className="flex-1 min-w-0"><BoutonPostuler suivie={suivie} onDirect={onDirect} onPourMoi={onPourMoi} /></div>
          {r.status === "ignore"
            ? <button type="button" onClick={onRestaurer} className="btn-gris shrink-0">Restaurer</button>
            : !suivie && <button type="button" onClick={onIgnorer} aria-label="Pas pour moi" title="Pas pour moi" className="btn-gris w-12 px-0 shrink-0 text-stone-500 hover:text-ink">✕</button>}
        </div>
      </div>
    </article>
  );
}

// Noms + emails des RH et managers via treg.to (payant au résultat) : seulement au clic, puis gardés pour ne pas repayer.
// ponytail: gardés dans ce navigateur seulement ; une colonne en base si tu t'en sers sur plusieurs appareils.
function ContactsTreg({ offerId, offre }) {
  const cle = `cvmatch.contacts.${offerId}`;
  const [res, setRes] = useState(() => { try { return JSON.parse(localStorage.getItem(cle)); } catch { return null; } });
  const [charge, setCharge] = useState(null); // "liste" ou "rh0", "managers2"…
  const [err, setErr] = useState("");
  const garder = (v) => { setRes(v); localStorage.setItem(cle, JSON.stringify(v)); };
  const lancer = async (quoi, f) => {
    setCharge(quoi); setErr("");
    try { await f(); } catch (e) { setErr(e.message || String(e)); }
    setCharge(null);
  };
  const chercher = () => lancer("liste", async () => garder(await trouverContacts({ offer_id: offerId })));
  const email = (g, i) => lancer(g + i, async () => {
    const p = res[g][i];
    const out = await trouverContacts({ offer_id: offerId, personne: { nom: p.nom, linkedin: p.linkedin }, domaine: res.domaine });
    garder({ ...res, [g]: res[g].map((x, j) => (j === i ? { ...x, email: out.email || "", verifie: out.verifie } : x)) });
  });

  if (!res) return (
    <div className="flex flex-col gap-1.5">
      <button type="button" onClick={chercher} disabled={!!charge} className="btn-noir btn-sm self-start">
        {charge ? "Recherche des contacts…" : "Trouver les noms et emails"}</button>
      <p className="m-0 text-[12.5px] text-stone-500">Via treg.to : quelques centimes, rien n'est payé s'il ne trouve personne.</p>
      {err && <p className="m-0 text-[13px] text-red-700">{err}</p>}
    </div>
  );
  const groupes = [["rh", "RH et recruteurs"], ["managers", "Managers data / IA"]];
  const vide = !res.rh?.length && !res.managers?.length;
  return (
    <div className="flex flex-col gap-3">
      <p className="m-0 text-[12.5px] text-stone-500">
        {res.domaine ? <>Entreprise trouvée : <b className="text-stone-700">{res.entreprise}</b> ({res.domaine})</> : "Entreprise introuvable chez treg."}
        {" · "}<button type="button" onClick={chercher} disabled={!!charge} className="underline underline-offset-2">{charge === "liste" ? "recherche…" : "relancer"}</button>
      </p>
      {vide && res.domaine && <p className="m-0 text-[13.5px] text-stone-600">Personne trouvée : passe par les recherches LinkedIn ci-dessous.</p>}
      {groupes.map(([g, titre]) => {
        if (!res[g]?.length) return null;
        const [top, ...autres] = classer(res[g], offre, g);
        const pourquoi = top.raisons.filter((x) => !x.startsWith("citée")).join(", ") || (top.exact ? "" : "pas d'indice plus précis, premier trouvé");
        // p.i = place d'origine dans res[g] (le tri change l'ordre, l'email s'enregistre à la bonne ligne).
        const ligne = (p) => (
          <li key={p.i} className="py-2 flex items-start gap-3 min-w-0">
            <div className="min-w-0 flex-1">
              <p className="m-0 text-[14px] font-medium break-words">{p.nom}</p>
              {(p.poste || p.lieu) && <p className="m-0 text-[12.5px] text-stone-500 break-words">{[p.poste, p.lieu].filter(Boolean).join(" · ")}</p>}
              {p.email
                ? <p className="m-0 text-[13px] break-all"><a href={`mailto:${p.email}`} className="underline underline-offset-2">{p.email}</a>{p.verifie && <span className="text-stone-500"> · vérifié</span>}</p>
                : p.email === "" && <p className="m-0 text-[12.5px] text-stone-500">Pas d'email trouvé</p>}
            </div>
            {p.linkedin && <a href={p.linkedin} target="_blank" rel="noreferrer" className="btn-gris btn-sm shrink-0" aria-label={`LinkedIn de ${p.nom}`}>in ↗</a>}
            {p.email == null && (
              <button type="button" onClick={() => email(g, p.i)} disabled={!!charge} className="btn-gris btn-sm shrink-0">
                {charge === g + p.i ? "…" : "Email"}</button>
            )}
          </li>
        );
        return (
          <div key={g} className="flex flex-col gap-1.5">
            <p className="m-0 text-[12.5px] font-semibold text-stone-600">{titre}</p>
            <div className="rounded-xl border border-stone-200 px-3">
              <p className="m-0 pt-2.5 text-[12px] font-semibold text-ink">
                {top.exact ? "La bonne personne (citée dans l'annonce)" : "Le plus probable"}
                {pourquoi && <span className="font-normal text-stone-500">{" · "}{pourquoi}</span>}
              </p>
              <ul className="m-0 p-0 list-none">{ligne(top)}</ul>
            </div>
            {autres.length > 0 && (
              <details>
                <summary className="cursor-pointer text-[12.5px] text-stone-500">{autres.length} autre{autres.length > 1 ? "s" : ""}</summary>
                <ul className="m-0 p-0 list-none flex flex-col divide-y divide-stone-100">{autres.map(ligne)}</ul>
              </details>
            )}
          </div>
        );
      })}
      {err && <p className="m-0 text-[13px] text-red-700">{err}</p>}
    </div>
  );
}

// ---------- fiche détail (clic sur une carte) ----------
// `annonceDabord` : ouverte depuis le Swipe, on vient lire l'annonce, les contacts passent après.
function FicheOffre({ r, annonceDabord, onFermer, onLike, onPourMoi, onDirect, onLien, onPostule }) {
  const o = r.job_offers ?? {};
  const [vientDePostuler, setVientDePostuler] = useState(false); // il a ouvert l'annonce : a-t-il postulé lui-même ?
  const raisons = Array.isArray(r.reasons) ? r.reasons : [];
  const emails = emailsDe(o.description);
  const noms = nomsAnnonce(o.description);
  const ent = o.company ? `"${o.company}"` : "";
  useEffect(() => {
    const k = (e) => e.key === "Escape" && onFermer();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onFermer]);
  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center sm:p-4" onClick={onFermer}>
      <div role="dialog" aria-modal="true" aria-labelledby="fiche-titre" onClick={(e) => e.stopPropagation()}
        className="carte w-full sm:max-w-2xl max-h-[92vh] flex flex-col rounded-b-none sm:rounded-[18px] overflow-hidden">
        <div className="overflow-y-auto p-5 sm:p-7 flex flex-col gap-6 min-w-0">
          <div className="flex items-start gap-3.5">
            <Pastille r={r} grande />
            <div className="min-w-0 flex-1">
              <h2 id="fiche-titre" className="m-0 text-[20px] sm:text-[22px] font-semibold leading-snug tracking-[-0.01em] break-words">{o.title}</h2>
              <p className="m-0 mt-1 text-[14.5px] text-stone-600 break-words">{o.company || "Entreprise non précisée"}{o.location && ` · ${o.location}`}</p>
              <p className="m-0 mt-1 text-[12.5px] text-stone-500">{o.source} · {ilYa(o.posted_at || r.created_at)}</p>
            </div>
            <Coeur actif={r.liked} onClick={onLike} />
            <button onClick={onFermer} aria-label="Fermer" className="w-9 h-9 shrink-0 rounded-lg text-stone-500 hover:text-ink hover:bg-stone-100">✕</button>
          </div>

          <Puces r={r} />

          {(r.verdict || raisons.length > 0) && (
            <section className="flex flex-col gap-2">
              <h3 className="m-0 text-[12px] font-semibold uppercase tracking-[0.08em] text-stone-500">Pourquoi cette note</h3>
              {r.verdict && <p className="m-0 text-[14.5px] leading-relaxed text-stone-700">{r.verdict}</p>}
              {raisons.length > 0 && (
                <ul className="m-0 p-0 list-none flex flex-col gap-1.5">
                  {raisons.slice(0, 8).map((x, i) => <li key={i} className="text-[13.5px] text-stone-600 flex gap-2"><span className="text-stone-400">→</span><span>{x}</span></li>)}
                </ul>
              )}
            </section>
          )}

          <section className={`flex flex-col gap-2.5 ${annonceDabord ? "order-last" : ""}`}>
            <h3 className="m-0 text-[12px] font-semibold uppercase tracking-[0.08em] text-stone-500">Contacts</h3>
            {noms.length > 0 && (
              <p className="m-0 text-[13.5px] text-stone-700">Nommé dans l'annonce : {noms.map((n, i) => (
                <span key={n}>{i > 0 && ", "}<a href={rechLinkedIn(`${n} ${o.company ?? ""}`)} target="_blank" rel="noreferrer" className="font-medium underline underline-offset-2">{n} ↗</a></span>))}
              </p>
            )}
            {o.company
              ? <ContactsTreg key={r.offer_id} offerId={r.offer_id} offre={o} />
              : <p className="m-0 text-[13.5px] text-stone-500">Entreprise non précisée : pas de recherche de contacts possible.</p>}
            <details>
              <summary className="cursor-pointer text-[13.5px] font-semibold text-stone-600 hover:text-ink">Chercher sur LinkedIn</summary>
              <div className="flex flex-col gap-2 pt-2.5">
                <a href={/linkedin/i.test(o.source ?? "") && o.url ? o.url : `https://www.linkedin.com/jobs/search/?keywords=${encodeURIComponent([o.title, o.company].filter(Boolean).join(" "))}`}
                  target="_blank" rel="noreferrer" title="Sur l'offre LinkedIn, le bloc « équipe de recrutement » montre qui gère le poste (quand l'entreprise l'affiche)" className="btn-gris btn-sm justify-between">
                  Qui a publié l'offre <span aria-hidden="true">↗</span></a>
                {o.company && (<>
                  <a href={rechLinkedIn(`${ent} AND (recruteur OR recruiter OR "talent acquisition" OR RH OR HR)`)} target="_blank" rel="noreferrer" className="btn-gris btn-sm justify-between">
                    RH et recruteurs <span aria-hidden="true">↗</span></a>
                  <a href={rechLinkedIn(`${ent} AND (head OR manager OR director OR lead OR responsable) AND (data OR IA OR AI OR analytics)`)} target="_blank" rel="noreferrer" className="btn-gris btn-sm justify-between">
                    Managers data / IA <span aria-hidden="true">↗</span></a>
                </>)}
              </div>
            </details>
            {emails.length > 0 && (
              <p className="m-0 text-[13.5px] text-stone-700">Dans l'annonce : {emails.map((m, i) => <span key={m}>{i > 0 && ", "}<a href={`mailto:${m}`} className="underline underline-offset-2">{m}</a></span>)}</p>
            )}
          </section>

          <section className="flex flex-col gap-2">
            <h3 className="m-0 text-[12px] font-semibold uppercase tracking-[0.08em] text-stone-500">L'annonce</h3>
            {o.description === undefined
              ? <p className="m-0 text-[13.5px] text-stone-500">Chargement de l'annonce…</p>
              : o.description
                ? <div className="text-[14px] leading-relaxed text-stone-700 whitespace-pre-line break-words">{o.description}</div>
                : <p className="m-0 text-[13.5px] text-stone-500">Pas de texte récupéré pour cette annonce : ouvre-la sur le site.</p>}
          </section>
        </div>

        {vientDePostuler && r.status !== "ajoute" && (
          <div role="status" className="flex items-center gap-3 px-4 sm:px-7 py-3 border-t border-stone-100 bg-stone-50 text-[13.5px]">
            <span className="flex-1 min-w-0">Tu as postulé toi-même&nbsp;?</span>
            <button type="button" onClick={() => setVientDePostuler(false)} className="text-stone-500 hover:text-ink shrink-0 px-1">Pas encore</button>
            <button type="button" onClick={async () => { await onPostule(); setVientDePostuler(false); }} className="btn-noir btn-sm shrink-0">J'ai postulé ✓</button>
          </div>
        )}
        <div className="p-4 sm:px-7 border-t border-stone-100 grid grid-cols-2 gap-2 bg-white">
          <a href={lienPostuler(o)} target="_blank" rel="noreferrer" onClick={(e) => { onLien(e); setVientDePostuler(true); }}
            title={o.url ? "Ouvrir l'annonce d'origine" : "Lien direct indisponible : recherche de l'annonce"} className="btn-gris">Voir l'annonce <span aria-hidden="true">↗</span></a>
          <BoutonPostuler suivie={r.status === "ajoute"} onDirect={onDirect} onPourMoi={onPourMoi} />
        </div>
      </div>
    </div>
  );
}

// ---------- mode swipe : une carte à la fois, à droite = Postuler, à gauche = Pas pour moi ----------
const SEUIL_SWIPE = 110;
const LOT = 15; // « Postuler aux 15 meilleures »
const NOTE_SURE = 60; // en dessous (ou sans note), le swipe à droite demande confirmation : il envoie une vraie candidature
const PILE = 3; // cartes visibles : celle du dessus + 2 derrière
const BORD = 9; // px qui dépassent en bas de chaque carte de derrière
const TITRE_RUBRIQUE = "m-0 text-[12px] font-semibold uppercase tracking-[0.08em] text-stone-500";
const ICONES = {
  entreprise: "M3 8h18v12H3zM8 8V5h8v3M3 13h18",
  lieu: "M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11ZM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z",
  salaire: "M3 6h18v13H3zM3 10h18M16 14.5h2",
  teletravail: "M4 11l8-7 8 7v9H4zM10 20v-5h4v5",
  experience: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 7v5l3 2",
};
function Info({ icone, vide, children }) {
  return (
    <span className={`inline-flex items-center gap-1.5 min-w-0 ${vide ? "text-stone-500" : ""}`}>
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0 text-stone-500"><path d={ICONES[icone]} /></svg>
      <span className="min-w-0 break-words">{children}</span>
    </span>
  );
}
// Recto d'une carte de la pile : bandeau à la couleur de la note, puis l'essentiel de l'annonce tiré du texte sans IA (resume.js).
// L'annonce entière est dans la fiche, au clic. `complet` = avec le résumé (inutile pour celles du fond, dont on ne voit que le bord).
function RectoSwipe({ r, complet, onLike, onOuvrir }) {
  const o = r.job_offers ?? {};
  const x = useMemo(() => (complet ? resumer(o) : null), [complet, o.description, o.remote]); // eslint-disable-line
  const s = scoreOf(r);
  const t = tonScore(s);
  const raisons = Array.isArray(r.reasons) ? r.reasons : [];
  const contrat = r.piste === "VIE" ? "VIE" : o.contract || pisteLabel[r.piste];
  const sal = salaire(o) ?? o.salary_text ?? x?.salaire;
  const exp = x?.competences.find((c) => /expérience|Débutant/.test(c));
  const savoirs = x?.competences.filter((c) => c !== exp) ?? [];
  const texte = x?.poste ?? (o.description || (o.description === undefined ? "Chargement de l'annonce…" : "Le site ne donne pas le détail du poste ici : ouvre l'annonce d'origine."));
  return (<>
    <div className="px-5 pt-3.5 pb-3 sm:px-6 sm:pt-4 shrink-0" style={{ background: t.bg, color: t.fg }}>
      <div className="flex items-center gap-2">
        {contrat && <span className="puce bg-white/70 font-semibold">{contrat}</span>}
        <span className="ml-auto text-[13.5px] font-medium text-stone-700">{ilYa(o.posted_at || r.created_at)}</span>
        <Coeur actif={r.liked} onClick={onLike} />
      </div>
      <p className="m-0 flex items-baseline gap-2.5 leading-none">
        {s == null ? <span className="text-[26px] sm:text-[30px] font-bold tracking-[-0.02em]">Pas encore notée</span> : <>
          <span className="text-[42px] sm:text-[52px] font-bold tracking-[-0.04em] tabular-nums">{s}%</span>
          <span className="text-[13.5px] font-medium uppercase tracking-wide text-stone-700">de match{r.score_cv_adapte != null && " · CV adapté"}</span>
        </>}
      </p>
      {r.verdict && <p className="m-0 mt-1.5 text-[14px] leading-snug font-medium text-stone-800 line-clamp-2">{r.verdict}</p>}
    </div>
    {x && (<>
      <div className="flex-1 min-h-0 overflow-y-auto touch-pan-y overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden px-5 pt-4 pb-7 sm:px-6 sm:pt-5 flex flex-col gap-4">
        <div className="flex gap-3.5 items-start">
          <span aria-hidden="true" className="w-12 h-12 sm:w-14 sm:h-14 shrink-0 rounded-xl bg-stone-100 flex items-center justify-center text-xl font-bold text-stone-600">{(o.company || o.title || "?").trim().charAt(0).toUpperCase()}</span>
          <h2 className="m-0 min-w-0 flex-1 self-center text-[20px] sm:text-[23px] font-bold leading-tight tracking-[-0.02em] break-words line-clamp-3">{o.title}</h2>
        </div>
        <div className="flex flex-col gap-2 text-[15px]">
          <div className="flex flex-wrap gap-x-4 gap-y-1.5">
            <Info icone="entreprise"><span className="font-semibold">{o.company || "Entreprise non précisée"}</span></Info>
            {o.location && <Info icone="lieu">{o.location}</Info>}
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1.5">
            <Info icone="salaire" vide={!sal}>{sal ?? "Salaire non annoncé"}</Info>
            <Info icone="teletravail" vide={!x.teletravail}>{x.teletravail === "Non" ? "Pas de télétravail" : `Télétravail ${x.teletravail?.toLowerCase() ?? "non précisé"}`}</Info>
            {exp && <Info icone="experience">{exp}</Info>}
          </div>
        </div>
        <p className="m-0 text-[15.5px] leading-relaxed text-stone-700 break-words">{texte}</p>
        {[["Ce que tu feras", x.missions], ["Pourquoi cette note", raisons]].map(([titre, l], i) => (
          <Fragment key={titre}>
            {l.length > 0 && (
              <section className="flex flex-col gap-2">
                <h3 className={TITRE_RUBRIQUE}>{titre}</h3>
                <ul className="m-0 pl-4 list-disc marker:text-stone-400 flex flex-col gap-1.5 text-[14.5px] leading-snug text-stone-700">{l.map((m, j) => <li key={j} className="break-words">{m}</li>)}</ul>
              </section>
            )}
            {i === 0 && savoirs.length > 0 && (
              <section className="flex flex-col gap-2">
                <h3 className={TITRE_RUBRIQUE}>Ce qu'ils demandent</h3>
                <div className="flex flex-wrap gap-1.5">{savoirs.slice(0, 14).map((c) => <span key={c} className="puce bg-stone-100 text-[13.5px]">{c}</span>)}</div>
              </section>
            )}
          </Fragment>
        ))}
      </div>
      <div className="relative shrink-0 pb-3 text-center before:absolute before:inset-x-0 before:bottom-full before:h-8 before:bg-gradient-to-t before:from-white before:to-transparent before:pointer-events-none">
        <button type="button" onClick={(e) => { e.stopPropagation(); onOuvrir(); }} className="h-8 px-3 text-[13.5px] font-medium text-stone-600 hover:text-ink">Touche la carte pour voir toute l'annonce</button>
      </div>
    </>)}
  </>);
}
function Swipe({ liste, actions, onIgnorer, onCharger, onOuvrir }) {
  const [passees, setPassees] = useState(() => new Set());
  const [dx, setDx] = useState(0);
  const [sortie, setSortie] = useState(null); // pendant que la carte part : 1 = postuler, -1 = pas pour moi, 0 = plus tard
  const [attente, setAttente] = useState(null); // dernière action, annulable 7 s
  const [aConfirmer, setAConfirmer] = useState(null); // offre peu ou pas notée : id de celle qui attend un « oui »
  const debut = useRef(null);
  const aGlisse = useRef(false); // le navigateur envoie aussi un clic à la fin d'un glissé : il ne doit pas ouvrir l'annonce
  const attenteRef = useRef(null);
  const reste = liste.filter((x) => !passees.has(x.offer_id));
  const r = reste[0];
  const suivante = reste[1];
  useEffect(() => { if (r) onCharger(r); if (suivante) onCharger(suivante); }, [r?.offer_id, suivante?.offer_id]); // eslint-disable-line

  // L'action part 7 s après le swipe (à droite, la candidature est envoyée pour de vrai) : le temps d'annuler un geste raté.
  const executer = useRef();
  executer.current = (a) => (a.dir > 0 ? a.r.status !== "ajoute" && actions(a.r).onPourMoi({ ouvrir: false }) : onIgnorer(a.r));
  const vider = () => {
    const a = attenteRef.current;
    if (!a) return;
    clearTimeout(a.timer); attenteRef.current = null; setAttente(null);
    executer.current(a);
  };
  useEffect(() => vider, []); // on quitte le mode swipe : ce qui attendait part tout de suite
  const annuler = () => {
    const a = attenteRef.current;
    if (!a) return;
    clearTimeout(a.timer); attenteRef.current = null; setAttente(null);
    setPassees((p) => { const n = new Set(p); n.delete(a.r.offer_id); return n; });
  };
  const confirme = !!r && aConfirmer === r.offer_id;
  function partir(dir, sur = false) {
    if (!r || sortie != null || (dir > 0 && r.status === "ajoute")) return setDx(0);
    if (dir > 0 && !sur && (scoreOf(r) ?? 0) < NOTE_SURE) { setDx(0); setAConfirmer(r.offer_id); return; }
    setAConfirmer(null);
    vider();
    setSortie(dir);
    setTimeout(() => {
      if (dir) { const a = { r, dir, timer: setTimeout(vider, 7000) }; attenteRef.current = a; setAttente(a); }
      setPassees((p) => new Set(p).add(r.offer_id));
      setSortie(null); setDx(0);
    }, 220);
  }
  useEffect(() => {
    const k = (e) => {
      // Annonce ou confirmation ouverte : les flèches ne doivent pas agir sur la carte derrière.
      if (e.target.closest?.("input, textarea, select") || document.querySelector("[role=dialog], [role=alertdialog]")) return;
      if (e.key === "ArrowRight") partir(1);
      if (e.key === "ArrowLeft") partir(-1);
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });

  const glisse = debut.current?.pris;
  const bas = (e) => { aGlisse.current = false; if (e.button === 0) debut.current = { x: e.clientX, pris: false }; };
  const bouge = (e) => {
    const d = debut.current;
    if (!d) return;
    const v = e.clientX - d.x;
    if (!d.pris && Math.abs(v) > 10) { d.pris = true; aGlisse.current = true; e.currentTarget.setPointerCapture(e.pointerId); }
    if (d.pris) setDx(v);
  };
  const lache = () => {
    const pris = debut.current?.pris;
    debut.current = null;
    if (!pris) return;
    if (dx > SEUIL_SWIPE) partir(1); else if (dx < -SEUIL_SWIPE) partir(-1); else setDx(0);
  };

  const toast = attente && (
    <div role="status" className="fixed z-40 inset-x-3 bottom-[calc(92px+env(safe-area-inset-bottom))] md:inset-x-auto md:left-1/2 md:-translate-x-1/2 md:bottom-6 md:w-[440px] flex items-center gap-3 rounded-2xl bg-ink text-white pl-4 pr-2 h-14 text-sm shadow-xl shadow-black/20">
      <span className="flex-1 min-w-0 truncate">{attente.dir > 0 ? "Candidature lancée" : "Pas pour moi"} · {attente.r.job_offers?.title}</span>
      <button type="button" onClick={annuler} className="h-10 px-3 rounded-xl font-semibold bg-white/10 hover:bg-white/20 shrink-0">Annuler</button>
    </div>
  );
  if (!r) return (
    <div className="carte p-10 text-center">
      <p className="m-0 text-[15px] font-semibold">Tu as tout vu ici.</p>
      <p className="mt-1.5 mb-4 text-sm text-stone-600">Change de vue ou de filtres, ou repasse sur les offres laissées pour plus tard.</p>
      {passees.size > 0 && <button type="button" onClick={() => setPassees(new Set())} className="btn-gris btn-sm">Revoir les {passees.size} passées</button>}
      {toast}
    </div>
  );

  // Plus la carte du dessus s'éloigne, plus celles de derrière avancent vers leur nouvelle place.
  const avance = sortie != null ? 1 : Math.min(1, Math.abs(dx) / (SEUIL_SWIPE * 2));
  const devant = sortie == null ? `translateX(${dx}px) rotate(${dx / 24}deg)` : sortie ? `translateX(${sortie * 130}%) rotate(${sortie * 14}deg)` : "translateY(-115%)";
  const derriere = (i) => { const p = i - avance; return `translateY(${p * BORD}px) scale(${1 - p * 0.03}) rotate(${p * 0.4}deg)`; };
  return (
    <div className="flex flex-col items-center gap-4 overflow-x-clip -mx-4 px-4">
      {/* Marge du bas = bords des cartes de derrière ; la hauteur laisse les boutons visibles sans défiler. */}
      <div className="relative w-full max-w-[640px] h-[calc(100dvh-385px)] md:h-[calc(100dvh-300px)] lg:h-[calc(100dvh-236px)] min-h-[400px] max-h-[780px]" style={{ marginBottom: BORD * Math.min(PILE - 1, reste.length - 1) }}>
        {reste.slice(0, PILE).map((x, i) => {
          const dessus = i === 0;
          const op = x.job_offers ?? {};
          return (
            <article key={x.offer_id} {...(dessus
              ? { onClick: () => { if (!aGlisse.current && sortie == null) onOuvrir(x); }, onPointerDown: bas, onPointerMove: bouge, onPointerUp: lache, onPointerCancel: () => { debut.current = null; setDx(0); }, "aria-label": `${op.title} chez ${op.company || "entreprise non précisée"}` }
              : { "aria-hidden": true, inert: "" })}
              style={{ zIndex: PILE - i, transform: dessus ? devant : derriere(i), transformOrigin: dessus ? "center" : "bottom", transition: glisse ? "none" : "transform .22s ease-out" }}
              className={`absolute inset-0 rounded-[28px] bg-white border border-stone-200 flex flex-col overflow-hidden select-none motion-reduce:transition-none ${dessus ? "shadow-2xl shadow-black/15 touch-pan-y cursor-pointer active:cursor-grabbing" : "shadow-lg shadow-black/10"}`}>
              {dessus && (<>
                <span aria-hidden="true" style={{ opacity: Math.max(0, Math.min(1, dx / SEUIL_SWIPE)) }}
                  className="pointer-events-none absolute z-10 top-6 left-5 -rotate-12 px-3 py-1.5 rounded-lg bg-ink text-white text-[15px] font-bold uppercase tracking-wider">Postuler</span>
                <span aria-hidden="true" style={{ opacity: Math.max(0, Math.min(1, -dx / SEUIL_SWIPE)) }}
                  className="pointer-events-none absolute z-10 top-6 right-5 rotate-12 px-3 py-1.5 rounded-lg bg-white border-2 border-ink text-ink text-[15px] font-bold uppercase tracking-wider">Pas pour moi</span>
              </>)}
              <RectoSwipe r={x} complet={i < 2} onLike={actions(x).onLike} onOuvrir={() => onOuvrir(x)} />
            </article>
          );
        })}
      </div>
      {confirme ? (
        <div role="alertdialog" aria-labelledby="swipe-confirme" className="w-full max-w-xl carte p-3 sm:pl-4 flex flex-wrap items-center gap-2">
          <p id="swipe-confirme" className="m-0 basis-full sm:basis-auto sm:flex-1 px-1 text-sm font-semibold text-center sm:text-left">
            {scoreOf(r) == null ? "L'IA n'a pas encore noté cette offre." : `Cette offre n'a que ${scoreOf(r)} sur 100.`} Postuler quand même ?</p>
          <button type="button" autoFocus onClick={() => setAConfirmer(null)} className="btn-gris btn-sm flex-1 sm:flex-none">Non</button>
          <button type="button" onClick={() => partir(1, true)} className="btn-noir btn-sm flex-1 sm:flex-none">Oui, postuler</button>
        </div>
      ) : (
      <div className="flex items-center justify-center gap-3">
        <button type="button" onClick={() => partir(-1)} aria-label="Pas pour moi" title="Pas pour moi (flèche gauche)"
          className="w-14 h-14 rounded-full bg-white text-ink text-xl shadow-sm hover:bg-stone-50 flex items-center justify-center">✕</button>
        <button type="button" onClick={() => partir(0)} title="Plus tard : la carte passe sans rien changer"
          className="h-12 px-4 rounded-full bg-white text-stone-600 text-sm font-semibold shadow-sm hover:text-ink">Plus tard</button>
        <button type="button" onClick={() => partir(1)} disabled={r.status === "ajoute"} aria-label="Postuler" title="Postuler pour moi (flèche droite)"
          className="h-14 px-6 rounded-full bg-ink text-white font-semibold shadow-sm hover:bg-stone-800 disabled:opacity-40">{r.status === "ajoute" ? "Dans ton suivi ✓" : "Postuler"}</button>
      </div>
      )}
      {toast}
    </div>
  );
}

// ---------- sources & sites carrières ----------
function Sources({ journal, sites, setSites, setMsg, exclues }) {
  const [url, setUrl] = useState("");
  const [nom, setNom] = useState("");
  const [test, setTest] = useState(null);
  const [busy, setBusy] = useState(false);
  const parsed = useMemo(() => (url ? parseSiteUrl(url) : null), [url]);

  const dernier = useMemo(() => {
    const m = {};
    for (const j of journal) if (!m[j.source]) m[j.source] = j;
    return m;
  }, [journal]);

  async function tester() {
    setBusy(true); setTest(null);
    try { setTest(await appelRadar("test_site", { site: { company: nom || "Test", ...parsed } })); }
    catch (e) { setTest({ ok: false, error: e.message }); }
    finally { setBusy(false); }
  }
  async function enregistrer() {
    try {
      const s = await ajouterSite({ company: nom.trim(), ats: parsed.ats, config: parsed.config });
      setSites((l) => [...l, s].sort((a, b) => a.company.localeCompare(b.company)));
      setUrl(""); setNom(""); setTest(null);
      setMsg(`${s.company} ajouté : scanné chaque matin.`);
    } catch (e) { setMsg(`Ajout impossible : ${e.message}`); }
  }

  const etat = (j) => {
    if (!j) return ["bg-stone-300", "jamais lancé"];
    if (j.error && /absente/.test(j.error)) return ["bg-orange-500", "clé API à ajouter"];
    if (j.error) return ["bg-red-600", j.error.slice(0, 80)];
    return ["bg-green-600", `${j.fetched} offres · ${ilYa(j.started_at)}`];
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-5 gap-3">
      <div className="lg:col-span-2 carte p-5 min-w-0">
        <p className="m-0 text-[15px] font-semibold">Agrégateurs <span className="text-stone-500 font-normal">· {exclues} offre{exclues > 1 ? "s" : ""} écartée{exclues > 1 ? "s" : ""} automatiquement</span></p>
        <p className="mt-1 mb-4 text-[13px] text-stone-600">France Travail, Adzuna, Google for Jobs via JSearch, les VIE de Business France, et les job boards Welcome to the Jungle, LinkedIn, HelloWork et Jobijoba, et à l'étranger jobs.ch, jobup.ch, Job-Room (Suisse), Jobs.lu, Actiris, ictjob (Belgique), MyCareersFuture (Singapour), Himalayas et Jobicy (télétravail) (toutes les 4 h).</p>
        <ul className="m-0 p-0 list-none flex flex-col gap-2.5">
          {API_SOURCES.map((s) => {
            const [dot, txt] = etat(dernier[s]);
            return (
              <li key={s} className="flex items-center gap-2.5 text-sm">
                <span className={`w-2 h-2 rounded-full shrink-0 ${dot}`} />
                <span className="font-semibold w-28 shrink-0 truncate" title={s}>{NOM_COURT[s] ?? s}</span>
                <span className="text-[13px] text-stone-600 truncate">{txt}</span>
              </li>
            );
          })}
        </ul>
        <p className="mt-4 mb-0 text-xs text-stone-500 leading-relaxed">
          Les clés se mettent dans Supabase → Edge Functions → Secrets : <code>FT_CLIENT_ID</code>, <code>FT_CLIENT_SECRET</code>, <code>ADZUNA_APP_ID</code>, <code>ADZUNA_APP_KEY</code>, <code>JSEARCH_API_KEY</code>. Les job boards n'ont pas besoin de clé.
        </p>
        <p className="mt-2 mb-0 text-xs text-stone-500 leading-relaxed">
          ZipRecruiter, Indeed, Glassdoor, Jooble, Cadremploi et l'APEC bloquent les robots : leurs annonces n'arrivent que via JSearch (Google for Jobs).
        </p>
      </div>

      <div className="lg:col-span-3 carte p-5 min-w-0">
        <p className="m-0 text-[15px] font-semibold">Sites carrières surveillés <span className="text-stone-500 font-normal">· {sites.filter((s) => s.enabled).length}</span></p>
        <p className="mt-1 mb-4 text-[13px] text-stone-600">Colle l'URL de la page offres d'une entreprise (Workday, Greenhouse, Lever, Ashby, SmartRecruiters, Oracle).</p>
        <div className="flex flex-col gap-2">
          <input aria-label="URL de la page carrières" value={url} onChange={(e) => { setUrl(e.target.value); setTest(null); }} placeholder="https://boite.wd3.myworkdayjobs.com/fr-FR/Careers" className="champ h-11 text-sm" />
          <div className="flex gap-2">
            <input aria-label="Nom de l'entreprise" value={nom} onChange={(e) => setNom(e.target.value)} placeholder="Nom de l'entreprise" className="champ h-11 text-sm flex-1 min-w-0" />
            <button onClick={tester} disabled={!parsed || busy} className="btn-gris btn-sm h-11 shrink-0">{busy ? "Test…" : "Tester"}</button>
            <button onClick={enregistrer} disabled={!parsed || !nom.trim() || !test?.ok} title={!test?.ok ? "Teste d'abord le site" : ""} className="btn-noir btn-sm h-11 shrink-0">Ajouter</button>
          </div>
        </div>
        {url && !parsed && <p className="mt-2 mb-0 text-[13px] text-orange-700">URL non reconnue. Ouvre la page « offres » de l'entreprise et copie l'adresse : elle contient souvent myworkdayjobs, greenhouse, lever, ashbyhq ou smartrecruiters.</p>}
        {parsed && !test && <p className="mt-2 mb-0 text-[13px] text-stone-500">Détecté : {parsed.ats} · {Object.values(parsed.config).join(" / ")}</p>}
        {test && (test.ok
          ? <p className="mt-2 mb-0 text-[13px] p-3 rounded-xl bg-green-50 text-green-800">{test.count} offre(s) data/IA trouvée(s){test.sample?.length ? " — ex. " + test.sample.slice(0, 3).join(" ; ") : ""}</p>
          : <p className="mt-2 mb-0 text-[13px] p-3 rounded-xl bg-red-50 text-red-800">Échec : {test.error}</p>)}

        <ul className="m-0 mt-4 p-0 list-none divide-y divide-stone-100 max-h-72 overflow-auto">
          {sites.map((s) => {
            const [dot, txt] = etat(dernier[`Carrières · ${s.company}`]);
            return (
              <li key={s.id} className="py-2.5 flex items-center gap-2.5 text-sm">
                <span className={`w-2 h-2 rounded-full shrink-0 ${s.enabled ? dot : "bg-stone-200"}`} />
                <span className={`font-semibold w-32 shrink-0 truncate ${s.enabled ? "" : "text-stone-400"}`}>{s.company}</span>
                <span className="text-[13px] text-stone-600 truncate flex-1">{s.enabled ? txt : "en pause"}</span>
                <button onClick={async () => { await majSite(s.id, { enabled: !s.enabled }); setSites((l) => l.map((x) => (x.id === s.id ? { ...x, enabled: !x.enabled } : x))); }}
                  className="text-[13px] font-semibold text-stone-500 hover:text-ink shrink-0">{s.enabled ? "Pause" : "Activer"}</button>
                <button onClick={async () => { await supprimerSite(s.id); setSites((l) => l.filter((x) => x.id !== s.id)); }}
                  aria-label={`Retirer ${s.company}`} className="w-7 h-7 rounded-lg text-stone-400 hover:text-red-700 hover:bg-red-50 shrink-0">✕</button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

// ---------- aujourd'hui : les 5 meilleures offres de la semaine et les relances ----------
function Aujourdhui({ offres, relances, onOuvrir, onRelances }) {
  if (!offres.length && !relances) return null;
  return (
    <section aria-labelledby="aujourdhui" className="carte p-5 flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 id="aujourdhui" className="m-0 text-[17px] font-semibold tracking-[-0.01em]">Aujourd'hui
          {offres.length > 0 && <span className="text-sm font-normal text-stone-600"> · tes meilleures offres de la semaine</span>}</h2>
        {relances > 0 && <button type="button" onClick={onRelances} className="btn-gris btn-sm">{relances} relance{relances > 1 ? "s" : ""} à faire →</button>}
      </div>
      <ul className="m-0 p-0 list-none divide-y divide-stone-100">
        {offres.map((r) => {
          const o = r.job_offers ?? {}, s = scoreOf(r), t = tonScore(s);
          return (
            <li key={r.offer_id}>
              <button type="button" onClick={() => onOuvrir(r)} className="w-full py-2.5 flex items-center gap-3 text-left group">
                <span className="w-10 h-10 shrink-0 rounded-xl grid place-items-center text-[15px] font-bold tabular-nums" style={{ background: t.bg, color: t.fg }}>{s}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold truncate group-hover:underline underline-offset-2">{o.title}</span>
                  <span className="block text-[13px] text-stone-600 truncate">{o.company || "Entreprise non précisée"}{o.location && ` · ${o.location}`}</span>
                </span>
                <span className="shrink-0 text-[12.5px] text-stone-500">{ilYa(datePub(r))}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// ---------- onglet principal ----------
const CLE_MODE = "cvmatch.mode";
export default function Radar({ userId, onSuivi, onPourMoi, onLancerCV, directDe, onDirect, commande, onResultat, relances, onRelances }) {
  const [rows, setRows] = useState([]);
  const [exclues, setExclues] = useState(0);
  const [journal, setJournal] = useState([]);
  const [sites, setSites] = useState([]);
  const [charge, setCharge] = useState(true);
  const [partiel, setPartiel] = useState(false); // "cours" = seules les mieux notées sont là, le reste arrive ; "echec" = le reste n'a pas pu être chargé
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const [piste, setPiste] = useState("all");
  const [f, setF] = useState(lireFiltres);
  const [tri, setTri] = useState("score");
  const [voirFiltres, setVoirFiltres] = useState(false);
  const [vue, setVue] = useState("a_voir");
  const [q, setQ] = useState("");
  const [fiche, setFiche] = useState(null);
  const [nb, setNb] = useState(30);
  const [voirSources, setVoirSources] = useState(false);
  const [menu, setMenu] = useState(false);
  const [mode, setMode] = useState(() => localStorage.getItem(CLE_MODE) || "liste");
  const [idsMots, setIdsMots] = useState(null); // offres dont l'annonce contient les mots de l'assistant (null = en cours)
  const [enAttente, setEnAttente] = useState(null); // commande de l'assistant appliquée, en attente du résultat
  const [enLot, setEnLot] = useState(false);

  async function recharger() {
    // Compteur, journal et sites sont secondaires : s'ils échouent, la liste des offres s'affiche quand même.
    const [l, x = 0, j = [], s = []] = await Promise.all([chargerOffres(), ...[compterExclues(), chargerJournal(), chargerSites()].map((p) => p.catch(() => undefined))]);
    const o = avecModifs(l);
    setRows(o); setExclues(x); setJournal(j); setSites(s);
    memo = { o, x, j, s };
    setPartiel(false);
  }
  const chargerTout = () => recharger().catch((e) => { setMsg(e.message); if (!memo) setPartiel("echec"); }).finally(() => setCharge(false));
  useEffect(() => {
    // Retour sur l'onglet : on remontre tout de suite la dernière liste, puis on la rafraîchit en arrière-plan.
    if (proprietaire !== userId) { memo = null; modifs.clear(); proprietaire = userId; } // autre compte sur la même page
    if (memo) { setRows(avecModifs(memo.o)); setExclues(memo.x); setJournal(memo.j); setSites(memo.s); setCharge(false); }
    // Première ouverture : les mieux notées s'affichent dès qu'elles arrivent, sans attendre les milliers d'autres.
    else chargerMeilleuresOffres().then((l) => { if (!memo && l.length) { setRows(avecModifs(l)); setPartiel((p) => p || "cours"); setCharge(false); } }).catch(() => {});
    chargerTout();
  }, []);
  useEffect(() => { try { localStorage.setItem(CLE_FILTRES, JSON.stringify(f)); } catch { /* stockage indisponible */ } setNb(30); }, [f]);
  useEffect(() => { try { localStorage.setItem(CLE_MODE, mode); } catch { /* stockage indisponible */ } }, [mode]);
  const cleMots = JSON.stringify(f.mots ?? []);
  useEffect(() => {
    if (!f.mots?.length) return;
    let actif = true;
    setIdsMots(null);
    chercherDansAnnonces(f.mots)
      .then((ids) => actif && setIdsMots(new Set(ids)))
      .catch((e) => { if (actif) { setIdsMots(new Set()); setMsg(`Recherche dans les annonces impossible : ${e.message}`); } });
    return () => { actif = false; };
  }, [cleMots]); // eslint-disable-line
  // Assistant : applique la commande (filtres fusionnés, mots remplacés), puis renvoie le nombre d'offres quand tout est chargé.
  useEffect(() => {
    if (!commande) return;
    const c = commande;
    setF((x) => ({ ...(c.reset ? FILTRES_VIDES : x), ...c.f }));
    if (c.reset) { setPiste("all"); setQ(""); setVue("a_voir"); }
    if (c.piste) setPiste(c.piste);
    if (c.vue) setVue(c.vue);
    if (c.tri) setTri(c.tri);
    if (c.q !== undefined) setQ(c.q);
    if (c.mode) setMode(c.mode);
    setVoirFiltres(false);
    setEnAttente(c.id);
  }, [commande?.id]); // eslint-disable-line
  useEffect(() => { if (!msg) return; const t = setTimeout(() => setMsg(""), 6000); return () => clearTimeout(t); }, [msg]);

  async function lancer(action) {
    setBusy(action); setMsg("");
    try {
      const r = await appelRadar(action);
      if (r.lots) {
        setMsg(`Scan lancé sur ${r.sites} sites carrières (${r.lots} lots en parallèle) · résultats dans ~1 min`);
        setTimeout(() => recharger().catch(() => {}), 75000);
        return;
      }
      const sc = r.score ?? {};
      const fetched = Object.values(r.collect ?? {}).reduce((a, b) => a + (b.fetched || 0), 0);
      const parts = [];
      if (r.collect) parts.push(`${fetched} offres collectées`);
      else if (action === "refresh") parts.push("collecte récente (< 3 h), notation seulement");
      parts.push(`${sc.added ?? 0} nouvelles pour toi`);
      if (sc.aiScored) parts.push(`${sc.aiScored} notées par l'IA`);
      if (sc.aiError) parts.push("note IA indisponible pour l'instant (tri par mots-clés en attendant)");
      if (r.web) { parts.push("job boards en cours de scan (~1 min)"); setTimeout(() => recharger().catch(() => {}), 90000); }
      setMsg(parts.join(" · "));
      await recharger();
    } catch (e) { setMsg(e.message); }
    finally { setBusy(""); }
  }

  const patch = (id, p) => { modifs.set(id, { ...modifs.get(id), ...p }); setRows((l) => l.map((r) => (r.offer_id === id ? { ...r, ...p } : r))); };
  // Écriture ratée : on remet l'ancienne valeur, sauf si elle a encore changé depuis.
  const changer = async (r, champ, v, rate) => {
    patch(r.offer_id, { [champ]: v });
    try { await ecrire(r.offer_id, { [champ]: v }); }
    catch { if (modifs.get(r.offer_id)?.[champ] === v) patch(r.offer_id, { [champ]: r[champ] }); setMsg(rate); }
  };
  const statut = async (r, status) => {
    // « ajoute » : la candidature existe déjà dans le Suivi, remettre « Postuler » ferait envoyer une deuxième candidature.
    if (status === "ajoute") { patch(r.offer_id, { status }); try { await ecrire(r.offer_id, { status }); } catch { /* le Suivi fait foi */ } return; }
    await changer(r, "status", status, "Changement non enregistré : réessaie.");
  };
  const marquerVu = (r) => { if (r.status === "nouveau") statut(r, "vu"); };
  const aimer = (r) => changer(r, "liked", !r.liked, "Like non enregistré.");
  // La description n'est pas chargée avec la liste : on la récupère à l'ouverture de la fiche ou avant « Postuler ».
  async function avecDescription(r) {
    if (r.job_offers?.description !== undefined) return r;
    let d = "";
    try { d = await chargerDescription(r.offer_id); } catch { /* annonce sans texte */ }
    const r2 = { ...r, job_offers: { ...r.job_offers, description: d } };
    patch(r.offer_id, { job_offers: r2.job_offers });
    return r2;
  }
  const secteurDe = useMemo(() => {
    const m = new Map();
    for (const s of sites) if (s.sector) m.set((s.company ?? "").toLowerCase(), s.sector);
    return (o) => m.get((o.company ?? "").toLowerCase()) ?? null;
  }, [sites]);

  // Base = vue + piste + recherche ; les options du panneau (pays, secteurs) sont comptées dessus.
  const base = useMemo(() => {
    const nq = q.trim().toLowerCase();
    return rows
      .filter((r) => (vue === "a_voir" ? ["nouveau", "vu"].includes(r.status) : vue === "likees" ? r.liked : r.status === vue))
      .filter((r) => piste === "all" || r.piste === piste)
      .filter((r) => !nq || `${r.job_offers?.title} ${r.job_offers?.company} ${r.job_offers?.location}`.toLowerCase().includes(nq));
  }, [rows, vue, piste, q]);

  const options = useMemo(() => {
    const compte = (fn) => {
      const m = new Map();
      for (const r of base) { const k = fn(r.job_offers ?? {}); if (k) m.set(k, (m.get(k) ?? 0) + 1); }
      return [...m.entries()].sort((a, b) => b[1] - a[1]);
    };
    const pays = compte(paysOf);
    // Pays rares regroupés en bas, « Non précisé » en dernier ; on garde les filtres déjà cochés.
    const top = pays.filter(([k]) => k !== "—").slice(0, 14);
    for (const k of f.pays) if (!top.some(([x]) => x === k)) top.push([k, pays.find(([x]) => x === k)?.[1] ?? 0]);
    const nd = pays.find(([k]) => k === "—");
    return { pays: nd ? [...top, nd] : top, secteurs: compte(secteurDe) };
  }, [base, secteurDe, f.pays]);

  const filtrees = useMemo(() => {
    const depuis = f.periode ? Date.now() - f.periode * 86400000 : 0;
    const sal = (r) => r.job_offers?.salary_max || r.job_offers?.salary_min || 0;
    const ordre = {
      score: (a, b) => cleScore(b) - cleScore(a) || datePub(b) - datePub(a),
      recent: (a, b) => datePub(b) - datePub(a) || cleScore(b) - cleScore(a),
      salaire: (a, b) => sal(b) - sal(a) || cleScore(b) - cleScore(a),
    }[tri];
    return base
      .filter((r) => !f.seuil || cleScore(r) >= f.seuil)
      .filter((r) => !depuis || datePub(r) >= depuis)
      .filter((r) => !f.contrats.length || f.contrats.includes(["CDI", "VIE", "CDD"].includes(r.job_offers?.contract) ? r.job_offers.contract : "—"))
      .filter((r) => !f.sources.length || f.sources.includes(famille(r.job_offers?.source)))
      .filter((r) => !f.pays.length || f.pays.includes(paysOf(r.job_offers ?? {})))
      .filter((r) => !f.secteurs.length || f.secteurs.includes(secteurDe(r.job_offers ?? {})))
      .filter((r) => f.note === "toutes" || (f.note === "ia" ? r.scored_by === "ia" : r.scored_by !== "ia"))
      .filter((r) => !f.salaire || sal(r) > 0)
      .filter((r) => !f.remote || r.job_offers?.remote)
      .filter((r) => !f.mots?.length || idsMots?.has(r.offer_id))
      .sort(ordre);
  }, [base, f, tri, secteurDe, idsMots]);
  const motsEnCours = f.mots?.length > 0 && !idsMots;
  useEffect(() => {
    if (enAttente == null || charge || partiel === "cours" || motsEnCours) return;
    onResultat?.(enAttente, filtrees.length);
    setEnAttente(null);
  }, [enAttente, charge, partiel, motsEnCours, filtrees.length]); // eslint-disable-line
  const actifs = nbActifs(f);
  const ouvrir = (r) => { setFiche(r.offer_id); marquerVu(r); avecDescription(r); };
  const duJour = useMemo(() => base.filter((r) => (scoreOf(r) ?? 0) >= NOTE_SURE && Date.now() - datePub(r) < 7 * 86400000)
    .sort((a, b) => cleScore(b) - cleScore(a) || datePub(b) - datePub(a)).slice(0, 5), [base]);
  // « Tout effacer » remet aussi la vue, sinon on croit avoir tout enlevé alors qu'on regarde encore les ignorées.
  const effacer = () => { setF(FILTRES_VIDES); setVue("a_voir"); };
  // Actions communes à la carte et à la fiche.
  const actions = (r) => ({
    onLike: () => aimer(r),
    onLien: (e) => { e.stopPropagation(); marquerVu(r); },
    onPourMoi: async (opts) => {
      marquerVu(r);
      try { await onPourMoi(await avecDescription(r), opts); await statut(r, "ajoute"); }
      catch { setMsg("Mise en file impossible (CV du profil ou annonce manquants ?)."); }
    },
    onDirect: directDe(r.offer_id) && (() => onDirect(directDe(r.offer_id))),
    onPostule: async () => { try { await onSuivi(r, "Envoyée"); await statut(r, "ajoute"); setMsg("Candidature ajoutée au suivi (Envoyée)."); } catch { setMsg("Ajout au suivi impossible."); } },
  });
  const rFiche = fiche && rows.find((r) => r.offer_id === fiche);

  // « Postuler aux 15 meilleures » : les mieux notées (60+) de la liste affichée, filtres compris, pas encore confiées au relais.
  // Une seule tâche CV MATCH lancée à la fin : elle enchaîne les demandes par 3 (consigne, étape 6).
  async function postulerEnLot() {
    const top = filtrees.filter((r) => ["nouveau", "vu"].includes(r.status) && !directDe(r.offer_id) && (scoreOf(r) ?? 0) >= NOTE_SURE)
      .sort((a, b) => cleScore(b) - cleScore(a)).slice(0, LOT);
    if (!top.length) return setMsg(`Aucune offre notée ${NOTE_SURE}+ à envoyer dans cette liste.`);
    const liste = top.map((r) => `${scoreOf(r)} · ${r.job_offers?.title} — ${r.job_offers?.company}`).join("\n");
    if (!window.confirm(`Envoyer ${top.length} vraies candidatures ?\n\n${liste}`)) return;
    setEnLot(true);
    let n = 0, aLancer = null;
    for (const r of top) {
      setMsg(`Mise en file ${n + 1}/${top.length}…`);
      try {
        const a = await onPourMoi(await avecDescription(r), { ouvrir: false, lancer: false });
        if (a.statut === "en_attente") aLancer = a.id;
        await statut(r, "ajoute"); n++;
      } catch { /* annonce ou CV manquant : on passe à la suivante */ }
    }
    if (aLancer) await onLancerCV(aLancer).catch(() => {});
    setEnLot(false);
    setMsg(`${n}/${top.length} candidatures en file : CV MATCH adapte les CV, puis le relais les envoie une à une (à suivre dans le Suivi).`);
  }

  const actives = rows.filter((r) => ["nouveau", "vu"].includes(r.status));
  const nouvelles = rows.filter((r) => r.status === "nouveau").length;
  const parPiste = (p) => actives.filter((r) => p === "all" || r.piste === p).length;
  const derniere = journal[0]?.started_at;

  return (
    <div className={`flex flex-col ${mode === "swipe" ? "gap-4" : "gap-6"}`}>
      {/* En-tête. En Swipe sur ordi, titre et barre tiennent sur une ligne : la place va à la carte. */}
      <div className={mode === "swipe" ? "flex flex-col gap-4 lg:flex-row lg:items-center lg:gap-3 pt-2" : "contents"}>
      <div className={`flex flex-wrap items-end gap-x-5 gap-y-4 ${mode === "swipe" ? "" : "pt-2"}`}>
        <div className={`flex-1 ${mode === "swipe" ? "min-w-0 self-center" : "min-w-[260px]"}`}>
          <h1 className={`m-0 font-semibold tracking-[-0.04em] leading-[1.02] ${mode === "swipe" ? "text-[24px]" : "text-[32px] sm:text-[48px]"}`}>
            {mode === "swipe" && !charge && !partiel ? `${actives.length} à regarder` : partiel ? <>{rows.length ? "Tes mieux notées." : "Offres indisponibles."}<br className={mode === "swipe" ? "hidden" : ""} /> <span className="text-stone-500">{partiel === "cours" ? "Le reste arrive…" : rows.length ? "Liste incomplète." : "Réessaie dans un instant."}</span></> : charge ? "Chargement des offres…" : <>
              {nouvelles} nouvelle{nouvelles > 1 ? "s" : ""} offre{nouvelles > 1 ? "s" : ""}.<br />
              <span className="text-stone-500">{actives.length} à regarder.</span>
            </>}
          </h1>
          <p className={`mb-0 text-sm text-stone-600 ${mode === "swipe" ? (partiel === "echec" ? "mt-1" : "hidden") : "mt-3"}`}>
            {partiel === "echec" ? <>Le chargement a échoué · <button type="button" onClick={() => { setPartiel("cours"); chargerTout(); }} className="font-semibold text-ink underline underline-offset-[3px]">Réessayer</button></> : charge || partiel ? "Chargement" : derniere ? `Dernière collecte ${ilYa(derniere)}` : "Aucune collecte pour l'instant"}{" · "}
            <button type="button" onClick={() => lancer("refresh")} disabled={!!busy} className="font-semibold text-ink underline underline-offset-[3px] disabled:no-underline disabled:text-stone-500">
              {busy === "refresh" ? "recherche en cours…" : busy ? "scan des sites…" : "Actualiser"}</button>
          </p>
        </div>
        <div role="group" aria-label="Affichage" className={`h-12 p-1 shrink-0 rounded-2xl bg-white flex sm:w-auto ${mode === "swipe" ? "" : "w-full"}`}>
          {[["liste", "Liste"], ["swipe", "Swipe"]].map(([v, l]) => (
            <button key={v} type="button" onClick={() => setMode(v)} aria-pressed={mode === v}
              className={`flex-1 sm:flex-none px-5 rounded-xl text-sm font-semibold transition ${mode === v ? "bg-ink text-white" : "text-stone-600 hover:text-ink"}`}>{l}</button>
          ))}
        </div>
      </div>

      {/* Une seule barre : chercher, piste, likées, filtres, et le reste dans « ⋯ » */}
      <div className={`flex flex-wrap gap-2 items-center ${mode === "swipe" ? "lg:flex-1 lg:flex-nowrap lg:min-w-0" : ""}`}>
        <input value={q} onChange={(e) => setQ(e.target.value)} aria-label="Rechercher" placeholder="Rechercher un titre, une entreprise, une ville…"
          className={`h-11 basis-full sm:basis-auto sm:flex-1 min-w-0 px-4 rounded-xl bg-white text-sm outline-none border border-transparent focus:border-ink ${mode === "swipe" && !q ? "hidden sm:block" : ""}`} />
        <select aria-label="Type de poste" value={piste} onChange={(e) => { setPiste(e.target.value); setNb(30); }}
          className="h-11 flex-1 sm:flex-none min-w-0 px-3 rounded-xl bg-white text-sm font-semibold cursor-pointer outline-none">
          {PISTES.map(([v, l]) => <option key={v} value={v}>{l}{charge || partiel ? "" : ` (${parPiste(v)})`}</option>)}
        </select>
        <button type="button" onClick={() => setVue((v) => (v === "likees" ? "a_voir" : "likees"))} aria-pressed={vue === "likees"} aria-label="Mes offres likées" title="Mes offres likées"
          className={`w-11 h-11 shrink-0 rounded-xl text-lg transition ${vue === "likees" ? "bg-ink text-white" : "bg-white text-stone-700 hover:text-ink"}`}>♥</button>
        <button type="button" onClick={() => setVoirFiltres((v) => !v)} aria-expanded={voirFiltres}
          className={`h-11 px-4 shrink-0 rounded-xl text-sm font-semibold transition inline-flex items-center gap-2 ${voirFiltres ? "bg-ink text-white" : "bg-white hover:text-ink text-stone-700"}`}>
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2 4h12M4.5 8h7M7 12h2" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" /></svg>
          Filtres
          {actifs > 0 && <span className={`min-w-5 h-5 px-1.5 rounded-full text-[11.5px] leading-5 text-center ${voirFiltres ? "bg-white text-ink" : "bg-ink text-white"}`}>{actifs}</span>}
        </button>
        <div className="relative shrink-0" onKeyDown={(e) => e.key === "Escape" && setMenu(false)}>
          <button type="button" onClick={() => setMenu((m) => !m)} aria-expanded={menu} aria-haspopup="menu" aria-label="Plus d'actions" title="Plus d'actions"
            className={`w-11 h-11 rounded-xl text-lg font-bold transition ${menu || voirSources ? "bg-ink text-white" : "bg-white text-stone-700 hover:text-ink"}`}>⋯</button>
          {menu && (<>
            <div className="fixed inset-0 z-30" onClick={() => setMenu(false)} />
            <div role="menu" className="absolute right-0 top-12 w-64 carte p-2 shadow-lg z-40">
              {[[voirSources ? "Fermer les sources" : "Sources et sites carrières", () => setVoirSources((v) => !v)], ["Chercher de nouvelles offres", () => lancer("refresh")], ["Scanner les sites carrières", () => lancer("collect_sites")], [enLot ? "Mise en file en cours…" : `Postuler aux ${LOT} meilleures`, postulerEnLot]].map(([l, fn], i) => (
                <button key={i} type="button" role="menuitem" disabled={i === 3 ? enLot || charge : i > 0 && !!busy} onClick={() => { setMenu(false); fn(); }}
                  className="w-full text-left px-3 h-11 rounded-xl text-sm font-semibold hover:bg-stone-100 disabled:opacity-40">{l}</button>
              ))}
            </div>
          </>)}
        </div>
      </div>

      </div>

      {msg && <div role="status" className="px-4 py-3.5 rounded-xl bg-white text-sm">{msg}</div>}

      {voirFiltres && <PanneauFiltres f={f} setF={setF} vue={vue} setVue={setVue} tri={tri} setTri={setTri} options={options} total={filtrees.length} onFermer={() => setVoirFiltres(false)} />}
      {!voirFiltres && (actifs > 0 || vue !== "a_voir") && (
        <div className="flex flex-wrap items-center gap-2 -mt-2 text-[13px] text-stone-600">
          <span>{motsEnCours ? "Recherche dans les annonces…" : `${vue !== "a_voir" ? `${VUES.find(([v]) => v === vue)?.[1]} : ` : ""}${filtrees.length} offre${filtrees.length > 1 ? "s" : ""}${actifs ? ` sur ${base.length} avec ${actifs} filtre${actifs > 1 ? "s" : ""}` : ""}`}</span>
          {f.mots?.length > 0 && (
            <span className="puce bg-white text-ink font-medium gap-1.5">Annonce contient {texteMots(f.mots)}
              <button type="button" onClick={() => setF((x) => ({ ...x, mots: [] }))} aria-label="Retirer les mots" className="text-stone-500 hover:text-ink">✕</button></span>
          )}
          <button onClick={effacer} className="underline underline-offset-2 hover:text-ink">tout effacer</button>
        </div>
      )}

      {rFiche && <FicheOffre r={rFiche} annonceDabord={mode === "swipe"} {...actions(rFiche)} onFermer={() => setFiche(null)} />}

      {voirSources && <Sources exclues={exclues} journal={journal} sites={sites} setSites={setSites} setMsg={setMsg} />}

      {/* Seulement avec la liste complète : une bonne offre de la semaine peut manquer dans les 100 premières. */}
      {mode === "liste" && !charge && partiel !== "echec" && vue === "a_voir" && !actifs && !q && !voirFiltres && (partiel ? <div className="h-80 carte animate-pulse" aria-hidden="true" /> : <Aujourdhui offres={duJour} relances={relances} onOuvrir={ouvrir} onRelances={onRelances} />)}

      {/* Liste */}
      {charge || motsEnCours || (partiel === "cours" && !filtrees.length) ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">{[0, 1, 2].map((i) => <div key={i} className="h-60 carte animate-pulse" />)}</div>
      ) : mode === "swipe" && filtrees.length > 0 ? (
        <Swipe liste={filtrees} actions={actions} onIgnorer={(r) => statut(r, "ignore")} onCharger={avecDescription}
          onOuvrir={(r) => setFiche(r.offer_id)} />
      ) : filtrees.length === 0 ? (
        <div className="carte p-10 text-center">
          <p className="m-0 text-[15px] font-semibold">{rows.length ? "Aucune offre avec ces filtres." : partiel ? "Les offres n'ont pas pu être chargées." : "Pas encore d'offres."}</p>
          <p className="mt-1.5 mb-0 text-sm text-stone-600">{rows.length ? "Élargis la piste ou retire des filtres." : partiel ? "Clique sur « Réessayer » en haut de la page." : "Clique sur « Actualiser » ou attends la collecte de demain matin."}</p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {filtrees.slice(0, nb).map((r) => (
              <OffreCard key={r.offer_id} r={r} {...actions(r)}
                onOuvrir={() => ouvrir(r)}
                onIgnorer={() => statut(r, "ignore")}
                onRestaurer={() => statut(r, "vu")} />
            ))}
          </div>
          {filtrees.length > nb && (
            <button onClick={() => setNb(nb + 30)} className="btn-blanc w-full">Voir plus ({filtrees.length - nb} restantes)</button>
          )}
        </>
      )}
    </div>
  );
}
