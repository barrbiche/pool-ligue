// Enregistre l'abonnement aux notifications de l'appareil de la personne connectée.
import { SANS_CACHE, json, lireCorps, supabaseAdmin, utilisateurConnecte } from '../lib/commun.js'

export async function handler(event) {
  if (event.httpMethod !== 'POST') return json(405, { error: 'POST seulement.' }, SANS_CACHE)
  try {
    const supabase = supabaseAdmin()
    const user = await utilisateurConnecte(supabase, event)
    if (!user) return json(401, { error: 'Connecte-toi pour activer les notifications.' }, SANS_CACHE)
    const corps = lireCorps(event)
    const sub = corps?.subscription
    if (!sub || typeof sub.endpoint !== 'string' || !sub.endpoint.startsWith('https://')) {
      return json(400, { error: 'Abonnement invalide.' }, SANS_CACHE)
    }
    const { error } = await supabase
      .from('pl_abonnements_push')
      .upsert({ endpoint: sub.endpoint, user_id: user.id, subscription: sub }, { onConflict: 'endpoint' })
    if (error) throw error
    return json(200, { ok: true }, SANS_CACHE)
  } catch (err) {
    return json(500, { error: err.message }, SANS_CACHE)
  }
}
