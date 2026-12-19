// ---------------------------------------------------------------------------
// Blessures (source non officielle) : on retrouve un joueur par son nom et
// son équipe, sans accents ni ponctuation.
// ---------------------------------------------------------------------------
export function cleNom(nom) {
  return String(nom || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z]/g, '')
}

export function indexBlessures(liste) {
  const index = new Map()
  for (const b of liste || []) index.set(`${b.equipe}|${cleNom(b.nom)}`, b)
  return index
}

export function trouverBlessure(index, nom, equipe) {
  if (!index || !nom) return null
  return index.get(`${equipe}|${cleNom(nom)}`) || null
}

const fmtRetour = new Intl.DateTimeFormat('fr-CA', { day: 'numeric', month: 'short', timeZone: 'UTC' })

export function texteBlessure(b) {
  if (!b) return ''
  const morceaux = [b.statut]
  if (b.blessure) morceaux[0] += ` (${b.blessure})`
  if (b.retour) morceaux.push(`retour prévu le ${fmtRetour.format(new Date(`${b.retour}T12:00:00Z`))}`)
  return morceaux.join(', ')
}

// ---------------------------------------------------------------------------
// Forme : points dans les 5 derniers matchs de l'équipe.
// ---------------------------------------------------------------------------
export function etatForme(f) {
  if (!f || f.mj < 3) return null
  if (f.serie >= 3 || f.pts >= 5) return 'chaud'
  if (f.pts === 0 && f.mj >= 4) return 'froid'
  return null
}

export function texteForme(f) {
  if (!f) return ''
  const serie = f.serie >= 3 ? `, ${f.serie} matchs de suite avec un point` : ''
  return `${f.pts}\u00a0pt${f.pts > 1 ? 's' : ''} en ${f.mj} match${f.mj > 1 ? 's' : ''}${serie}`
}
