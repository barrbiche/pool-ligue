// Envoie une notification d'essai à la personne connectée (juste après l'activation).
import { SANS_CACHE, envoyerPush, json, supabaseAdmin, utilisateurConnecte } from '../lib/commun.js'

export async function handler(event) {
  if (event.httpMethod !== 'POST') return json(405, { error: 'POST seulement.' }, SANS_CACHE)
  const supabase = supabaseAdmin()
  const user = await utilisateurConnecte(supabase, event)
  if (!user) return json(401, { error: 'Connecte-toi pour continuer.' }, SANS_CACHE)
  const envoyes = await envoyerPush(supabase, user.id, {
    titre: 'Notifications activées',
    corps: 'On va te prévenir quand ce sera ton tour de choisir.',
    url: '/',
  })
  return json(200, { envoyes }, SANS_CACHE)
}
