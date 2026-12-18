// Les 50 meilleurs pointeurs de la LNH cette saison (saison régulière ou
// séries selon ?type=series). Un seul appel à l'API des statistiques.
import { CACHE_15_MIN, SANS_CACHE, fetchJson, json, saisonEnCours } from './_commun.js'

export async function handler(event) {
  const typeJeu = event.queryStringParameters?.type === 'series' ? 3 : 2
  try {
    const { codeApi } = saisonEnCours()
    const cayenne = encodeURIComponent(`seasonId=${codeApi} and gameTypeId=${typeJeu}`)
    const tri = encodeURIComponent(JSON.stringify([
      { property: 'points', direction: 'DESC' },
      { property: 'goals', direction: 'DESC' },
    ]))
    const data = await fetchJson(
      `https://api.nhle.com/stats/rest/en/skater/summary?isAggregate=false&isGame=false&start=0&limit=50&sort=${tri}&cayenneExp=${cayenne}`
    )
    const joueurs = (data?.data || []).map((j) => ({
      nhl_id: j.playerId,
      nom: j.skaterFullName,
      equipe: (j.teamAbbrevs || '').split(',').pop().trim(),
      position: j.positionCode || '',
      matchs: j.gamesPlayed || 0,
      buts: j.goals || 0,
      passes: j.assists || 0,
      points: j.points || 0,
    }))
    if (!data) return json(503, { error: "L'API des statistiques ne répond pas.", joueurs: [] }, SANS_CACHE)
    return json(200, { joueurs }, CACHE_15_MIN)
  } catch (err) {
    return json(500, { error: err.message, joueurs: [] }, SANS_CACHE)
  }
}
