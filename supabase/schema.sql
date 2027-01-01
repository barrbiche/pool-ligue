-- =====================================================================
-- Pool Ligue — plateforme de pools de hockey entre amis
-- À rouler UNE fois dans Supabase > SQL Editor (projet du pool familial).
-- Toutes les tables commencent par pl_ : elles vivent à côté de celles du
-- pool familial (matchs, choix, resultats...) sans jamais y toucher.
-- Le script peut être relancé sans danger (create if not exists / or replace).
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------

-- Pseudo affiché dans les pools (auth.users n'est pas lisible du site).
create table if not exists pl_profils (
  user_id uuid primary key references auth.users(id) on delete cascade,
  pseudo text not null check (char_length(pseudo) between 2 and 24),
  created_at timestamptz not null default now()
);

create table if not exists pl_pools (
  id uuid primary key default gen_random_uuid(),
  nom text not null check (char_length(nom) between 2 and 40),
  type text not null check (type in ('saison', 'series', 'complet')), -- complet = saison puis séries
  saison text not null,                          -- format API : '20262027'
  equipes text[] not null check (cardinality(equipes) between 1 and 32),
  equipes_eliminees text[] not null default '{}', -- séries : rempli par le cron
  createur_id uuid not null references auth.users(id) on delete cascade,
  code text not null unique,                     -- code d'invitation
  date_debut timestamptz not null default now(), -- seuls les matchs après comptent
  statut text not null default 'actif' check (statut in ('actif', 'termine')),
  created_at timestamptz not null default now()
);

create table if not exists pl_membres (
  pool_id uuid not null references pl_pools(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  rang int not null,        -- ordre de choix du 1er match (rotation ensuite)
  couleur text not null,
  joined_at timestamptz not null default now(),
  primary key (pool_id, user_id)
);

create table if not exists pl_matchs (
  id bigint generated always as identity primary key,
  pool_id uuid not null references pl_pools(id) on delete cascade,
  nhl_game_id bigint not null,
  date_match timestamptz not null,
  equipe_dom text not null,
  equipe_vis text not null,
  equipes_choix text[] not null,  -- équipes suivies qui jouent ce match
  numero_serie int,               -- séries : match no X de la série
  statut text not null default 'a_venir' check (statut in ('a_venir', 'termine', 'annule')),
  ordre_choix uuid[] not null default '{}',
  rappels uuid[] not null default '{}', -- à qui on a déjà dit « c'est ton tour »
  score_dom int,
  score_vis int,
  points_calcules_at timestamptz,
  created_at timestamptz not null default now(),
  unique (pool_id, nhl_game_id)
);
create index if not exists pl_matchs_statut_date on pl_matchs (statut, date_match);
create index if not exists pl_matchs_pool_date on pl_matchs (pool_id, date_match);

create table if not exists pl_choix (
  id bigint generated always as identity primary key,
  match_id bigint not null references pl_matchs(id) on delete cascade,
  pool_id uuid not null references pl_pools(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  joueur_nhl_id int not null,
  joueur_nom text not null,
  joueur_numero int,
  equipe text not null,
  auto boolean not null default false, -- true = assigné parce que le délai est passé
  updated_at timestamptz not null default now(),
  unique (match_id, user_id),
  unique (match_id, joueur_nhl_id)     -- un joueur ne peut être pris qu'une fois par match
);
create index if not exists pl_choix_pool on pl_choix (pool_id);

create table if not exists pl_resultats (
  match_id bigint not null references pl_matchs(id) on delete cascade,
  pool_id uuid not null references pl_pools(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  joueur_nhl_id int not null,
  joueur_nom text not null,
  buts int not null default 0,
  passes int not null default 0,
  tour_chapeau boolean not null default false,
  points int not null default 0,
  primary key (match_id, user_id)
);
create index if not exists pl_resultats_pool on pl_resultats (pool_id);
-- Bonus du pointage deviné, déjà compris dans « points ».
alter table pl_resultats add column if not exists bonus int not null default 0;

-- Pointage deviné : le pointage final que chaque membre prédit pour un match
-- (prolongation et tirs de barrage compris). Modifiable jusqu'au début du
-- match; +2 points si c'est exactement le bon.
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

-- Joueurs que le créateur bloque (blessés) : personne ne peut les choisir.
create table if not exists pl_blessures (
  pool_id uuid not null references pl_pools(id) on delete cascade,
  joueur_nhl_id int not null,
  joueur_nom text not null,
  created_at timestamptz not null default now(),
  primary key (pool_id, joueur_nhl_id)
);

-- Un abonnement par appareil (cellulaire, ordi...). Lu seulement par les fonctions.
create table if not exists pl_abonnements_push (
  endpoint text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  subscription jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists pl_abonnements_user on pl_abonnements_push (user_id);

-- ---------------------------------------------------------------------
-- Fonctions d'aide (security definer : évite la récursion des règles RLS)
-- ---------------------------------------------------------------------

create or replace function pl_est_membre(p_pool uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from pl_membres where pool_id = p_pool and user_id = auth.uid());
$$;

create or replace function pl_partage_un_pool(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select p_user = auth.uid() or exists (
    select 1 from pl_membres a join pl_membres b on a.pool_id = b.pool_id
    where a.user_id = auth.uid() and b.user_id = p_user
  );
$$;

create or replace function pl_exiger_createur(p_pool uuid) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Connecte-toi pour continuer.'; end if;
  if not exists (select 1 from pl_pools where id = p_pool and createur_id = auth.uid()) then
    raise exception 'Seul le créateur du pool peut faire ça.';
  end if;
end $$;

-- Saison LNH en cours au format de l'API ('20262027'). Change le 1er juillet.
create or replace function pl_saison_en_cours() returns text
language sql stable as $$
  select case
    when extract(month from now() at time zone 'America/Toronto') >= 7
      then extract(year from now() at time zone 'America/Toronto')::int::text
           || (extract(year from now() at time zone 'America/Toronto')::int + 1)::text
    else (extract(year from now() at time zone 'America/Toronto')::int - 1)::text
           || extract(year from now() at time zone 'America/Toronto')::int::text
  end;
$$;

create or replace function pl_couleur(p_index int) returns text
language sql immutable as $$
  select (array['#1F5FBF','#D7263D','#E3A21A','#1B998B','#7B4FD6','#F26419',
                '#2E86AB','#C2185B','#5C8001','#8D6E63','#00897B','#3949AB'])[1 + (p_index % 12)];
$$;

-- ---------------------------------------------------------------------
-- Sécurité (RLS) : on lit seulement ce qui concerne ses propres pools.
-- Toutes les écritures passent par les fonctions plus bas ou par les
-- fonctions Netlify (clé service_role), jamais directement du site.
-- ---------------------------------------------------------------------

alter table pl_profils enable row level security;
alter table pl_pools enable row level security;
alter table pl_membres enable row level security;
alter table pl_matchs enable row level security;
alter table pl_choix enable row level security;
alter table pl_resultats enable row level security;
alter table pl_blessures enable row level security;
alter table pl_pronostics enable row level security;
alter table pl_abonnements_push enable row level security;

drop policy if exists pl_profils_lecture on pl_profils;
create policy pl_profils_lecture on pl_profils for select to authenticated
  using (pl_partage_un_pool(user_id));
drop policy if exists pl_profils_creation on pl_profils;
create policy pl_profils_creation on pl_profils for insert to authenticated
  with check (user_id = auth.uid());
drop policy if exists pl_profils_maj on pl_profils;
create policy pl_profils_maj on pl_profils for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists pl_pools_lecture on pl_pools;
create policy pl_pools_lecture on pl_pools for select to authenticated using (pl_est_membre(id));
drop policy if exists pl_membres_lecture on pl_membres;
create policy pl_membres_lecture on pl_membres for select to authenticated using (pl_est_membre(pool_id));
drop policy if exists pl_matchs_lecture on pl_matchs;
create policy pl_matchs_lecture on pl_matchs for select to authenticated using (pl_est_membre(pool_id));
drop policy if exists pl_choix_lecture on pl_choix;
create policy pl_choix_lecture on pl_choix for select to authenticated using (pl_est_membre(pool_id));
drop policy if exists pl_resultats_lecture on pl_resultats;
create policy pl_resultats_lecture on pl_resultats for select to authenticated using (pl_est_membre(pool_id));
drop policy if exists pl_blessures_lecture on pl_blessures;
create policy pl_blessures_lecture on pl_blessures for select to authenticated using (pl_est_membre(pool_id));
-- Pointage deviné : le sien toujours; ceux des autres seulement une fois le
-- match commencé (sinon on pourrait copier).
drop policy if exists pl_pronostics_lecture on pl_pronostics;
create policy pl_pronostics_lecture on pl_pronostics for select to authenticated using (
  user_id = auth.uid() or (pl_est_membre(pool_id) and exists (
    select 1 from pl_matchs m where m.id = match_id and (m.statut <> 'a_venir' or m.date_match <= now())
  ))
);
-- pl_abonnements_push : aucune règle = aucun accès du site (fonctions seulement).

-- ---------------------------------------------------------------------
-- Actions appelées par le site (supabase.rpc)
-- ---------------------------------------------------------------------

-- Créer un pool. Les équipes sont choisies ici, une fois pour toutes.
create or replace function pl_creer_pool(p_nom text, p_type text, p_equipes text[])
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_equipes text[];
  v_code text;
  v_id uuid;
  v_alphabet text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  v_valides text[] := array['ANA','BOS','BUF','CGY','CAR','CHI','COL','CBJ','DAL','DET','EDM',
    'FLA','LAK','MIN','MTL','NSH','NJD','NYI','NYR','OTT','PHI','PIT','SJS','SEA','STL','TBL',
    'TOR','UTA','VAN','VGK','WSH','WPG'];
begin
  if v_uid is null then raise exception 'Connecte-toi pour créer un pool.'; end if;
  if p_type not in ('saison', 'series', 'complet') then raise exception 'Type de pool inconnu.'; end if;
  if char_length(trim(coalesce(p_nom, ''))) < 2 then raise exception 'Donne un nom d''au moins 2 lettres au pool.'; end if;
  select array_agg(distinct e order by e) into v_equipes
    from unnest(p_equipes) e where e = any(v_valides);
  if v_equipes is null or cardinality(v_equipes) = 0 then raise exception 'Choisis au moins une équipe.'; end if;
  if (select count(*) from pl_pools where createur_id = v_uid and statut = 'actif') >= 10 then
    raise exception 'Tu as déjà 10 pools actifs. Termine ou supprime un pool avant d''en créer un autre.';
  end if;
  loop
    select string_agg(substr(v_alphabet, 1 + floor(random() * length(v_alphabet))::int, 1), '')
      into v_code from generate_series(1, 6);
    exit when not exists (select 1 from pl_pools where code = v_code);
  end loop;
  insert into pl_pools (nom, type, saison, equipes, createur_id, code)
    values (left(trim(p_nom), 40), p_type, pl_saison_en_cours(), v_equipes, v_uid, v_code)
    returning id into v_id;
  insert into pl_membres (pool_id, user_id, rang, couleur) values (v_id, v_uid, 0, pl_couleur(0));
  return v_id;
end $$;

-- Aperçu d'un pool avant de le rejoindre (le pool est caché aux non-membres).
create or replace function pl_apercu_pool(p_code text)
returns table (nom text, type text, equipes text[], nb_membres int, createur text)
language sql stable security definer set search_path = public as $$
  select p.nom, p.type, p.equipes,
         (select count(*)::int from pl_membres m where m.pool_id = p.id),
         coalesce((select pseudo from pl_profils where user_id = p.createur_id), 'Quelqu''un')
  from pl_pools p where p.code = upper(trim(p_code)) and p.statut = 'actif';
$$;

create or replace function pl_rejoindre_pool(p_code text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_pool pl_pools%rowtype;
  v_nb int;
begin
  if v_uid is null then raise exception 'Connecte-toi pour rejoindre un pool.'; end if;
  select * into v_pool from pl_pools where code = upper(trim(p_code)) and statut = 'actif';
  if not found then raise exception 'Ce code d''invitation ne correspond à aucun pool actif.'; end if;
  if exists (select 1 from pl_membres where pool_id = v_pool.id and user_id = v_uid) then
    return v_pool.id;
  end if;
  select count(*) into v_nb from pl_membres where pool_id = v_pool.id;
  if v_nb >= 20 then raise exception 'Ce pool est plein (20 membres maximum).'; end if;
  insert into pl_membres (pool_id, user_id, rang, couleur)
    values (v_pool.id, v_uid,
            coalesce((select max(rang) + 1 from pl_membres where pool_id = v_pool.id), 0),
            pl_couleur(v_nb));
  -- Le nouveau choisit en dernier aux matchs déjà prévus (pas encore commencés).
  update pl_matchs set ordre_choix = array_append(ordre_choix, v_uid)
    where pool_id = v_pool.id and statut = 'a_venir' and date_match > now()
      and not (v_uid = any(ordre_choix));
  return v_pool.id;
end $$;

-- Choisir (ou changer) son joueur pour un match.
-- Retourne la personne qui doit choisir ensuite (pour lui envoyer une notification).
create or replace function pl_faire_choix(p_match bigint, p_nhl_id int, p_nom text, p_equipe text, p_numero int default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  m pl_matchs%rowtype;
  v_pris uuid;
  v_prochain uuid;
begin
  if v_uid is null then raise exception 'Connecte-toi pour choisir.'; end if;
  select * into m from pl_matchs where id = p_match for update;
  if not found then raise exception 'Match introuvable.'; end if;
  if not exists (select 1 from pl_membres where pool_id = m.pool_id and user_id = v_uid) then
    raise exception 'Tu ne fais pas partie de ce pool.';
  end if;
  if m.statut <> 'a_venir' or m.date_match <= now() then
    raise exception 'Le match est commencé : les choix sont fermés.';
  end if;
  if not (p_equipe = any(m.equipes_choix)) then
    raise exception 'Choisis un joueur d''une équipe suivie dans ce match.';
  end if;
  if not (v_uid = any(m.ordre_choix)) then
    raise exception 'Tu n''es pas dans l''ordre de choix de ce match.';
  end if;
  if exists (select 1 from pl_blessures where pool_id = m.pool_id and joueur_nhl_id = p_nhl_id) then
    raise exception '% est bloqué (blessé) dans ce pool.', p_nom;
  end if;
  select user_id into v_pris from pl_choix where match_id = p_match and joueur_nhl_id = p_nhl_id;
  if v_pris is not null and v_pris <> v_uid then
    raise exception '% est déjà pris pour ce match.', p_nom;
  end if;
  -- Premier choix : il faut que ce soit son tour. Changer de joueur : permis jusqu'au match.
  if not exists (select 1 from pl_choix where match_id = p_match and user_id = v_uid) then
    select o.u into v_prochain from unnest(m.ordre_choix) with ordinality as o(u, i)
      where not exists (select 1 from pl_choix c where c.match_id = p_match and c.user_id = o.u)
      order by o.i limit 1;
    if v_prochain is distinct from v_uid then raise exception 'Ce n''est pas encore ton tour.'; end if;
  end if;
  insert into pl_choix (match_id, pool_id, user_id, joueur_nhl_id, joueur_nom, joueur_numero, equipe, auto)
    values (p_match, m.pool_id, v_uid, p_nhl_id, left(p_nom, 60), p_numero, p_equipe, false)
    on conflict (match_id, user_id) do update
      set joueur_nhl_id = excluded.joueur_nhl_id, joueur_nom = excluded.joueur_nom,
          joueur_numero = excluded.joueur_numero, equipe = excluded.equipe, auto = false, updated_at = now();
  select o.u into v_prochain from unnest(m.ordre_choix) with ordinality as o(u, i)
    where not exists (select 1 from pl_choix c where c.match_id = p_match and c.user_id = o.u)
    order by o.i limit 1;
  return v_prochain;
end $$;

-- Quitter un pool (le créateur ne peut pas quitter : il supprime le pool).
create or replace function pl_quitter_pool(p_pool uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Connecte-toi pour continuer.'; end if;
  if exists (select 1 from pl_pools where id = p_pool and createur_id = v_uid) then
    raise exception 'Tu es le créateur : supprime le pool plutôt que de le quitter.';
  end if;
  perform pl_retirer_de_l_ordre(p_pool, v_uid);
  delete from pl_membres where pool_id = p_pool and user_id = v_uid;
end $$;

create or replace function pl_retirer_membre(p_pool uuid, p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform pl_exiger_createur(p_pool);
  if p_user = auth.uid() then raise exception 'Tu ne peux pas te retirer toi-même.'; end if;
  perform pl_retirer_de_l_ordre(p_pool, p_user);
  delete from pl_membres where pool_id = p_pool and user_id = p_user;
end $$;

-- Utilisé par les deux fonctions ci-dessus (pas appelable du site).
create or replace function pl_retirer_de_l_ordre(p_pool uuid, p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  delete from pl_choix c using pl_matchs m
    where c.match_id = m.id and m.pool_id = p_pool and c.user_id = p_user
      and m.statut = 'a_venir' and m.date_match > now();
  update pl_matchs set ordre_choix = array_remove(ordre_choix, p_user)
    where pool_id = p_pool and statut = 'a_venir' and date_match > now();
end $$;
revoke execute on function pl_retirer_de_l_ordre(uuid, uuid) from public, anon, authenticated;

create or replace function pl_supprimer_pool(p_pool uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform pl_exiger_createur(p_pool);
  delete from pl_pools where id = p_pool;
end $$;

-- Séries (ou saison + séries) : remplacer une équipe éliminée par une équipe encore en vie.
create or replace function pl_remplacer_equipe(p_pool uuid, p_eliminee text, p_nouvelle text)
returns void language plpgsql security definer set search_path = public as $$
declare v_pool pl_pools%rowtype;
begin
  perform pl_exiger_createur(p_pool);
  select * into v_pool from pl_pools where id = p_pool;
  if v_pool.type not in ('series', 'complet') then raise exception 'Les équipes d''un pool de saison ne changent pas.'; end if;
  if not (p_eliminee = any(v_pool.equipes)) or not (p_eliminee = any(v_pool.equipes_eliminees)) then
    raise exception 'Tu peux seulement remplacer une équipe éliminée.';
  end if;
  if p_nouvelle = any(v_pool.equipes) then raise exception 'Cette équipe est déjà suivie.'; end if;
  if p_nouvelle = any(v_pool.equipes_eliminees) then raise exception 'Cette équipe est éliminée aussi.'; end if;
  if p_nouvelle not in ('ANA','BOS','BUF','CGY','CAR','CHI','COL','CBJ','DAL','DET','EDM','FLA',
    'LAK','MIN','MTL','NSH','NJD','NYI','NYR','OTT','PHI','PIT','SJS','SEA','STL','TBL','TOR',
    'UTA','VAN','VGK','WSH','WPG') then raise exception 'Équipe inconnue.'; end if;
  update pl_pools set equipes = array_append(array_remove(equipes, p_eliminee), p_nouvelle)
    where id = p_pool;
end $$;

create or replace function pl_bloquer_joueur(p_pool uuid, p_nhl_id int, p_nom text, p_bloque boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform pl_exiger_createur(p_pool);
  if p_bloque then
    insert into pl_blessures (pool_id, joueur_nhl_id, joueur_nom)
      values (p_pool, p_nhl_id, left(p_nom, 60)) on conflict do nothing;
  else
    delete from pl_blessures where pool_id = p_pool and joueur_nhl_id = p_nhl_id;
  end if;
end $$;

-- Corriger le choix d'un membre (même après le match). Les points du match
-- sont recalculés au prochain passage du calcul (aux 15 min) ou tout de suite
-- avec le bouton « Recalculer » du site.
create or replace function pl_corriger_choix(p_match bigint, p_user uuid, p_nhl_id int, p_nom text, p_equipe text, p_numero int default null)
returns void language plpgsql security definer set search_path = public as $$
declare m pl_matchs%rowtype;
begin
  select * into m from pl_matchs where id = p_match;
  if not found then raise exception 'Match introuvable.'; end if;
  perform pl_exiger_createur(m.pool_id);
  if not exists (select 1 from pl_membres where pool_id = m.pool_id and user_id = p_user) then
    raise exception 'Cette personne ne fait plus partie du pool.';
  end if;
  if not (p_equipe = any(m.equipes_choix)) then raise exception 'Ce joueur ne joue pas dans ce match.'; end if;
  delete from pl_choix where match_id = p_match and joueur_nhl_id = p_nhl_id and user_id <> p_user;
  insert into pl_choix (match_id, pool_id, user_id, joueur_nhl_id, joueur_nom, joueur_numero, equipe, auto)
    values (p_match, m.pool_id, p_user, p_nhl_id, left(p_nom, 60), p_numero, p_equipe, false)
    on conflict (match_id, user_id) do update
      set joueur_nhl_id = excluded.joueur_nhl_id, joueur_nom = excluded.joueur_nom,
          joueur_numero = excluded.joueur_numero, equipe = excluded.equipe, auto = false, updated_at = now();
  if m.statut = 'termine' then
    update pl_matchs set statut = 'a_venir' where id = p_match;
  end if;
end $$;

-- Deviner le pointage final d'un match (modifiable jusqu'au début du match).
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

-- Qui a déjà deviné le pointage des matchs pas encore commencés (jamais le
-- pointage lui-même) : pour afficher « 3 sur 5 ont deviné ».
create or replace function pl_pronostics_faits(p_pool uuid)
returns table (match_id bigint, user_id uuid)
language sql stable security definer set search_path = public as $$
  select p.match_id, p.user_id
  from pl_pronostics p join pl_matchs m on m.id = p.match_id
  where p.pool_id = p_pool and m.statut = 'a_venir' and m.date_match > now()
    and exists (select 1 from pl_membres where pool_id = p_pool and user_id = auth.uid());
$$;

-- Seules les personnes connectées peuvent appeler ces actions (pas « anon »).
do $$
declare f text;
begin
  foreach f in array array[
    'pl_creer_pool(text, text, text[])', 'pl_apercu_pool(text)', 'pl_rejoindre_pool(text)',
    'pl_faire_choix(bigint, int, text, text, int)', 'pl_quitter_pool(uuid)',
    'pl_retirer_membre(uuid, uuid)', 'pl_supprimer_pool(uuid)',
    'pl_remplacer_equipe(uuid, text, text)', 'pl_bloquer_joueur(uuid, int, text, boolean)',
    'pl_corriger_choix(bigint, uuid, int, text, text, int)',
    'pl_faire_pronostic(bigint, int, int)', 'pl_pronostics_faits(uuid)'
  ] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

-- Mises à jour en direct des choix dans le site (les règles RLS s'appliquent).
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables
                     where pubname = 'supabase_realtime' and tablename = 'pl_choix') then
    alter publication supabase_realtime add table pl_choix;
  end if;
end $$;

-- =====================================================================
-- Trash talk et bracket des séries (aussi dans ajout-vestiaire-bracket.sql)
-- =====================================================================

-- ---------------------------------------------------------------------
-- Trash talk : des messages sous chaque match, et des réactions
-- ---------------------------------------------------------------------
create table if not exists pl_messages (
  id bigint generated always as identity primary key,
  pool_id uuid not null references pl_pools(id) on delete cascade,
  match_id bigint not null references pl_matchs(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  texte text not null check (char_length(texte) between 1 and 280),
  created_at timestamptz not null default now()
);
create index if not exists pl_messages_match on pl_messages (match_id, created_at);
create index if not exists pl_messages_pool on pl_messages (pool_id);

create table if not exists pl_reactions (
  message_id bigint not null references pl_messages(id) on delete cascade,
  pool_id uuid not null references pl_pools(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  emoji text not null check (emoji in ('😂', '🔥', '🤡', '😱', '👏', '🍿')),
  primary key (message_id, user_id, emoji)
);
create index if not exists pl_reactions_pool on pl_reactions (pool_id);

alter table pl_messages enable row level security;
alter table pl_reactions enable row level security;
drop policy if exists pl_messages_lecture on pl_messages;
create policy pl_messages_lecture on pl_messages for select to authenticated using (pl_est_membre(pool_id));
drop policy if exists pl_reactions_lecture on pl_reactions;
create policy pl_reactions_lecture on pl_reactions for select to authenticated using (pl_est_membre(pool_id));

-- Écrire un message sous un match (pas plus d'un aux 3 secondes).
create or replace function pl_ecrire_message(p_match bigint, p_texte text)
returns bigint language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_pool uuid;
  v_texte text := btrim(coalesce(p_texte, ''));
  v_id bigint;
begin
  if v_uid is null then raise exception 'Connecte-toi pour écrire.'; end if;
  if char_length(v_texte) = 0 then raise exception 'Le message est vide.'; end if;
  if char_length(v_texte) > 280 then raise exception 'Message trop long (280 caractères au plus).'; end if;
  select pool_id into v_pool from pl_matchs where id = p_match;
  if v_pool is null then raise exception 'Match introuvable.'; end if;
  if not exists (select 1 from pl_membres where pool_id = v_pool and user_id = v_uid) then
    raise exception 'Tu ne fais pas partie de ce pool.';
  end if;
  if exists (select 1 from pl_messages where user_id = v_uid and created_at > now() - interval '3 seconds') then
    raise exception 'Doucement! Attends quelques secondes.';
  end if;
  insert into pl_messages (pool_id, match_id, user_id, texte) values (v_pool, p_match, v_uid, v_texte)
    returning id into v_id;
  return v_id;
end $$;

-- Supprimer un message : son auteur ou le créateur du pool.
create or replace function pl_supprimer_message(p_message bigint)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  m pl_messages%rowtype;
begin
  select * into m from pl_messages where id = p_message;
  if not found then return; end if;
  if m.user_id <> v_uid and not exists (select 1 from pl_pools where id = m.pool_id and createur_id = v_uid) then
    raise exception 'Seul l''auteur ou le créateur du pool peut supprimer ce message.';
  end if;
  delete from pl_messages where id = p_message;
end $$;

-- Ajouter ou enlever une réaction. Retourne vrai si elle est ajoutée.
create or replace function pl_reagir(p_message bigint, p_emoji text)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_pool uuid;
begin
  select pool_id into v_pool from pl_messages where id = p_message;
  if v_pool is null then raise exception 'Message introuvable.'; end if;
  if not exists (select 1 from pl_membres where pool_id = v_pool and user_id = v_uid) then
    raise exception 'Tu ne fais pas partie de ce pool.';
  end if;
  if p_emoji not in ('😂', '🔥', '🤡', '😱', '👏', '🍿') then raise exception 'Réaction inconnue.'; end if;
  delete from pl_reactions where message_id = p_message and user_id = v_uid and emoji = p_emoji;
  if found then return false; end if;
  insert into pl_reactions (message_id, pool_id, user_id, emoji) values (p_message, v_pool, v_uid, p_emoji);
  return true;
end $$;

-- ---------------------------------------------------------------------
-- Bracket des séries : le gagnant et le nombre de matchs de chaque série.
-- Écrit seulement par la fonction Netlify « bracket-choix », qui vérifie
-- auprès de la LNH que la série n'est pas commencée.
-- ---------------------------------------------------------------------
create table if not exists pl_bracket (
  pool_id uuid not null references pl_pools(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  saison text not null,
  lettre text not null check (lettre ~ '^[A-O]$'),
  ronde int not null check (ronde between 1 and 4),
  gagnant text not null,
  matchs int not null check (matchs between 4 and 7),
  debut timestamptz not null,
  updated_at timestamptz not null default now(),
  primary key (pool_id, user_id, saison, lettre)
);
create index if not exists pl_bracket_pool on pl_bracket (pool_id);

-- Le sien toujours; ceux des autres une fois la série commencée.
alter table pl_bracket enable row level security;
drop policy if exists pl_bracket_lecture on pl_bracket;
create policy pl_bracket_lecture on pl_bracket for select to authenticated using (
  user_id = auth.uid() or (pl_est_membre(pool_id) and debut <= now())
);

-- Qui a déjà prédit les séries pas encore commencées (jamais la prédiction).
create or replace function pl_bracket_faits(p_pool uuid)
returns table (lettre text, user_id uuid)
language sql stable security definer set search_path = public as $$
  select b.lettre, b.user_id from pl_bracket b
  where b.pool_id = p_pool and b.debut > now()
    and exists (select 1 from pl_membres where pool_id = p_pool and user_id = auth.uid());
$$;

-- ---------------------------------------------------------------------
-- Droits et temps réel
-- ---------------------------------------------------------------------
do $$
declare f text;
begin
  foreach f in array array[
    'pl_ecrire_message(bigint, text)', 'pl_supprimer_message(bigint)',
    'pl_reagir(bigint, text)', 'pl_bracket_faits(uuid)'
  ] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

do $$
declare t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['pl_messages', 'pl_reactions'] loop
      if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = t) then
        execute format('alter publication supabase_realtime add table %I', t);
      end if;
    end loop;
  end if;
end $$;

-- =====================================================================
-- Joker, temple et page publique (aussi dans ajout-joker-temple-public.sql)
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

-- =====================================================================
-- Pool de la province et buts AN/DN (aussi dans ajout-province-an.sql)
-- =====================================================================

-- ---------------------------------------------------------------------
-- Buts en avantage (AN) et en désavantage numérique (DN) des joueurs choisis
-- ---------------------------------------------------------------------
alter table pl_resultats add column if not exists buts_an int not null default 0;
alter table pl_resultats add column if not exists buts_dn int not null default 0;

-- ---------------------------------------------------------------------
-- Pool de la province : un grand pool public. Chaque soir, chacun choisit
-- un joueur parmi tous les matchs de la LNH (le même joueur peut être
-- choisi par tout le monde). Écrit seulement par la fonction Netlify
-- « province-choix », qui vérifie l'heure du match auprès de la LNH.
-- ---------------------------------------------------------------------
create table if not exists pl_province_choix (
  user_id uuid not null references auth.users(id) on delete cascade,
  saison text not null,
  jour date not null, -- date du match à l'heure de Montréal
  nhl_game_id bigint not null,
  debut timestamptz not null,
  joueur_nhl_id bigint not null,
  joueur_nom text not null,
  equipe text not null,
  buts int,
  passes int,
  tour_chapeau boolean,
  buts_an int,
  buts_dn int,
  passes_an int,
  passes_dn int,
  but_gagnant int,
  joker boolean not null default false, -- points x2 (2 par saison)
  annule boolean, -- match annulé : 0 pt, le joker est redonné
  points numeric(6,1), -- vide tant que le match n'est pas fini
  updated_at timestamptz not null default now(),
  primary key (user_id, jour, nhl_game_id) -- un joueur par match du soir
);
alter table pl_province_choix add column if not exists passes_an int;
alter table pl_province_choix add column if not exists passes_dn int;
alter table pl_province_choix add column if not exists but_gagnant int;
alter table pl_province_choix add column if not exists joker boolean not null default false;
alter table pl_province_choix add column if not exists annule boolean;
alter table pl_province_choix alter column points type numeric(6,1);
-- Un joueur dans chacun des 5 matchs du soir : un choix par match, plus un par soir.
do $$ begin
  if (select array_length(conkey, 1) from pg_constraint where conname = 'pl_province_choix_pkey') = 2 then
    alter table pl_province_choix drop constraint pl_province_choix_pkey;
    alter table pl_province_choix add primary key (user_id, jour, nhl_game_id);
  end if;
end $$;
create index if not exists pl_province_saison on pl_province_choix (saison, jour);
create index if not exists pl_province_game on pl_province_choix (nhl_game_id);
create index if not exists pl_province_attente on pl_province_choix (debut) where points is null;

-- Le sien toujours; ceux des autres une fois leur match commencé.
alter table pl_province_choix enable row level security;
drop policy if exists pl_province_lecture on pl_province_choix;
create policy pl_province_lecture on pl_province_choix for select to authenticated using (
  user_id = auth.uid() or debut <= now()
);

-- Classement public (semaine, ou saison si pas de dates) : le haut du
-- classement, plus ma ligne. Pseudos et points seulement, jamais d'identifiant.
-- Pointage deviné du pool de la province : le score final de chacun des 5 matchs
-- du soir (prolongation et tirs de barrage compris). Pile dessus : +2 pts.
create table if not exists pl_province_pronos (
  user_id uuid not null references auth.users(id) on delete cascade,
  saison text not null,
  jour date not null,
  nhl_game_id bigint not null,
  debut timestamptz not null,
  score_vis int not null check (score_vis between 0 and 20),
  score_dom int not null check (score_dom between 0 and 20),
  bonus numeric(6,1), -- vide tant que le match n'est pas fini
  updated_at timestamptz not null default now(),
  primary key (user_id, nhl_game_id)
);
create index if not exists pl_province_pronos_saison on pl_province_pronos (saison, jour);
create index if not exists pl_province_pronos_attente on pl_province_pronos (debut) where bonus is null;
alter table pl_province_pronos enable row level security;
drop policy if exists pl_province_pronos_lecture on pl_province_pronos;
create policy pl_province_pronos_lecture on pl_province_pronos for select to authenticated using (
  user_id = auth.uid() or debut <= now()
);

-- Noter les pointages devinés d'un match fini (score vide = match annulé : 0).
create or replace function pl_province_noter_pronos(p_game bigint, p_vis int, p_dom int)
returns int language plpgsql security definer set search_path = public as $$
declare v_nb int;
begin
  update pl_province_pronos set
    bonus = case when p_vis is not null and score_vis = p_vis and score_dom = p_dom then 2 else 0 end,
    updated_at = now()
  where nhl_game_id = p_game and bonus is null;
  get diagnostics v_nb = row_count;
  return v_nb;
end $$;
revoke execute on function pl_province_noter_pronos(bigint, int, int) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function pl_province_noter_pronos(bigint, int, int) to service_role;
  end if;
end $$;

drop function if exists pl_province_classement(text, date, date, int);
create or replace function pl_province_classement(p_saison text, p_debut date default null, p_fin date default null, p_limite int default 100)
returns table (rang bigint, pseudo text, points numeric, choix bigint, buts bigint, passes bigint, moi boolean, participants bigint)
language sql stable security definer set search_path = public as $$
  with c as (
    select c.user_id,
           sum(coalesce(c.points, 0)) as points,
           count(distinct c.jour) filter (where c.points is not null) as choix, -- soirs joués
           sum(coalesce(c.buts, 0)) as buts,
           sum(coalesce(c.passes, 0)) as passes
    from pl_province_choix c
    where c.saison = p_saison
      and (p_debut is null or c.jour >= p_debut)
      and (p_fin is null or c.jour <= p_fin)
    group by c.user_id
  ), b as (
    -- Bonus des pointages devinés
    select d.user_id, sum(coalesce(d.bonus, 0)) as bonus
    from pl_province_pronos d
    where d.saison = p_saison
      and (p_debut is null or d.jour >= p_debut)
      and (p_fin is null or d.jour <= p_fin)
    group by d.user_id
  ), t as (
    select coalesce(c.user_id, b.user_id) as user_id,
           coalesce(c.points, 0) + coalesce(b.bonus, 0) as points,
           coalesce(c.choix, 0) as choix,
           coalesce(c.buts, 0) as buts,
           coalesce(c.passes, 0) as passes
    from c full join b on b.user_id = c.user_id
  ), r as (
    select rank() over (order by t.points desc) as rang, count(*) over () as participants, t.* from t
  )
  select r.rang, coalesce(p.pseudo, 'Joueur'), r.points, r.choix, r.buts::bigint, r.passes::bigint,
         (r.user_id = auth.uid()) as moi, r.participants
  from r left join pl_profils p on p.user_id = r.user_id
  where r.rang <= greatest(1, least(p_limite, 200)) or r.user_id = auth.uid()
  order by r.rang, 2;
$$;

-- Les joueurs les plus choisis d'un soir (un nombre, jamais qui).
create or replace function pl_province_populaires(p_jour date)
returns table (joueur_nhl_id bigint, joueur_nom text, equipe text, nb bigint)
language sql stable security definer set search_path = public as $$
  select joueur_nhl_id, max(joueur_nom), max(equipe), count(*)
  from pl_province_choix where jour = p_jour
  group by joueur_nhl_id order by count(*) desc, max(joueur_nom) limit 8;
$$;

-- Les points d'un match pour tous ceux qui l'ont choisi, en une requête.
-- p_stats : { "<id joueur>": { "b", "a", "an", "dn", "pa", "pd", "bg", "p" (points) } }; vide = match annulé (0 pt).
create or replace function pl_province_noter(p_game bigint, p_stats jsonb)
returns int language plpgsql security definer set search_path = public as $$
declare v_nb int;
begin
  update pl_province_choix c set
    buts = coalesce((p_stats -> c.joueur_nhl_id::text ->> 'b')::int, 0),
    passes = coalesce((p_stats -> c.joueur_nhl_id::text ->> 'a')::int, 0),
    buts_an = coalesce((p_stats -> c.joueur_nhl_id::text ->> 'an')::int, 0),
    buts_dn = coalesce((p_stats -> c.joueur_nhl_id::text ->> 'dn')::int, 0),
    passes_an = coalesce((p_stats -> c.joueur_nhl_id::text ->> 'pa')::int, 0),
    passes_dn = coalesce((p_stats -> c.joueur_nhl_id::text ->> 'pd')::int, 0),
    but_gagnant = coalesce((p_stats -> c.joueur_nhl_id::text ->> 'bg')::int, 0),
    tour_chapeau = coalesce((p_stats -> c.joueur_nhl_id::text ->> 'b')::int, 0) >= 3,
    -- Les points sont calculés par le robot (bonus AN, DN, but gagnant).
    annule = (p_stats = '{}'::jsonb),
    -- Les points sont doublés si le joker est joué.
    points = coalesce((p_stats -> c.joueur_nhl_id::text ->> 'p')::numeric, 0) * case when c.joker then 2 else 1 end,
    updated_at = now()
  where c.nhl_game_id = p_game and c.points is null;
  get diagnostics v_nb = row_count;
  return v_nb;
end $$;

do $$
begin
  revoke execute on function pl_province_classement(text, date, date, int) from public;
  grant execute on function pl_province_classement(text, date, date, int) to anon, authenticated;
  revoke execute on function pl_province_populaires(date) from public;
  grant execute on function pl_province_populaires(date) to anon, authenticated;
  -- Noter : seulement le serveur (rôle service)
  revoke execute on function pl_province_noter(bigint, jsonb) from public, anon, authenticated;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function pl_province_noter(bigint, jsonb) to service_role;
  end if;
end $$;

-- ===== Quartier général (supabase/ajout-admin.sql) =====
-- Quartier général (admin) : qui est admin, l'état du robot automatique et
-- un journal des problèmes. Peut être roulé plusieurs fois sans danger.

create table if not exists pl_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table pl_admins enable row level security;
-- Aucune règle : seules les fonctions ci-dessous (security definer) la lisent.

-- Dernier passage du robot (une seule ligne par clé, mise à jour aux 15 min).
create table if not exists pl_etat (
  cle text primary key,
  valeur jsonb not null default '{}',
  maj timestamptz not null default now()
);
alter table pl_etat enable row level security;

-- Journal : seulement quand le robot a fait quelque chose ou a eu une erreur.
create table if not exists pl_journal (
  id bigint generated always as identity primary key,
  quand timestamptz not null default now(),
  source text not null,
  niveau text not null check (niveau in ('info', 'erreur')),
  message text not null,
  details jsonb
);
create index if not exists pl_journal_quand on pl_journal (quand desc);
alter table pl_journal enable row level security;

create or replace function pl_est_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from pl_admins where user_id = auth.uid())
$$;
grant execute on function pl_est_admin() to authenticated;

create or replace function pl_admin_qg()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  r jsonb;
  province int;
begin
  if not pl_est_admin() then
    raise exception 'Réservé à l''admin du site.';
  end if;

  -- La table de la province peut ne pas exister encore.
  begin
    execute $q$select count(*) from pl_province_choix
              where jour = (now() at time zone 'America/Toronto')::date$q$ into province;
  exception when undefined_table then
    province := null;
  end;

  select jsonb_build_object(
    'membres', (select count(*) from pl_profils),
    'membres_7j', (select count(*) from pl_profils where created_at > now() - interval '7 days'),
    'pools_actifs', (select count(*) from pl_pools where statut = 'actif'),
    'pools_7j', (select count(*) from pl_pools where created_at > now() - interval '7 days'),
    'choix_24h', (select count(*) from pl_choix where updated_at > now() - interval '24 hours'),
    'choix_auto_24h', (select count(*) from pl_choix where auto and updated_at > now() - interval '24 hours'),
    'province_aujourdhui', province,
    'push_abonnes', (select count(*) from pl_abonnements_push),
    'matchs_24h', (select count(*) from pl_matchs where statut = 'a_venir' and date_match between now() and now() + interval '24 hours'),
    'matchs_en_retard', (
      select coalesce(jsonb_agg(x order by x.date_match), '[]'::jsonb) from (
        select m.id, m.date_match, m.equipe_vis, m.equipe_dom, p.nom as pool
        from pl_matchs m join pl_pools p on p.id = m.pool_id
        where m.statut = 'a_venir' and m.date_match < now() - interval '6 hours'
        order by m.date_match
        limit 20
      ) x
    ),
    'robot', (select jsonb_build_object('maj', maj, 'bilan', valeur) from pl_etat where cle = 'orchestre'),
    'erreurs_24h', (select count(*) from pl_journal where niveau = 'erreur' and quand > now() - interval '24 hours'),
    'journal', (
      select coalesce(jsonb_agg(j order by j.quand desc), '[]'::jsonb) from (
        select quand, source, niveau, message from pl_journal order by quand desc limit 30
      ) j
    )
  ) into r;
  return r;
end;
$$;
grant execute on function pl_admin_qg() to authenticated;

-- Toi : l'admin du site (le compte avec ce courriel).
insert into pl_admins (user_id)
select id from auth.users where lower(email) = 'eric.vanier.piquette@gmail.com'
on conflict do nothing;

-- ===== Pointage choisi par le créateur (supabase/ajout-pointage-perso.sql) =====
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

-- Messages des usagers (bugs, idées) pour l'admin.
create table if not exists pl_retours (
  id bigserial primary key,
  user_id uuid references auth.users(id) on delete set null,
  quand timestamptz not null default now(),
  type text not null check (type in ('bug', 'idee', 'autre')),
  message text not null check (char_length(message) between 3 and 2000),
  page text,
  appareil text,
  lu boolean not null default false
);
create index if not exists pl_retours_quand on pl_retours (quand desc);
alter table pl_retours enable row level security; -- aucune politique : tout passe par les fonctions

create or replace function pl_envoyer_retour(p_type text, p_message text, p_page text default null, p_appareil text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Connecte-toi pour nous écrire.'; end if;
  if p_type not in ('bug', 'idee', 'autre') then raise exception 'Type de message inconnu.'; end if;
  if char_length(trim(coalesce(p_message, ''))) < 3 then raise exception 'Écris au moins quelques mots.'; end if;
  if (select count(*) from pl_retours where user_id = auth.uid() and quand > now() - interval '1 day') >= 10 then
    raise exception 'Tu as déjà envoyé 10 messages aujourd''hui. Réessaie demain.';
  end if;
  insert into pl_retours (user_id, type, message, page, appareil)
    values (auth.uid(), p_type, left(trim(p_message), 2000), left(p_page, 200), left(p_appareil, 200));
end $$;
revoke execute on function pl_envoyer_retour(text, text, text, text) from public, anon;
grant execute on function pl_envoyer_retour(text, text, text, text) to authenticated;

create or replace function pl_admin_retours()
returns table (id bigint, quand timestamptz, type text, message text, page text, appareil text, lu boolean, pseudo text, courriel text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not pl_est_admin() then raise exception 'Réservé à l''admin du site.'; end if;
  return query
    select r.id, r.quand, r.type, r.message, r.page, r.appareil, r.lu, p.pseudo, u.email::text
    from pl_retours r
    left join pl_profils p on p.user_id = r.user_id
    left join auth.users u on u.id = r.user_id
    order by r.lu, r.quand desc
    limit 200;
end $$;
revoke execute on function pl_admin_retours() from public, anon;
grant execute on function pl_admin_retours() to authenticated;

create or replace function pl_admin_retour_lu(p_id bigint, p_lu boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not pl_est_admin() then raise exception 'Réservé à l''admin du site.'; end if;
  update pl_retours set lu = p_lu where id = p_id;
end $$;
revoke execute on function pl_admin_retour_lu(bigint, boolean) from public, anon;
grant execute on function pl_admin_retour_lu(bigint, boolean) to authenticated;
