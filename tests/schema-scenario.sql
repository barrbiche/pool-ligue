-- Scénario complet contre schema.sql (Postgres local qui imite Supabase).
-- Chaque vérification qui échoue arrête le script (ON_ERROR_STOP).
\set ON_ERROR_STOP 1
grant insert, update on pl_profils to authenticated;

insert into auth.users values
  ('aaaaaaaa-0000-0000-0000-000000000001'), -- Alice, créatrice
  ('bbbbbbbb-0000-0000-0000-000000000002'), -- Bob
  ('cccccccc-0000-0000-0000-000000000003'); -- Carl, pas membre au début

create temp table t (cle text primary key, val text);
grant all on t to authenticated;

create or replace function pg_temp.comme(p_user text) returns void language sql as
  $$ select set_config('request.jwt.claim.sub', p_user, false) $$;

-- Échoue si l'instruction ne lève PAS d'erreur contenant le texte attendu.
create or replace function pg_temp.doit_echouer(p_sql text, p_attendu text) returns void
language plpgsql as $$
begin
  execute p_sql;
  raise exception 'ÉCHEC : aurait dû refuser : %', p_sql;
exception when others then
  if sqlerrm not like '%' || p_attendu || '%' then
    raise exception 'ÉCHEC : mauvaise erreur pour %: %', p_sql, sqlerrm;
  end if;
end $$;

set role authenticated;

-- Alice crée un pool (doublons et équipes inconnues ignorés)
select pg_temp.comme('aaaaaaaa-0000-0000-0000-000000000001');
insert into pl_profils (user_id, pseudo) values ('aaaaaaaa-0000-0000-0000-000000000001', 'Alice');
insert into t select 'pool', pl_creer_pool('Pool des chums', 'saison', array['MTL','XXX','MTL']);
do $$ declare p pl_pools%rowtype; begin
  select * into p from pl_pools where id = (select val::uuid from t where cle = 'pool');
  assert p.equipes = array['MTL'], 'équipes nettoyées';
  assert length(p.code) = 6, 'code de 6 caractères';
  assert p.saison ~ '^\d{8}$', 'saison au format API';
end $$;
insert into t select 'code', code from pl_pools;
select pg_temp.doit_echouer($$select pl_creer_pool('X', 'saison', array['MTL'])$$, 'au moins 2 lettres');
select pg_temp.doit_echouer($$select pl_creer_pool('Mon pool', 'saison', array['ZZZ'])$$, 'au moins une équipe');

-- Carl ne voit rien tant qu'il n'est pas membre
select pg_temp.comme('cccccccc-0000-0000-0000-000000000003');
do $$ begin
  assert (select count(*) from pl_pools) = 0, 'pool caché aux non-membres';
  assert (select count(*) from pl_profils) = 0, 'profils cachés aux non-membres';
end $$;

-- Bob voit l'aperçu puis rejoint
select pg_temp.comme('bbbbbbbb-0000-0000-0000-000000000002');
do $$ declare r record; begin
  select * into r from pl_apercu_pool(lower((select val from t where cle = 'code')));
  assert r.nom = 'Pool des chums' and r.nb_membres = 1 and r.createur = 'Alice', 'aperçu';
end $$;
select pl_rejoindre_pool((select val from t where cle = 'code'));
select pl_rejoindre_pool((select val from t where cle = 'code')); -- 2e fois : rien de cassé
do $$ begin
  assert (select count(*) from pl_membres) = 2, 'Bob membre une seule fois';
  assert (select rang from pl_membres where user_id = auth.uid()) = 1, 'Bob choisit 2e';
  assert (select count(*) from pl_profils) = 1, 'Bob voit le pseudo d''Alice';
end $$;
select pg_temp.doit_echouer($$select pl_rejoindre_pool('ZZZZZZ')$$, 'aucun pool actif');

-- Le cron crée un match (fait ici comme superutilisateur)
reset role;
insert into pl_matchs (pool_id, nhl_game_id, date_match, equipe_dom, equipe_vis, equipes_choix, ordre_choix)
  select val::uuid, 2026020500, now() + interval '1 day', 'MTL', 'TOR', array['MTL'],
         array['aaaaaaaa-0000-0000-0000-000000000001','bbbbbbbb-0000-0000-0000-000000000002']::uuid[]
  from t where cle = 'pool';
