import { useEffect, useState } from 'react'
import { supabase } from './supabase'

// Les équipes suivies dans mes pools (lues une fois par visite).
let promesse = null
export function chargerMesEquipes() {
  if (!promesse) {
    promesse = (async () => {
      try {
        const { data } = await supabase.from('pl_pools').select('equipes').eq('statut', 'actif')
        return new Set((data || []).flatMap((p) => p.equipes))
      } catch {
        return new Set()
      }
    })()
  }
  return promesse
}

export function useMesEquipes() {
  const [equipes, setEquipes] = useState(null)
  useEffect(() => {
    let actif = true
    chargerMesEquipes().then((e) => actif && setEquipes(e))
    return () => {
      actif = false
    }
  }, [])
  return equipes
}
