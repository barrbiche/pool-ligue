// Stats et trophées d'un pool (src/lib/statsPool.js).
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { statsPool } from '../src/lib/statsPool.js'

const membres = [
  { user_id: 'a', pseudo: 'Alice', couleur: '#1F5FBF' },
  { user_id: 'b', pseudo: 'Bob', couleur: '#D7263D' },
]
const matchs = [1, 2, 3, 4].map((id) => ({ id, statut: 'termine', date_match: `2026-12-0${id}T00:00:00Z` }))
matchs.push({ id: 5, statut: 'a_venir', date_match: '2026-12-20T00:00:00Z' })

const r = (match_id, user_id, joueur_nhl_id, joueur_nom, buts, passes, bonus = 0) => ({
  match_id,
  user_id,
  joueur_nhl_id,
  joueur_nom,
  buts,
  passes,
  tour_chapeau: buts >= 3,
  bonus,
  points: buts * 2 + passes + (buts >= 3 ? 3 : 0) + bonus,
})

const resultats = [
  r(1, 'a', 10, 'Nick Suzuki', 1, 1, 2),
  r(1, 'b', 20, 'Cole Caufield', 0, 0),
  r(2, 'a', 10, 'Nick Suzuki', 0, 2, 2),
  r(2, 'b', 20, 'Cole Caufield', 3, 0),
  r(3, 'a', 10, 'Nick Suzuki', 0, 0),
  r(3, 'b', 30, 'Lane Hutson', 0, 1),
  r(4, 'a', 30, 'Lane Hutson', 0, 1),
  r(4, 'b', 20, 'Cole Caufield', 0, 0, 2),
  r(4, 'x', 20, 'Cole Caufield', 5, 5), // ancien membre : ignoré
]
const pronostics = [
  ...[1, 2, 3, 4].map((match_id) => ({ match_id, user_id: 'a' })),
  { match_id: 4, user_id: 'b' },
  { match_id: 5, user_id: 'b' }, // match pas fini : ne compte pas
]

test('stats par membre : totaux, favori, pointages devinés', () => {
  const s = statsPool({ membres, matchs, resultats, pronostics })
  assert.equal(s.nbFinis, 4)
  const [a, b] = s.parMembre
  assert.deepEqual([a.matchs, a.buts, a.passes, a.points, a.exacts, a.faits], [4, 1, 4, 10, 2, 4])
  assert.deepEqual(a.favori, { nhl_id: 10, nom: 'Nick Suzuki', fois: 3, points: 5 })
  assert.equal(a.serieExacte, 2)
  assert.equal(a.zeros, 1)
  assert.deepEqual([b.buts, b.chapeaux, b.exacts, b.faits, b.reussite], [3, 1, 1, 1, 1])
  assert.equal(b.meilleurMatch.points, 9)
})

test('trophées : gagnants, ex aequo et minimums', () => {
  const t = Object.fromEntries(statsPool({ membres, matchs, resultats, pronostics }).trophees.map((x) => [x.cle, x]))
  const qui = (cle) => t[cle]?.gagnants.map((g) => g.pseudo)
  assert.deepEqual(qui('buts'), ['Bob'])
  assert.equal(t.buts.detail, '3\u00a0buts')
  assert.deepEqual(qui('passes'), ['Alice'])
  assert.deepEqual(qui('devin'), ['Alice'])
  assert.deepEqual(qui('flair'), ['Alice']) // Bob n'a pas 3 essais
  assert.equal(t.flair.detail, '50\u00a0% de réussite (2 sur 4)')
  assert.deepEqual(qui('chapeau'), ['Bob'])
  assert.equal(t.match.detail, '9\u00a0pts avec Cole Caufield')
  assert.deepEqual(qui('serie-exacte'), ['Alice'])
  assert.deepEqual(qui('fidele'), ['Alice', 'Bob']) // Suzuki et Caufield, 3 fois chacun
  assert.equal(t.fidele.detail, '3 fois le même joueur')
  assert.deepEqual(qui('malchance'), ['Bob'])
  // Match 4 : Bob 2 pts (bonus) contre Alice 1 pt → victoire à Bob (3 contre 1)
  assert.deepEqual(qui('victoires'), ['Bob'])
  assert.equal(t.victoires.detail, '3 matchs')
})

test('joueurs du pool : les plus choisis et les meilleurs choix (sans le bonus)', () => {
  const s = statsPool({ membres, matchs, resultats, pronostics })
  assert.deepEqual(s.plusChoisis.map((j) => [j.nom, j.fois]), [
    ['Cole Caufield', 3], // même nombre de fois : le plus de points d'abord
    ['Nick Suzuki', 3],
    ['Lane Hutson', 2],
  ])
  assert.deepEqual(s.meilleursChoix[0], { nhl_id: 20, nom: 'Cole Caufield', fois: 3, points: 9, buts: 3, passes: 0 })
})

test('pool sans match fini : aucun trophée', () => {
  const s = statsPool({ membres, matchs: [matchs[4]], resultats: [], pronostics: [] })
  assert.equal(s.nbFinis, 0)
  assert.deepEqual(s.trophees, [])
})

test('badges : gagnés et progression', async () => {
  const { badgesMembre } = await import('../src/lib/badges.js')
  const s = statsPool({ membres, matchs, resultats, pronostics })
  const alice = badgesMembre(s.parMembre[0], { rang: 2 })
  const b = (cle) => alice.find((x) => x.cle === cle)
  assert.equal(b('premier-but').gagne, true)
  assert.equal(b('oeil').gagne, true)
  assert.deepEqual([b('voyant').gagne, b('voyant').progres], [false, 2])
  assert.equal(b('roi').gagne, false)
  const bob = badgesMembre(s.parMembre[1], { rang: 1 })
  assert.equal(bob.find((x) => x.cle === 'chapeau').gagne, true)
  assert.equal(bob.find((x) => x.cle === 'gros-soir').gagne, true) // 9 pts en un match
  assert.equal(bob.find((x) => x.cle === 'roi').gagne, true)
})

test('buts en avantage et en désavantage numérique : totaux et trophées', () => {
  const avecSpeciaux = resultats.map((r) => (r.match_id === 2 && r.user_id === 'b' ? { ...r, buts_an: 2, buts_dn: 1 } : r))
  const s = statsPool({ membres, matchs, resultats: avecSpeciaux, pronostics })
  assert.deepEqual([s.parMembre[1].butsAn, s.parMembre[1].butsDn], [2, 1])
  const t = Object.fromEntries(s.trophees.map((x) => [x.cle, x]))
  assert.equal(t.avantage.gagnants[0].pseudo, 'Bob')
  assert.equal(t.desavantage.detail, '1\u00a0but en désavantage')
})