insert into t select 'match', id::text from pl_matchs;
set role authenticated;

-- Bob ne peut pas choisir avant Alice
select pg_temp.doit_echouer(
  $$select pl_faire_choix((select val::bigint from t where cle='match'), 2, 'Cole Caufield', 'MTL')$$,
  'pas encore ton tour');

select pg_temp.comme('aaaaaaaa-0000-0000-0000-000000000001');
do $$ begin
  assert pl_faire_choix((select val::bigint from t where cle='match'), 1, 'Nick Suzuki', 'MTL')
         = 'bbbbbbbb-0000-0000-0000-000000000002', 'au tour de Bob';
end $$;

select pg_temp.comme('bbbbbbbb-0000-0000-0000-000000000002');
select pg_temp.doit_echouer(
  $$select pl_faire_choix((select val::bigint from t where cle='match'), 1, 'Nick Suzuki', 'MTL')$$,
  'déjà pris');
select pg_temp.doit_echouer(
  $$select pl_faire_choix((select val::bigint from t where cle='match'), 34, 'Auston Matthews', 'TOR')$$,
  'équipe suivie');
do $$ begin
  assert pl_faire_choix((select val::bigint from t where cle='match'), 2, 'Cole Caufield', 'MTL') is null,
         'tout le monde a choisi';
end $$;

-- Alice change d'idée (permis jusqu'au match)
select pg_temp.comme('aaaaaaaa-0000-0000-0000-000000000001');
select pl_faire_choix((select val::bigint from t where cle='match'), 3, 'Lane Hutson', 'MTL');
do $$ begin
  assert (select joueur_nom from pl_choix where user_id = auth.uid()) = 'Lane Hutson', 'choix changé';
  assert (select count(*) from pl_choix) = 2, 'toujours 2 choix';
end $$;

-- Joueur bloqué par la créatrice
select pl_bloquer_joueur((select val::uuid from t where cle='pool'), 14, 'Juraj Slafkovsky', true);
select pg_temp.doit_echouer(
  $$select pl_faire_choix((select val::bigint from t where cle='match'), 14, 'Juraj Slafkovsky', 'MTL')$$,
  'bloqué');

-- Carl rejoint : il s'ajoute à la fin de l'ordre du match à venir
select pg_temp.comme('cccccccc-0000-0000-0000-000000000003');
select pl_rejoindre_pool((select val from t where cle = 'code'));
do $$ begin
  assert (select ordre_choix[3] from pl_matchs) = 'cccccccc-0000-0000-0000-000000000003', 'Carl ajouté à l''ordre';
end $$;

-- Seule la créatrice gère les membres
select pg_temp.comme('bbbbbbbb-0000-0000-0000-000000000002');
select pg_temp.doit_echouer(
  $$select pl_retirer_membre((select val::uuid from t where cle='pool'), 'cccccccc-0000-0000-0000-000000000003')$$,
  'Seul le créateur');
select pg_temp.comme('aaaaaaaa-0000-0000-0000-000000000001');
select pl_retirer_membre((select val::uuid from t where cle='pool'), 'cccccccc-0000-0000-0000-000000000003');
do $$ begin
  assert (select cardinality(ordre_choix) from pl_matchs) = 2, 'Carl retiré de l''ordre';
  assert (select count(*) from pl_membres) = 2, 'Carl retiré du pool';
end $$;
select pg_temp.doit_echouer($$select pl_quitter_pool((select val::uuid from t where cle='pool'))$$, 'créateur');

-- Pointage deviné : chacun voit le sien, pas celui des autres avant le match
select pl_faire_pronostic((select val::bigint from t where cle='match'), 3, 2);
select pl_faire_pronostic((select val::bigint from t where cle='match'), 4, 2); -- change d'idée
select pg_temp.doit_echouer(
  $$select pl_faire_pronostic((select val::bigint from t where cle='match'), 21, 2)$$, '0 à 20');
select pg_temp.comme('bbbbbbbb-0000-0000-0000-000000000002');
select pl_faire_pronostic((select val::bigint from t where cle='match'), 1, 5);
do $$ begin
  assert (select count(*) from pl_pronostics) = 1, 'Bob ne voit que son pointage avant le match';
  assert (select score_vis from pl_pronostics) = 5, 'le pointage de Bob';
  assert (select count(*) from pl_pronostics_faits((select val::uuid from t where cle='pool'))) = 2,
         'on voit qui a deviné';
