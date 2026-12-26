import { createPortal } from 'react-dom'
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'

// ---------------------------------------------------------------------------
// La lumière du but : quand on confirme un choix, la lampe rouge derrière le
// filet s'allume et balaie l'écran. Un toast dit ce qui vient d'être fait.
// ---------------------------------------------------------------------------
const ContexteEffets = createContext({ lumiere: () => {}, toast: () => {} })

export function FournisseurEffets({ children }) {
  const [flash, setFlash] = useState(0)
  const [toasts, setToasts] = useState([])
  const idRef = useRef(0)

  const lumiere = useCallback(() => setFlash((n) => n + 1), [])
  const toast = useCallback((texte, genre = 'ok') => {
    const id = ++idRef.current
    setToasts((t) => [...t, { id, texte, genre }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4200)
  }, [])

  return (
    <ContexteEffets.Provider value={{ lumiere, toast }}>
      {children}
      {flash > 0 && <LumiereBut key={flash} />}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast-${t.genre}`}>
            {t.texte}
          </div>
        ))}
      </div>
    </ContexteEffets.Provider>
  )
}

export const useEffets = () => useContext(ContexteEffets)

function LumiereBut() {
  const [visible, setVisible] = useState(true)
  useEffect(() => {
    const id = setTimeout(() => setVisible(false), 1900)
    return () => clearTimeout(id)
  }, [])
  if (!visible) return null
  return (
    <div className="lumiere-but" aria-hidden="true">
      <div className="lumiere-faisceau" />
      <div className="lumiere-lampe" />
    </div>
  )
}

// ---------------------------------------------------------------------------
// Compteur qui roule jusqu'à sa nouvelle valeur (points du classement).
// ---------------------------------------------------------------------------
export function Compteur({ valeur, duree = 900 }) {
  const [affiche, setAffiche] = useState(valeur)
  const departRef = useRef(valeur)
  useEffect(() => {
    const reduit = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const depart = departRef.current
    if (reduit || depart === valeur) {
      setAffiche(valeur)
      departRef.current = valeur
      return
    }
    let raf
    const t0 = performance.now()
    const pas = (t) => {
      const p = Math.min(1, (t - t0) / duree)
      const adouci = 1 - Math.pow(1 - p, 3)
      setAffiche(p < 1 ? Math.round(depart + (valeur - depart) * adouci) : valeur)
      if (p < 1) raf = requestAnimationFrame(pas)
      else departRef.current = valeur
    }
    raf = requestAnimationFrame(pas)
    return () => cancelAnimationFrame(raf)
  }, [valeur, duree])
  return <span className="compteur">{Number(affiche || 0).toLocaleString('fr-CA', { maximumFractionDigits: 1 })}</span>
}

// ---------------------------------------------------------------------------
// Liste animée (FLIP) : quand le classement change, chaque ligne glisse
// jusqu'à sa nouvelle place au lieu de sauter.
// ---------------------------------------------------------------------------
export function useFlip(cles) {
  const refs = useRef(new Map())
  const positions = useRef(new Map())
  const cle = cles.join('|')
  useEffect(() => {
    const reduit = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const nouvelles = new Map()
    refs.current.forEach((el, k) => {
      if (!el) return
      const haut = el.getBoundingClientRect().top
      nouvelles.set(k, haut)
      const avant = positions.current.get(k)
      if (!reduit && avant !== undefined && avant !== haut) {
        el.animate(
          [{ transform: `translateY(${avant - haut}px)` }, { transform: 'translateY(0)' }],
          { duration: 650, easing: 'cubic-bezier(.2,.8,.2,1)' }
        )
      }
    })
    positions.current = nouvelles
  }, [cle])
  return (k) => (el) => {
    if (el) refs.current.set(k, el)
    else refs.current.delete(k)
  }
}

// ---------------------------------------------------------------------------
// Patinoire vue d'en haut (zone neutre) : fond de l'accueil.
// ---------------------------------------------------------------------------
export function Patinoire({ className = '' }) {
  return (
    <svg className={`patinoire ${className}`} viewBox="0 0 1200 600" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect x="20" y="20" width="1160" height="560" rx="150" className="bande" />
      <line x1="390" y1="20" x2="390" y2="580" className="ligne-bleue" />
      <line x1="810" y1="20" x2="810" y2="580" className="ligne-bleue" />
      <line x1="600" y1="20" x2="600" y2="580" className="ligne-rouge" />
      <line x1="600" y1="20" x2="600" y2="580" className="ligne-rouge-tirets" />
      <circle cx="600" cy="300" r="90" className="cercle-bleu" />
      <circle cx="600" cy="300" r="6" className="point-bleu" />
      {[
        [470, 150],
        [470, 450],
        [730, 150],
        [730, 450],
      ].map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="7" className="point-rouge" />
      ))}
      <circle cx="160" cy="150" r="90" className="cercle-rouge" />
      <circle cx="160" cy="450" r="90" className="cercle-rouge" />
      <circle cx="1040" cy="150" r="90" className="cercle-rouge" />
      <circle cx="1040" cy="450" r="90" className="cercle-rouge" />
    </svg>
  )
}

// Feuille qui monte du bas de l'écran (choix du joueur).
export function Feuille({ ouverte, onFermer, titre, children }) {
  const [montee, setMontee] = useState(ouverte)
  const [fermeture, setFermeture] = useState(false)
  useEffect(() => {
    if (ouverte) {
      setMontee(true)
      setFermeture(false)
    } else if (montee) {
      setFermeture(true)
      const id = setTimeout(() => setMontee(false), 260)
      return () => clearTimeout(id)
    }
  }, [ouverte, montee])
  useEffect(() => {
    if (!ouverte) return
    const touche = (e) => e.key === 'Escape' && onFermer()
    document.addEventListener('keydown', touche)
    document.body.classList.add('sans-defilement')
    return () => {
      document.removeEventListener('keydown', touche)
      document.body.classList.remove('sans-defilement')
    }
  }, [ouverte, onFermer])
  if (!montee) return null
  // Rendue dans <body> : sinon la page (animée) la garderait sous le menu du bas.
  return createPortal(
    <div className={`feuille-fond${fermeture ? ' sortie' : ''}`} onClick={onFermer}>
      <div
        className="feuille"
        role="dialog"
        aria-modal="true"
        aria-label={titre}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="feuille-poignee" aria-hidden="true" />
        <div className="feuille-entete">
          <h2>{titre}</h2>
          <button type="button" className="bouton-fantome" onClick={onFermer}>
            Fermer
          </button>
        </div>
        <div className="feuille-contenu">{children}</div>
      </div>
    </div>,
    document.body
  )
}
