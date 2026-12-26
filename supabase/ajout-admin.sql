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
