// Règles de pointage d'un pool (pur : utilisé par le site et les fonctions).
// Par défaut, le même pointage que le pool de la province, plus le pointage deviné.
export const POINTAGE_DEFAUT = {
  but: 2,
  passe: 1,
  but_an: 1,
  passe_an: 0.5,
  but_dn: 2,
  passe_dn: 1,
  but_gagnant: 1,
  chapeau: 3,
  devine: 2,
}

// Valeurs propres : de 0 à 10, par demi-point; les manquantes prennent le défaut.
export function reglesPointage(brut) {
  const r = { ...POINTAGE_DEFAUT }
  for (const cle of Object.keys(POINTAGE_DEFAUT)) {
    const v = Number(brut?.[cle])
    if (brut?.[cle] !== null && brut?.[cle] !== undefined && brut?.[cle] !== '' && Number.isFinite(v) && v >= 0 && v <= 10 && Number.isInteger(v * 2)) r[cle] = v
  }
  return r
}

// Points d'un joueur selon des règles : d = { buts, passes, an, dn, pan, pdn, bg }.
// Les bonus (AN, DN, but gagnant, tour du chapeau) s'ajoutent aux points de base.
export function pointsSelonRegles(d, R) {
  return (
    (d.buts || 0) * R.but +
    (d.passes || 0) * R.passe +
    (d.an || 0) * R.but_an +
    (d.pan || 0) * R.passe_an +
    (d.dn || 0) * R.but_dn +
    (d.pdn || 0) * R.passe_dn +
    (d.bg || 0) * R.but_gagnant +
    ((d.buts || 0) >= 3 ? R.chapeau : 0)
  )
}


// ---------------------------------------------------------------------
// Pool de la province : pointage fixe, avec bonus pour les buts et passes
// en avantage (AN) ou désavantage numérique (DN) et le but gagnant. Les
// bonus s'ajoutent aux points de base (but AN = 2 + 1 = 3 pts).
// ---------------------------------------------------------------------
export const POINTAGE_PROVINCE = {
  but: 2,
  passe: 1,
  but_an: 1,
  passe_an: 0.5,
  but_dn: 2,
  passe_dn: 1,
  but_gagnant: 1,
  chapeau: 3,
}

// Les buts au format du site : { type_periode, joueur_id, equipe, force, passes: [{ id }] }.
// Le but gagnant : celui qui donne au gagnant un but de plus que le total
// final du perdant. Aucun si le match s'est décidé en tirs de barrage.
export function butGagnant(buts) {
  const jeu = (buts || []).filter((b) => b.type_periode !== 'SO')
  const total = {}
  for (const b of jeu) total[b.equipe] = (total[b.equipe] || 0) + 1
  const gagnant = Object.keys(total).sort((a, b) => total[b] - total[a])[0]
  if (!gagnant) return null
  const perdant = jeu.length - total[gagnant]
  if (total[gagnant] <= perdant) return null
  let n = 0
  for (const b of jeu) if (b.equipe === gagnant && ++n === perdant + 1) return b
  return null
}

// Détail des points d'un joueur. Le but gagnant compte seulement une fois le match fini.
export function detailProvince(buts, nhlId, fini = false, regles = POINTAGE_PROVINCE) {
  const id = Number(nhlId)
  const d = { buts: 0, passes: 0, an: 0, dn: 0, pan: 0, pdn: 0, bg: 0 }
  for (const b of buts || []) {
    if (b.type_periode === 'SO') continue
    if (Number(b.joueur_id) === id) {
      d.buts++
      if (b.force === 'pp') d.an++
      if (b.force === 'sh') d.dn++
    }
    if ((b.passes || []).some((p) => Number(p.id) === id)) {
      d.passes++
      if (b.force === 'pp') d.pan++
      if (b.force === 'sh') d.pdn++
    }
  }
  if (fini && Number(butGagnant(buts)?.joueur_id) === id) d.bg = 1
  return { ...d, points: pointsSelonRegles(d, regles) }
}

export const pointsProvince = (d) => pointsSelonRegles(d, POINTAGE_PROVINCE)

// Les buts bruts de l'API de la LNH (score du jour) au format du site.
export const butsDeLApi = (goals) =>
  (goals || []).map((b) => ({
    type_periode: b.periodDescriptor?.periodType || 'REG',
    joueur_id: b.playerId,
    equipe: b.teamAbbrev,
    force: b.strength || 'ev',
    passes: (b.assists || []).map((a) => ({ id: a.playerId })),
  }))

// Les 5 matchs du soir du pool de la province : tirés « au hasard », mais le
// même tirage pour tout le monde (calculé à partir de la date et des matchs).
// S'il y a 5 matchs ou moins, ils y sont tous.
export const MATCHS_PROVINCE = 5
const hachage = (texte) => {
  let h = 2166136261
  for (let i = 0; i < texte.length; i++) {
    h ^= texte.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}
export function matchsDuSoir(jour, ids, n = MATCHS_PROVINCE) {
  return [...new Set((ids || []).map(Number))]
    .sort((a, b) => hachage(`${jour}:${a}`) - hachage(`${jour}:${b}`) || a - b)
    .slice(0, n)
}
