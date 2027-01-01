// Alignement actuel d'une équipe (patineurs seulement : les gardiens ne
// rapportent pas de points dans le pool), du meilleur pointeur de la saison
// au pire. Mis en cache 15 min par le réseau de Netlify.
import { CACHE_15_MIN, SANS_CACHE, fetchJson, json, urls } from '../lib/commun.js'
import { ABBREVS } from '../lib/equipes.js'

export async function handler(event) {
  const equipe = String(event.queryStringParameters?.equipe || '').toUpperCase()
  if (!ABBREVS.includes(equipe)) return json(400, { error: 'Équipe inconnue.' }, SANS_CACHE)
  try {
    const [alignement, stats] = await Promise.all([
      fetchJson(urls.alignement(equipe), 4000),
      fetchJson(urls.statsEquipe(equipe), 4000, 1),
    ])
    if (!alignement) return json(503, { error: "L'API de la LNH ne répond pas. Réessaie dans une minute." }, SANS_CACHE)

    const parJoueur = new Map((stats?.skaters || []).map((s) => [Number(s.playerId), s]))
    const joueurs = [...(alignement.forwards || []), ...(alignement.defensemen || [])]
      .map((j) => {
        const s = parJoueur.get(Number(j.id)) || {}
        return {
          nhl_id: Number(j.id),
          nom: `${j.firstName?.default || ''} ${j.lastName?.default || ''}`.trim(),
          numero: j.sweaterNumber ?? null,
          position: j.positionCode,
          equipe,
          matchs: s.gamesPlayed || 0,
          buts: s.goals || 0,
          passes: s.assists || 0,
          points: s.points || 0,
        }
      })
      .sort((a, b) => b.points - a.points || a.nom.localeCompare(b.nom))

    if (!joueurs.length) return json(503, { error: 'Alignement vide reçu de la LNH.' }, SANS_CACHE)
    return json(200, { equipe, joueurs }, CACHE_15_MIN)
  } catch (err) {
    return json(500, { error: err.message }, SANS_CACHE)
  }
}
