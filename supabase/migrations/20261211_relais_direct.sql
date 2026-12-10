-- « Postuler pour moi » en direct : le relais du PC écrit où il en est dans candidatures.relais
-- ({essai, etapes:[{t,x}], issue, raison, site, url, relancer}), l'appli le relit toutes les 3 s.
-- L'appli peut mettre relancer=true (« C'est fait, réessaie ») : le relais repart tout de suite.
alter table public.candidatures add column if not exists relais jsonb;

create or replace function public.cvmatch_relais_etape(p_secret text, p_candidature uuid, p_relais jsonb)
returns void language plpgsql security definer set search_path to '' as $$
begin
  if not public.cvmatch_relais_ok(p_secret) then raise exception 'secret invalide'; end if;
  update public.candidatures set relais = p_relais where id = p_candidature;
end $$;
revoke all on function public.cvmatch_relais_etape(text, uuid, jsonb) from public;
grant execute on function public.cvmatch_relais_etape(text, uuid, jsonb) to anon, authenticated;

create or replace function public.cvmatch_relais_file(p_secret text)
returns jsonb language plpgsql security definer set search_path to '' as $$
begin
  if not public.cvmatch_relais_ok(p_secret) then raise exception 'secret invalide'; end if;
  return (select coalesce(jsonb_agg(to_jsonb(x) order by x.cree), '[]'::jsonb) from (
    select c.id as candidature_id, c.created_at as cree, c.entreprise, c.poste, c.adaptation_id, c.relais,
           a.statut as cv_statut, a.resultat->>'nom' as nom, a.resultat->'contact' as contact,
           left(a.annonce, 4000) as annonce, left(a.cv_text, 6000) as cv_text, o.url, o.source,
           p.reponses_text as reponses, p.ntfy_topic as ntfy
    from public.candidatures c
    join public.cv_adaptations a on a.id = c.adaptation_id
    left join public.job_offers o on o.id = c.offer_id
    left join public.search_profiles p on p.user_id = c.user_id
    where c.statut = 'À postuler') x);
end $$;
