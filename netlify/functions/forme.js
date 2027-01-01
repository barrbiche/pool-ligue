// Forme des joueurs : leurs points dans les 5 derniers matchs de leur
// équipe (saison en cours). ?equipes=MTL,TOR (4 équipes au plus). Cache 1 h.
import { SANS_CACHE, fetchJson, json, matchTermine, parLots, saisonEnCours, statsDuBoxscore, urls } from '../lib/commun.js'
import { ABBREVS } from '../lib/equipes.js'

const CACHE_1_H = { 'Cache-Control': 'public, max-age=600', 'Netlify-CDN-Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=7200' }
export const NB_MATCHS = 5

// Les 5 derniers matchs finis de l'équipe (saison et séries), du plus vieux au plus récent.
export function derniersMatchs(calendrier, n = NB_MATCHS) {
  return (calendrier?.games || [])
    .filter((g) => (g.gameType === 2 || g.gameType === 3) && matchTermine(g.gameState))
    .sort((a, b) => new Date(a.startTimeUTC) - new Date(b.startTimeUTC))
    .slice(-n)
}

// À partir des boxscores (du plus vieux au plus récent) : par joueur, ses
// points match par match et sa séquence de matchs avec un point.
export function calculerForme(boxscores) {
  const joueurs = {}
  boxscores.forEach((box, i) => {
    const stats = statsDuBoxscore(box)
    for (const [id, s] of stats) {
      const f = (joueurs[id] ||= { parMatch: Array(boxscores.length).fill(null), b: 0, a: 0 })
      f.parMatch[i] = s.buts + s.passes
      f.b += s.buts
      f.a += s.passes
    }
  })
  for (const f of Object.values(joueurs)) {
    const joues = f.parMatch.filter((p) => p !== null)
    f.mj = joues.length
    f.pts = f.b + f.a
    let serie = 0
    for (let i = f.parMatch.length - 1; i >= 0; i--) {
      if (f.parMatch[i] === null) continue
      if (f.parMatch[i] > 0) serie++
      else break
    }
    f.serie = serie
  }
  return joueurs
}

export async function handler(event) {
  const equipes = String(event.queryStringParameters?.equipes || '')
    .toUpperCase()
    .split(',')
    .filter((e) => ABBREVS.includes(e))
    .slice(0, 4)
  if (!equipes.length) return json(400, { error: 'Équipes inconnues.' }, SANS_CACHE)
  try {
    const saison = saisonEnCours().codeApi
    const joueurs = {}
    await Promise.all(
      equipes.map(async (e) => {
        const calendrier = await fetchJson(urls.calendrier(e, saison), 4000, 1)
        const matchs = derniersMatchs(calendrier)
        const boxscores = (await parLots(matchs, 5, (g) => fetchJson(urls.boxscore(g.id), 4000, 1))).filter(Boolean)
        Object.assign(joueurs, calculerForme(boxscores))
      })
    )
    return json(200, { joueurs, nb_matchs: NB_MATCHS }, CACHE_1_H)
  } catch (err) {
    return json(500, { error: err.message }, SANS_CACHE)
  }
}
