import { useMemo, useState } from 'react'
import { supabase, messageErreur } from '../lib/supabase'
import { appelFonction } from '../lib/api'
import { heure, heureLimite, jourCourt, useMaintenant } from '../lib/temps'
import { equipe } from '../../netlify/functions/_equipes.js'
import { useEffets } from './Effets'
import { PastilleEquipe, PastilleMembre, Photo } from './Pastilles'
import { Tableau } from './Tableau'
import SelecteurJoueur from './SelecteurJoueur'
import PointageDevine from './PointageDevine'
import Inviter from './Inviter'
import Vestiaire from './Vestiaire'
import CarteJoker from './CarteJoker'
import { useMatchEnDirect } from '../lib/useDirect'
import { pointsProvisoires } from '../lib/direct'
import { reglesPointage } from '../../netlify/functions/_pointage.js'
import { nomCourt, pts } from '../lib/format'

export default function OngletMatchs({ donnees, moi, recharger, allerA }) {
  const { pool, matchs, choix, parId, bloques, membres } = donnees
  const maintenant = useMaintenant(15000)
  const { lumiere, toast } = useEffets()
  const aVenir = useMemo(() => matchs.filter((m) => m.statut === 'a_venir'), [matchs])
  const [choisiId, setChoisiId] = useState(null)
  const [selecteur, setSelecteur] = useState(false)
  const match = aVenir.find((m) => m.id === choisiId) || aVenir[0]
  // Match commencé mais pas encore calculé : pointage et points provisoires en direct
  const jeu = useMatchEnDirect(match, !!match && maintenant >= new Date(match.date_match).getTime())

  const eliminees = pool.type === 'series' ? pool.equipes.filter((e) => (pool.equipes_eliminees || []).includes(e)) : []

  // Pool presque vide : on met l'invitation en premier.
  const appel = membres.length < 3 && (
    <section className="bloc invitation-bloc">
      <h2>{membres.length < 2 ? 'Ton pool est prêt : invite ta gang' : 'Plus on est, plus c’est le fun'}</h2>
      <Inviter pool={pool} />
    </section>
  )

  if (!match) {
    return (
      <>
        {appel}
        <AvisEliminees eliminees={eliminees} createur={pool.createur_id === moi} allerA={allerA} />
        <div className="vide">
          <h2>Aucun match à venir</h2>
          <p>
            {pool.type === 'series'
              ? 'Les matchs des séries apparaissent ici dès que l’horaire est confirmé.'
              : 'Aucun match de tes équipes dans les 30 prochains jours. Les nouveaux matchs s’ajoutent tout seuls.'}
          </p>
        </div>
      </>
    )
  }

  const choixDuMatch = choix.filter((c) => c.match_id === match.id)
  const parUser = Object.fromEntries(choixDuMatch.map((c) => [c.user_id, c]))
  const ordre = match.ordre_choix || []
  const prochain = ordre.find((u) => !parUser[u]) || null
  const commence = maintenant >= new Date(match.date_match).getTime()
  const monChoix = parUser[moi]
  const monTour = prochain === moi
  const peutChoisir = !commence && ordre.includes(moi) && (monTour || !!monChoix)

  async function choisirJoueur(joueur) {
    const { error } = await supabase.rpc('pl_faire_choix', {
      p_match: match.id,
      p_nhl_id: joueur.nhl_id,
      p_nom: joueur.nom,
      p_equipe: joueur.equipe,
      p_numero: joueur.numero ?? null,
    })
    if (error) {
      toast(messageErreur(error), 'erreur')
      return false
    }
    setSelecteur(false)
    lumiere()
    toast(monChoix ? `Choix changé : ${joueur.nom}` : `Choix enregistré : ${joueur.nom}`)
    await recharger()
    if (!monChoix) appelFonction('notifier-tour', { match_id: match.id }).catch(() => {})
    return true
  }

  return (
    <div className="matchs">
      {appel}
      <AvisEliminees eliminees={eliminees} createur={pool.createur_id === moi} allerA={allerA} />

      <Tableau match={match} direct={jeu} />

      <section className="bloc">
        <div className="bloc-entete">
          <h2>Ordre de choix</h2>
          {match.equipes_choix.length > 1 && (
            <span className="discret">Joueurs des deux équipes</span>
          )}
        </div>
        <ol className="ordre">
          {ordre.map((userId, i) => {
            const m = parId[userId]
            const c = parUser[userId]
            const sonTour = userId === prochain && !commence
            return (
              <li key={userId} className={`${sonTour ? 'a-son-tour' : ''}${userId === moi ? ' moi' : ''}`}>
                <span className="ordre-rang">{i + 1}</span>
                <PastilleMembre couleur={m?.couleur || '#8a99ab'} pseudo={m?.pseudo} taille={28} />
                <span className="ordre-nom">
                  {m?.pseudo || 'Ancien membre'}
                  {donnees.jokers?.some((j) => j.match_id === match.id && j.user_id === userId) && (
                    <span className="badge-joker" title="Joker : points doublés">
                      x2
                    </span>
                  )}
                  {!c && !commence && (
                    <span className="ordre-limite">avant {heure(heureLimite(match.date_match, i, ordre.length))}</span>
                  )}
                </span>
                {c ? (
                  <span className="ordre-joueur">
                    <Photo nhlId={c.joueur_nhl_id} abbrev={c.equipe} numero={c.joueur_numero} taille={32} />
                    <span className="ordre-joueur-nom">
                      <span title={c.joueur_nom}>{nomCourt(c.joueur_nom)}</span>
                      {c.auto && <span className="etiquette etiquette-auto">auto</span>}
                    </span>
                    {jeu && <Provisoire jeu={jeu} nhlId={c.joueur_nhl_id} regles={reglesPointage(pool.pointage)} />}
                  </span>
                ) : (
                  <span className="ordre-attente">{sonTour ? (userId === moi ? 'À toi!' : 'À son tour') : commence ? 'Aucun choix' : 'En attente'}</span>
                )}
              </li>
            )
          })}
        </ol>

        {peutChoisir ? (
          <button type="button" className={`bouton-principal large${monTour && !monChoix ? ' pulse' : ''}`} onClick={() => setSelecteur(true)}>
            {monChoix ? 'Changer de joueur' : 'Choisir mon joueur'}
          </button>
        ) : !commence && ordre.includes(moi) ? (
          <p className="note centre">
            Tu choisis {ordre.indexOf(moi) + 1 === 1 ? '1er' : `${ordre.indexOf(moi) + 1}e`}. On t’avertit quand c’est ton tour.
          </p>
        ) : null}
      </section>

      {donnees.jokers && <CarteJoker key={`j-${match.id}`} match={match} moi={moi} donnees={donnees} commence={commence} recharger={recharger} />}

      {donnees.pronosticsActifs && (
        <PointageDevine
          key={match.id}
          match={match}
          moi={moi}
          membres={membres}
          pronostics={donnees.pronostics}
          faits={donnees.pronosticsFaits}
          commence={commence}
          jeu={jeu}
          recharger={recharger}
          devine={reglesPointage(pool.pointage).devine}
        />
      )}

      <Vestiaire key={`v-${match.id}`} match={match} moi={moi} parId={parId} createurId={pool.createur_id} />

      {aVenir.length > 1 && (
        <section className="bloc">
          <h2>Calendrier</h2>
          <ul className="calendrier">
            {aVenir.map((m) => {
              const pos = (m.ordre_choix || []).indexOf(moi)
              const mien = choix.find((c) => c.match_id === m.id && c.user_id === moi)
              return (
                <li key={m.id}>
                  <button
                    type="button"
                    className={`rangee-match${m.id === match.id ? ' choisi' : ''}`}
                    onClick={() => {
                      setChoisiId(m.id)
                      window.scrollTo({ top: 0, behavior: 'smooth' })
                    }}
                  >
                    <span className="rangee-match-date">
                      <span>{jourCourt(m.date_match)}</span>
                      <span className="discret">{heure(m.date_match)}</span>
                    </span>
                    <span className="rangee-match-equipes">
                      <PastilleEquipe abbrev={m.equipe_vis} taille="petite" />
                      <span className="discret">@</span>
                      <PastilleEquipe abbrev={m.equipe_dom} taille="petite" />
                      {m.numero_serie ? <span className="discret">M{m.numero_serie}</span> : null}
                    </span>
                    <span className="rangee-match-moi">
                      {mien ? mien.joueur_nom : pos >= 0 ? `Tu choisis ${pos === 0 ? '1er' : `${pos + 1}e`}` : ''}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      <SelecteurJoueur
        ouvert={selecteur}
        onFermer={() => setSelecteur(false)}
        match={match}
        pris={Object.fromEntries(
          choixDuMatch.filter((c) => c.user_id !== moi).map((c) => [c.joueur_nhl_id, parId[c.user_id]?.pseudo || 'un autre'])
        )}
        bloques={new Set(bloques.map((b) => Number(b.joueur_nhl_id)))}
        actuel={monChoix?.joueur_nhl_id}
        onChoisir={choisirJoueur}
        titre={`${equipe(match.equipe_vis).nom} @ ${equipe(match.equipe_dom).nom}`}
      />
    </div>
  )
}

// Points du joueur pendant le match, avant le calcul officiel.
function Provisoire({ jeu, nhlId, regles }) {
  const p = pointsProvisoires(jeu, nhlId, regles)
  return (
    <span className={`provisoire${p.points > 0 ? ' marque' : ''}`} title={`${p.buts} but(s), ${p.passes} passe(s) jusqu'ici`}>
      +{pts(p.points)}
    </span>
  )
}

function AvisEliminees({ eliminees, createur, allerA }) {
  if (!eliminees.length) return null
  return (
    <div className="avis">
      <p>
        {eliminees.map((e) => equipe(e).ville).join(' et ')} {eliminees.length > 1 ? 'sont éliminés' : 'est éliminé'}.{' '}
        {createur
          ? `Choisis une équipe encore en vie pour ${eliminees.length > 1 ? 'les' : 'la'} remplacer.`
          : `Le créateur du pool peut ${eliminees.length > 1 ? 'les' : 'la'} remplacer.`}
      </p>
      {createur && (
        <button type="button" className="bouton-secondaire" onClick={() => allerA('pool')}>
          Remplacer
        </button>
      )}
    </div>
  )
}
