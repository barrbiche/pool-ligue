// Appelé par le site juste après un choix : prévient tout de suite la
// personne suivante que c'est son tour (si le match est dans les 48 h; plus
// loin, le cron des rappels s'en charge le jour même).
import { SANS_CACHE, envoyerPush, json, lireCorps, prochainAChoisir, supabaseAdmin, utilisateurConnecte } from '../lib/commun.js'
import { messageTour } from './rappels.js'

export async function handler(event) {
  if (event.httpMethod !== 'POST') return json(405, { error: 'POST seulement.' }, SANS_CACHE)
  try {
    const supabase = supabaseAdmin()
    const user = await utilisateurConnecte(supabase, event)
    if (!user) return json(401, { error: 'Connecte-toi pour continuer.' }, SANS_CACHE)
    const matchId = Number(lireCorps(event)?.match_id)
    if (!matchId) return json(400, { error: 'Match manquant.' }, SANS_CACHE)

    const { data: match } = await supabase
      .from('pl_matchs')
      .select('id, pool_id, date_match, equipe_dom, equipe_vis, ordre_choix, rappels, statut')
      .eq('id', matchId)
      .maybeSingle()
    if (!match || match.statut !== 'a_venir') return json(200, { envoye: false }, SANS_CACHE)

    const { data: membre } = await supabase
      .from('pl_membres')
      .select('user_id')
      .eq('pool_id', match.pool_id)
      .eq('user_id', user.id)
      .maybeSingle()
    if (!membre) return json(403, { error: 'Tu ne fais pas partie de ce pool.' }, SANS_CACHE)

    const dans48h = Date.now() + 48 * 3600e3
    if (new Date(match.date_match).getTime() > dans48h) return json(200, { envoye: false }, SANS_CACHE)

    const { data: choix } = await supabase.from('pl_choix').select('user_id').eq('match_id', match.id)
    const prochain = prochainAChoisir(match.ordre_choix, new Set((choix || []).map((c) => c.user_id)))
    if (!prochain || (match.rappels || []).includes(prochain)) return json(200, { envoye: false }, SANS_CACHE)

    await envoyerPush(supabase, prochain, messageTour(match, match.ordre_choix.indexOf(prochain)))
    await supabase.from('pl_matchs').update({ rappels: [...(match.rappels || []), prochain] }).eq('id', match.id)
    return json(200, { envoye: true }, SANS_CACHE)
  } catch (err) {
    return json(500, { error: err.message }, SANS_CACHE)
  }
}
