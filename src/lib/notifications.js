import { useCallback, useEffect, useState } from 'react'
import { appelFonction } from './api'

// Clé publique VAPID (publique par définition). Même paire que le pool familial
// par défaut; on peut la remplacer avec VITE_VAPID_PUBLIC_KEY.
const CLE_VAPID =
  import.meta.env.VITE_VAPID_PUBLIC_KEY ||
  'BPezOa7aC0WZoaKvBg6axfi3A1xB9iV8PPiyTJYDpOlD1bKLPm7Nd45t_bryyRg_KhPPJjQtxenXwVAbY78HLbA'

const estIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent)
const estInstalle = () =>
  window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true

// États : 'chargement' | 'indisponible' | 'installer' (iPhone : ajouter à
// l'écran d'accueil d'abord) | 'refuse' | 'inactif' | 'actif'
export function useNotifications() {
  const [etat, setEtat] = useState('chargement')
  const [occupe, setOccupe] = useState(false)

  const verifier = useCallback(async () => {
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
      setEtat(estIOS() && !estInstalle() ? 'installer' : 'indisponible')
      return
    }
    if (Notification.permission === 'denied') return setEtat('refuse')
    const reg = await navigator.serviceWorker.getRegistration('/sw.js')
    const sub = await reg?.pushManager.getSubscription()
    setEtat(sub && Notification.permission === 'granted' ? 'actif' : 'inactif')
  }, [])

  useEffect(() => {
    verifier().catch(() => setEtat('indisponible'))
  }, [verifier])

  async function activer() {
    setOccupe(true)
    try {
      const permission = await Notification.requestPermission()
      if (permission !== 'granted') {
        setEtat(permission === 'denied' ? 'refuse' : 'inactif')
        return false
      }
      await navigator.serviceWorker.register('/sw.js')
      const reg = await navigator.serviceWorker.ready
      const sub =
        (await reg.pushManager.getSubscription()) ||
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: CLE_VAPID }))
      await appelFonction('push-abonner', { subscription: sub.toJSON() })
      appelFonction('push-test', {}).catch(() => {})
      setEtat('actif')
      return true
    } finally {
      setOccupe(false)
    }
  }

  async function desactiver() {
    setOccupe(true)
    try {
      const reg = await navigator.serviceWorker.getRegistration('/sw.js')
      const sub = await reg?.pushManager.getSubscription()
      if (sub) {
        await appelFonction('push-desabonner', { endpoint: sub.endpoint }).catch(() => {})
        await sub.unsubscribe()
      }
      setEtat('inactif')
    } finally {
      setOccupe(false)
    }
  }

  return { etat, occupe, activer, desactiver }
}
