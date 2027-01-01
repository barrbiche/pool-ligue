// Petits formats d'affichage partagés (stats, positions, saisons).
export const POSITIONS = { C: 'Centre', L: 'Ailier gauche', R: 'Ailier droit', D: 'Défenseur', G: 'Gardien' }
export const POSITIONS_COURT = { C: 'C', L: 'AG', R: 'AD', D: 'D', G: 'G' }

const nombre1 = new Intl.NumberFormat('fr-CA', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const nombre2 = new Intl.NumberFormat('fr-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export const pourcentage = (v) => (v === null || v === undefined ? '–' : `${nombre1.format(v * 100)}\u00a0%`)
export const deuxDecimales = (v) => (v === null || v === undefined ? '–' : nombre2.format(v))
export const plusMoins = (v) => (v > 0 ? `+${v}` : String(v ?? 0))

// 1023 secondes -> « 17:03 »
export function minutes(secondes) {
  if (!secondes) return '–'
  const s = Math.round(secondes)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

// « 19:43 » -> 1183 secondes
export function enSecondes(texte) {
  const [m, s] = String(texte || '').split(':').map(Number)
  return Number.isFinite(m) && Number.isFinite(s) ? m * 60 + s : null
}

// '20262027' -> '2026-2027'
export const libelleSaison = (code) => (code && String(code).length === 8 ? `${String(code).slice(0, 4)}-${String(code).slice(4)}` : '')

// '20252026' -> '2025-26'
export const libelleSaisonCourt = (code) => (code && String(code).length === 8 ? `${String(code).slice(0, 4)}-${String(code).slice(6)}` : '')

export function age(dateNaissance) {
  if (!dateNaissance) return null
  const n = new Date(dateNaissance)
  const a = new Date()
  let ans = a.getFullYear() - n.getFullYear()
  if (a.getMonth() < n.getMonth() || (a.getMonth() === n.getMonth() && a.getDate() < n.getDate())) ans--
  return ans
}

export const rangFr = (n) => (n === 1 ? '1er' : `${n}e`)

// « Nick Suzuki » -> « N. Suzuki » (format habituel au hockey, prend moins de place)
export function nomCourt(nom) {
  const [prenom, ...reste] = String(nom || '').trim().split(/\s+/)
  return reste.length ? `${prenom.charAt(0)}. ${reste.join(' ')}` : prenom || ''
}

// Points d'un pool : 12,5 plutôt que 12.5
export const pts = (n) => Number(n || 0).toLocaleString('fr-CA', { maximumFractionDigits: 1 })

// Types de pool : saison régulière, séries, ou les deux.
export const TYPES_POOL = { saison: 'Saison', series: 'Séries', complet: 'Saison + séries' }
export const libelleType = (type) => TYPES_POOL[type] || 'Saison'
export const avecSeries = (type) => type === 'series' || type === 'complet'
