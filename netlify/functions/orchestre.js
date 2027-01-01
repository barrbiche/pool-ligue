// Le seul cron du site (aux 15 minutes). Il regarde d'abord s'il y a quelque
// chose à faire et s'arrête tout de suite sinon : pas d'appel à la LNH les
// jours et les heures sans match. Remplace creer-matchs, calculer-points,
// auto-assigner et rappels, qui sont maintenant appelés d'ici.
import { envoyerPush, fetchJson, json, supabaseAdmin } from '../lib/commun.js'
import { synchroniserMatchs } from './creer-matchs.js'
import { calculerPoints } from './calculer-points.js'
import { assignerChoix } from './auto-assigner.js'
import { envoyerRappels } from './rappels.js'
import { calculerProvince } from '../lib/province.js'

// L'horaire (toutes les 15 minutes) est dans netlify.toml.

const H = 3600e3

// Quoi faire maintenant? (pur, testé)
// - synchro du calendrier : au premier passage de chaque bloc de 3 heures;
// - choix et rappels : un match de pool commence dans les 7 prochaines heures;
// - points : un match de pool ou un choix de la province est commencé et pas encore noté.
export function planifier({ prochainMatch, plusVieuxEnCours, provinceEnAttente, maintenant }) {
  const t = maintenant.getTime()
  const synchro = maintenant.getUTCHours() % 3 === 0 && maintenant.getUTCMinutes() < 15
  const choix = !!prochainMatch && new Date(prochainMatch).getTime() - t < 7 * H
  const points = (!!plusVieuxEnCours && new Date(plusVieuxEnCours).getTime() <= t) || !!provinceEnAttente
  return { synchro, choix, points }
}

export async function handler() {
  const supabase = supabaseAdmin()
  const maintenant = new Date()
  const iso = maintenant.toISOString()
  const [prochain, enCours, province, pronosProvince] = await Promise.all([
    supabase.from('pl_matchs').select('date_match').eq('statut', 'a_venir').gte('date_match', iso).order('date_match').limit(1),
    supabase.from('pl_matchs').select('date_match').eq('statut', 'a_venir').lte('date_match', iso).limit(1),
    supabase.from('pl_province_choix').select('debut').is('points', null).lte('debut', new Date(maintenant - 90 * 60e3).toISOString()).limit(1),
    supabase.from('pl_province_pronos').select('debut').is('bonus', null).lte('debut', new Date(maintenant - 90 * 60e3).toISOString()).limit(1),
  ])
  const plan = planifier({
    prochainMatch: prochain.data?.[0]?.date_match,
    plusVieuxEnCours: enCours.data?.[0]?.date_match,
    provinceEnAttente: (!province.error && province.data?.length > 0) || (!pronosProvince.error && pronosProvince.data?.length > 0),
    maintenant,
  })
  const notifier = (u, m) => envoyerPush(supabase, u, m)
  const bilan = { plan }
  const etape = async (nom, f) => {
    try {
      bilan[nom] = await f()
    } catch (err) {
      bilan[nom] = { erreur: String(err?.message || err) }
    }
  }
  if (plan.synchro) await etape('synchro', () => synchroniserMatchs({ supabase, lire: fetchJson }))
  if (plan.choix) {
    await etape('assignation', () => assignerChoix({ supabase, lire: fetchJson }))
    await etape('rappels', () => envoyerRappels({ supabase, notifier }))
  }
  if (plan.points) {
    await etape('points', () => calculerPoints({ supabase, lire: fetchJson, notifier }))
    await etape('province', () => calculerProvince({ supabase, lire: fetchJson }))
  }
  await noterPassage(supabase, plan, bilan)
  return json(200, bilan)
}

// Pour le quartier général : le dernier passage (toujours) et une ligne de
// journal quand le robot a travaillé ou a eu une erreur. Jamais bloquant.
export function resumerBilan(plan, bilan) {
  const etapes = Object.keys(bilan).filter((k) => k !== 'plan')
  const erreurs = etapes.filter((k) => bilan[k]?.erreur).map((k) => `${k} : ${bilan[k].erreur}`)
  if (!etapes.length) return null
  return {
    niveau: erreurs.length ? 'erreur' : 'info',
    message: erreurs.length ? erreurs.join(' | ').slice(0, 500) : `OK : ${etapes.join(', ')}`,
  }
}

async function noterPassage(supabase, plan, bilan) {
  try {
    await supabase.from('pl_etat').upsert({ cle: 'orchestre', valeur: bilan, maj: new Date().toISOString() })
    const ligne = resumerBilan(plan, bilan)
    if (ligne) await supabase.from('pl_journal').insert({ source: 'orchestre', ...ligne })
    if (plan.synchro) {
      await supabase.from('pl_journal').delete().lt('quand', new Date(Date.now() - 30 * 24 * H).toISOString())
    }
  } catch {
    // Tables du quartier général pas encore créées : on ignore.
  }
}
