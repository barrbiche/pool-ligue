import { useEffect, useState } from 'react'
import { lireFonction } from './api'

// Lit une fonction et la relit à intervalle (0 = une seule fois).
export function useDonnees(chemin, rafraichirMs = 0, cacheMs = 20e3) {
  const [etat, setEtat] = useState({ donnees: null, erreur: '' })
  useEffect(() => {
    let actif = true
    const lire = () =>
      lireFonction(chemin, cacheMs)
        .then((d) => actif && setEtat({ donnees: d, erreur: '' }))
        .catch((e) => actif && setEtat((x) => ({ donnees: x.donnees, erreur: e.message })))
    lire()
    const id = rafraichirMs ? setInterval(() => document.visibilityState === 'visible' && lire(), rafraichirMs) : null
    return () => {
      actif = false
      if (id) clearInterval(id)
    }
  }, [chemin, rafraichirMs, cacheMs])
  return etat
}
