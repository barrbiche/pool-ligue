// Cron : quelqu'un a manqué son délai pour choisir? On lui donne son joueur
// du match précédent (s'il joue encore pour une équipe du match et qu'il est
// libre), sinon le meilleur pointeur encore libre. Le suivant garde son délai.
import { fetchJson, heureLimite, json, parLots, pasMinutes, supabaseAdmin, urls } from './_commun.js'

export const config = { schedule: '*/15 * * * *' }

export async function handler() {
  try {
    return json(200, await assignerChoix({ supabase: supabaseAdmin(), lire: fetchJson }))
  } catch (err) {
    return json(500, { error: err.message })
  }
}

// Patineurs de l'alignement actuel d'une équipe, du meilleur pointeur au pire.
export function candidatsEquipe(abbrev, alignement, statsSaison) {
  const points = new Map((statsSaison?.skaters || []).map((s) => [Number(s.playerId), s.points || 0]))
  return [...(alignement?.forwards || []), ...(alignement?.defensemen || [])]
    .map((j) => ({
      nhl_id: Number(j.id),
      nom: `${j.firstName?.default || ''} ${j.lastName?.default || ''}`.trim(),
      numero: j.sweaterNumber ?? null,
      equipe: abbrev,
      points: points.get(Number(j.id)) || 0,
    }))
    .sort((a, b) => b.points - a.points || a.nom.localeCompare(b.nom))
}

// Choisit le joueur à assigner. Fonction pure (testée).
export function joueurAAssigner({ precedent, candidats, pris, bloques }) {
  const libre = (id) => !pris.has(Number(id)) && !bloques.has(Number(id))
  if (precedent && libre(precedent.joueur_nhl_id)) {
    const toujoursLa = candidats.find((c) => c.nhl_id === Number(precedent.joueur_nhl_id))
    if (toujoursLa) return toujoursLa
  }
  return candidats.find((c) => libre(c.nhl_id)) || null
}

export async function assignerChoix({ supabase, lire, maintenant = new Date() }) {
  // Le 1er de l'ordre a au plus ~6 h 30 de délai : inutile de regarder plus loin.
  const fenetre = new Date(maintenant.getTime() + 7 * 3600e3)
  const { data: matchs, error } = await supabase
    .from('pl_matchs')
    .select('id, pool_id, date_match, equipes_choix, ordre_choix')
    .eq('statut', 'a_venir')
    .gt('date_match', maintenant.toISOString())
    .lte('date_match', fenetre.toISOString())
  if (error) throw error

  // Garder seulement les matchs où au moins un délai est déjà passé.
  const enRetard = (matchs || []).filter((m) => {
    const total = m.ordre_choix?.length || 0
    return total > 0 && maintenant >= heureLimite(m.date_match, 0, total)
  })
  if (!enRetard.length) return { assignations: [] }

  const equipes = [...new Set(enRetard.flatMap((m) => m.equipes_choix))]
  const candidatsParEquipe = {}
  await parLots(equipes, 4, async (abbrev) => {
    const [alignement, stats] = await Promise.all([lire(urls.alignement(abbrev)), lire(urls.statsEquipe(abbrev))])
    candidatsParEquipe[abbrev] = alignement ? candidatsEquipe(abbrev, alignement, stats) : []
  })

  const assignations = []
  const bloquesParPool = {}
  for (const match of enRetard) {
    const total = match.ordre_choix.length
    if (!bloquesParPool[match.pool_id]) {
      const { data } = await supabase.from('pl_blessures').select('joueur_nhl_id').eq('pool_id', match.pool_id)
      bloquesParPool[match.pool_id] = new Set((data || []).map((b) => Number(b.joueur_nhl_id)))
    }
    const bloques = bloquesParPool[match.pool_id]
    const candidats = match.equipes_choix
      .flatMap((e) => candidatsParEquipe[e] || [])
      .sort((a, b) => b.points - a.points)
    if (!candidats.length) continue

    const { data: choix } = await supabase.from('pl_choix').select('user_id, joueur_nhl_id').eq('match_id', match.id)
    const ontChoisi = new Set((choix || []).map((c) => c.user_id))
    const pris = new Set((choix || []).map((c) => Number(c.joueur_nhl_id)))

    const { data: matchPrecedent } = await supabase
      .from('pl_matchs')
      .select('id')
      .eq('pool_id', match.pool_id)
      .neq('statut', 'annule')
      .lt('date_match', match.date_match)
      .order('date_match', { ascending: false })
      .limit(1)
      .maybeSingle()

    for (let position = 0; position < total; position++) {
      const userId = match.ordre_choix[position]
      if (ontChoisi.has(userId)) continue
      if (maintenant < heureLimite(match.date_match, position, total)) break // les suivants ont encore le temps

      let precedent = null
      if (matchPrecedent) {
        const { data } = await supabase
          .from('pl_choix')
          .select('joueur_nhl_id')
          .eq('match_id', matchPrecedent.id)
          .eq('user_id', userId)
          .maybeSingle()
        precedent = data
      }
      const joueur = joueurAAssigner({ precedent, candidats, pris, bloques })
      if (!joueur) continue

      const { error: e } = await supabase.from('pl_choix').insert({
        match_id: match.id,
        pool_id: match.pool_id,
        user_id: userId,
        joueur_nhl_id: joueur.nhl_id,
        joueur_nom: joueur.nom,
        joueur_numero: joueur.numero,
        equipe: joueur.equipe,
        auto: true,
      })
      if (e) continue // choisi entre-temps par la personne elle-même
      ontChoisi.add(userId)
      pris.add(joueur.nhl_id)
      assignations.push({ match: match.id, user: userId, joueur: joueur.nom })
    }
  }
  return { assignations, pas: enRetard.map((m) => pasMinutes(m.ordre_choix.length)) }
}
