import { useEffect, useState } from "react";
import { chargerCandidature, chargerAdaptation, majCandidature } from "./supabase";

// « Postuler pour moi » en direct : relit la candidature toutes les 3 s. Le relais du PC (scripts/relais.mjs)
// écrit ses étapes dans candidatures.relais ; l'adaptation du CV vient de cv_adaptations.
const heure = (t) => (t ? new Date(t).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) : "");

export default function Direct({ id, onFermer, onMaj }) {
  const [c, setC] = useState(undefined); // undefined = chargement, null = ligne retirée (offre fermée)
  const [cv, setCv] = useState(null);
  const [, setTic] = useState(0);

  useEffect(() => {
    let vivant = true;
    const lire = async () => {
      const l = await chargerCandidature(id).catch(() => undefined);
      if (!vivant || l === undefined) return;
      setC(l); setTic((n) => n + 1); onMaj(id, l);
      if (l?.adaptation_id) setCv(await chargerAdaptation(l.adaptation_id).catch(() => null));
      if (!l || l.statut !== "À postuler") clearInterval(t);
    };
    lire();
    const t = setInterval(lire, 3000);
    return () => { vivant = false; clearInterval(t); };
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const k = (e) => e.key === "Escape" && onFermer();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onFermer]);

  const r = c?.relais || {};
  const envoyee = c && (c.statut !== "À postuler" || r.issue === "envoyee");
  const bloquee = c && !envoyee && ["bloquee", "abandon"].includes(r.issue) && !r.relancer;
  const fini = c === null || envoyee || bloquee;
  const cvPret = cv?.statut === "pret";

  const etapes = [{ x: "Offre mise en file", t: c?.created_at }];
  if (cv?.statut === "erreur") etapes.push({ x: "L'adaptation du CV a échoué : relance-la dans Refonte CV", err: true });
  else etapes.push({ x: cvPret ? "Claude a refait ton CV selon l'offre" : "Claude refait ton CV selon l'offre", t: cvPret ? cv.updated_at : null });
  if (cvPret) {
    if (r.relancer) etapes.push({ x: "Ton PC reprend la candidature" });
    else if (r.etapes?.length) etapes.push(...r.etapes);
    else if (!fini) etapes.push({ x: "Ton PC va prendre le relais" });
  }
  const attenteRelais = cvPret && !r.etapes?.length && !fini && Date.now() - new Date(cv.updated_at) > 2 * 60e3;

  async function reessayer() {
    const relais = { ...r, relancer: true };
    setC((x) => ({ ...x, relais }));
    await majCandidature(id, { relais }).catch(() => {});
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center sm:p-4" onClick={onFermer}>
      <div role="dialog" aria-modal="true" aria-labelledby="direct-titre" onClick={(e) => e.stopPropagation()}
        className="carte w-full sm:max-w-lg max-h-[90vh] overflow-y-auto p-5 sm:p-6 flex flex-col gap-5 rounded-b-none sm:rounded-[18px]">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="m-0 flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.06em] text-stone-500">
              {!fini && <span className="w-2 h-2 rounded-full bg-ink animate-pulse" aria-hidden="true" />}
              Postuler pour moi · {fini ? "terminé" : "en direct"}
            </p>
            <h2 id="direct-titre" className="m-0 mt-1 text-[18px] font-semibold leading-snug break-words">
              {c ? `${c.poste} — ${c.entreprise}` : c === null ? "Candidature retirée" : "Chargement…"}
            </h2>
          </div>
          <button onClick={onFermer} aria-label="Fermer" className="w-9 h-9 shrink-0 rounded-lg text-stone-500 hover:text-ink hover:bg-stone-100">✕</button>
        </div>

        {c !== undefined && c !== null && (
          <ol className="m-0 p-0 list-none flex flex-col" aria-live="polite">
            {etapes.map((e, i) => {
              const enCours = i === etapes.length - 1 && !fini && !e.err;
              return (
                <li key={i} className="flex gap-3 min-w-0">
                  <span className="flex flex-col items-center shrink-0">
                    <span className={`w-6 h-6 rounded-full flex items-center justify-center text-[12px] font-bold ${e.err ? "bg-red-50 text-red-700" : enCours ? "bg-stone-100" : "bg-ink text-white"}`}>
                      {e.err ? "!" : enCours ? <span className="w-3 h-3 rounded-full border-2 border-ink border-t-transparent animate-spin" /> : "✓"}
                    </span>
                    {i < etapes.length - 1 && <span className="w-px flex-1 min-h-3 bg-stone-200" />}
                  </span>
                  <span className={`pb-3 min-w-0 flex-1 text-[14.5px] leading-6 break-words ${enCours ? "font-semibold" : "text-stone-700"}`}>
                    {e.x}{enCours && "…"}
                  </span>
                  {e.t && <span className="shrink-0 text-[12px] leading-6 tabular-nums text-stone-400">{heure(e.t)}</span>}
                </li>
              );
            })}
          </ol>
        )}

        {attenteRelais && (
          <p className="m-0 rounded-xl bg-stone-100 p-3.5 text-[13.5px] text-stone-700">
            Ton PC n'a pas encore pris la main. Il doit être allumé, session ouverte (le relais démarre avec Windows).
          </p>
        )}

        {c === null && (
          <p className="m-0 rounded-xl bg-stone-100 p-3.5 text-[14px]">L'offre n'est plus en ligne : je l'ai retirée de ton suivi et de tes offres.</p>
        )}

        {envoyee && (
          <div role="status" className="rounded-xl bg-green-50 text-green-800 p-4">
            <p className="m-0 text-[15px] font-semibold">C'est envoyé ✓</p>
            <p className="m-0 mt-1 text-[13.5px]">{r.site ? `Via ${r.site}. ` : ""}Passée à « {c.statut === "À postuler" ? "Envoyée" : c.statut} » dans ton suivi.</p>
          </div>
        )}

        {bloquee && (
          <div role="alert" className="rounded-xl bg-ink text-white p-4 flex flex-col gap-3">
            <div>
              <p className="m-0 text-[15px] font-semibold">{r.issue === "abandon" ? "J'ai arrêté après 3 essais : à toi de jouer" : "J'ai besoin de toi"}</p>
              <p className="m-0 mt-1 text-[14px] leading-relaxed text-stone-200">{r.raison || "La candidature est bloquée."}</p>
              <p className="m-0 mt-2 text-[12.5px] text-stone-400">
                L'onglet est resté ouvert dans Chrome sur ton PC. Fais ce qu'il faut, puis clique « C'est fait ».
                {r.issue === "bloquee" && " Sinon je réessaie tout seul dans 30 min."}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {r.url && <a href={r.url} target="_blank" rel="noreferrer" className="btn btn-sm bg-white/10 text-white hover:bg-white/20">Ouvrir la page ↗</a>}
              <button onClick={reessayer} className={`btn btn-sm bg-white text-ink hover:bg-stone-200 ${r.url ? "" : "col-span-2"}`}>C'est fait, réessaie</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
