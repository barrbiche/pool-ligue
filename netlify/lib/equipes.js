// Les 32 équipes de la LNH : abréviation de l'API, nom en français et couleur
// principale (pour les pastilles d'équipe du site — aucun logo officiel).
// Partagé par le site (src/) et les fonctions Netlify.
export const EQUIPES = [
  { abbrev: 'ANA', ville: 'Anaheim', nom: 'Ducks', couleur: '#F47A38', conference: 'Ouest' },
  { abbrev: 'BOS', ville: 'Boston', nom: 'Bruins', couleur: '#FFB81C', conference: 'Est' },
  { abbrev: 'BUF', ville: 'Buffalo', nom: 'Sabres', couleur: '#003087', conference: 'Est' },
  { abbrev: 'CGY', ville: 'Calgary', nom: 'Flames', couleur: '#C8102E', conference: 'Ouest' },
  { abbrev: 'CAR', ville: 'Caroline', nom: 'Hurricanes', couleur: '#CE1126', conference: 'Est' },
  { abbrev: 'CHI', ville: 'Chicago', nom: 'Blackhawks', couleur: '#CF0A2C', conference: 'Ouest' },
  { abbrev: 'COL', ville: 'Colorado', nom: 'Avalanche', couleur: '#6F263D', conference: 'Ouest' },
  { abbrev: 'CBJ', ville: 'Columbus', nom: 'Blue Jackets', couleur: '#002654', conference: 'Est' },
  { abbrev: 'DAL', ville: 'Dallas', nom: 'Stars', couleur: '#006847', conference: 'Ouest' },
  { abbrev: 'DET', ville: 'Détroit', nom: 'Red Wings', couleur: '#CE1126', conference: 'Est' },
  { abbrev: 'EDM', ville: 'Edmonton', nom: 'Oilers', couleur: '#FF4C00', conference: 'Ouest' },
  { abbrev: 'FLA', ville: 'Floride', nom: 'Panthers', couleur: '#C8102E', conference: 'Est' },
  { abbrev: 'LAK', ville: 'Los Angeles', nom: 'Kings', couleur: '#3A3F44', conference: 'Ouest' },
  { abbrev: 'MIN', ville: 'Minnesota', nom: 'Wild', couleur: '#154734', conference: 'Ouest' },
  { abbrev: 'MTL', ville: 'Montréal', nom: 'Canadiens', couleur: '#AF1E2D', conference: 'Est' },
  { abbrev: 'NSH', ville: 'Nashville', nom: 'Predators', couleur: '#FFB81C', conference: 'Ouest' },
  { abbrev: 'NJD', ville: 'New Jersey', nom: 'Devils', couleur: '#CE1126', conference: 'Est' },
  { abbrev: 'NYI', ville: 'New York', nom: 'Islanders', couleur: '#00539B', conference: 'Est' },
  { abbrev: 'NYR', ville: 'New York', nom: 'Rangers', couleur: '#0038A8', conference: 'Est' },
  { abbrev: 'OTT', ville: 'Ottawa', nom: 'Sénateurs', couleur: '#DA1A32', conference: 'Est' },
  { abbrev: 'PHI', ville: 'Philadelphie', nom: 'Flyers', couleur: '#F74902', conference: 'Est' },
  { abbrev: 'PIT', ville: 'Pittsburgh', nom: 'Penguins', couleur: '#FCB514', conference: 'Est' },
  { abbrev: 'SJS', ville: 'San Jose', nom: 'Sharks', couleur: '#006D75', conference: 'Ouest' },
  { abbrev: 'SEA', ville: 'Seattle', nom: 'Kraken', couleur: '#355464', conference: 'Ouest' },
  { abbrev: 'STL', ville: 'St. Louis', nom: 'Blues', couleur: '#002F87', conference: 'Ouest' },
  { abbrev: 'TBL', ville: 'Tampa Bay', nom: 'Lightning', couleur: '#002868', conference: 'Est' },
  { abbrev: 'TOR', ville: 'Toronto', nom: 'Maple Leafs', couleur: '#00205B', conference: 'Est' },
  { abbrev: 'UTA', ville: 'Utah', nom: 'Mammoth', couleur: '#5E9ED6', conference: 'Ouest' },
  { abbrev: 'VAN', ville: 'Vancouver', nom: 'Canucks', couleur: '#00205B', conference: 'Ouest' },
  { abbrev: 'VGK', ville: 'Vegas', nom: 'Golden Knights', couleur: '#B4975A', conference: 'Ouest' },
  { abbrev: 'WSH', ville: 'Washington', nom: 'Capitals', couleur: '#C8102E', conference: 'Est' },
  { abbrev: 'WPG', ville: 'Winnipeg', nom: 'Jets', couleur: '#041E42', conference: 'Ouest' },
]

export const ABBREVS = EQUIPES.map((e) => e.abbrev)

const PAR_ABBREV = Object.fromEntries(EQUIPES.map((e) => [e.abbrev, e]))

export function equipe(abbrev) {
  return PAR_ABBREV[abbrev] || { abbrev, ville: abbrev, nom: abbrev, couleur: '#5B6B7F', conference: '' }
}

// Texte lisible (blanc ou encre) sur la couleur d'une équipe.
export function texteSur(couleurHex) {
  const h = couleurHex.replace('#', '')
  const r = parseInt(h.slice(0, 2), 16)
  const g = parseInt(h.slice(2, 4), 16)
  const b = parseInt(h.slice(4, 6), 16)
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
  return lum > 0.6 ? '#14213A' : '#FFFFFF'
}

// Couleur d'équipe assez claire pour être vue sur le fond foncé du site
// (les bleus marine de Toronto ou Winnipeg disparaîtraient sinon).
export function couleurSurFonce(couleurHex) {
  const h = couleurHex.replace('#', '')
  const c = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16))
  const lum = (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255
  if (lum >= 0.28) return couleurHex
  const melange = c.map((v) => Math.round(v + (255 - v) * 0.45))
  return `#${melange.map((v) => v.toString(16).padStart(2, '0')).join('')}`
}
