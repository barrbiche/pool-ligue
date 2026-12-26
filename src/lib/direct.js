// Points provisoires d'un joueur pendant un match (avant le calcul officiel) :
// mêmes règles que le pool, à partir des buts du match en direct.
// Les buts en tirs de barrage (période SO) ne comptent pas.
export function pointsProvisoires(match, nhlId, regles = { but: 2, passe: 1, chapeau: 3 }) {
  let buts = 0
  let passes = 0
  for (const b of match?.buts || []) {
    if (b.type_periode === 'SO') continue
    if (Number(b.joueur_id) === Number(nhlId)) buts++
    if (b.passes.some((p) => Number(p.id) === Number(nhlId))) passes++
  }
  return { buts, passes, points: buts * regles.but + passes * regles.passe + (buts >= 3 ? regles.chapeau : 0) }
}

export const estEnDirect = (m) => ['LIVE', 'CRIT'].includes(m?.etat)
export const estFini = (m) => ['FINAL', 'OFF'].includes(m?.etat)

// Texte court de l'état d'un match : « 2e, 8:41 », « Entracte 2 », « Final (Prol.) »
export function etatMatch(m, heure) {
  if (!m) return ''
  if (m.annule) return m.annule === 'PPD' ? 'Reporté' : 'Annulé'
  const nomPeriode = (n, type) => (type === 'OT' ? 'Prol.' : type === 'SO' ? 'Tirs de barrage' : n === 1 ? '1re' : `${n}e`)
  if (estFini(m)) return m.fin === 'OT' ? 'Final (Prol.)' : m.fin === 'SO' ? 'Final (T.B.)' : 'Final'
  if (estEnDirect(m)) {
    if (m.entracte) return `Entracte ${m.periode}`
    return `${nomPeriode(m.periode, m.type_periode)}, ${m.temps}`
  }
  return heure ? heure(m.debut) : ''
}

// Compare le nombre de buts de chaque match avec la lecture précédente.
// La toute première lecture ne déclenche rien. Fonction pure (testée).
export function nouveauxButs(connus, matchs) {
  const suivants = new Map(matchs.map((m) => [m.id, m.buts.length]))
  if (!connus) return { buts: [], connus: suivants }
  const buts = []
  for (const m of matchs) {
    const avant = connus.get(m.id)
    if (avant !== undefined && m.buts.length > avant) {
      for (const but of m.buts.slice(avant)) buts.push({ match: m, but })
    }
  }
  return { buts, connus: suivants }
}

