// Fiche complète d'un joueur : bio, saison en cours, carrière, saison par
// saison et journal des matchs. ?id=8480018
import { CACHE_15_MIN, SANS_CACHE, fetchJson, json } from '../lib/commun.js'

const API = 'https://api-web.nhle.com/v1'

function stats(o) {
  if (!o) return null
  return {
    mj: o.gamesPlayed || 0,
    b: o.goals || 0,
    a: o.assists || 0,
    pts: o.points || 0,
    pm: o.plusMinus || 0,
    pun: o.pim || 0,
    ppb: o.powerPlayGoals || 0,
    ppp: o.powerPlayPoints || 0,
    bg: o.gameWinningGoals || 0,
    tirs: o.shots || 0,
    pct_tir: o.shootingPctg ?? null,
    tg_moy: o.avgToi || null,
  }
}

const texte = (v) => (v && typeof v === 'object' ? v.fr || v.default || '' : v || '')

export function normaliserFiche(landing, journal) {
  const d = landing.draftDetails
  return {
    id: landing.playerId,
    prenom: texte(landing.firstName),
    nom: texte(landing.lastName),
    numero: landing.sweaterNumber ?? null,
    photo: landing.headshot || null,
    position: landing.position || '',
    equipe: landing.currentTeamAbbrev || null,
    actif: landing.isActive !== false,
    naissance: {
      date: landing.birthDate || null,
      ville: texte(landing.birthCity),
      province: texte(landing.birthStateProvince),
      pays: landing.birthCountry || '',
    },
    taille_cm: landing.heightInCentimeters || null,
    poids_kg: landing.weightInKilograms || null,
    lance: landing.shootsCatches || '',
    repechage: d ? { annee: d.year, equipe: d.teamAbbrev, ronde: d.round, rang: d.overallPick } : null,
    saison_code: landing.featuredStats?.season || null,
    saison: stats(landing.featuredStats?.regularSeason?.subSeason),
    series: stats(landing.featuredStats?.playoffs?.subSeason),
    carriere: stats(landing.careerTotals?.regularSeason),
    carriere_series: stats(landing.careerTotals?.playoffs),
    saisons: (landing.seasonTotals || [])
      .filter((s) => s.gameTypeId === 2)
      .map((s) => ({
        saison: String(s.season || ''),
        ligue: s.leagueAbbrev || '',
        equipe: texte(s.teamName),
        equipe_court: texte(s.teamCommonName),
        ...stats(s),
      }))
      .reverse(),
    type_journal: journal?.gameTypeId || 2,
    matchs: (journal?.gameLog || []).map((g) => ({
      id: g.gameId,
      date: g.gameDate,
      adversaire: g.opponentAbbrev,
      domicile: g.homeRoadFlag === 'H',
      b: g.goals || 0,
      a: g.assists || 0,
      pts: g.points || 0,
      pm: g.plusMinus || 0,
      ppp: g.powerPlayPoints || 0,
      tirs: g.shots || 0,
      tg: g.toi || null,
    })),
  }
}

export async function handler(event) {
  const id = Number(event.queryStringParameters?.id)
  if (!Number.isInteger(id) || id < 8000000 || id > 9999999) return json(400, { error: 'Joueur inconnu.' }, SANS_CACHE)
  try {
    const [landing, journal] = await Promise.all([
      fetchJson(`${API}/player/${id}/landing`, 5000),
      fetchJson(`${API}/player/${id}/game-log/now`, 5000),
    ])
    if (!landing) {
      const raison = await fetch(`${API}/player/${id}/landing`)
        .then((r) => `HTTP ${r.status}`)
        .catch((e) => e.message)
      return json(503, { error: "L'API de la LNH ne répond pas. Réessaie dans une minute.", raison }, SANS_CACHE)
    }
    return json(200, normaliserFiche(landing, journal), CACHE_15_MIN)
  } catch (err) {
    return json(500, { error: err.message }, SANS_CACHE)
  }
}
