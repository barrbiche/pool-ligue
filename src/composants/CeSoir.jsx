import { useEffect, useMemo, useState } from 'react'
import { useDonnees } from '../lib/useDonnees'
import { naviguer } from '../lib/routeur'
import { jour } from '../lib/temps'
import { estEnDirect } from '../lib/direct'
import { POSITIONS_COURT, rangFr } from '../lib/format'
import { useResumePools } from '../lib/resumePools'
import StatutPool, { estAMonTour } from './StatutPool'
import { lireFonction } from '../lib/api'
import { blessesImportants, joueursEnFeu, paquetsEquipes, texteBlessure, texteForme } from '../lib/joueursInfos'
import { DerniersButs } from './PanneauInfos'
import { equipe } from '../../netlify/functions/_equipes.js'
import CarteMatch from './CarteMatch'
import MatchVedette, { choisirVedette } from './MatchVedette'
import { useMesEquipes } from '../lib/mesEquipes'
import { useScoresDuJour } from '../lib/scoresDuJour'
import { LogoEquipe, Photo } from './Pastilles'
import MenuComplet from './MenuComplet'
import InstallerApp from './InstallerApp'

export default function CeSoir({ profil, session }) {
  const scores = useScoresDuJour()
  const matchs = scores.donnees?.matchs || []
  const enDirect = matchs.filter(estEnDirect).length
  const cleEquipes = matchs
    .flatMap((m) => [m.vis?.abbrev, m.dom?.abbrev])
    .filter(Boolean)
    .join(',')
  const equipesCeSoir = useMemo(() => (cleEquipes ? cleEquipes.split(',') : []), [cleEquipes])

  return (
    <div className="page page-large ce-soir">
      <main className="contenu">
        <header className="ce-soir-entete">
          <div className="ce-soir-salut">
            <div>
              <p className="discret ce-soir-date">{jour(new Date())}</p>
              <h1 className="titre-page">Salut {profil.pseudo}</h1>
            </div>
            <MenuComplet moi={session.user.id} />
          </div>
          <div className="ce-soir-compteur">
            <span className="led">
              <span className="led-fond" aria-hidden="true">88</span>
              <span className="led-texte">{String(matchs.length).padStart(2, '0')}</span>
            </span>
            <span className="ce-soir-compteur-texte">
              <span>match{matchs.length > 1 ? 's' : ''} aujourd’hui</span>
              {enDirect > 0 && (
                <span className="en-direct-texte">
                  <span className="point-direct" aria-hidden="true" /> {enDirect} en direct
                </span>
              )}
            </span>
          </div>
        </header>

        <Vedette matchs={matchs} />

        <section className="section-soir">
          <div className="section-entete">
            <h2>Matchs du jour</h2>
            <a
              href="/scores"
              className="lien-section"
              onClick={(e) => {
                e.preventDefault()
                naviguer('/scores')
              }}
            >
              Tous les scores
            </a>
          </div>
          {scores.erreur && !scores.donnees ? (
            <p className="erreur">{scores.erreur}</p>
          ) : !scores.donnees ? (
            <div className="rangee-defilante">
              {[0, 1, 2].map((i) => (
                <div key={i} className="squelette carte-squelette" />
              ))}
            </div>
          ) : matchs.length === 0 ? (
            <p className="note">Pas de match aujourd’hui dans la LNH. Les prochains sont dans l’onglet Scores.</p>
          ) : (
            <div className="rangee-defilante">
              {matchs.map((m, i) => (
                <div key={m.id} className="apparait" style={{ '--i': i }}>
                  <CarteMatch match={m} compacte onClick={() => naviguer(`/scores?match=${m.id}`)} />
                </div>
              ))}
            </div>
          )}
        </section>

        <InstallerApp variante="banniere" />
        <div className="grille-soir">
          <MesPoolsResume moi={session.user.id} matchsDuJour={matchs} />
          <DerniersButs />
          <JoueursEnFeu equipes={equipesCeSoir} />
          <Meneurs />
          <BlessesCeSoir equipes={equipesCeSoir} />
          <ResumeClassement />
        </div>
      </main>
    </div>
  )
}

function Vedette({ matchs }) {
  const suivies = useMesEquipes()
  if (!matchs.length) return null
  return <MatchVedette match={choisirVedette(matchs, suivies)} />
}

