import { useState } from 'react'
import { equipe, texteSur } from '../../netlify/functions/_equipes.js'

// Logo officiel de l'équipe sur un médaillon couleur glace (les logos de la
// LNH sont faits pour un fond pâle). Si l'image ne charge pas : l'abréviation.
export function LogoEquipe({ abbrev, taille = 28 }) {
  const [echec, setEchec] = useState(false)
  const e = equipe(abbrev)
  if (!abbrev) return null
  return (
    <span className="medaillon" style={{ width: taille, height: taille, '--club': e.couleur }} aria-hidden="true">
      {echec ? (
        <span className="medaillon-texte" style={{ fontSize: Math.max(8, Math.round(taille * 0.34)), color: e.couleur }}>
          {abbrev}
        </span>
      ) : (
        <img
          src={`https://assets.nhle.com/logos/nhl/svg/${abbrev}_light.svg`}
          alt=""
          width={Math.round(taille * 0.78)}
          height={Math.round(taille * 0.78)}
          loading="lazy"
          onError={() => setEchec(true)}
        />
      )}
    </span>
  )
}

const TAILLES_LOGO = { petite: 22, normale: 28, grande: 64 }

// Logo + abréviation de l'équipe.
export function PastilleEquipe({ abbrev, taille = 'normale', eteinte = false, sansTexte = false }) {
  const e = equipe(abbrev)
  return (
    <span className={`pastille-equipe pastille-${taille}${eteinte ? ' eteinte' : ''}`} title={`${e.nom} de ${e.ville}`}>
      <LogoEquipe abbrev={abbrev} taille={TAILLES_LOGO[taille] || 28} />
      {!sansTexte && <span className="pastille-abbrev">{e.abbrev}</span>}
    </span>
  )
}

// Grand logo pâle en arrière-plan d'une carte (version pour fond foncé).
// Pas de logo : l'abréviation en grosses lettres.
export function LogoFiligrane({ abbrev, className = '' }) {
  const [echec, setEchec] = useState(false)
  if (!abbrev) return null
  if (echec) {
    return (
      <span className={`filigrane filigrane-texte ${className}`} aria-hidden="true">
        {abbrev}
      </span>
    )
  }
  return (
    <img
      className={`filigrane ${className}`}
      src={`https://assets.nhle.com/logos/nhl/svg/${abbrev}_dark.svg`}
      alt=""
      aria-hidden="true"
      loading="lazy"
      onError={() => setEchec(true)}
    />
  )
}

// Photo officielle du joueur dans un cercle aux couleurs de son équipe.
// Pas de photo (recrue, panne) : son chandail avec son numéro.
export function Photo({ nhlId, photo, abbrev, numero, taille = 40, libre = false }) {
  const [echec, setEchec] = useState(false)
  const e = equipe(abbrev)
  if (echec || !nhlId) return <Chandail numero={numero} abbrev={abbrev} taille={taille} />
  return (
    <span className={libre ? 'photo-libre' : 'photo'} style={{ width: taille, height: taille, '--club': e.couleur }} aria-hidden="true">
      <img
        src={photo || `https://assets.nhle.com/mugs/nhl/latest/${nhlId}.png`}
        alt=""
        width={taille}
        height={taille}
        loading="lazy"
        onError={() => setEchec(true)}
      />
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