end $$;
select pg_temp.comme('cccccccc-0000-0000-0000-000000000003');
select pg_temp.doit_echouer(
  $$select pl_faire_pronostic((select val::bigint from t where cle='match'), 1, 1)$$, 'pas partie');
do $$ begin
  assert (select count(*) from pl_pronostics_faits((select val::uuid from t where cle='pool'))) = 0,
         'rien pour un non-membre';
end $$;
select pg_temp.comme('aaaaaaaa-0000-0000-0000-000000000001');
do $$ begin
  assert (select score_dom from pl_pronostics) = 4, 'Alice voit son pointage modifié';
end $$;

-- Trash talk : écrire, réagir, supprimer
create temp table msg as select pl_ecrire_message((select val::bigint from t where cle='match'), '  Go Habs go!  ') as id;
grant select on msg to authenticated;
select pg_temp.doit_echouer(
  $$select pl_ecrire_message((select val::bigint from t where cle='match'), 'encore')$$, 'Doucement');
select pg_temp.doit_echouer(
  $$select pl_ecrire_message((select val::bigint from t where cle='match'), '   ')$$, 'vide');
do $$ begin
  assert (select texte from pl_messages) = 'Go Habs go!', 'message nettoyé';
  assert pl_reagir((select id from msg), '🔥') = true, 'réaction ajoutée';
  assert pl_reagir((select id from msg), '🔥') = false, 'réaction enlevée';
  assert pl_reagir((select id from msg), '😂') = true, 'autre réaction';
end $$;
select pg_temp.doit_echouer($$select pl_reagir((select id from msg), '💩')$$, 'inconnue');
select pg_temp.comme('bbbbbbbb-0000-0000-0000-000000000002');
do $$ begin
  assert (select count(*) from pl_messages) = 1, 'Bob voit le message';
  assert (select count(*) from pl_reactions) = 1, 'Bob voit la réaction';
end $$;
select pg_temp.doit_echouer($$select pl_supprimer_message((select id from msg))$$, 'auteur');
select pg_temp.comme('cccccccc-0000-0000-0000-000000000003');
do $$ begin
  assert (select count(*) from pl_messages) = 0, 'Carl ne voit rien';
end $$;
select pg_temp.doit_echouer(
  $$select pl_ecrire_message((select val::bigint from t where cle='match'), 'salut')$$, 'pas partie');
select pg_temp.doit_echouer($$select pl_reagir((select id from msg), '🔥')$$, 'pas partie');
select pg_temp.comme('aaaaaaaa-0000-0000-0000-000000000001');

-- Joker : 2 par pool, jouer/reprendre, fermé une fois le match commencé
do $$ begin
  assert pl_jouer_joker((select val::bigint from t where cle='match'), true) = 1, 'il reste 1 joker';
  assert pl_jouer_joker((select val::bigint from t where cle='match'), true) = 1, 'rejouer ne compte pas double';
  assert (select count(*) from pl_jokers) = 1, 'joker visible';
  assert pl_jouer_joker((select val::bigint from t where cle='match'), false) = 2, 'joker repris';
  assert pl_jouer_joker((select val::bigint from t where cle='match'), true) = 1, 'joker rejoué';
end $$;
select pg_temp.comme('cccccccc-0000-0000-0000-000000000003');
select pg_temp.doit_echouer($$select pl_jouer_joker((select val::bigint from t where cle='match'), true)$$, 'pas partie');
select pg_temp.doit_echouer($$select pl_lien_public((select val::uuid from t where cle='pool'), true)$$, 'créateur');
select pg_temp.doit_echouer($$select pl_terminer_pool((select val::uuid from t where cle='pool'), true)$$, 'créateur');
select pg_temp.comme('aaaaaaaa-0000-0000-0000-000000000001');
-- Page publique : un lien de 10 caractères, stable, retiré sur demande
do $$
declare l text;
begin
  l := pl_lien_public((select val::uuid from t where cle='pool'), true);
  assert length(l) = 10, 'lien de 10 caractères';
  assert pl_lien_public((select val::uuid from t where cle='pool'), true) = l, 'même lien la 2e fois';
  assert pl_lien_public((select val::uuid from t where cle='pool'), false) is null, 'lien retiré';
  assert (select lien_public from pl_pools where id = (select val::uuid from t where cle='pool')) is null, 'plus de lien';