// ---------------------------------------------------------------------------
// Tes pools en un coup d'œil
// ---------------------------------------------------------------------------
function MesPoolsResume({ moi, matchsDuJour }) {
  const { pools: tous } = useResumePools(moi)
  const pools =
    tous &&
    tous
      .filter((p) => p.statut === 'actif')
      .map((p) => ({ ...p, aMonTour: estAMonTour(p, moi) }))
      .sort((a, b) => Number(b.aMonTour) - Number(a.aMonTour))
  const aChoisir = (pools || []).filter((p) => p.aMonTour).length

  return (
    <section className="section-soir panneau">
      <div className="section-entete">
        <h2>Tes pools</h2>
        <a
          href="/pools"
          className="lien-section"
          onClick={(e) => {
            e.preventDefault()
            naviguer('/pools')
          }}
        >
          Tous tes pools
        </a>
      </div>
      {pools === null ? (
        <div className="squelette" />
      ) : pools.length === 0 ? (
        <div className="vide-compact">
          <p>Tu n’as pas encore de pool.</p>
          <button type="button" className="bouton-principal" onClick={() => naviguer('/creer')}>
            Créer un pool
          </button>
        </div>
      ) : (
        <>
        {aChoisir > 0 && (
          <p className="a-ton-tour">
            <span className="point-direct" aria-hidden="true" />
            À toi de choisir ton joueur dans {aChoisir === 1 ? 'un pool' : `${aChoisir} pools`}
          </p>
        )}
        <ul className="liste-resume-pools">
          {pools.map((p) => (
            <li key={p.id}>
              <button type="button" className={`resume-pool${p.aMonTour ? ' a-mon-tour' : ''}`} onClick={() => naviguer(`/pool/${p.id}`)}>
                <span className="resume-pool-haut">
                  <span className="resume-pool-nom">{p.nom}</span>
                  <span className="resume-pool-rang">
                    <span className="resume-pool-position">{rangFr(p.rang)}</span>
                    <span className="discret">
                      sur {p.nb}, {p.mesPoints} pts
                    </span>
                  </span>
                </span>
                <StatutPool pool={p} moi={moi} matchsDuJour={matchsDuJour} />
              </button>
            </li>
          ))}
        </ul>
        </>
      )}
    </section>
  )
}

// ---------------------------------------------------------------------------
// Joueurs en feu : les plus de points dans les 5 derniers matchs, parmi les
// équipes qui jouent ce soir.
// ---------------------------------------------------------------------------
function useFormeCeSoir(equipes) {
  const cle = paquetsEquipes(equipes)
    .map((p) => p.join(','))
    .join('|')
  const [forme, setForme] = useState(null)
  useEffect(() => {
    if (!cle) return
    let vivant = true
    Promise.all(cle.split('|').map((paquet) => lireFonction(`forme?equipes=${paquet}`, 60 * 60e3).catch(() => ({ joueurs: {} }))))
      .then((reps) => vivant && setForme(Object.assign({}, ...reps.map((r) => r.joueurs || {}))))
    return () => {
      vivant = false
    }
  }, [cle])
  return forme
}

