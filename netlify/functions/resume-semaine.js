// Cron : le lundi matin, chaque membre reçoit le résumé de sa semaine dans
// ses pools actifs (points, rang, meilleur choix), par notification.
import { envoyerPush, supabaseAdmin } from './_commun.js'

export const config = { schedule: '7 14 * * 1' } // lundi 9 h 07 (heure de l'Est, hiver)

const rangFr = (n) => (n === 1 ? '1er' : `${n}e`)
const SEMAINE_MS = 7 * 864e5

function rangs(totaux) {
  const v = Object.values(totaux)
  return Object.fromEntries(Object.entries(totaux).map(([u, p]) => [u, 1 + v.filter((x) => x > p).length]))
}

// Retourne Map(user_id → { titre, corps, url })
export function resumeSemaine({ pools, membres, matchs, resultats, maintenant = new Date() }) {
  const debut = maintenant.getTime() - SEMAINE_MS
  const lignesParUser = new Map()
  for (const pool of pools) {
    const lesMembres = membres.filter((m) => m.pool_id === pool.id)
    const finis = matchs.filter((m) => m.pool_id === pool.id && m.statut === 'termine')
    const semaine = new Set(finis.filter((m) => new Date(m.date_match).getTime() >= debut).map((m) => m.id))
    if (!semaine.size) continue
    const avant = new Set(finis.filter((m) => !semaine.has(m.id)).map((m) => m.id))
    const tMaintenant = Object.fromEntries(lesMembres.map((m) => [m.user_id, 0]))
    const tAvant = { ...tMaintenant }
    const deLaSemaine = {}
    for (const r of resultats) {
      if (r.pool_id !== pool.id || !(r.user_id in tMaintenant)) continue
      if (semaine.has(r.match_id) || avant.has(r.match_id)) tMaintenant[r.user_id] += r.points
      if (avant.has(r.match_id)) tAvant[r.user_id] += r.points
      if (semaine.has(r.match_id)) (deLaSemaine[r.user_id] ||= []).push(r)
    }
    const rMaintenant = rangs(tMaintenant)
    const rAvant = rangs(tAvant)
    for (const m of lesMembres) {
      const miens = deLaSemaine[m.user_id] || []
      const pts = miens.reduce((s, r) => s + r.points, 0)
      const ecart = avant.size ? rAvant[m.user_id] - rMaintenant[m.user_id] : 0
      let ligne = `${pool.nom} : +${pts} pt${pts > 1 ? 's' : ''}, ${rangFr(rMaintenant[m.user_id])}`
      if (ecart > 0) ligne += ` (monte de ${ecart})`
      if (ecart < 0) ligne += ` (descend de ${-ecart})`
      const meilleur = [...miens].sort((a, b) => b.points - a.points)[0]
      if (meilleur?.points > 0) ligne += `. Meilleur choix : ${meilleur.joueur_nom} (${meilleur.points} pts)`
      ;(lignesParUser.get(m.user_id) || lignesParUser.set(m.user_id, []).get(m.user_id)).push({ pool, ligne })
    }
  }
  const messages = new Map()
  for (const [user, lignes] of lignesParUser) {
    messages.set(user, {
      titre: lignes.length === 1 ? `Ta semaine dans ${lignes[0].pool.nom}` : 'Ta semaine dans tes pools',
      corps: lignes.map((l) => (lignes.length === 1 ? l.ligne.slice(l.pool.nom.length + 3) : l.ligne)).join('\n'),
      url: lignes.length === 1 ? `/pool/${lignes[0].pool.id}?onglet=classement` : '/pools',
    })
  }
  return messages
}

async function toutLire(construire) {
  const sortie = []
  for (let de = 0; ; de += 1000) {
    const { data, error } = await construire(de, de + 999)
    if (error) throw error
    sortie.push(...(data || []))
    if (!data || data.length < 1000) return sortie
  }
}

export async function handler() {
  const supabase = supabaseAdmin()
  const { data: pools, error } = await supabase.from('pl_pools').select('id, nom').eq('statut', 'actif')
  if (error) throw error
  if (!pools?.length) return { statusCode: 200, body: 'Aucun pool actif' }
  const ids = pools.map((p) => p.id)
  const [membres, matchs, resultats] = await Promise.all([
    toutLire((de, a) => supabase.from('pl_membres').select('pool_id, user_id').in('pool_id', ids).range(de, a)),
    toutLire((de, a) => supabase.from('pl_matchs').select('id, pool_id, date_match, statut').in('pool_id', ids).eq('statut', 'termine').range(de, a)),
    toutLire((de, a) => supabase.from('pl_resultats').select('match_id, pool_id, user_id, points, joueur_nom').in('pool_id', ids).range(de, a)),
  ])
  const messages = resumeSemaine({ pools, membres, matchs, resultats })
  let envoyes = 0
  for (const [user, message] of messages) envoyes += await envoyerPush(supabase, user, message)
  return { statusCode: 200, body: `${messages.size} résumés, ${envoyes} notifications` }
}
