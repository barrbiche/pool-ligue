// Cron : dans les 24 h avant un match, dit à la personne dont c'est le tour
// qu'elle doit choisir (une seule fois par personne et par match), avec
// l'heure limite pour ne pas se faire assigner un joueur.
import {
  envoyerPush,
  heureLimite,
  json,
  libelleMatch,
  prochainAChoisir,
  supabaseAdmin,
} from './_commun.js'

export const config = { schedule: '*/15 * * * *' }

const FORMAT_HEURE = new Intl.DateTimeFormat('fr-CA', {
  hour: 'numeric',
  minute: '2-digit',
  timeZone: 'America/Toronto',
})

export async function handler() {
  try {
    const supabase = supabaseAdmin()
    return json(200, await envoyerRappels({ supabase, notifier: (u, m) => envoyerPush(supabase, u, m) }))
  } catch (err) {
    return json(500, { error: err.message })
  }
}

export function messageTour(match, position) {
  const limite = heureLimite(match.date_match, position, match.ordre_choix.length)
  return {
    titre: `À toi de choisir : ${libelleMatch(match)}`,
    corps: `Choisis ton joueur avant ${FORMAT_HEURE.format(limite)}, sinon on t'en assigne un.`,
    url: `/pool/${match.pool_id}`,
  }
}

export async function envoyerRappels({ supabase, notifier, maintenant = new Date() }) {
  const dans24h = new Date(maintenant.getTime() + 24 * 3600e3)
  const { data: matchs, error } = await supabase
    .from('pl_matchs')
    .select('id, pool_id, date_match, equipe_dom, equipe_vis, ordre_choix, rappels')
    .eq('statut', 'a_venir')
    .gt('date_match', maintenant.toISOString())
    .lte('date_match', dans24h.toISOString())
  if (error) throw error

  const envoyes = []
  for (const match of matchs || []) {
    const { data: choix } = await supabase.from('pl_choix').select('user_id').eq('match_id', match.id)
    const prochain = prochainAChoisir(match.ordre_choix, new Set((choix || []).map((c) => c.user_id)))
    if (!prochain || (match.rappels || []).includes(prochain)) continue
    await notifier(prochain, messageTour(match, match.ordre_choix.indexOf(prochain)))
    await supabase
      .from('pl_matchs')
      .update({ rappels: [...(match.rappels || []), prochain] })
      .eq('id', match.id)
    envoyes.push({ match: match.id, user: prochain })
  }
  return { envoyes }
}
