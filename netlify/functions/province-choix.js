// Pool de la province : POST { nhl_game_id, joueur_nhl_id } pour choisir son joueur du soir,
// { action: 'joker', jour, nhl_game_id, joker: true|false } pour jouer ou retirer son joker x2,
// ou { action: 'prono', nhl_game_id, score_vis, score_dom } pour deviner le pointage d'un match.
import { SANS_CACHE, fetchJson, json, lireCorps, supabaseAdmin, utilisateurConnecte } from '../lib/commun.js'
import { basculerJokerProvince, enregistrerChoixProvince, enregistrerPronoProvince } from '../lib/province.js'

export async function handler(event) {
  if (event.httpMethod !== 'POST') return json(405, { error: 'POST seulement.' }, SANS_CACHE)
  try {
    const supabase = supabaseAdmin()
    const user = await utilisateurConnecte(supabase, event)
    const corps = lireCorps(event)
    if (!corps) return json(400, { error: 'Requête illisible.' }, SANS_CACHE)
    if (corps.action === 'prono') {
      const r = await enregistrerPronoProvince({ supabase, user, corps, lire: (url) => fetchJson(url, 4000, 1) })
      return json(r.statut, r.ok ? { ok: true } : { error: r.erreur }, SANS_CACHE)
    }
    if (corps.action === 'joker') {
      const r = await basculerJokerProvince({ supabase, user, corps })
      return json(r.statut, r.ok ? { ok: true, joker: r.joker, restants: r.restants } : { error: r.erreur }, SANS_CACHE)
    }
    const r = await enregistrerChoixProvince({ supabase, user, corps, lire: (url) => fetchJson(url, 4000, 1) })
    return json(r.statut, r.ok ? { ok: true, jour: r.jour, joueur: r.joueur } : { error: r.erreur }, SANS_CACHE)
  } catch (err) {
    return json(500, { error: err.message }, SANS_CACHE)
  }
}
