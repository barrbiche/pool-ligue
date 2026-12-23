import { couleurSurFonce, equipe, texteSur } from '../../netlify/functions/_equipes.js'

// Aucun logo ni photo officiels de la LNH sur le site (ce sont des marques
// et des images qui appartiennent à la ligue) : chaque équipe est une
// rondelle à ses couleurs avec son abréviation, et chaque joueur une
// silhouette au chandail de son équipe.

// Rondelle aux couleurs de l'équipe avec son abréviation. Le texte est un SVG
// pour suivre la taille de la rondelle, même quand le CSS la change.
export function LogoEquipe({ abbrev, taille = 28 }) {
  if (!abbrev) return null
  const e = equipe(abbrev)
  const lettres = String(e.abbrev || abbrev).slice(0, 3)
  return (
    <span className="medaillon" style={{ width: taille, height: taille, '--club': e.couleur }} aria-hidden="true">
      <svg viewBox="0 0 40 40" width="100%" height="100%">
        <text
          x="20"
          y="25.5"
          textAnchor="middle"
          fontFamily="Big Shoulders Display, Arial Narrow, sans-serif"
          fontWeight="900"
          fontSize="15.5"
          letterSpacing="-0.3"
          fill={texteSur(e.couleur)}
        >
          {lettres}
        </text>
      </svg>
    </span>
  )
}

const TAILLES_LOGO = { petite: 22, normale: 28, grande: 64 }

// Rondelle + abréviation de l'équipe.
export function PastilleEquipe({ abbrev, taille = 'normale', eteinte = false, sansTexte = false }) {
  const e = equipe(abbrev)
  return (
    <span className={`pastille-equipe pastille-${taille}${eteinte ? ' eteinte' : ''}`} title={`${e.nom} de ${e.ville}`}>
      <LogoEquipe abbrev={abbrev} taille={TAILLES_LOGO[taille] || 28} />
      {!sansTexte && <span className="pastille-abbrev">{e.abbrev}</span>}
    </span>
  )
}

// Grande abréviation pâle, teintée aux couleurs du club, en arrière-plan
// d'une carte.
export function LogoFiligrane({ abbrev, className = '' }) {
  if (!abbrev) return null
  const e = equipe(abbrev)
  return (
    <span
      className={`filigrane filigrane-texte ${className}`}
      style={{ '--club-clair': couleurSurFonce(e.couleur) }}
      aria-hidden="true"
    >
      {e.abbrev || abbrev}
    </span>
  )
}

// Silhouette du joueur au chandail de son équipe, avec son numéro quand on
// le connaît. « libre » : sans le cercle (grandes cartes de hockey).
// Sans numéro, `nom` donne les initiales sur le chandail. Les appelants
// passent encore nhlId et photo : ignorés.
export function Photo({ abbrev, numero, nom, taille = 40, libre = false }) {
  const e = equipe(abbrev)
  const chandail = couleurSurFonce(e.couleur)
  const texte = texteSur(chandail)
  const initiales = (nom || '')
    .split(/\s+/)
    .filter(Boolean)
    .map((m) => m[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()
  const num = numero ?? initiales
  return (
    <span
      className={libre ? 'photo-libre silhouette' : 'photo silhouette'}
      style={{ width: taille, height: taille, '--club': e.couleur }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 40 40" width="100%" height="100%">
        <circle cx="20" cy="13.2" r="6.6" fill="#c9d4e2" />
        <path d="M20 7.2 a6.6 6.6 0 0 1 6.5 5.6 L13.5 12.8 A6.6 6.6 0 0 1 20 7.2 Z" fill="#8a99ad" opacity="0.55" />
        <path
          d="M4.5 41 C5 30.5 11 23.2 20 23.2 C29 23.2 35 30.5 35.5 41 Z"
          fill={chandail}
          stroke="#ffffff"
          strokeOpacity="0.35"
          strokeWidth="0.9"
        />
        <path d="M15.2 23.9 Q20 28 24.8 23.9" fill="none" stroke={texte} strokeOpacity="0.45" strokeWidth="1.3" />
        {num !== '' && (
          <text
            x="20"
            y="37.4"
            textAnchor="middle"
            fontFamily="Big Shoulders Display, Arial Narrow, sans-serif"
            fontWeight="800"
            fontSize={String(num).length > 1 ? 8.6 : 9.4}
            fill={texte}
          >
            {num}
          </text>
        )}
      </svg>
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
        stroke="#ffffff"
        strokeOpacity="0.25"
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
