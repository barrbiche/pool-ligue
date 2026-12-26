// Règles de pointage d'un pool (pur : utilisé par le site et les fonctions).
export const POINTAGE_DEFAUT = { but: 2, passe: 1, chapeau: 3, devine: 2 }

// Valeurs propres : des entiers de 0 à 10, les manquantes prennent le défaut.
export function reglesPointage(brut) {
  const r = { ...POINTAGE_DEFAUT }
  for (const cle of Object.keys(POINTAGE_DEFAUT)) {
    const v = Number(brut?.[cle])
    if (Number.isInteger(v) && v >= 0 && v <= 10) r[cle] = v
  }
  return r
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
export function detailProvince(buts, nhlId, fini = false) {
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
  return { ...d, points: pointsProvince(d) }
}

export function pointsProvince(d) {
  const P = POINTAGE_PROVINCE
  return (
    (d.buts || 0) * P.but +
    (d.passes || 0) * P.passe +
    (d.an || 0) * P.but_an +
    (d.pan || 0) * P.passe_an +
    (d.dn || 0) * P.but_dn +
    (d.pdn || 0) * P.passe_dn +
    (d.bg || 0) * P.but_gagnant +
    ((d.buts || 0) >= 3 ? P.chapeau : 0)
  )
}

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
