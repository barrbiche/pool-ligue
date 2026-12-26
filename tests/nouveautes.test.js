// Blessures, forme, la une, bracket.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { abbrevLnh, normaliserBlessures } from '../netlify/functions/blessures-lnh.js'
import { calculerForme, derniersMatchs } from '../netlify/functions/forme.js'
import { normaliserSerie, validerPrediction, chargerBracket } from '../netlify/functions/_bracket.js'
import { enregistrerPrediction } from '../netlify/functions/bracket-choix.js'
import { etatForme, indexBlessures, texteBlessure, trouverBlessure } from '../src/lib/joueursInfos.js'
import { manchettes } from '../src/lib/une.js'
import { classementBracket, pointsPrediction } from '../src/lib/bracket.js'

test('blessures : équipes ESPN converties, statut et blessure en français', () => {
  const data = {
    injuries: [
      {
        displayName: 'Tampa Bay Lightning',
        injuries: [
          { status: 'Day-To-Day', date: '2026-12-10T19:18Z', athlete: { displayName: 'Brayden Point', team: { abbreviation: 'TB' } }, details: { type: 'Lower Body', returnDate: '2026-12-27' } },
          { status: 'Out', athlete: { displayName: 'Inconnu', team: { abbreviation: 'XYZ' } } },
        ],
      },
      { injuries: [{ status: 'Injured Reserve', athlete: { displayName: 'Kirby Dach', team: { abbreviation: 'MTL' } }, details: { type: 'Knee' } }] },
    ],
  }
  const b = normaliserBlessures(data)
  assert.equal(b.length, 2)
  assert.deepEqual(b[0], { nom: 'Brayden Point', equipe: 'TBL', statut: 'Incertain', blessure: 'bas du corps', retour: '2026-12-27', depuis: '2026-12-10T19:18Z' })
  assert.equal(b[1].statut, 'Liste des blessés')
  assert.equal(abbrevLnh('NJ'), 'NJD')
  assert.equal(abbrevLnh('MTL'), 'MTL')
  const index = indexBlessures(b)
  assert.equal(trouverBlessure(index, 'Kirby Dach', 'MTL').blessure, 'genou')
  assert.equal(trouverBlessure(index, 'Kirby Dach', 'TOR'), null)
  assert.match(texteBlessure(b[0]), /^Incertain \(bas du corps\), retour prévu le 27 déc/)
})

test('forme : 5 derniers matchs finis, points par match et séquence', () => {
  const cal = {
    games: [
      ...[1, 2, 3, 4, 5, 6].map((i) => ({ id: i, gameType: 2, gameState: 'OFF', startTimeUTC: `2026-12-0${i}T00:00:00Z` })),
      { id: 7, gameType: 2, gameState: 'FUT', startTimeUTC: '2026-12-20T00:00:00Z' },
      { id: 8, gameType: 1, gameState: 'OFF', startTimeUTC: '2026-09-20T00:00:00Z' },
    ],
  }
  assert.deepEqual(derniersMatchs(cal).map((g) => g.id), [2, 3, 4, 5, 6])
  const box = (stats) => ({ playerByGameStats: { homeTeam: { forwards: stats.map(([playerId, goals, assists]) => ({ playerId, goals, assists })) } } })
  const f = calculerForme([box([[1, 0, 0]]), box([[1, 1, 0], [2, 0, 0]]), box([[2, 0, 0]]), box([[1, 0, 1], [2, 0, 0]]), box([[1, 2, 0], [2, 0, 0]])])
  assert.deepEqual(f[1].parMatch, [0, 1, null, 1, 2])
  assert.equal(f[1].pts, 4)
  assert.equal(f[1].serie, 3) // le match manqué ne coupe pas la séquence
  assert.equal(f[1].mj, 4)
  assert.equal(etatForme(f[1]), 'chaud')
  assert.equal(etatForme(f[2]), 'froid')
})

const membres = [
  { user_id: 'a', pseudo: 'Alice', couleur: '#111' },
  { user_id: 'b', pseudo: 'Bob', couleur: '#222' },
  { user_id: 'c', pseudo: 'Carl', couleur: '#333' },
]
const r = (match_id, user_id, points, extra = {}) => ({ match_id, user_id, points, buts: 0, passes: points - (extra.bonus || 0), joueur_nom: `J${user_id}`, bonus: 0, ...extra })

