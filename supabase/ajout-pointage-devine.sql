-- =====================================================================
-- Pool Ligue — ajout du pointage deviné (décembre 2026)
-- À rouler UNE fois dans Supabase > SQL Editor si schema.sql a été roulé
-- avant cet ajout. Relançable sans danger. (schema.sql le contient déjà
-- pour une installation neuve.)
-- =====================================================================

-- Bonus du pointage deviné, déjà compris dans « points ».
alter table pl_resultats add column if not exists bonus int not null default 0;

-- Le pointage final que chaque membre prédit pour un match (prolongation et
-- tirs de barrage compris). Modifiable jusqu'au début du match; +2 points
-- si c'est exactement le bon.
create table if not exists pl_pronostics (
  match_id bigint not null references pl_matchs(id) on delete cascade,
  pool_id uuid not null references pl_pools(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  score_dom int not null check (score_dom between 0 and 20),
  score_vis int not null check (score_vis between 0 and 20),
  updated_at timestamptz not null default now(),
  primary key (match_id, user_id)
);
create index if not exists pl_pronostics_pool on pl_pronostics (pool_id);

-- Le sien toujours; ceux des autres seulement une fois le match commencé.
alter table pl_pronostics enable row level security;
drop policy if exists pl_pronostics_lecture on pl_pronostics;
create policy pl_pronostics_lecture on pl_pronostics for select to authenticated using (
  user_id = auth.uid() or (pl_est_membre(pool_id) and exists (
    select 1 from pl_matchs m where m.id = match_id and (m.statut <> 'a_venir' or m.date_match <= now())
  ))
);

create or replace function pl_faire_pronostic(p_match bigint, p_dom int, p_vis int)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  m pl_matchs%rowtype;
begin
  if v_uid is null then raise exception 'Connecte-toi pour deviner le pointage.'; end if;
  if p_dom is null or p_vis is null or p_dom not between 0 and 20 or p_vis not between 0 and 20 then
    raise exception 'Les pointages vont de 0 à 20.';
  end if;
  select * into m from pl_matchs where id = p_match;
  if not found then raise exception 'Match introuvable.'; end if;
  if not exists (select 1 from pl_membres where pool_id = m.pool_id and user_id = v_uid) then
    raise exception 'Tu ne fais pas partie de ce pool.';
  end if;
  if m.statut <> 'a_venir' or m.date_match <= now() then
    raise exception 'Le match est commencé : le pointage deviné est fermé.';
  end if;
  insert into pl_pronostics (match_id, pool_id, user_id, score_dom, score_vis)
    values (p_match, m.pool_id, v_uid, p_dom, p_vis)
    on conflict (match_id, user_id) do update
      set score_dom = excluded.score_dom, score_vis = excluded.score_vis, updated_at = now();
end $$;

create or replace function pl_pronostics_faits(p_pool uuid)
returns table (match_id bigint, user_id uuid)
language sql stable security definer set search_path = public as $$
  select p.match_id, p.user_id
  from pl_pronostics p join pl_matchs m on m.id = p.match_id
  where p.pool_id = p_pool and m.statut = 'a_venir' and m.date_match > now()
    and exists (select 1 from pl_membres where pool_id = p_pool and user_id = auth.uid());
$$;

revoke execute on function pl_faire_pronostic(bigint, int, int) from public, anon;
grant execute on function pl_faire_pronostic(bigint, int, int) to authenticated;
revoke execute on function pl_pronostics_faits(uuid) from public, anon;
grant execute on function pl_pronostics_faits(uuid) to authenticated;
