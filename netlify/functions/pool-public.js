// La page publique d'un pool : ?lien=xxxxxxxxxx (activé par le créateur).
// On ne renvoie que des pseudos, des couleurs et des points : aucun
// identifiant de compte, aucun courriel, jamais le code d'invitation.
import { SANS_CACHE, json, supabaseAdmin } from '../lib/commun.js'

const CACHE_5_MIN = { 'Cache-Control': 'public, max-age=60', 'Netlify-CDN-Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' }
const COLONNES_RESULTAT = ['match_id', 'user_id', 'points', 'buts', 'passes', 'tour_chapeau', 'bonus', 'joker', 'joueur_nhl_id', 'joueur_nom']

// Remplace les identifiants des membres par m1, m2… (dans l'ordre des rangs).
export function anonymiser({ pool, membres, profils, matchs, resultats }) {
  const pseudos = Object.fromEntries(profils.map((p) => [p.user_id, p.pseudo]))
  const ordre = [...membres].sort((a, b) => a.rang - b.rang)
  const alias = Object.fromEntries(ordre.map((m, i) => [m.user_id, `m${i + 1}`]))
  return {
    pool: { nom: pool.nom, type: pool.type, saison: pool.saison, equipes: pool.equipes, statut: pool.statut },
    membres: ordre.map((m) => ({ user_id: alias[m.user_id], pseudo: pseudos[m.user_id] || '?', couleur: m.couleur, rang: m.rang })),
    matchs: matchs.map((m) => ({
      id: m.id,
      statut: m.statut,
      date_match: m.date_match,
      equipe_dom: m.equipe_dom,
      equipe_vis: m.equipe_vis,
      score_dom: m.score_dom,
      score_vis: m.score_vis,
    })),
    resultats: resultats
      .filter((r) => alias[r.user_id])
      .map((r) => ({ ...Object.fromEntries(COLONNES_RESULTAT.filter((c) => c in r).map((c) => [c, r[c]])), user_id: alias[r.user_id] })),
  }
}

export async function handler(event) {
  const lien = String(event.queryStringParameters?.lien || '')
  if (!/^[a-f0-9]{10}$/.test(lien)) return json(400, { error: 'Lien invalide.' }, SANS_CACHE)
  try {
    const supabase = supabaseAdmin()
    const { data: pool, error } = await supabase.from('pl_pools').select('*').eq('lien_public', lien).maybeSingle()
    if (error || !pool) return json(404, { error: 'Cette page publique n’existe pas ou a été retirée.' }, SANS_CACHE)
    const [{ data: membres }, { data: matchs }, { data: resultats }] = await Promise.all([
      supabase.from('pl_membres').select('user_id, couleur, rang').eq('pool_id', pool.id),
      supabase.from('pl_matchs').select('*').eq('pool_id', pool.id).neq('statut', 'annule').order('date_match', { ascending: true }).limit(1000),
      supabase.from('pl_resultats').select('*').eq('pool_id', pool.id).order('match_id').limit(5000),
    ])
    const { data: profils } = await supabase
      .from('pl_profils')
      .select('user_id, pseudo')
      .in('user_id', (membres || []).map((m) => m.user_id))
    return json(200, anonymiser({ pool, membres: membres || [], profils: profils || [], matchs: matchs || [], resultats: resultats || [] }), CACHE_5_MIN)
  } catch (err) {
    return json(500, { error: err.message }, SANS_CACHE)
  }
}
