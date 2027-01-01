// Classement complet de la LNH (32 équipes), avec division et conférence.
import { CACHE_15_MIN, SANS_CACHE, fetchJson, json, urls } from '../lib/commun.js'

const DIVISIONS = { Atlantic: 'Atlantique', Metropolitan: 'Métropolitaine', Central: 'Centrale', Pacific: 'Pacifique' }
const CONFERENCES = { Eastern: 'Est', Western: 'Ouest' }

export async function handler() {
  try {
    const data = await fetchJson(urls.classement())
    const equipes = (data?.standings || []).map((t) => ({
      abbrev: t.teamAbbrev?.default || '',
      division: DIVISIONS[t.divisionName] || t.divisionName || '',
      conference: CONFERENCES[t.conferenceName] || t.conferenceName || '',
      rang_division: t.divisionSequence ?? 99,
      rang_conference: t.conferenceSequence ?? 99,
      matchs: t.gamesPlayed || 0,
      victoires: t.wins || 0,
      defaites: t.losses || 0,
      defaites_prol: t.otLosses || 0,
      points: t.points || 0,
      differentiel: t.goalDifferential ?? 0,
      clinch: t.clinchIndicator || '',
      sequence: t.streakCode ? `${t.streakCode}${t.streakCount || ''}` : '',
    }))
    if (!equipes.length) return json(503, { error: 'Classement vide reçu de la LNH.', equipes: [] }, SANS_CACHE)
    equipes.sort((a, b) => a.rang_conference - b.rang_conference)
    return json(200, { equipes }, CACHE_15_MIN)
  } catch (err) {
    return json(500, { error: err.message, equipes: [] }, SANS_CACHE)
  }
}
