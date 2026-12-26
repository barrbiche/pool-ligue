// Stats et trophées d'un pool, calculés à partir des résultats des matchs
// terminés. Aucun appel réseau : tout vient des données déjà chargées.
// Seuls les membres actuels comptent (les anciens membres sont ignorés).

// Les points faits par le joueur choisi (sans pointage deviné ni joker).
// Points venant du joueur seulement (sans bonus ni joker), tirés de ce qui a
// été calculé : marche peu importe le pointage choisi par le créateur.
export const pointsDuJoueur = (r) =>
  r.points == null
    ? r.buts * 2 + r.passes + (r.tour_chapeau ? 3 : 0)
    : (r.joker ? r.points / 2 : r.points) - (r.bonus || 0)

const pluriel = (n, mot, motPluriel = `${mot}s`) => `${n}\u00a0${n > 1 ? motPluriel : mot}`

// Le ou les meilleurs pour une valeur (ex aequo inclus), à partir d'un minimum.
function meilleurs(liste, valeur, minimum = 1) {
  const max = Math.max(-Infinity, ...liste.map(valeur))
  if (!Number.isFinite(max) || max < minimum) return null
  return { max, gagnants: liste.filter((m) => valeur(m) === max) }
}

export function statsPool({ membres, matchs, resultats, pronostics = [] }) {
  const finis = matchs.filter((m) => m.statut === 'termine')
  const idsFinis = new Set(finis.map((m) => m.id))
  const actuels = new Set(membres.map((m) => m.user_id))

  const parMatch = {}
  for (const r of resultats) {
    if (!actuels.has(r.user_id) || !idsFinis.has(r.match_id)) continue
    ;(parMatch[r.match_id] ||= {})[r.user_id] = r
  }

  // Pointages devinés faits sur des matchs terminés (un par match et par membre).
  const faits = {}
  const vus = new Set()
  for (const p of pronostics) {
    const cle = `${p.match_id}|${p.user_id}`
    if (!idsFinis.has(p.match_id) || vus.has(cle)) continue
    vus.add(cle)
    faits[p.user_id] = (faits[p.user_id] || 0) + 1
  }

  const victoires = {}
  for (const m of finis) {
    const lignes = Object.values(parMatch[m.id] || {})
    const top = Math.max(0, ...lignes.map((r) => r.points))
    const gagnants = lignes.filter((r) => r.points === top)
    if (top > 0 && gagnants.length === 1) victoires[gagnants[0].user_id] = (victoires[gagnants[0].user_id] || 0) + 1
  }

  const parMembre = membres.map((membre) => {
    const s = {
      ...membre,
      matchs: 0,
      buts: 0,
      passes: 0,
      chapeaux: 0,
      jokers: 0,
      butsAn: 0,
      butsDn: 0,
      points: 0,
      exacts: 0,
      zeros: 0,
      serie: 0,
      serieExacte: 0,
      serieZeros: 0,
      meilleurJoker: 0,
      victoires: victoires[membre.user_id] || 0,
      meilleurMatch: null,
      favori: null,
    }
    let serie = 0
    let serieExacte = 0
    let zeros = 0
    const joueurs = {}
    for (const m of finis) {
      const r = parMatch[m.id]?.[membre.user_id]
      if (!r) {
        serie = 0
        serieExacte = 0
        continue
      }
      const bonus = r.bonus || 0
      const pointsJoueur = pointsDuJoueur(r)
      s.matchs += 1
      s.buts += r.buts
      s.passes += r.passes
      s.chapeaux += r.tour_chapeau ? 1 : 0
      s.jokers += r.joker ? 1 : 0
      s.butsAn += r.buts_an || 0
      s.butsDn += r.buts_dn || 0
      s.points += r.points
      if (pointsJoueur === 0) s.zeros += 1
      zeros = pointsJoueur === 0 ? zeros + 1 : 0
      s.serieZeros = Math.max(s.serieZeros, zeros)
      if (r.joker) s.meilleurJoker = Math.max(s.meilleurJoker, r.points)
      serie = pointsJoueur > 0 ? serie + 1 : 0
      s.serie = Math.max(s.serie, serie)
      if (bonus > 0) s.exacts += 1
      serieExacte = bonus > 0 ? serieExacte + 1 : 0
      s.serieExacte = Math.max(s.serieExacte, serieExacte)
      if (!s.meilleurMatch || pointsJoueur > s.meilleurMatch.points) {
        s.meilleurMatch = { points: pointsJoueur, nom: r.joueur_nom, nhl_id: r.joueur_nhl_id }
      }
      const j = (joueurs[r.joueur_nhl_id] ||= { nhl_id: r.joueur_nhl_id, nom: r.joueur_nom, fois: 0, points: 0 })
      j.fois += 1
      j.points += pointsJoueur
      j.nom = r.joueur_nom
    }
    s.faits = Math.max(faits[membre.user_id] || 0, s.exacts)
    s.reussite = s.faits ? s.exacts / s.faits : null
    s.moyenne = s.matchs ? s.points / s.matchs : 0
    s.favori = Object.values(joueurs).sort((a, b) => b.fois - a.fois || b.points - a.points)[0] || null
    s.joueursDifferents = Object.keys(joueurs).length
    return s
  })

  // Les joueurs de la LNH choisis dans le pool : combien de fois, combien de points.
  const parJoueur = {}
  for (const lignes of Object.values(parMatch)) {
    for (const r of Object.values(lignes)) {
      const j = (parJoueur[r.joueur_nhl_id] ||= { nhl_id: r.joueur_nhl_id, nom: r.joueur_nom, fois: 0, points: 0, buts: 0, passes: 0 })
      j.fois += 1
      j.points += pointsDuJoueur(r)
      j.buts += r.buts
      j.passes += r.passes
    }
  }
  const joueurs = Object.values(parJoueur)
  const plusChoisis = [...joueurs].sort((a, b) => b.fois - a.fois || b.points - a.points).slice(0, 5)
  const meilleursChoix = [...joueurs]
    .sort((a, b) => b.points - a.points || b.points / b.fois - a.points / a.fois)
    .slice(0, 5)

  return { nbFinis: finis.length, parMembre, trophees: calculerTrophees(parMembre), plusChoisis, meilleursChoix }
}