test('la une : changement de meneur, tour du chapeau, pointage exact, blanchissages', () => {
  const matchs = [1, 2, 3].map((id) => ({ id, statut: 'termine', equipe_vis: 'TOR', equipe_dom: 'MTL', score_vis: 2, score_dom: 4 }))
  const resultats = [
    r(1, 'a', 5), r(1, 'b', 2), r(1, 'c', 0),
    r(2, 'a', 1), r(2, 'b', 3), r(2, 'c', 0),
    r(3, 'a', 0), r(3, 'b', 11, { tour_chapeau: true, buts: 3 }), r(3, 'c', 2, { bonus: 2 }),
  ]
  const pronostics = [{ match_id: 3, user_id: 'c', score_vis: 2, score_dom: 4 }]
  const { match, manchettes: m } = manchettes({ membres, matchs, resultats, pronostics })
  assert.equal(match.id, 3)
  assert.deepEqual(m.map((x) => x.icone), ['👑', '🎩', '🎯', '🧊'])
  assert.equal(m[3].titre, '3e blanchissage de suite pour Carl') // le bonus ne compte pas comme un point de joueur
  assert.equal(m[0].titre, 'Bob prend la tête!')
  assert.equal(m[0].texte, '16 points, 10 de plus que le 2e.')
  assert.equal(m[2].texte, 'Carl avait deviné 2–4.')
  const sansChapeau = manchettes({ membres, matchs: matchs.slice(0, 2), resultats, pronostics }).manchettes
  assert.ok(sansChapeau.some((x) => x.titre === '2e blanchissage de suite pour Carl'))
})

test('bracket : série normalisée, prédictions validées, points', () => {
  const s = normaliserSerie(
    { seriesLetter: 'B', playoffRound: 1, seriesAbbrev: 'R1', topSeedWins: 3, bottomSeedWins: 4, winningTeamId: 8, topSeedRankAbbrev: 'D2',
      topSeedTeam: { id: 14, abbrev: 'TBL' }, bottomSeedTeam: { id: 8, abbrev: 'MTL' } },
    { neededToWin: 4, games: [{ startTimeUTC: '2026-04-21T23:00:00Z' }, { startTimeUTC: '2026-04-19T21:45:00Z' }] }
  )
  assert.equal(s.gagnant, 'MTL')
  assert.equal(s.matchs, 7)
  assert.equal(s.debut, '2026-04-19T21:45:00Z')
  assert.equal(pointsPrediction(s, { gagnant: 'MTL', matchs: 7 }), 3)
  assert.equal(pointsPrediction(s, { gagnant: 'MTL', matchs: 6 }), 2)
  assert.equal(pointsPrediction(s, { gagnant: 'TBL', matchs: 7 }), 0)

  const avant = new Date('2026-04-18T12:00:00Z')
  const ouverte = { ...s, gagnant: null, matchs: 0 }
  assert.equal(validerPrediction(ouverte, 'MTL', 6, avant), null)
  assert.match(validerPrediction(ouverte, 'BOS', 6, avant), /une des deux équipes/)
  assert.match(validerPrediction(ouverte, 'MTL', 8, avant), /4 à 7/)
  assert.match(validerPrediction(ouverte, 'MTL', 6, new Date('2026-04-20T00:00:00Z')), /commencée/)
  assert.match(validerPrediction({ ...ouverte, debut: null }, 'MTL', 6, avant), /horaire/)

  const c = classementBracket(membres, [s], [
    { user_id: 'a', lettre: 'B', gagnant: 'MTL', matchs: 7 },
    { user_id: 'b', lettre: 'B', gagnant: 'MTL', matchs: 5 },
    { user_id: 'c', lettre: 'B', gagnant: 'TBL', matchs: 7 },
  ])
  assert.deepEqual(c.map((x) => [x.pseudo, x.points, x.rang]), [['Alice', 3, 1], ['Bob', 2, 2], ['Carl', 0, 3]])
})

