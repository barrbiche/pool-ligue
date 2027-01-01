// Retire l'abonnement aux notifications d'un appareil (ou de tous, sans endpoint).
import { SANS_CACHE, json, lireCorps, supabaseAdmin, utilisateurConnecte } from '../lib/commun.js'

export async function handler(event) {
  if (event.httpMethod !== 'POST') return json(405, { error: 'POST seulement.' }, SANS_CACHE)
  try {
    const supabase = supabaseAdmin()
    const user = await utilisateurConnecte(supabase, event)
    if (!user) return json(401, { error: 'Connecte-toi pour continuer.' }, SANS_CACHE)
    const endpoint = lireCorps(event)?.endpoint
    let requete = supabase.from('pl_abonnements_push').delete().eq('user_id', user.id)
    if (typeof endpoint === 'string') requete = requete.eq('endpoint', endpoint)
    const { error } = await requete
    if (error) throw error
    return json(200, { ok: true }, SANS_CACHE)
  } catch (err) {
    return json(500, { error: err.message }, SANS_CACHE)
  }
}
