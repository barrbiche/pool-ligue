import { heure, heureLimite, jourCourt } from '../lib/temps'
import { estEnDirect, pointsProvisoires } from '../lib/direct'
import { rangFr, pts } from '../lib/format'
import { LogoEquipe, Photo } from './Pastilles'

// Vrai si c'est à moi de choisir mon joueur pour le prochain match du pool.
export function estAMonTour(pool, moi) {
  const m = pool?.prochain
  if (!m || new Date(m.date_match) <= new Date()) return false
  const ont = new Set((pool.choixMatch || []).map((c) => c.user_id))
  if (ont.has(moi)) return false
  return (m.ordre_choix || []).find((u) => !ont.has(u)) === moi
}

// Le prochain match d'un pool et où j'en suis : mon joueur (avec ses points
// en direct), « à toi de choisir », ou mon rang dans l'ordre de choix.
export default function StatutPool({ pool, moi, matchsDuJour }) {
  const m = pool.prochain
  if (!m) return <span className="discret">Aucun match prévu pour l’instant</span>
  const mien = pool.choixMatch.find((c) => c.user_id === moi)
  const ont = new Set(pool.choixMatch.map((c) => c.user_id))
  const prochain = (m.ordre_choix || []).find((u) => !ont.has(u))
  const position = (m.ordre_choix || []).indexOf(moi)
  const enCours = new Date(m.date_match) <= new Date()
  const direct = matchsDuJour.find((g) => Number(g.id) === Number(m.nhl_game_id))
  const provisoire = mien && direct && estEnDirect(direct) ? pointsProvisoires(direct, mien.joueur_nhl_id) : null

  let statut
  if (mien) {
    statut = (
      <span className="statut-choix">
        <Photo nhlId={mien.joueur_nhl_id} abbrev={mien.equipe} numero={mien.joueur_numero} taille={30} />
        <span>
          {mien.joueur_nom}
          {provisoire && (
            <>
              <span className={`provisoire${provisoire.points > 0 ? ' marque' : ''}`}>+{pts(provisoire.points)}</span>
              <span className="discret"> en direct</span>
            </>
          )}
        </span>
      </span>
    )
  } else if (enCours) {
    statut = <span className="discret">Match commencé</span>
  } else if (prochain === moi) {
    statut = (
      <span className="a-toi">
        À toi de choisir avant {heure(heureLimite(m.date_match, position, m.ordre_choix.length))}
      </span>
    )
  } else if (position >= 0) {
    statut = <span className="discret">Tu choisis {rangFr(position + 1)}</span>
  }

  return (
    <span className="resume-pool-match">
      <span className="resume-pool-equipes">
        <LogoEquipe abbrev={m.equipe_vis} taille={24} />
        <span className="discret">@</span>
        <LogoEquipe abbrev={m.equipe_dom} taille={24} />
        <span className="discret">
          {jourCourt(m.date_match)}, {heure(m.date_match)}
        </span>
      </span>
      {statut}
    </span>
  )
}

