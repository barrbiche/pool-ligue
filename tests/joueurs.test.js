// Normalisation des données de joueurs (formes confirmées sur l'API publique).
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fusionnerStatsEquipes } from '../netlify/functions/joueurs-lnh.js'
import { normaliserFiche } from '../netlify/functions/joueur.js'

test('liste : un joueur échangé est additionné, son équipe = celle où il a le plus joué', () => {
  const nom = (p, n) => ({ firstName: { default: p }, lastName: { default: n } })
  const liste = fusionnerStatsEquipes({
    TOR: { skaters: [{ playerId: 1, ...nom('Test', 'Échangé'), positionCode: 'R', gamesPlayed: 10, goals: 3, assists: 2, points: 5, shots: 20, avgTimeOnIcePerGame: 900 }] },
    MTL: {
      skaters: [
        { playerId: 1, ...nom('Test', 'Échangé'), positionCode: 'R', gamesPlayed: 20, goals: 7, assists: 8, points: 15, shots: 30, avgTimeOnIcePerGame: 1200 },
        { playerId: 2, ...nom('Autre', 'Joueur'), positionCode: 'D', gamesPlayed: 30, goals: 1, assists: 4, points: 5, shots: 10, avgTimeOnIcePerGame: 1300 },
      ],
    },
  })
  const j = liste.find((x) => x.id === 1)
  assert.equal(j.nom, 'Test Échangé')
  assert.equal(j.equipe, 'MTL')
  assert.equal(j.mj, 30)
  assert.equal(j.pts, 20)
  assert.equal(j.tg, 1100) // moyenne pondérée par les matchs
  assert.equal(j.pct_tir, 10 / 50)
  assert.equal(liste[0].id, 1) // trié par points
})

test('fiche : bio, saison, carrière LNH et journal', () => {
  const f = normaliserFiche(
    {
      playerId: 8480018, firstName: { default: 'Nick' }, lastName: { default: 'Suzuki' }, sweaterNumber: 14,
      position: 'C', currentTeamAbbrev: 'MTL', birthDate: '1999-08-10', birthCity: { default: 'London' },
      birthStateProvince: { default: 'Ontario' }, birthCountry: 'CAN', heightInCentimeters: 180, weightInKilograms: 94,
      shootsCatches: 'R', draftDetails: { year: 2017, teamAbbrev: 'VGK', round: 1, pickInRound: 13, overallPick: 13 },
      featuredStats: { season: 20262027, regularSeason: { subSeason: { gamesPlayed: 29, goals: 12, assists: 19, points: 31, powerPlayPoints: 11, shots: 72, shootingPctg: 0.1667 } } },
      careerTotals: { regularSeason: { gamesPlayed: 566, goals: 179, assists: 328, points: 507, avgToi: '19:53' } },
      seasonTotals: [
        { season: 20172018, gameTypeId: 2, leagueAbbrev: 'OHL', teamName: { default: 'Owen Sound Attack' }, gamesPlayed: 64, goals: 42, assists: 58, points: 100 },
        { season: 20252026, gameTypeId: 2, leagueAbbrev: 'NHL', teamName: { default: 'Montréal Canadiens', fr: 'Canadiens de Montréal' }, teamCommonName: { default: 'Canadiens' }, gamesPlayed: 82, goals: 30, assists: 59, points: 89 },
        { season: 20252026, gameTypeId: 3, leagueAbbrev: 'NHL', teamName: { default: 'Montréal Canadiens' }, gamesPlayed: 5, goals: 1, assists: 2, points: 3 },
      ],
    },
    { gameTypeId: 2, gameLog: [{ gameId: 1, gameDate: '2026-12-14', opponentAbbrev: 'EDM', homeRoadFlag: 'H', goals: 0, assists: 1, points: 1, toi: '19:43' }] }
  )
  assert.equal(f.nom, 'Suzuki')
  assert.equal(f.repechage.rang, 13)
  assert.equal(f.saison.pts, 31)
  assert.equal(f.saison.ppp, 11)
  assert.equal(f.carriere.tg_moy, '19:53')
  assert.equal(f.saisons[0].equipe_court, 'Canadiens')
  assert.deepEqual(f.saisons.map((s) => [s.saison, s.ligue, s.equipe]), [
    ['20252026', 'NHL', 'Canadiens de Montréal'],
    ['20172018', 'OHL', 'Owen Sound Attack'],
  ])
  assert.deepEqual(f.matchs[0], { id: 1, date: '2026-12-14', adversaire: 'EDM', domicile: true, b: 0, a: 1, pts: 1, pm: 0, ppp: 0, tirs: 0, tg: '19:43' })
})

