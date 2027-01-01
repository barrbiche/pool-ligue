// Cron : dès qu'un match est fini, calcule les points de chaque membre des
// pools concernés (selon le pointage du pool : buts, passes, bonus AN / DN,
// but gagnant, tour du chapeau, pointage deviné) et envoie à chacun son résultat. Un même match de la LNH peut servir à
// plusieurs pools : on ne va chercher son boxscore qu'une seule fois.
import {
  bonusPronostic,
  calculerPointage,
  phraseRang,
  rangsAvantApres,
  reglesPointage,
  dateMontreal,
  libelleMatch,
  matchTermine,
  statsDuBoxscore,
  urls,
} from '../lib/commun.js'
import { butsDeLApi, detailProvince } from '../lib/pointage.js'

// Appelé par le cron « orchestre » (plus de planification à part).

const MATCHS_LNH_PAR_PASSAGE = 12


export async function calculerPoints({ supabase, lire, notifier, poolId = null, maintenant = new Date() }) {
  // Seulement les matchs déjà commencés : un match futur ne peut pas être fini.
  let requete = supabase
    .from('pl_matchs')
    .select('id, pool_id, nhl_game_id, date_match, equipe_dom, equipe_vis, points_calcules_at')
    .eq('statut', 'a_venir')
    .lte('date_match', maintenant.toISOString())
    .order('date_match', { ascending: true })
    .limit(200)
  if (poolId) requete = requete.eq('pool_id', poolId)
  const { data: matchs, error } = await requete
  if (error) throw error
  if (!matchs?.length) return { matchsTermines: [] }

  const parGame = new Map()
  for (const m of matchs) {
    if (!parGame.has(m.nhl_game_id)) parGame.set(m.nhl_game_id, [])
    parGame.get(m.nhl_game_id).push(m)
  }

  const bilan = { matchsTermines: [], annules: [], erreurs: [] }
  const scoresParDate = new Map() // une page des scores par date, pour les buts en AN/DN
  for (const [gameId, matchsDuPool] of [...parGame.entries()].slice(0, MATCHS_LNH_PAR_PASSAGE)) {
    try {
      const boxscore = await lire(urls.boxscore(gameId))
      // Un match reporté (ou disparu de l'API) depuis longtemps est mis de côté
      // pour ne pas bloquer les autres; creer-matchs le ramène s'il est replacé.
      const depuisHeures = (maintenant - new Date(matchsDuPool[0].date_match)) / 3600e3
      const reporte = boxscore?.gameScheduleState === 'PPD' && depuisHeures > 6
      const disparu = !boxscore && depuisHeures > 48
      if (reporte || disparu) {
        await supabase.from('pl_matchs').update({ statut: 'annule' }).in('id', matchsDuPool.map((m) => m.id))
        bilan.annules.push(gameId)
        continue
      }
      if (!boxscore) continue
      if (boxscore.gameScheduleState === 'CNCL') {
        await supabase.from('pl_matchs').update({ statut: 'annule' }).in('id', matchsDuPool.map((m) => m.id))
        bilan.annules.push(gameId)
        continue
      }
      if (!matchTermine(boxscore.gameState)) continue

      const stats = statsDuBoxscore(boxscore)
      const date = dateMontreal(matchsDuPool[0].date_match)
      if (!scoresParDate.has(date)) scoresParDate.set(date, await lire(urls.scoreDuJour(date)).catch(() => null))
      const jeu = (scoresParDate.get(date)?.games || []).find((g) => Number(g.id) === Number(gameId))
      const buts = butsDeLApi(jeu?.goals)
      for (const m of matchsDuPool) {
        await terminerMatch(supabase, m, boxscore, stats, notifier, buts)
        bilan.matchsTermines.push(m.id)
      }
    } catch (err) {
      bilan.erreurs.push({ game: gameId, erreur: String(err?.message || err) })
    }
  }
  return bilan
}

