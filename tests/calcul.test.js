// Tests des tâches planifiées avec un faux Supabase en mémoire (aucun réseau).
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { calculerPoints } from '../netlify/functions/calculer-points.js'
import { assignerChoix } from '../netlify/functions/auto-assigner.js'
import { envoyerRappels } from '../netlify/functions/rappels.js'

// Faux client : filtres de base de PostgREST sur des tableaux.
// « erreurs » imite une table ou une colonne absente : (action, valeurs) => message ou null.
function fauxSupabase(tables, erreurs = {}) {
  const journal = []
  function requete(nom) {
    let action = 'select'
    let valeurs = null
    let options = {}
    const filtres = []
    let un = false
    let limite = null
    const appliquer = () => {
      let lignes = tables[nom] || (tables[nom] = [])
      for (const f of filtres) lignes = lignes.filter(f)
      return lignes
    }
    const q = {
      select: () => q,
      eq: (c, v) => (filtres.push((l) => String(l[c]) === String(v)), q),
      neq: (c, v) => (filtres.push((l) => l[c] !== v), q),
      in: (c, vs) => (filtres.push((l) => vs.map(String).includes(String(l[c]))), q),
      not: (c, op, liste) => (filtres.push((l) => !liste.slice(1, -1).split(',').includes(String(l[c]))), q),
      lt: (c, v) => (filtres.push((l) => l[c] < v), q),
      lte: (c, v) => (filtres.push((l) => l[c] <= v), q),
      gt: (c, v) => (filtres.push((l) => l[c] > v), q),
      gte: (c, v) => (filtres.push((l) => l[c] >= v), q),
      order: () => q,
      limit: (n) => ((limite = n), q),
      maybeSingle: () => ((un = true), q),
      single: () => ((un = true), q),
      insert: (v) => ((action = 'insert'), (valeurs = v), q),
      upsert: (v, o) => ((action = 'upsert'), (valeurs = v), (options = o || {}), q),
      update: (v) => ((action = 'update'), (valeurs = v), q),
      delete: () => ((action = 'delete'), q),
      then: (ok) => {
        const t = (tables[nom] ||= [])
        let data = null
        let error = null
        const panne = erreurs[nom]?.(action, valeurs)
        if (panne) {
          journal.push({ nom, action, panne })
          return Promise.resolve({ data: null, error: { message: panne } }).then(ok)
        }
        if (action === 'select') {
          data = appliquer()
          if (limite) data = data.slice(0, limite)
          if (un) data = data[0] || null
        } else if (action === 'insert') {
          for (const v of [].concat(valeurs)) {
            if (nom === 'pl_choix' && t.some((x) => x.match_id === v.match_id && (x.user_id === v.user_id || x.joueur_nhl_id === v.joueur_nhl_id))) {
              error = { message: 'duplicate key' }
            } else t.push({ ...v })
          }
        } else if (action === 'upsert') {
          const cles = (options.onConflict || '').split(',')
          for (const v of [].concat(valeurs)) {
            const i = t.findIndex((x) => cles.every((k) => String(x[k]) === String(v[k])))
            if (i >= 0) t[i] = { ...t[i], ...v }
            else t.push({ ...v })
          }
        } else if (action === 'update') {
          data = appliquer()
          data.forEach((l) => Object.assign(l, valeurs))
          data = data.map((l) => ({ id: l.id }))
        } else if (action === 'delete') {
          const a = new Set(appliquer())
          tables[nom] = t.filter((l) => !a.has(l))
        }
        journal.push({ nom, action })
        return Promise.resolve({ data, error }).then(ok)
      },
    }
    return q
  }
  return { from: requete, journal }
}

const MAINTENANT = new Date('2026-12-18T15:00:00Z')
const iso = (h) => new Date(MAINTENANT.getTime() + h * 3600e3).toISOString()

