import { useEffect, useState } from 'react'
import { supabase, toutLire } from './supabase'

// Tous mes pools en résumé : rang, points, membres, prochain match et choix.
// Lu une fois et gardé une minute, pour Ce soir, Mes pools et le panneau
// d'infos (pas trois fois les mêmes requêtes en changeant de page).
const DUREE_MS = 60e3
let cache = null

async function lire(moi) {
  const { data: pools, error } = await supabase
    .from('pl_pools')
    .select('id, nom, type, saison, equipes, statut, created_at')
    .order('created_at', { ascending: false })
  if (error) throw error
  if (!pools?.length) return []
  const ids = pools.map((p) => p.id)

  const [{ data: membres }, resultats, { data: matchs }] = await Promise.all([
    supabase.from('pl_membres').select('pool_id, user_id, couleur, rang').in('pool_id', ids),
    toutLire((de, a) =>
      supabase.from('pl_resultats').select('pool_id, user_id, points').in('pool_id', ids).order('match_id').range(de, a)
    ),
    supabase
      .from('pl_matchs')
      .select('id, pool_id, nhl_game_id, date_match, equipe_dom, equipe_vis, ordre_choix')
      .in('pool_id', ids)
      .eq('statut', 'a_venir')
      .gte('date_match', new Date(Date.now() - 6 * 3600e3).toISOString())
      .order('date_match', { ascending: true }),
  ])
  const prochains = {}
  for (const m of matchs || []) if (!prochains[m.pool_id]) prochains[m.pool_id] = m
  const idsMatchs = Object.values(prochains).map((m) => m.id)
  const idsMembres = [...new Set((membres || []).map((m) => m.user_id))]
  const [{ data: choix }, { data: profils }] = await Promise.all([
    idsMatchs.length
      ? supabase
          .from('pl_choix')
          .select('match_id, user_id, joueur_nhl_id, joueur_nom, joueur_numero, equipe')
          .in('match_id', idsMatchs)
      : Promise.resolve({ data: [] }),
    idsMembres.length
      ? supabase.from('pl_profils').select('user_id, pseudo').in('user_id', idsMembres)
      : Promise.resolve({ data: [] }),
  ])
  const pseudos = Object.fromEntries((profils || []).map((p) => [p.user_id, p.pseudo]))

  return pools.map((p) => {
    const lesMembres = (membres || [])
      .filter((m) => m.pool_id === p.id)
      .sort((a, b) => a.rang - b.rang)
      .map((m) => ({ ...m, pseudo: pseudos[m.user_id] || '?' }))
    const totaux = Object.fromEntries(lesMembres.map((m) => [m.user_id, 0]))
    for (const r of resultats || []) if (r.pool_id === p.id && r.user_id in totaux) totaux[r.user_id] += r.points
    const mesPoints = totaux[moi] ?? 0
    const rang = 1 + Object.values(totaux).filter((pts) => pts > mesPoints).length
    const meneur = Math.max(0, ...Object.values(totaux))
    const prochain = prochains[p.id] || null
    const choixMatch = (choix || []).filter((c) => prochain && c.match_id === prochain.id)
    const champions = meneur > 0 ? lesMembres.filter((m) => totaux[m.user_id] === meneur) : []
    return { ...p, membres: lesMembres, nb: lesMembres.length, rang, mesPoints, retard: meneur - mesPoints, prochain, choixMatch, champions, pointsChampion: meneur }
  })
}

export function chargerResumePools(moi) {
  if (!cache || cache.moi !== moi || Date.now() - cache.quand > DUREE_MS) {
    cache = { moi, quand: Date.now(), promesse: lire(moi).catch((e) => ((cache = null), Promise.reject(e))) }
  }
  return cache.promesse
}

export function useResumePools(moi) {
  const [etat, setEtat] = useState({ pools: null, erreur: null })
  useEffect(() => {
    let actif = true
    chargerResumePools(moi).then(
      (pools) => actif && setEtat({ pools, erreur: null }),
      (erreur) => actif && setEtat({ pools: [], erreur })
    )
    return () => {
      actif = false
    }
  }, [moi])
  return etat
}

// Après avoir créé, rejoint ou quitté un pool.
export function oublierResumePools() {
  cache = null
}
