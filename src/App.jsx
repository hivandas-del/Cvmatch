import { useState, useEffect, useRef } from "react";
import {
  supabase, inscription, connexion, deconnexion, motDePasseOublie, nouveauMotDePasse,
  chargerCandidatures, ajouterCandidature, majCandidature, supprimerCandidature, chargerProfil,
  creerAdaptation, chargerAdaptations, chargerAdaptation, declencherAdaptation, relancerAdaptation, supprimerAdaptation,
  creerAnalyse, chargerAnalyses, chargerAnalyse, declencherAnalyse, relancerAnalyse, supprimerAnalyse,
} from "./supabase";
import { AttenteAnalyse, ErreurAnalyse, ListeAnalyses } from "./Analyse";
import Radar, { scoreOf } from "./Radar";
import Refonte from "./Refonte";
import Profil from "./Profil";
import Direct from "./Direct";
import DetailCandidature from "./DetailCandidature";
import { ChampMotDePasse, messageErreur } from "./Compte";
import { tonScore, initiales } from "./ui";
import { comprendre } from "./assistant";
import { bilan } from "./bilan";

const STATUTS = ["À postuler", "Envoyée", "Relancée", "Entretien", "Refusée", "Offre"];
const CONTRATS = ["CDI", "VIE", "Graduate Program", "Stage", "Alternance", "CDD"];
const statutColor = {
  "À postuler": "bg-stone-100 text-stone-700", Envoyée: "bg-blue-50 text-blue-800",
  Relancée: "bg-amber-50 text-amber-800", Entretien: "bg-ink text-white",
  Refusée: "bg-red-50 text-red-800", Offre: "bg-green-50 text-green-800",
};
const joursDepuis = (d) => Math.floor((Date.now() - new Date(d)) / 86400000);
const compterMots = (t) => (t.trim() ? t.trim().split(/\s+/).length : 0);

// ---------- icônes (trait) ----------
const Ico = ({ d, size = 20, children }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {d ? <path d={d} /> : children}
  </svg>
);
export const IcoFleche = (p) => <Ico {...p} d="M5 12h14M13 6l6 6-6 6" />;
const IcoProfil = (p) => <Ico {...p}><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></Ico>;
const IcoOffres = (p) => <Ico {...p}><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="4" /></Ico>;
const IcoCV = (p) => <Ico {...p}><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" /><path d="M14 3v6h6M8 13h8M8 17h5" /></Ico>;
const IcoParler = (p) => <Ico {...p}><path d="M21 12a8 8 0 0 1-11.8 7L4 20.5l1.5-4.6A8 8 0 1 1 21 12z" /><path d="M8.5 12h.01M12 12h.01M15.5 12h.01" strokeWidth="3" /></Ico>;
const IcoMicro = (p) => <Ico {...p}><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></Ico>;
const IcoSuivi = (p) => <Ico {...p}><path d="M9 11l3 3 8-8" /><path d="M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9" /></Ico>;

// ---------- logo (piste Radar) ----------
const LogoRadar = ({ size = 18, fond = "#F5F5F4" }) => (
  <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true" className="shrink-0">
    <circle cx="50" cy="50" r="38" fill="none" stroke="currentColor" strokeWidth="10" />
    <circle cx="50" cy="50" r="18" fill="none" stroke="currentColor" strokeWidth="10" />
    <circle cx="76.9" cy="23.1" r="11" fill="currentColor" stroke={fond} strokeWidth="7" />
  </svg>
);
const Logo = ({ fond }) => (
  <span className="inline-flex items-center gap-2 text-[13px] font-bold tracking-[0.08em] uppercase">
    <LogoRadar fond={fond} />CVMatch
  </span>
);

function Gauge({ score }) {
  const t = tonScore(score);
  const r = 52, c = 2 * Math.PI * r, off = c - (score / 100) * c;
  return (
    <div className="relative w-32 h-32 shrink-0">
      <svg className="w-32 h-32 -rotate-90" viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="60" cy="60" r={r} fill="none" stroke="#F5F5F4" strokeWidth="10" />
        <circle cx="60" cy="60" r={r} fill="none" stroke={t.trait} strokeWidth="10"
          strokeDasharray={c} strokeDashoffset={off} strokeLinecap="round" style={{ transition: "stroke-dashoffset .8s ease" }} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-4xl font-semibold tabular-nums tracking-tight" style={{ color: t.fg }}>{score}</span>
        <span className="text-xs font-semibold" style={{ color: t.fg }}>{t.label}</span>
      </div>
    </div>
  );
}

