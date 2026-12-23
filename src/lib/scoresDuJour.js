import { useEffect, useSyncExternalStore } from 'react'
import { lireFonction } from './api'
import { estEnDirect, nouveauxButs } from './direct'

// Les matchs du jour, lus UNE fois pour tout le site (bandeau, Ce soir,
// célébrations) : aux 30 s pendant les matchs, aux 5 min sinon.
let etat = { donnees: null, erreur: '' }
const abonnes = new Set()
const ecouteursButs = new Set()
let utilisateurs = 0
let minuterie = null
let butsConnus = null

function emettre() {
  abonnes.forEach((f) => f())
}

async function lire() {
  try {
    const d = await lireFonction('scores', 15e3)
    const r = nouveauxButs(butsConnus, d.matchs)
    butsConnus = r.connus
    etat = { donnees: d, erreur: '' }
    if (document.visibilityState === 'visible') r.buts.forEach((b) => ecouteursButs.forEach((f) => f(b)))
  } catch (e) {
    etat = { ...etat, erreur: e.message }
  }
  emettre()
  planifier()
}

function planifier() {
  clearTimeout(minuterie)
  if (utilisateurs === 0) return
  const direct = etat.donnees?.matchs.some(estEnDirect)
  minuterie = setTimeout(lire, direct ? 60e3 : 10 * 60e3)
}

const abonner = (f) => {
  abonnes.add(f)
  return () => abonnes.delete(f)
}
const lireEtat = () => etat

export function useScoresDuJour() {
  useEffect(() => {
    utilisateurs++
    if (!etat.donnees || utilisateurs === 1) lire()
    return () => {
      utilisateurs--
      if (utilisateurs === 0) clearTimeout(minuterie)
    }
  }, [])
  return useSyncExternalStore(abonner, lireEtat)
}

// Appelle `fonction({ match, but })` à chaque nouveau but.
export function useNouveauxButs(fonction) {
  useEffect(() => {
    ecouteursButs.add(fonction)
    return () => ecouteursButs.delete(fonction)
  }, [fonction])
}

// En développement seulement : simuler un but pour voir la célébration.
if (import.meta.env?.DEV) {
  window.__simulerBut = (index = 0) => {
    const m = etat.donnees?.matchs[index]
    if (m?.buts.length) ecouteursButs.forEach((f) => f({ match: m, but: m.buts[m.buts.length - 1] }))
  }
}