test('bracket : pas encore de séries → fermé; prédiction enregistrée seulement par un membre', async () => {
  assert.deepEqual(await chargerBracket(async () => null, '20262027'), { ouvert: false, series: [] })

  const lire = async (url) =>
    url.includes('playoff-bracket/2027')
      ? { series: [{ seriesLetter: 'A', playoffRound: 1, topSeedTeam: { id: 1, abbrev: 'MTL' }, bottomSeedTeam: { id: 2, abbrev: 'TOR' }, topSeedWins: 0, bottomSeedWins: 0 }] }
      : { neededToWin: 4, games: [{ startTimeUTC: '2027-04-18T23:00:00Z' }] }
  const ecrits = []
  const supabase = {
    from: (table) => {
      const q = {
        filtres: {},
        select: () => q,
        eq: (k, v) => ((q.filtres[k] = v), q),
        maybeSingle: async () => {
          if (table === 'pl_pools') return { data: { id: 'P', saison: '20262027' } }
          if (table === 'pl_membres') return { data: q.filtres.user_id === 'a' ? { user_id: 'a' } : null }
          return { data: null }
        },
        upsert: async (ligne) => (ecrits.push(ligne), { error: null }),
      }
      return q
    },
  }
  const maintenant = new Date('2027-04-15T12:00:00Z')
  const corps = { pool_id: 'P', lettre: 'A', gagnant: 'MTL', matchs: 6 }
  assert.equal((await enregistrerPrediction({ supabase, user: null, corps, lire, maintenant })).statut, 401)
  assert.equal((await enregistrerPrediction({ supabase, user: { id: 'z' }, corps, lire, maintenant })).statut, 403)
  const ok = await enregistrerPrediction({ supabase, user: { id: 'a' }, corps, lire, maintenant })
  assert.equal(ok.statut, 200)
  assert.equal(ecrits[0].debut, '2027-04-18T23:00:00Z')
  assert.equal(ecrits[0].ronde, 1)
  const tard = await enregistrerPrediction({ supabase, user: { id: 'a' }, corps, lire, maintenant: new Date('2027-04-19T00:00:00Z') })
  assert.equal(tard.statut, 400)
})

test('résumé de la semaine : points, rang, remontée et meilleur choix', async () => {
  const { resumeSemaine } = await import('../netlify/functions/resume-semaine.js')
  const maintenant = new Date('2026-12-21T14:07:00Z')
  const jour = (j) => new Date(maintenant.getTime() - j * 864e5).toISOString()
  const pools = [{ id: 'P', nom: 'Le chalet' }, { id: 'Q', nom: 'Bureau' }]
  const membres = [
    { pool_id: 'P', user_id: 'a' }, { pool_id: 'P', user_id: 'b' }, { pool_id: 'P', user_id: 'c' },
    { pool_id: 'Q', user_id: 'a' },
  ]
  const matchs = [
    { id: 1, pool_id: 'P', statut: 'termine', date_match: jour(12) },
    { id: 2, pool_id: 'P', statut: 'termine', date_match: jour(3) },
    { id: 3, pool_id: 'P', statut: 'termine', date_match: jour(1) },
    { id: 9, pool_id: 'Q', statut: 'termine', date_match: jour(20) }, // rien cette semaine dans Q
  ]
  const r = (match_id, user_id, points, joueur_nom = 'X') => ({ match_id, pool_id: 'P', user_id, points, joueur_nom })
  const resultats = [r(1, 'a', 1), r(1, 'b', 5), r(1, 'c', 3), r(2, 'a', 4, 'Suzuki'), r(2, 'b', 0), r(3, 'a', 3, 'Hutson'), r(3, 'c', 0)]
  const m = resumeSemaine({ pools, membres, matchs, resultats, maintenant })
  assert.equal(m.get('a').titre, 'Ta semaine dans Le chalet')
  assert.equal(m.get('a').corps, '+7 pts, 1er (monte de 2). Meilleur choix : Suzuki (4 pts)')
  assert.equal(m.get('a').url, '/pool/P?onglet=classement')
  assert.equal(m.get('b').corps, '+0 pt, 2e (descend de 1)')
})

