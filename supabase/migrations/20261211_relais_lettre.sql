-- Relais : la file donne aussi la lettre de CV MATCH (resultat->>'lettre') et le lieu de l'offre (destinataire de la lettre),
-- pour la joindre en PDF quand le site veut un fichier.
create or replace function public.cvmatch_relais_file(p_secret text)
returns jsonb language plpgsql security definer set search_path to '' as $$
begin
  if not public.cvmatch_relais_ok(p_secret) then raise exception 'secret invalide'; end if;
  return (select coalesce(jsonb_agg(to_jsonb(x) order by x.cree), '[]'::jsonb) from (
    select c.id as candidature_id, c.created_at as cree, c.entreprise, c.poste, c.adaptation_id, c.relais,
           a.statut as cv_statut, a.resultat->>'nom' as nom, a.resultat->'contact' as contact,
           a.resultat->>'lettre' as lettre, o.location as lieu,
           left(a.annonce, 4000) as annonce, left(a.cv_text, 6000) as cv_text, o.url, o.source,
           p.reponses_text as reponses, p.ntfy_topic as ntfy
    from public.candidatures c
    join public.cv_adaptations a on a.id = c.adaptation_id
    left join public.job_offers o on o.id = c.offer_id
    left join public.search_profiles p on p.user_id = c.user_id
    where c.statut = 'À postuler') x);
end $$;