// ---------- présentation (moitié gauche de la connexion) ----------
// Panneau noir : promesse, aperçu du radar (offres notées) et les 3 étapes du service.
function Presentation() {
  const apercu = [
    { s: 91, t: "Data Analyst", b: "Banque · Paris" },
    { s: 78, t: "Consultant·e IA", b: "Conseil · Genève" },
    { s: 54, t: "Chef·fe de projet data", b: "Assurance · Lyon" },
  ];
  const etapes = [
    ["Le radar", "Les offres de dizaines de sites, rassemblées chaque matin."],
    ["La note", "Chaque offre lue et notée sur 100 selon ton CV."],
    ["Le CV", "Adapté à l'offre en un clic, prêt à envoyer."],
  ];
  return (
    <section className="relative overflow-hidden rounded-[22px] bg-ink text-white p-6 sm:p-10 lg:p-12 flex flex-col gap-8 lg:justify-between lg:min-h-[calc(100vh-48px)]">
      <svg viewBox="0 0 400 400" aria-hidden="true" className="pointer-events-none absolute -right-40 -top-40 w-[560px] h-[560px] text-white opacity-[0.07]">
        {[60, 110, 160, 200].map((r) => <circle key={r} cx="200" cy="200" r={r} fill="none" stroke="currentColor" strokeWidth="1.5" />)}
      </svg>
      <span className="relative"><Logo fond="#0A0A0A" /></span>
      <div className="relative flex flex-col gap-5 lg:gap-6">
        <h1 className="m-0 text-[34px] sm:text-[52px] lg:text-[60px] font-semibold tracking-[-0.045em] leading-[0.98]">Le bon poste.<br /><span className="text-stone-400">Sans chercher.</span></h1>
        <p className="m-0 text-[15px] sm:text-[17px] text-stone-300 leading-relaxed max-w-md">
          CVMatch trie les offres d'emploi pour toi, les note selon ton CV et t'aide à postuler. Tu ne lis que celles qui valent le coup.
        </p>
        <div className="hidden sm:block max-w-md rounded-2xl bg-white text-ink p-2 shadow-2xl">
          <div className="flex items-center justify-between px-3 pt-2 pb-2.5 text-[12px] font-bold uppercase tracking-[0.08em] text-stone-500">
            <span>Ce matin</span><span className="tabular-nums">3 nouvelles offres</span>
          </div>
          {apercu.map((e) => {
            const t = tonScore(e.s);
            return (
              <div key={e.t} className="flex items-center gap-3 rounded-xl px-3 py-2.5 odd:bg-stone-100">
                <span className="w-10 h-10 shrink-0 rounded-lg grid place-items-center text-[15px] font-bold tabular-nums" style={{ background: t.bg, color: t.fg }}>{e.s}</span>
                <div className="min-w-0">
                  <div className="text-[14.5px] font-semibold truncate">{e.t}</div>
                  <div className="text-[12.5px] text-stone-500 truncate">{e.b}</div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <ol className="relative hidden sm:grid grid-cols-3 gap-5 m-0 p-0 list-none border-t border-white/15 pt-6">
        {etapes.map(([t, d], i) => (
          <li key={t} className="min-w-0">
            <span className="text-[12px] font-bold text-stone-500 tabular-nums">0{i + 1}</span>
            <p className="m-0 mt-1 text-[15px] font-semibold">{t}</p>
            <p className="m-0 mt-1 text-[13px] text-stone-400 leading-snug">{d}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

// ---------- connexion / inscription / mot de passe oublié ----------
function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mode, setMode] = useState("connexion"); // connexion | inscription | oubli
  const [err, setErr] = useState("");
  const [info, setInfo] = useState("");
  const [loading, setLoading] = useState(false);

  const changer = (m) => { setMode(m); setErr(""); setInfo(""); };
  const go = async (e) => {
    e?.preventDefault();
    setErr(""); setInfo(""); setLoading(true);
    try {
      if (mode === "connexion") {
        const { error } = await connexion(email, password);
        if (error) setErr(messageErreur(error));
      } else if (mode === "inscription") {
        const { data, error } = await inscription(email, password);
        if (error) setErr(messageErreur(error));
        // Email déjà utilisé : Supabase renvoie un faux utilisateur sans identité, sans erreur.
        else if (data.user && (data.user.identities ?? []).length === 0) { setErr("Un compte existe déjà avec cet email : connecte-toi, ou utilise « Mot de passe oublié »."); setMode("connexion"); }
        else if (!data.session) setInfo("Compte créé ! Clique sur le lien reçu par mail pour l'activer, puis reviens ici.");
      } else {
        const { error } = await motDePasseOublie(email);
        if (error) setErr(messageErreur(error));
        else setInfo("Si un compte existe, un mail vient de partir. Ouvre le lien sur cet appareil pour choisir un nouveau mot de passe.");
      }
    } finally { setLoading(false); }
  };

  const titres = {
    connexion: ["Content de te revoir", "Tes nouvelles offres t'attendent."],
    inscription: ["Crée ton compte", "Reçois chaque matin les offres faites pour toi."],
    oubli: ["Mot de passe oublié", "Entre ton email : tu recevras un lien pour en choisir un nouveau."],
  }[mode];
  const pret = email && (mode === "oubli" || password);

  return (
    <div className="min-h-screen bg-stone-100 p-4 sm:p-6 lg:grid lg:grid-cols-2 lg:gap-6">
      <Presentation />
      <section className="flex items-center justify-center py-8 lg:py-0">
        <form onSubmit={go} className="w-full max-w-[400px] flex flex-col gap-6">
          {mode !== "oubli" && (
            <div role="tablist" aria-label="Connexion ou inscription" className="grid grid-cols-2 p-1 rounded-2xl bg-stone-200">
              {[["connexion", "Connexion"], ["inscription", "Inscription"]].map(([id, label]) => (
                <button key={id} type="button" role="tab" aria-selected={mode === id} onClick={() => changer(id)}
                  className={`h-11 rounded-xl text-[15px] font-semibold transition ${mode === id ? "bg-white text-ink shadow-sm" : "text-stone-600 hover:text-ink"}`}>{label}</button>
              ))}
            </div>
          )}
          <div>
            <h2 className="m-0 text-[28px] sm:text-[30px] font-semibold tracking-[-0.03em]">{titres[0]}</h2>
            <p className="mt-2 mb-0 text-[15px] text-stone-600">{titres[1]}</p>
          </div>
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="email" className="etiquette">Email</label>
              <input id="email" value={email} onChange={(e) => setEmail(e.target.value)} type="email" autoComplete="email" placeholder="ton@email.com" className="champ" />
            </div>
            {mode !== "oubli" && (
              <div className="flex flex-col gap-1.5">
                <div className="flex justify-between items-baseline">
                  <label htmlFor="pwd" className="etiquette">Mot de passe</label>
                  {mode === "connexion" && <button type="button" onClick={() => changer("oubli")} className="text-[13.5px] underline underline-offset-[3px] hover:text-stone-600">Mot de passe oublié ?</button>}
                </div>
                <ChampMotDePasse id="pwd" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={mode === "inscription" ? "6 caractères minimum" : ""}
                  autoComplete={mode === "connexion" ? "current-password" : "new-password"} />
              </div>
            )}
          </div>
          {err && <p role="alert" className="m-0 text-sm rounded-xl p-3.5 bg-red-50 text-red-800">{err}</p>}
          {info && <p role="status" className="m-0 text-sm rounded-xl p-3.5 bg-green-50 text-green-800">{info}</p>}
          <button type="submit" disabled={!pret || loading} className="btn-noir h-[54px] text-base rounded-2xl">
            {loading ? "…" : { connexion: "Se connecter", inscription: "Créer mon compte", oubli: "Recevoir le lien" }[mode]}
            {!loading && <IcoFleche size={18} />}
          </button>
          {mode === "oubli"
            ? <button type="button" onClick={() => changer("connexion")} className="text-sm text-stone-600 hover:text-ink">← Revenir à la connexion</button>
            : <p className="m-0 text-center text-[13px] text-stone-600">Tes données restent privées · synchronisées sur ordi et téléphone</p>}
        </form>
      </section>
    </div>
  );
}

// ---------- après le lien « mot de passe oublié » ----------
function NouveauMotDePasse({ onFini }) {
  const [pwd, setPwd] = useState("");
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);
  const valider = async (e) => {
    e.preventDefault();
    setErr(""); setLoading(true);
    const { error } = await nouveauMotDePasse(pwd);
    setLoading(false);
    if (error) setErr(messageErreur(error)); else onFini();
  };
  return (
    <div className="min-h-screen bg-stone-100 flex items-center justify-center p-4">
      <form onSubmit={valider} className="carte w-full max-w-[420px] p-6 sm:p-8 flex flex-col gap-5">
        <Logo fond="#FFFFFF" />
        <div>
          <h1 className="m-0 text-[28px] font-semibold tracking-[-0.03em]">Nouveau mot de passe</h1>
          <p className="mt-2 mb-0 text-[15px] text-stone-600">Choisis-en un nouveau (6 caractères minimum).</p>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="npwd" className="etiquette">Nouveau mot de passe</label>
          <ChampMotDePasse id="npwd" value={pwd} onChange={(e) => setPwd(e.target.value)} autoComplete="new-password" />
        </div>
        {err && <p role="alert" className="m-0 text-sm rounded-xl p-3.5 bg-red-50 text-red-800">{err}</p>}
        <button type="submit" disabled={pwd.length < 6 || loading} className="btn-noir h-[54px] text-base rounded-2xl">{loading ? "…" : "Enregistrer"}</button>
      </form>
    </div>
  );
}

export default function App() {
  const [session, setSession] = useState(null);
  const [pret, setPret] = useState(false);
  const [recup, setRecup] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setPret(true); });
    const { data: sub } = supabase.auth.onAuthStateChange((e, s) => {
      setSession(s);
      if (e === "PASSWORD_RECOVERY") setRecup(true);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  if (!pret) return <div className="min-h-screen bg-stone-100" />;
  if (recup && session) return <NouveauMotDePasse onFini={() => setRecup(false)} />;
  if (!session) return <Login />;
  return <Dashboard userId={session.user.id} email={session.user.email} />;
}

// ---------- vide / chargement ----------
const Vide = ({ children }) => (
  <div className="carte p-10 text-center text-[15px] text-stone-600">{children}</div>
);

// « ?imprimer=<id> » : la page ne montre que ce CV adapté, au format A4, pour scripts/cv-pdf.mjs (commande /postuler).
const IMPRIMER = new URLSearchParams(window.location.search).get("imprimer");

// ---------- assistant : « les offres avec Power BI en Suisse » → filtres de l'onglet Offres ----------
const Reconnaissance = typeof window !== "undefined" && (window.SpeechRecognition || window.webkitSpeechRecognition);
const EXEMPLES = ["Offres avec Claude Code", "Power BI en Suisse", "75+ cette semaine", "Mes likées", "Tout effacer"];
function Assistant({ messages, onEnvoyer, onFermer }) {
  const [texte, setTexte] = useState("");
  const [ecoute, setEcoute] = useState(false);
  const bas = useRef(null);
  useEffect(() => { bas.current?.scrollIntoView({ block: "end" }); }, [messages]);
  useEffect(() => {
    const k = (e) => e.key === "Escape" && onFermer();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onFermer]);
  const envoyer = (t) => { if (t.trim()) onEnvoyer(t.trim()); setTexte(""); };
  function ecouter() {
    const rec = new Reconnaissance();
    rec.lang = "fr-FR";
    rec.onresult = (e) => envoyer(e.results[0][0].transcript);
    rec.onend = () => setEcoute(false);
    setEcoute(true);
    rec.start();
  }
  return (
    <div role="dialog" aria-label="Assistant" className="no-print fixed z-40 inset-x-3 bottom-[calc(88px+env(safe-area-inset-bottom))] md:inset-x-auto md:right-6 md:bottom-24 md:w-[400px] max-h-[62dvh] carte shadow-2xl shadow-black/20 flex flex-col overflow-hidden">
      <div className="flex items-center gap-2 px-4 h-14 border-b border-stone-100 shrink-0">
        <p className="m-0 font-semibold flex-1">Assistant</p>
        <button type="button" onClick={onFermer} aria-label="Fermer l'assistant" className="w-9 h-9 rounded-lg text-stone-500 hover:text-ink hover:bg-stone-100">✕</button>
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto p-4 flex flex-col gap-2.5">
        {messages.map((m, i) => (
          <p key={i} className={`m-0 max-w-[85%] px-3.5 py-2.5 rounded-2xl text-[14px] leading-relaxed ${m.moi ? "self-end bg-ink text-white" : "self-start bg-stone-100 text-ink"}`}>{m.texte}</p>
        ))}
        {messages.length < 2 && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {EXEMPLES.map((x) => <button key={x} type="button" onClick={() => envoyer(x)} className="h-9 px-3 rounded-full bg-white border border-stone-200 text-[13px] font-medium hover:border-ink">{x}</button>)}
          </div>
        )}
        <div ref={bas} />
      </div>
      <form onSubmit={(e) => { e.preventDefault(); envoyer(texte); }} className="p-2.5 border-t border-stone-100 flex gap-2 shrink-0">
        <input value={texte} onChange={(e) => setTexte(e.target.value)} autoFocus aria-label="Ta demande" placeholder="Ex. offres avec Power BI en CDI"
          className="champ h-11 text-[15px] flex-1 min-w-0" />
        {Reconnaissance && (
          <button type="button" onClick={ecouter} disabled={ecoute} aria-label="Dicter" title="Dicter ta demande"
            className={`w-11 h-11 shrink-0 rounded-xl flex items-center justify-center ${ecoute ? "bg-ink text-white animate-pulse" : "bg-stone-100 text-ink hover:bg-stone-200"}`}><IcoMicro size={19} /></button>
        )}
        <button type="submit" disabled={!texte.trim()} aria-label="Envoyer" className="w-11 h-11 shrink-0 rounded-xl bg-ink text-white flex items-center justify-center disabled:opacity-40"><IcoFleche size={19} /></button>
      </form>
    </div>
  );
}

// ---------- Suivi : ce qui donne des réponses ----------
function Bilan({ candidatures }) {
  const b = bilan(candidatures);
  if (!b.total.envoyees) return null;
  const pct = (n, sur) => `${Math.round((n / sur) * 100)} %`;
  return (
    <details className="carte p-5">
      <summary className="cursor-pointer text-[15px] font-semibold">
        Ce qui marche <span className="font-normal text-stone-600">· {b.total.reponses} réponse{b.total.reponses > 1 ? "s" : ""} sur {b.total.envoyees} envoyée{b.total.envoyees > 1 ? "s" : ""} ({pct(b.total.reponses, b.total.envoyees)})</span>
      </summary>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-10 gap-y-6 pt-5">
        {[["Par site", b.sites], ["Par note", b.notes]].map(([titre, lignes]) => (
          <table key={titre} className="w-full text-sm self-start">
            <thead><tr className="text-right text-[12px] font-semibold text-stone-500">
              <th className="text-left py-2">{titre}</th><th className="pl-3">Envoyées</th><th className="pl-3">Réponses</th><th className="pl-3">Entretiens</th>
            </tr></thead>
            <tbody>{lignes.map((l) => (
              <tr key={l.nom} className="border-t border-stone-100 text-right tabular-nums">
                <td className="text-left py-2 font-medium break-words">{l.nom}</td><td>{l.envoyees}</td>
                <td>{l.reponses} <span className="text-stone-500">({pct(l.reponses, l.envoyees)})</span></td><td>{l.entretiens}</td>
              </tr>
            ))}</tbody>
          </table>
        ))}
      </div>
      <p className="mt-4 mb-0 text-[12.5px] text-stone-500">Un refus compte comme une réponse. Avec moins de 10 candidatures sur une ligne, le pourcentage ne veut pas dire grand-chose.</p>
    </details>
  );
}

function Dashboard({ userId, email }) {
  const [tab, setTab] = useState(IMPRIMER ? "refonte" : "radar");
  const [menu, setMenu] = useState(false);
  const [cv, setCv] = useState("");
  const [cvNom, setCvNom] = useState("");
  const [cvManuel, setCvManuel] = useState(false);
  const [cvLoading, setCvLoading] = useState(false);
  const cvFileRef = useRef(null);
  const [annonce, setAnnonce] = useState("");
  const [entreprise, setEntreprise] = useState("");
  const [poste, setPoste] = useState("");
  const [contrat, setContrat] = useState("CDI");

  const [analyses, setAnalyses] = useState([]);
  const [analyseId, setAnalyseId] = useState(null);
  const [offreAnalyse, setOffreAnalyse] = useState(null); // offre du radar en cours d'analyse (même note que le radar)
  const [adaptations, setAdaptations] = useState([]);
  const [courante, setCourante] = useState(IMPRIMER);
  const [raisons, setRaisons] = useState({});
  const [adaptChargement, setAdaptChargement] = useState(true);
  const [loading, setLoading] = useState("");
  const [err, setErr] = useState("");
  const [copie, setCopie] = useState("");

  const [candidatures, setCandidatures] = useState([]);
  const [detail, setDetail] = useState(null); // candidature ouverte en détail dans le Suivi
  const [direct, setDirect] = useState(null); // candidature suivie en direct (« Postuler pour moi »)
  const [assistant, setAssistant] = useState(false);
  const [commande, setCommande] = useState(null); // dernière demande comprise, appliquée par l'onglet Offres
  const [bulles, setBulles] = useState([{ texte: "Dis-moi ce que tu cherches : un outil, un pays, un contrat, une note… Je filtre les offres pour toi." }]);
  const [fContrat, setFContrat] = useState("Tous");
  const [fStatut, setFStatut] = useState("Tous");

  useEffect(() => { chargerCandidatures().then(setCandidatures).catch(() => setErr("Chargement impossible.")); }, []);
  // Le CV du profil sert de CV par défaut partout (Analyse, Adapter mon CV) ; sans profil, on commence par là.
  useEffect(() => {
    chargerProfil().then((p) => {
      if (p?.cv_text) { setCv((c) => c || p.cv_text); setCvNom((n) => n || "CV de ton profil"); }
      else setTab((t) => (t === "radar" ? "profil" : t));
    }).catch(() => {});
  }, []);
  const majProfil = (p) => { if (p?.cv_text) { setCv(p.cv_text); setCvNom(p.cv_fichier || "CV de ton profil"); } };
  useEffect(() => {
    chargerAdaptations()
      .then(async (l) => (IMPRIMER && !l.some((a) => a.id === IMPRIMER) ? [await chargerAdaptation(IMPRIMER), ...l] : l))
      .then(setAdaptations).catch(() => {}).finally(() => setAdaptChargement(false));
  }, []);

  // Tant qu'une adaptation tourne, on relit sa ligne toutes les 4 s (la tâche Claude écrit le résultat en base).
  const enCours = adaptations.filter((a) => a.statut === "en_attente" || a.statut === "en_cours").map((a) => a.id).join(",");
  useEffect(() => {
    if (!enCours) return;
    const t = setInterval(async () => {
      const maj = await Promise.all(enCours.split(",").map((id) => chargerAdaptation(id).catch(() => null)));
      setAdaptations((l) => l.map((a) => maj.find((m) => m?.id === a.id) || a));
    }, 4000);
    return () => clearInterval(t);
  }, [enCours]);

  // Analyses : on garde les dernières (le résultat reste après un rechargement) et on relit celles qui tournent.
  useEffect(() => {
    chargerAnalyses().then((l) => { setAnalyses(l); setAnalyseId((c) => c || l[0]?.id || null); }).catch(() => {});
  }, []);
  const analysesEnCours = analyses.filter((a) => a.statut === "en_attente" || a.statut === "en_cours").map((a) => a.id).join(",");
  useEffect(() => {
    if (!analysesEnCours) return;
    const t = setInterval(async () => {
      const maj = await Promise.all(analysesEnCours.split(",").map((id) => chargerAnalyse(id).catch(() => null)));
      setAnalyses((l) => l.map((a) => maj.find((m) => m?.id === a.id) || a));
    }, 3000);
    return () => clearInterval(t);
  }, [analysesEnCours]);
  const ficheAnalyse = analyses.find((a) => a.id === analyseId) || null;
  const analyse = ficheAnalyse?.statut === "pret" ? ficheAnalyse.resultat : null;

  const aller = (t) => { setTab(t); setMenu(false); setErr(""); window.scrollTo({ top: 0 }); };
  // Menu compte : se ferme au clic à côté ou avec Échap.
  const menuRef = useRef(null);
  useEffect(() => {
    if (!menu) return;
    const clic = (e) => { if (!menuRef.current?.contains(e.target)) setMenu(false); };
    const esc = (e) => { if (e.key === "Escape") setMenu(false); };
    document.addEventListener("pointerdown", clic);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", clic); document.removeEventListener("keydown", esc); };
  }, [menu]);
  const copier = (txt, id) => { navigator.clipboard.writeText(txt); setCopie(id); setTimeout(() => setCopie(""), 1500); };

  async function choisirCV(e) {
    const f = e.target.files[0];
    if (!f) return;
    setErr(""); setCvLoading(true);
    try {
      const { extraireTexte } = await import("./extract"); // lecteurs PDF/Word : lourds, chargés au besoin
      const txt = await extraireTexte(f);
      if (!txt) { setErr("CV illisible (peut-être scanné en image). Colle le texte à la main."); setCvManuel(true); }
      else { setCv(txt); setCvNom(f.name); }
    } catch (e2) { setErr(String(e2.message || e2)); }
    finally { setCvLoading(false); }
  }

  // ---------- Analyser la compatibilité : file d'attente + tâche Claude (abonnement, pas de clé API) ----------
  async function declencherA(id) {
    const r = await declencherAnalyse(id);
    setRaisons((m) => ({ ...m, [id]: r.declenche ? "ok" : r.raison }));
    if (r.session_url) setAnalyses((l) => l.map((a) => (a.id === id ? { ...a, session_url: r.session_url } : a)));
  }
  async function lancerAnalyse() {
    setErr(""); setLoading("analyse");
    try {
      const a = await creerAnalyse({
        offer_id: offreAnalyse, entreprise: entreprise || null, poste: poste || null, annonce, cv_text: cv,
      });
      setAnalyses((l) => [a, ...l]);
      setAnalyseId(a.id);
      await declencherA(a.id);
    } catch { setErr("Impossible d'enregistrer la demande d'analyse."); }
    finally { setLoading(""); }
  }
  async function relancerA(id) {
    setAnalyses((l) => l.map((a) => (a.id === id ? { ...a, statut: "en_attente", erreur: null, created_at: new Date().toISOString() } : a)));
    try { await relancerAnalyse(id); await declencherA(id); } catch { setErr("Relance impossible."); }
  }
  async function supprimerA(id) {
    const reste = analyses.filter((a) => a.id !== id);
    setAnalyses(reste);
    if (analyseId === id) setAnalyseId(reste[0]?.id || null);
    try { await supprimerAnalyse(id); } catch { setErr("Suppression impossible."); }
  }

  // ---------- Adapter mon CV : file d'attente + tâche Claude (abonnement) ----------
  async function declencher(id) {
    const r = await declencherAdaptation(id);
    setRaisons((m) => ({ ...m, [id]: r.declenche ? "ok" : r.raison }));
    if (r.session_url) setAdaptations((l) => l.map((a) => (a.id === id ? { ...a, session_url: r.session_url } : a)));
  }
  async function adapter({ offer_id = null, entreprise: ent, poste: pos, annonce: ann, cvTexte, ouvrir = true, lancer = true }) {
    setErr("");
    let texteCV = cvTexte || cv;
    if (!texteCV) {
      const p = await chargerProfil().catch(() => null);
      texteCV = p?.cv_text || "";
      if (texteCV) { setCv(texteCV); setCvNom("CV de ton profil"); }
    }
    if (!texteCV) { setErr("Ajoute d'abord ton CV dans Mon profil (icône en haut à droite)."); aller("profil"); return; }
    if (!ann?.trim()) { setErr("L'annonce est vide : colle-la dans Mon CV → Analyser une annonce."); aller("analyse"); return; }
    try {
      const a = await creerAdaptation({ offer_id, entreprise: ent || null, poste: pos || null, annonce: ann, cv_text: texteCV });
      setAdaptations((l) => [a, ...l]);
      setCourante(a.id);
      if (ouvrir) aller("refonte");
      if (lancer) await declencher(a.id); // en lot : un seul lancement à la fin, CV MATCH enchaîne les demandes
      return a;
    } catch { setErr("Impossible d'enregistrer la demande d'adaptation."); }
  }
  const lancerRefonte = () => adapter({ entreprise, poste, annonce });
  async function relancer(id) {
    setAdaptations((l) => l.map((a) => (a.id === id ? { ...a, statut: "en_attente", erreur: null, created_at: new Date().toISOString() } : a)));
    try { await relancerAdaptation(id); await declencher(id); } catch { setErr("Relance impossible."); }
  }
  async function supprimerAdapt(id) {
    setAdaptations((l) => l.filter((a) => a.id !== id));
    if (courante === id) setCourante(null);
    try { await supprimerAdaptation(id); } catch { setErr("Suppression impossible."); }
  }

  // Le message LinkedIn est écrit par la tâche « CV MATCH » avec l'analyse (pas de clé API).
  const message = analyse?.message || null;

  async function inserer(obj) {
    const ligne = await ajouterCandidature({ ...obj, user_id: userId });
    setCandidatures((c) => [ligne, ...c]);
    return ligne;
  }

  // ---------- passerelles depuis le radar ----------
  const contratDe = (c) => (CONTRATS.includes(c) ? c : "CDI");
  const annonceDe = (o) => [o.title, [o.company, o.location].filter(Boolean).join(" — "), "", o.description || ""].join("\n");
  const suivreDepuisRadar = (r, statut = "À postuler", extra = {}) => {
    const o = r.job_offers ?? {};
    return inserer({
      entreprise: o.company || "—", poste: o.title || "—", contrat: contratDe(o.contract),
      canal: o.source || "—", contact: "", statut, score: scoreOf(r), source: "radar", ...extra,
    });
  };
  // « Postuler pour moi » : CV adapté (réutilisé s'il existe) + ligne « À postuler » reliée à l'offre et au CV.
  // Le relais du PC (scripts/relais.mjs) lit ces lignes, remplit le formulaire et envoie la candidature.
  async function postulerPourMoi(r, { ouvrir = true, lancer = true } = {}) {
    const o = r.job_offers ?? {};
    const a = adaptations.find((x) => x.offer_id === r.offer_id && x.statut !== "erreur")
      || await adapter({ offer_id: r.offer_id, entreprise: o.company, poste: o.title, annonce: annonceDe(o), ouvrir: false, lancer });
    if (!a) throw new Error("adaptation impossible");
    const ligne = await suivreDepuisRadar(r, "À postuler", { offer_id: r.offer_id, adaptation_id: a.id });
    if (ouvrir) setDirect(ligne.id); // en mode swipe on enchaîne sans ouvrir le direct
    return a;
  }
  // Offre déjà confiée à « Postuler pour moi » : id de sa ligne du Suivi, pour rouvrir le direct.
  const directDe = (offerId) => candidatures.find((c) => c.offer_id === offerId && c.adaptation_id)?.id;
  const majDirect = (id, l) => setCandidatures((cs) => (l ? cs.map((x) => (x.id === id ? l : x)) : cs.filter((x) => x.id !== id)));
  const ajouterDepuisAnalyse = () => inserer({
    entreprise: ficheAnalyse?.entreprise || entreprise || "—", poste: ficheAnalyse?.poste || poste || "—", contrat,
    canal: "—", contact: "", statut: "À postuler", score: analyse ? analyse.score : null, source: "manuel",
  });
  const ligneVide = () => inserer({
    entreprise: "—", poste: "—", contrat: "CDI", canal: "—", contact: "", statut: "À postuler", score: null, source: "manuel",
  });

  async function maj(id, k, v) {
    setCandidatures((l) => l.map((x) => (x.id === id ? { ...x, [k]: v } : x)));
    try { await majCandidature(id, { [k]: v }); } catch { setErr("Sauvegarde impossible."); }
  }
  // Clic sur une ligne du Suivi = détail, sauf sur un champ ou un bouton (ils restent modifiables sur place).
  const ouvrirDetail = (e, id) => { if (!e.target.closest("input, select, button, a")) setDetail(id); };
  const ligneDetail = detail && candidatures.find((x) => x.id === detail);
  async function supprimer(id) {
    setCandidatures((l) => l.filter((x) => x.id !== id));
    try { await supprimerCandidature(id); } catch { setErr("Suppression impossible."); }
  }

  const aRelancer = candidatures.filter((c) => ["Envoyée", "Relancée"].includes(c.statut) && joursDepuis(c.date_candidature) >= 5);
  const msgRelance = (c) =>
    `Bonjour${c.contact ? " " + c.contact : ""}, je me permets de revenir vers vous concernant ma candidature au poste de ${c.poste} chez ${c.entreprise} (envoyée il y a ${joursDepuis(c.date_candidature)} jours). Je reste très motivé et disponible pour en échanger. Seriez-vous ouvert à un court échange cette semaine ?`;

  const filtrees = candidatures.filter((c) => (fContrat === "Tous" || c.contrat === fContrat) && (fStatut === "Tous" || c.statut === fStatut));
  function demander(texte) {
    const c = comprendre(texte);
    const dire = (t) => setBulles((b) => [...b, { texte: t }]);
    setBulles((b) => [...b, { moi: true, texte }]);
    if (!c.compris) return dire("Je n'ai pas compris. Essaie « offres avec Power BI », « CDI en Suisse 75+ », « mes likées » ou « tout effacer ».");
    const surOffres = c.reset || c.vue || c.piste || c.tri || c.mode || c.q !== undefined || Object.keys(c.f).length;
    if (c.onglet && !surOffres) { aller(c.onglet); return dire(`C'est ouvert : ${c.dits.join(" · ")}.`); }
    if (tab !== "radar") aller("radar");
    setCommande({ ...c, id: Date.now() });
    dire(`Compris : ${c.dits.join(" · ")}. Je cherche…`);
  }
  function resultat(id, n) {
    if (commande?.id !== id) return;
    setCommande(null); // sinon l'onglet Offres la rejouerait à son prochain affichage
    setBulles((b) => [...b.slice(0, -1), { texte: `${b.at(-1).texte.replace(/ Je cherche…$/, "")} → ${n} offre${n > 1 ? "s" : ""}.${n ? "" : " Retire un critère ou dis « tout effacer »."}` }]);
  }

  // 3 entrées seulement ; Analyse et Messages sont des sous-pages de Mon CV et Suivi.
  const tabs = [
    { id: "radar", label: "Offres", Icon: IcoOffres },
    { id: "refonte", label: "Mon CV", Icon: IcoCV, pages: [["refonte", "CV adaptés"], ["analyse", "Analyser une annonce"]] },
    { id: "suivi", label: "Suivi", Icon: IcoSuivi, n: aRelancer.length, pages: [["suivi", "Candidatures"], ["message", "Messages et relances", aRelancer.length]] },
  ];
  const actif = (t) => t.id === tab || !!t.pages?.some(([id]) => id === tab);
  const sousPages = tabs.find(actif)?.pages;
  const titrePage = (t, s) => (
    <div className="mb-6">
      <h1 className="m-0 text-[30px] sm:text-[40px] font-semibold tracking-[-0.04em] leading-none">{t}</h1>
      {s && <p className="mt-3 mb-0 text-[15px] text-stone-600">{s}</p>}
    </div>
  );

  return (
    <div className="min-h-screen bg-stone-100 text-ink pb-28 md:pb-10">
      {/* En-tête */}
      <header className="no-print sticky top-0 z-30 bg-stone-100/90 backdrop-blur">
        <div className="max-w-6xl mx-auto px-4 sm:px-8 h-16 md:h-20 flex items-center gap-4">
          <button onClick={() => aller("radar")} className="md:w-48 text-left" aria-label="CVMatch, accueil"><Logo /></button>
          <nav aria-label="Principal" className="hidden md:flex mx-auto gap-1 p-1 rounded-2xl bg-white">
            {tabs.map((t) => (
              <button key={t.id} onClick={() => aller(t.id)} aria-current={actif(t) ? "page" : undefined}
                className={`h-10 px-5 rounded-xl text-sm font-semibold transition flex items-center gap-2 ${actif(t) ? "bg-ink text-white" : "text-stone-600 hover:text-ink"}`}>
                {t.label}{t.n ? <span title="À relancer" className={`text-[11px] px-1.5 rounded-full ${actif(t) ? "bg-white/20" : "bg-stone-100"}`}>{t.n}</span> : null}
              </button>
            ))}
          </nav>
          <div ref={menuRef} className="ml-auto md:ml-0 md:w-48 flex justify-end relative">
            <button onClick={() => setMenu((m) => !m)} aria-label="Mon compte" aria-expanded={menu} aria-haspopup="menu"
              title="Mon compte"
              className={`w-10 h-10 rounded-full flex items-center justify-center transition ${tab === "profil" ? "bg-ink text-white" : "bg-white text-ink hover:bg-stone-200"}`}>
              <IcoProfil size={20} />
            </button>
            {menu && (<>
              <div role="menu" className="absolute right-0 top-12 w-64 carte p-2 shadow-lg z-40">
                <div className="flex items-center gap-3 px-3 py-2.5">
                  <span className="w-9 h-9 shrink-0 rounded-full bg-stone-100 flex items-center justify-center text-[12px] font-bold">{initiales(email)}</span>
                  <p className="m-0 text-[13px] text-stone-600 truncate">{email}</p>
                </div>
                <div className="h-px bg-stone-200 mx-2 my-1" />
                <button role="menuitem" onClick={() => aller("profil")}
                  className={`w-full text-left px-3 h-11 rounded-xl text-sm font-semibold flex items-center gap-2.5 ${tab === "profil" ? "bg-stone-100" : "hover:bg-stone-100"}`}>
                  <IcoProfil size={18} />Mon profil
                </button>
                <button role="menuitem" onClick={deconnexion} className="w-full text-left px-3 h-11 rounded-xl text-sm font-semibold text-stone-600 hover:bg-stone-100 hover:text-ink">Se déconnecter</button>
              </div>
            </>)}
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-8 pt-2">
        {err && <div role="alert" className="mb-5 px-4 py-3.5 rounded-xl bg-red-50 text-red-800 text-sm">{err}</div>}

        {sousPages && (
          <nav aria-label="Sous-pages" className="no-print mb-6 flex gap-5 border-b border-stone-200">
            {sousPages.map(([id, l, n]) => (
              <button key={id} type="button" onClick={() => aller(id)} aria-current={tab === id ? "page" : undefined}
                className={`h-11 -mb-px border-b-2 text-sm font-semibold transition ${tab === id ? "border-ink text-ink" : "border-transparent text-stone-500 hover:text-ink"}`}>{l}{n ? ` (${n})` : ""}</button>
            ))}
          </nav>
        )}

        {tab === "profil" && <Profil onAller={aller} onProfil={majProfil} email={email} />}
        {tab === "radar" && <Radar userId={userId} onSuivi={suivreDepuisRadar} onPourMoi={postulerPourMoi} onLancerCV={declencher} directDe={directDe} onDirect={setDirect} commande={commande} onResultat={resultat}
          relances={aRelancer.length} onRelances={() => aller("message")} />}

        {tab === "analyse" && (
          <div className="flex flex-col gap-5">
            {titrePage("Analyse", "Compare ton CV à une offre et vois ce qui colle ou ce qui manque.")}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="flex flex-col gap-1.5"><label htmlFor="ent" className="etiquette">Entreprise</label><input id="ent" value={entreprise} onChange={(e) => setEntreprise(e.target.value)} className="champ" /></div>
              <div className="flex flex-col gap-1.5"><label htmlFor="pos" className="etiquette">Poste visé</label><input id="pos" value={poste} onChange={(e) => setPoste(e.target.value)} className="champ" /></div>
              <div className="flex flex-col gap-1.5"><label htmlFor="ctr" className="etiquette">Contrat</label>
                <select id="ctr" value={contrat} onChange={(e) => setContrat(e.target.value)} className="champ cursor-pointer">{CONTRATS.map((c) => <option key={c}>{c}</option>)}</select></div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <span className="etiquette">Ton CV</span>
                {!cvManuel ? (
                  <div className="carte p-6 text-center flex flex-col items-center gap-3 min-h-[220px] justify-center">
                    <input ref={cvFileRef} type="file" accept=".pdf,.docx,.txt" onChange={choisirCV} className="hidden" />
                    <button onClick={() => cvFileRef.current.click()} disabled={cvLoading} className="btn-noir">
                      {cvLoading ? "Lecture…" : "Choisir un fichier"}
                    </button>
                    {cvNom ? <p className="m-0 text-sm font-semibold text-green-700">✓ {cvNom}</p> : <p className="m-0 text-sm text-stone-600">PDF, DOCX ou TXT</p>}
                    <button onClick={() => setCvManuel(true)} className="text-sm text-stone-600 underline underline-offset-[3px] hover:text-ink">ou coller le texte</button>
                  </div>
                ) : (
                  <div className="flex flex-col gap-1.5">
                    <textarea value={cv} onChange={(e) => setCv(e.target.value)} rows={9} placeholder="Colle ton CV ici…" className="zone" aria-label="Texte du CV" />
                    <button onClick={() => setCvManuel(false)} className="self-start text-sm text-stone-600 hover:text-ink">← revenir au fichier</button>
                  </div>
                )}
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="ann" className="etiquette">L'annonce</label>
                <textarea id="ann" value={annonce} onChange={(e) => { setAnnonce(e.target.value); setOffreAnalyse(null); }} rows={9} placeholder="Colle l'offre ici…" className="zone" />
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button onClick={lancerRefonte} disabled={!annonce} className="btn-noir">Adapter mon CV</button>
              <button onClick={lancerAnalyse} disabled={loading === "analyse" || !cv || !annonce} className="btn-gris">
                {loading === "analyse" ? "Envoi à Claude…" : "Analyser la compatibilité"}
              </button>
            </div>
            <ListeAnalyses analyses={analyses} courante={analyseId} onChoisir={setAnalyseId} onSupprimer={supprimerA} />
            {ficheAnalyse && (ficheAnalyse.statut === "en_attente" || ficheAnalyse.statut === "en_cours") && (
              <AttenteAnalyse a={ficheAnalyse} raison={raisons[ficheAnalyse.id]} onRelancer={() => relancerA(ficheAnalyse.id)} />
            )}
            {ficheAnalyse?.statut === "erreur" && <ErreurAnalyse a={ficheAnalyse} onRelancer={() => relancerA(ficheAnalyse.id)} />}
            {analyse && (
              <div className="carte p-5 sm:p-7 flex flex-col gap-6">
                {(ficheAnalyse.poste || ficheAnalyse.entreprise) && (
                  <p className="m-0 text-xs font-semibold tracking-[0.06em] uppercase text-stone-500">
                    {[ficheAnalyse.poste, ficheAnalyse.entreprise].filter(Boolean).join(" · ")}
                  </p>
                )}
                <div className="flex flex-col sm:flex-row items-center gap-5">
                  <Gauge score={analyse.score} />
                  <div className="flex flex-col gap-1.5 text-center sm:text-left">
                    {analyse.verdict && <p className="m-0 text-[17px] font-semibold tracking-tight">{analyse.verdict}</p>}
                    <p className="m-0 text-[15px] leading-relaxed text-stone-700">{analyse.resume}</p>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  <div><p className="m-0 mb-2.5 text-sm font-semibold">Points forts</p><div className="flex flex-wrap gap-1.5">{(analyse.presentes || []).map((t, i) => <span key={i} className="puce bg-green-50 text-green-800">{t}</span>)}</div></div>
                  <div><p className="m-0 mb-2.5 text-sm font-semibold">Manquant</p><div className="flex flex-wrap gap-1.5">{(analyse.manquantes || []).map((t, i) => <span key={i} className="puce bg-red-50 text-red-800">{t}</span>)}</div></div>
                </div>
                <div><p className="m-0 mb-2.5 text-sm font-semibold">Conseils</p><ul className="m-0 p-0 list-none flex flex-col gap-2">{(analyse.conseils || []).map((c, i) => <li key={i} className="text-[15px] flex gap-2.5"><span className="text-stone-400">→</span><span>{c}</span></li>)}</ul></div>
                <div className="flex flex-wrap gap-2">
                  <button onClick={lancerRefonte} className="btn-noir">Réécrire mon CV</button>
                  {message && <button onClick={() => aller("message")} className="btn-gris">Voir le message LinkedIn</button>}
                  <button onClick={ajouterDepuisAnalyse} className="btn-gris">Ajouter au suivi</button>
                </div>
              </div>
            )}
          </div>
        )}

        {tab === "refonte" && (
          <Refonte adaptations={adaptations} courante={courante} raisons={raisons} chargement={adaptChargement} impression={IMPRIMER}
            onChoisir={setCourante} onRelancer={relancer} onSupprimer={supprimerAdapt} onAller={aller} />
        )}

        {tab === "message" && (
          <div className="flex flex-col gap-5">
            {titrePage("Messages", "Le message LinkedIn de ta dernière analyse et les relances à envoyer.")}
            {!message && <Vide>Lance une analyse : Claude écrit le message LinkedIn avec.</Vide>}
            {message && (
              <div className="carte p-5 sm:p-7 flex flex-col gap-4">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-semibold tracking-[0.06em] uppercase text-stone-600">Message · {compterMots(message)} mots</span>
                  <span className={`puce font-semibold ${compterMots(message) <= 90 ? "bg-green-50 text-green-800" : "bg-red-50 text-red-800"}`}>{compterMots(message) <= 90 ? "≤ 90 mots ✓" : "trop long"}</span>
                </div>
                <p className="m-0 text-[15px] leading-relaxed whitespace-pre-wrap p-4 rounded-xl bg-stone-100">{message}</p>
                <button onClick={() => copier(message, "msg")} className="btn-noir self-start">{copie === "msg" ? "Copié ✓" : "Copier le message"}</button>
                <p className="m-0 text-[13px] text-stone-600">À toi de l'envoyer depuis LinkedIn — jamais en automatique, c'est ce qui protège ton compte.</p>
              </div>
            )}
            {aRelancer.length > 0 && (
              <div className="carte p-5">
                <p className="m-0 mb-3 text-[15px] font-semibold">À relancer cette semaine <span className="puce bg-amber-50 text-amber-800 ml-1">{aRelancer.length}</span></p>
                <div className="flex flex-col gap-3">
                  {aRelancer.map((c) => (
                    <div key={c.id} className="p-4 rounded-xl bg-stone-100">
                      <p className="m-0 text-[15px] font-semibold">{c.contact ? c.contact + " — " : ""}{c.poste} · {c.entreprise}<span className="text-stone-600 font-normal"> · sans réponse depuis {joursDepuis(c.date_candidature)} j</span></p>
                      <p className="mt-1.5 mb-0 text-sm text-stone-600 leading-relaxed">{msgRelance(c)}</p>
                      <button onClick={() => copier(msgRelance(c), c.id)} className="btn-noir btn-sm mt-3">{copie === c.id ? "Copié ✓" : "Copier la relance"}</button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {tab === "suivi" && (
          <div className="flex flex-col gap-5">
            {titrePage("Suivi", `${candidatures.length} candidature${candidatures.length > 1 ? "s" : ""} · synchronisé sur tous tes appareils.`)}
            <Bilan candidatures={candidatures} />
            <div className="flex gap-2 items-center">
              <button onClick={ligneVide} className="btn-blanc btn-sm shrink-0">+ Ligne</button>
              <div className="flex gap-2 ml-auto min-w-0">
                <select aria-label="Filtrer par contrat" value={fContrat} onChange={(e) => setFContrat(e.target.value)} className="h-10 min-w-0 px-3 rounded-xl bg-white text-sm font-semibold cursor-pointer"><option>Tous</option>{CONTRATS.map((c) => <option key={c}>{c}</option>)}</select>
                <select aria-label="Filtrer par statut" value={fStatut} onChange={(e) => setFStatut(e.target.value)} className="h-10 min-w-0 px-3 rounded-xl bg-white text-sm font-semibold cursor-pointer"><option>Tous</option>{STATUTS.map((s) => <option key={s}>{s}</option>)}</select>
              </div>
            </div>
            {filtrees.length === 0 ? (
              <Vide>Aucune candidature. Clique sur « Postuler » depuis une offre, ou ajoute une ligne.</Vide>
            ) : (<>
              {/* Mobile : une carte par candidature */}
              <ul className="md:hidden m-0 p-0 list-none flex flex-col gap-2.5">
                {filtrees.map((c) => {
                  const t = tonScore(c.score);
                  return (
                    <li key={c.id} onClick={(e) => ouvrirDetail(e, c.id)} className="carte p-4 flex flex-col gap-3 cursor-pointer">
                      <div className="flex items-start gap-3">
                        {c.score != null
                          ? <span className="w-11 h-11 shrink-0 rounded-xl flex items-center justify-center text-base font-bold tabular-nums" style={{ background: t.bg, color: t.fg }}>{c.score}</span>
                          : <span className="w-11 h-11 shrink-0 rounded-xl flex items-center justify-center bg-stone-100 text-stone-400">—</span>}
                        <div className="min-w-0 flex-1">
                          <input aria-label="Entreprise" value={c.entreprise} onChange={(e) => maj(c.id, "entreprise", e.target.value)} className="w-full bg-transparent outline-none text-[15px] font-semibold" />
                          <input aria-label="Poste" value={c.poste} onChange={(e) => maj(c.id, "poste", e.target.value)} className="w-full bg-transparent outline-none text-sm text-stone-600" />
                          <div className="flex gap-2 text-[13px] text-stone-500">
                            <input aria-label="Canal (site où tu as postulé)" value={c.canal === "—" ? "" : c.canal || ""} onChange={(e) => maj(c.id, "canal", e.target.value || "—")} placeholder="Site…" className="min-w-0 flex-1 bg-transparent outline-none" />
                            <input aria-label="Contact" value={c.contact || ""} onChange={(e) => maj(c.id, "contact", e.target.value)} placeholder="Contact…" className="min-w-0 flex-1 bg-transparent outline-none" />
                          </div>
                        </div>
                        <button onClick={() => supprimer(c.id)} aria-label="Supprimer" className="w-8 h-8 shrink-0 rounded-lg text-stone-400 hover:text-red-700 hover:bg-red-50">✕</button>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <select aria-label="Statut" value={c.statut} onChange={(e) => maj(c.id, "statut", e.target.value)} className={`h-9 text-[13px] font-semibold px-3 rounded-full border-0 outline-none cursor-pointer ${statutColor[c.statut]}`}>{STATUTS.map((s) => <option key={s} value={s}>{s}</option>)}</select>
                        <select aria-label="Contrat" value={c.contrat} onChange={(e) => maj(c.id, "contrat", e.target.value)} className="h-9 px-3 rounded-full bg-stone-100 text-[13px] outline-none cursor-pointer">{CONTRATS.map((x) => <option key={x}>{x}</option>)}</select>
                        <input aria-label="Date" type="date" value={c.date_candidature} onChange={(e) => maj(c.id, "date_candidature", e.target.value)} className="h-9 px-3 rounded-full bg-stone-100 text-[13px] outline-none" />
                        {c.adaptation_id && <button onClick={() => setDirect(c.id)} className="h-9 px-3 rounded-full bg-ink text-white text-[13px] font-semibold">Voir en direct</button>}
                      </div>
                    </li>
                  );
                })}
              </ul>
              <div className="hidden md:block overflow-x-auto carte">
                <table className="w-full text-sm min-w-[760px]">
                  <thead><tr className="text-left text-xs font-semibold tracking-[0.04em] uppercase text-stone-600 border-b border-stone-200">
                    <th className="px-4 py-3.5">Entreprise</th><th className="px-3 py-3.5">Poste</th><th className="px-3 py-3.5">Contrat</th>
                    <th className="px-3 py-3.5">Date</th><th className="px-3 py-3.5">Canal</th><th className="px-3 py-3.5">Contact</th>
                    <th className="px-3 py-3.5">Statut</th><th className="px-3 py-3.5">Score</th><th className="px-3 py-3.5"><span className="sr-only">Supprimer</span></th>
                  </tr></thead>
                  <tbody>
                    {filtrees.map((c) => {
                      const t = tonScore(c.score);
                      return (
                        <tr key={c.id} onClick={(e) => ouvrirDetail(e, c.id)} className="border-t border-stone-100 cursor-pointer hover:bg-stone-50">
                          <td className="px-4 py-2.5"><input aria-label="Entreprise" value={c.entreprise} onChange={(e) => maj(c.id, "entreprise", e.target.value)} className="w-full bg-transparent outline-none font-semibold" /></td>
                          <td className="px-3 py-2.5"><input aria-label="Poste" value={c.poste} onChange={(e) => maj(c.id, "poste", e.target.value)} className="w-full bg-transparent outline-none text-stone-700" />
                            {c.adaptation_id && <button onClick={() => setDirect(c.id)} className="text-[12px] font-semibold underline underline-offset-2 text-stone-500 hover:text-ink">Postuler pour moi · voir en direct</button>}</td>
                          <td className="px-3 py-2.5"><select aria-label="Contrat" value={c.contrat} onChange={(e) => maj(c.id, "contrat", e.target.value)} className="bg-transparent outline-none text-[13px] cursor-pointer">{CONTRATS.map((x) => <option key={x}>{x}</option>)}</select></td>
                          <td className="px-3 py-2.5"><input aria-label="Date" type="date" value={c.date_candidature} onChange={(e) => maj(c.id, "date_candidature", e.target.value)} className="bg-transparent outline-none text-stone-600 text-[13px]" /></td>
                          <td className="px-3 py-2.5"><input aria-label="Canal (site où tu as postulé)" value={c.canal === "—" ? "" : c.canal || ""} onChange={(e) => maj(c.id, "canal", e.target.value || "—")} placeholder="Site…" title={c.canal} className="w-36 bg-transparent outline-none text-[13px] text-stone-700" /></td>
                          <td className="px-3 py-2.5"><input aria-label="Contact" value={c.contact || ""} onChange={(e) => maj(c.id, "contact", e.target.value)} placeholder="Nom…" title={c.contact || ""} className="w-36 bg-transparent outline-none text-[13px] text-stone-700" /></td>
                          <td className="px-3 py-2.5"><select aria-label="Statut" value={c.statut} onChange={(e) => maj(c.id, "statut", e.target.value)} className={`text-[12.5px] font-semibold px-2.5 py-1 rounded-full border-0 outline-none cursor-pointer ${statutColor[c.statut]}`}>{STATUTS.map((s) => <option key={s} value={s}>{s}</option>)}</select></td>
                          <td className="px-3 py-2.5">{c.score != null ? <span className="puce font-bold tabular-nums" style={{ background: t.bg, color: t.fg }}>{c.score}</span> : <span className="text-stone-400">—</span>}</td>
                          <td className="px-3 py-2.5 text-right"><button onClick={() => supprimer(c.id)} aria-label="Supprimer la ligne" className="w-8 h-8 rounded-lg text-stone-400 hover:text-red-700 hover:bg-red-50">✕</button></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>)}
          </div>
        )}
      </main>

      {ligneDetail && <DetailCandidature key={ligneDetail.id} c={ligneDetail} onFermer={() => setDetail(null)}
        onDirect={() => { setDetail(null); setDirect(ligneDetail.id); }}
        onVoirCV={(a) => { setAdaptations((l) => (l.some((x) => x.id === a.id) ? l : [a, ...l])); setCourante(a.id); setDetail(null); aller("refonte"); }} />}
      {direct && <Direct id={direct} onFermer={() => setDirect(null)} onMaj={majDirect} />}

      {assistant && <Assistant messages={bulles} onEnvoyer={demander} onFermer={() => setAssistant(false)} />}
      <button type="button" onClick={() => setAssistant((a) => !a)} aria-expanded={assistant} aria-label="Assistant" title="Assistant : demande-lui de filtrer les offres"
        className="no-print fixed z-30 right-3 bottom-[calc(12px+env(safe-area-inset-bottom))] md:right-6 md:bottom-6 w-16 h-16 rounded-full bg-ink text-white shadow-xl shadow-black/25 flex items-center justify-center hover:bg-stone-800 transition">
        {assistant ? <span className="text-xl" aria-hidden="true">✕</span> : <IcoParler size={26} />}
      </button>

      {/* Barre d'onglets mobile, flottante */}
      <nav aria-label="Principal" className="no-print md:hidden fixed z-30 left-3 right-[84px] bottom-[calc(12px+env(safe-area-inset-bottom))] h-16 p-1.5 rounded-full bg-ink/95 backdrop-blur shadow-xl shadow-black/25 grid grid-cols-3">
        {tabs.map((t) => (
          <button key={t.id} onClick={() => aller(t.id)} aria-current={actif(t) ? "page" : undefined}
            className={`rounded-full flex flex-col items-center justify-center gap-0.5 text-[11px] transition ${actif(t) ? "bg-white text-ink font-bold" : "text-white/60 font-medium hover:text-white"}`}>
            <t.Icon size={19} />{t.label}
          </button>
        ))}
      </nav>
    </div>
  );
}
