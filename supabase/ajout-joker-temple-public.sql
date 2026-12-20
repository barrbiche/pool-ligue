-- =====================================================================
-- Pool Ligue — joker x2, temple de la renommée (terminer un pool) et page
-- publique. À rouler UNE fois dans Supabase > SQL Editor. Relançable.
-- (schema.sql le contient déjà pour une installation neuve.)
-- =====================================================================

-- ---------------------------------------------------------------------
-- Joker x2 : 2 par membre et par pool, les points du match comptent double
-- ---------------------------------------------------------------------
alter table pl_resultats add column if not exists joker boolean not null default false;

create table if not exists pl_jokers (
  match_id bigint not null references pl_matchs(id) on delete cascade,
  pool_id uuid not null references pl_pools(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (match_id, user_id)
);
create index if not exists pl_jokers_pool on pl_jokers (pool_id, user_id);

alter table pl_jokers enable row level security;
drop policy if exists pl_jokers_lecture on pl_jokers;
create policy pl_jokers_lecture on pl_jokers for select to authenticated using (pl_est_membre(pool_id));

-- Jouer (p_actif = vrai) ou reprendre son joker sur un match pas commencé.
-- Retourne le nombre de jokers qu'il reste. Un match annulé ne compte pas.
create or replace function pl_jouer_joker(p_match bigint, p_actif boolean)
returns int language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  m pl_matchs%rowtype;
  v_utilises int;
begin
  if v_uid is null then raise exception 'Connecte-toi pour jouer ton joker.'; end if;
  select * into m from pl_matchs where id = p_match;
  if not found then raise exception 'Match introuvable.'; end if;
  if not exists (select 1 from pl_membres where pool_id = m.pool_id and user_id = v_uid) then
    raise exception 'Tu ne fais pas partie de ce pool.';
  end if;
  if not exists (select 1 from pl_pools where id = m.pool_id and statut = 'actif') then
    raise exception 'Ce pool est terminé.';
  end if;
  if m.statut <> 'a_venir' or m.date_match <= now() then
    raise exception 'Le match est commencé : le joker est fermé.';
  end if;
  if p_actif then
    if not exists (select 1 from pl_jokers where match_id = p_match and user_id = v_uid) then
      select count(*) into v_utilises from pl_jokers j join pl_matchs x on x.id = j.match_id
        where j.pool_id = m.pool_id and j.user_id = v_uid and x.statut <> 'annule';
      if v_utilises >= 2 then raise exception 'Tu as déjà joué tes 2 jokers.'; end if;
      insert into pl_jokers (match_id, pool_id, user_id) values (p_match, m.pool_id, v_uid);
    end if;
  else
    delete from pl_jokers where match_id = p_match and user_id = v_uid;
  end if;
  select count(*) into v_utilises from pl_jokers j join pl_matchs x on x.id = j.match_id
    where j.pool_id = m.pool_id and j.user_id = v_uid and x.statut <> 'annule';
  return greatest(0, 2 - v_utilises);
end $$;

-- ---------------------------------------------------------------------
-- Temple de la renommée : le créateur termine (ou rouvre) son pool
-- ---------------------------------------------------------------------
create or replace function pl_terminer_pool(p_pool uuid, p_termine boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from pl_pools where id = p_pool and createur_id = auth.uid()) then
    raise exception 'Seul le créateur du pool peut le terminer.';
  end if;
  update pl_pools set statut = case when p_termine then 'termine' else 'actif' end where id = p_pool;
end $$;

-- ---------------------------------------------------------------------
-- Page publique : un lien à part (jamais le code d'invitation), activé
-- par le créateur. La fonction Netlify « pool-public » sert les données.
-- ---------------------------------------------------------------------
alter table pl_pools add column if not exists lien_public text unique;

create or replace function pl_lien_public(p_pool uuid, p_actif boolean)
returns text language plpgsql security definer set search_path = public as $$
declare v_lien text;
begin
  if not exists (select 1 from pl_pools where id = p_pool and createur_id = auth.uid()) then
    raise exception 'Seul le créateur du pool peut changer la page publique.';
  end if;
  if not p_actif then
    update pl_pools set lien_public = null where id = p_pool;
    return null;
  end if;
  select lien_public into v_lien from pl_pools where id = p_pool;
  if v_lien is null then
    v_lien := substr(md5(random()::text || clock_timestamp()::text || p_pool::text), 1, 10);
    update pl_pools set lien_public = v_lien where id = p_pool;
  end if;
  return v_lien;
end $$;

do $$
declare f text;
begin
  foreach f in array array[
    'pl_jouer_joker(bigint, boolean)', 'pl_terminer_pool(uuid, boolean)', 'pl_lien_public(uuid, boolean)'
  ] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
