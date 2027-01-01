// Tests de la logique pure (aucun réseau, aucune base) : npm test
import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  calculerPointage,
  equipeEliminee,
  heureLimite,
  matchSeriesConfirme,
  pasMinutes,
  planifierMatchs,
  prochainAChoisir,
  recalculerOrdres,
  serieDecidee,
  statsDuBoxscore,
} from '../netlify/lib/commun.js'
import { candidatsEquipe, joueurAAssigner } from '../netlify/functions/auto-assigner.js'

const MAINTENANT = new Date('2026-12-18T15:00:00Z')
const dans = (heures) => new Date(MAINTENANT.getTime() + heures * 3600e3).toISOString()

test('pointage : 2 par but, 1 par passe, +3 pour un tour du chapeau', () => {
  assert.deepEqual(calculerPointage(0, 0), { tour_chapeau: false, points: 0 })
  assert.deepEqual(calculerPointage(1, 1), { tour_chapeau: false, points: 3 })
  assert.deepEqual(calculerPointage(2, 0), { tour_chapeau: false, points: 4 })
  assert.deepEqual(calculerPointage(3, 0), { tour_chapeau: true, points: 9 })
  assert.deepEqual(calculerPointage(3, 2), { tour_chapeau: true, points: 11 })
})

test('stats du boxscore : attaquants et défenseurs des deux équipes', () => {
  const stats = statsDuBoxscore({
    playerByGameStats: {
      awayTeam: { forwards: [{ playerId: 1, goals: 2, assists: 1 }], defense: [{ playerId: 2, goals: 0, assists: 2 }] },
      homeTeam: { forwards: [{ playerId: 3, goals: 0, assists: 0 }], defense: [], goalies: [{ playerId: 4 }] },
    },
  })
  assert.deepEqual(stats.get(1), { buts: 2, passes: 1 })
  assert.deepEqual(stats.get(2), { buts: 0, passes: 2 })
  assert.deepEqual(stats.get(3), { buts: 0, passes: 0 })
  assert.equal(stats.has(4), false) // les gardiens ne comptent pas
})

test("rotation : le 1er passe à la fin au match suivant", () => {
  const matchs = [1, 2, 3].map((id) => ({ id, date_match: dans(24 * id), statut: 'a_venir', ordre_choix: [] }))
  const ch = recalculerOrdres(matchs, new Set(), ['A', 'B', 'C'], MAINTENANT)
  assert.deepEqual(ch.map((c) => c.ordre), [['A', 'B', 'C'], ['B', 'C', 'A'], ['C', 'A', 'B']])
})

test('rotation : un match figé sert de point de départ et accueille un nouveau membre', () => {
  const matchs = [
    { id: 1, date_match: dans(-24), statut: 'termine', ordre_choix: ['B', 'C', 'A'] },
    { id: 2, date_match: dans(24), statut: 'a_venir', ordre_choix: ['C', 'A', 'B'] }, // déjà des choix
    { id: 3, date_match: dans(48), statut: 'a_venir', ordre_choix: [] },
  ]
  const ch = recalculerOrdres(matchs, new Set(['2']), ['A', 'B', 'C', 'D'], MAINTENANT)
  assert.deepEqual(ch, [
    { id: 2, ordre: ['C', 'A', 'B', 'D'] }, // D ajouté à la fin, l'ordre déjà prévu ne bouge pas
    { id: 3, ordre: ['A', 'B', 'D', 'C'] },
  ])
})

test('rotation : un membre retiré disparaît des matchs à venir', () => {
  const matchs = [{ id: 1, date_match: dans(24), statut: 'a_venir', ordre_choix: ['A', 'B', 'C'] }]
  const ch = recalculerOrdres(matchs, new Set(['1']), ['A', 'C'], MAINTENANT)
  assert.deepEqual(ch, [{ id: 1, ordre: ['A', 'C'] }])
})

test('rotation : les matchs annulés sont sautés', () => {
  const matchs = [
    { id: 1, date_match: dans(24), statut: 'a_venir', ordre_choix: [] },
    { id: 2, date_match: dans(48), statut: 'annule', ordre_choix: [] },
    { id: 3, date_match: dans(72), statut: 'a_venir', ordre_choix: [] },
  ]
  const ch = recalculerOrdres(matchs, new Set(), ['A', 'B'], MAINTENANT)
  assert.deepEqual(ch, [{ id: 1, ordre: ['A', 'B'] }, { id: 3, ordre: ['B', 'A'] }])
})

test('délais : 30 min par place, jamais plus de 6 h pour le 1er', () => {
  const match = dans(10)
  assert.equal(pasMinutes(4), 30)
  assert.equal((new Date(match) - heureLimite(match, 0, 4)) / 60000, 120)
  assert.equal((new Date(match) - heureLimite(match, 3, 4)) / 60000, 30)
  assert.equal(pasMinutes(20), 18)
  assert.equal((new Date(match) - heureLimite(match, 0, 20)) / 60000, 360)
})

