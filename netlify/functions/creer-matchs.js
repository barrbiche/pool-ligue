// Cron : crée en base les matchs à venir (30 jours) de chaque pool actif, met
// à jour les dates qui bougent, annule les matchs qui n'auront pas lieu, puis
// remet la rotation de l'ordre de choix à jour. Pour les pools des séries, il
// note aussi les équipes éliminées (le créateur peut alors les remplacer).
import {
  equipeEliminee,
  fetchJson,
  json,
  ordreBase,
  parLots,
  planifierMatchs,
  recalculerOrdres,
  supabaseAdmin,
  urls, avecSeriesPool } from '../lib/commun.js'
import { ABBREVS } from '../lib/equipes.js'

// Appelé par le cron « orchestre » (plus de planification à part).


export async function synchroniserMatchs({ supabase, lire, poolId = null, complet = true, maintenant = new Date() }) {
  let requete = supabase
    .from('pl_pools')
    .select('id, type, saison, equipes, equipes_eliminees, date_debut')
    .eq('statut', 'actif')
  if (poolId) requete = requete.eq('id', poolId)
  const { data: pools, error } = await requete
  if (error) throw error
  if (!pools?.length) return { pools: 0 }

  // « complet » = aussi calculer les équipes éliminées (32 calendriers). Le
  // bouton du site s'en passe pour répondre vite; le cron, lui, le fait.
  const avecSeries = complet && pools.some((p) => avecSeriesPool(p.type))

  // Classement : les équipes déjà hors course (clinchIndicator « e »).
  const horsCourse = new Set()
  if (avecSeries) {
    const classement = await lire(urls.classement())
    for (const t of classement?.standings || []) {
      if (t.clinchIndicator === 'e') horsCourse.add(t.teamAbbrev?.default)
    }
  }

  // Un seul appel par équipe et par saison, peu importe le nombre de pools.
  const demandes = new Map()
  for (const p of pools) {
    const equipes =
      avecSeries && avecSeriesPool(p.type) ? ABBREVS.filter((a) => !horsCourse.has(a)) : p.equipes
    for (const e of equipes) demandes.set(`${e}:${p.saison}`, { equipe: e, saison: p.saison })
  }
  const calendriersParCle = {}
  await parLots([...demandes.entries()], 6, async ([cle, d]) => {
    const data = await lire(urls.calendrier(d.equipe, d.saison))
    calendriersParCle[cle] = data?.games || null
  })

  const bilan = { pools: pools.length, crees: 0, modifies: 0, annules: 0, ordres: 0, erreurs: [] }

  for (const pool of pools) {
    try {
      const calendriers = {}
      for (const e of ABBREVS) {
        const games = calendriersParCle[`${e}:${pool.saison}`]
        if (games) calendriers[e] = games
      }
      // Sans calendrier pour une équipe suivie (API en panne), on ne touche à
      // rien pour ce pool : mieux vaut attendre que d'annuler des matchs à tort.
      if (pool.equipes.some((e) => !calendriers[e])) {
        bilan.erreurs.push({ pool: pool.id, erreur: 'calendrier manquant' })
        continue
      }

      const { data: existants, error: errExistants } = await supabase
        .from('pl_matchs')
        .select('id, nhl_game_id, date_match, statut, equipes_choix, ordre_choix')
        .eq('pool_id', pool.id)
      if (errExistants) throw errExistants

      const plan = planifierMatchs(pool, calendriers, existants || [], maintenant)
      if (plan.aCreer.length) {
        const { error: e } = await supabase
          .from('pl_matchs')
          .upsert(plan.aCreer, { onConflict: 'pool_id,nhl_game_id', ignoreDuplicates: true })
        if (e) throw e
      }
      for (const { id, ...changements } of plan.aModifier) {
        const { error: e } = await supabase.from('pl_matchs').update(changements).eq('id', id)
        if (e) throw e
      }
      if (plan.aAnnuler.length) {
        const { error: e } = await supabase
          .from('pl_matchs')
          .update({ statut: 'annule' })
          .in('id', plan.aAnnuler)
        if (e) throw e
      }
      bilan.crees += plan.aCreer.length
      bilan.modifies += plan.aModifier.length
      bilan.annules += plan.aAnnuler.length

      bilan.ordres += await remettreOrdresAJour(supabase, pool.id, maintenant)

      if (avecSeries && avecSeriesPool(pool.type)) {
        // Pool saison + séries : les équipes hors course comptent comme éliminées
        // seulement une fois les séries commencées.
        const seriesCommencees =
          pool.type === 'series' || Object.values(calendriers).some((games) => games.some((g) => g.gameType === 3))
        const eliminees = seriesCommencees
          ? ABBREVS.filter((e) => horsCourse.has(e) || (calendriers[e] && equipeEliminee(e, calendriers[e])))
          : []
        if (eliminees.join() !== (pool.equipes_eliminees || []).join()) {
          await supabase.from('pl_pools').update({ equipes_eliminees: eliminees }).eq('id', pool.id)
        }
      }
    } catch (err) {
      bilan.erreurs.push({ pool: pool.id, erreur: String(err?.message || err) })
    }
  }
  return bilan
}

export async function remettreOrdresAJour(supabase, poolId, maintenant = new Date()) {
  const [{ data: membres }, { data: matchs }] = await Promise.all([
    supabase.from('pl_membres').select('user_id, rang').eq('pool_id', poolId),
    supabase
      .from('pl_matchs')
      .select('id, date_match, statut, ordre_choix')
      .eq('pool_id', poolId)
      .order('date_match', { ascending: true }),
  ])
  if (!membres?.length || !matchs?.length) return 0
  const { data: choix } = await supabase.from('pl_choix').select('match_id').eq('pool_id', poolId)
  const avecChoix = new Set((choix || []).map((c) => String(c.match_id)))
  const changements = recalculerOrdres(matchs, avecChoix, ordreBase(membres), maintenant)
  for (const c of changements) {
    await supabase.from('pl_matchs').update({ ordre_choix: c.ordre }).eq('id', c.id)
  }
  return changements.length
}
