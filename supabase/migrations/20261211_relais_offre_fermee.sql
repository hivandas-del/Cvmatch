-- Relais « Postuler pour moi » : l'offre n'est plus en ligne (page introuvable, expirée, pourvue).
-- La ligne « À postuler » est retirée du Suivi et l'offre est écartée du radar avec la raison.
create or replace function public.cvmatch_relais_fermee(p_secret text, p_candidature uuid)
returns void language plpgsql security definer set search_path to '' as $$
declare c record;
begin
  if not public.cvmatch_relais_ok(p_secret) then raise exception 'secret invalide'; end if;
  delete from public.candidatures where id = p_candidature and statut = 'À postuler' returning user_id, offer_id into c;
  if c.offer_id is not null then
    update public.offer_matches set status = 'exclu', verdict = 'Offre fermée (plus en ligne au moment de postuler)', updated_at = now()
    where user_id = c.user_id and offer_id = c.offer_id;
  end if;
end $$;
revoke all on function public.cvmatch_relais_fermee(text, uuid) from public;
grant execute on function public.cvmatch_relais_fermee(text, uuid) to anon, authenticated;
