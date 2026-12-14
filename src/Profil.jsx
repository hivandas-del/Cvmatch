import { useEffect, useRef, useState } from "react";
import { chargerProfilComplet, enregistrerProfil, enregistrerReponses, declencherProfil, appelRadar, enregistrerCompetences, enregistrerBrief } from "./supabase";
import MonCompte from "./Compte";

// Mon profil : 2 documents (le CV et « ce que je cherche »). Claude les lit, cale la recherche du radar
// sur ce qui est visé ET sur l'expérience réelle du CV, puis le radar re-trie les offres.
const compterMots = (t = "") => (t.trim() ? t.trim().split(/\s+/).length : 0);
const EXEMPLE = `Ex. : Je cherche un CDI de Data Analyst ou Consultant IA à Paris, junior, à partir de novembre 2026.
Secteurs qui m'intéressent : banque, assurance, conseil. Salaire visé : 45-50 k€.
Je suis aussi ouvert à un VIE à l'étranger (Bruxelles, Genève, Londres…).
Je ne veux pas : alternance, stage, postes purement commerciaux.`;

const ETAPES = [
  ["1", "Ton CV", "PDF, DOCX ou texte"],
  ["2", "Ce que tu cherches", "Postes, lieux, contrat, salaire…"],
  ["3", "Claude cale la recherche", "Sur tes envies et ton vrai niveau"],
  ["4", "Offres triées", "Puis « Adapter mon CV » sur chacune"],
];

function Document({ numero, titre, aide, texte, setTexte, fichier, setFichier, placeholder, ouvertParDefaut, apercu }) {
  const ref = useRef(null);
  const [lecture, setLecture] = useState(false);
  const [ouvert, setOuvert] = useState(ouvertParDefaut);
  const [err, setErr] = useState("");
  useEffect(() => { if (ouvertParDefaut) setOuvert(true); }, [ouvertParDefaut]);

  async function choisir(e) {
    const f = e.target.files[0];
    e.target.value = "";
    if (!f) return;
    setErr(""); setLecture(true);
    try {
      const { extraireTexte } = await import("./extract"); // lecteurs PDF/Word : lourds, chargés au besoin
      const t = await extraireTexte(f);
      if (!t) { setErr("Fichier illisible (scan en image ?). Colle le texte à la main."); setOuvert(true); }
      else { setTexte(t); setFichier(f.name); }
    } catch (e2) { setErr(String(e2.message || e2)); }
    finally { setLecture(false); }
  }

  const n = compterMots(texte);
  return (
    <section className="carte p-5 sm:p-6 flex flex-col gap-4 min-w-0">
      <div className="flex items-start gap-3">
        <span className={`shrink-0 w-8 h-8 rounded-full grid place-items-center text-sm font-bold ${n ? "bg-ink text-white" : "bg-stone-100 text-stone-600"}`}>
          {n ? "✓" : numero}
        </span>
        <div className="min-w-0">
          <h2 className="m-0 text-[19px] font-semibold tracking-[-0.02em]">{titre}</h2>
          <p className="m-0 mt-0.5 text-sm text-stone-600">{aide}</p>
        </div>
      </div>

      <input ref={ref} type="file" accept=".pdf,.docx,.txt" onChange={choisir} className="hidden" />
      <button onClick={() => ref.current.click()} disabled={lecture}
        className="w-full rounded-2xl border-2 border-dashed border-stone-300 hover:border-ink transition px-4 py-6 flex flex-col items-center gap-1.5 text-center">
        <span className="text-[15px] font-semibold">{lecture ? "Lecture du fichier…" : n ? "Remplacer le fichier" : "Choisir un fichier"}</span>
        <span className="text-[13px] text-stone-500 break-all">
          {fichier ? `${fichier} · ${n} mots` : n ? `Texte saisi · ${n} mots` : "PDF, DOCX ou TXT"}
        </span>
      </button>

      {err && <p role="alert" className="m-0 text-sm text-red-700">{err}</p>}

      {ouvert ? (
        <div className="flex flex-col gap-1.5">
          <textarea value={texte} onChange={(e) => { setTexte(e.target.value); if (!e.target.value) setFichier(""); }}
            rows={9} placeholder={placeholder} className="zone text-[14px]" aria-label={titre} />
          {!ouvertParDefaut && <button onClick={() => setOuvert(false)} className="self-start text-sm text-stone-600 hover:text-ink">Masquer le texte</button>}
        </div>
      ) : (
        <>
          {n > 0 && apercu}
          <button onClick={() => setOuvert(true)} className="self-start text-sm text-stone-600 underline underline-offset-[3px] hover:text-ink">
            {n ? "Corriger le texte" : "ou l'écrire directement"}
          </button>
        </>
      )}
    </section>
  );
}