async function terminerMatch(supabase, match, boxscore, stats, notifier, buts = []) {
  const { data: choix, error } = await supabase
    .from('pl_choix')
    .select('user_id, joueur_nhl_id, joueur_nom')
    .eq('match_id', match.id)
  if (error) throw error

  // Pointages devinés. Si la table n'existe pas encore (SQL pas roulé), on
  // calcule quand même les points des joueurs, sans bonus.
  const { data: pronos, error: ePronos } = await supabase
    .from('pl_pronostics')
    .select('user_id, score_dom, score_vis')
    .eq('match_id', match.id)
  const parUser = Object.fromEntries((ePronos ? [] : pronos || []).map((p) => [p.user_id, p]))
  const scoreDom = boxscore.homeTeam?.score
  const scoreVis = boxscore.awayTeam?.score
  // Jokers : les points du match comptent double (table absente = aucun joker)
  const { data: jokers, error: eJokers } = await supabase.from('pl_jokers').select('user_id').eq('match_id', match.id)
  const avecJoker = new Set((eJokers ? [] : jokers || []).map((j) => j.user_id))
  // Pointage choisi par le créateur (colonne absente = pointage par défaut)
  const { data: pool } = await supabase.from('pl_pools').select('pointage').eq('id', match.pool_id).maybeSingle()
  const regles = reglesPointage(pool?.pointage)

  const lignes = (choix || []).map((c) => {
    const s = stats.get(Number(c.joueur_nhl_id)) || { buts: 0, passes: 0 }
    // Buts et passes : le sommaire du match fait foi. AN, DN et but gagnant : la liste des buts.
    const sp = detailProvince(buts, c.joueur_nhl_id, true)
    const extra = { an: sp.an, dn: sp.dn, pan: sp.pan, pdn: sp.pdn, bg: sp.bg }
    const pointage = calculerPointage(s.buts, s.passes, regles, extra)
    const bonus = bonusPronostic(parUser[c.user_id], scoreDom, scoreVis, regles)
    return {
      match_id: match.id,
      pool_id: match.pool_id,
      user_id: c.user_id,
      joueur_nhl_id: c.joueur_nhl_id,
      joueur_nom: c.joueur_nom,
      buts: s.buts,
      passes: s.passes,
      tour_chapeau: pointage.tour_chapeau,
      points: (pointage.points + bonus) * (avecJoker.has(c.user_id) ? 2 : 1),
      bonus,
      joker: avecJoker.has(c.user_id),
      buts_an: sp.an,
      buts_dn: sp.dn,
      extra,
    }
  })
  if (lignes.length) {
    // Colonnes « bonus » ou « joker » absentes (SQL pas roulé) : on les enlève et on réessaie.
    let aEnvoyer = lignes.map(({ extra: _, ...l }) => l)
    let { error: e } = await supabase.from('pl_resultats').upsert(aEnvoyer, { onConflict: 'match_id,user_id' })
    let col
    while (e && (col = ['buts_an', 'buts_dn', 'joker', 'bonus'].find((c) => c in aEnvoyer[0] && new RegExp(c, 'i').test(e.message || '')))) {
      aEnvoyer = aEnvoyer.map(({ [col]: _, ...l }) => l)
      ;({ error: e } = await supabase.from('pl_resultats').upsert(aEnvoyer, { onConflict: 'match_id,user_id' }))
    }
    if (e) throw e
  }
  // Un choix corrigé peut avoir changé de personne : on enlève les résultats orphelins.
  const avecChoix = lignes.map((l) => l.user_id)
  let nettoyage = supabase.from('pl_resultats').delete().eq('match_id', match.id)
  if (avecChoix.length) nettoyage = nettoyage.not('user_id', 'in', `(${avecChoix.join(',')})`)
  await nettoyage

  // Réserver le match avant d'envoyer les notifications : si deux passages
  // arrivent en même temps, un seul obtient la ligne.
  const premiereFois = !match.points_calcules_at
  const { data: reserve, error: e2 } = await supabase
    .from('pl_matchs')
    .update({
      statut: 'termine',
      score_dom: boxscore.homeTeam?.score ?? null,
      score_vis: boxscore.awayTeam?.score ?? null,
      points_calcules_at: new Date().toISOString(),
    })
    .eq('id', match.id)
    .eq('statut', 'a_venir')
    .select('id')
  if (e2) throw e2
  if (!reserve?.length || !premiereFois || !notifier) return

  // Résumé du soir : le rang de chacun après ce match.
  let rangs = new Map()
  try {
    const [{ data: membres }, { data: res }] = await Promise.all([
      supabase.from('pl_membres').select('user_id').eq('pool_id', match.pool_id),
      supabase.from('pl_resultats').select('user_id, points').eq('pool_id', match.pool_id),
    ])
    const totaux = new Map()
    for (const r of res || []) totaux.set(r.user_id, (totaux.get(r.user_id) || 0) + (r.points || 0))
    const gains = new Map(lignes.map((l) => [l.user_id, l.points]))
    if ((membres || []).length > 1) rangs = rangsAvantApres(membres.map((m) => m.user_id), totaux, gains)
  } catch {
    // Sans le rang, la notification part quand même.
  }

  for (const l of lignes) {
    const pointsJoueur = calculerPointage(l.buts, l.passes, regles, l.extra).points
    let corps =
      pointsJoueur > 0
        ? `${l.joueur_nom} : ${l.buts} but${l.buts > 1 ? 's' : ''}, ${l.passes} passe${l.passes > 1 ? 's' : ''}. +${pointsJoueur} pts${l.tour_chapeau ? ' avec le tour du chapeau!' : '.'}`
        : `${l.joueur_nom} a été blanchi. 0 pt ce soir.`
    if (l.bonus > 0) corps += ` 🎯 +${l.bonus} pour ton pointage deviné!`
    if (l.joker) corps += l.points > 0 ? ` 🃏 Joker : ${l.points} pts au total!` : ' 🃏 Joker brûlé.'
    if (rangs.has(l.user_id)) corps += ` ${phraseRang(rangs.get(l.user_id))}`
    await notifier(l.user_id, {
      titre: `Fin du match ${libelleMatch(match)}`,
      corps,
      url: `/pool/${match.pool_id}`,
    })
  }
}
