// Pool de la province : enregistrer le choix du soir et noter les matchs finis.
import { dateMontreal, matchTermine, statsDuBoxscore, urls } from './_commun.js'
import { butsDeLApi, detailProvince, matchsDuSoir, MATCHS_PROVINCE, pointsProvince } from './_pointage.js'

const nomComplet = (j) => `${j.firstName?.default || ''} ${j.lastName?.default || ''}`.trim()

// Choisir (ou changer) son joueur dans un des 5 matchs du soir. Vérifie auprès
// de la LNH que le match fait partie du tirage, qu'il n'est pas commencé et que
// le joueur est dans une des deux équipes.
export async function enregistrerChoixProvince({ supabase, user, corps, lire, maintenant = new Date() }) {
  if (!user) return { statut: 401, erreur: 'Connecte-toi pour jouer.' }
  const gameId = Number(corps?.nhl_game_id)
  const joueurId = Number(corps?.joueur_nhl_id)
  if (!Number.isInteger(gameId) || !Number.isInteger(joueurId)) return { statut: 400, erreur: 'Requête invalide.' }

  const match = await lire(urls.landing(gameId))
  if (!match?.startTimeUTC) return { statut: 404, erreur: 'Match introuvable.' }
  if (new Date(match.startTimeUTC) <= maintenant || !['FUT', 'PRE'].includes(match.gameState)) {
    return { statut: 400, erreur: 'Ce match est commencé : choisis un joueur d’un match à venir.' }
  }
  const jour = match.gameDate || dateMontreal(match.startTimeUTC)
  const soir = await lire(urls.scoreDuJour(jour))
  if (!matchsDuSoir(jour, (soir?.games || []).map((g) => g.id)).includes(gameId)) {
    return { statut: 400, erreur: `Ce match ne fait pas partie des ${MATCHS_PROVINCE} matchs du soir.` }
  }
  const equipes = [match.awayTeam?.abbrev, match.homeTeam?.abbrev].filter(Boolean)
  let joueur = null
  for (const e of equipes) {
    const al = await lire(urls.alignement(e))
    const j = [...(al?.forwards || []), ...(al?.defensemen || [])].find((x) => Number(x.id) === joueurId)
    if (j) {
      joueur = { nom: nomComplet(j), equipe: e }
      break
    }
  }
  if (!joueur) return { statut: 400, erreur: 'Ce joueur ne joue pas dans ce match (les gardiens ne comptent pas).' }


  const { error } = await supabase.from('pl_province_choix').upsert(
    {
      user_id: user.id,
      saison: String(match.season),
      jour,
      nhl_game_id: gameId,
      debut: match.startTimeUTC,
      joueur_nhl_id: joueurId,
      joueur_nom: joueur.nom,
      equipe: joueur.equipe,
      buts: null,
      passes: null,
      tour_chapeau: null,
      buts_an: null,
      buts_dn: null,
      passes_an: null,
      passes_dn: null,
      but_gagnant: null,
      annule: null,
      points: null,
      updated_at: maintenant.toISOString(),
    },
    { onConflict: 'user_id,jour,nhl_game_id' }
  )
  if (error) {
    if (/pl_province/i.test(error.message || '')) return { statut: 500, erreur: 'Le pool de la province n’est pas encore installé dans Supabase.' }
    throw error
  }
  return { statut: 200, ok: true, jour, joueur: joueur.nom }
}

// Note les matchs finis : une seule requête par match, peu importe le nombre
// de participants. Un match reporté depuis 6 h ou disparu depuis 48 h vaut 0.
export async function calculerProvince({ supabase, lire, maintenant = new Date(), maxMatchs = 15 }) {
  const { data, error } = await supabase
    .from('pl_province_choix')
    .select('nhl_game_id, debut')
    .is('points', null)
    .lte('debut', new Date(maintenant.getTime() - 90 * 60e3).toISOString())
    .limit(5000)
  if (error) return { ignore: error.message } // table absente : rien à faire
  const matchs = new Map()
  for (const c of data || []) if (!matchs.has(c.nhl_game_id)) matchs.set(c.nhl_game_id, c.debut)
  // Pointages devinés en attente (table absente = aucun)
  const { data: pronos } = await supabase
    .from('pl_province_pronos')
    .select('nhl_game_id, debut')
    .is('bonus', null)
    .lte('debut', new Date(maintenant.getTime() - 90 * 60e3).toISOString())
    .limit(5000)
  for (const c of pronos || []) if (!matchs.has(c.nhl_game_id)) matchs.set(c.nhl_game_id, c.debut)
  const bilan = { notes: [], annules: [], erreurs: [] }
  const scoresParDate = new Map()
  for (const [gameId, debut] of [...matchs].slice(0, maxMatchs)) {
    try {
      const box = await lire(urls.boxscore(gameId))
      const heures = (maintenant - new Date(debut)) / 3600e3
      const annule = (!box && heures > 48) || (['PPD', 'CNCL'].includes(box?.gameScheduleState) && heures > 6)
      if (annule) {
        await supabase.rpc('pl_province_noter', { p_game: gameId, p_stats: {} })
        await supabase.rpc('pl_province_noter_pronos', { p_game: gameId, p_vis: null, p_dom: null })
        bilan.annules.push(gameId)
        continue
      }
      if (!box || !matchTermine(box.gameState)) continue
      const date = dateMontreal(debut)
      if (!scoresParDate.has(date)) scoresParDate.set(date, await lire(urls.scoreDuJour(date)).catch(() => null))
      const jeu = (scoresParDate.get(date)?.games || []).find((g) => Number(g.id) === Number(gameId))
      const buts = butsDeLApi(jeu?.goals)
      const stats = {}
      for (const [id, s] of statsDuBoxscore(box)) {
        // Buts et passes : le sommaire du match fait foi. AN, DN et but gagnant : la liste des buts.
        const sp = detailProvince(buts, id, true)
        const d = { buts: s.buts, passes: s.passes, an: sp.an, dn: sp.dn, pan: sp.pan, pdn: sp.pdn, bg: sp.bg }
        stats[id] = { b: d.buts, a: d.passes, an: d.an, dn: d.dn, pa: d.pan, pd: d.pdn, bg: d.bg, p: pointsProvince(d) }
      }
      const { error: e } = await supabase.rpc('pl_province_noter', { p_game: gameId, p_stats: stats })
      if (e) throw e
      // Pointage final, prolongation et tirs de barrage compris (fonction absente : on passe)
      await supabase.rpc('pl_province_noter_pronos', { p_game: gameId, p_vis: box.awayTeam?.score ?? null, p_dom: box.homeTeam?.score ?? null })
      bilan.notes.push(gameId)
    } catch (err) {
      bilan.erreurs.push({ game: gameId, erreur: String(err?.message || err) })
    }
  }
  return bilan
}