const Puces = ({ items = [] }) => (
  <div className="flex flex-wrap gap-1.5">
    {items.map((x) => (
      <span key={x} className="puce bg-stone-100 text-stone-700">{x}</span>
    ))}
  </div>
);
const Bloc = ({ titre, children }) => (
  <div className="flex flex-col gap-2 min-w-0">
    <h3 className="m-0 text-[12px] font-bold uppercase tracking-[0.08em] text-stone-500">{titre}</h3>
    {children}
  </div>
);

function Synthese({ profil, onAller, rescore }) {
  const s = profil.profil_synthese ?? {};
  const b = profil.brief ?? {};
  const pa = b.piste_a ?? {}, pb = b.piste_b ?? {};
  const k = (n) => (n ? `${Math.round(n / 1000)} k€` : null);
  return (
    <section className="carte p-5 sm:p-7 flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 max-w-2xl">
          <p className="m-0 text-[12px] font-bold uppercase tracking-[0.08em] text-stone-500">Ce que Claude a compris</p>
          <p className="m-0 mt-2 text-[17px] sm:text-[19px] leading-snug font-medium tracking-[-0.01em]">
            {s.resume || "Recherche calée sur ton CV et tes souhaits."}
          </p>
          {s.niveau && <p className="m-0 mt-2 text-sm text-stone-600">Niveau retenu : {s.niveau}</p>}
        </div>
        <button onClick={() => onAller("radar")} className="btn-noir shrink-0">Voir les offres →</button>
      </div>

      {rescore && (
        <p className="m-0 px-4 py-3 rounded-xl bg-stone-100 text-sm text-stone-700">{rescore}</p>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Bloc titre="Où et comment">
          <ul className="m-0 p-0 list-none flex flex-col gap-1.5 text-[14.5px]">
            {pa.actif !== false && (
              <li>{[pa.contrat || "CDI", pa.lieu || "Île-de-France", pa.teletravail, b.salaire_min_cdi_idf && `min ${k(b.salaire_min_cdi_idf)}`].filter(Boolean).join(" · ")}</li>
            )}
            {pb.actif !== false && (pb.villes?.length || pb.vie) ? (
              <li>International{pb.vie ? " (VIE inclus)" : ""} : {(pb.villes ?? []).slice(0, 8).join(", ") || "zones ouvertes"}{(pb.villes?.length ?? 0) > 8 ? "…" : ""}</li>
            ) : null}
            {b.disponibilite && <li>Disponible : {b.disponibilite}</li>}
            {b.experience_max != null && <li>Postes jusqu'à {b.experience_max} ans d'expérience demandée</li>}
          </ul>
        </Bloc>
        {!!b.exclusions_titre?.length && <Bloc titre="Écarté d'office"><Puces items={b.exclusions_titre.slice(0, 14)} /></Bloc>}
      </div>

      {(s.ecarts?.length || s.conseils?.length) ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-5 border-t border-stone-200">
          {!!s.ecarts?.length && (
            <Bloc titre="Écarts entre tes envies et ton CV">
              <ul className="m-0 pl-4 flex flex-col gap-1.5 text-[14.5px] text-stone-700">{s.ecarts.map((x) => <li key={x}>{x}</li>)}</ul>
            </Bloc>
          )}
          {!!s.conseils?.length && (
            <Bloc titre="Pour maximiser tes chances">
              <ul className="m-0 pl-4 flex flex-col gap-1.5 text-[14.5px] text-stone-700">{s.conseils.map((x) => <li key={x}>{x}</li>)}</ul>
            </Bloc>
          )}
        </div>
      ) : null}
    </section>
  );
}

// ---------- le CV lu comme un CV (rubriques, puces, liens) au lieu du texte brut ----------
// Le texte vient de l'extraction PDF : titres espacés (« P R O F I L »), lignes coupées au milieu des phrases.
const estTitre = (l) => { const t = l.split(/\s+/); return t.length >= 4 && t.every((x) => x.length <= 2) && l === l.toUpperCase(); };
const suite = (l, prev) => /^[a-zà-ÿ0-9(«]/.test(l) || /[,(–]$/.test(prev) || /\b(du|de|des|la|le|les|à|et|en|un|une|au|aux|par|pour|avec)$/i.test(prev);

export function lireCV(texte = "") {
  const [corps, liensTxt = ""] = texte.split(/\n\[Liens du document\]\n/);
  const liens = Object.fromEntries([...liensTxt.matchAll(/^- (.+?) : (\S+)\s*$/gm)].map((m) => [m[1].trim().toLowerCase(), m[2]]));
  const blocs = [];
  for (const brut of corps.split("\n")) {
    const l = brut.trim();
    if (!l) continue;
    const prev = blocs[blocs.length - 1];
    if (blocs.length < 3) blocs.push({ t: "tete", l }); // nom, titre, contact
    else if (estTitre(l)) blocs.push({ t: "titre", l });
    else if (l.startsWith("- ")) blocs.push({ t: "puce", l: l.slice(2) });
    else if (prev && ["puce", "para"].includes(prev.t) && suite(l, prev.l)) prev.l += ` ${l}`;
    else if (/ [–—|] /.test(l) || (l.length < 40 && !/[.:;]$/.test(l))) blocs.push({ t: "gras", l });
    else blocs.push({ t: "para", l });
  }
  return { blocs, liens };
}

// Compétences écrites dans la rubrique « Compétences » du CV (« IA & LLM : RAG (…), Claude Code · ML / DL »).
export function competencesDuCV(texte) {
  const { blocs } = lireCV(texte);
  const i = blocs.findIndex((b) => b.t === "titre" && /COMP/.test(b.l.replace(/\s/g, "")));
  if (i < 0) return [];
  const out = [];
  for (const b of blocs.slice(i + 1)) {
    if (b.t === "titre") break;
    if (/^centres d/i.test(b.l)) continue;
    // « Libellé : a, b · Autre libellé : c » → a, b, c (les virgules entre parenthèses restent).
    for (const seg of b.l.split(/\s*·\s*(?![^()]*\))/)) {
      for (const x of seg.replace(/^[^:()]{2,40}\s:\s*/, "").split(/\s*,\s*(?![^()]*\))/)) {
        const c = x.trim();
        if (c && !out.some((o) => o.toLowerCase() === c.toLowerCase())) out.push(c);
      }
    }
  }
  return out;
}

function Contact({ l, liens }) {
  return l.split(" | ").map((x, i) => {
    const url = liens[x.trim().toLowerCase()] || (x.includes("@") ? `mailto:${x.trim()}` : null);
    return <span key={i}>{i > 0 && " | "}{url ? <a href={url} target="_blank" rel="noreferrer" className="text-[#0563C1] underline underline-offset-[2px]">{x}</a> : x}</span>;
  });
}
const AvecLibelle = ({ l }) => { const m = l.match(/^([^:]{2,40}) : (.*)$/); return m ? <><b>{m[1]}</b> : {m[2]}</> : l; };

export function CvLisible({ texte }) {
  const [tout, setTout] = useState(false);
  const { blocs, liens } = lireCV(texte);
  return (
    <div className="relative">
      <article className={`cv-feuille rounded-2xl border border-stone-200 bg-white text-black px-4 py-5 sm:px-8 sm:py-7 flex flex-col gap-1 overflow-hidden break-words ${tout ? "" : "max-h-[420px]"}`}>
        {blocs.map((b, i) => {
          if (b.t === "tete") return <p key={i} className={`m-0 text-center ${i === 0 ? "text-[1.9em] leading-tight" : i === 1 ? "text-[0.95em]" : "mb-1"}`}>{i === 2 ? <Contact l={b.l} liens={liens} /> : b.l}</p>;
          if (b.t === "titre") return <h3 key={i} className="m-0 mt-2 pb-0.5 border-b border-black font-normal text-[1.05em]">{b.l}</h3>;
          if (b.t === "gras") return <p key={i} className="m-0 mt-1 font-bold">{b.l}</p>;
          if (b.t === "puce") return <p key={i} className="m-0 pl-3 -indent-3">- {b.l}</p>;
          return <p key={i} className="m-0"><AvecLibelle l={b.l} /></p>;
        })}
      </article>
      {!tout && <div className="absolute inset-x-px bottom-px h-24 rounded-b-2xl bg-gradient-to-t from-white to-transparent pointer-events-none" />}
      <button onClick={() => setTout(!tout)} className="mt-2 text-sm font-semibold underline underline-offset-[3px]">{tout ? "Réduire" : "Voir tout le CV"}</button>
    </div>
  );
}

// ---------- postes visés : le brief du radar, modifiable d'un clic ----------
const PRIORITES = [
  ["titres_p1", "Priorité 1", "Cœur de cible"],
  ["titres_p2", "Priorité 2", "Très pertinents"],
  ["titres_p3", "Priorité 3", "Seulement avec une vraie part d'IA"],
];

export function Postes({ brief, onChange, onRetrier, rescore }) {
  const [nouveau, setNouveau] = useState("");
  const [ou, setOu] = useState("titres_p1");
  const [modifie, setModifie] = useState(false);
  const maj = (k, liste) => { onChange({ ...brief, [k]: liste }); setModifie(true); };
  function ajouter(e) {
    e.preventDefault();
    const t = nouveau.trim().toLowerCase();
    if (!t) return;
    const sans = Object.fromEntries(PRIORITES.map(([k]) => [k, (brief[k] ?? []).filter((x) => x !== t)]));
    onChange({ ...brief, ...sans, [ou]: [...sans[ou], t] });
    setModifie(true); setNouveau("");
  }
  return (
    <section className="carte p-5 sm:p-6 flex flex-col gap-5">
      <div>
        <h2 className="m-0 text-[19px] font-semibold tracking-[-0.02em]">Postes visés</h2>
        <p className="m-0 mt-0.5 text-sm text-stone-600">Les intitulés que le radar cherche et met devant. Touche × pour en retirer un.</p>
      </div>
      {PRIORITES.map(([k, titre, aide]) => (
        <Bloc key={k} titre={`${titre} · ${aide}`}>
          <div className="flex flex-wrap gap-1.5">
            {(brief[k] ?? []).map((x) => (
              <span key={x} className={`puce gap-1 pr-1 ${k === "titres_p1" ? "bg-ink text-white" : "bg-stone-100 text-stone-700"}`}>
                {x}
                <button onClick={() => maj(k, brief[k].filter((y) => y !== x))} aria-label={`Retirer ${x}`}
                  className="w-5 h-5 rounded-full grid place-items-center opacity-60 hover:opacity-100">×</button>
              </span>
            ))}
            {!(brief[k] ?? []).length && <span className="text-sm text-stone-500">Aucun</span>}
          </div>
        </Bloc>
      ))}
      <form onSubmit={ajouter} className="flex flex-col sm:flex-row gap-2">
        <input value={nouveau} onChange={(e) => setNouveau(e.target.value)} placeholder="Ajouter un poste (ex. forward deployed engineer)"
          className="zone py-2.5 flex-1 min-w-0" aria-label="Nouveau poste" />
        <div className="flex gap-2">
          <select value={ou} onChange={(e) => setOu(e.target.value)} className="zone py-2.5 w-auto" aria-label="Priorité">
            {PRIORITES.map(([k, t]) => <option key={k} value={k}>{t}</option>)}
          </select>
          <button className="btn-noir btn-sm px-5" disabled={!nouveau.trim()}>Ajouter</button>
        </div>
      </form>
      {(modifie || rescore) && (
        <div className="flex flex-wrap items-center gap-3">
          {modifie && <button onClick={() => { onRetrier(); setModifie(false); }} className="btn-gris btn-sm">Re-trier les offres avec ces postes</button>}
          {rescore && <span className="text-sm text-stone-600">{rescore}</span>}
        </div>
      )}
    </section>
  );
}

// ---------- compétences : celles du CV + celles que Hivan coche (je sais / à confirmer / je ne sais pas) ----------
const CYCLE = { "?": "oui", oui: "non", non: "?" };
const CASES = [
  ["oui", "Je sais aussi (pas écrit dans le CV)", "bg-white text-ink border border-ink"],
  ["?", "À confirmer", "bg-white text-stone-700 border border-dashed border-stone-400"],
  ["non", "Je ne sais pas", "bg-stone-100 text-stone-500 line-through"],
];

export function Competences({ cvText, competences, onChange }) {
  const [nouvelle, setNouvelle] = useState("");
  const duCV = competencesDuCV(cvText);
  const dansCV = (c) => duCV.some((x) => x.toLowerCase().includes(c.toLowerCase()));
  const autres = Object.entries(competences).filter(([c]) => !dansCV(c));
  function ajouter(e) {
    e.preventDefault();
    const c = nouvelle.trim();
    if (c) onChange({ ...competences, [c]: "oui" });
    setNouvelle("");
  }
  return (
    <section className="carte p-5 sm:p-6 flex flex-col gap-5">
      <div>
        <h2 className="m-0 text-[19px] font-semibold tracking-[-0.02em]">Mes compétences</h2>
        <p className="m-0 mt-0.5 text-sm text-stone-600">
          Claude s'en sert pour noter les offres, refaire ton CV et écrire tes lettres. Touche une compétence pour la changer de case :
          à confirmer → je sais → je ne sais pas.
        </p>
      </div>
      <Bloc titre={`Dans ton CV · ${duCV.length}`}>
        <div className="flex flex-wrap gap-1.5">{duCV.map((c) => <span key={c} className="puce bg-ink text-white">{c}</span>)}</div>
      </Bloc>
      {CASES.map(([v, titre, style]) => {
        const l = autres.filter(([, x]) => x === v).map(([c]) => c);
        if (!l.length && v !== "oui") return null;
        return (
          <Bloc key={v} titre={`${titre} · ${l.length}`}>
            <div className="flex flex-wrap gap-1.5">
              {l.map((c) => (
                <button key={c} onClick={() => onChange({ ...competences, [c]: CYCLE[v] })} className={`puce ${style}`}>{c}</button>
              ))}
              {!l.length && <span className="text-sm text-stone-500">Rien pour l'instant</span>}
            </div>
          </Bloc>
        );
      })}
      <form onSubmit={ajouter} className="flex gap-2">
        <input value={nouvelle} onChange={(e) => setNouvelle(e.target.value)} placeholder="Ajouter une compétence que tu as"
          className="zone py-2.5 flex-1 min-w-0" aria-label="Nouvelle compétence" />
        <button className="btn-noir btn-sm px-5" disabled={!nouvelle.trim()}>Ajouter</button>
      </form>
    </section>
  );
}

const REPONSES_EXEMPLE = `Téléphone : 06 …
Adresse : …, Paris
Disponibilité : …
Prétentions salariales : … k€ brut/an (CDI), … (VIE)
Autorisation de travail : nationalité …, pas besoin de visa dans l'UE
Permis B : oui / non
Mobilité : Île-de-France, Suisse, Luxembourg, Belgique…
Comment as-tu connu l'offre : site carrière / LinkedIn`;

export default function Profil({ onAller, onProfil, email }) {
  const [profil, setProfil] = useState(null);
  const [charge, setCharge] = useState(false);
  const [cv, setCv] = useState("");
  const [cvFichier, setCvFichier] = useState("");
  const [souhaits, setSouhaits] = useState("");
  const [souhaitsFichier, setSouhaitsFichier] = useState("");
  const [reponses, setReponses] = useState("");
  const [reponsesOk, setReponsesOk] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const [declenche, setDeclenche] = useState(null);
  const [rescore, setRescore] = useState("");
  const [err, setErr] = useState("");
  const attendu = useRef(false);

  useEffect(() => {
    chargerProfilComplet().then((p) => {
      setProfil(p);
      if (p && ["en_attente", "en_cours"].includes(p.profil_statut)) attendu.current = true;
      if (p) {
        setCv(p.cv_text || ""); setCvFichier(p.cv_fichier || "");
        setSouhaits(p.souhaits_text || ""); setSouhaitsFichier(p.souhaits_fichier || "");
        setReponses(p.reponses_text || "");
      }
    }).catch(() => setErr("Chargement du profil impossible.")).finally(() => setCharge(true));
  }, []);

  // Tant que Claude travaille, on relit le profil toutes les 5 s ; à la fin, le radar re-trie les offres.
  const statut = profil?.profil_statut;
  const enCours = statut === "en_attente" || statut === "en_cours";
  useEffect(() => {
    if (!enCours) return;
    const t = setInterval(async () => {
      const p = await chargerProfilComplet().catch(() => null);
      if (p) setProfil(p);
    }, 5000);
    return () => clearInterval(t);
  }, [enCours]);
  useEffect(() => {
    if (statut !== "a_jour" || !attendu.current) return;
    attendu.current = false;
    onProfil?.(profil);
    retrier();
  }, [statut]); // eslint-disable-line react-hooks/exhaustive-deps

  function retrier() {
    setRescore("Le radar re-trie les offres avec ta nouvelle recherche…");
    appelRadar("rescore").then((r) => {
      const x = r.rescore ?? {};
      const nv = x.nouvelles?.added ?? 0;
      setRescore(`Radar mis à jour : ${x.revues ?? 0} offres revues, ${x.reintegrees ?? 0} remises en jeu, ${x.exclues ?? 0} écartées${nv ? `, ${nv} nouvelles` : ""}. Les notes IA arrivent avec la tâche du matin.`);
    }).catch((e) => setRescore(`Re-tri du radar impossible : ${e.message}`));
  }
  // Postes et compétences : enregistrés à chaque clic (l'écran change tout de suite, l'erreur s'affiche si la base refuse).
  function sauver(patch, envoi) {
    setProfil((p) => ({ ...p, ...patch }));
    envoi().catch((e) => setErr(`Enregistrement impossible : ${e.message}`));
  }

  const change = !profil || cv !== (profil.cv_text || "") || souhaits !== (profil.souhaits_text || "");
  const pret = compterMots(cv) >= 40 && compterMots(souhaits) >= 5;

  async function lancer() {
    setErr(""); setEnvoi(true); setRescore(""); setDeclenche(null);
    try {
      const p = await enregistrerProfil({ cv_text: cv.trim(), souhaits_text: souhaits.trim(), cv_fichier: cvFichier, souhaits_fichier: souhaitsFichier });
      setProfil(p); attendu.current = true; onProfil?.(p);
      setDeclenche(await declencherProfil());
    } catch (e) { setErr(`Enregistrement impossible : ${e.message}`); }
    finally { setEnvoi(false); }
  }

  const premiereFois = charge && !profil?.souhaits_text;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="m-0 text-[32px] sm:text-[48px] font-semibold tracking-[-0.04em] leading-[1.02]">Mon profil</h1>
        <p className="mt-3 mb-0 text-[15px] text-stone-600 max-w-2xl">
          Deux documents suffisent : ton CV et ce que tu cherches. Claude en tire ta recherche, calée sur ton vrai niveau, et le radar trie les offres pour toi.
        </p>
      </div>

      {premiereFois && <ol className="m-0 p-0 list-none grid grid-cols-2 lg:grid-cols-4 gap-2">
        {ETAPES.map(([n, t, d]) => (
          <li key={n} className="rounded-2xl bg-white/60 px-4 py-3">
            <span className="text-[12px] font-bold text-stone-500 tabular-nums">0{n}</span>
            <p className="m-0 text-[14.5px] font-semibold">{t}</p>
            <p className="m-0 text-[12.5px] text-stone-500">{d}</p>
          </li>
        ))}
      </ol>}

      {err && <div role="alert" className="px-4 py-3.5 rounded-xl bg-red-50 text-red-800 text-sm">{err}</div>}

      {statut === "a_jour" && profil?.profil_synthese && <Synthese profil={profil} onAller={onAller} />}

      {profil?.brief && !premiereFois && (
        <Postes brief={profil.brief} rescore={rescore} onRetrier={retrier}
          onChange={(brief) => sauver({ brief }, () => enregistrerBrief(brief))} />
      )}
      {profil && !premiereFois && (
        <Competences cvText={profil.cv_text || ""} competences={profil.competences || {}}
          onChange={(competences) => sauver({ competences }, () => enregistrerCompetences(competences))} />
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-start">
        <Document numero="1" titre="Ton CV" aide="Ton CV de base, celui que Claude adaptera ensuite à chaque offre."
          texte={cv} setTexte={setCv} fichier={cvFichier} setFichier={setCvFichier} placeholder="Colle ton CV ici…"
          apercu={<CvLisible texte={cv} />} />
        <Document numero="2" titre="Ce que tu cherches" aide="Postes, lieux, contrat, secteurs, salaire, ce que tu ne veux pas. En vrac, ça marche."
          texte={souhaits} setTexte={setSouhaits} fichier={souhaitsFichier} setFichier={setSouhaitsFichier}
          placeholder={EXEMPLE} ouvertParDefaut={premiereFois} />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button onClick={lancer} disabled={!pret || envoi || enCours || (!change && statut === "a_jour")} className="btn-noir px-6">
          {envoi ? "Envoi…" : enCours ? "Claude travaille…" : statut === "a_jour" && !change ? "Recherche à jour" : premiereFois ? "Lancer la recherche" : "Refaire ma recherche avec Claude"}
        </button>
        {!pret && charge && <span className="text-sm text-stone-600">Ajoute ton CV et quelques lignes sur ce que tu cherches.</span>}
        {pret && change && statut === "a_jour" && profil?.souhaits_text && <span className="text-sm text-stone-600">Documents modifiés : relance pour mettre la recherche à jour.</span>}
      </div>

      {enCours && (
        <section className="carte p-5 sm:p-6 flex items-start gap-4" aria-live="polite">
          <span className="relative mt-1 shrink-0 w-3 h-3">
            <span className="absolute inset-0 rounded-full bg-ink animate-ping opacity-40" />
            <span className="absolute inset-0 rounded-full bg-ink" />
          </span>
          <div className="min-w-0">
            <p className="m-0 text-[16px] font-semibold">
              {statut === "en_cours" ? "Claude lit tes deux documents et cale la recherche…" : "Demande envoyée à Claude"}
            </p>
            <p className="m-0 mt-1 text-sm text-stone-600">
              {declenche && declenche.declenche === false
                ? "Lancement automatique pas encore branché : la demande est enregistrée et sera traitée par la tâche du matin (6h52)."
                : "Ça prend en général 1 à 2 minutes. Tu peux changer d'onglet, la page se met à jour toute seule."}
            </p>
            {profil?.profil_session_url && (
              <a href={profil.profil_session_url} target="_blank" rel="noreferrer" className="inline-block mt-2 text-sm font-semibold underline underline-offset-[3px]">Suivre Claude en direct</a>
            )}
          </div>
        </section>
      )}

      {statut === "erreur" && (
        <section className="carte p-5 flex flex-wrap items-center justify-between gap-3">
          <p className="m-0 text-sm text-red-800">Claude n'a pas pu finir : {profil.profil_erreur || "erreur inconnue"}</p>
          <button onClick={lancer} className="btn-gris btn-sm">Relancer</button>
        </section>
      )}

      {profil && (
        <section className="carte p-5 sm:p-6 flex flex-col gap-3">
          <div>
            <p className="m-0 text-[16px] font-semibold">Pour postuler à ta place</p>
            <p className="m-0 mt-1 text-sm text-stone-600">Les réponses que Claude reprend dans les formulaires (« Postuler pour moi »). S'il manque une réponse, il te la demande.</p>
          </div>
          <textarea value={reponses} onChange={(e) => { setReponses(e.target.value); setReponsesOk(""); }} rows={8} className="zone" placeholder={REPONSES_EXEMPLE} />
          <div className="flex items-center gap-3">
            <button disabled={reponses === (profil.reponses_text || "")} className="btn-noir btn-sm px-5"
              onClick={async () => {
                try { await enregistrerReponses(reponses.trim()); setProfil({ ...profil, reponses_text: reponses.trim() }); setReponsesOk("Enregistré ✓"); }
                catch (e) { setReponsesOk(`Enregistrement impossible : ${e.message}`); }
              }}>Enregistrer</button>
            {reponsesOk && <span className="text-sm text-stone-600">{reponsesOk}</span>}
          </div>
        </section>
      )}

      {email && <MonCompte email={email} />}
    </div>
  );
}
