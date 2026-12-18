import { useEffect, useState } from 'react'
import { lireFonction } from './api'
import { estEnDirect } from './direct'

const dateToronto = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto' }).format(new Date(d))

// Le match de la LNH en direct qui correspond à un match du pool (pointage,
// période, buts). Relu aux 30 s tant qu'il est en cours.
export function useMatchEnDirect(match, actif) {
  const [jeu, setJeu] = useState(null)
  const id = match?.id
  const date = match?.date_match
  const gameId = match?.nhl_game_id
  useEffect(() => {
    if (!actif || !id) return undefined
    let vivant = true
    let minuterie = null
    const lire = () =>
      lireFonction(`scores?date=${dateToronto(date)}`, 15e3)
        .then((d) => {
          if (!vivant) return
          const g = d.matchs.find((x) => Number(x.id) === Number(gameId)) || null
          setJeu(g)
          if (g && estEnDirect(g)) minuterie = setTimeout(lire, 30e3)
        })
        .catch(() => {})
    lire()
    return () => {
      vivant = false
      clearTimeout(minuterie)
    }
  }, [actif, id, date, gameId])
  return actif ? jeu : null
}
