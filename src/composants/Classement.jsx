import { useEffect, useState } from 'react'
import { lireFonction } from '../lib/api'
import { equipe } from '../../netlify/functions/_equipes.js'
import { plusMoins } from '../lib/format'
import { LogoEquipe } from './Pastilles'

const VUES = [
  { id: 'division', libelle: 'Divisions' },
  { id: 'conference', libelle: 'Associations' },
  { id: 'ligue', libelle: 'Ligue' },
]
const GROUPES = {
  division: ['Atlantique', 'Métropolitaine', 'Centrale', 'Pacifique'],
  conference: ['Est', 'Ouest'],
  ligue: ['LNH'],
}
const CLINCH = {
  x: 'Qualifié pour les séries',
  y: 'Champion de division',
  z: 'Champion d’association',
  p: 'Trophée des Présidents',
  e: 'Éliminé',
}

export default function Classement() {
  const [vue, setVue] = useState('division')
  const [etat, setEtat] = useState({ donnees: null, erreur: '' })

  useEffect(() => {
    lireFonction('classement-nhl', 15 * 60e3)
      .then((d) => setEtat({ donnees: d, erreur: '' }))
      .catch((e) => setEtat({ donnees: null, erreur: e.message }))
  }, [])

  const titre = (g) => (vue === 'division' ? `Division ${g}` : vue === 'conference' ? `Association de l’${g}` : 'Toute la ligue')
  const membres = (g) => {
    const liste = etat.donnees.equipes.filter((e) => vue === 'ligue' || e[vue] === g)
    return liste.sort((a, b) => b.points - a.points || a.matchs - b.matchs || b.victoires - a.victoires)
  }

  return (
    <div className="page page-large">
      <main className="contenu">
        <div className="titre-avec-bascule">
          <h1 className="titre-page">Classement</h1>
          <div className="bascule petite" role="tablist">
            {VUES.map((v) => (
              <button key={v.id} type="button" role="tab" aria-selected={vue === v.id} className={vue === v.id ? 'actif' : ''} onClick={() => setVue(v.id)}>
                {v.libelle}
              </button>
            ))}
          </div>
        </div>

        {etat.erreur ? (
          <p className="erreur">{etat.erreur}</p>
        ) : !etat.donnees ? (
          <div className="squelette grand" />
        ) : (
          <div className={`grille-classement vue-${vue}`}>
            {GROUPES[vue].map((g) => (
              <section key={g} className="panneau">
                <h2>{titre(g)}</h2>
                <table className="table-lnh table-classement">
                  <thead>
                    <tr>
                      <th scope="col" className="gauche">Équipe</th>
                      <th scope="col" title="Matchs joués">MJ</th>
                      <th scope="col" title="Victoires">V</th>
                      <th scope="col" title="Défaites">D</th>
                      <th scope="col" title="Défaites en prolongation ou en tirs de barrage">DP</th>
                      <th scope="col" title="Points">PTS</th>
                      <th scope="col" title="Différentiel de buts" className="col-ordi">DIFF</th>
                      <th scope="col" title="Séquence" className="col-ordi">SÉQ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {membres(g).map((e, i) => (
                      <tr key={e.abbrev} className={e.clinch === 'e' ? 'eliminee' : ''}>
                        <td className="gauche">
                          <span className="cellule-equipe">
                            <span className="rang-lnh">{i + 1}</span>
                            <LogoEquipe abbrev={e.abbrev} taille={34} />
                            <span className="nom-classement">
                              <span className="nom-court">{e.abbrev}</span>
                              <span className="nom-long">{equipe(e.abbrev).nom}</span>
                            </span>
                            {e.clinch && (
                              <span className="etiquette" title={CLINCH[e.clinch] || ''}>
                                {e.clinch}
                              </span>
                            )}
                          </span>
                        </td>
                        <td>{e.matchs}</td>
                        <td>{e.victoires}</td>
                        <td>{e.defaites}</td>
                        <td>{e.defaites_prol}</td>
                        <td className="fort">{e.points}</td>
                        <td className="col-ordi">{plusMoins(e.differentiel)}</td>
                        <td className="col-ordi">{e.sequence}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            ))}
          </div>
        )}
        <p className="note">
          x : qualifié, y : champion de division, z : champion d’association, p : meilleur dossier de la ligue, e : éliminé.
        </p>
      </main>
    </div>
  )
}
