import { useEffect, useState } from 'react'
import { lireFonction } from './api'
import { indexBlessures } from './joueursInfos'

// Blessures de la LNH, indexées par équipe et nom (cache 30 min).
export function useBlessures(actif = true) {
  const [index, setIndex] = useState(null)
  useEffect(() => {
    if (!actif) return
    let vivant = true
    lireFonction('blessures-lnh', 30 * 60e3)
      .then((d) => vivant && setIndex(indexBlessures(d.blessures)))
      .catch(() => vivant && setIndex(new Map()))
    return () => {
      vivant = false
    }
  }, [actif])
  return index
}

// Forme des joueurs des équipes données (cache 1 h).
export function useForme(equipes, actif = true) {
  const cle = [...equipes].sort().join(',')
  const [forme, setForme] = useState(null)
  useEffect(() => {
    if (!actif || !cle) return
    let vivant = true
    lireFonction(`forme?equipes=${cle}`, 60 * 60e3)
      .then((d) => vivant && setForme(d.joueurs || {}))
      .catch(() => vivant && setForme({}))
    return () => {
      vivant = false
    }
  }, [cle, actif])
  return forme
}
