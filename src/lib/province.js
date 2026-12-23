// Dates du pool de la province, à l'heure de Montréal.
export const dateMontreal = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto' }).format(new Date(d))

// Lundi et dimanche de la semaine d'une date AAAA-MM-JJ (décalage en semaines possible).
export function semaine(jour, decalage = 0) {
  const d = new Date(`${jour}T12:00:00Z`)
  const lundi = new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * 864e5 + decalage * 7 * 864e5)
  const dimanche = new Date(lundi.getTime() + 6 * 864e5)
  return { debut: lundi.toISOString().slice(0, 10), fin: dimanche.toISOString().slice(0, 10) }
}

// Saison de la LNH d'une date : « 20262027 » de septembre à août.
export function saisonDe(jour) {
  const [a, m] = jour.split('-').map(Number)
  const debut = m >= 9 ? a : a - 1
  return `${debut}${debut + 1}`
}
