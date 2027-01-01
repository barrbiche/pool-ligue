// Le bracket des séries de la LNH, lu dans l'API officielle (non documentée).
const API = 'https://api-web.nhle.com/v1'

export const anneeBracket = (saison) => Number(String(saison).slice(4, 8))

export function normaliserSerie(s, horaire) {
  const equipe = (t, victoires, rang) => (t?.abbrev ? { abbrev: t.abbrev, victoires: victoires ?? 0, rang: rang || null } : null)
  const haut = equipe(s.topSeedTeam, s.topSeedWins, s.topSeedRankAbbrev)
  const bas = equipe(s.bottomSeedTeam, s.bottomSeedWins, s.bottomSeedRankAbbrev)
  const debuts = (horaire?.games || []).map((g) => g.startTimeUTC).filter(Boolean).sort()
  let gagnant = null
  if (s.winningTeamId && haut && bas) gagnant = s.topSeedTeam.id === s.winningTeamId ? haut.abbrev : bas.abbrev
  return {
    lettre: s.seriesLetter,
    ronde: s.playoffRound,
    titre: s.seriesAbbrev || null,
    haut,
    bas,
    gagnant,
    matchs: (haut?.victoires || 0) + (bas?.victoires || 0),
    debut: debuts[0] || null,
    a_gagner: horaire?.neededToWin || 4,
  }
}

// lire(url) -> JSON ou null
export async function chargerBracket(lire, saison) {
  const b = await lire(`${API}/playoff-bracket/${anneeBracket(saison)}`)
  const series = (b?.series || []).filter((s) => s.seriesLetter)
  if (!series.length) return { ouvert: false, series: [] }
  const horaires = await Promise.all(
    series.map((s) =>
      s.topSeedTeam?.abbrev && s.bottomSeedTeam?.abbrev
        ? lire(`${API}/schedule/playoff-series/${saison}/${s.seriesLetter.toLowerCase()}`)
        : Promise.resolve(null)
    )
  )
  return {
    ouvert: true,
    series: series.map((s, i) => normaliserSerie(s, horaires[i])).sort((a, b) => a.lettre.localeCompare(b.lettre)),
  }
}

// Une prédiction est permise si les deux équipes sont connues, que l'horaire
// est sorti et que le premier match n'est pas commencé.
export function validerPrediction(serie, gagnant, matchs, maintenant = new Date()) {
  if (!serie) return 'Série introuvable.'
  if (!serie.haut || !serie.bas) return 'Les deux équipes de cette série ne sont pas encore connues.'
  if (!serie.debut) return 'L’horaire de cette série n’est pas encore sorti.'
  if (new Date(serie.debut) <= maintenant || serie.gagnant) return 'La série est commencée : les prédictions sont fermées.'
  if (![serie.haut.abbrev, serie.bas.abbrev].includes(gagnant)) return 'Choisis une des deux équipes de la série.'
  if (!Number.isInteger(matchs) || matchs < 4 || matchs > 7) return 'Le nombre de matchs va de 4 à 7.'
  return null
}
