import { useState } from "react";
import { connexion, nouveauMotDePasse } from "./supabase";

// ---------- erreurs Auth en clair ----------
export function messageErreur(error) {
  const m = `${error?.code ?? ""} ${error?.message ?? ""}`.toLowerCase();
  if (m.includes("invalid login") || m.includes("invalid_credentials")) return "Email ou mot de passe incorrect. Mot de passe oublié ? Clique sur le lien au-dessus du champ.";
  if (m.includes("not confirmed")) return "Ton email n'est pas encore confirmé : clique sur le lien reçu par mail.";
  if (m.includes("rate limit") || m.includes("for security purposes")) return "Trop de tentatives : attends une minute avant de réessayer.";
  if (m.includes("same_password") || m.includes("different from the old")) return "Le nouveau mot de passe doit être différent de l'ancien.";
  if (m.includes("password") && m.includes("6")) return "Mot de passe trop court (6 caractères minimum).";
  return error?.message || "Une erreur est survenue.";
}

// ---------- champ mot de passe avec l'œil pour l'afficher ----------
const Oeil = ({ barre }) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
    <circle cx="12" cy="12" r="3" />
    {barre && <path d="M3 3l18 18" />}
  </svg>
);

export function ChampMotDePasse({ id, value, onChange, autoComplete, placeholder }) {
  const [voir, setVoir] = useState(false);
  return (
    <div className="relative">
      <input id={id} value={value} onChange={onChange} type={voir ? "text" : "password"} autoComplete={autoComplete}
        placeholder={placeholder} className="champ pr-12" />
      <button type="button" onClick={() => setVoir(!voir)} aria-pressed={voir}
        aria-label={voir ? "Masquer le mot de passe" : "Afficher le mot de passe"}
        className="absolute right-1.5 top-1/2 -translate-y-1/2 w-10 h-10 grid place-items-center rounded-lg text-stone-500 hover:text-ink">
        <Oeil barre={voir} />
      </button>
    </div>
  );
}

// ---------- Mon compte (dans Mon profil) : email + changement de mot de passe ----------
export default function MonCompte({ email }) {
  const [actuel, setActuel] = useState("");
  const [nouveau, setNouveau] = useState("");
  const [etat, setEtat] = useState({ ok: "", err: "", envoi: false });

  async function valider(e) {
    e.preventDefault();
    setEtat({ ok: "", err: "", envoi: true });
    // On vérifie l'ancien mot de passe avant de le changer (session laissée ouverte sur un autre appareil, etc.).
    const v = await connexion(email, actuel);
    if (v.error) return setEtat({ ok: "", err: "Mot de passe actuel incorrect.", envoi: false });
    const { error } = await nouveauMotDePasse(nouveau);
    if (error) return setEtat({ ok: "", err: messageErreur(error), envoi: false });
    setActuel(""); setNouveau("");
    setEtat({ ok: "Mot de passe changé ✓", err: "", envoi: false });
  }

  return (
    <section className="carte p-5 sm:p-6 flex flex-col gap-5">
      <div>
        <p className="m-0 text-[16px] font-semibold">Mon compte</p>
        <p className="m-0 mt-1 text-sm text-stone-600">
          Ton mot de passe n'est jamais affiché : il est stocké chiffré, personne ne peut le relire. Tu peux le changer ici.
        </p>
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="etiquette">Email</span>
        <span className="text-[15px] break-all">{email}</span>
      </div>
      <form onSubmit={valider} className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <input type="email" value={email} autoComplete="username" readOnly hidden />
        <div className="flex flex-col gap-1.5">
          <label htmlFor="pwd-actuel" className="etiquette">Mot de passe actuel</label>
          <ChampMotDePasse id="pwd-actuel" value={actuel} onChange={(e) => setActuel(e.target.value)} autoComplete="current-password" />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="pwd-nouveau" className="etiquette">Nouveau mot de passe</label>
          <ChampMotDePasse id="pwd-nouveau" value={nouveau} onChange={(e) => setNouveau(e.target.value)} autoComplete="new-password" placeholder="6 caractères minimum" />
        </div>
        <div className="md:col-span-2 flex flex-wrap items-center gap-3">
          <button type="submit" disabled={!actuel || nouveau.length < 6 || etat.envoi} className="btn-noir btn-sm px-5">
            {etat.envoi ? "…" : "Changer le mot de passe"}
          </button>
          {etat.ok && <span role="status" className="text-sm text-green-800">{etat.ok}</span>}
          {etat.err && <span role="alert" className="text-sm text-red-800">{etat.err}</span>}
        </div>
      </form>
    </section>
  );
}
