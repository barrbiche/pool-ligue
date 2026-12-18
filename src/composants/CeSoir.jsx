import { useEffect, useMemo, useState } from 'react'
import { lireFonction } from '../lib/api'
import { supabase, toutLire } from '../lib/supabase'
import { naviguer } from '../lib/routeur'
import { heure, heureLimite, jour, jourCourt } from '../lib/temps'
import { estEnDirect, pointsProvisoires } from '../lib/direct'
import { POSITIONS_COURT, rangFr } from '../lib/format'
import { equipe } from '../../netlify/functions/_equipes.js'
import CarteMatch from './CarteMatch'
import MatchVedette, { choisirVedette } from './MatchVedette'
import { useMesEquipes } from '../lib/mesEquipes'
import CarteJoueur from './CarteJoueur'
import { useScoresDuJour } from '../lib/scoresDuJour'
import { LogoEquipe, Photo } from './Pastilles'

// Lit une fonction et la relit à intervalle (0 = une seule fois).
function useDonnees(chemin, rafraichirMs = 0, cacheMs = 20e3) {
  const [etat, setEtat] = useState({ donnees: null, erreur: '' })
  useEffect(() => {
    let actif = true
    const lire = () =>
      lireFonction(chemin, cacheMs)
        .then((d) => actif && setEtat({ donnees: d, erreur: '' }))
        .catch((e) => actif && setEtat((x) => ({ donnees: x.donnees, erreur: e.message })))
    lire()
    const id = rafraichirMs ? setInterval(() => document.visibilityState === 'visible' && lire(), rafraichirMs) : null
    return () => {
      actif = false
      if (id) clearInterval(id)
    }
  }, [chemin, rafraichirMs, cacheMs])
  return etat
}

