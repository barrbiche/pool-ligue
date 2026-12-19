import { useEffect, useMemo, useState } from 'react'
import { lireFonction } from '../lib/api'
import { equipe as infoEquipe } from '../../netlify/functions/_equipes.js'
import { Feuille } from './Effets'
import { PastilleEquipe, Photo } from './Pastilles'
import FicheJoueur from './FicheJoueur'
import { etatForme, texteBlessure, texteForme, trouverBlessure } from '../lib/joueursInfos'
import { useBlessures, useForme } from '../lib/useJoueursInfos'

const POSITIONS = [
  { id: 'tous', libelle: 'Tous' },
  { id: 'att', libelle: 'Attaquants', codes: ['C', 'L', 'R'] },
  { id: 'def', libelle: 'Défenseurs', codes: ['D'] },
]
const NOM_POSITION = { C: 'Centre', L: 'Ailier gauche', R: 'Ailier droit', D: 'Défenseur' }

// Feuille de sélection : alignement des équipes suivies du match, joueurs
// déjà pris ou bloqués grisés. On touche un joueur, puis on confirme.
export default function SelecteurJoueur({ ouvert, onFermer, match, pris, bloques, actuel, onChoisir, titre, libelleBouton }) {
  const [alignements, setAlignements] = useState({})
  const [erreur, setErreur] = useState('')
  const [equipeVue, setEquipeVue] = useState(match.equipes_choix[0])
  const [position, setPosition] = useState('tous')
  const [recherche, setRecherche] = useState('')
  const [selection, setSelection] = useState(null)
  const [ficheDe, setFicheDe] = useState(null)
  const [envoi, setEnvoi] = useState(false)
  const blessures = useBlessures(ouvert)
  const forme = useForme(match.equipes_choix, ouvert)
  const blessureDe = (j) => trouverBlessure(blessures, j.nom, j.equipe)

  const cleEquipes = match.equipes_choix.join(',')
  useEffect(() => {
    if (!ouvert) return
    setSelection(null)
    setFicheDe(null)
    setEquipeVue(cleEquipes.split(',')[0])
    let actif = true
    Promise.all(
      cleEquipes.split(',').map((e) =>
        lireFonction(`roster?equipe=${e}`).then((r) => [e, r.joueurs]).catch((err) => {
          if (actif) setErreur(err.message)
          return [e, null]
        })
      )
    ).then((paires) => actif && setAlignements(Object.fromEntries(paires)))
    return () => {
      actif = false
    }
  }, [ouvert, cleEquipes])

  const liste = useMemo(() => {
    const filtre = POSITIONS.find((p) => p.id === position)
    const texte = recherche.trim().toLowerCase()
    // Les blessés à la fin de la liste (toujours choisissables)
    return (alignements[equipeVue] || [])
      .filter((j) => (!filtre.codes || filtre.codes.includes(j.position)) && (!texte || j.nom.toLowerCase().includes(texte)))
      .map((j, i) => ({ j, i, blesse: !!trouverBlessure(blessures, j.nom, j.equipe) }))
      .sort((x, y) => x.blesse - y.blesse || x.i - y.i)
      .map((x) => x.j)
  }, [alignements, equipeVue, position, recherche, blessures])

  async function confirmer() {
    if (!selection) return
    setEnvoi(true)
    await onChoisir(selection)
    setEnvoi(false)
  }

  const indisponible = (j) => !!pris[j.nhl_id] || bloques.has(j.nhl_id)

  // Fiche d'un joueur ouverte depuis la liste
  if (ouvert && ficheDe) {
    return (
      <Feuille ouverte={ouvert} onFermer={onFermer} titre={titre}>
        <button type="button" className="bouton-fantome retour-liste" onClick={() => setFicheDe(null)}>
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
          Retour à la liste
        </button>
        <FicheJoueur id={ficheDe.nhl_id} compact />
        <div className="feuille-pied">
          <button
            type="button"
            className="bouton-principal large"
            disabled={indisponible(ficheDe) || envoi}
            onClick={async () => {
              setEnvoi(true)
              await onChoisir(ficheDe)
              setEnvoi(false)
            }}
          >
            {indisponible(ficheDe) ? 'Pas disponible pour ce match' : `${libelleBouton || 'Choisir'} ${ficheDe.nom}`}
          </button>
        </div>
      </Feuille>
    )
  }

  return (
    <Feuille ouverte={ouvert} onFermer={onFermer} titre={titre}>
      {match.equipes_choix.length > 1 && (
        <div className="bascule" role="tablist">
          {match.equipes_choix.map((e) => (
            <button
              key={e}
              type="button"
              role="tab"
              aria-selected={equipeVue === e}
              className={equipeVue === e ? 'actif' : ''}
              onClick={() => setEquipeVue(e)}
            >
              <PastilleEquipe abbrev={e} taille="petite" /> {infoEquipe(e).nom}
            </button>
          ))}
        </div>
      )}
      <div className="filtres">
        {POSITIONS.map((p) => (
          <button
            key={p.id}
            type="button"
            className={`puce${position === p.id ? ' active' : ''}`}
            aria-pressed={position === p.id}
            onClick={() => setPosition(p.id)}
          >
            {p.libelle}
          </button>
        ))}
        <input
          className="recherche"
          type="search"
          value={recherche}
          onChange={(e) => setRecherche(e.target.value)}
          placeholder="Chercher un joueur"
          aria-label="Chercher un joueur"
        />
      </div>

      {alignements[equipeVue] === undefined ? (
        <div className="squelette" aria-busy="true" />
      ) : alignements[equipeVue] === null ? (
        <p className="erreur">{erreur || 'L’alignement ne charge pas. Réessaie dans une minute.'}</p>
      ) : (
        <ul className="liste-joueurs">
          {liste.map((j) => {
            const parQui = pris[j.nhl_id]
            const bloque = bloques.has(j.nhl_id)
            const estActuel = j.nhl_id === Number(actuel)
            const estChoisi = selection?.nhl_id === j.nhl_id
            return (
              <li key={j.nhl_id} className="ligne-joueur">
                <button
                  type="button"
                  className={`rangee-joueur${estChoisi ? ' selection' : ''}${estActuel ? ' actuel' : ''}`}
                  disabled={indisponible(j)}
                  aria-pressed={estChoisi}
                  onClick={() => setSelection(j)}
                >
                  <Photo nhlId={j.nhl_id} abbrev={j.equipe} numero={j.numero} taille={42} />
                  <span className="rangee-joueur-nom">
                    <span>
                      {j.nom}
                      {etatForme(forme?.[j.nhl_id]) === 'chaud' && (
                        <span className="forme-icone" title={`En feu : ${texteForme(forme[j.nhl_id])}`}>
                          {' '}
                          🔥
                        </span>
                      )}
                      {etatForme(forme?.[j.nhl_id]) === 'froid' && (
                        <span className="forme-icone" title={`En panne : ${texteForme(forme[j.nhl_id])}`}>
                          {' '}
                          🧊
                        </span>
                      )}
                    </span>
                    <span className="rangee-joueur-sous">
                      <span className="discret">{NOM_POSITION[j.position] || j.position}</span>
                      {blessureDe(j) ? (
                        <span className="badge-blesse" title={texteBlessure(blessureDe(j))}>
                          {blessureDe(j).statut}
                        </span>
                      ) : (
                        <BarresForme f={forme?.[j.nhl_id]} />
                      )}
                    </span>
                  </span>
                  <span className="rangee-joueur-stats">
                    {indisponible(j) ? (
                      <span className="etiquette">{bloque ? 'Bloqué' : `Pris par ${parQui}`}</span>
                    ) : estActuel ? (
                      <span className="etiquette etiquette-actuel">Ton choix</span>
                    ) : (
                      <>
                        <span className="stat-points">{j.points}</span>
                        <span className="discret">
                          {j.buts} B, {j.passes} A
                        </span>
                      </>
                    )}
                  </span>
                </button>
                <button
                  type="button"
                  className="bouton-fiche"
                  onClick={() => setFicheDe(j)}
                  aria-label={`Fiche de ${j.nom}`}
                  title="Voir sa fiche"
                >
                  <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                  </svg>
                </button>
              </li>
            )
          })}
          {liste.length === 0 && <li className="note centre">Aucun joueur ne correspond.</li>}
        </ul>
      )}

      <div className="feuille-pied">
        {selection && blessureDe(selection) && (
          <p className="avertissement-blesse" role="status">
            Attention : {selection.nom}, {texteBlessure(blessureDe(selection)).toLowerCase()}. Source non officielle.
          </p>
        )}
        <button type="button" className="bouton-principal large" disabled={!selection || envoi} onClick={confirmer}>
          {envoi ? 'Un instant…' : selection ? `${libelleBouton || 'Choisir'} ${selection.nom}` : 'Touche un joueur'}
        </button>
      </div>
    </Feuille>
  )
}

// Les points du joueur dans les 5 derniers matchs de son équipe, une barre
// par match (vide s'il n'a pas joué).
function BarresForme({ f }) {
  if (!f || !f.mj) return null
  return (
    <span className="barres-forme" title={`5 derniers matchs : ${texteForme(f)}`} aria-label={`5 derniers matchs : ${texteForme(f)}`}>
      {f.parMatch.map((p, i) => (
        <span key={i} className={p === null ? 'absent' : p > 0 ? 'point' : 'zero'} style={{ '--h': Math.min(p || 0, 3) }} />
      ))}
    </span>
  )
}