test('page publique : aucun identifiant de compte, pseudos et points seulement', async () => {
  const { anonymiser } = await import('../netlify/functions/pool-public.js')
  const sortie = anonymiser({
    pool: { id: 'secret', nom: 'Chalet', type: 'saison', saison: '20262027', equipes: ['MTL'], statut: 'actif', code: 'ABC123', createur_id: 'uuid-a', lien_public: 'x' },
    membres: [{ user_id: 'uuid-b', couleur: '#222', rang: 1 }, { user_id: 'uuid-a', couleur: '#111', rang: 0 }],
    profils: [{ user_id: 'uuid-a', pseudo: 'Alice' }, { user_id: 'uuid-b', pseudo: 'Bob' }],
    matchs: [{ id: 1, pool_id: 'secret', statut: 'termine', date_match: 'd', equipe_dom: 'MTL', equipe_vis: 'TOR', score_dom: 3, score_vis: 1, ordre_choix: ['uuid-a'] }],
    resultats: [
      { match_id: 1, pool_id: 'secret', user_id: 'uuid-a', points: 3, buts: 1, passes: 1, tour_chapeau: false, joueur_nhl_id: 8, joueur_nom: 'Suzuki' },
      { match_id: 1, pool_id: 'secret', user_id: 'uuid-x', points: 9 }, // ancien membre
    ],
  })
  const texte = JSON.stringify(sortie)
  assert.doesNotMatch(texte, /uuid-|secret|ABC123/)
  assert.deepEqual(sortie.membres.map((m) => [m.user_id, m.pseudo]), [['m1', 'Alice'], ['m2', 'Bob']])
  assert.equal(sortie.resultats.length, 1)
  assert.equal(sortie.resultats[0].user_id, 'm1')
})

test('orchestre : ne fait rien quand aucun match n’est proche', async () => {
  const { planifier } = await import('../netlify/functions/orchestre.js')
  const t = new Date('2026-12-22T17:20:00Z') // 12 h 20 à Montréal
  const dans = (h) => new Date(t.getTime() + h * 3600e3).toISOString()
  assert.deepEqual(planifier({ prochainMatch: dans(30), plusVieuxEnCours: null, provinceEnAttente: false, maintenant: t }), { synchro: false, choix: false, points: false })
  assert.equal(planifier({ prochainMatch: dans(5), maintenant: t }).choix, true)
  assert.equal(planifier({ plusVieuxEnCours: dans(-2), maintenant: t }).points, true)
  assert.equal(planifier({ provinceEnAttente: true, maintenant: t }).points, true)
  assert.equal(planifier({ maintenant: new Date('2026-12-22T18:05:00Z') }).synchro, true)
  assert.equal(planifier({ maintenant: new Date('2026-12-22T18:20:00Z') }).synchro, false)
})

