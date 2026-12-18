// Courbes animées (SVG) : chaque ligne se dessine de gauche à droite.
// series : [{ cle, libelle, couleur, valeurs: [nombre, ...] }]
export function CourbeCourse({ series, hauteur = 220, remplir = false, etiquetteFin = true }) {
  const n = Math.max(0, ...series.map((s) => s.valeurs.length))
  if (n < 2) return null
  const L = 600
  const H = hauteur
  const marge = { g: 8, d: etiquetteFin ? 92 : 8, h: 14, b: 18 }
  const max = Math.max(1, ...series.flatMap((s) => s.valeurs))
  const x = (i) => marge.g + (i / (n - 1)) * (L - marge.g - marge.d)
  const y = (v) => H - marge.b - (v / max) * (H - marge.h - marge.b)
  const chemin = (vals) => vals.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')
  const lignesGuide = [...new Set((H < 200 ? [0.5, 1] : [0.25, 0.5, 0.75, 1]).map((f) => Math.round(max * f)))]

  // Étiquettes de fin : on écarte celles qui se chevauchent.
  const fins = series
    .map((s) => ({ ...s, yFin: y(s.valeurs[s.valeurs.length - 1] ?? 0), fin: s.valeurs[s.valeurs.length - 1] ?? 0 }))
    .sort((a, b) => a.yFin - b.yFin)
  for (let i = 1; i < fins.length; i++) if (fins[i].yFin - fins[i - 1].yFin < 19) fins[i].yFin = fins[i - 1].yFin + 19

  return (
    <svg className="courbe" viewBox={`0 0 ${L} ${H}`} role="img" aria-label={series.map((s) => `${s.libelle} : ${s.valeurs[s.valeurs.length - 1]}`).join(', ')}>
      {lignesGuide.map((v) => (
        <g key={v} className="courbe-guide">
          <line x1={marge.g} x2={L - marge.d} y1={y(v)} y2={y(v)} />
          <text x={marge.g} y={y(v) - 4}>
            {v}
          </text>
        </g>
      ))}
      {series.map((s, k) => (
        <g key={s.cle} style={{ '--delai': `${k * 120}ms` }}>
          {remplir && (
            <path
              className="courbe-aire"
              d={`${chemin(s.valeurs)} L${x(s.valeurs.length - 1)},${H - marge.b} L${x(0)},${H - marge.b} Z`}
              fill={s.couleur}
            />
          )}
          <path className="courbe-ligne" d={chemin(s.valeurs)} stroke={s.couleur} pathLength="1" />
          <circle className="courbe-point" cx={x(s.valeurs.length - 1)} cy={y(s.valeurs[s.valeurs.length - 1] ?? 0)} r="5.5" fill={s.couleur} />
        </g>
      ))}
      {etiquetteFin &&
        fins.map((s) => (
          <text key={s.cle} className="courbe-etiquette" x={L - marge.d + 10} y={s.yFin + 4} fill={s.couleur}>
            {s.libelle.length > 7 ? `${s.libelle.slice(0, 6)}.` : s.libelle} {s.fin}
          </text>
        ))}
    </svg>
  )
}
