// Tous les patineurs de la LNH avec leurs stats de la saison, pour la page
// Joueurs. ?type=series pour les séries. On lit les stats des 32 équipes sur
// api-web.nhle.com (la même API que le reste du site) : l'ancienne API des
// statistiques refuse maintenant les requêtes (HTTP 400). Cache 30 min.
import { SANS_CACHE, fetchJson, json, parLots, saisonEnCours } from '../lib/commun.js'
import { ABBREVS } from '../lib/equipes.js'

const texte = (v) => (v && typeof v === 'object' ? v.default || '' : v || '')

// Un joueur échangé apparaît dans deux équipes : on additionne, et son équipe
// est celle où il a joué le plus de matchs. Fonction pure (testée).
export function fusionnerStatsEquipes(parEquipe) {
  const joueurs = new Map()
  for (const [abbrev, data] of Object.entries(parEquipe)) {
    for (const s of data?.skaters || []) {
      const id = Number(s.playerId)
      const mj = s.gamesPlayed || 0
      const j = joueurs.get(id) || {
        id,
        nom: `${texte(s.firstName)} ${texte(s.lastName)}`.trim(),
        position: s.positionCode || '',
        photo: s.headshot || null,
        equipe: abbrev,
        mjEquipe: 0,
        mj: 0, b: 0, a: 0, pts: 0, pm: 0, pun: 0, ppb: 0, bdn: 0, bg: 0, tirs: 0, tgTotal: 0,
      }
      j.mj += mj
      j.b += s.goals || 0
      j.a += s.assists || 0
      j.pts += s.points || 0
      j.pm += s.plusMinus || 0
      j.pun += s.penaltyMinutes || 0
      j.ppb += s.powerPlayGoals || 0
      j.bdn += s.shorthandedGoals || 0
      j.bg += s.gameWinningGoals || 0
      j.tirs += s.shots || 0
      j.tgTotal += (s.avgTimeOnIcePerGame || 0) * mj
      if (mj >= j.mjEquipe) {
        j.equipe = abbrev
        j.mjEquipe = mj
        if (s.headshot) j.photo = s.headshot
      }
      joueurs.set(id, j)
    }
  }
  return [...joueurs.values()]
    .map(({ mjEquipe, tgTotal, ...j }) => ({
      ...j,
      tg: j.mj ? Math.round(tgTotal / j.mj) : 0,
      pct_tir: j.tirs ? j.b / j.tirs : null,
      pts_mj: j.mj ? j.pts / j.mj : 0,
    }))
    .sort((x, y) => y.pts - x.pts || y.b - x.b || x.nom.localeCompare(y.nom))
}

// Lit les 32 équipes. Retourne { joueurs, manquantes }.
export async function chargerPatineurs(lire, saison, typeJeu) {
  const parEquipe = {}
  const manquantes = []
  await parLots(ABBREVS, 8, async (abbrev) => {
    const data = await lire(`https://api-web.nhle.com/v1/club-stats/${abbrev}/${saison}/${typeJeu}`, 5000)
    if (data) parEquipe[abbrev] = data
    else manquantes.push(abbrev)
  })
  return { joueurs: fusionnerStatsEquipes(parEquipe), manquantes }
}

export async function handler(event) {
  const series = event.queryStringParameters?.type === 'series'
  try {
    const { codeApi } = saisonEnCours()
    const { joueurs, manquantes } = await chargerPatineurs(fetchJson, codeApi, series ? 3 : 2)
    // Avant les séries, aucune équipe n'a de stats de séries : liste vide, normal.
    if (!joueurs.length && !series) {
      return json(503, { error: "L'API de la LNH ne répond pas. Réessaie dans une minute.", raison: `${manquantes.length} équipes sans réponse` }, SANS_CACHE)
    }
    const complet = manquantes.length === 0 || series
    return json(200, { saison: codeApi, type: series ? 'series' : 'saison', joueurs, manquantes }, complet ? {
      'Cache-Control': 'public, max-age=300',
      'Netlify-CDN-Cache-Control': 'public, s-maxage=1800, stale-while-revalidate=7200',
    } : SANS_CACHE)
  } catch (err) {
    return json(500, { error: err.message }, SANS_CACHE)
  }
}