// Joker x2 : 2 par saison. Il double les points d'un de tes joueurs du soir.
// On peut le mettre ou l'enlever jusqu'au début du match; un match annulé le redonne.
export const JOKERS_PROVINCE = 2

export async function basculerJokerProvince({ supabase, user, corps, maintenant = new Date() }) {
  if (!user) return { statut: 401, erreur: 'Connecte-toi pour jouer.' }
  const jour = String(corps?.jour || '')
  const gameId = Number(corps?.nhl_game_id)
  const joker = corps?.joker === true
  if (!/^\d{4}-\d{2}-\d{2}$/.test(jour) || !Number.isInteger(gameId)) return { statut: 400, erreur: 'Requête invalide.' }
  const { data: choix, error } = await supabase
    .from('pl_province_choix')
    .select('debut, saison, joker')
    .eq('user_id', user.id)
    .eq('jour', jour)
    .eq('nhl_game_id', gameId)
    .maybeSingle()
  if (error) {
    if (/joker/i.test(error.message || '')) return { statut: 500, erreur: 'Le joker n’est pas encore installé dans Supabase.' }
    throw error
  }
  if (!choix) return { statut: 400, erreur: 'Choisis ton joueur avant de jouer ton joker.' }
  if (new Date(choix.debut) <= maintenant) return { statut: 400, erreur: 'Son match est commencé : le joker est verrouillé.' }
  const { data: joues, error: e2 } = await supabase
    .from('pl_province_choix')
    .select('jour, nhl_game_id')
    .eq('user_id', user.id)
    .eq('saison', choix.saison)
    .eq('joker', true)
    .not('annule', 'is', true)
  if (e2) throw e2
  const ailleurs = (joues || []).filter((j) => !(j.jour === jour && Number(j.nhl_game_id) === gameId)).length
  if (joker && ailleurs >= JOKERS_PROVINCE) return { statut: 400, erreur: `Tu as déjà joué tes ${JOKERS_PROVINCE} jokers cette saison.` }
  const { error: e3 } = await supabase
    .from('pl_province_choix')
    .update({ joker, updated_at: maintenant.toISOString() })
    .eq('user_id', user.id)
    .eq('jour', jour)
    .eq('nhl_game_id', gameId)
  if (e3) throw e3
  return { statut: 200, ok: true, joker, restants: JOKERS_PROVINCE - ailleurs - (joker ? 1 : 0) }
}

// Pointage deviné d'un des matchs du soir : { nhl_game_id, score_vis, score_dom }.
// Modifiable jusqu'au début du match. Pile dessus : +2 pts.
export async function enregistrerPronoProvince({ supabase, user, corps, lire, maintenant = new Date() }) {
  if (!user) return { statut: 401, erreur: 'Connecte-toi pour jouer.' }
  const gameId = Number(corps?.nhl_game_id)
  const vis = Number(corps?.score_vis)
  const dom = Number(corps?.score_dom)
  const valide = (n) => Number.isInteger(n) && n >= 0 && n <= 20
  if (!Number.isInteger(gameId) || !valide(vis) || !valide(dom)) return { statut: 400, erreur: 'Pointage invalide.' }
  if (vis === dom) return { statut: 400, erreur: 'Il y a toujours un gagnant : la prolongation et les tirs de barrage comptent.' }
  const match = await lire(urls.landing(gameId))
  if (!match?.startTimeUTC) return { statut: 404, erreur: 'Match introuvable.' }
  if (new Date(match.startTimeUTC) <= maintenant || !['FUT', 'PRE'].includes(match.gameState)) {
    return { statut: 400, erreur: 'Ce match est commencé : le pointage deviné est fermé.' }
  }
  const jour = match.gameDate || dateMontreal(match.startTimeUTC)
  const soir = await lire(urls.scoreDuJour(jour))
  if (!matchsDuSoir(jour, (soir?.games || []).map((g) => g.id)).includes(gameId)) {
    return { statut: 400, erreur: `Ce match ne fait pas partie des ${MATCHS_PROVINCE} matchs du soir.` }
  }
  const { error } = await supabase.from('pl_province_pronos').upsert(
    {
      user_id: user.id,
      saison: String(match.season),
      jour,
      nhl_game_id: gameId,
      debut: match.startTimeUTC,
      score_vis: vis,
      score_dom: dom,
      bonus: null,
      updated_at: maintenant.toISOString(),
    },
    { onConflict: 'user_id,nhl_game_id' }
  )
  if (error) {
    if (/pl_province_pronos/i.test(error.message || '')) return { statut: 500, erreur: 'Le pointage deviné n’est pas encore installé dans Supabase.' }
    throw error
  }
  return { statut: 200, ok: true }
}
