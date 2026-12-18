// Normalisation des données de joueurs (formes confirmées sur l'API publique).
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { normaliserPatineur } from '../netlify/functions/joueurs-lnh.js'
import { normaliserFiche } from '../netlify/functions/joueur.js'

test('liste : un patineur échangé garde sa dernière équipe', () => {
  const j = normaliserPatineur({
    playerId: 1, skaterFullName: 'Test Joueur', teamAbbrevs: 'TOR, MTL', positionCode: 'R',
    gamesPlayed: 30, goals: 10, assists: 12, points: 22, plusMinus: -3, ppPoints: 5,
    shots: 80, shootingPct: 0.125, timeOnIcePerGame: 1023.6, pointsPerGame: 0.7333,
  })
  assert.equal(j.equipe, 'MTL')
  assert.equal(j.pts, 22)
  assert.equal(j.tg, 1024)
  assert.equal(j.pct_tir, 0.125)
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
