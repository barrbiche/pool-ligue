import { detailProvince, reglesPointage } from '../../netlify/functions/_pointage.js'
// Points provisoires d'un joueur pendant un match (avant le calcul officiel) :
// mêmes règles que le pool, à partir des buts du match en direct.
// Les buts en tirs de barrage (période SO) ne comptent pas.
// Points en direct d'un joueur selon les règles du pool (sans le but gagnant,
// connu seulement à la fin du match).
export function pointsProvisoires(match, nhlId, regles) {
  return detailProvince(match?.buts || [], nhlId, false, reglesPointage(regles))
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

