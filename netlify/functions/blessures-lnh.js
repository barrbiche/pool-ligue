// Blessures de toute la LNH. Source non officielle (ESPN) : best-effort, on
// l'affiche comme une indication, jamais comme un blocage. Cache 30 min.
import { SANS_CACHE, fetchJson, json } from '../lib/commun.js'
import { ABBREVS } from '../lib/equipes.js'

const SOURCE = 'https://site.api.espn.com/apis/site/v2/sports/hockey/nhl/injuries'
const CACHE_30_MIN = { 'Cache-Control': 'public, max-age=300', 'Netlify-CDN-Cache-Control': 'public, s-maxage=1800, stale-while-revalidate=3600' }

// ESPN n'écrit pas toujours les équipes comme la LNH.
const ABBREV_ESPN = { TB: 'TBL', NJ: 'NJD', SJ: 'SJS', LA: 'LAK', UTAH: 'UTA', WAS: 'WSH', MON: 'MTL', CLB: 'CBJ', NAS: 'NSH', ARI: 'UTA' }

const STATUTS = {
  out: 'Absent',
  'injured reserve': 'Liste des blessés',
  'long-term injured reserve': 'Liste des blessés (long terme)',
  'day-to-day': 'Incertain',
  suspension: 'Suspendu',
  suspended: 'Suspendu',
}

const BLESSURES = {
  'lower body': 'bas du corps',
  'upper body': 'haut du corps',
  knee: 'genou',
  ankle: 'cheville',
  hamstring: 'ischio-jambiers',
  shoulder: 'épaule',
  concussion: 'commotion',
  head: 'tête',
  groin: 'aine',
  hand: 'main',
  wrist: 'poignet',
  foot: 'pied',
  back: 'dos',
  hip: 'hanche',
  illness: 'maladie',
  undisclosed: 'non dévoilée',
  leg: 'jambe',
  elbow: 'coude',
  neck: 'cou',
  face: 'visage',
  finger: 'doigt',
  thumb: 'pouce',
  ribs: 'côtes',
  chest: 'poitrine',
  abdomen: 'abdomen',
  quadriceps: 'quadriceps',
  calf: 'mollet',
  achilles: "tendon d'Achille",
}

export function abbrevLnh(abbrev) {
  const a = String(abbrev || '').toUpperCase()
  if (ABBREVS.includes(a)) return a
  return ABBREV_ESPN[a] || null
}

export function normaliserBlessures(data) {
  const sortie = []
  for (const equipe of data?.injuries || []) {
    for (const b of equipe.injuries || []) {
      const nom = b.athlete?.displayName
      const abbrev = abbrevLnh(b.athlete?.team?.abbreviation)
      if (!nom || !abbrev) continue
      const statut = String(b.status || b.type?.description || '').trim()
      const type = String(b.details?.type || '').trim()
      sortie.push({
        nom,
        equipe: abbrev,
        statut: STATUTS[statut.toLowerCase()] || statut || 'Blessé',
        blessure: BLESSURES[type.toLowerCase()] || type.toLowerCase() || null,
        retour: /^\d{4}-\d{2}-\d{2}/.test(b.details?.returnDate || '') ? b.details.returnDate.slice(0, 10) : null,
        depuis: b.date || null,
      })
    }
  }
  return sortie
}

export async function handler() {
  try {
    const data = await fetchJson(SOURCE, 5000, 1)
    if (!data) return json(503, { error: 'La source des blessures ne répond pas.' }, SANS_CACHE)
    return json(200, { blessures: normaliserBlessures(data), source: 'ESPN' }, CACHE_30_MIN)
  } catch (err) {
    return json(500, { error: err.message }, SANS_CACHE)
  }
}
