import { useEffect, useState } from "react";
import { chargerOffreSuivi, chargerAdaptation } from "./supabase";
import { tonScore } from "./ui";

// Suivi : clic sur une ligne = à quoi j'ai postulé (annonce, note, CV et lettre envoyés).
const jour = (d) => (d ? new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) : "—");
const Titre = ({ children }) => <h3 className="m-0 text-[12px] font-semibold uppercase tracking-[0.08em] text-stone-500">{children}</h3>;

export default function DetailCandidature({ c, onFermer, onDirect, onVoirCV }) {
  const [m, setM] = useState(c.offer_id ? undefined : null); // undefined = chargement, null = pas d'offre reliée
  const [cv, setCv] = useState(null);

  useEffect(() => {
    if (c.offer_id) chargerOffreSuivi(c.offer_id).then(setM, () => setM(null));
    if (c.adaptation_id) chargerAdaptation(c.adaptation_id).then(setCv, () => {});
  }, [c.offer_id, c.adaptation_id]);

  useEffect(() => {
    const k = (e) => e.key === "Escape" && onFermer();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onFermer]);

  const o = m?.job_offers;
  const score = m?.score_cv_adapte ?? m?.score ?? c.score;
  const t = tonScore(score);
  const raisons = Array.isArray(m?.reasons) ? m.reasons : [];
  const lettre = cv?.statut === "pret" ? cv.resultat?.lettre : null;
  const infos = [
    ["Statut", c.statut], ["Envoyée le", jour(c.date_candidature)], ["Contrat", c.contrat],
    ["Canal", c.canal && c.canal !== "—" ? c.canal : null], ["Contact", c.contact],
    ["Lieu", o?.location], ["Salaire", o?.salary_text],
  ].filter(([, v]) => v);

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center sm:p-4" onClick={onFermer}>
      <div role="dialog" aria-modal="true" aria-labelledby="detail-titre" onClick={(e) => e.stopPropagation()}
        className="carte w-full sm:max-w-2xl max-h-[92vh] flex flex-col rounded-b-none sm:rounded-[18px] overflow-hidden">
        <div className="overflow-y-auto p-5 sm:p-7 flex flex-col gap-6 min-w-0">
          <div className="flex items-start gap-3.5">
            <span className="w-14 h-14 shrink-0 rounded-2xl flex items-center justify-center text-[22px] font-bold tabular-nums" style={{ background: t.bg, color: t.fg }}>{score ?? "—"}</span>
            <div className="min-w-0 flex-1">
              <h2 id="detail-titre" className="m-0 text-[20px] font-semibold leading-snug break-words">{o?.title || c.poste}</h2>
              <p className="m-0 mt-1 text-[14.5px] text-stone-600 break-words">{o?.company || c.entreprise}</p>
            </div>
            <button onClick={onFermer} aria-label="Fermer" className="w-9 h-9 shrink-0 rounded-lg text-stone-500 hover:text-ink hover:bg-stone-100">✕</button>
          </div>

          <dl className="m-0 grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-3">
            {infos.map(([k, v]) => (
              <div key={k} className="min-w-0"><dt className="text-[12px] text-stone-500">{k}</dt><dd className="m-0 text-[14px] font-medium break-words">{v}</dd></div>
            ))}
          </dl>

          {(m?.verdict || raisons.length > 0) && (
            <section className="flex flex-col gap-2">
              <Titre>Pourquoi cette note</Titre>
              {m.verdict && <p className="m-0 text-[14.5px] leading-relaxed text-stone-700">{m.verdict}</p>}
              {raisons.length > 0 && (
                <ul className="m-0 p-0 list-none flex flex-col gap-1.5">
                  {raisons.slice(0, 8).map((x, i) => <li key={i} className="text-[13.5px] text-stone-600 flex gap-2"><span className="text-stone-400">→</span><span>{x}</span></li>)}
                </ul>
              )}
            </section>
          )}

          {lettre && (
            <details className="flex flex-col gap-2">
              <summary className="cursor-pointer text-[12px] font-semibold uppercase tracking-[0.08em] text-stone-500">Lettre de motivation</summary>
              <p className="m-0 mt-2 text-[14px] leading-relaxed text-stone-700 whitespace-pre-line">{lettre}</p>
            </details>
          )}

          <section className="flex flex-col gap-2">
            <Titre>L'annonce</Titre>
            {m === undefined
              ? <p className="m-0 text-[13.5px] text-stone-500">Chargement de l'annonce…</p>
              : o?.description
                ? <div className="text-[14px] leading-relaxed text-stone-700 whitespace-pre-line break-words">{o.description}</div>
                : <p className="m-0 text-[13.5px] text-stone-500">
                    {c.offer_id ? "Pas de texte récupéré pour cette annonce." : "Candidature ajoutée à la main ou depuis Gmail : pas d'annonce reliée."}
                  </p>}
          </section>
        </div>

        {(o?.url || cv?.statut === "pret" || c.adaptation_id) && (
          <div className="p-4 sm:px-7 border-t border-stone-100 flex flex-wrap gap-2 bg-white">
            {o?.url && <a href={o.url} target="_blank" rel="noreferrer" className="btn-gris flex-1">Voir l'annonce <span aria-hidden="true">↗</span></a>}
            {cv?.statut === "pret" && <button onClick={() => onVoirCV(cv)} className="btn-gris flex-1">CV envoyé</button>}
            {c.adaptation_id && <button onClick={onDirect} className="btn-noir flex-1">Voir en direct</button>}
          </div>
        )}
      </div>
    </div>
  );
}
