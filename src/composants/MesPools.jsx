import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { naviguer } from '../lib/routeur'
import { NOM_SITE } from '../lib/marque'
import { rangFr } from '../lib/format'
import { useResumePools } from '../lib/resumePools'
import { useScoresDuJour } from '../lib/scoresDuJour'
import { equipe, couleurSurFonce } from '../../netlify/functions/_equipes.js'
import { LogoFiligrane, PastilleEquipe, PastilleMembre } from './Pastilles'
import StatutPool from './StatutPool'
import Temple from './Temple'
import BoutonNotifications from './BoutonNotifications'

const MAX_PASTILLES = 8

// Est-ce mon tour de choisir dans le prochain match de ce pool?
function aMonTour(pool, moi) {
  const m = pool.prochain
  if (!m || new Date(m.date_match) <= new Date()) return false
  const ont = new Set(pool.choixMatch.map((c) => c.user_id))
  if (ont.has(moi)) return false
  return (m.ordre_choix || []).find((u) => !ont.has(u)) === moi
}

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

  const actifs = (pools || []).filter((p) => p.statut === 'actif')
  const tours = actifs.filter((p) => aMonTour(p, moi)).length
  const enTete = actifs.filter((p) => p.rang === 1 && p.nb > 1).length

  return (
    <div className="page page-large">
      <header className="entete entete-cell">
        <span className="marque">{NOM_SITE}</span>
        <div className="entete-actions">
          <BoutonNotifications compact />
          <button type="button" className="bouton-fantome" onClick={() => supabase.auth.signOut()}>
            Déconnexion
          </button>
        </div>
      </header>

      <main className="contenu">
        <header className="mes-pools-entete">
          <div>
            <p className="discret ce-soir-date">Salut {profil.pseudo}</p>
            <h1 className="titre-page">Tes pools</h1>
          </div>
          {actifs.length > 0 && (
            <div className="compteurs">
              <Compteur valeur={actifs.length} texte={actifs.length > 1 ? 'pools actifs' : 'pool actif'} />
              {enTete > 0 && <Compteur valeur={enTete} texte="en tête" />}
              <Compteur valeur={tours} texte="à toi de choisir" chaud={tours > 0} />
            </div>
          )}
        </header>

        {pools === null ? (
          <div className="grille-pools">
            {[0, 1].map((i) => (
              <div key={i} className="squelette carte-pool-squelette" />
            ))}
          </div>
        ) : (
          <ul className="grille-pools">
            {pools.map((p, i) => (
              <li key={p.id} className="apparait" style={{ '--i': i }}>
                <CartePool pool={p} moi={moi} matchsDuJour={scores.donnees?.matchs || []} />
              </li>
            ))}
            <li className="apparait" style={{ '--i': pools.length }}>
              <div className="carte-pool nouveau-pool">
                <span className="rondelle" aria-hidden="true" />
                <h2>{pools.length ? 'Un autre pool?' : 'Ton premier pool'}</h2>
                <p className="discret">Crée le tien et invite ta gang, ou entre le code qu’on t’a envoyé.</p>
                <button type="button" className="bouton-principal large" onClick={() => naviguer('/creer')}>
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
                {(erreur || erreurChargement) && (
                  <p className="erreur" role="alert">
                    {erreur || 'Impossible de charger tes pools. Recharge la page.'}
                  </p>
                )}
              </div>
            </li>
          </ul>
        )}
        {pools !== null && <Temple pools={pools} />}
      </main>
    </div>
  )
}

function Compteur({ valeur, texte, chaud = false }) {
  return (
    <div className={`compteur${chaud ? ' chaud' : ''}`}>
      <span className="led">
        <span className="led-fond" aria-hidden="true">
          88
        </span>
        <span className="led-texte">{String(valeur).padStart(2, '0')}</span>
      </span>
      <span className="compteur-texte">{texte}</span>
    </div>
  )
}

function CartePool({ pool, moi, matchsDuJour }) {
  const couleurs = pool.equipes.map((e) => couleurSurFonce(equipe(e).couleur))
  const termine = pool.statut !== 'actif'
  const tour = aMonTour(pool, moi)
  return (
    <button
      type="button"
      className={`carte-pool${tour ? ' a-mon-tour' : ''}${termine ? ' terminee' : ''}`}
      style={{ '--club1': couleurs[0], '--club2': couleurs[1] || couleurs[0] }}
      onClick={() => naviguer(`/pool/${pool.id}`)}
    >
      <span className="carte-pool-filigranes" aria-hidden="true">
        {pool.equipes.slice(0, 3).map((e) => (
          <LogoFiligrane key={e} abbrev={e} />
        ))}
      </span>

      <span className="carte-pool-haut">
        <span className="carte-pool-nom">{pool.nom}</span>
        <span className={`etiquette etiquette-${pool.type}`}>{pool.type === 'series' ? 'Séries' : 'Saison'}</span>
      </span>

      <span className="carte-pool-rang">
        <span className="led">
          <span className="led-fond" aria-hidden="true">
            88
          </span>
          <span className="led-texte">{String(pool.rang).padStart(2, '0')}</span>
        </span>
        <span className="carte-pool-rang-texte">
          <b>
            {rangFr(pool.rang)} sur {pool.nb}
          </b>
          <span className="discret">
            {pool.mesPoints} pts
            {pool.retard > 0 ? `, ${pool.retard} derrière le 1er` : pool.nb > 1 && pool.mesPoints > 0 ? ', en tête' : ''}
          </span>
        </span>
      </span>

      <span className="carte-pool-milieu">
        <span className="carte-pool-membres">
          {pool.membres.slice(0, MAX_PASTILLES).map((m) => (
            <PastilleMembre key={m.user_id} couleur={m.couleur} pseudo={m.pseudo} taille={26} />
          ))}
          {pool.nb > MAX_PASTILLES && <span className="plus-membres">+{pool.nb - MAX_PASTILLES}</span>}
        </span>
        <span className="carte-pool-equipes">
          {pool.equipes.map((e) => (
            <PastilleEquipe key={e} abbrev={e} taille="petite" />
          ))}
        </span>
      </span>

      <span className="carte-pool-bas">
        {termine ? <span className="discret">Pool terminé</span> : <StatutPool pool={pool} moi={moi} matchsDuJour={matchsDuJour} />}
      </span>
    </button>
  )
}
