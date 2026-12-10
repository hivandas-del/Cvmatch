-- Radar : ne plus montrer les offres où les chances sont trop faibles.
-- 1) Publiée il y a plus d'un mois (VIE : 2 mois). Mêmes seuils que AGE_MAX_JOURS(_VIE) dans radar/index.ts.
-- 2) Offre fermée : une offre d'un site carrières Greenhouse / Lever / Ashby (flux complet de l'ATS) absente
--    depuis 2 jours alors que ce site a été collecté sans erreur depuis. Pas SmartRecruiters ni Workday : le radar
--    n'y prend que le top 15-25 d'une recherche, une offre peut en sortir sans être fermée.
--    Ne marche qu'avec le radar qui rafraîchit last_seen_at (PR du 10/12).
-- Seulement « nouveau » et « vu » : les offres ajoutées au suivi ou ignorées ne bougent pas. La note IA est conservée.

-- Remise à zéro de l'horloge : avant cette version, last_seen_at n'était jamais mis à jour.
update public.job_offers set last_seen_at = now() where source like 'Carrières · %';

create or replace function public.radar_ecarter_offres_perimees() returns void
language sql security definer set search_path = public as $$
  with a_ecarter as (
    select o.id,
      case when o.date_pub < now() - o.age_max
           then case when o.vie then 'Publiée il y a plus de 2 mois' else 'Publiée il y a plus d''un mois' end
           else 'Offre fermée (retirée du site carrières)' end as raison
    from (
      select j.*, coalesce(j.posted_at, j.first_seen_at) as date_pub,
        -- Même détection que isVIEText (radar) : « VIE » en majuscules, pas le mot « vie ».
        (coalesce(j.contract, '') = 'VIE' or j.title ~ '\mV\.?I\.?E\M' or j.title ~* 'volontariat international') as vie,
        case when (coalesce(j.contract, '') = 'VIE' or j.title ~ '\mV\.?I\.?E\M' or j.title ~* 'volontariat international')
             then interval '60 days' else interval '30 days' end as age_max
      from public.job_offers j
    ) o
    where o.date_pub < now() - o.age_max
       or (o.last_seen_at < now() - interval '2 days'
           and exists (select 1 from public.career_sites s where 'Carrières · ' || s.company = o.source
                       and s.ats in ('greenhouse', 'lever', 'ashby'))
           and exists (select 1 from public.collect_runs r where r.source = o.source and r.error is null
                       and r.started_at > o.last_seen_at + interval '2 days'))
  )
  update public.offer_matches m
  set status = 'exclu', verdict = coalesce(m.verdict, x.raison), updated_at = now()
  from a_ecarter x
  where x.id = m.offer_id and m.status in ('nouveau', 'vu');
$$;
revoke execute on function public.radar_ecarter_offres_perimees() from public, anon, authenticated;

select public.radar_ecarter_offres_perimees();

select cron.unschedule('radar-offres-perimees');
select cron.schedule('radar-offres-perimees', '30 3 * * *', $$ select public.radar_ecarter_offres_perimees() $$);
