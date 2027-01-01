// Le bracket des séries d'une saison. ?saison=20262027. Cache 5 min.
import { SANS_CACHE, fetchJson, json, saisonEnCours } from '../lib/commun.js'
import { chargerBracket } from '../lib/bracket.js'

const CACHE_5_MIN = { 'Cache-Control': 'public, max-age=60', 'Netlify-CDN-Cache-Control': 'public, s-maxage=300, stale-while-revalidate=900' }

export async function handler(event) {
  const saison = String(event.queryStringParameters?.saison || saisonEnCours().codeApi)
  if (!/^\d{8}$/.test(saison)) return json(400, { error: 'Saison invalide.' }, SANS_CACHE)
  try {
    const bracket = await chargerBracket((url) => fetchJson(url, 4000, 1), saison)
    return json(200, { saison, ...bracket }, CACHE_5_MIN)
  } catch (err) {
    return json(500, { error: err.message }, SANS_CACHE)
  }
}