test('province : choix vérifié auprès de la LNH, verrouillé après le début', async () => {
  const { enregistrerChoixProvince, calculerProvince } = await import('../netlify/functions/_province.js')
  const lire = async (url) => {
    if (url.includes('/landing')) return { startTimeUTC: '2026-12-23T00:00:00Z', gameState: 'FUT', gameDate: '2026-12-22', season: 20262027, awayTeam: { abbrev: 'TOR' }, homeTeam: { abbrev: 'MTL' } }
    if (url.includes('/roster/MTL')) return { forwards: [{ id: 8480018, firstName: { default: 'Nick' }, lastName: { default: 'Suzuki' } }], defensemen: [] }
    if (url.includes('/roster/TOR')) return { forwards: [], defensemen: [] }
    if (url.includes('/score/2026-12-22')) return { games: soir.map((id) => ({ id })) }
    return null
  }
  let soir = [1, 2, 3]
  const ecrits = []
  let existant = null
  const supabase = {
    from: () => {
      const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: existant }), upsert: async (l) => (ecrits.push(l), { error: null }) }
      return q
    },
  }
  const avant = new Date('2026-12-22T20:00:00Z')
  assert.equal((await enregistrerChoixProvince({ supabase, user: null, corps: {}, lire, maintenant: avant })).statut, 401)
  const ok = await enregistrerChoixProvince({ supabase, user: { id: 'a' }, corps: { nhl_game_id: 1, joueur_nhl_id: 8480018 }, lire, maintenant: avant })
  assert.equal(ok.statut, 200)
  assert.deepEqual([ecrits[0].jour, ecrits[0].joueur_nom, ecrits[0].equipe, ecrits[0].saison], ['2026-12-22', 'Nick Suzuki', 'MTL', '20262027'])
  const pasLa = await enregistrerChoixProvince({ supabase, user: { id: 'a' }, corps: { nhl_game_id: 1, joueur_nhl_id: 999 }, lire, maintenant: avant })
  assert.match(pasLa.erreur, /ne joue pas/)
  // 12 matchs ce soir : le match 1 n'est pas dans le tirage des 5.
  const { matchsDuSoir } = await import('../netlify/functions/_pointage.js')
  soir = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
  const tirage = matchsDuSoir('2026-12-22', soir)
  assert.equal(tirage.length, 5)
  if (!tirage.includes(1)) {
    const hors = await enregistrerChoixProvince({ supabase, user: { id: 'a' }, corps: { nhl_game_id: 1, joueur_nhl_id: 8480018 }, lire, maintenant: avant })
    assert.match(hors.erreur, /5 matchs du soir/)
  }
  soir = [1, 2, 3]
  const tard = await enregistrerChoixProvince({ supabase, user: { id: 'a' }, corps: { nhl_game_id: 1, joueur_nhl_id: 8480018 }, lire, maintenant: new Date('2026-12-23T00:30:00Z') })
  assert.match(tard.erreur, /commencé/)

  // Notation : stats du boxscore + buts en AN, envoyées en une seule requête par match
  const appelsRpc = []
  const sb = {
    from: () => {
      const q = { select: () => q, is: () => q, lte: () => q, limit: async () => ({ data: [{ nhl_game_id: 7, debut: '2026-12-23T00:00:00Z' }, { nhl_game_id: 7, debut: '2026-12-23T00:00:00Z' }] }) }
      return q
    },
    rpc: async (nom, args) => (appelsRpc.push([nom, args]), { error: null }),
  }
  const lire2 = async (url) =>
    url.includes('/score/')
      ? { games: [{ id: 7, goals: [{ playerId: 10, teamAbbrev: 'MTL', strength: 'pp' }] }] }
      : { gameState: 'OFF', playerByGameStats: { homeTeam: { forwards: [{ playerId: 10, goals: 1, assists: 1 }] } } }
  const b = await calculerProvince({ supabase: sb, lire: lire2, maintenant: new Date('2026-12-23T04:00:00Z') })
  assert.deepEqual(b.notes, [7])
  assert.deepEqual(appelsRpc.map((a) => a[0]), ['pl_province_noter', 'pl_province_noter_pronos'])
  assert.deepEqual(appelsRpc[1][1], { p_game: 7, p_vis: null, p_dom: null })
  assert.deepEqual(appelsRpc[0][1], { p_game: 7, p_stats: { 10: { b: 1, a: 1, an: 1, dn: 0, pa: 0, pd: 0, bg: 1, p: 5 } } })
})

test('province : semaine du lundi au dimanche, saison de septembre à août', async () => {
  const { semaine, saisonDe } = await import('../src/lib/province.js')
  assert.deepEqual(semaine('2026-12-22'), { debut: '2026-12-21', fin: '2026-12-27' }) // mardi
  assert.deepEqual(semaine('2026-12-27'), { debut: '2026-12-21', fin: '2026-12-27' }) // dimanche
  assert.deepEqual(semaine('2026-12-22', -1), { debut: '2026-12-14', fin: '2026-12-20' })
  assert.equal(saisonDe('2026-12-22'), '20262027')
  assert.equal(saisonDe('2027-04-20'), '20262027')
  assert.equal(saisonDe('2027-09-30'), '20272028')
})

import { blessesImportants, joueursEnFeu, paquetsEquipes } from '../src/lib/joueursInfos.js'

test('équipes de ce soir en paquets de 4, triés et sans doublons', () => {
  assert.deepEqual(paquetsEquipes(['TOR', 'MTL', 'BOS', 'MTL', 'NYR', 'EDM']), [['BOS', 'EDM', 'MTL', 'NYR'], ['TOR']])
  assert.deepEqual(paquetsEquipes([]), [])
})

