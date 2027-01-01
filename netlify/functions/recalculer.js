// Bouton du créateur : recalcule tout de suite les points des matchs finis
// de son pool (après avoir corrigé un choix), sans attendre le cron.
import { SANS_CACHE, envoyerPush, fetchJson, json, lireCorps, supabaseAdmin, utilisateurConnecte } from '../lib/commun.js'
import { calculerPoints } from './calculer-points.js'
import { remettreOrdresAJour } from './creer-matchs.js'

export async function handler(event) {
  if (event.httpMethod !== 'POST') return json(405, { error: 'POST seulement.' }, SANS_CACHE)
  try {
    const supabase = supabaseAdmin()
    const user = await utilisateurConnecte(supabase, event)
    if (!user) return json(401, { error: 'Connecte-toi pour continuer.' }, SANS_CACHE)
    const poolId = lireCorps(event)?.pool_id
    const { data: pool } = await supabase.from('pl_pools').select('id, createur_id').eq('id', poolId).maybeSingle()
    if (!pool || pool.createur_id !== user.id) return json(403, { error: 'Seul le créateur du pool peut faire ça.' }, SANS_CACHE)

    const bilan = await calculerPoints({
      supabase,
      lire: fetchJson,
      poolId,
      notifier: (u, m) => envoyerPush(supabase, u, m),
    })
    await remettreOrdresAJour(supabase, poolId)
    return json(200, bilan, SANS_CACHE)
  } catch (err) {
    return json(500, { error: err.message }, SANS_CACHE)
  }
}