end $$;
-- Pointage choisi par le créateur : défaut = province, demi-points permis
do $$ begin
  assert (select (pointage ->> 'passe_an')::numeric from pl_pools where id = (select val::uuid from t where cle='pool')) = 0.5, 'défaut province';
  perform pl_regler_pointage((select val::uuid from t where cle='pool'), '{"but": 3, "passe": 1.5, "but_an": 0, "passe_an": 0, "but_dn": 1, "passe_dn": 0.5, "but_gagnant": 2, "chapeau": 4, "devine": 1}'::jsonb);
  assert (select (pointage ->> 'passe')::numeric from pl_pools where id = (select val::uuid from t where cle='pool')) = 1.5, 'pointage enregistré';
end $$;
select pg_temp.doit_echouer($$select pl_regler_pointage((select val::uuid from t where cle='pool'), '{"but": 0.3, "passe": 1, "but_an": 0, "passe_an": 0, "but_dn": 0, "passe_dn": 0, "but_gagnant": 0, "chapeau": 0, "devine": 0}'::jsonb)$$, 'demi-point');

-- Pool de la province : le serveur écrit et note, tout le monde voit le classement
reset role;
insert into pl_province_choix (user_id, saison, jour, nhl_game_id, debut, joueur_nhl_id, joueur_nom, equipe) values
  ('aaaaaaaa-0000-0000-0000-000000000001', '20262027', '2026-12-20', 501, now() - interval '4 hours', 8480018, 'Nick Suzuki', 'MTL'),
  ('bbbbbbbb-0000-0000-0000-000000000002', '20262027', '2026-12-20', 501, now() - interval '4 hours', 8481540, 'Cole Caufield', 'MTL'),
  ('cccccccc-0000-0000-0000-000000000003', '20262027', '2026-12-20', 502, now() - interval '4 hours', 8478402, 'Connor McDavid', 'EDM'),
  ('aaaaaaaa-0000-0000-0000-000000000001', '20262027', '2026-12-20', 502, now() - interval '4 hours', 8478402, 'Connor McDavid', 'EDM'),
  ('bbbbbbbb-0000-0000-0000-000000000002', '20262027', '2026-12-21', 503, now() + interval '5 hours', 8481540, 'Cole Caufield', 'MTL');
update pl_province_choix set joker = true where joueur_nhl_id = 8481540 and jour = '2026-12-20';
insert into pl_province_pronos (user_id, saison, jour, nhl_game_id, debut, score_vis, score_dom) values
  ('aaaaaaaa-0000-0000-0000-000000000001', '20262027', '2026-12-20', 501, now() - interval '4 hours', 2, 4),
  ('cccccccc-0000-0000-0000-000000000003', '20262027', '2026-12-20', 501, now() - interval '4 hours', 1, 4),
  ('bbbbbbbb-0000-0000-0000-000000000002', '20262027', '2026-12-21', 503, now() + interval '5 hours', 3, 1);
do $$ begin
  assert pl_province_noter_pronos(501, 2, 4) = 2, '2 pointages devinés notés';
  assert (select bonus from pl_province_pronos where user_id = 'aaaaaaaa-0000-0000-0000-000000000001') = 2, 'pile : +2';
  assert (select bonus from pl_province_pronos where user_id = 'cccccccc-0000-0000-0000-000000000003') = 0, 'pas pile : 0';
end $$;
do $$ begin
  assert pl_province_noter(501, '{"8480018": {"b": 3, "a": 1, "an": 1, "p": 11}, "8481540": {"a": 2, "pa": 1, "p": 2.5}}'::jsonb) = 2, '2 choix notés';
  assert pl_province_noter(501, '{"8480018": {"b": 9}}'::jsonb) = 0, 'pas noté deux fois';
  assert pl_province_noter(502, '{}'::jsonb) = 2, 'match annulé : 0 pt';
  assert (select points from pl_province_choix where joueur_nhl_id = 8480018) = 11, '3 buts dont 1 AN, 1 passe, tour du chapeau';
  assert (select buts_an from pl_province_choix where joueur_nhl_id = 8480018) = 1, 'but en AN';
  assert (select points from pl_province_choix where joueur_nhl_id = 8481540 and jour = '2026-12-20') = 5, 'joker : 2,5 x 2';
  assert (select bool_and(annule) from pl_province_choix where nhl_game_id = 502), 'match annulé noté';
  assert not (select annule from pl_province_choix where nhl_game_id = 501 limit 1), 'match joué pas annulé';
