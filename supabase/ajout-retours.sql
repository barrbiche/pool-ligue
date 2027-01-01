-- Pool Ligue / Pick du soir : messages des usagers (bugs, idées) pour l'admin.
-- Seuls les usagers connectés peuvent écrire; seul l'admin peut lire.
-- À rouler une fois dans Supabase > SQL Editor. Relançable.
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