import { normaliserScores } from '../netlify/functions/scores.js'
import { pointsProvisoires } from '../src/lib/direct.js'

test('scores : match en direct, buts avec passeurs', () => {
  const r = normaliserScores({
    currentDate: '2026-12-18', prevDate: '2026-12-17', nextDate: '2026-12-19',
    games: [{
      id: 99, gameType: 2, startTimeUTC: '2026-12-19T00:30:00Z', gameState: 'LIVE', gameScheduleState: 'OK',
      venue: { default: 'Centre Bell' },
      awayTeam: { abbrev: 'BUF', name: { default: 'Sabres' }, score: 1, sog: 12 },
      homeTeam: { abbrev: 'MTL', name: { default: 'Canadiens' }, score: 2, sog: 15 },
      periodDescriptor: { number: 2, periodType: 'REG' }, clock: { timeRemaining: '08:41', inIntermission: false },
      goals: [
        { periodDescriptor: { number: 1, periodType: 'REG' }, timeInPeriod: '05:10', playerId: 10, name: { default: 'N. Suzuki' }, teamAbbrev: 'MTL', strength: 'pp', goalModifier: 'none', awayScore: 0, homeScore: 1, assists: [{ playerId: 48, name: { default: 'L. Hutson' } }] },
        { periodDescriptor: { number: 2, periodType: 'REG' }, timeInPeriod: '02:00', playerId: 10, name: { default: 'N. Suzuki' }, teamAbbrev: 'MTL', strength: 'ev', goalModifier: 'none', awayScore: 0, homeScore: 2, assists: [] },
      ],
    }],
  })
  const m = r.matchs[0]
  assert.equal(r.veille, '2026-12-17')
  assert.equal(m.etat, 'LIVE')
  assert.equal(m.periode, 2)
  assert.equal(m.temps, '08:41')
  assert.deepEqual([m.vis.abbrev, m.vis.score, m.dom.tirs], ['BUF', 1, 15])
  assert.equal(m.buts[0].force, 'pp')
  assert.deepEqual(m.buts[0].passes, [{ id: 48, nom: 'L. Hutson' }])

  // Points provisoires du pool : 2 par but, 1 par passe
  const court = (p) => ({ buts: p.buts, passes: p.passes, points: p.points })
  // Suzuki : 2 buts dont 1 en AN (+1); Hutson : 1 passe en AN (+0,5)
  assert.deepEqual(court(pointsProvisoires(m, 10)), { buts: 2, passes: 0, points: 5 })
  assert.deepEqual(court(pointsProvisoires(m, 48)), { buts: 0, passes: 1, points: 1.5 })
  assert.deepEqual(court(pointsProvisoires(m, 7)), { buts: 0, passes: 0, points: 0 })
  // Pointage d'un vieux pool sans bonus
  assert.equal(pointsProvisoires(m, 10, { but: 2, passe: 1, but_an: 0 }).points, 4)
})

test('nouveaux buts : rien à la première lecture, puis seulement les buts ajoutés', async () => {
  const { nouveauxButs } = await import('../src/lib/direct.js')
  const m = (id, n) => ({ id, buts: Array.from({ length: n }, (_, i) => ({ temps: `0${i}:00` })) })
  const premier = nouveauxButs(null, [m(1, 2), m(2, 0)])
  assert.equal(premier.buts.length, 0)
  const second = nouveauxButs(premier.connus, [m(1, 3), m(2, 0), m(3, 1)])
  assert.deepEqual(second.buts.map((b) => [b.match.id, b.but.temps]), [[1, '02:00']]) // match 3 : nouveau, pas de fête
})