end $$;
set role authenticated;
select pg_temp.comme('aaaaaaaa-0000-0000-0000-000000000001');
do $$ begin
  assert (select count(*) from pl_province_classement('20262027')) = 3, 'classement de 3';
  assert (select choix from pl_province_classement('20262027') where pseudo = 'Alice') = 1, '2 joueurs le même soir : 1 soir joué';
  assert (select points from pl_province_classement('20262027') where pseudo = 'Alice') = 13, 'Alice : 11 + 2 du pointage deviné';
  assert (select count(*) from pl_province_pronos) = 2, 'le pointage futur de Bob reste caché';
  assert (select pseudo from pl_province_classement('20262027') where rang = 1) = 'Alice', 'Alice 1re';
  assert (select moi from pl_province_classement('20262027') where rang = 1), 'ma ligne marquée';
  assert (select participants from pl_province_classement('20262027') limit 1) = 3, '3 participants';
  assert (select count(*) from pl_province_classement('20262027', '2026-12-21', '2026-12-27')) = 1, 'semaine suivante';
  assert (select count(*) from pl_province_choix) = 4, 'le choix futur de Bob reste caché';
  assert (select nb from pl_province_populaires('2026-12-20') limit 1) = 2, 'populaires';
end $$;
select pg_temp.doit_echouer($$select pl_province_noter(501, '{}'::jsonb)$$, 'permission');
set role anon;
do $$ begin
  assert (select count(*) from pl_province_classement('20262027')) = 3, 'classement visible sans compte';
end $$;
set role authenticated;

-- Bracket : la fonction Netlify écrit (rôle service), chacun voit le sien
-- avant la série, tout le monde après.
reset role;
insert into pl_bracket (pool_id, user_id, saison, lettre, ronde, gagnant, matchs, debut) values
  ((select val::uuid from t where cle='pool'), 'aaaaaaaa-0000-0000-0000-000000000001', '20262027', 'A', 1, 'MTL', 6, now() + interval '1 day'),
  ((select val::uuid from t where cle='pool'), 'bbbbbbbb-0000-0000-0000-000000000002', '20262027', 'A', 1, 'TOR', 7, now() + interval '1 day'),
  ((select val::uuid from t where cle='pool'), 'bbbbbbbb-0000-0000-0000-000000000002', '20262027', 'B', 1, 'BOS', 4, now() - interval '1 day');
set role authenticated;
select pg_temp.comme('aaaaaaaa-0000-0000-0000-000000000001');
do $$ begin
  assert (select count(*) from pl_bracket) = 2, 'Alice : le sien + la série commencée de Bob';
  assert (select count(*) from pl_bracket_faits((select val::uuid from t where cle='pool'))) = 2, 'qui a prédit la série A';
  assert (select count(*) from pl_bracket where lettre = 'A') = 1, 'pas le choix de Bob pour A';
end $$;

-- Correction après le match : le match revient « à calculer »
reset role;
update pl_matchs set statut = 'termine', date_match = now() - interval '3 hours';
set role authenticated;
select pl_corriger_choix((select val::bigint from t where cle='match'),
  'bbbbbbbb-0000-0000-0000-000000000002', 1, 'Nick Suzuki', 'MTL');
do $$ begin
  assert (select statut from pl_matchs) = 'a_venir', 'match à recalculer';
  assert (select joueur_nom from pl_choix where user_id = 'bbbbbbbb-0000-0000-0000-000000000002') = 'Nick Suzuki', 'choix corrigé';
end $$;
-- Les choix des autres restent fermés une fois le match commencé
select pg_temp.doit_echouer(
  $$select pl_faire_choix((select val::bigint from t where cle='match'), 20, 'Joueur', 'MTL')$$, 'commencé');
