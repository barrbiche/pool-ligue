import { useState } from 'react'
import { supabase, messageErreur } from '../lib/supabase'
import { useEffets } from './Effets'
import { PastilleMembre } from './Pastilles'

export const JOKERS_PAR_POOL = 2

// Combien de jokers il me reste dans ce pool (un match annulé ne compte pas).
export function jokersRestants(jokers, matchs, moi) {
  const statut = Object.fromEntries(matchs.map((m) => [m.id, m.statut]))
  const utilises = jokers.filter((j) => j.user_id === moi && statut[j.match_id] !== 'annule').length
  return Math.max(0, JOKERS_PAR_POOL - utilises)
}

// Le joker x2 : les points de ce match comptent double. 2 par pool.
export default function CarteJoker({ match, moi, donnees, commence, recharger }) {
  const { toast, lumiere } = useEffets()
  const [envoi, setEnvoi] = useState(false)
  const { jokers, matchs, parId, pool } = donnees
  const ici = jokers.filter((j) => j.match_id === match.id)
  const mien = ici.some((j) => j.user_id === moi)
  const restants = jokersRestants(jokers, matchs, moi)
  const autres = ici.filter((j) => j.user_id !== moi).map((j) => parId[j.user_id]).filter(Boolean)

  if (pool.statut !== 'actif' && !ici.length) return null
  if (commence && !ici.length) return null

  async function basculer(actif) {
    setEnvoi(true)
    const { data, error } = await supabase.rpc('pl_jouer_joker', { p_match: match.id, p_actif: actif })
    setEnvoi(false)
    if (error) {
      toast(messageErreur(error), 'erreur')
      return
    }
    if (actif) {
      lumiere()
      toast(`Joker joué! Tes points de ce match comptent double. Il t’en reste ${data}.`)
    } else toast('Joker repris.')
    recharger()
  }

  return (
    <section className={`bloc carte-joker${mien ? ' joue' : ''}`}>
      <div className="joker-carte-jeu" aria-hidden="true">
        <span>x2</span>
      </div>
      <div className="joker-texte">
        <h2>Joker</h2>
        {mien ? (
          <p>
            <b>Ton joker est sur ce match.</b> Tes points comptent double.
          </p>
        ) : commence ? (
          <p>Les jokers de ce match :</p>
        ) : restants > 0 ? (
          <p>
            Fais compter ce match double. Il te reste <b>{restants}</b> joker{restants > 1 ? 's' : ''} sur {JOKERS_PAR_POOL}.
          </p>
        ) : (
          <p className="discret">Tu as joué tes {JOKERS_PAR_POOL} jokers dans ce pool.</p>
        )}
        {autres.length > 0 && (
          <p className="joker-autres">
            {autres.map((m) => (
              <PastilleMembre key={m.user_id} couleur={m.couleur} pseudo={m.pseudo} taille={20} />
            ))}
            <span>
              {autres.map((m) => m.pseudo).join(', ')} {autres.length > 1 ? 'ont joué leur joker ici' : 'a joué son joker ici'}
            </span>
          </p>
        )}
      </div>
      {!commence && pool.statut === 'actif' && (mien || restants > 0) && (
        <button type="button" className={mien ? 'bouton-secondaire' : 'bouton-principal'} disabled={envoi} onClick={() => basculer(!mien)}>
          {envoi ? '…' : mien ? 'Reprendre' : 'Jouer mon joker'}
        </button>
      )}
    </section>
  )
}