test('calcul des points : un boxscore pour deux pools, notifications une seule fois', async () => {
  const tables = {
    pl_matchs: [
      { id: 1, pool_id: 'A', nhl_game_id: 99, date_match: iso(-3), equipe_dom: 'MTL', equipe_vis: 'TOR', statut: 'a_venir', points_calcules_at: null },
      { id: 2, pool_id: 'B', nhl_game_id: 99, date_match: iso(-3), equipe_dom: 'MTL', equipe_vis: 'TOR', statut: 'a_venir', points_calcules_at: null },
    ],
    pl_choix: [
      { match_id: 1, user_id: 'u1', joueur_nhl_id: 10, joueur_nom: 'Suzuki' },
      { match_id: 1, user_id: 'u2', joueur_nhl_id: 20, joueur_nom: 'Matthews' },
      { match_id: 2, user_id: 'u3', joueur_nhl_id: 10, joueur_nom: 'Suzuki' },
    ],
    pl_resultats: [],
  }
  const supabase = fauxSupabase(tables)
  let appels = 0
  const lire = async (url) => {
    // La page des scores du jour sert aux buts en AN/DN : Suzuki en a 1 de chaque
    if (url.includes('/score/')) return { games: [{ id: 99, goals: [{ playerId: 10, strength: 'pp' }, { playerId: 10, strength: 'sh' }, { playerId: 10, strength: 'ev' }] }] }
    appels++
    return {
      gameState: 'OFF',
      homeTeam: { score: 5 },
      awayTeam: { score: 2 },
      playerByGameStats: {
        homeTeam: { forwards: [{ playerId: 10, goals: 3, assists: 1 }], defense: [] },
        awayTeam: { forwards: [{ playerId: 20, goals: 0, assists: 1 }], defense: [] },
      },
    }
  }
  const notifs = []
  const bilan = await calculerPoints({ supabase, lire, notifier: async (u, m) => notifs.push([u, m]), maintenant: MAINTENANT })
  assert.equal(appels, 1) // un seul boxscore pour les deux pools
  assert.deepEqual(bilan.matchsTermines.sort(), [1, 2])
  const suzuki = tables.pl_resultats.find((r) => r.joueur_nhl_id === 10)
  assert.deepEqual([suzuki.buts_an, suzuki.buts_dn], [1, 1])
  const r1 = tables.pl_resultats.find((r) => r.user_id === 'u1')
  assert.equal(r1.points, 2 * 3 + 1 + 3 + 1 + 2) // + bonus AN (1) et DN (2)
  assert.equal(r1.tour_chapeau, true)
  assert.equal(tables.pl_resultats.find((r) => r.user_id === 'u2').points, 1)
  assert.equal(tables.pl_matchs[0].statut, 'termine')
  assert.equal(tables.pl_matchs[0].score_dom, 5)
  assert.equal(notifs.length, 3)

  // Une correction remet le match « à calculer » : recalcul sans 2e notification
  tables.pl_matchs[0].statut = 'a_venir'
  tables.pl_choix[1].joueur_nhl_id = 10
  tables.pl_choix[0].joueur_nhl_id = 20
  await calculerPoints({ supabase, lire, notifier: async (u, m) => notifs.push([u, m]), maintenant: MAINTENANT })
  assert.equal(tables.pl_resultats.find((r) => r.user_id === 'u2').points, 13)
  assert.equal(notifs.length, 3)
})

test('pointage deviné : +2 seulement pour le pointage exact, dans chaque pool', async () => {
  const tables = {
    pl_matchs: [
      { id: 1, pool_id: 'A', nhl_game_id: 99, date_match: iso(-3), equipe_dom: 'MTL', equipe_vis: 'TOR', statut: 'a_venir', points_calcules_at: null },
      { id: 2, pool_id: 'B', nhl_game_id: 99, date_match: iso(-3), equipe_dom: 'MTL', equipe_vis: 'TOR', statut: 'a_venir', points_calcules_at: null },
    ],
    pl_choix: [
      { match_id: 1, user_id: 'u1', joueur_nhl_id: 10, joueur_nom: 'Suzuki' },
      { match_id: 1, user_id: 'u2', joueur_nhl_id: 20, joueur_nom: 'Matthews' },
      { match_id: 2, user_id: 'u3', joueur_nhl_id: 30, joueur_nom: 'Hutson' },
    ],
    pl_pronostics: [
      { match_id: 1, user_id: 'u1', score_dom: 4, score_vis: 3 }, // exact (prolongation comprise)
      { match_id: 1, user_id: 'u2', score_dom: 3, score_vis: 4 }, // à l'envers
      { match_id: 2, user_id: 'u3', score_dom: 4, score_vis: 3 }, // exact, autre pool
    ],
    pl_resultats: [],
  }
  const supabase = fauxSupabase(tables)
  const lire = async () => ({
    gameState: 'FINAL',
    homeTeam: { score: 4 },
    awayTeam: { score: 3 },
    playerByGameStats: {
      homeTeam: { forwards: [{ playerId: 10, goals: 1, assists: 0 }], defense: [{ playerId: 30, goals: 0, assists: 0 }] },
      awayTeam: { forwards: [{ playerId: 20, goals: 0, assists: 2 }], defense: [] },
    },
  })
  const notifs = []
  await calculerPoints({ supabase, lire, notifier: async (u, m) => notifs.push([u, m]), maintenant: MAINTENANT })
  const r = (u) => tables.pl_resultats.find((x) => x.user_id === u)
  assert.deepEqual([r('u1').points, r('u1').bonus], [2 + 2, 2])
  assert.deepEqual([r('u2').points, r('u2').bonus], [2, 0])
  assert.deepEqual([r('u3').points, r('u3').bonus], [2, 2])
  const msg = (u) => notifs.find(([x]) => x === u)[1].corps
  assert.match(msg('u1'), /\+2 pts\. 🎯 \+2 pour ton pointage deviné!/)
  assert.match(msg('u3'), /blanchi.*🎯 \+2/)
  assert.doesNotMatch(msg('u2'), /🎯/)
})