test('prochain à choisir', () => {
  assert.equal(prochainAChoisir(['A', 'B', 'C'], new Set(['A'])), 'B')
  assert.equal(prochainAChoisir(['A', 'B'], new Set(['A', 'B'])), null)
})

const serie = (numero, haut, bas) => ({
  seriesStatus: { neededToWin: 4, topSeedWins: haut, bottomSeedWins: bas, gameNumberOfSeries: numero },
})

test('séries : les matchs 1 à 4 sont toujours confirmés', () => {
  assert.equal(matchSeriesConfirme(serie(1, 0, 0)), true)
  assert.equal(matchSeriesConfirme(serie(4, 1, 1)), true)
})

test('séries : un match 5 à 7 est confirmé seulement quand il est le prochain', () => {
  assert.equal(matchSeriesConfirme(serie(5, 2, 1)), false) // match 4 pas joué
  assert.equal(matchSeriesConfirme(serie(5, 2, 2)), true)
  assert.equal(matchSeriesConfirme(serie(5, 3, 1)), true)
  assert.equal(matchSeriesConfirme(serie(7, 3, 3)), true)
  assert.equal(matchSeriesConfirme(serie(6, 4, 1)), false) // série finie
  assert.equal(serieDecidee(serie(6, 4, 1)), true)
  assert.equal(serieDecidee(serie(6, 3, 2)), false)
})

const gameSerie = (dom, vis, scoreDom, scoreVis) => ({
  gameType: 3,
  gameState: 'OFF',
  homeTeam: { abbrev: dom, score: scoreDom },
  awayTeam: { abbrev: vis, score: scoreVis },
  seriesStatus: { neededToWin: 4 },
})

test('séries : une équipe est éliminée après 4 défaites contre le même adversaire', () => {
  const quatreDefaites = [
    gameSerie('MTL', 'TOR', 1, 3),
    gameSerie('MTL', 'TOR', 4, 2),
    gameSerie('TOR', 'MTL', 5, 1),
    gameSerie('TOR', 'MTL', 2, 1),
    gameSerie('MTL', 'TOR', 0, 3),
  ]
  assert.equal(equipeEliminee('MTL', quatreDefaites), true)
  assert.equal(equipeEliminee('MTL', quatreDefaites.slice(0, 4)), false)
  // A gagné sa 1re série, a perdu 1 match de la 2e : toujours en vie
  const gagne = [1, 2, 3, 4].map(() => gameSerie('MTL', 'TOR', 3, 1))
  assert.equal(equipeEliminee('MTL', [...gagne, gameSerie('MTL', 'BOS', 1, 2)]), false)
})

const game = (id, heures, dom, vis, extra = {}) => ({
  id,
  gameType: 2,
  gameState: 'FUT',
  gameScheduleState: 'OK',
  startTimeUTC: dans(heures),
  homeTeam: { abbrev: dom },
  awayTeam: { abbrev: vis },
  ...extra,
})

const poolSaison = { id: 'p1', type: 'saison', equipes: ['MTL'], date_debut: dans(-48) }

test('planification : crée seulement les matchs de saison à venir dans les 30 jours', () => {
  const calendriers = {
    MTL: [
      game(10, 24, 'MTL', 'TOR'),
      game(11, -24, 'BOS', 'MTL', { gameState: 'OFF' }), // passé
      game(12, -72, 'MTL', 'OTT'), // avant le début du pool
      game(13, 24 * 40, 'MTL', 'BUF'), // trop loin
      game(14, 48, 'MTL', 'NYR', { gameType: 1 }), // préparatoire
      game(15, 72, 'DET', 'MTL', { gameScheduleState: 'PPD' }), // reporté
    ],
  }
  const plan = planifierMatchs(poolSaison, calendriers, [], MAINTENANT)
  assert.deepEqual(plan.aCreer.map((m) => m.nhl_game_id), [10])
  assert.deepEqual(plan.aCreer[0].equipes_choix, ['MTL'])
  assert.equal(plan.aCreer[0].equipe_vis, 'TOR')
})

test('planification : deux équipes suivies qui jouent ensemble = un seul match, deux équipes au choix', () => {
  const pool = { ...poolSaison, equipes: ['MTL', 'TOR'] }
  const g = game(10, 24, 'MTL', 'TOR')
  const plan = planifierMatchs(pool, { MTL: [g], TOR: [g] }, [], MAINTENANT)
  assert.equal(plan.aCreer.length, 1)
  assert.deepEqual(plan.aCreer[0].equipes_choix, ['TOR', 'MTL'])
})