select pg_temp.doit_echouer($$select pl_jouer_joker((select val::bigint from t where cle='match'), false)$$, 'commencé');
-- Match commencé : le pointage deviné est fermé et tout le monde voit ceux des autres
select pg_temp.doit_echouer(
  $$select pl_faire_pronostic((select val::bigint from t where cle='match'), 2, 2)$$, 'commencé');
do $$ begin
  assert (select count(*) from pl_pronostics) = 2, 'les deux pointages visibles après le début';
  assert (select count(*) from pl_pronostics_faits((select val::uuid from t where cle='pool'))) = 0,
         'plus rien d''ouvert';
end $$;

-- Séries : on ne peut remplacer qu'une équipe éliminée
select pg_temp.doit_echouer(
  $$select pl_remplacer_equipe((select val::uuid from t where cle='pool'), 'MTL', 'TOR')$$, 'ne changent pas');
insert into t select 'series', pl_creer_pool('Pool des séries', 'series', array['MTL','BOS']);
select pg_temp.doit_echouer(
  $$select pl_remplacer_equipe((select val::uuid from t where cle='series'), 'MTL', 'TOR')$$, 'éliminée');
reset role;
update pl_pools set equipes_eliminees = array['MTL','OTT'] where nom = 'Pool des séries';
set role authenticated;
select pg_temp.doit_echouer(
  $$select pl_remplacer_equipe((select val::uuid from t where cle='series'), 'MTL', 'OTT')$$, 'éliminée aussi');
select pl_remplacer_equipe((select val::uuid from t where cle='series'), 'MTL', 'TOR');
do $$ begin
  assert (select equipes from pl_pools where nom = 'Pool des séries') = array['BOS','TOR'], 'MTL remplacé par TOR';
end $$;

-- Bob quitte, Alice supprime : tout part en cascade
select pg_temp.comme('bbbbbbbb-0000-0000-0000-000000000002');
select pl_quitter_pool((select val::uuid from t where cle='pool'));
select pg_temp.comme('aaaaaaaa-0000-0000-0000-000000000001');
-- Temple : le créateur termine son pool, puis le rouvre
select pl_terminer_pool((select val::uuid from t where cle='pool'), true);
do $$ begin
  assert (select statut from pl_pools where id = (select val::uuid from t where cle='pool')) = 'termine', 'pool terminé';
end $$;
select pl_terminer_pool((select val::uuid from t where cle='pool'), false);
select pl_supprimer_pool((select val::uuid from t where cle='pool'));
reset role;
do $$ begin
  assert (select count(*) from pl_matchs) = 0, 'matchs supprimés en cascade';
  assert (select count(*) from pl_choix) = 0, 'choix supprimés en cascade';
  assert (select count(*) from pl_pronostics) = 0, 'pointages devinés supprimés en cascade';
  assert (select count(*) from pl_messages) = 0, 'messages supprimés en cascade';
  assert (select count(*) from pl_bracket) = 0, 'bracket supprimé en cascade';
  assert (select count(*) from pl_jokers) = 0, 'jokers supprimés en cascade';
end $$;
-- Pool saison + séries
select pg_temp.comme('aaaaaaaa-0000-0000-0000-000000000001');
do $$ declare v uuid; begin
  v := pl_creer_pool('Pool de l''année', 'complet', array['MTL','TOR']);
  assert (select type from pl_pools where id = v) = 'complet', 'pool saison + séries';
end $$;
select pg_temp.doit_echouer($$select pl_creer_pool('Mon pool', 'autre', array['MTL'])$$, 'Type de pool inconnu');
-- Messages des usagers
set role authenticated;
select pg_temp.comme('aaaaaaaa-0000-0000-0000-000000000001');
select pl_envoyer_retour('bug', 'Le bouton ne marche pas', '/pools', 'iPhone');
select pg_temp.doit_echouer($$select pl_envoyer_retour('bug', 'a')$$, 'quelques mots');
select pg_temp.doit_echouer($$select pl_envoyer_retour('spam', 'allo allo')$$, 'Type de message inconnu');
select pg_temp.doit_echouer($$select * from pl_admin_retours()$$, 'Réservé à l''admin');
do $$ begin assert (select count(*) from pl_retours) = 0, 'les messages restent cachés'; end $$;
select 'SCÉNARIO RÉUSSI' as resultat;
