import { useState } from 'react'
import { useInstallation } from '../lib/installer'
import { Feuille } from './Effets'

const CLE = 'pl-installer-masque'

// Ligne du menu, ou petite bannière sur l'accueil (qu'on peut fermer).
export default function InstallerApp({ variante = 'ligne' }) {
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
            <b>Pool Ligue sur ton écran d’accueil</b>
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