export default function CeSoir({ profil, session }) {
  const scores = useScoresDuJour()
  const matchs = scores.donnees?.matchs || []
  const enDirect = matchs.filter(estEnDirect).length

  return (
    <div className="page page-large ce-soir">
      <main className="contenu">
        <header className="ce-soir-entete">
          <div>
            <p className="discret ce-soir-date">{jour(new Date())}</p>
            <h1 className="titre-page">Salut {profil.pseudo}</h1>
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

        <div className="grille-soir">
          <MesPoolsResume moi={session.user.id} matchsDuJour={matchs} />
          <ResumeClassement />
          <Meneurs />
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
  const [pools, setPools] = useState(null)

  useEffect(() => {
    let actif = true
    ;(async () => {
      try {
        const { data: lesPools } = await supabase.from('pl_pools').select('id, nom, type').eq('statut', 'actif')
        if (!lesPools?.length) return actif && setPools([])
        const ids = lesPools.map((p) => p.id)
        const [{ data: membres }, resultats, { data: matchs }] = await Promise.all([
          supabase.from('pl_membres').select('pool_id, user_id').in('pool_id', ids),
          toutLire((de, a) => supabase.from('pl_resultats').select('pool_id, user_id, points').in('pool_id', ids).range(de, a)),
          supabase
            .from('pl_matchs')
            .select('id, pool_id, nhl_game_id, date_match, equipe_dom, equipe_vis, ordre_choix')
            .in('pool_id', ids)
            .eq('statut', 'a_venir')
            .gte('date_match', new Date(Date.now() - 6 * 3600e3).toISOString())
            .order('date_match', { ascending: true }),
        ])
        const prochains = {}
        for (const m of matchs || []) if (!prochains[m.pool_id]) prochains[m.pool_id] = m
        const idsMatchs = Object.values(prochains).map((m) => m.id)
        const { data: choix } = idsMatchs.length
          ? await supabase.from('pl_choix').select('match_id, user_id, joueur_nhl_id, joueur_nom, joueur_numero, equipe').in('match_id', idsMatchs)
          : { data: [] }

        const resume = lesPools.map((p) => {
          const totaux = {}
          for (const m of membres || []) if (m.pool_id === p.id) totaux[m.user_id] = 0
          for (const r of resultats) if (r.pool_id === p.id && r.user_id in totaux) totaux[r.user_id] += r.points
          const tri = Object.entries(totaux).sort((a, b) => b[1] - a[1])
          const mesPoints = totaux[moi] ?? 0
          const rang = 1 + tri.filter(([, pts]) => pts > mesPoints).length
          const prochain = prochains[p.id] || null
          const choixMatch = (choix || []).filter((c) => prochain && c.match_id === prochain.id)
          return { ...p, rang, nb: tri.length, mesPoints, prochain, choixMatch }
        })
        if (actif) setPools(resume)
      } catch {
        if (actif) setPools([])
      }
    })()
    return () => {
      actif = false
    }
  }, [moi])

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
        <ul className="liste-resume-pools">
          {pools.map((p) => (
            <li key={p.id}>
              <button type="button" className="resume-pool" onClick={() => naviguer(`/pool/${p.id}`)}>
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
      )}
    </section>
  )
}

function StatutPool({ pool, moi, matchsDuJour }) {
  const m = pool.prochain
  if (!m) return <span className="discret">Aucun match prévu pour l’instant</span>
  const mien = pool.choixMatch.find((c) => c.user_id === moi)
  const ont = new Set(pool.choixMatch.map((c) => c.user_id))
  const prochain = (m.ordre_choix || []).find((u) => !ont.has(u))
  const position = (m.ordre_choix || []).indexOf(moi)
  const enCours = new Date(m.date_match) <= new Date()
  const direct = matchsDuJour.find((g) => Number(g.id) === Number(m.nhl_game_id))
  const provisoire = mien && direct && estEnDirect(direct) ? pointsProvisoires(direct, mien.joueur_nhl_id) : null

  let statut
  if (mien) {
    statut = (
      <span className="statut-choix">
        <Photo nhlId={mien.joueur_nhl_id} abbrev={mien.equipe} numero={mien.joueur_numero} taille={30} />
        <span>
          {mien.joueur_nom}
          {provisoire && (
            <>
              <span className={`provisoire${provisoire.points > 0 ? ' marque' : ''}`}>+{provisoire.points}</span>
              <span className="discret"> en direct</span>
            </>
          )}
        </span>
      </span>
    )
  } else if (enCours) {
    statut = <span className="discret">Match commencé</span>
  } else if (prochain === moi) {
    statut = (
      <span className="a-toi">
        À toi de choisir avant {heure(heureLimite(m.date_match, position, m.ordre_choix.length))}
      </span>
    )
  } else if (position >= 0) {
    statut = <span className="discret">Tu choisis {rangFr(position + 1)}</span>
  }

  return (
    <span className="resume-pool-match">
      <span className="resume-pool-equipes">
        <LogoEquipe abbrev={m.equipe_vis} taille={24} />
        <span className="discret">@</span>
        <LogoEquipe abbrev={m.equipe_dom} taille={24} />
        <span className="discret">
          {jourCourt(m.date_match)}, {heure(m.date_match)}
        </span>
      </span>
      {statut}
    </span>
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
    <section className="section-soir panneau meneurs">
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
        <div className="grille-meneurs">
          {CATEGORIES.map((c) => (
            <div key={c.id} className={`colonne-meneurs${categorie === c.id ? ' visible' : ''}`}>
              <CarteJoueur joueur={listes[c.id][0]} categorie={c.libelle} valeur={listes[c.id][0]?.valeur} />
            <ol className="liste-meneurs" start={2} aria-label={c.libelle}>
              {listes[c.id].slice(1).map((j, k) => {
                const i = k + 1
                return (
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
                    <Photo nhlId={j.id} photo={j.photo} abbrev={j.equipe} taille={36} />
                    <span className="meneur-nom">
                      <span>{j.nom}</span>
                      <span className="discret">
                        {j.equipe}, {POSITIONS_COURT[j.position] || j.position}
                      </span>
                    </span>
                    <span className="meneur-valeur">{j.valeur}</span>
                  </a>
                </li>
                )
              })}
            </ol>
            </div>
          ))}
        </div>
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
