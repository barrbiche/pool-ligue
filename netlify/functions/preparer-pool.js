// Appelé par le site juste après la création d'un pool (ou quand quelqu'un le
// rejoint) : crée ses matchs à venir tout de suite, sans attendre le cron.
import { SANS_CACHE, fetchJson, json, lireCorps, supabaseAdmin, utilisateurConnecte } from '../lib/commun.js'
import { synchroniserMatchs } from './creer-matchs.js'

export async function handler(event) {
  if (event.httpMethod !== 'POST') return json(405, { error: 'POST seulement.' }, SANS_CACHE)
  try {
    const supabase = supabaseAdmin()
    const user = await utilisateurConnecte(supabase, event)
    if (!user) return json(401, { error: 'Connecte-toi pour continuer.' }, SANS_CACHE)
    const poolId = lireCorps(event)?.pool_id
    const { data: membre } = await supabase
      .from('pl_membres')
      .select('user_id')
      .eq('pool_id', poolId)
      .eq('user_id', user.id)
      .maybeSingle()
    if (!membre) return json(403, { error: 'Tu ne fais pas partie de ce pool.' }, SANS_CACHE)
    const bilan = await synchroniserMatchs({ supabase, lire: fetchJson, poolId, complet: false })
    return json(200, bilan, SANS_CACHE)
  } catch (err) {
    return json(500, { error: err.message }, SANS_CACHE)
  }
}
