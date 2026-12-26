-- Pointage choisi par le créateur du pool : valeur d'un but, d'une passe, du
-- tour du chapeau et du pointage deviné (entiers de 0 à 10). S'applique aux
-- matchs calculés après le changement. Peut être roulé plusieurs fois.
alter table pl_pools add column if not exists pointage jsonb not null
  default '{"but": 2, "passe": 1, "chapeau": 3, "devine": 2}'::jsonb;

create or replace function pl_regler_pointage(p_pool uuid, p_but int, p_passe int, p_chapeau int, p_devine int)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from pl_pools where id = p_pool and createur_id = auth.uid()) then
    raise exception 'Seul le créateur du pool peut changer le pointage.';
  end if;
  if least(p_but, p_passe, p_chapeau, p_devine) < 0 or greatest(p_but, p_passe, p_chapeau, p_devine) > 10 then
    raise exception 'Chaque valeur doit être entre 0 et 10.';
  end if;
  if p_but = 0 and p_passe = 0 then
    raise exception 'Un but ou une passe doit valoir au moins 1 point.';
  end if;
  update pl_pools
  set pointage = jsonb_build_object('but', p_but, 'passe', p_passe, 'chapeau', p_chapeau, 'devine', p_devine)
  where id = p_pool;
end $$;
grant execute on function pl_regler_pointage(uuid, int, int, int, int) to authenticated;
