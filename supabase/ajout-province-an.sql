-- =====================================================================
-- Pool Ligue — pool de la province et buts en avantage / désavantage
-- numérique. À rouler UNE fois dans Supabase > SQL Editor. Relançable.
-- (schema.sql le contient déjà pour une installation neuve.)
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
