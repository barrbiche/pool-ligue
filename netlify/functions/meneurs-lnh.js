// Les 50 meilleurs pointeurs de la LNH (saison, ou séries avec ?type=series).
import { CACHE_15_MIN, SANS_CACHE, fetchJson, json, saisonEnCours } from '../lib/commun.js'
import { chargerPatineurs } from './joueurs-lnh.js'

export async function handler(event) {
  const series = event.queryStringParameters?.type === 'series'
  try {
    const { codeApi } = saisonEnCours()
    const { joueurs, manquantes } = await chargerPatineurs(fetchJson, codeApi, series ? 3 : 2)
    if (!joueurs.length && !series) return json(503, { error: "L'API de la LNH ne répond pas.", joueurs: [] }, SANS_CACHE)
    const meneurs = joueurs.slice(0, 50).map((j) => ({
      nhl_id: j.id, nom: j.nom, equipe: j.equipe, position: j.position,
      matchs: j.mj, buts: j.b, passes: j.a, points: j.pts,
    }))
    return json(200, { joueurs: meneurs }, manquantes.length ? SANS_CACHE : CACHE_15_MIN)
  } catch (err) {
    return json(500, { error: err.message, joueurs: [] }, SANS_CACHE)
  }
}
