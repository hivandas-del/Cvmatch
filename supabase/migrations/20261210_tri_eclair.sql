-- Tri éclair : la tâche planifiée « CVMatch tri » (Haiku) juge chaque offre sur son TITRE seulement,
-- par lots de 200 (~30 tokens par offre), avant que « CVMatch du matin » lise en entier celles qui passent.
-- Cycle de offer_matches.scored_by :
--   'mots-cles' (pas encore triée) → 'tri' (passée au tri, à lire) → 'ia' (lue et notée)
--   ou status 'exclu' + verdict « Écartée au tri IA (titre) : … » si le titre est clairement hors cible.

-- Donne un lot d'offres pas encore triées (les plus récentes d'abord) et les marque 'tri' tout de suite :
-- si la tâche s'arrête en route, ces offres passent simplement à la lecture complète (rien n'est perdu).
-- k = 8 premiers caractères de l'offer_id : assez pour retrouver l'offre, 4 fois moins de tokens qu'un uuid.
create or replace function public.cvmatch_lot_tri(p_user uuid, p_n int default 200)
returns table(k text, titre text, entreprise text, pays text, contrat text)
language sql
security definer
set search_path to ''
as $function$
  with lot as (
    select m.offer_id
      from public.offer_matches m join public.job_offers o on o.id = m.offer_id
     where m.user_id = p_user and m.scored_by = 'mots-cles' and m.status in ('nouveau', 'vu')
     order by coalesce(o.posted_at, o.first_seen_at) desc
     limit least(p_n, 300)
  ), maj as (
    update public.offer_matches m set scored_by = 'tri', updated_at = now()
      from lot where m.user_id = p_user and m.offer_id = lot.offer_id
    returning m.offer_id
  )
  select left(o.id::text, 8), left(o.title, 90), left(o.company, 40), o.country, o.contract
    from maj join public.job_offers o on o.id = maj.offer_id;
$function$;

-- Écarte les offres jugées hors cible au titre. p_liste = « k:code k:code … » (espaces ou virgules).
-- Codes : S stage/alternance/freelance · N trop senior · M autre métier · L langue locale · Z hors zone.
-- Limité aux offres triées dans les 3 dernières heures : évite qu'un préfixe k tombe sur une autre offre.
create or replace function public.cvmatch_ecarter_tri(p_user uuid, p_liste text)
returns integer
language sql
security definer
set search_path to ''
as $function$
  with e as (
    select lower(split_part(x, ':', 1)) k, upper(split_part(x, ':', 2)) c
      from unnest(regexp_split_to_array(trim(p_liste), '[\s,;]+')) x
     where x like '%:%'
  ), m as (
    update public.offer_matches m
       set status = 'exclu', reasons = '[]'::jsonb, updated_at = now(),
           verdict = 'Écartée au tri IA (titre) : ' || case e.c
             when 'S' then 'stage, alternance ou freelance'
             when 'N' then 'poste trop senior'
             when 'M' then 'autre métier'
             when 'L' then 'langue locale exigée'
             when 'Z' then 'hors zone'
             else 'hors cible' end
      from e
     where m.user_id = p_user and left(m.offer_id::text, 8) = e.k
       and m.scored_by = 'tri' and m.status in ('nouveau', 'vu')
       and m.updated_at > now() - interval '3 hours'
    returning 1)
  select count(*)::int from m;
$function$;

revoke execute on function public.cvmatch_lot_tri(uuid, int) from public, anon, authenticated;
revoke execute on function public.cvmatch_ecarter_tri(uuid, text) from public, anon, authenticated;

-- Titres Jobijoba mal lus avant le correctif du radar (le titre avalait la fin de la page) : écartés.
update public.offer_matches m
   set status = 'exclu', verdict = 'Titre mal lu (Jobijoba)', reasons = '[]'::jsonb, updated_at = now()
  from public.job_offers o
 where o.id = m.offer_id and o.source = 'Jobijoba' and m.status in ('nouveau', 'vu')
   and (o.title like '%Voir les 30 offres%' or length(o.title) > 200);
