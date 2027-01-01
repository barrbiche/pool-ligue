import { useState } from 'react'
import { naviguer } from '../lib/routeur'
import { NOM_SITE } from '../lib/marque'
import { rangFr, libelleType } from '../lib/format'
import { useResumePools } from '../lib/resumePools'
import { useScoresDuJour } from '../lib/scoresDuJour'
import { equipe, couleurSurFonce } from '../../netlify/lib/equipes.js'
import { PastilleEquipe } from './Pastilles'
import StatutPool, { estAMonTour } from './StatutPool'
import Temple from './Temple'

// Tes pools, en simple : ceux où c'est à toi de choisir d'abord, puis les
// autres pools actifs, créer ou rejoindre, et les pools terminés en bas.
export default function MesPools({ profil, moi }) {
  const { pools, erreur: erreurChargement } = useResumePools(moi)
  const scores = useScoresDuJour()
  const [erreur, setErreur] = useState('')
  const [code, setCode] = useState('')

  function rejoindre(e) {
    e.preventDefault()
    const propre = code.trim().toUpperCase()
    if (/^[A-Z0-9]{6}$/.test(propre)) naviguer(`/rejoindre/${propre}`)
    else setErreur('Le code d’invitation a 6 caractères (lettres et chiffres).')
  }

  const actifs = (pools || [])
    .filter((p) => p.statut === 'actif')
    .map((p) => ({ ...p, aMonTour: estAMonTour(p, moi) }))
    .sort((a, b) => Number(b.aMonTour) - Number(a.aMonTour))
  const termines = (pools || []).filter((p) => p.statut !== 'actif')
  const tours = actifs.filter((p) => p.aMonTour).length
  const matchs = scores.donnees?.matchs || []

  return (
    <div className="page page-large">
      <header className="entete entete-cell">
        <span className="marque">{NOM_SITE}</span>
      </header>

      <main className="contenu">
        <header className="mes-pools-entete">
          <p className="discret ce-soir-date">Salut {profil.pseudo}</p>
          <h1 className="titre-page">Tes pools</h1>
        </header>

        {tours > 0 && (
          <p className="a-ton-tour">
            <span className="point-direct" aria-hidden="true" />
            À toi de choisir ton joueur dans {tours === 1 ? 'un pool' : `${tours} pools`}
          </p>
        )}

        {pools === null ? (
          <div className="grille-pools">
            {[0, 1].map((i) => (
              <div key={i} className="squelette carte-pool-squelette" />
            ))}
          </div>
        ) : (
          <>
            {actifs.length > 0 && (
              <ul className="grille-pools">
                {actifs.map((p) => (
                  <li key={p.id}>
                    <CartePool pool={p} moi={moi} matchsDuJour={matchs} />
                  </li>
                ))}
              </ul>
            )}

            <section className="nouveau-pool">
              <h2>{actifs.length ? 'Un autre pool?' : 'Ton premier pool'}</h2>
              <div className="nouveau-pool-actions">
                <button type="button" className="bouton-principal" onClick={() => naviguer('/creer')}>
                  Créer un pool
                </button>
                <form className="saisie-code" onSubmit={rejoindre}>
                  <input
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="Code d’invitation"
                    maxLength={6}
                    autoCapitalize="characters"
                    autoCorrect="off"
                    spellCheck={false}
                    aria-label="Code d'invitation"
                  />
                  <button type="submit" className="bouton-secondaire">
                    Rejoindre
                  </button>
                </form>
              </div>
              <p className="note saisie-code-aide">
                Un ami t’a invité? Ouvre le lien qu’il t’a envoyé, ou entre ici le code de 6 caractères qu’il t’a donné.
              </p>
              {(erreur || erreurChargement) && (
                <p className="erreur" role="alert">
                  {erreur || 'Impossible de charger tes pools. Recharge la page.'}
                </p>
              )}
            </section>

            {termines.length > 0 && (
              <section className="pools-termines">
                <h2>Pools terminés</h2>
                <ul className="grille-pools">
                  {termines.map((p) => (
                    <li key={p.id}>
                      <CartePool pool={p} moi={moi} matchsDuJour={matchs} />
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <Temple pools={pools} />
          </>
        )}
      </main>
    </div>
  )
}

function CartePool({ pool, moi, matchsDuJour }) {
  const couleur = couleurSurFonce(equipe(pool.equipes[0]).couleur)
  const termine = pool.statut !== 'actif'
  const detail =
    pool.retard > 0 ? `${pool.retard} pts derrière le 1er` : pool.nb > 1 && pool.mesPoints > 0 ? 'en tête' : ''
  return (
    <button
      type="button"
      className={`carte-pool${pool.aMonTour ? ' a-mon-tour' : ''}${termine ? ' terminee' : ''}`}
      style={{ '--club1': couleur }}
      onClick={() => naviguer(`/pool/${pool.id}`)}
    >
      <span className="carte-pool-haut">
        <span className="carte-pool-nom">{pool.nom}</span>
        <span className={`etiquette etiquette-${pool.type}`}>{libelleType(pool.type)}</span>
      </span>

      <span className="carte-pool-rang">
        <b>{rangFr(pool.rang)}</b>
        <span className="discret">
          sur {pool.nb}, {pool.mesPoints} pts{detail ? `, ${detail}` : ''}
        </span>
      </span>

      <span className="carte-pool-equipes">
        {pool.equipes.map((e) => (
          <PastilleEquipe key={e} abbrev={e} taille="petite" />
        ))}
      </span>

      {!termine && (
        <span className="carte-pool-bas">
          <StatutPool pool={pool} moi={moi} matchsDuJour={matchsDuJour} />
        </span>
      )}
    </button>
  )
}
