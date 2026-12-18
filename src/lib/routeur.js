import { useEffect, useState } from 'react'

// Petit routeur maison : /, /pool/:id, /rejoindre/:code, /creer
export function naviguer(chemin, { remplacer = false } = {}) {
  if (chemin === window.location.pathname) return
  window.history[remplacer ? 'replaceState' : 'pushState'](null, '', chemin)
  window.dispatchEvent(new Event('navigation'))
  window.scrollTo({ top: 0 })
}

export function useChemin() {
  const [chemin, setChemin] = useState(window.location.pathname)
  useEffect(() => {
    const maj = () => setChemin(window.location.pathname)
    window.addEventListener('popstate', maj)
    window.addEventListener('navigation', maj)
    return () => {
      window.removeEventListener('popstate', maj)
      window.removeEventListener('navigation', maj)
    }
  }, [])
  return chemin
}

export function lireRoute(chemin) {
  const pool = chemin.match(/^\/pool\/([0-9a-f-]{36})\/?$/i)
  if (pool) return { page: 'pool', id: pool[1] }
  const code = chemin.match(/^\/rejoindre\/([A-Za-z0-9]{6})\/?$/)
  if (code) return { page: 'rejoindre', code: code[1].toUpperCase() }
  if (chemin === '/creer') return { page: 'creer' }
  return { page: 'accueil' }
}
