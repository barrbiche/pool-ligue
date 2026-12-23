import { useEffect, useMemo, useState } from 'react'
import { lireFonction } from '../lib/api'
import { naviguer } from '../lib/routeur'
import { POSITIONS_COURT, deuxDecimales, minutes, plusMoins, pourcentage } from '../lib/format'
import { EQUIPES } from '../../netlify/functions/_equipes.js'
import { LogoEquipe, Photo } from './Pastilles'

// Colonnes du tableau. « cell » = visible aussi sur cellulaire.
const COLONNES = [
  { id: 'mj', court: 'MJ', titre: 'Matchs joués', cell: false },
  { id: 'b', court: 'B', titre: 'Buts', cell: true },
  { id: 'a', court: 'A', titre: 'Passes', cell: true },
  { id: 'pts', court: 'PTS', titre: 'Points', cell: true },
  { id: 'pm', court: '+/-', titre: 'Plus-moins', cell: false, format: plusMoins },
  { id: 'ppb', court: 'BAN', titre: 'Buts en avantage numérique', cell: false },
  { id: 'bdn', court: 'BDN', titre: 'Buts en désavantage numérique', cell: false },
  { id: 'tirs', court: 'T', titre: 'Tirs', cell: false },
  { id: 'pct_tir', court: '%T', titre: 'Pourcentage de tirs', cell: false, format: pourcentage },
  { id: 'tg', court: 'TG', titre: 'Temps de glace moyen', cell: false, format: minutes },
  { id: 'pts_mj', court: 'P/MJ', titre: 'Points par match', cell: false, format: deuxDecimales },
]

const FILTRES_POSITION = [
  { id: 'tous', libelle: 'Tous' },
  { id: 'C', libelle: 'Centres' },
  { id: 'L', libelle: 'Ailiers gauches' },
  { id: 'R', libelle: 'Ailiers droits' },
  { id: 'D', libelle: 'Défenseurs' },
]

const PAR_PAGE = 50

