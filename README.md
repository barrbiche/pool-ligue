# Pool Ligue

Plateforme de pools de hockey entre amis. N'importe qui crée un pool, choisit
ses équipes de la LNH et invite sa gang avec un lien. À chaque match d'une
équipe suivie, chaque membre choisit **un joueur**, à tour de rôle. Les points
se calculent tout seuls après le match.

- **Saison régulière** ou **séries éliminatoires**
- Pointage : 2 pts par but, 1 pt par passe, +3 pour un tour du chapeau
- Pointage deviné : chacun devine le pointage final du match (prolongation et
  tirs de barrage compris), +2 pts si exact. Caché aux autres jusqu'au match.
- Blessures (source non officielle ESPN) et forme des joueurs (5 derniers
  matchs) dans le sélecteur, la fiche joueur et l'onglet LNH du pool.
- Trash talk : messages et réactions sous chaque match (l'auteur ou le
  créateur du pool peut supprimer un message).
- La une du pool (manchettes automatiques), page de chaque membre, images à
  partager (mon match, classement).
- Bracket des séries (pools de séries) : gagnant et nombre de matchs de chaque
  série, classement à part.
- Joker x2 : 2 par membre et par pool, les points d'un match comptent double.
- Badges à collectionner sur la page de chaque membre.
- Temple de la renommée : le créateur termine le pool, le champion a sa
  bannière dans Mes pools.
- Résumé de la semaine : notification le lundi matin (`resume-semaine`).
- Page publique : lien `/p/xxxxxxxxxx` activé par le créateur (pseudos et
  points seulement, jamais le code d'invitation).
- **Pool de la province** (`/province`) : grand pool public, un joueur par soir
  parmi tous les matchs, classement de la semaine et de la saison.
- Buts en avantage (AN) et en désavantage numérique (DN) : stats, trophées, badges.
- Pages ouvertes sans compte : Scores, Joueurs, Classement, fiches, Province,
  Confidentialité. Connexion avec Google (à activer dans Supabase).
- Un seul cron (`orchestre`, aux 15 min) qui s'arrête tout de suite quand aucun
  match n'est proche. Caches : stats 30 min, direct 1 min.
- Onglet **Stats** de chaque pool : trophées (buts, passes, pointages devinés,
  séries...), joueurs fétiches, joueurs les plus choisis, feuille de stats.
- Rotation : celui qui choisit en premier passe dernier au match suivant
- Délais : 30 min par place (le dernier a jusqu'à 30 min avant le match, le 1er
  jamais plus de 6 h avant). Délai manqué = joueur du match d'avant, sinon le
  meilleur pointeur encore libre.
- Séries : quand une équipe suivie est éliminée, le créateur la remplace.
- Page **Ce soir** : matchs du jour en direct, tes pools en un coup d'œil (ton
  tour, ton rang, les points provisoires de ton joueur), meneurs, classement.
- Pages **Scores** (par journée, buts et passeurs), **Classement** (divisions,
  associations, ligue) et **Joueurs** (tous les patineurs, fiche complète).
- Pendant un match, le pool montre le pointage et les points provisoires de
  chaque choix; les points officiels sont calculés après le match.

## Pile technique

- React 19 + Vite (site mobile d'abord, polices hébergées avec le site)
- Supabase (base de données, comptes, mises à jour en direct des choix)
- Netlify (hébergement, fonctions, tâches planifiées)
- API publique non officielle `api-web.nhle.com`

## Mise en ligne

### 1. Base de données (une seule fois)

Dans Supabase > SQL Editor (le même projet que le pool familial), colle et roule
`supabase/schema.sql`. Toutes les tables commencent par `pl_` : rien du pool
familial n'est touché. Le script peut être relancé sans danger.

Base créée avant le pointage deviné : roule aussi `supabase/ajout-pointage-devine.sql`
(une fois, relançable). Sans lui, le site marche, mais sans pointage deviné.
Même chose pour `supabase/ajout-vestiaire-bracket.sql` (trash talk et bracket)
et `supabase/ajout-joker-temple-public.sql` (joker, temple, page publique),
puis `supabase/ajout-province-an.sql` (pool de la province, buts AN/DN).

Dans Supabase > Authentication > URL Configuration, ajoute l'adresse du nouveau
site dans **Redirect URLs** (ex. `https://pool-ligue.netlify.app/**`), sinon les
liens de confirmation de compte et de mot de passe oublié ne marchent pas.

### 2. Netlify

Crée un site relié à ce repo. Variables d'environnement :

```
VITE_SUPABASE_URL        # même valeur que le pool familial
VITE_SUPABASE_ANON_KEY   # même valeur que le pool familial
SUPABASE_URL             # même URL
SUPABASE_SECRET_KEY      # clé service_role, jamais côté navigateur
VAPID_PUBLIC_KEY         # mêmes clés que le pool familial
VAPID_PRIVATE_KEY
VITE_VAPID_PUBLIC_KEY    # optionnel : par défaut, la clé publique du pool familial
```

### 3. Développement

```bash
npm install
npm run dev      # le site (fichier .env avec les deux VITE_SUPABASE_...)
npm test         # tests de la logique (rotation, pointage, séries, assignation)
npm run lint
```

`tests/schema.sh` teste `supabase/schema.sql` au complet dans un Postgres local
(port 5433) qui imite Supabase : création, invitation, tours, joueurs pris ou
bloqués, corrections, séries, sécurité.

## Tâches planifiées (Netlify)

| Fonction | Quand | Rôle |
|---|---|---|
| `creer-matchs` | aux 3 h | crée les matchs des 30 prochains jours, suit les reports, annule les matchs de séries qui n'auront pas lieu, note les équipes éliminées |
| `calculer-points` | aux 15 min | calcule les points des matchs finis, envoie le résultat à chacun |
| `auto-assigner` | aux 15 min | assigne un joueur à qui a manqué son délai |
| `rappels` | aux 15 min | « c'est ton tour » dans les 24 h avant le match |

Fonctions appelées par le site : `roster`, `classement-nhl`, `meneurs-lnh`,
`joueurs-lnh` (tous les patineurs, page Joueurs), `joueur` (fiche complète),
`scores` (matchs d'une journée en direct, buts et passeurs),
`preparer-pool` (matchs créés tout de suite après la création d'un pool),
`notifier-tour`, `recalculer`, `push-abonner`, `push-desabonner`, `push-test`.

## Séries éliminatoires

- Les matchs 1 à 4 d'une série sont créés d'avance. Les matchs 5, 6 et 7
  seulement quand ils sont confirmés (tous les matchs d'avant joués, série pas
  encore gagnée). Pas de choix ni de rappel pour un match qui n'aura pas lieu.
- Une équipe est éliminée quand un adversaire a gagné 4 matchs contre elle, ou
  quand le classement la met hors course avant les séries.

## Ménager l'API de la LNH

L'API est gratuite et non documentée. Un même match qui sert à plusieurs pools
n'est demandé qu'une fois; les calendriers sont lus une fois par équipe; tout ce
que le site lit passe par le cache de Netlify (15 min). Un échec n'est jamais
mis en cache.

Projet indépendant, sans lien avec la Ligue nationale de hockey. Le site affiche
les logos et les photos officielles servis par assets.nhle.com : à revoir avant
de rendre le site payant.
