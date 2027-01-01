// Les matchs d'une journée avec pointage, période, temps qui reste, tirs et
// buts (marqueur et passeurs). ?date=AAAA-MM-JJ (sinon aujourd'hui).
// Pendant les matchs, la réponse est gardée 20 s seulement.
import { SANS_CACHE, fetchJson, json } from '../lib/commun.js'

const texte = (v) => (v && typeof v === 'object' ? v.fr || v.default || '' : v || '')

function equipe(t) {
  return { abbrev: t?.abbrev || '', nom: texte(t?.name), score: t?.score ?? null, tirs: t?.sog ?? null }
}

export function normaliserScores(data) {
  return {
    date: data.currentDate || null,
    veille: data.prevDate || null,
    lendemain: data.nextDate || null,
    matchs: (data.games || []).map((g) => ({
      id: g.id,
      type: g.gameType,
      debut: g.startTimeUTC,
      etat: g.gameState || 'FUT', // FUT, PRE, LIVE, CRIT, FINAL, OFF
      annule: g.gameScheduleState && g.gameScheduleState !== 'OK' ? g.gameScheduleState : null,
      lieu: texte(g.venue),
      vis: equipe(g.awayTeam),
      dom: equipe(g.homeTeam),
      periode: g.periodDescriptor?.number || g.period || null,
      type_periode: g.periodDescriptor?.periodType || null, // REG, OT, SO
      fin: g.gameOutcome?.lastPeriodType || null,
      temps: g.clock?.timeRemaining || null,
      entracte: !!g.clock?.inIntermission,
      serie: g.seriesStatus
        ? {
            numero: g.seriesStatus.gameNumberOfSeries,
            haut: g.seriesStatus.topSeedTeamAbbrev,
            bas: g.seriesStatus.bottomSeedTeamAbbrev,
            victoires_haut: g.seriesStatus.topSeedWins,
            victoires_bas: g.seriesStatus.bottomSeedWins,
          }
        : null,
      buts: (g.goals || []).map((b) => ({
        periode: b.periodDescriptor?.number || b.period,
        type_periode: b.periodDescriptor?.periodType || 'REG',
        temps: b.timeInPeriod,
        joueur_id: b.playerId,
        joueur: texte(b.name),
        equipe: b.teamAbbrev,
        total: b.goalsToDate ?? null,
        force: b.strength || 'ev', // ev, pp, sh
        filet_desert: b.goalModifier === 'empty-net',
        score_vis: b.awayScore,
        score_dom: b.homeScore,
        passes: (b.assists || []).map((a) => ({ id: a.playerId, nom: texte(a.name) })),
      })),
    })),
  }
}

export async function handler(event) {
  const demande = String(event.queryStringParameters?.date || '')
  const date = /^\d{4}-\d{2}-\d{2}$/.test(demande) ? demande : 'now'
  try {
    const data = await fetchJson(`https://api-web.nhle.com/v1/score/${date}`, 6000)
    if (!data) return json(503, { error: "L'API de la LNH ne répond pas. Réessaie dans une minute." }, SANS_CACHE)
    const resultat = normaliserScores(data)
    const enCours = resultat.matchs.some((m) => ['LIVE', 'CRIT', 'PRE'].includes(m.etat))
    const toutFini = resultat.matchs.length > 0 && resultat.matchs.every((m) => ['FINAL', 'OFF'].includes(m.etat))
    const secondes = enCours ? 60 : toutFini ? 3600 : 600 // direct : 1 appel par minute au plus
    return json(200, resultat, {
      'Cache-Control': `public, max-age=${Math.min(secondes, 60)}`,
      'Netlify-CDN-Cache-Control': `public, s-maxage=${secondes}`,
    })
  } catch (err) {
    return json(500, { error: err.message }, SANS_CACHE)
  }
}