function calculerTrophees(parMembre) {
  const trophees = []
  const ajouter = (cle, icone, titre, resultat, detail) => {
    if (resultat) trophees.push({ cle, icone, titre, gagnants: resultat.gagnants, detail: detail(resultat) })
  }
  const seul = (r) => r.gagnants.length === 1

  ajouter('buts', '🚨', 'Chasseur de buts', meilleurs(parMembre, (m) => m.buts), (r) => pluriel(r.max, 'but'))
  ajouter('passes', '🍎', 'Roi des passes', meilleurs(parMembre, (m) => m.passes), (r) => pluriel(r.max, 'passe'))
  ajouter('devin', '🎯', 'Devin du pool', meilleurs(parMembre, (m) => m.exacts), (r) =>
    pluriel(r.max, 'pointage exact', 'pointages exacts')
  )

  // Meilleur taux de réussite au pointage deviné, avec au moins 3 essais.
  const admissibles = parMembre.filter((m) => m.faits >= 3 && m.exacts > 0)
  ajouter('flair', '🔮', 'Meilleur flair', meilleurs(admissibles, (m) => m.reussite, 0.0001), (r) => {
    const pct = Math.round(r.max * 100)
    return seul(r) ? `${pct}\u00a0% de réussite (${r.gagnants[0].exacts} sur ${r.gagnants[0].faits})` : `${pct}\u00a0% de réussite`
  })

  ajouter('avantage', '⚡', 'Spécialiste de l’avantage', meilleurs(parMembre, (m) => m.butsAn), (r) =>
    pluriel(r.max, 'but en avantage', 'buts en avantage')
  )
  ajouter('desavantage', '🛡️', 'Tueur de punitions', meilleurs(parMembre, (m) => m.butsDn), (r) =>
    pluriel(r.max, 'but en désavantage', 'buts en désavantage')
  )
  ajouter('chapeau', '🎩', 'Roi du chapeau', meilleurs(parMembre, (m) => m.chapeaux), (r) =>
    pluriel(r.max, 'tour du chapeau', 'tours du chapeau')
  )
  ajouter('match', '💥', 'Meilleur match', meilleurs(parMembre, (m) => m.meilleurMatch?.points ?? 0), (r) =>
    seul(r) ? `${r.max}\u00a0pts avec ${r.gagnants[0].meilleurMatch.nom}` : `${r.max}\u00a0pts en un match`
  )
  ajouter('victoires', '🥇', 'Plus de matchs gagnés', meilleurs(parMembre, (m) => m.victoires), (r) => pluriel(r.max, 'match'))
  ajouter('serie', '🔥', 'Plus longue série', meilleurs(parMembre, (m) => m.serie, 2), (r) =>
    `${r.max} matchs de suite avec des points`
  )
  ajouter('serie-exacte', '🎰', 'Devin en série', meilleurs(parMembre, (m) => m.serieExacte, 2), (r) =>
    `${r.max} pointages exacts de suite`
  )
  ajouter('fidele', '❤️', 'Le plus fidèle', meilleurs(parMembre, (m) => m.favori?.fois ?? 0, 2), (r) =>
    seul(r) ? `${r.gagnants[0].favori.nom}, choisi ${r.max} fois` : `${r.max} fois le même joueur`
  )
  ajouter('malchance', '🧊', 'Le plus malchanceux', meilleurs(parMembre, (m) => m.zeros), (r) =>
    `${pluriel(r.max, 'match')} à 0 point`
  )
  return trophees
}
