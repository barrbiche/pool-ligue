// Tous les patineurs de la LNH (environ 900) avec leurs stats de la saison,
// pour la page Joueurs. ?type=series pour les séries. Une poignée d'appels
// à l'API des statistiques, mis en cache 30 min par Netlify.
import { SANS_CACHE, fetchJson, json, parLots, saisonEnCours } from './_commun.js'

const PAGE = 100
const MAXIMUM = 1500

export function normaliserPatineur(j) {
  return {
    id: j.playerId,
    nom: j.skaterFullName,
    equipe: String(j.teamAbbrevs || '').split(',').pop().trim(),
    position: j.positionCode || '',
    mj: j.gamesPlayed || 0,
    b: j.goals || 0,
    a: j.assists || 0,
    pts: j.points || 0,
    pm: j.plusMinus || 0,
    pun: j.penaltyMinutes || 0,
    ppp: j.ppPoints || 0,
    bg: j.gameWinningGoals || 0,
    tirs: j.shots || 0,
    pct_tir: j.shootingPct ?? null,
    tg: Math.round(j.timeOnIcePerGame || 0), // secondes par match
    pts_mj: j.pointsPerGame ?? 0,
  }
}

function url(saison, typeJeu, debut) {
  const cayenne = encodeURIComponent(`seasonId=${saison} and gameTypeId=${typeJeu}`)
  // Même tri que le pool familial (l'API refuse certains champs de tri).
  const tri = encodeURIComponent(JSON.stringify([
    { property: 'points', direction: 'DESC' },
    { property: 'goals', direction: 'DESC' },
  ]))
  return `https://api.nhle.com/stats/rest/en/skater/summary?isAggregate=false&isGame=false&start=${debut}&limit=${PAGE}&sort=${tri}&cayenneExp=${cayenne}`
}

export async function handler(event) {
  const typeJeu = event.queryStringParameters?.type === 'series' ? 3 : 2
  try {
    const { codeApi } = saisonEnCours()
    const premiere = await fetchJson(url(codeApi, typeJeu, 0), 6000)
    if (!premiere) {
      // Raison exacte pour le diagnostic (code HTTP de l'API, ou délai dépassé)
      const raison = await fetch(url(codeApi, typeJeu, 0))
        .then((r) => `HTTP ${r.status}`)
        .catch((e) => e.message)
      return json(503, { error: "L'API des statistiques de la LNH ne répond pas. Réessaie dans une minute.", raison }, SANS_CACHE)
    }
    const total = Math.min(premiere.total || 0, MAXIMUM)
    const debuts = []
    for (let d = PAGE; d < total; d += PAGE) debuts.push(d)
    const pages = await parLots(debuts, 8, (d) => fetchJson(url(codeApi, typeJeu, d), 6000))

    const vus = new Set()
    const joueurs = []
    for (const page of [premiere, ...pages]) {
      for (const j of page?.data || []) {
        if (!j.playerId || vus.has(j.playerId)) continue
        vus.add(j.playerId)
        joueurs.push(normaliserPatineur(j))
      }
    }
    // Une page manquante (API capricieuse) : on ne met pas une liste trouée en cache.
    const complet = pages.every(Boolean)
    return json(200, { saison: codeApi, type: typeJeu === 3 ? 'series' : 'saison', joueurs }, complet ? {
      'Cache-Control': 'public, max-age=300',
      'Netlify-CDN-Cache-Control': 'public, s-maxage=1800, stale-while-revalidate=7200',
    } : SANS_CACHE)
  } catch (err) {
    return json(500, { error: err.message }, SANS_CACHE)
  }
}