test('joueurs en feu : seulement les équipes de ce soir, les plus de points d’abord', () => {
  const joueurs = [
    { id: 1, nom: 'A', equipe: 'MTL', pts: 30 },
    { id: 2, nom: 'B', equipe: 'TOR', pts: 40 },
    { id: 3, nom: 'C', equipe: 'EDM', pts: 50 },
    { id: 4, nom: 'D', equipe: 'MTL', pts: 10 },
  ]
  const forme = {
    1: { pts: 6, mj: 5, serie: 3 },
    2: { pts: 6, mj: 5, serie: 5 },
    3: { pts: 9, mj: 5, serie: 5 },
    4: { pts: 4, mj: 2, serie: 2 },
  }
  const r = joueursEnFeu(forme, joueurs, ['MTL', 'TOR'])
  assert.deepEqual(r.map((j) => j.id), [2, 1])
  assert.equal(joueursEnFeu(null, joueurs, ['MTL']), null)
})

test('blessés importants : équipes de ce soir, les meilleurs pointeurs d’abord', () => {
  const joueurs = [
    { id: 1, nom: 'Kirby Dach', equipe: 'MTL', pts: 12 },
    { id: 2, nom: 'Morgan Rielly', equipe: 'TOR', pts: 20 },
  ]
  const blessures = [
    { nom: 'Kirby Dach', equipe: 'MTL', statut: 'Absent' },
    { nom: 'Inconnu Joueur', equipe: 'MTL', statut: 'Incertain' },
    { nom: 'Morgan Rielly', equipe: 'TOR', statut: 'Absent' },
    { nom: 'Connor McDavid', equipe: 'EDM', statut: 'Absent' },
  ]
  const r = blessesImportants(blessures, joueurs, ['MTL', 'TOR'])
  assert.deepEqual(r.map((b) => b.nom), ['Morgan Rielly', 'Kirby Dach', 'Inconnu Joueur'])
})

import { resumerBilan } from '../netlify/functions/orchestre.js'
import { problemes } from '../src/lib/qg.js'

test('journal du robot : rien quand il n’a rien fait, erreur quand une étape plante', () => {
  assert.equal(resumerBilan({}, { plan: {} }), null)
  assert.deepEqual(resumerBilan({}, { plan: {}, points: { notes: 3 } }), { niveau: 'info', message: 'OK : points' })
  const r = resumerBilan({}, { plan: {}, points: { erreur: 'HTTP 500' }, province: {} })
  assert.equal(r.niveau, 'erreur')
  assert.match(r.message, /points : HTTP 500/)
})

test('quartier général : liste les problèmes', () => {
  const ok = { robot: { maj: new Date().toISOString() }, matchs_en_retard: [], erreurs_24h: 0 }
  assert.deepEqual(problemes(ok, { tests: [{ nom: 'API', ok: true }] }), [])
  const mal = { robot: { maj: new Date(Date.now() - 3 * 3600e3).toISOString() }, matchs_en_retard: [{ id: 1 }], erreurs_24h: 2 }
  const p = problemes(mal, { tests: [{ nom: 'API de la LNH', ok: false, detail: 'HTTP 503' }] })
  assert.equal(p.length, 4)
  assert.match(p[0], /robot/)
})

import { calculerPointage, bonusPronostic, rangsAvantApres, phraseRang, reglesPointage } from '../netlify/functions/_commun.js'