test('joker : les points du match comptent double, bonus compris', async () => {
  const tables = {
    pl_matchs: [{ id: 1, pool_id: 'A', nhl_game_id: 99, date_match: iso(-3), equipe_dom: 'MTL', equipe_vis: 'TOR', statut: 'a_venir', points_calcules_at: null }],
    pl_choix: [
      { match_id: 1, user_id: 'u1', joueur_nhl_id: 10, joueur_nom: 'Suzuki' },
      { match_id: 1, user_id: 'u2', joueur_nhl_id: 20, joueur_nom: 'Matthews' },
    ],
    pl_pronostics: [{ match_id: 1, user_id: 'u1', score_dom: 3, score_vis: 1 }],
    pl_jokers: [{ match_id: 1, user_id: 'u1' }, { match_id: 1, user_id: 'u2' }],
    pl_resultats: [],
  }
  const lire = async () => ({
    gameState: 'OFF',
    homeTeam: { score: 3 },
    awayTeam: { score: 1 },
    playerByGameStats: { homeTeam: { forwards: [{ playerId: 10, goals: 1, assists: 1 }], defense: [] }, awayTeam: { forwards: [{ playerId: 20, goals: 0, assists: 0 }], defense: [] } },
  })
  const notifs = []
  await calculerPoints({ supabase: fauxSupabase(tables), lire, notifier: async (u, m) => notifs.push([u, m.corps]), maintenant: MAINTENANT })
  const r = (u) => tables.pl_resultats.find((x) => x.user_id === u)
  assert.deepEqual([r('u1').points, r('u1').bonus, r('u1').joker], [(3 + 2) * 2, 2, true])
  assert.equal(r('u2').points, 0)
  assert.match(notifs.find(([u]) => u === 'u1')[1], /🃏 Joker : 10 pts au total!/)
  assert.match(notifs.find(([u]) => u === 'u2')[1], /Joker brûlé/)
})

test('pointage deviné : sans le SQL de l’ajout, les points des joueurs passent quand même', async () => {
  const tables = {
    pl_matchs: [{ id: 1, pool_id: 'A', nhl_game_id: 99, date_match: iso(-3), equipe_dom: 'MTL', equipe_vis: 'TOR', statut: 'a_venir', points_calcules_at: null }],
    pl_choix: [{ match_id: 1, user_id: 'u1', joueur_nhl_id: 10, joueur_nom: 'Suzuki' }],
    pl_resultats: [],
  }
  const supabase = fauxSupabase(tables, {
    pl_pronostics: () => 'Could not find the table public.pl_pronostics',
    pl_resultats: (action, v) =>
      action === 'upsert' && [].concat(v).some((l) => 'bonus' in l) ? 'Could not find the bonus column' : null,
  })
  const lire = async () => ({
    gameState: 'OFF',
    homeTeam: { score: 2 },
    awayTeam: { score: 1 },
    playerByGameStats: { homeTeam: { forwards: [{ playerId: 10, goals: 1, assists: 1 }], defense: [] }, awayTeam: { forwards: [], defense: [] } },
  })
  const bilan = await calculerPoints({ supabase, lire, notifier: null, maintenant: MAINTENANT })
  assert.deepEqual(bilan.erreurs, [])
  assert.equal(tables.pl_resultats[0].points, 3)
  assert.equal('bonus' in tables.pl_resultats[0], false)
  assert.equal(tables.pl_matchs[0].statut, 'termine')
})

