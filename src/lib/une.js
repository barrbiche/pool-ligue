// « La une » d'un pool : les manchettes du dernier match terminé, écrites
// automatiquement à partir des résultats (changement de meneur, tour du
// chapeau, pointage exact, remontée, blanchissages de suite...).

import { pointsDuJoueur } from './statsPool.js'

const rangFr = (n) => (n === 1 ? '1er' : `${n}e`)

function totaux(membres, resultats, idsMatchs) {
  const t = Object.fromEntries(membres.map((m) => [m.user_id, 0]))
  for (const r of resultats) if (idsMatchs.has(r.match_id) && r.user_id in t) t[r.user_id] += r.points
  return t
}

function rangs(t) {
  const valeurs = Object.values(t)
  return Object.fromEntries(Object.entries(t).map(([u, p]) => [u, 1 + valeurs.filter((v) => v > p).length]))
}

const listeNoms = (noms) => (noms.length < 2 ? noms[0] : `${noms.slice(0, -1).join(', ')} et ${noms[noms.length - 1]}`)

export function manchettes({ membres, matchs, resultats, pronostics = [] }) {
  const actuels = new Set(membres.map((m) => m.user_id))
  const nom = Object.fromEntries(membres.map((m) => [m.user_id, m.pseudo]))
  const finis = matchs.filter((m) => m.statut === 'termine' && resultats.some((r) => r.match_id === m.id && actuels.has(r.user_id)))
  if (!finis.length) return { match: null, manchettes: [] }
  const dernier = finis[finis.length - 1]
  const avant = new Set(finis.slice(0, -1).map((m) => m.id))
  const apres = new Set(finis.map((m) => m.id))
  const tAvant = totaux(membres, resultats, avant)
  const tApres = totaux(membres, resultats, apres)
  const rAvant = rangs(tAvant)
  const rApres = rangs(tApres)
  const lignes = resultats.filter((r) => r.match_id === dernier.id && actuels.has(r.user_id))
  const sortie = []
  const dejaDit = new Set()

  // 1. Le meneur
  const max = Math.max(...Object.values(tApres))
  const meneurs = Object.keys(tApres).filter((u) => tApres[u] === max)
  const meneursAvant = avant.size ? Object.keys(tAvant).filter((u) => tAvant[u] === Math.max(...Object.values(tAvant))) : []
  if (max > 0 && meneurs.length === 1 && !(meneursAvant.length === 1 && meneursAvant[0] === meneurs[0])) {
    const deuxieme = Math.max(0, ...Object.entries(tApres).filter(([u]) => u !== meneurs[0]).map(([, p]) => p))
    sortie.push({
      icone: '👑',
      titre: `${nom[meneurs[0]]} prend la tête!`,
      texte: `${max} points, ${max - deuxieme} de plus que le 2e.`,
    })
    dejaDit.add(meneurs[0])
  } else if (max > 0 && meneurs.length > 1 && meneurs.length <= 3) {
    sortie.push({ icone: '🤝', titre: 'Égalité au sommet', texte: `${listeNoms(meneurs.map((u) => nom[u]))} à ${max} points.` })
  }

  // 2. Tours du chapeau
  for (const r of lignes.filter((l) => l.tour_chapeau)) {
    sortie.push({
      icone: '🎩',
      titre: `Tour du chapeau pour ${nom[r.user_id]}!`,
      texte: `${r.joueur_nom} : ${r.buts} buts, ${pointsDuJoueur(r)} pts.`,
    })
    dejaDit.add(r.user_id)
  }

  // 3. Le meilleur du match
  const top = Math.max(0, ...lignes.map((r) => r.points))
  const meilleurs = lignes.filter((r) => r.points === top)
  if (top >= 3 && meilleurs.length === 1 && !dejaDit.has(meilleurs[0].user_id)) {
    const r = meilleurs[0]
    sortie.push({ icone: '💥', titre: `${nom[r.user_id]} frappe fort`, texte: `${r.points} pts avec ${r.joueur_nom}.` })
  }

  // 3 b. Le joker du soir (le plus payant)
  const jokers = lignes.filter((r) => r.joker).sort((a, b) => b.points - a.points)
  if (jokers.length && jokers[0].points >= 6) {
    sortie.push({ icone: '🃏', titre: `Le joker de ${nom[jokers[0].user_id]} rapporte gros`, texte: `${jokers[0].points} pts avec ${jokers[0].joueur_nom}, points doublés.` })
  } else if (jokers.length && jokers[0].points === 0) {
    sortie.push({ icone: '🃏', titre: `Joker brûlé pour ${nom[jokers[0].user_id]}`, texte: `${jokers[0].joueur_nom} a été blanchi.` })
  }

  // 4. Pointage deviné exact
  const pile = lignes.filter((r) => r.bonus > 0)
  if (pile.length) {
    const p = pronostics.find((x) => x.match_id === dernier.id && x.user_id === pile[0].user_id)
    const score = p ? `${p.score_vis}–${p.score_dom}` : `${dernier.score_vis}–${dernier.score_dom}`
    sortie.push({
      icone: '🎯',
      titre: 'Pile dessus!',
      texte: `${listeNoms(pile.map((r) => nom[r.user_id]))} ${pile.length > 1 ? 'avaient' : 'avait'} deviné ${score}.`,
    })
  }

  // 5. La plus grosse remontée et la plus grosse glissade (2 rangs ou plus)
  if (avant.size) {
    const ecarts = Object.keys(rApres).map((u) => ({ u, d: rAvant[u] - rApres[u] }))
    const monte = ecarts.filter((e) => e.d >= 2).sort((a, b) => b.d - a.d)[0]
    if (monte && !dejaDit.has(monte.u)) {
      sortie.push({ icone: '📈', titre: `${nom[monte.u]} grimpe de ${monte.d} rangs`, texte: `Le voilà ${rangFr(rApres[monte.u])}.` })
    }
    const baisse = ecarts.filter((e) => e.d <= -2).sort((a, b) => a.d - b.d)[0]
    if (baisse) {
      sortie.push({ icone: '📉', titre: `${nom[baisse.u]} glisse au ${rangFr(rApres[baisse.u])} rang`, texte: `Une chute de ${-baisse.d} rangs.` })
    }
  }

  // 6. Blanchissages de suite (le plus long)
  let pire = null
  for (const m of membres) {
    let n = 0
    for (let i = finis.length - 1; i >= 0; i--) {
      const r = resultats.find((x) => x.match_id === finis[i].id && x.user_id === m.user_id)
      if (!r || pointsDuJoueur(r) > 0) break
      n++
    }
    if (n >= 2 && (!pire || n > pire.n)) pire = { u: m.user_id, n }
  }
  if (pire) {
    const r = lignes.find((x) => x.user_id === pire.u)
    sortie.push({
      icone: '🧊',
      titre: `${pire.n}e blanchissage de suite pour ${nom[pire.u]}`,
      texte: r ? `${r.joueur_nom} n’a rien fait non plus.` : 'Ça va finir par débloquer.',
    })
  }

  return { match: dernier, manchettes: sortie.slice(0, 5) }
}