export default function Joueurs() {
  const [type, setType] = useState('saison')
  const [etat, setEtat] = useState({ type: null, joueurs: null, erreur: '' })
  const [recherche, setRecherche] = useState('')
  const [position, setPosition] = useState('tous')
  const [equipe, setEquipe] = useState('')
  const [tri, setTri] = useState('pts')
  const [combien, setCombien] = useState(PAR_PAGE)

  useEffect(() => {
    let actif = true
    lireFonction(`joueurs-lnh?type=${type}`, 30 * 60e3)
      .then((d) => actif && setEtat({ type, joueurs: d.joueurs, erreur: '' }))
      .catch((e) => actif && setEtat({ type, joueurs: null, erreur: e.message }))
    return () => {
      actif = false
    }
  }, [type])

  const liste = useMemo(() => {
    if (etat.type !== type || !etat.joueurs) return null
    const texte = recherche.trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
    return etat.joueurs
      .filter(
        (j) =>
          (position === 'tous' || j.position === position) &&
          (!equipe || j.equipe === equipe) &&
          (!texte || j.nom.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').includes(texte))
      )
      .sort((x, y) => (y[tri] ?? -1) - (x[tri] ?? -1) || y.pts - x.pts || x.nom.localeCompare(y.nom))
  }, [etat, type, recherche, position, equipe, tri])

  // Revenir au début de la liste quand on change un filtre.
  const cleFiltres = `${type}|${recherche}|${position}|${equipe}|${tri}`
  const [derniereCle, setDerniereCle] = useState(cleFiltres)
  if (derniereCle !== cleFiltres) {
    setDerniereCle(cleFiltres)
    setCombien(PAR_PAGE)
  }

  const colTri = COLONNES.find((c) => c.id === tri)

  return (
    <div className="page page-large">
      <main className="contenu">
        <div className="titre-avec-bascule">
          <h1 className="titre-page">Joueurs</h1>
          <div className="bascule petite" role="tablist" aria-label="Partie de la saison">
            {[
              ['saison', 'Saison'],
              ['series', 'Séries'],
            ].map(([id, libelle]) => (
              <button key={id} type="button" role="tab" aria-selected={type === id} className={type === id ? 'actif' : ''} onClick={() => setType(id)}>
                {libelle}
              </button>
            ))}
          </div>
        </div>

        <div className="filtres-joueurs">
          <input
            type="search"
            className="recherche"
            value={recherche}
            onChange={(e) => setRecherche(e.target.value)}
            placeholder="Chercher un joueur"
            aria-label="Chercher un joueur"
          />
          <select value={equipe} onChange={(e) => setEquipe(e.target.value)} aria-label="Équipe">
            <option value="">Toutes les équipes</option>
            {[...EQUIPES]
              .sort((a, b) => a.ville.localeCompare(b.ville))
              .map((e) => (
                <option key={e.abbrev} value={e.abbrev}>
                  {e.ville} {e.nom}
                </option>
              ))}
          </select>
          <select value={tri} onChange={(e) => setTri(e.target.value)} aria-label="Trier par">
            {COLONNES.filter((c) => c.id !== 'mj').map((c) => (
              <option key={c.id} value={c.id}>
                Trier par {c.titre.toLowerCase()}
              </option>
            ))}
          </select>
        </div>
        <div className="filtres">
          {FILTRES_POSITION.map((p) => (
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
        </div>

        {etat.erreur && etat.type === type ? (
          <p className="erreur">{etat.erreur}</p>
        ) : !liste ? (
          <div className="squelette grand" aria-busy="true" />
        ) : liste.length === 0 ? (
          <p className="note">
            {etat.joueurs.length === 0 && type === 'series'
              ? 'Les séries ne sont pas encore commencées.'
              : 'Aucun joueur ne correspond à ta recherche.'}
          </p>
        ) : (
          <>
            <p className="discret compte">
              {liste.length} joueur{liste.length > 1 ? 's' : ''}
            </p>
            <table className="table-joueurs">
              <thead>
                <tr>
                  <th scope="col" className="col-rang">
                    <span className="visuellement-cache">Rang</span>
                  </th>
                  <th scope="col" className="gauche">Joueur</th>
                  {COLONNES.map((c) => (
                    <th
                      key={c.id}
                      scope="col"
                      title={c.titre}
                      className={`${c.cell || c.id === tri ? 'col-cell' : 'col-ordi'}${c.id === tri ? ' trie' : ''}`}
                      aria-sort={c.id === tri ? 'descending' : undefined}
                    >
                      <button type="button" onClick={() => setTri(c.id)}>
                        {c.court}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {liste.slice(0, combien).map((j, i) => (
                  <tr key={j.id} onClick={() => naviguer(`/joueur/${j.id}`)}>
                    <td className="col-rang">{i + 1}</td>
                    <td className="gauche">
                      <a
                        className="nom-joueur"
                        href={`/joueur/${j.id}`}
                        onClick={(e) => {
                          e.preventDefault()
                          e.stopPropagation()
                          naviguer(`/joueur/${j.id}`)
                        }}
                      >
                        <Photo nhlId={j.id} photo={j.photo} abbrev={j.equipe} taille={34} />
                        <span className="nom-joueur-texte">
                          <span>{j.nom}</span>
                          <span className="discret nom-joueur-detail">
                            <LogoEquipe abbrev={j.equipe} taille={16} /> {j.equipe}, {POSITIONS_COURT[j.position] || j.position}
                          </span>
                        </span>
                      </a>
                    </td>
                    {COLONNES.map((c) => (
                      <td key={c.id} className={`${c.cell || c.id === tri ? 'col-cell' : 'col-ordi'}${c.id === tri ? ' trie' : ''}`}>
                        {c.format ? c.format(j[c.id]) : j[c.id]}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            {liste.length > combien && (
              <button type="button" className="bouton-secondaire large" onClick={() => setCombien((n) => n + PAR_PAGE)}>
                Voir {Math.min(PAR_PAGE, liste.length - combien)} joueurs de plus
              </button>
            )}
            <p className="note">Trié par {colTri?.titre.toLowerCase()}. Touche un joueur pour voir sa fiche.</p>
          </>
        )}
      </main>
    </div>
  )
}
