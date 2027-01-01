import { useEffect, useState } from 'react'

const TZ = 'America/Toronto'
const fmtJour = new Intl.DateTimeFormat('fr-CA', { weekday: 'long', day: 'numeric', month: 'long', timeZone: TZ })
const fmtCourt = new Intl.DateTimeFormat('fr-CA', { weekday: 'short', day: 'numeric', month: 'short', timeZone: TZ })
const fmtHeure = new Intl.DateTimeFormat('fr-CA', { hour: 'numeric', minute: '2-digit', timeZone: TZ })

export const jour = (d) => fmtJour.format(new Date(d))
export const jourCourt = (d) => fmtCourt.format(new Date(d)).replace(/\./g, '')
// Espaces insécables : « 13 h 25 » ne se coupe jamais en fin de ligne.
export const heure = (d) => fmtHeure.format(new Date(d)).replace(/\s/g, '\u00a0')

// Même règle que les fonctions Netlify (netlify/lib/commun.js) : 30 min par place, au
// plus 6 h pour le 1er quand le pool est gros.
export function pasMinutes(total) {
  return Math.max(15, Math.min(30, Math.floor(360 / Math.max(1, total))))
}
export function heureLimite(dateMatch, position, total) {
  return new Date(new Date(dateMatch).getTime() - (total - position) * pasMinutes(total) * 60000)
}

// Re-rend le composant chaque seconde (ou au rythme donné).
export function useMaintenant(intervalleMs = 1000) {
  const [maintenant, setMaintenant] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setMaintenant(Date.now()), intervalleMs)
    return () => clearInterval(id)
  }, [intervalleMs])
  return maintenant
}

// Découpe un délai en morceaux pour le tableau lumineux.
export function decompte(ms) {
  const s = Math.max(0, Math.floor(ms / 1000))
  const j = Math.floor(s / 86400)
  const h = Math.floor((s % 86400) / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  const deux = (n) => String(n).padStart(2, '0')
  if (j > 0) return { texte: `${j}J ${deux(h)}:${deux(m)}`, j, h, m, sec }
  return { texte: `${deux(h)}:${deux(m)}:${deux(sec)}`, j, h, m, sec }
}
