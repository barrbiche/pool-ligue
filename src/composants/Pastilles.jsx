import { equipe, texteSur } from '../../netlify/functions/_equipes.js'

// Pastille d'équipe : abréviation sur la couleur du club (aucun logo officiel).
export function PastilleEquipe({ abbrev, taille = 'normale', eteinte = false }) {
  const e = equipe(abbrev)
  return (
    <span
      className={`pastille-equipe pastille-${taille}${eteinte ? ' eteinte' : ''}`}
      style={{ '--club': e.couleur, '--club-texte': texteSur(e.couleur) }}
      title={`${e.nom} de ${e.ville}`}
    >
      {e.abbrev}
    </span>
  )
}

// Petit chandail avec le numéro du joueur, aux couleurs de son équipe.
export function Chandail({ numero, abbrev, taille = 34 }) {
  const e = equipe(abbrev)
  return (
    <svg className="chandail" width={taille} height={taille} viewBox="0 0 40 40" aria-hidden="true">
      <path
        d="M13 4 L8 6 L2 13 L6 19 L10 16 L10 36 L30 36 L30 16 L34 19 L38 13 L32 6 L27 4 Q20 9 13 4 Z"
        fill={e.couleur}
        stroke="var(--encre)"
        strokeOpacity="0.18"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <rect x="10" y="29" width="20" height="3" fill={texteSur(e.couleur)} opacity="0.35" />
      <text
        x="20"
        y="26"
        textAnchor="middle"
        fontFamily="Big Shoulders Display, sans-serif"
        fontWeight="800"
        fontSize={String(numero ?? '').length > 1 ? 13 : 15}
        fill={texteSur(e.couleur)}
      >
        {numero ?? ''}
      </text>
    </svg>
  )
}

export function PastilleMembre({ couleur, pseudo, taille = 30 }) {
  return (
    <span
      className="pastille-membre"
      style={{ background: couleur, width: taille, height: taille, fontSize: Math.round(taille * 0.48) }}
      aria-hidden="true"
    >
      {(pseudo || '?').trim().charAt(0).toUpperCase()}
    </span>
  )
}
