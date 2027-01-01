-- Pool Ligue : pools « Saison + séries » (la saison, puis les séries).
-- À rouler une fois dans Supabase > SQL Editor. Relançable.
alter table pl_pools drop constraint if exists pl_pools_type_check;
alter table pl_pools add constraint pl_pools_type_check check (type in ('saison', 'series', 'complet'));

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
