// Quartier général : outils purs (testés sans React).
export const MIN = 60e3

export function depuis(iso) {
  if (!iso) return 'jamais'
  const m = Math.round((Date.now() - new Date(iso).getTime()) / MIN)
  if (m < 1) return 'à l’instant'
  if (m < 60) return `il y a ${m} min`
  const h = Math.round(m / 60)
  if (h < 48) return `il y a ${h} h`
  return `il y a ${Math.round(h / 24)} jours`
}

export function heure(iso) {
  return new Date(iso).toLocaleString('fr-CA', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

// Les problèmes à régler, du plus grave au moins grave (pur, testé).
export function problemes(qg, sante) {
  const liste = []
  if (!qg) return liste
  const robot = qg.robot?.maj ? Date.now() - new Date(qg.robot.maj).getTime() : Infinity
  if (robot > 40 * MIN) liste.push(`Le robot automatique n’a pas roulé depuis ${depuis(qg.robot?.maj)}. Regarde Netlify > Functions > orchestre.`)
  if (qg.matchs_en_retard?.length) liste.push(`${qg.matchs_en_retard.length} match(s) commencé(s) depuis plus de 6 h sans points calculés.`)
  if (qg.erreurs_24h > 0) liste.push(`${qg.erreurs_24h} erreur(s) du robot dans les dernières 24 h (voir le journal).`)
  for (const t of sante?.tests || []) if (!t.ok) liste.push(`${t.nom} ne répond pas : ${t.detail}`)
  return liste
}

