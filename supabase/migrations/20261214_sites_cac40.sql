-- Sites carrières du CAC 40 (29 groupes sur 40) + grands cabinets de conseil data/IA et groupes en Suisse.
-- Nouveaux types : jibe, oracle, capgemini (API JSON publiques) et pages (plan de site public → fiches JSON-LD).
-- À appliquer APRÈS le déploiement de la fonction radar qui connaît ces types (sinon « ATS inconnu »).
-- Absents : BNP Paribas, Safran, Saint-Gobain, Carrefour, Crédit Agricole (refusent les robots), LVMH, Danone, STMicroelectronics,
-- ArcelorMittal, Stellantis, Euronext (pas de flux exploitable trouvé le 14/12/2026).
-- Relançable sans doublon : un groupe déjà présent (même nom ou même adresse) est laissé tel quel.
alter table public.career_sites drop constraint if exists career_sites_ats_check;
alter table public.career_sites add constraint career_sites_ats_check
  check (ats in ('workday', 'greenhouse', 'lever', 'ashby', 'smartrecruiters', 'jibe', 'oracle', 'capgemini', 'pages'));

insert into public.career_sites (user_id, company, sector, ats, config)
select p.user_id, v->>0, v->>1, v->>2, v->3
from public.search_profiles p
cross join jsonb_array_elements($sites$
[
["Air Liquide", "Industrie", "workday", {"host": "airliquidehr.wd3.myworkdayjobs.com", "tenant": "airliquidehr", "site": "AirLiquideExternalCareer"}],
["Airbus", "Aéronautique", "workday", {"host": "ag.wd3.myworkdayjobs.com", "tenant": "ag", "site": "Airbus"}],
["Eiffage", "BTP & énergie", "workday", {"host": "eiffage.wd3.myworkdayjobs.com", "tenant": "eiffage", "site": "Eiffage_Careers"}],
["Michelin", "Industrie", "workday", {"host": "michelinhr.wd3.myworkdayjobs.com", "tenant": "michelinhr", "site": "Michelin"}],
["Orange", "Télécoms", "pages", {"listes": ["https://orange.jobs/fr/fr/sitemap_index.xml"], "motif": "/fr/fr/job/"}],
["Pernod Ricard", "Luxe & conso", "workday", {"host": "pernodricard.wd3.myworkdayjobs.com", "tenant": "pernodricard", "site": "pernod-ricard"}],
["Renault", "Automobile", "workday", {"host": "alliancewd.wd3.myworkdayjobs.com", "tenant": "alliancewd", "site": "renault-group-careers"}],
["Sanofi", "Santé", "workday", {"host": "sanofi.wd3.myworkdayjobs.com", "tenant": "sanofi", "site": "SanofiCareers"}],
["Unibail-Rodamco-Westfield", "Immobilier", "workday", {"host": "urw.wd3.myworkdayjobs.com", "tenant": "urw", "site": "urw_career_site"}],
["Accor", "Hôtellerie", "smartrecruiters", {"slug": "AccorHotel"}],
["Eurofins", "Santé", "smartrecruiters", {"slug": "Eurofins", "pays": "fr"}],
["AXA", "Assurance", "jibe", {"host": "careers.axa.com"}],
["Schneider Electric", "Industrie", "jibe", {"host": "careers.se.com"}],
["Publicis", "Conseil & médias", "jibe", {"host": "careers.publicisgroupe.com"}],
["Hermès", "Luxe & conso", "oracle", {"host": "fa-eoic-saasfaprod1.fa.ocs.oraclecloud.com", "site": "CX_18001"}],
["Legrand", "Industrie", "oracle", {"host": "iadugs.fa.ocs.oraclecloud.com", "site": "CX_1001"}],
["Capgemini", "Conseil & tech", "capgemini", {}],
["Société Générale", "Banque", "pages", {"listes": ["https://careers.societegenerale.com/sitemap.xml"], "motif": "\\.com/offres-d-emploi/.+-fr$"}],
["Thales", "Aéronautique", "pages", {"listes": ["https://careers.thalesgroup.com/fr/fr/sitemap_index.xml"], "motif": "/fr/fr/job/"}],
["Bouygues", "BTP & énergie", "pages", {"listes": ["https://joining.bouygues.com/global/fr/sitemap_index.xml"], "motif": "/global/fr/job/"}],
["Engie", "Énergie", "pages", {"listes": ["https://jobs.engie.com/sitemap.xml"], "motif": "/job/"}],
["Bureau Veritas", "Conseil & audit", "pages", {"listes": ["https://careers.bureauveritas.com/sitemap.xml"], "motif": "/job/"}],
["EssilorLuxottica", "Santé", "pages", {"listes": ["https://careers.essilorluxottica.com/search/?q=data&locationsearch=France", "https://careers.essilorluxottica.com/search/?q=AI&locationsearch=France"], "motif": "/job/"}],
["Vinci", "BTP & énergie", "pages", {"listes": ["https://jobs.vinci.com/sitemap.xml"], "motif": "/job/"}],
["L'Oréal", "Luxe & conso", "pages", {"listes": ["https://careers.loreal.com/sitemap.xml"], "motif": "/en/job/"}],
["Veolia", "Énergie", "pages", {"listes": ["https://jobs.veolia.com/sitemap.xml"], "motif": "/fr/emploi/"}],
["Kering", "Luxe & conso", "pages", {"listes": ["https://www.kering.com/fr/sitemap.xml"], "motif": "/talent/offres-d-emploi/[a-z-]+/."}],
["Dassault Systèmes", "Conseil & tech", "pages", {"listes": ["https://www.3ds.com/sitemap/sitemap-careers.xml"], "motif": "/careers/jobs/.+-\\d+$"}],
["TotalEnergies", "Énergie", "pages", {"listes": ["https://jobs.totalenergies.com/fr_FR/careers/SearchJobs/data", "https://jobs.totalenergies.com/fr_FR/careers/SearchJobs/intelligence%20artificielle"], "motif": "/careers/JobDetail/"}],
["Sopra Steria", "Conseil & tech", "smartrecruiters", {"slug": "SopraSteria1", "pays": "fr"}],
["Wavestone", "Conseil & tech", "smartrecruiters", {"slug": "Wavestone1", "pays": "fr"}],
["Devoteam", "Conseil & tech", "smartrecruiters", {"slug": "Devoteam", "pays": "fr"}],
["Talan", "Conseil & tech", "smartrecruiters", {"slug": "Talan", "pays": "fr"}],
["Sia", "Conseil & tech", "smartrecruiters", {"slug": "Sia", "pays": "fr"}],
["Forvis Mazars", "Conseil & audit", "smartrecruiters", {"slug": "Mazars", "pays": "fr"}],
["Ubisoft", "Tech", "smartrecruiters", {"slug": "Ubisoft2"}],
["Accenture", "Conseil & tech", "workday", {"host": "accenture.wd103.myworkdayjobs.com", "tenant": "accenture", "site": "AccentureCareers"}],
["Valeo", "Automobile", "workday", {"host": "valeo.wd3.myworkdayjobs.com", "tenant": "valeo", "site": "valeo_jobs"}],
["Ipsen", "Santé", "workday", {"host": "ipsen.wd103.myworkdayjobs.com", "tenant": "ipsen", "site": "Ipsen_Careers"}],
["Roche", "Santé", "workday", {"host": "roche.wd3.myworkdayjobs.com", "tenant": "roche", "site": "roche-ext", "search": ["data Basel", "AI Basel", "data Paris"]}],
["Novartis", "Santé", "workday", {"host": "novartis.wd3.myworkdayjobs.com", "tenant": "novartis", "site": "Novartis_Careers", "search": ["data Basel", "AI Basel", "data Paris"]}],
["Lombard Odier", "Banque", "workday", {"host": "lombardodier.wd3.myworkdayjobs.com", "tenant": "lombardodier", "site": "Lombard_Odier_Careers", "search": ["data", "AI"]}]
]
$sites$::jsonb) v
where not exists (
  select 1 from public.career_sites s
  where s.user_id = p.user_id
    and (lower(s.company) = lower(v->>0)
      or (s.ats = v->>2 and s.config->>'host' = v->3->>'host')
      or (s.ats = v->>2 and lower(s.config->>'slug') = lower(v->3->>'slug')))
);
