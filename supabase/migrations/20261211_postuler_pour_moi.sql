-- « Postuler pour moi » : une candidature « À postuler » pointe vers son offre et son CV adapté,
-- ce qui en fait la file lue par la commande /postuler (Claude dans Chrome, sur le PC d'Hivan).
alter table public.candidatures
  add column if not exists offer_id uuid references public.job_offers(id) on delete set null,
  add column if not exists adaptation_id uuid references public.cv_adaptations(id) on delete set null;

-- Réponses types aux formulaires (dispo, salaire, permis, visa…), écrites une fois dans Mon profil.
alter table public.search_profiles
  add column if not exists reponses_text text;