test('planification : un match déplacé change de date, un match annulé par la LNH est annulé', () => {
  const existants = [
    { id: 1, nhl_game_id: 10, date_match: dans(24), statut: 'a_venir', equipes_choix: ['MTL'] },
    { id: 2, nhl_game_id: 11, date_match: dans(48), statut: 'a_venir', equipes_choix: ['MTL'] },
  ]
  const calendriers = {
    MTL: [game(10, 30, 'MTL', 'TOR'), game(11, 48, 'MTL', 'BOS', { gameScheduleState: 'CNCL' })],
  }
  const plan = planifierMatchs(poolSaison, calendriers, existants, MAINTENANT)
  assert.deepEqual(plan.aModifier, [{ id: 1, date_match: dans(30) }])
  assert.deepEqual(plan.aAnnuler, [2])
})

test('planification séries : match 6 pas confirmé = pas créé; série finie = match annulé', () => {
  const pool = { id: 'p2', type: 'series', equipes: ['MTL'], date_debut: dans(-48) }
  const g5 = game(20, 24, 'MTL', 'TOR', { gameType: 3, ...serie(5, 2, 2) })
  const g6 = game(21, 72, 'TOR', 'MTL', { gameType: 3, ...serie(6, 2, 2) })
  const plan = planifierMatchs(pool, { MTL: [g5, g6] }, [], MAINTENANT)
  assert.deepEqual(plan.aCreer.map((m) => m.nhl_game_id), [20])
  assert.equal(plan.aCreer[0].numero_serie, 5)

  const fini = game(22, 24, 'MTL', 'TOR', { gameType: 3, ...serie(7, 4, 2) })
  const existants = [{ id: 9, nhl_game_id: 22, date_match: dans(24), statut: 'a_venir', equipes_choix: ['MTL'] }]
  assert.deepEqual(planifierMatchs(pool, { MTL: [fini] }, existants, MAINTENANT).aAnnuler, [9])
})

test("assignation : on reprend le joueur du match d'avant s'il est libre, sinon le meilleur pointeur libre", () => {
  const candidats = candidatsEquipe(
    'MTL',
    {
      forwards: [
        { id: 1, firstName: { default: 'Nick' }, lastName: { default: 'Suzuki' } },
        { id: 2, firstName: { default: 'Cole' }, lastName: { default: 'Caufield' } },
      ],
      defensemen: [{ id: 3, firstName: { default: 'Lane' }, lastName: { default: 'Hutson' } }],
    },
    { skaters: [{ playerId: 1, points: 30 }, { playerId: 2, points: 40 }, { playerId: 3, points: 35 }] }
  )
  assert.deepEqual(candidats.map((c) => c.nhl_id), [2, 3, 1])
  const vide = new Set()
  assert.equal(joueurAAssigner({ precedent: { joueur_nhl_id: 1 }, candidats, pris: vide, bloques: vide }).nhl_id, 1)
  assert.equal(joueurAAssigner({ precedent: { joueur_nhl_id: 1 }, candidats, pris: new Set([1]), bloques: vide }).nhl_id, 2)
  assert.equal(joueurAAssigner({ precedent: null, candidats, pris: vide, bloques: new Set([2]) }).nhl_id, 3)
  assert.equal(joueurAAssigner({ precedent: { joueur_nhl_id: 99 }, candidats, pris: vide, bloques: vide }).nhl_id, 2)
})

test('planification : un match reporté puis replacé au calendrier revient', () => {
  const existants = [{ id: 5, nhl_game_id: 30, date_match: dans(-30), statut: 'annule', equipes_choix: ['MTL'] }]
  const plan = planifierMatchs(poolSaison, { MTL: [game(30, 72, 'MTL', 'TOR')] }, existants, MAINTENANT)
  assert.deepEqual(plan.aModifier, [{ id: 5, statut: 'a_venir', date_match: dans(72), equipes_choix: ['MTL'] }])
  // Toujours reporté sans date : il reste annulé
  const toujours = planifierMatchs(poolSaison, { MTL: [game(30, -30, 'MTL', 'TOR', { gameScheduleState: 'PPD' })] }, existants, MAINTENANT)
  assert.deepEqual(toujours.aModifier, [])
})

test('planification : pool saison + séries = les matchs de saison et ceux des séries', () => {
  const calendriers = {
    MTL: [
      game(20, 24, 'MTL', 'TOR'), // saison
      game(21, 48, 'MTL', 'BOS', { gameType: 3 }), // séries
      game(22, 72, 'MTL', 'NYR', { gameType: 1 }), // préparatoire : jamais
    ],
  }
  const plan = planifierMatchs({ ...poolSaison, type: 'complet' }, calendriers, [], MAINTENANT)
  assert.deepEqual(plan.aCreer.map((m) => m.nhl_game_id), [20, 21])
  // Les autres types ne changent pas
  assert.deepEqual(planifierMatchs(poolSaison, calendriers, [], MAINTENANT).aCreer.map((m) => m.nhl_game_id), [20])
  assert.deepEqual(planifierMatchs({ ...poolSaison, type: 'series' }, calendriers, [], MAINTENANT).aCreer.map((m) => m.nhl_game_id), [21])
})
