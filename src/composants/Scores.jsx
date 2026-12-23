import { useEffect, useState } from 'react'
import { lireFonction } from '../lib/api'
import { naviguer } from '../lib/routeur'
import { estEnDirect, estFini } from '../lib/direct'
import { couleurSurFonce, equipe } from '../../netlify/functions/_equipes.js'
import CarteMatch from './CarteMatch'
import { LogoEquipe, Photo } from './Pastilles'
import { useDonnees } from '../lib/useDonnees'

const TZ = 'America/Toronto'
const fmtDate = new Intl.DateTimeFormat('fr-CA', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
const aujourdhui = () => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date())

function libelleJour(date) {
  if (!date) return ''
  const auj = aujourdhui()
  const d = new Date(`${date}T12:00:00Z`)
  const ecart = Math.round((d - new Date(`${auj}T12:00:00Z`)) / 864e5)
  if (ecart === 0) return 'Aujourd’hui'
  if (ecart === -1) return 'Hier'
  if (ecart === 1) return 'Demain'
  return fmtDate.format(d)
}

const FORCES = { pp: 'AN', sh: 'DN' }

export default function Scores() {
  const params = new URLSearchParams(window.location.search)
  const [date, setDate] = useState(params.get('date') || '')
  const matchVise = Number(params.get('match')) || null
  const [etat, setEtat] = useState({ cle: null, donnees: null, erreur: '' })
  const [ouverts, setOuverts] = useState(() => new Set(matchVise ? [matchVise] : []))
  const { donnees: classement } = useDonnees('classement-nhl', 0, 15 * 60e3)
  const fiches = Object.fromEntries((classement?.equipes || []).map((e) => [e.abbrev, e]))

  const chemin = date ? `scores?date=${date}` : 'scores'
  useEffect(() => {
    let actif = true
    let minuterie = null
    const lire = () =>
      lireFonction(chemin, 50e3)
        .then((d) => {
          if (!actif) return
          setEtat({ cle: chemin, donnees: d, erreur: '' })
          // En direct : on relit toutes les 30 secondes
          clearTimeout(minuterie)
          if (d.matchs.some(estEnDirect)) minuterie = setTimeout(lire, 60e3)
        })
        .catch((e) => actif && setEtat({ cle: chemin, donnees: null, erreur: e.message }))
    lire()
    return () => {
      actif = false
      clearTimeout(minuterie)
    }
  }, [chemin])

  useEffect(() => {
    if (!matchVise || !etat.donnees) return
    document.getElementById(`match-${matchVise}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [matchVise, etat.donnees])

  function allerA(nouvelle) {
    setDate(nouvelle)
    window.history.replaceState(null, '', `/scores?date=${nouvelle}`)
  }

  const d = etat.cle === chemin ? etat.donnees : null
  const basculer = (id) =>
    setOuverts((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })

  return (
    <div className="page page-large">
      <main className="contenu">
        <h1 className="titre-page">Scores</h1>
        <nav className="navigation-jours" aria-label="Changer de journée">
          <button type="button" className="bouton-jour" disabled={!d?.veille} onClick={() => allerA(d.veille)} aria-label="Journée précédente">
            ‹
          </button>
          <span className="jour-courant">{d ? libelleJour(d.date) : ' '}</span>
          <button type="button" className="bouton-jour" disabled={!d?.lendemain} onClick={() => allerA(d.lendemain)} aria-label="Journée suivante">
            ›
          </button>
        </nav>

        {etat.erreur && etat.cle === chemin ? (
          <p className="erreur">{etat.erreur}</p>
        ) : !d ? (
          <div className="grille-scores">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="squelette carte-squelette" />
            ))}
          </div>
        ) : d.matchs.length === 0 ? (
          <p className="note">Pas de match cette journée-là.</p>
        ) : (
          <div className="grille-scores">
            {d.matchs.map((m) => {
              const ouvert = ouverts.has(m.id)
              const avecButs = (estFini(m) || estEnDirect(m)) && m.buts.length > 0
              return (
                <div key={m.id} id={`match-${m.id}`} className={`bloc-score${m.id === matchVise ? ' vise' : ''}`}>
                  <CarteMatch match={m}>
                    {(estFini(m) || estEnDirect(m)) && m.vis.tirs !== null && <BarreTirs match={m} />}
                    {!estFini(m) && !estEnDirect(m) && (fiches[m.vis.abbrev] || fiches[m.dom.abbrev]) && (
                      <span className="fiches-match">
                        {[m.vis.abbrev, m.dom.abbrev].map((a) =>
                          fiches[a] ? (
                            <span key={a}>
                              <b>{a}</b> {fiches[a].victoires}-{fiches[a].defaites}-{fiches[a].defaites_prol},{' '}
                              {fiches[a].points} pts
                            </span>
                          ) : null
                        )}
                      </span>
                    )}
                    {m.serie && (
                      <span className="serie-etat">
                        {m.serie.victoires_haut === m.serie.victoires_bas
                          ? `Série égale ${m.serie.victoires_haut}-${m.serie.victoires_bas}`
                          : `${m.serie.victoires_haut > m.serie.victoires_bas ? m.serie.haut : m.serie.bas} mène ${Math.max(m.serie.victoires_haut, m.serie.victoires_bas)}-${Math.min(m.serie.victoires_haut, m.serie.victoires_bas)}`}
                      </span>
                    )}
                  </CarteMatch>
                  {avecButs && (
                    <button type="button" className="bouton-fantome voir-buts" aria-expanded={ouvert} onClick={() => basculer(m.id)}>
                      <span className="visages-buteurs" aria-hidden="true">
                        {[...new Map(m.buts.map((b) => [b.joueur_id, b])).values()].slice(0, 5).map((b) => (
                          <Photo key={b.joueur_id} nhlId={b.joueur_id} abbrev={b.equipe} taille={28} />
                        ))}
                      </span>
                      {ouvert ? 'Cacher les buts' : `Voir les buts (${m.buts.length})`}
                    </button>
                  )}
                  {avecButs && ouvert && <ListeButs match={m} />}
                </div>
              )
            })}
          </div>
        )}
      </main>
    </div>
  )
}

function BarreTirs({ match }) {
  const total = (match.vis.tirs || 0) + (match.dom.tirs || 0) || 1
  return (
    <span className="barre-tirs" aria-hidden="true">
      <span style={{ width: `${(match.vis.tirs / total) * 100}%`, background: couleurSurFonce(equipe(match.vis.abbrev).couleur) }} />
      <span style={{ width: `${(match.dom.tirs / total) * 100}%`, background: couleurSurFonce(equipe(match.dom.abbrev).couleur) }} />
    </span>
  )
}

function ListeButs({ match }) {
  const parPeriode = []
  for (const b of match.buts) {
    const cle = b.type_periode === 'REG' ? `${b.periode}` : b.type_periode
    let groupe = parPeriode.find((g) => g.cle === cle)
    if (!groupe) {
      groupe = { cle, titre: b.type_periode === 'OT' ? 'Prolongation' : b.type_periode === 'SO' ? 'Tirs de barrage' : `${b.periode === 1 ? '1re' : `${b.periode}e`} période`, buts: [] }
      parPeriode.push(groupe)
    }
    groupe.buts.push(b)
  }
  return (
    <div className="liste-buts">
      {parPeriode.map((g) => (
        <div key={g.cle}>
          <h3>{g.titre}</h3>
          <ol>
            {g.buts.map((b, i) => (
              <li key={`${b.temps}-${i}`}>
                <span className="but-temps">{b.temps}</span>
                <LogoEquipe abbrev={b.equipe} taille={22} />
                <Photo nhlId={b.joueur_id} abbrev={b.equipe} taille={34} />
                <span className="but-texte">
                  <a
                    href={`/joueur/${b.joueur_id}`}
                    onClick={(e) => {
                      e.preventDefault()
                      naviguer(`/joueur/${b.joueur_id}`)
                    }}
                  >
                    {b.joueur}
                    {b.total ? ` (${b.total})` : ''}
                  </a>
                  <span className="discret">{b.passes.length ? `Passes : ${b.passes.map((p) => p.nom).join(', ')}` : 'Sans aide'}</span>
                </span>
                <span className="but-score">
                  {FORCES[b.force] && <span className="etiquette">{FORCES[b.force]}</span>}
                  {b.filet_desert && <span className="etiquette">FD</span>}
                  {b.score_vis}–{b.score_dom}
                </span>
              </li>
            ))}
          </ol>
        </div>
      ))}
    </div>
  )
}
