// Pool de la province : enregistrer le choix du soir et noter les matchs finis.
import { dateMontreal, matchTermine, statsDuBoxscore, urls } from './_commun.js'
import { butsDeLApi, detailProvince, pointsProvince } from './_pointage.js'

const nomComplet = (j) => `${j.firstName?.default || ''} ${j.lastName?.default || ''}`.trim()

// Choisir (ou changer) son joueur du soir. Vérifie auprès de la LNH que le
// match n'est pas commencé et que le joueur est dans une des deux équipes.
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

  const jour = match.gameDate || dateMontreal(match.startTimeUTC)
  const { data: actuel } = await supabase
    .from('pl_province_choix')
    .select('debut')
    .eq('user_id', user.id)
    .eq('jour', jour)
    .maybeSingle()
  if (actuel && new Date(actuel.debut) <= maintenant) {
    return { statut: 400, erreur: 'Ton choix de ce soir est verrouillé : son match est commencé.' }
  }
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
      points: null,
      updated_at: maintenant.toISOString(),
    },
    { onConflict: 'user_id,jour' }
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
  const bilan = { notes: [], annules: [], erreurs: [] }
  const scoresParDate = new Map()
  for (const [gameId, debut] of [...matchs].slice(0, maxMatchs)) {
    try {
      const box = await lire(urls.boxscore(gameId))
      const heures = (maintenant - new Date(debut)) / 3600e3
      const annule = (!box && heures > 48) || (['PPD', 'CNCL'].includes(box?.gameScheduleState) && heures > 6)
      if (annule) {
        await supabase.rpc('pl_province_noter', { p_game: gameId, p_stats: {} })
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
      bilan.notes.push(gameId)
    } catch (err) {
      bilan.erreurs.push({ game: gameId, erreur: String(err?.message || err) })
    }
  }
  return bilan
}

// Joker x2 : 2 par saison. Il double les points du joueur du soir. On peut
// le mettre ou l'enlever jusqu'au début du match; un match annulé le redonne.
export const JOKERS_PROVINCE = 2

export async function basculerJokerProvince({ supabase, user, corps, maintenant = new Date() }) {
  if (!user) return { statut: 401, erreur: 'Connecte-toi pour jouer.' }
  const jour = String(corps?.jour || '')
  const joker = corps?.joker === true
  if (!/^\d{4}-\d{2}-\d{2}$/.test(jour)) return { statut: 400, erreur: 'Requête invalide.' }
  const { data: choix, error } = await supabase
    .from('pl_province_choix')
    .select('debut, saison, joker')
    .eq('user_id', user.id)
    .eq('jour', jour)
    .maybeSingle()
  if (error) {
    if (/joker/i.test(error.message || '')) return { statut: 500, erreur: 'Le joker n’est pas encore installé dans Supabase.' }
    throw error
  }
  if (!choix) return { statut: 400, erreur: 'Choisis ton joueur avant de jouer ton joker.' }
  if (new Date(choix.debut) <= maintenant) return { statut: 400, erreur: 'Son match est commencé : le joker est verrouillé.' }
  const { count, error: e2 } = await supabase
    .from('pl_province_choix')
    .select('jour', { count: 'exact', head: true })
    .eq('user_id', user.id)
    .eq('saison', choix.saison)
    .eq('joker', true)
    .neq('jour', jour)
    .not('annule', 'is', true)
  if (e2) throw e2
  if (joker && (count || 0) >= JOKERS_PROVINCE) return { statut: 400, erreur: `Tu as déjà joué tes ${JOKERS_PROVINCE} jokers cette saison.` }
  const { error: e3 } = await supabase.from('pl_province_choix').update({ joker, updated_at: maintenant.toISOString() }).eq('user_id', user.id).eq('jour', jour)
  if (e3) throw e3
  return { statut: 200, ok: true, joker, restants: JOKERS_PROVINCE - (count || 0) - (joker ? 1 : 0) }
}
