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

// ---------------------------------------------------------------------------
// Page Ce soir : joueurs en feu et blessés importants des équipes qui jouent.
// ---------------------------------------------------------------------------

// Les équipes en paquets de 4 (la fonction forme en prend 4 au plus), triées
// pour que les adresses restent les mêmes toute la journée (cache).
export function paquetsEquipes(equipes, taille = 4) {
  const triees = [...new Set(equipes)].filter(Boolean).sort()
  const paquets = []
  for (let i = 0; i < triees.length; i += taille) paquets.push(triees.slice(i, i + taille))
  return paquets
}

// Les joueurs des équipes de ce soir qui ont le plus de points dans leurs
// derniers matchs. forme : { id: { pts, mj, serie } }, joueurs : liste de la
// LNH (id, nom, equipe, position, pts).
export function joueursEnFeu(forme, joueurs, equipes, n = 5) {
  if (!forme || !joueurs) return null
  const ce_soir = new Set(equipes)
  const parId = new Map(joueurs.map((j) => [Number(j.id), j]))
  return Object.entries(forme)
    .map(([id, f]) => ({ j: parId.get(Number(id)), f }))
    .filter(({ j, f }) => j && ce_soir.has(j.equipe) && f.mj >= 3 && f.pts > 0)
    .sort((x, y) => y.f.pts - x.f.pts || y.f.serie - x.f.serie || y.j.pts - x.j.pts)
    .slice(0, n)
    .map(({ j, f }) => ({ ...j, forme: f }))
}

// Les blessés des équipes de ce soir, les meilleurs pointeurs d'abord.
export function blessesImportants(blessures, joueurs, equipes, n = 5) {
  if (!blessures) return null
  const ce_soir = new Set(equipes)
  const parNom = new Map((joueurs || []).map((j) => [`${j.equipe}|${cleNom(j.nom)}`, j]))
  return blessures
    .filter((b) => ce_soir.has(b.equipe))
    .map((b) => ({ ...b, joueur: parNom.get(`${b.equipe}|${cleNom(b.nom)}`) || null }))
    .sort((x, y) => (y.joueur?.pts ?? -1) - (x.joueur?.pts ?? -1) || x.nom.localeCompare(y.nom))
    .slice(0, n)
}