test('pointage choisi par le créateur', () => {
  const defaut = { but: 2, passe: 1, but_an: 1, passe_an: 0.5, but_dn: 2, passe_dn: 1, but_gagnant: 1, chapeau: 3, devine: 2 }
  assert.deepEqual(reglesPointage(null), defaut)
  // Les vieux pools (4 valeurs) gardent leurs valeurs et prennent le défaut pour le reste
  assert.deepEqual(reglesPointage({ but: 3, passe: '2', chapeau: 99, devine: -1, passe_an: 0.7 }), { ...defaut, but: 3, passe: 2 })
  assert.equal(reglesPointage({ passe_an: 1.5 }).passe_an, 1.5)
  const r = reglesPointage({ but: 3, passe: 2, chapeau: 5, devine: 4, but_an: 0, but_dn: 0, passe_an: 0, passe_dn: 0, but_gagnant: 0 })
  assert.equal(calculerPointage(3, 1, r).points, 3 * 3 + 2 + 5)
  assert.equal(calculerPointage(1, 1).points, 3)
  assert.equal(calculerPointage(1, 1, reglesPointage(null), { an: 1, pan: 1, bg: 1 }).points, 3 + 1 + 0.5 + 1)
  assert.equal(bonusPronostic({ score_dom: 2, score_vis: 1 }, 2, 1, r), 4)
})

test('résumé du soir : rang avant et après le match', () => {
  const totaux = new Map([['a', 10], ['b', 12], ['c', 5]])
  const gains = new Map([['a', 4], ['b', 0], ['c', 0]])
  const r = rangsAvantApres(['a', 'b', 'c'], totaux, gains)
  assert.deepEqual(r.get('a'), { avant: 2, apres: 2, total: 10 })
  const r2 = rangsAvantApres(['a', 'b'], new Map([['a', 14], ['b', 12]]), new Map([['a', 4]]))
  assert.equal(r2.get('a').avant, 2)
  assert.equal(r2.get('a').apres, 1)
  assert.equal(phraseRang(r2.get('a')), 'Tu montes 1er!')
  assert.equal(phraseRang(r2.get('b')), 'Tu glisses 2e.')
  assert.equal(phraseRang({ avant: 1, apres: 1 }), 'Tu restes 1er.')
})

test('province : bonus AN, DN, but gagnant et tour du chapeau', async () => {
  const { detailProvince, butGagnant, pointsProvince } = await import('../netlify/functions/_pointage.js')
  const but = (equipe, joueur, force = 'ev', passes = [], type_periode = 'REG') => ({ equipe, joueur_id: joueur, force, passes: passes.map((id) => ({ id })), type_periode })
  // MTL 3, TOR 2 : le 3e but de MTL est le gagnant.
  const buts = [
    but('MTL', 10, 'pp', [48]),
    but('TOR', 34, 'ev'),
    but('MTL', 10, 'sh', [48]),
    but('TOR', 16, 'ev'),
    but('MTL', 48, 'ev', [10]),
  ]
  assert.equal(butGagnant(buts).joueur_id, 48)
  // Suzuki : 2 buts (2+2), 1 AN (+1), 1 DN (+2), 1 passe (+1) = 8
  assert.equal(detailProvince(buts, 10, true).points, 8)
  // Hutson : 1 but gagnant (2+1), 2 passes (1+1), passe AN (+0,5), passe DN (+1) = 6,5
  assert.equal(detailProvince(buts, 48, true).points, 6.5)
  // En direct : pas encore de but gagnant.
  assert.equal(detailProvince(buts, 48, false).points, 5.5)
  // Tirs de barrage : pas de but gagnant, le but en TB ne compte pas.
  const tb = [but('MTL', 10), but('TOR', 34), but('MTL', 10, 'ev', [], 'SO')]
  assert.equal(butGagnant(tb), null)
  assert.equal(detailProvince(tb, 10, true).points, 2)
  // Tour du chapeau : +3
  assert.equal(pointsProvince({ buts: 3, passes: 0 }), 9)
})

