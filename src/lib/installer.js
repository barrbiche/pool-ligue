// « Installer l'app » : Pick du soir sur l'écran d'accueil comme une vraie app.
// Android et ordi : le navigateur offre une invite qu'on garde pour plus
// tard. iPhone : pas d'invite, on explique Partager > Sur l'écran d'accueil.
import { useSyncExternalStore } from 'react'

let invite = null
const abonnes = new Set()
const avertir = () => abonnes.forEach((f) => f())

export function demarrerInstallation() {
  if (typeof window === 'undefined') return
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    invite = e
    avertir()
  })
  window.addEventListener('appinstalled', () => {
    invite = null
    avertir()
  })
  // Le service worker permet aussi l'installation (et les notifications).
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {})
}

export function estInstallee() {
  return window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true
}

export function estIphone() {
  return /iphone|ipad|ipod/i.test(window.navigator.userAgent)
}

function lire() {
  if (estInstallee()) return 'installee'
  if (invite) return 'invite'
  if (estIphone()) return 'iphone'
  return 'aucune'
}

export function useInstallation() {
  const etat = useSyncExternalStore(
    (f) => {
      abonnes.add(f)
      return () => abonnes.delete(f)
    },
    lire,
    () => 'aucune'
  )
  async function lancer() {
    if (!invite) return false
    invite.prompt()
    const { outcome } = await invite.userChoice
    invite = null
    avertir()
    return outcome === 'accepted'
  }
  return { etat, lancer }
}
