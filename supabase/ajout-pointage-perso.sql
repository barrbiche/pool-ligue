-- Pointage choisi par le créateur du pool : but, passe, bonus en avantage et
-- en désavantage numérique, but gagnant, tour du chapeau et pointage deviné
-- (de 0 à 10, par demi-point). Par défaut : le pointage du pool de la province.
-- S'applique aux matchs calculés après le changement. Peut être roulé plusieurs fois.
alter table pl_pools add column if not exists pointage jsonb not null
  default '{"but": 2, "passe": 1, "but_an": 1, "passe_an": 0.5, "but_dn": 2, "passe_dn": 1, "but_gagnant": 1, "chapeau": 3, "devine": 2}'::jsonb;
alter table pl_pools alter column pointage set default
  '{"but": 2, "passe": 1, "but_an": 1, "passe_an": 0.5, "but_dn": 2, "passe_dn": 1, "but_gagnant": 1, "chapeau": 3, "devine": 2}'::jsonb;

-- Les points peuvent être des demi-points (passe en AN : +0,5).
alter table pl_resultats alter column points type numeric(6,1);

drop function if exists pl_regler_pointage(uuid, int, int, int, int);
create or replace function pl_regler_pointage(p_pool uuid, p_regles jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_cle text;
  v_val numeric;
  v_res jsonb := '{}'::jsonb;
begin
  if not exists (select 1 from pl_pools where id = p_pool and createur_id = auth.uid()) then
    raise exception 'Seul le créateur du pool peut changer le pointage.';
  end if;
  foreach v_cle in array array['but', 'passe', 'but_an', 'passe_an', 'but_dn', 'passe_dn', 'but_gagnant', 'chapeau', 'devine'] loop
    begin
      v_val := (p_regles ->> v_cle)::numeric;
    exception when others then
      raise exception 'Valeur invalide pour %.', v_cle;
    end;
    if v_val is null or v_val < 0 or v_val > 10 or v_val * 2 <> trunc(v_val * 2) then
      raise exception 'Chaque valeur doit être entre 0 et 10 (par demi-point).';
    end if;
    v_res := v_res || jsonb_build_object(v_cle, v_val);
  end loop;
  if (v_res ->> 'but')::numeric = 0 and (v_res ->> 'passe')::numeric = 0 then
    raise exception 'Un but ou une passe doit valoir au moins 1 point.';
  end if;
  update pl_pools set pointage = v_res where id = p_pool;
end $$;
revoke execute on function pl_regler_pointage(uuid, jsonb) from public, anon;
grant execute on function pl_regler_pointage(uuid, jsonb) to authenticated;