test('province : joker x2, 2 par saison, verrouillé au début du match', async () => {
  const { basculerJokerProvince } = await import('../netlify/functions/_province.js')
  const faux = ({ choix, autres }) => {
    const maj = []
    const chaine = (r) => {
      const q = { select: () => q, eq: () => q, neq: () => q, not: () => q, maybeSingle: async () => r, then: (ok) => ok(r) }
      return q
    }
    let n = 0
    return {
      maj,
      from: () => ({
        // 1er select : le choix; 2e : les jokers joués de la saison
        select: () => (n++ === 0 ? chaine({ data: choix, error: null }) : chaine({ data: Array.from({ length: autres }, (_, i) => ({ jour: `2026-11-0${i + 1}`, nhl_game_id: i })), error: null })),
        update: (v) => (maj.push(v), chaine({ error: null })),
      }),
    }
  }
  const user = { id: 'u1' }
  const maintenant = new Date('2026-12-26T20:00:00Z')
  const avenir = { debut: '2026-12-27T00:00:00Z', saison: '20262027', joker: false }
  let sb = faux({ choix: avenir, autres: 1 })
  let r = await basculerJokerProvince({ supabase: sb, user, corps: { jour: '2026-12-26', nhl_game_id: 5, joker: true }, maintenant })
  assert.equal(r.statut, 200)
  assert.equal(r.restants, 0)
  assert.equal(sb.maj[0].joker, true)
  sb = faux({ choix: avenir, autres: 2 })
  r = await basculerJokerProvince({ supabase: sb, user, corps: { jour: '2026-12-26', nhl_game_id: 5, joker: true }, maintenant })
  assert.equal(r.statut, 400)
  assert.equal(sb.maj.length, 0)
  // Retirer reste possible même avec 2 jokers ailleurs.
  r = await basculerJokerProvince({ supabase: faux({ choix: { ...avenir, joker: true }, autres: 2 }), user, corps: { jour: '2026-12-26', nhl_game_id: 5, joker: false }, maintenant })
  assert.equal(r.statut, 200)
  r = await basculerJokerProvince({ supabase: faux({ choix: { ...avenir, debut: '2026-12-26T19:00:00Z' }, autres: 0 }), user, corps: { jour: '2026-12-26', nhl_game_id: 5, joker: true }, maintenant })
  assert.equal(r.statut, 400)
  r = await basculerJokerProvince({ supabase: faux({ choix: null, autres: 0 }), user, corps: { jour: '2026-12-26', nhl_game_id: 5, joker: true }, maintenant })
  assert.equal(r.statut, 400)
})

test('province : 5 matchs du soir, le même tirage pour tous', async () => {
  const { matchsDuSoir } = await import('../netlify/functions/_pointage.js')
  const ids = [11, 12, 13, 14, 15, 16, 17, 18, 19, 20]
  const a = matchsDuSoir('2026-12-26', ids)
  assert.equal(a.length, 5)
  assert.deepEqual(matchsDuSoir('2026-12-26', [...ids].reverse()), a)
  assert.notDeepEqual(matchsDuSoir('2026-12-27', ids), a)
  assert.deepEqual(matchsDuSoir('2026-12-26', [3, 1]).sort(), [1, 3])
})

test('province : pointage deviné validé (pas d\'égalité, match du tirage, pas commencé)', async () => {
  const { enregistrerPronoProvince } = await import('../netlify/functions/_province.js')
  const lire = async (url) => {
    if (url.includes('/landing')) return { startTimeUTC: '2026-12-23T00:00:00Z', gameState: 'FUT', gameDate: '2026-12-22', season: 20262027 }
    if (url.includes('/score/')) return { games: [{ id: 1 }, { id: 2 }] }
    return null
  }
  const ecrits = []
  const supabase = { from: () => ({ upsert: async (l) => (ecrits.push(l), { error: null }) }) }
  const avant = new Date('2026-12-22T20:00:00Z')
  const user = { id: 'a' }
  assert.equal((await enregistrerPronoProvince({ supabase, user, corps: { nhl_game_id: 1, score_vis: 3, score_dom: 2 }, lire, maintenant: avant })).statut, 200)
  assert.deepEqual([ecrits[0].score_vis, ecrits[0].score_dom, ecrits[0].jour], [3, 2, '2026-12-22'])
  assert.match((await enregistrerPronoProvince({ supabase, user, corps: { nhl_game_id: 1, score_vis: 2, score_dom: 2 }, lire, maintenant: avant })).erreur, /gagnant/)
  assert.match((await enregistrerPronoProvince({ supabase, user, corps: { nhl_game_id: 9, score_vis: 3, score_dom: 2 }, lire, maintenant: avant })).erreur, /5 matchs/)
  assert.match((await enregistrerPronoProvince({ supabase, user, corps: { nhl_game_id: 1, score_vis: 3, score_dom: 2 }, lire, maintenant: new Date('2026-12-23T01:00:00Z') })).erreur, /commencé/)
})
