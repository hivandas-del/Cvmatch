// Contacts nominatifs d'une offre via treg.to (payant à l'appel, rien n'est facturé quand il ne trouve rien).
//   {offer_id}                              → domaine de l'entreprise + RH/recruteurs + managers data/IA
//   {offer_id, personne:{nom, linkedin}, domaine} → email pro de cette personne (vérifié par treg)
// L'offre doit être visible par l'utilisateur du JWT (RLS), sinon 404 : personne d'autre ne dépense le solde.
// Secret requis : TREG_TOKEN (jeton d'organisation treg, Dashboard → Edge Functions → Secrets).
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "content-type": "application/json" } });

const PLAFOND = "0.30"; // $ max par appel treg

// Champs des personnes pas documentés par treg (ils varient selon le fournisseur) : on prend le premier présent.
// deno-lint-ignore no-explicit-any
const personne = (p: any) => ({
  nom: p.name ?? p.full_name ?? [p.first_name, p.last_name].filter(Boolean).join(" "),
  poste: p.title ?? p.job_title ?? p.headline ?? "",
  linkedin: p.linkedin_url ?? p.profile_url ?? p.linkedin ?? null,
  lieu: p.location ?? "",
  email: p.email ?? p.work_email ?? null,
});

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const body = await req.json();
    const id: string = body.offer_id;
    if (!/^[0-9a-f-]{36}$/i.test(id ?? "")) return json({ error: "offer_id invalide" }, 400);

    const r = await fetch(`${Deno.env.get("SUPABASE_URL")}/rest/v1/offer_matches?offer_id=eq.${id}&select=piste,job_offers(company,location)`, {
      headers: { apikey: Deno.env.get("SUPABASE_ANON_KEY")!, authorization: req.headers.get("authorization") ?? "" },
    });
    const lignes = await r.json();
    const entreprise: string = lignes?.[0]?.job_offers?.company ?? "";
    if (!r.ok || !lignes?.length) return json({ error: "offre introuvable" }, 404);
    if (!entreprise) return json({ error: "entreprise non précisée" }, 400);
    // Pays de l'offre (code ISO) : piste A = France, sinon le « , XX » de la fin du lieu.
    const pays = lignes[0].piste === "A" ? "FR" : (lignes[0].job_offers?.location ?? "").match(/,\s*([A-Z]{2})$/)?.[1];

    const token = Deno.env.get("TREG_TOKEN");
    if (!token) return json({ error: "TREG_TOKEN manquant dans les secrets Supabase" }, 500);
    // deno-lint-ignore no-explicit-any
    const treg = async (outil: string, input: unknown, extra: Record<string, string> = {}): Promise<any> => {
      const t = await fetch(`https://treg.to/call/${outil}`, {
        method: "POST",
        headers: { "X-Treg-Token": token, "content-type": "application/json", "X-Treg-Route-Max-Cost": PLAFOND, ...extra },
        body: JSON.stringify(input),
      });
      const out = await t.json().catch(() => ({}));
      if (!t.ok) {
        const code = t.headers.get("x-treg-error-code") ?? `http_${t.status}`;
        throw new Error(code === "insufficient_balance" || code === "funds_required" ? "Solde treg épuisé : recharge sur treg.to" : `treg ${outil} : ${code}`);
      }
      return out;
    };

    // --- email d'une personne ---
    if (body.personne) {
      const { nom, linkedin } = body.personne;
      const input = linkedin ? { linkedin_url: linkedin } : body.domaine && nom ? { domain: body.domaine, full_name: nom } : null;
      if (!input) return json({ error: "il faut le LinkedIn ou le nom + domaine" }, 400);
      const out = await treg("treg.people.email.find", input, { "X-Treg-Route-Verify": "true" });
      const o = out.output ?? {};
      const verdict = out._treg?.verification?.verdict;
      return json({ email: o.email ?? null, verifie: !!o.verified || verdict === "valid", verdict: verdict ?? null });
    }

    // --- personnes de l'entreprise ---
    const ent = (await treg("treg.companies.enrich", { name: entreprise })).output ?? {};
    const domaine: string | null = ent.domain ?? (ent.website ? ent.website.replace(/^https?:\/\//, "").replace(/^www\./, "").split("/")[0] : null);
    if (!domaine) return json({ domaine: null, rh: [], managers: [] });

    const brut: unknown[] = [ent];
    // Plusieurs intitulés par groupe (le filtre « title » des fournisseurs est strict), doublons retirés.
    const chercher = async (titres: string[]) => {
      // D'abord dans le pays de l'offre, sinon partout (une recherche vide n'est pas facturée).
      const une = async (title: string) => {
        const base = { company_domain: domaine, title, limit: 5 };
        const out = pays ? await treg("treg.people.search", { ...base, country: pays }) : null;
        return out?.output?.people?.length ? out : treg("treg.people.search", base);
      };
      const outs = await Promise.all(titres.map(une));
      if (body.debug) brut.push(...outs);
      const vus = new Set<string>();
      // deno-lint-ignore no-explicit-any
      return outs.flatMap((out) => out.output?.people ?? []).map(personne).filter((p: any) => {
        const k = p.linkedin || p.nom;
        if (!p.nom || vus.has(k)) return false;
        vus.add(k);
        return true;
      });
    };
    const [rh, managers] = await Promise.all([chercher(["recruiter", "talent acquisition", "tech recruiter"]), chercher(["head of data"])]);
    return json({ domaine, entreprise: ent.name ?? entreprise, rh, managers, ...(body.debug ? { brut } : {}) });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : String(e) }, 502);
  }
});