test('calcul des points : un match pas fini attend, un match reporté depuis longtemps est mis de côté', async () => {
  const tables = {
    pl_matchs: [
      { id: 1, pool_id: 'A', nhl_game_id: 1, date_match: iso(-1), statut: 'a_venir' },
      { id: 2, pool_id: 'A', nhl_game_id: 2, date_match: iso(-20), statut: 'a_venir' },
    ],
    pl_choix: [],
    pl_resultats: [],
  }
  const lire = async (url) => (url.includes('/1/') ? { gameState: 'LIVE' } : { gameState: 'FUT', gameScheduleState: 'PPD' })
  await calculerPoints({ supabase: fauxSupabase(tables), lire, maintenant: MAINTENANT })
  assert.equal(tables.pl_matchs[0].statut, 'a_venir')
  assert.equal(tables.pl_matchs[1].statut, 'annule')
})

test('assignation automatique : seulement les délais passés, joueur du match précédent en premier', async () => {
  // 3 membres = 30 min par place : 1er avant -90 min, 2e -60, 3e -30
  const tables = {
    pl_matchs: [
      { id: 1, pool_id: 'A', date_match: iso(-24), statut: 'termine', ordre_choix: ['u1', 'u2', 'u3'] },
      { id: 2, pool_id: 'A', date_match: iso(1.2), statut: 'a_venir', equipes_choix: ['MTL'], ordre_choix: ['u1', 'u2', 'u3'] },
    ],
    pl_choix: [{ match_id: 1, user_id: 'u1', joueur_nhl_id: 3, equipe: 'MTL' }],
    pl_blessures: [{ pool_id: 'A', joueur_nhl_id: 2 }],
  }
  const lire = async (url) =>
    url.includes('/roster/')
      ? {
          forwards: [
            { id: 1, firstName: { default: 'A' }, lastName: { default: 'Un' }, sweaterNumber: 11 },
            { id: 2, firstName: { default: 'B' }, lastName: { default: 'Deux' }, sweaterNumber: 22 },
            { id: 3, firstName: { default: 'C' }, lastName: { default: 'Trois' }, sweaterNumber: 33 },
          ],
          defensemen: [],
        }
      : { skaters: [{ playerId: 1, points: 10 }, { playerId: 2, points: 50 }, { playerId: 3, points: 5 }] }
  const bilan = await assignerChoix({ supabase: fauxSupabase(tables), lire, maintenant: MAINTENANT })
  // À 72 min du match : le délai du 1er (90 min) est passé, pas celui du 2e (60 min)
  assert.deepEqual(bilan.assignations.map((a) => [a.user, a.joueur]), [['u1', 'C Trois']])
  const auto = tables.pl_choix.find((c) => c.match_id === 2)
  assert.equal(auto.auto, true)
  assert.equal(auto.joueur_numero, 33)

  // 40 min avant : le 2e reçoit le meilleur pointeur libre (le 2 est bloqué)
  const plusTard = new Date(MAINTENANT.getTime() + (1.2 * 60 - 40) * 60e3)
  const b2 = await assignerChoix({ supabase: fauxSupabase(tables), lire, maintenant: plusTard })
  assert.deepEqual(b2.assignations.map((a) => [a.user, a.joueur]), [['u2', 'A Un']])
})

test('rappels : une seule fois à la personne dont c’est le tour', async () => {
  const tables = {
    pl_matchs: [{ id: 1, pool_id: 'A', date_match: iso(5), equipe_dom: 'MTL', equipe_vis: 'TOR', statut: 'a_venir', ordre_choix: ['u1', 'u2'], rappels: [] }],
    pl_choix: [{ match_id: 1, user_id: 'u1' }],
  }
  const envoyes = []
  const supabase = fauxSupabase(tables)
  await envoyerRappels({ supabase, notifier: async (u, m) => envoyes.push([u, m]), maintenant: MAINTENANT })
  await envoyerRappels({ supabase, notifier: async (u, m) => envoyes.push([u, m]), maintenant: MAINTENANT })
  assert.equal(envoyes.length, 1)
  assert.equal(envoyes[0][0], 'u2')
  assert.match(envoyes[0][1].corps, /avant/)
})
