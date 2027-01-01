// Enregistrer sa prédiction pour une série : POST { pool_id, lettre, gagnant, matchs }.
// Vérifie auprès de la LNH que la série n'est pas commencée (c'est pour ça
// que l'écriture passe ici et pas directement par Supabase).
import { SANS_CACHE, fetchJson, json, lireCorps, supabaseAdmin, utilisateurConnecte } from '../lib/commun.js'
import { chargerBracket, validerPrediction } from '../lib/bracket.js'

export async function enregistrerPrediction({ supabase, user, corps, lire, maintenant = new Date() }) {
  if (!user) return { statut: 401, erreur: 'Connecte-toi pour prédire.' }
  const { pool_id: poolId, lettre, gagnant, matchs } = corps || {}
  if (typeof poolId !== 'string' || !/^[A-O]$/.test(lettre || '')) return { statut: 400, erreur: 'Requête invalide.' }
  const { data: pool } = await supabase.from('pl_pools').select('id, saison').eq('id', poolId).maybeSingle()
  if (!pool) return { statut: 404, erreur: 'Pool introuvable.' }
  const { data: membre } = await supabase.from('pl_membres').select('user_id').eq('pool_id', poolId).eq('user_id', user.id).maybeSingle()
  if (!membre) return { statut: 403, erreur: 'Tu ne fais pas partie de ce pool.' }
  const bracket = await chargerBracket(lire, pool.saison)
  const serie = bracket.series.find((s) => s.lettre === lettre)
  const probleme = validerPrediction(serie, gagnant, matchs, maintenant)
  if (probleme) return { statut: 400, erreur: probleme }
  const { error } = await supabase.from('pl_bracket').upsert(
    {
      pool_id: poolId,
      user_id: user.id,
      saison: pool.saison,
      lettre,
      ronde: serie.ronde,
      gagnant,
      matchs,
      debut: serie.debut,
      updated_at: maintenant.toISOString(),
    },
    { onConflict: 'pool_id,user_id,saison,lettre' }
  )
  if (error) {
    if (/pl_bracket/i.test(error.message || '')) return { statut: 500, erreur: 'Le bracket n’est pas encore installé dans Supabase.' }
    throw error
  }
  return { statut: 200, ok: true }
}

export async function handler(event) {
  if (event.httpMethod !== 'POST') return json(405, { error: 'POST seulement.' }, SANS_CACHE)
  try {
    const supabase = supabaseAdmin()
    const user = await utilisateurConnecte(supabase, event)
    const corps = lireCorps(event)
    if (!corps) return json(400, { error: 'Requête illisible.' }, SANS_CACHE)
    const r = await enregistrerPrediction({ supabase, user, corps, lire: (url) => fetchJson(url, 4000, 1) })
    return json(r.statut, r.ok ? { ok: true } : { error: r.erreur }, SANS_CACHE)
  } catch (err) {
    return json(500, { error: err.message }, SANS_CACHE)
  }
}
