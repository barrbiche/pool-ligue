import { useEffect, useState } from 'react'

// Petit routeur maison : / (Ce soir), /pools, /pool/:id, /rejoindre/:code, /creer,
// /scores, /classement, /joueurs, /joueur/:id
export function naviguer(chemin, { remplacer = false } = {}) {
  if (chemin === window.location.pathname + window.location.search) return
  window.__navigationInterne = true
  window.history[remplacer ? 'replaceState' : 'pushState'](null, '', chemin)
  window.dispatchEvent(new Event('navigation'))
  window.scrollTo({ top: 0 })
}

export function useChemin() {
  const [chemin, setChemin] = useState(window.location.pathname + window.location.search)
  useEffect(() => {
    const maj = () => setChemin(window.location.pathname + window.location.search)
    window.addEventListener('popstate', maj)
    window.addEventListener('navigation', maj)
    return () => {
      window.removeEventListener('popstate', maj)
      window.removeEventListener('navigation', maj)
    }
  }, [])
  return chemin
}

export function lireRoute(cheminComplet) {
  const chemin = cheminComplet.split('?')[0]
  const pool = chemin.match(/^\/pool\/([0-9a-f-]{36})\/?$/i)
  if (pool) return { page: 'pool', id: pool[1] }
  const code = chemin.match(/^\/rejoindre\/([A-Za-z0-9]{6})\/?$/)
  if (code) return { page: 'rejoindre', code: code[1].toUpperCase() }
  const publique = chemin.match(/^\/p\/([a-f0-9]{10})\/?$/)
  if (publique) return { page: 'public', lien: publique[1] }
  if (chemin === '/creer') return { page: 'creer' }
  if (chemin === '/blesses') return { page: 'blesses' }
  if (chemin === '/qg') return { page: 'qg' }
  if (chemin === '/ecris-nous') return { page: 'ecris-nous' }
  if (chemin === '/confidentialite') return { page: 'confidentialite' }
  if (chemin === '/pools') return { page: 'pools' }
  if (chemin === '/scores') return { page: 'scores' }
  if (chemin === '/classement') return { page: 'classement' }
  if (chemin === '/joueurs') return { page: 'joueurs' }
  const joueur = chemin.match(/^\/joueur\/(\d{7})\/?$/)
  if (joueur) return { page: 'joueur', id: Number(joueur[1]) }
  return { page: 'accueil' }
}

// Retour : page précédente si on est arrivé ici dans le site, sinon `secours`.
export function retour(secours = '/') {
  if (window.__navigationInterne) window.history.back()
  else naviguer(secours, { remplacer: true })
}
