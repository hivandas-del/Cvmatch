-- Relais « Postuler pour moi » : le programme qui tourne sur le PC d'Hivan (scripts/relais.mjs) lit la file
-- des candidatures « À postuler » et marque celles qu'il a envoyées. Accès par un secret gardé dans Vault
-- (nom : relais_secret) et dans le .env du PC (CVMATCH_RELAIS_SECRET) : pas de mot de passe sur le poste.

create or replace function public.cvmatch_relais_ok(p_secret text)
returns boolean language sql security definer set search_path to '' as $$
  select exists (select 1 from vault.decrypted_secrets where name = 'relais_secret' and decrypted_secret = p_secret);
$$;

create or replace function public.cvmatch_relais_file(p_secret text)
returns jsonb language plpgsql security definer set search_path to '' as $$
begin
  if not public.cvmatch_relais_ok(p_secret) then raise exception 'secret invalide'; end if;
  return (select coalesce(jsonb_agg(to_jsonb(x) order by x.cree), '[]'::jsonb) from (
    select c.id as candidature_id, c.created_at as cree, c.entreprise, c.poste, c.adaptation_id,
           a.statut as cv_statut, a.resultat->>'nom' as nom, a.resultat->'contact' as contact,
           left(a.annonce, 4000) as annonce, left(a.cv_text, 6000) as cv_text, o.url, o.source,
           p.reponses_text as reponses, p.ntfy_topic as ntfy
    from public.candidatures c
    join public.cv_adaptations a on a.id = c.adaptation_id
    left join public.job_offers o on o.id = c.offer_id
    left join public.search_profiles p on p.user_id = c.user_id
    where c.statut = 'À postuler') x);
end $$;

create or replace function public.cvmatch_relais_envoyee(p_secret text, p_candidature uuid)
returns void language plpgsql security definer set search_path to '' as $$
begin
  if not public.cvmatch_relais_ok(p_secret) then raise exception 'secret invalide'; end if;
  update public.candidatures set statut = 'Envoyée', date_candidature = current_date
  where id = p_candidature and statut = 'À postuler';
end $$;

revoke all on function public.cvmatch_relais_ok(text) from public, anon, authenticated;
revoke all on function public.cvmatch_relais_file(text) from public;
revoke all on function public.cvmatch_relais_envoyee(text, uuid) from public;
grant execute on function public.cvmatch_relais_file(text) to anon, authenticated;
grant execute on function public.cvmatch_relais_envoyee(text, uuid) to anon, authenticated;