function JoueursEnFeu({ equipes }) {
  const forme = useFormeCeSoir(equipes)
  const { donnees } = useDonnees('joueurs-lnh?type=saison', 0, 30 * 60e3)
  const liste = useMemo(() => joueursEnFeu(forme, donnees?.joueurs, equipes), [forme, donnees, equipes])
  if (!equipes.length) return null
  return (
    <section className="section-soir panneau">
      <div className="section-entete">
        <h2>Joueurs en feu</h2>
        <span className="discret">5 derniers matchs</span>
      </div>
      {!liste ? (
        <div className="squelette" />
      ) : liste.length === 0 ? (
        <p className="note">Personne en feu parmi les équipes de ce soir.</p>
      ) : (
        <ol className="liste-meneurs visible">
          {liste.map((j, i) => (
            <li key={j.id}>
              <a
                href={`/joueur/${j.id}`}
                className="meneur-ligne"
                onClick={(e) => {
                  e.preventDefault()
                  naviguer(`/joueur/${j.id}`)
                }}
              >
                <span className="meneur-rang">{i + 1}</span>
                <Photo nhlId={j.id} abbrev={j.equipe} taille={36} />
                <span className="meneur-nom">
                  <span>
                    {j.nom}
                    {j.forme.serie >= 3 && ' 🔥'}
                  </span>
                  <span className="discret">
                    {j.equipe}, {texteForme(j.forme)}
                  </span>
                </span>
                <span className="meneur-valeur">{j.forme.pts}</span>
              </a>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

// ---------------------------------------------------------------------------
// Blessés des équipes de ce soir, les meilleurs pointeurs d'abord.
// ---------------------------------------------------------------------------
function BlessesCeSoir({ equipes }) {
  const [blessures, setBlessures] = useState(null)
  const [erreur, setErreur] = useState(false)
  const { donnees } = useDonnees('joueurs-lnh?type=saison', 0, 30 * 60e3)
  useEffect(() => {
    let vivant = true
    lireFonction('blessures-lnh', 30 * 60e3)
      .then((d) => vivant && setBlessures(d.blessures || []))
      .catch(() => vivant && setErreur(true))
    return () => {
      vivant = false
    }
  }, [])
  const liste = useMemo(() => blessesImportants(blessures, donnees?.joueurs, equipes, 6), [blessures, donnees, equipes])
  if (!equipes.length || erreur) return null
  return (
    <section className="section-soir panneau">
      <div className="section-entete">
        <h2>Blessés ce soir</h2>
        <span className="discret">Source non officielle</span>
      </div>
      {!liste ? (
        <div className="squelette" />
      ) : liste.length === 0 ? (
        <p className="note">Aucun blessé signalé dans les équipes de ce soir.</p>
      ) : (
        <ul className="liste-blesses">
          {liste.map((b) => (
            <li key={`${b.equipe}-${b.nom}`}>
              <LogoEquipe abbrev={b.equipe} taille={28} />
              <span className="blesse-nom">
                <b>
                  {b.nom}
                  {b.joueur ? <span className="discret"> ({b.joueur.pts} pts)</span> : null}
                </b>
                <span className="discret">{texteBlessure(b)}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

// ---------------------------------------------------------------------------
// Meneurs de la LNH
// ---------------------------------------------------------------------------
const CATEGORIES = [
  { id: 'pts', libelle: 'Points', filtre: () => true },
  { id: 'b', libelle: 'Buts', filtre: () => true },
  { id: 'a', libelle: 'Passes', filtre: () => true },
  { id: 'def', libelle: 'Défenseurs', cle: 'pts', filtre: (j) => j.position === 'D' },
]

function Meneurs() {
  const { donnees, erreur } = useDonnees('joueurs-lnh?type=saison', 0, 30 * 60e3)
  const [categorie, setCategorie] = useState('pts')
  const listes = useMemo(() => {
    if (!donnees) return null
    return Object.fromEntries(
      CATEGORIES.map((c) => {
        const cle = c.cle || c.id
        return [c.id, donnees.joueurs.filter(c.filtre).sort((x, y) => y[cle] - x[cle] || y.pts - x.pts).slice(0, 5).map((j) => ({ ...j, valeur: j[cle] }))]
      })
    )
  }, [donnees])

  return (
    <section className="section-soir panneau">
      <div className="section-entete">
        <h2>Meneurs de la LNH</h2>
        <a
          href="/joueurs"
          className="lien-section"
          onClick={(e) => {
            e.preventDefault()
            naviguer('/joueurs')
          }}
        >
          Tous les joueurs
        </a>
      </div>
      <div className="bascule petite onglets-meneurs" role="tablist">
        {CATEGORIES.map((c) => (
          <button key={c.id} type="button" role="tab" aria-selected={categorie === c.id} className={categorie === c.id ? 'actif' : ''} onClick={() => setCategorie(c.id)}>
            {c.libelle}
          </button>
        ))}
      </div>
      {erreur && !donnees ? (
        <p className="erreur">{erreur}</p>
      ) : !listes ? (
        <div className="squelette" />
      ) : (
        <ol className="liste-meneurs visible">
          {listes[categorie].map((j, i) => (
            <li key={j.id}>
              <a
                href={`/joueur/${j.id}`}
                className="meneur-ligne"
                onClick={(e) => {
                  e.preventDefault()
                  naviguer(`/joueur/${j.id}`)
                }}
              >
                <span className="meneur-rang">{i + 1}</span>
                <Photo nhlId={j.id} abbrev={j.equipe} taille={36} />
                <span className="meneur-nom">
                  <span>{j.nom}</span>
                  <span className="discret">
                    {j.equipe}, {POSITIONS_COURT[j.position] || j.position}
                  </span>
                </span>
                <span className="meneur-valeur">{j.valeur}</span>
              </a>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

// ---------------------------------------------------------------------------
// Les meneurs de chaque division
// ---------------------------------------------------------------------------
const DIVISIONS = ['Atlantique', 'Métropolitaine', 'Centrale', 'Pacifique']

function ResumeClassement() {
  const { donnees, erreur } = useDonnees('classement-nhl', 0, 15 * 60e3)
  return (
    <section className="section-soir panneau resume-classement">
      <div className="section-entete">
        <h2>Classement</h2>
        <a
          href="/classement"
          className="lien-section"
          onClick={(e) => {
            e.preventDefault()
            naviguer('/classement')
          }}
        >
          Classement complet
        </a>
      </div>
      {erreur && !donnees ? (
        <p className="erreur">{erreur}</p>
      ) : !donnees ? (
        <div className="squelette" />
      ) : (
        <div className="grille-divisions">
          {DIVISIONS.map((d) => (
            <div key={d} className="mini-division">
              <h3>{d}</h3>
              <ol>
                {donnees.equipes
                  .filter((e) => e.division === d)
                  .sort((a, b) => a.rang_division - b.rang_division)
                  .slice(0, 3)
                  .map((e) => (
                    <li key={e.abbrev}>
                      <LogoEquipe abbrev={e.abbrev} taille={26} />
                      <span className="mini-division-nom">{equipe(e.abbrev).nom}</span>
                      <span className="discret">
                        {e.victoires}-{e.defaites}-{e.defaites_prol}
                      </span>
                      <span className="mini-division-points">{e.points}</span>
                    </li>
                  ))}
              </ol>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
