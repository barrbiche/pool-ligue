-- =====================================================================
-- Pool Ligue — trash talk (messages et réactions) et bracket des séries
-- À rouler UNE fois dans Supabase > SQL Editor. Relançable sans danger.
-- (schema.sql le contient déjà pour une installation neuve.)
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
