import { useMemo } from 'react'
import { naviguer } from '../lib/routeur'
import { statsPool } from '../lib/statsPool'
import { PastilleMembre, Photo } from './Pastilles'
import { pts } from '../lib/format'

const COULEUR_EX_AEQUO = '#4a5a75'
const decimal = new Intl.NumberFormat('fr-CA', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

export default function OngletStats({ donnees, moi, voirMembre }) {
  const s = useMemo(() => statsPool(donnees), [donnees])

  if (!s.nbFinis) {
    return (
      <div className="vide">
        <h2>Les trophées arrivent au premier match</h2>
        <p>Buts, passes, pointages devinés, joueurs favoris : tout se remplit dès que le premier match du pool est terminé.</p>
      </div>
    )
  }

  const feuille = [...s.parMembre].sort((a, b) => b.points - a.points || b.buts - a.buts)
  const fetiches = s.parMembre
    .filter((m) => m.favori)
    .sort((a, b) => (b.user_id === moi) - (a.user_id === moi) || b.favori.fois - a.favori.fois)

  return (
    <div className="stats-pool">
      <section className="voute" aria-labelledby="titre-trophees">
        <div className="voute-entete">
          <h2 id="titre-trophees">Les trophées</h2>
          <span className="discret">Après {s.nbFinis} match{s.nbFinis > 1 ? 's' : ''}</span>
        </div>
        <ul className="bannieres">
          {s.trophees.map((t, i) => {
            const seul = t.gagnants.length === 1
            const miens = t.gagnants.some((g) => g.user_id === moi)
            return (
              <li
                key={t.cle}
                className={`banniere${miens ? ' mienne' : ''}`}
                style={{ '--couleur': seul ? t.gagnants[0].couleur : COULEUR_EX_AEQUO, '--i': i }}
              >
                <div className="banniere-tissu">
                  <span className="banniere-icone" aria-hidden="true">
                    {t.icone}
                  </span>
                  <span className="banniere-titre">{t.titre}</span>
                  <span className={`banniere-gagnant${t.gagnants.length > 2 ? ' plusieurs' : ''}`}>
                    {listeNoms(t.gagnants.map((g) => g.pseudo))}
                  </span>
                  <span className="banniere-detail">{t.detail}</span>
                </div>
              </li>
            )
          })}
        </ul>
      </section>

      {fetiches.length > 0 && (
        <section className="bloc">
          <h2>Joueurs fétiches</h2>
          <ul className="fetiches">
            {fetiches.map((m) => (
              <li key={m.user_id} className={m.user_id === moi ? 'moi' : ''}>
                <button type="button" className="fetiche-membre lien-membre" onClick={() => voirMembre?.(m.user_id)}>
                  <PastilleMembre couleur={m.couleur} pseudo={m.pseudo} taille={24} />
                  <span>{m.user_id === moi ? 'Toi' : m.pseudo}</span>
                </button>
                <span className="fetiche-joueur">
                  <Photo nhlId={m.favori.nhl_id} taille={44} />
                  <span className="fetiche-nom">
                    <LienJoueur id={m.favori.nhl_id} nom={m.favori.nom} />
                    <span className="discret">
                      {pts(m.favori.points)} pt{m.favori.points > 1 ? 's' : ''} avec lui
                    </span>
                  </span>
                </span>
                <span className="fetiche-fois">
                  <b>{m.favori.fois}</b>
                  <span className="discret">fois</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="duo-listes">
        <section className="bloc">
          <h2>Les plus choisis</h2>
          <ol className="palmares">
            {s.plusChoisis.map((j, i) => (
              <li key={j.nhl_id}>
                <span className="palmares-rang">{i + 1}</span>
                <Photo nhlId={j.nhl_id} taille={36} />
                <LienJoueur id={j.nhl_id} nom={j.nom} />
                <span className="palmares-valeur">
                  <b>{j.fois}</b> fois
                </span>
              </li>
            ))}
          </ol>
        </section>
        <section className="bloc">
          <h2>Les meilleurs choix</h2>
          <ol className="palmares">
            {s.meilleursChoix.map((j, i) => (
              <li key={j.nhl_id}>
                <span className="palmares-rang">{i + 1}</span>
                <Photo nhlId={j.nhl_id} taille={36} />
                <span className="palmares-nom">
                  <LienJoueur id={j.nhl_id} nom={j.nom} />
                  <span className="discret">
                    {j.buts} B, {j.passes} A en {j.fois} match{j.fois > 1 ? 's' : ''}
                  </span>
                </span>
                <span className="palmares-valeur">
                  <b>{pts(j.points)}</b> pts
                </span>
              </li>
            ))}
          </ol>
        </section>
      </div>

      <section className="bloc">
        <div className="bloc-entete">
          <h2>Feuille de stats</h2>
          <span className="discret">Points des joueurs choisis</span>
        </div>
        <div className="defile-x">
          <table className="feuille-stats">
            <thead>
              <tr>
                <th scope="col">Membre</th>
                <th scope="col" title="Matchs joués">
                  MJ
                </th>
                <th scope="col" title="Buts">
                  B
                </th>
                <th scope="col" title="Passes">
                  A
                </th>
                <th scope="col" title="Buts en avantage numérique">
                  AN
                </th>
                <th scope="col" title="Buts en désavantage numérique">
                  DN
                </th>
                <th scope="col" title="Tours du chapeau">
                  TC
                </th>
                <th scope="col" title="Pointages devinés exacts, sur le nombre d’essais">
                  🎯
                </th>
                <th scope="col" title="Points par match">
                  Moy.
                </th>
                <th scope="col">Pts</th>
              </tr>
            </thead>
            <tbody>
              {feuille.map((m) => (
                <tr key={m.user_id} className={m.user_id === moi ? 'moi' : ''}>
                  <th scope="row">
                    <button type="button" className="feuille-membre lien-membre" onClick={() => voirMembre?.(m.user_id)}>
                      <PastilleMembre couleur={m.couleur} pseudo={m.pseudo} taille={22} />
                      {m.pseudo}
                    </button>
                  </th>
                  <td>{m.matchs}</td>
                  <td>{m.buts}</td>
                  <td>{m.passes}</td>
                  <td>{m.butsAn}</td>
                  <td>{m.butsDn}</td>
                  <td>{m.chapeaux}</td>
                  <td>{m.faits ? `${m.exacts}/${m.faits}` : '–'}</td>
                  <td>{decimal.format(m.moyenne)}</td>
                  <td className="feuille-points">{pts(m.points)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="discret">🎯 : pointages exacts sur le nombre de pointages devinés. Les points comprennent le bonus du pointage deviné.</p>
      </section>
    </div>
  )
}

// « Mike », « Mike et Eric », « Mike, Eric et Marco »
function listeNoms(noms) {
  return noms.length < 2 ? noms[0] : `${noms.slice(0, -1).join(', ')} et ${noms[noms.length - 1]}`
}

function LienJoueur({ id, nom }) {
  return (
    <a
      className="lien-joueur"
      href={`/joueur/${id}`}
      onClick={(e) => {
        e.preventDefault()
        naviguer(`/joueur/${id}`)
      }}
    >
      {nom}
    </a>
  )
}
