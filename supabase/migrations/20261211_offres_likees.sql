-- Cœur sur les offres : à garder de côté pour postuler plus tard.
alter table public.offer_matches add column if not exists liked boolean not null default false;
