-- 16/12/2026 — Notif express : la tâche Haiku « CVMatch express » note les offres fraîches à :50 (Paris, 9h50-19h50),
-- puis ce cron relance score_all, dont le notifier envoie la notif ntfy des offres notées 70+.
select cron.schedule('radar-notif-express', '10 9-19/2 * * *',
  $$ select public.radar_call('{"action":"score_all"}'::jsonb) $$);

-- Seuil des notifs : 70 (« très bon ») au lieu de 60 par défaut.
update public.search_profiles set brief = jsonb_set(brief, '{notif_seuil}', '70')
where user_id = '6efedf76-4c15-4433-84c0-508161d93297';
