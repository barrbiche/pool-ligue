import { useMemo } from 'react'
import { naviguer } from '../lib/routeur'
import { pointsDuJoueur, statsPool } from '../lib/statsPool'
import { badgesMembre } from '../lib/badges'
import { jourCourt } from '../lib/temps'
import { rangFr, pts } from '../lib/format'
import { CourbeCourse } from './Graphiques'
import { PastilleMembre, Photo } from './Pastilles'

const decimal = new Intl.NumberFormat('fr-CA', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

// La page d'un membre du pool : ses stats, ses trophées, ses joueurs, sa
// course et tous ses choix.
export default function PageMembre({ donnees, classement, membre: uid, moi, onRetour }) {
  const stats = useMemo(() => statsPool(donnees), [donnees])
  const s = stats.parMembre.find((m) => m.user_id === uid)
  const place = classement.find((c) => c.user_id === uid)
  const finis = donnees.matchs.filter((m) => m.statut === 'termine')

  const choix = useMemo(() => {
    const parMatch = Object.fromEntries(donnees.matchs.map((m) => [m.id, m]))
    return donnees.resultats
      .filter((r) => r.user_id === uid && parMatch[r.match_id]?.statut === 'termine')
      .map((r) => ({ ...r, match: parMatch[r.match_id] }))
      .sort((a, b) => new Date(b.match.date_match) - new Date(a.match.date_match))
  }, [donnees, uid])

  const joueurs = useMemo(() => {
    const p = {}
    for (const r of choix) {
      const j = (p[r.joueur_nhl_id] ||= { nhl_id: r.joueur_nhl_id, nom: r.joueur_nom, fois: 0, points: 0 })
      j.fois += 1
      j.points += pointsDuJoueur(r)
    }
    return Object.values(p).sort((a, b) => b.fois - a.fois || b.points - a.points).slice(0, 5)
  }, [choix])

  if (!s) {
    return (
      <div className="vide">
        <h2>Ce membre n’est plus dans le pool</h2>
        <button type="button" className="bouton-secondaire" onClick={onRetour}>
          Retour
        </button>
      </div>
    )
  }

  const trophees = stats.trophees.filter((t) => t.gagnants.some((g) => g.user_id === uid))
  // Les badges gagnés d'abord
  const badges = badgesMembre(s, { rang: place?.rang }).sort((a, b) => b.gagne - a.gagne)
  const meneur = classement[0]
  const courbe = (() => {
    if (finis.length < 2) return null
    const parMatch = {}
    for (const r of donnees.resultats) (parMatch[r.match_id] ||= {})[r.user_id] = r.points
    const serie = (c) => {
      let total = 0
      return { cle: c.user_id, libelle: c.pseudo, couleur: c.couleur, valeurs: [0, ...finis.map((m) => (total += parMatch[m.id]?.[c.user_id] || 0))] }
    }
    return [serie(place), ...(meneur && meneur.user_id !== uid ? [serie(meneur)] : [])]
  })()

  return (
    <div className="page-membre" style={{ '--couleur': s.couleur }}>
      <button type="button" className="bouton-fantome retour-liste" onClick={onRetour}>
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
        Retour au pool
      </button>

      <header className="membre-entete">
        <PastilleMembre couleur={s.couleur} pseudo={s.pseudo} taille={72} />
        <div>
          <h2 className="membre-nom">
            {s.pseudo}
            {uid === moi && <span className="etiquette">Toi</span>}
          </h2>
          <p className="membre-place">
            {place ? `${rangFr(place.rang)} sur ${classement.length}` : ''} <b>{pts(s.points)} pts</b>
          </p>
        </div>
      </header>

      <ul className="membre-chiffres">
        {[
          ['Matchs', s.matchs],
          ['Buts', s.buts],
          ['Passes', s.passes],
          ['Moyenne', decimal.format(s.moyenne)],
          ['Tours du chapeau', s.chapeaux],
          ['Buts en avantage', s.butsAn],
          ['Buts en désavantage', s.butsDn],
          ['Pointages exacts', s.faits ? `${s.exacts}/${s.faits}` : '–'],
          ['Matchs gagnés', s.victoires],
          ['Meilleure série', s.serie],
          ['Jokers joués', `${s.jokers}/2`],
        ].map(([libelle, valeur]) => (
          <li key={libelle}>
            <b>{valeur}</b>
            <span>{libelle}</span>
          </li>
        ))}
      </ul>

      <section className="bloc">
        <div className="bloc-entete">
          <h2>Badges</h2>
          <span className="discret">
            {badges.filter((b) => b.gagne).length} sur {badges.length}
          </span>
        </div>
        <ul className="badges">
          {badges.map((b) => (
            <li key={b.cle} className={b.gagne ? 'gagne' : 'verrouille'} title={b.texte}>
              <span className="badge-medaille" aria-hidden="true">
                {b.icone}
              </span>
              <b>{b.titre}</b>
              <span className="badge-texte">{b.texte}</span>
              {!b.gagne && b.cible > 1 && (
                <span className="badge-progres" style={{ '--part': b.progres / b.cible }} aria-label={`${b.progres} sur ${b.cible}`}>
                  <span />
                  <small>
                    {b.progres}/{b.cible}
                  </small>
                </span>
              )}
            </li>
          ))}
        </ul>
      </section>

      {trophees.length > 0 && (
        <section className="bloc">
          <h2>Ses trophées</h2>
          <ul className="trophees-mini">
            {trophees.map((t) => (
              <li key={t.cle} style={{ '--couleur': s.couleur }}>
                <span className="trophee-mini-icone" aria-hidden="true">
                  {t.icone}
                </span>
                <span className="trophee-mini-texte">
                  <b>{t.titre}</b>
                  <span className="discret">{t.detail}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {courbe && (
        <section className="bloc">
          <h2>Sa course</h2>
          <CourbeCourse series={courbe} hauteur={190} />
          <p className="discret">{courbe.length > 1 ? 'Ses points cumulés, comparés au meneur.' : 'Ses points cumulés : c’est le meneur!'}</p>
        </section>
      )}

      {joueurs.length > 0 && (
        <section className="bloc">
          <h2>Ses joueurs</h2>
          <ol className="palmares">
            {joueurs.map((j, i) => (
              <li key={j.nhl_id}>
                <span className="palmares-rang">{i + 1}</span>
                <Photo nhlId={j.nhl_id} taille={36} />
                <span className="palmares-nom">
                  <LienJoueur id={j.nhl_id} nom={j.nom} />
                  <span className="discret">
                    {pts(j.points)} pt{j.points > 1 ? 's' : ''} avec lui
                  </span>
                </span>
                <span className="palmares-valeur">
                  <b>{j.fois}</b> fois
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}

      <section className="bloc">
        <h2>Tous ses choix</h2>
        {choix.length === 0 ? (
          <p className="note">Pas encore de match terminé.</p>
        ) : (
          <ul className="choix-membre">
            {choix.map((r) => (
              <li key={r.match_id}>
                <span className="choix-membre-match">
                  <span className="discret">{jourCourt(r.match.date_match)}</span>
                  <span className="choix-membre-equipes">
                    {r.match.equipe_vis} @ {r.match.equipe_dom}
                  </span>
                </span>
                <Photo nhlId={r.joueur_nhl_id} taille={34} />
                <span className="palmares-nom">
                  <LienJoueur id={r.joueur_nhl_id} nom={r.joueur_nom} />
                  <span className="discret">
                    {r.buts} B, {r.passes} A{r.tour_chapeau ? ', tour du chapeau' : ''}
                    {r.bonus > 0 ? `, 🎯 +${r.bonus}` : ''}
                    {r.joker ? ', 🃏 x2' : ''}
                  </span>
                </span>
                <b className={`choix-membre-points${r.points === 0 ? ' zero' : ''}`}>{pts(r.points)}</b>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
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
