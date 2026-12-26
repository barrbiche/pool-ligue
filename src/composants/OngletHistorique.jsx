import { useState } from 'react'
import { jourCourt } from '../lib/temps'
import { naviguer } from '../lib/routeur'
import { PastilleEquipe, PastilleMembre } from './Pastilles'
import Vestiaire from './Vestiaire'
import { BoutonPartagerMatch } from './Partage'
import { pts } from '../lib/format'

export default function OngletHistorique({ donnees, moi }) {
  const { matchs, resultats, parId, pronostics = [] } = donnees
  const [combien, setCombien] = useState(12)
  const [ouvert, setOuvert] = useState(null)
  const finis = matchs.filter((m) => m.statut === 'termine' || m.statut === 'annule').reverse()

  if (!finis.length) {
    return (
      <div className="vide">
        <h2>Pas encore de match joué</h2>
        <p>Chaque match terminé s’ajoute ici avec le joueur et les points de chacun.</p>
      </div>
    )
  }

  const parMatch = {}
  for (const r of resultats) (parMatch[r.match_id] ||= []).push(r)
  const devine = {}
  for (const p of pronostics) devine[`${p.match_id}|${p.user_id}`] = p

  return (
    <div className="historique">
      <ul className="liste-historique">
        {finis.slice(0, combien).map((m) => {
          const lignes = (parMatch[m.id] || []).sort((a, b) => b.points - a.points)
          const mien = lignes.find((l) => l.user_id === moi)
          const estOuvert = ouvert === m.id
          return (
            <li key={m.id} className={estOuvert ? 'ouvert' : ''}>
              <button
                type="button"
                className="rangee-historique"
                aria-expanded={estOuvert}
                onClick={() => setOuvert(estOuvert ? null : m.id)}
                disabled={m.statut === 'annule'}
              >
                <span className="discret">{jourCourt(m.date_match)}</span>
                <span className="score">
                  <PastilleEquipe abbrev={m.equipe_vis} taille="petite" />
                  <span className="score-chiffres">
                    {m.statut === 'annule' ? 'Annulé' : `${m.score_vis ?? '-'} – ${m.score_dom ?? '-'}`}
                  </span>
                  <PastilleEquipe abbrev={m.equipe_dom} taille="petite" />
                </span>
                <span className="historique-moi">
                  {mien ? `${pts(mien.points)} pt${mien.points > 1 ? 's' : ''}` : ''}
                  {mien?.bonus > 0 && <span className="historique-cible" title="Pointage deviné exact"> 🎯</span>}
                </span>
              </button>
              {estOuvert && (
                <>
                <ul className="details-historique">
                  {lignes.map((l) => {
                    const membre = parId[l.user_id]
                    const p = devine[`${m.id}|${l.user_id}`]
                    return (
                      <li key={l.user_id}>
                        <PastilleMembre couleur={membre?.couleur || '#8a99ab'} pseudo={membre?.pseudo} taille={24} />
                        <span className="details-nom">
                          <span>{membre?.pseudo || 'Ancien membre'}</span>
                          <a
                            className="lien-joueur"
                            href={`/joueur/${l.joueur_nhl_id}`}
                            onClick={(e) => {
                              e.preventDefault()
                              naviguer(`/joueur/${l.joueur_nhl_id}`)
                            }}
                          >
                            {l.joueur_nom}
                          </a>
                        </span>
                        <span className="details-stats">
                          <span className="discret">
                            {l.buts} B, {l.passes} A{l.tour_chapeau ? ', tour du chapeau' : ''}
                          {l.buts_an > 0 && `, ${l.buts_an} en AN`}
                          {l.buts_dn > 0 && `, ${l.buts_dn} en DN`}
                          {l.joker && <span className="badge-joker">x2</span>}
                          </span>
                          {p && (
                            <span className={`details-devine${l.bonus > 0 ? ' exact' : ''}`}>
                              {l.bonus > 0 ? `🎯 ${p.score_vis}–${p.score_dom}, +${l.bonus}` : `Devinait ${p.score_vis}–${p.score_dom}`}
                            </span>
                          )}
                        </span>
                        <span className="details-points">{pts(l.points)}</span>
                      </li>
                    )
                  })}
                  {lignes.length === 0 && <li className="note">Personne n’avait de choix pour ce match.</li>}
                </ul>
                <div className="historique-extra">
                  {mien && <BoutonPartagerMatch pool={donnees.pool} match={m} ligne={mien} lignes={lignes} parId={parId} moi={moi} />}
                  <Vestiaire compact match={m} moi={moi} parId={parId} createurId={donnees.pool.createur_id} />
                </div>
                </>
              )}
            </li>
          )
        })}
      </ul>
      {finis.length > combien && (
        <button type="button" className="bouton-secondaire large" onClick={() => setCombien((n) => n + 12)}>
          Voir plus de matchs
        </button>
      )}
    </div>
  )
}
