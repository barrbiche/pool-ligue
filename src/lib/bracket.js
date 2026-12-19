// Points du bracket : la bonne équipe vaut plus à chaque ronde, et le bon
// nombre de matchs donne 1 point de plus (seulement avec la bonne équipe).
export const POINTS_RONDE = { 1: 2, 2: 3, 3: 4, 4: 5 }
export const NOMS_RONDE = { 1: '1re ronde', 2: '2e ronde', 3: 'Finales d’association', 4: 'Finale de la Coupe Stanley' }

export function pointsPrediction(serie, p) {
  if (!serie?.gagnant || !p || p.gagnant !== serie.gagnant) return 0
  return (POINTS_RONDE[serie.ronde] || 0) + (p.matchs === serie.matchs ? 1 : 0)
}

export function classementBracket(membres, series, predictions) {
  const parLettre = Object.fromEntries(series.map((s) => [s.lettre, s]))
  const lignes = membres.map((m) => {
    const miennes = predictions.filter((p) => p.user_id === m.user_id)
    let points = 0
    let bonnes = 0
    let exactes = 0
    for (const p of miennes) {
      const s = parLettre[p.lettre]
      const pts = pointsPrediction(s, p)
      points += pts
      if (pts > 0) bonnes += 1
      if (pts > 0 && p.matchs === s.matchs) exactes += 1
    }
    return { ...m, points, bonnes, exactes, faites: miennes.length }
  })
  lignes.sort((a, b) => b.points - a.points || b.exactes - a.exactes)
  lignes.forEach((l) => (l.rang = 1 + lignes.filter((x) => x.points > l.points).length))
  return lignes
}
