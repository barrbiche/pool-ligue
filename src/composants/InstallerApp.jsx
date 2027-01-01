import { useEffect, useRef, useState } from 'react'
import QRCode from 'qrcode'
import { useInstallation } from '../lib/installer'
import { Feuille } from './Effets'

const CLE = 'pl-installer-masque'

// Sur ordi : pas d'installation, mais une info que le site marche très bien
// sur cell (web app), avec un code QR pour l'ouvrir sur le téléphone.
// Sur cell : installer l'app sur l'écran d'accueil.
const estOrdi = () =>
  typeof window !== 'undefined' && window.matchMedia('(min-width: 900px)').matches && !window.matchMedia('(pointer: coarse)').matches

export default function InstallerApp({ variante = 'ligne' }) {
  if (estOrdi()) return <SurTonCell variante={variante} />
  return <InstallerCell variante={variante} />
}

function SurTonCell({ variante }) {
  const [ouvert, setOuvert] = useState(false)
  const [masque, setMasque] = useState(() => {
    try {
      return localStorage.getItem(CLE + '-ordi') === '1'
    } catch {
      return false
    }
  })
  const fermer = () => {
    setMasque(true)
    try {
      localStorage.setItem(CLE + '-ordi', '1')
    } catch {
      // rien
    }
  }
  if (variante === 'banniere') {
    if (masque) return null
    return (
      <div className="installer-banniere sur-cell">
        <CodeQR taille={88} />
        <div>
          <b>Pick du soir marche super bien sur ton cell</b>
          <span className="discret">
            C’est une web app : scanne le code avec ta caméra, puis ajoute-la à ton écran d’accueil. Elle s’ouvre comme une
            vraie app, avec les notifications.
          </span>
        </div>
        <button type="button" className="installer-fermer" onClick={fermer} aria-label="Fermer">
          ×
        </button>
      </div>
    )
  }
  return (
    <>
      <button type="button" className="menu-lien" onClick={() => setOuvert(true)}>
        <span className="menu-lien-titre">Pick du soir sur ton cell</span>
      </button>
      <Feuille ouverte={ouvert} onFermer={() => setOuvert(false)} titre="Sur ton cell">
        <div className="sur-cell-feuille">
          <CodeQR taille={200} />
          <p>
            Le site marche très bien sur cell : c’est une web app. Scanne ce code avec la caméra de ton téléphone, puis
            ajoute Pick du soir à ton écran d’accueil.
          </p>
        </div>
      </Feuille>
    </>
  )
}

function CodeQR({ taille }) {
  const canvas = useRef(null)
  useEffect(() => {
    if (canvas.current)
      QRCode.toCanvas(canvas.current, window.location.origin, { width: taille, margin: 1, color: { dark: '#0b1220', light: '#ffffff' } })
  }, [taille])
  return <canvas ref={canvas} className="sur-cell-qr" aria-label="Code QR pour ouvrir Pick du soir sur ton cell" />
}

function InstallerCell({ variante }) {
  const { etat, lancer } = useInstallation()
  const [aide, setAide] = useState(false)
  const [masque, setMasque] = useState(() => {
    try {
      return localStorage.getItem(CLE) === '1'
    } catch {
      return false
    }
  })
  if (etat === 'installee' || etat === 'aucune') return null
  if (variante === 'banniere' && masque) return null

  const installer = () => (etat === 'invite' ? lancer() : setAide(true))
  const fermer = () => {
    setMasque(true)
    try {
      localStorage.setItem(CLE, '1')
    } catch {
      // rien
    }
  }

  return (
    <>
      {variante === 'banniere' ? (
        <div className="installer-banniere">
          <img src="/icon-192.png" alt="" width="40" height="40" />
          <div>
            <b>Pick du soir sur ton écran d’accueil</b>
            <span className="discret">S’ouvre comme une app, en un toucher.</span>
          </div>
          <button type="button" className="bouton-principal" onClick={installer}>
            Installer
          </button>
          <button type="button" className="installer-fermer" onClick={fermer} aria-label="Fermer">
            ×
          </button>
        </div>
      ) : (
        <button type="button" className="menu-lien" onClick={installer}>
          <span className="menu-lien-titre">Installer l’app sur ton cell</span>
        </button>
      )}
      <Feuille ouverte={aide} onFermer={() => setAide(false)} titre="Installer sur iPhone">
        <ol className="installer-etapes">
          <li>
            Ouvre le site dans <b>Safari</b>.
          </li>
          <li>
            Touche le bouton <b>Partager</b> (le carré avec une flèche vers le haut).
          </li>
          <li>
            Choisis <b>Sur l’écran d’accueil</b>, puis <b>Ajouter</b>.
          </li>
        </ol>
      </Feuille>
    </>
  )
}
