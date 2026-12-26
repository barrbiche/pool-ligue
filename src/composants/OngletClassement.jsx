import { Compteur, useFlip } from './Effets'
import { PastilleMembre } from './Pastilles'
import { CourbeCourse } from './Graphiques'
import LaUne from './LaUne'
import { BanniereChampion } from './Temple'
import { BoutonPartagerClassement } from './Partage'
import { pts } from '../lib/format'

// Totaux de chaque membre actuel, avec les ex aequo au même rang.
export function calculerClassement({ membres, resultats, matchs }) {
  const finis = matchs.filter((m) => m.statut === 'termine')
  const dernier = finis[finis.length - 1]
  const totaux = Object.fromEntries(
    membres.map((m) => [m.user_id, { ...m, points: 0, buts: 0, passes: 0, chapeaux: 0, exacts: 0, matchs: 0, dernier: null }])
  )
  for (const r of resultats) {
    const t = totaux[r.user_id]
    if (!t) continue // ancien membre
    t.points += r.points
    t.buts += r.buts
    t.passes += r.passes
    t.chapeaux += r.tour_chapeau ? 1 : 0
    t.exacts += r.bonus > 0 ? 1 : 0
    t.matchs += 1
    if (dernier && r.match_id === dernier.id) t.dernier = r.points
  }
  const liste = Object.values(totaux).sort(
    (a, b) => b.points - a.points || b.buts - a.buts || a.pseudo.localeCompare(b.pseudo)
  )
  liste.forEach((t, i) => {
    t.rang = i > 0 && liste[i - 1].points === t.points ? liste[i - 1].rang : i + 1
  })
  return liste
}

export default function OngletClassement({ classement, moi, donnees, voirMembre }) {
  const ref = useFlip(classement.map((c) => c.user_id))
  const nbFinis = donnees.matchs.filter((m) => m.statut === 'termine').length
  const meneur = classement[0]

  if (nbFinis === 0) {
    return (
      <div className="vide">
        <h2>Le classement part au premier match</h2>
        <p>Les points apparaissent ici dès que le premier match du pool est terminé.</p>
      </div>
    )
  }

  return (
    <div className="classement">
      {donnees.pool.statut !== 'actif' && classement[0]?.points > 0 && (
        <div className="champion-pool">
          <BanniereChampion
            pool={donnees.pool}
            champions={classement.filter((c) => c.rang === 1)}
            points={classement[0].points}
            grande
          />
        </div>
      )}
      <LaUne donnees={donnees} />

      <div className="meneur">
        <span className="meneur-led">
          <span className="led-fond" aria-hidden="true">{String(meneur.points).replace(/./g, '8')}</span>
          <span className="led-texte">{pts(meneur.points)}</span>
        </span>
        <span className="meneur-texte">
          <span>{classement.filter((c) => c.rang === 1).map((c) => c.pseudo).join(', ')} en tête</span>
          <span className="discret">après {nbFinis} match{nbFinis > 1 ? 's' : ''}</span>
        </span>
      </div>

      <CourseAuClassement donnees={donnees} classement={classement} />

      <ol className="liste-classement">
        {classement.map((c) => (
          <li key={c.user_id} ref={ref(c.user_id)} className={`${c.rang === 1 ? 'premier' : ''}${c.user_id === moi ? ' moi' : ''}`}>
            <span className="classement-rang">{c.rang}</span>
            <PastilleMembre couleur={c.couleur} pseudo={c.pseudo} taille={32} />
            <button type="button" className="classement-nom lien-membre" onClick={() => voirMembre?.(c.user_id)}>
              <span>{c.pseudo}</span>
              <span className="discret">
                {c.buts} B, {c.passes} A{c.chapeaux ? `, ${c.chapeaux} tour${c.chapeaux > 1 ? 's' : ''} du chapeau` : ''}
                {c.exacts ? `, 🎯 ${c.exacts}` : ''}
              </span>
            </button>
            {c.dernier > 0 && <span className="classement-delta">+{c.dernier}</span>}
            <span className="classement-points">
              <Compteur valeur={c.points} />
              <span className="discret">pts</span>
            </span>
          </li>
        ))}
      </ol>
      <p className="note centre">Touche un nom pour voir la page du membre.</p>
      <div className="actions-partage">
        <BoutonPartagerClassement pool={donnees.pool} classement={classement} moi={moi} />
      </div>
    </div>
  )
}

// La course : les points cumulés de chacun, match après match.
function CourseAuClassement({ donnees, classement }) {
  const finis = donnees.matchs.filter((m) => m.statut === 'termine')
  if (finis.length < 2) return null
  const parMatch = {}
  for (const r of donnees.resultats) (parMatch[r.match_id] ||= {})[r.user_id] = r.points
  const series = classement.slice(0, 8).map((c) => {
    let total = 0
    const valeurs = [0, ...finis.map((m) => (total += parMatch[m.id]?.[c.user_id] || 0))]
    return { cle: c.user_id, libelle: c.pseudo, couleur: c.couleur, valeurs }
  })
  return (
    <section className="bloc course">
      <h2>La course</h2>
      <CourbeCourse series={series} />
      <p className="discret">Points cumulés après chacun des {finis.length} matchs.</p>
    </section>
  )
}
