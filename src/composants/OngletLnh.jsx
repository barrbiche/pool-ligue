import { useEffect, useState } from 'react'
import { lireFonction } from '../lib/api'
import { PastilleEquipe } from './Pastilles'
import ListeBlesses from './Blesses'

export default function OngletLnh({ pool }) {
  const [vue, setVue] = useState('classement')
  return (
    <div className="lnh">
      <div className="bascule" role="tablist">
        {[
          ['classement', 'Classement'],
          ['meneurs', pool.type === 'series' ? 'Meneurs des séries' : 'Meneurs'],
          ['blesses', 'Blessés'],
        ].map(([id, libelle]) => (
          <button key={id} type="button" role="tab" aria-selected={vue === id} className={vue === id ? 'actif' : ''} onClick={() => setVue(id)}>
            {libelle}
          </button>
        ))}
      </div>
      {vue === 'classement' && <Classement suivies={pool.equipes} />}
      {vue === 'meneurs' && <Meneurs suivies={pool.equipes} type={pool.type} />}
      {vue === 'blesses' && (
        <section className="bloc">
          <h2>Blessés des équipes du pool</h2>
          <ListeBlesses equipes={pool.equipes} />
        </section>
      )}
    </div>
  )
}

function useLecture(chemin) {
  const [etat, setEtat] = useState({ donnees: null, erreur: '' })
  useEffect(() => {
    let actif = true
    lireFonction(chemin)
      .then((d) => actif && setEtat({ donnees: d, erreur: '' }))
      .catch((e) => actif && setEtat({ donnees: null, erreur: e.message }))
    return () => {
      actif = false
    }
  }, [chemin])
  return etat
}

function Classement({ suivies }) {
  const { donnees, erreur } = useLecture('classement-nhl')
  if (erreur) return <p className="erreur">{erreur}</p>
  if (!donnees) return <div className="squelette grand" aria-busy="true" />
  return ['Est', 'Ouest'].map((conf) => (
    <section key={conf} className="bloc">
      <h2>Association de l’{conf}</h2>
      <table className="table-lnh">
        <thead>
          <tr>
            <th scope="col" className="gauche">Équipe</th>
            <th scope="col" title="Matchs joués">MJ</th>
            <th scope="col" title="Victoires">V</th>
            <th scope="col" title="Défaites">D</th>
            <th scope="col" title="Défaites en prolongation">DP</th>
            <th scope="col" title="Points">PTS</th>
          </tr>
        </thead>
        <tbody>
          {donnees.equipes
            .filter((e) => e.conference === conf)
            .map((e) => (
              <tr key={e.abbrev} className={suivies.includes(e.abbrev) ? 'suivie' : ''}>
                <td className="gauche">
                  <span className="cellule-equipe">
                    <span className="rang-lnh">{e.rang_conference}</span>
                    <PastilleEquipe abbrev={e.abbrev} taille="petite" eteinte={e.clinch === 'e'} />
                  </span>
                </td>
                <td>{e.matchs}</td>
                <td>{e.victoires}</td>
                <td>{e.defaites}</td>
                <td>{e.defaites_prol}</td>
                <td className="fort">{e.points}</td>
              </tr>
            ))}
        </tbody>
      </table>
    </section>
  ))
}

function Meneurs({ suivies, type }) {
  const { donnees, erreur } = useLecture(`meneurs-lnh?type=${type}`)
  if (erreur) return <p className="erreur">{erreur}</p>
  if (!donnees) return <div className="squelette grand" aria-busy="true" />
  if (!donnees.joueurs.length) return <p className="note">Pas encore de statistiques pour cette partie de la saison.</p>
  return (
    <table className="table-lnh">
      <thead>
        <tr>
          <th scope="col" className="gauche">Joueur</th>
          <th scope="col" title="Buts">B</th>
          <th scope="col" title="Passes">A</th>
          <th scope="col" title="Points">PTS</th>
        </tr>
      </thead>
      <tbody>
        {donnees.joueurs.map((j, i) => (
          <tr key={j.nhl_id} className={suivies.includes(j.equipe) ? 'suivie' : ''}>
            <td className="gauche">
              <span className="cellule-equipe">
                <span className="rang-lnh">{i + 1}</span>
                <PastilleEquipe abbrev={j.equipe} taille="petite" />
                <span className="nom-lnh">{j.nom}</span>
              </span>
            </td>
            <td>{j.buts}</td>
            <td>{j.passes}</td>
            <td className="fort">{j.points}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
