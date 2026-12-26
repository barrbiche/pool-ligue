import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { appelFonction, lireFonction } from '../lib/api'
import { naviguer } from '../lib/routeur'
import { dateMontreal, saisonDe, semaine } from '../lib/province'
import { estEnDirect, estFini, etatMatch } from '../lib/direct'
import { detailProvince, matchsDuSoir, MATCHS_PROVINCE, POINTAGE_PROVINCE as P } from '../../netlify/functions/_pointage.js'
import { heure } from '../lib/temps'
import { etatForme, texteBlessure, trouverBlessure } from '../lib/joueursInfos'
import { useBlessures, useForme } from '../lib/useJoueursInfos'
import { Feuille, useEffets } from './Effets'
import { LogoEquipe, Photo } from './Pastilles'

const POSITIONS = { C: 'Centre', L: 'Ailier gauche', R: 'Ailier droit', D: 'Défenseur' }

// Le pool de la province : un grand pool public. Chaque soir, un joueur
// parmi tous les matchs; classement de la semaine et de la saison.
export default function PageProvince({ moi }) {
  const aujourdhui = dateMontreal()
  const saison = saisonDe(aujourdhui)
  const cetteSemaine = semaine(aujourdhui)
  const derniere = semaine(aujourdhui, -1)
  const [vue, setVue] = useState('semaine')
  const [classements, setClassements] = useState({})
  const [gagnant, setGagnant] = useState(null)
  const [populaires, setPopulaires] = useState([])
  const [mesChoix, setMesChoix] = useState(undefined) // undefined = chargement; un choix par match du soir
  const [installe, setInstalle] = useState(true)
  const [choisir, setChoisir] = useState(null) // le match où choisir
  const [scores, setScores] = useState(null)
  const [mesPronos, setMesPronos] = useState(null) // null = pointage deviné pas installé
  const [jokersAilleurs, setJokersAilleurs] = useState(null) // jokers joués les autres soirs de la saison
  const { toast } = useEffets()

  const charger = useCallback(async () => {
    const [sem, sai, avant, pop] = await Promise.all([
      supabase.rpc('pl_province_classement', { p_saison: saison, p_debut: cetteSemaine.debut, p_fin: cetteSemaine.fin }),
      supabase.rpc('pl_province_classement', { p_saison: saison }),
      supabase.rpc('pl_province_classement', { p_saison: saison, p_debut: derniere.debut, p_fin: derniere.fin, p_limite: 1 }),
      supabase.rpc('pl_province_populaires', { p_jour: aujourdhui }),
    ])
    if (sem.error) {
      setInstalle(false)
      return
    }
    setClassements({ semaine: sem.data || [], saison: sai.data || [] })
    setGagnant((avant.data || []).find((l) => l.rang === 1) || null)
    setPopulaires(pop.data || [])
    if (moi) {
      const { data } = await supabase.from('pl_province_choix').select('*').eq('user_id', moi).eq('jour', aujourdhui)
      setMesChoix(data || [])
      const pr = await supabase.from('pl_province_pronos').select('*').eq('user_id', moi).eq('jour', aujourdhui)
      setMesPronos(pr.error ? null : pr.data || [])
      const { count, error } = await supabase
        .from('pl_province_choix')
        .select('jour', { count: 'exact', head: true })
        .eq('user_id', moi)
        .eq('saison', saison)
        .eq('joker', true)
        .neq('jour', aujourdhui)
        .not('annule', 'is', true)
      setJokersAilleurs(error ? null : count || 0)
    } else setMesChoix([])
  }, [saison, cetteSemaine.debut, cetteSemaine.fin, derniere.debut, derniere.fin, aujourdhui, moi])

  useEffect(() => {
    charger()
    lireFonction(`scores?date=${aujourdhui}`, 50e3)
      .then(setScores)
      .catch(() => setScores({ matchs: [] }))
  }, [charger, aujourdhui])

  useEffect(() => {
    document.title = 'Pool de la province : Pool Ligue'
  }, [])

  const liste = classements[vue] || []
  const participants = liste[0]?.participants || 0
  // Les 5 matchs du soir, tirés au hasard (le même tirage pour tout le monde), par heure.
  const matchsSoir = useMemo(() => {
    const tous = scores?.matchs || []
    const ids = matchsDuSoir(aujourdhui, tous.map((m) => m.id))
    return tous.filter((m) => ids.includes(Number(m.id))).sort((a, b) => new Date(a.debut) - new Date(b.debut))
  }, [scores, aujourdhui])
  const choixDe = (m) => (mesChoix || []).find((c) => Number(c.nhl_game_id) === Number(m.id))
  const nbChoisis = matchsSoir.filter(choixDe).length
  const restants = jokersAilleurs === null ? null : Math.max(0, JOKERS_PROVINCE - jokersAilleurs - (mesChoix || []).filter((c) => c.joker && !c.annule).length)

  async function jouerJoker(m, joker) {
    try {
      await appelFonction('province-choix', { action: 'joker', jour: aujourdhui, nhl_game_id: Number(m.id), joker })
      toast(joker ? 'Joker joué : ce joueur compte double!' : 'Joker retiré.')
      charger()
    } catch (e) {
      toast(e.message, 'erreur')
    }
  }

  if (!installe) {
    return (
      <div className="page page-large">
        <main className="contenu">
          <h1 className="titre-page">Pool de la province</h1>
          <p className="note">Le pool de la province ouvre bientôt.</p>
        </main>
      </div>
    )
  }

  return (
    <div className="page page-large page-province">
      <main className="contenu">
        <header className="province-heros">
          <p className="discret ce-soir-date">Gratuit, ouvert à tout le monde</p>
          <h1 className="titre-page">Pool de la province</h1>
          <p className="province-regle">
            Chaque soir, le site tire <b>{MATCHS_PROVINCE} matchs</b> au hasard (tous s’il y en a moins). Choisis un joueur dans chacun. Le meilleur de la semaine gagne le titre.
          </p>
          <PointageProvince />
          <div className="compteurs">
            <div className="compteur">
              <span className="led">
                <span className="led-fond" aria-hidden="true">
                  8888
                </span>
                <span className="led-texte">{String(participants).padStart(4, '0')}</span>
              </span>
              <span className="compteur-texte">{vue === 'semaine' ? 'joueurs cette semaine' : 'joueurs cette saison'}</span>
            </div>
          </div>
        </header>

        {gagnant && (
          <div className="province-gagnant">
            <span className="province-gagnant-icone" aria-hidden="true">
              🏆
            </span>
            <span>
              <span className="discret">Gagnant de la semaine dernière</span>
              <b>
                {gagnant.pseudo}, {pts(gagnant.points)} pts
              </b>
            </span>
          </div>
        )}

        <section className="bloc province-choix">
          <div className="bloc-entete">
            <h2>{matchsSoir.length === 1 ? 'Ton match ce soir' : `Tes ${matchsSoir.length || MATCHS_PROVINCE} matchs ce soir`}</h2>
            {moi && matchsSoir.length > 0 && (
              <span className="discret">
                {nbChoisis} sur {matchsSoir.length} choisi{nbChoisis > 1 ? 's' : ''}
              </span>
            )}
          </div>
          {!moi && (
            <div className="province-invite">
              <p>Connecte-toi pour jouer. C’est gratuit, et ton pseudo apparaît au classement public.</p>
              <button type="button" className="bouton-principal large" onClick={() => naviguer('/')}>
                Me connecter pour jouer
              </button>
            </div>
          )}
          {moi && (mesChoix === undefined || !scores) && <div className="squelette petit" />}
          {moi && mesChoix !== undefined && scores && matchsSoir.length === 0 && <p className="note">Pas de match ce soir. Reviens demain!</p>}
          {moi && mesChoix !== undefined && scores && matchsSoir.length > 0 && (
            <>
              <ul className="province-soir">
                {matchsSoir.map((m) => (
                  <MatchProvince
                    key={m.id}
                    match={m}
                    choix={choixDe(m)}
                    prono={mesPronos ? mesPronos.find((p) => Number(p.nhl_game_id) === Number(m.id)) || false : null}
                    restants={restants}
                    onChoisir={() => setChoisir(m)}
                    onJoker={(v) => jouerJoker(m, v)}
                    onProno={charger}
                  />
                ))}
              </ul>
              {restants !== null && (
                <p className="discret province-joker-note">
                  Joker : touche <b>x2</b> à côté d’un joueur pour doubler ses points. Il t’en reste {restants} sur {JOKERS_PROVINCE} cette saison.
                </p>
              )}
            </>
          )}
        </section>

        {populaires.length > 0 && (
          <section className="bloc">
            <h2>Les plus choisis ce soir</h2>
            <ol className="palmares">
              {populaires.map((p, i) => (
                <li key={p.joueur_nhl_id}>
                  <span className="palmares-rang">{i + 1}</span>
                  <Photo nhlId={p.joueur_nhl_id} abbrev={p.equipe} taille={36} />
                  <span className="palmares-nom">
                    <b className="palmares-joueur">{p.joueur_nom}</b>
                    <span className="discret">{p.equipe}</span>
                  </span>
                  <span className="palmares-valeur">
                    <b>{p.nb}</b> fois
                  </span>
                </li>
              ))}
            </ol>
          </section>
        )}

        <section className="bloc">
          <div className="bloc-entete">
            <h2>Classement</h2>
            <div className="bascule petite" role="tablist">
              {[
                ['semaine', 'Semaine'],
                ['saison', 'Saison'],
              ].map(([id, libelle]) => (
                <button key={id} type="button" role="tab" aria-selected={vue === id} className={vue === id ? 'actif' : ''} onClick={() => setVue(id)}>
                  {libelle}
                </button>
              ))}
            </div>
          </div>
          {liste.length === 0 ? (
            <p className="note">Personne n’a encore de points {vue === 'semaine' ? 'cette semaine' : 'cette saison'}. Sois le premier!</p>
          ) : (
            <ol className="classement-mini province-classement">
              {liste.map((l, i) => (
                <li key={`${l.rang}-${l.pseudo}-${i}`} className={l.moi ? 'moi' : ''}>
                  <span className="classement-mini-rang">{l.rang}</span>
                  <span className="classement-mini-nom">
                    <span>
                      {l.pseudo}
                      {l.moi && <span className="etiquette">Toi</span>}
                    </span>
                    <span className="discret bracket-detail">
                      {l.buts} B, {l.passes} A en {l.choix} soir{l.choix > 1 ? 's' : ''}
                    </span>
                  </span>
                  <b className="classement-mini-points">{pts(l.points)}</b>
                </li>
              ))}
            </ol>
          )}
        </section>
      </main>

      {choisir && (
        <ChoixProvince
          match={choisir}
          actuel={choixDe(choisir)}
          onFermer={() => setChoisir(null)}
          onChoisi={() => {
            setChoisir(null)
            charger()
          }}
        />
      )}
    </div>
  )
}

// 4,5 plutôt que 4.5
const pts = (n) => Number(n || 0).toLocaleString('fr-CA', { maximumFractionDigits: 1 })

const LIGNES_POINTAGE = [
  ['But', P.but],
  ['Passe', P.passe],
  ['But en avantage numérique', P.but_an],
  ['Passe en avantage numérique', P.passe_an],
  ['But en désavantage numérique', P.but_dn],
  ['Passe en désavantage numérique', P.passe_dn],
  ['But gagnant', P.but_gagnant],
  ['Tour du chapeau', P.chapeau],
]

function PointageProvince() {
  const [ouverte, setOuverte] = useState(false)
  return (
    <>
      <button type="button" className="bouton-secondaire province-aide-bouton" onClick={() => setOuverte(true)}>
        Comment marche ce pool?
      </button>
      <Feuille ouverte={ouverte} onFermer={() => setOuverte(false)} titre="Comment marche ce pool">
        <div className="province-aide">
          <h3>Chaque soir</h3>
          <ul>
            <li>
              Le site tire <b>{MATCHS_PROVINCE} matchs au hasard</b> parmi ceux du soir. Les mêmes pour tout le monde. S’il y en a {MATCHS_PROVINCE}{' '}
              ou moins, ils comptent tous.
            </li>
            <li>
              Tu choisis <b>un joueur dans chacun</b> de ces matchs : un attaquant ou un défenseur d’une des deux équipes. Les gardiens ne
              comptent pas.
            </li>
            <li>Tout le monde peut prendre le même joueur. Pas besoin de te dépêcher.</li>
            <li>
              Tu peux changer de joueur jusqu’au <b>début de son match</b>. Après, il est verrouillé.
            </li>
            <li>Un match sans joueur choisi vaut 0 point. Un match annulé ou reporté vaut 0 point pour tout le monde.</li>
          </ul>

          <h3>Les points</h3>
          <ul className="province-aide-tableau">
            {LIGNES_POINTAGE.map(([nom, v], i) => (
              <li key={nom}>
                <span>{nom}</span>
                <b>{i < 2 ? `${pts(v)} pt${v > 1 ? 's' : ''}` : `+${pts(v)}`}</b>
              </li>
            ))}
          </ul>
          <p className="discret">
            Les bonus s’ajoutent aux points de base. Exemple : un but gagnant en désavantage numérique vaut 2 + 2 + 1 = 5 pts. Les buts en
            tirs de barrage ne comptent pas, et un match gagné en tirs de barrage n’a pas de but gagnant.
          </p>
          <p className="discret">Tes points montent en direct pendant les matchs. Les points officiels arrivent environ 15 minutes après la fin.</p>

          <h3>Le pointage deviné</h3>
          <ul>
            <li>
              Dans chacun des matchs du soir, devine le <b>pointage final</b> (prolongation et tirs de barrage compris). Pile dessus :{' '}
              <b>+{pts(P_DEVINE)} pts</b>.
            </li>
            <li>Tu peux le changer jusqu’au début du match. Les pointages des autres apparaissent quand le match commence.</li>
          </ul>

          <h3>Le joker x2</h3>
          <ul>
            <li>
              Tu as <b>{JOKERS_PROVINCE} jokers par saison</b>. Touche <b>x2</b> à côté d’un de tes joueurs pour doubler tous ses points, bonus
              compris.
            </li>
            <li>Tu peux le retirer jusqu’au début du match. Si le match est annulé, tu récupères ton joker.</li>
          </ul>

          <h3>Le classement</h3>
          <ul>
            <li>
              Deux classements : <b>la semaine</b> (du lundi au dimanche) et <b>la saison</b>.
            </li>
            <li>Le meilleur de la semaine gagne le titre, affiché en haut de la page la semaine suivante.</li>
            <li>Tu apparais avec ton pseudo. C’est gratuit et ouvert à tout le Québec.</li>
          </ul>
        </div>
      </Feuille>
    </>
  )
}

const JOKERS_PROVINCE = 2

// Un des matchs du soir : ton joueur (ou le bouton pour choisir), ses points, le joker.
function MatchProvince({ match, choix, prono, restants, onChoisir, onJoker, onProno }) {
  const [envoi, setEnvoi] = useState(false)
  const commence = estEnDirect(match) || estFini(match) || new Date(match.debut) <= new Date()
  const fini = choix && choix.points !== null && choix.points !== undefined
  const detail = choix && !fini && estEnDirect(match) ? detailProvince(match.buts, choix.joueur_nhl_id) : null
  const points = fini ? choix.points : detail ? detail.points * (choix.joker ? 2 : 1) : null
  const basculer = async (v) => {
    setEnvoi(true)
    await onJoker(v)
    setEnvoi(false)
  }
  return (
    <li className={`province-match${choix?.joker ? ' joker' : ''}`}>
      <div className="province-match-tete">
        <LogoEquipe abbrev={match.vis.abbrev} taille={24} />
        <span className="discret">@</span>
        <LogoEquipe abbrev={match.dom.abbrev} taille={24} />
        <span className="province-match-equipes">
          {match.vis.abbrev} @ {match.dom.abbrev}
        </span>
        <span className="discret province-match-etat">{etatMatch(match, heure)}</span>
      </div>
      {choix ? (
        <div className="province-match-choix">
          <Photo nhlId={choix.joueur_nhl_id} abbrev={choix.equipe} taille={44} />
          <span className="province-match-nom">
            <b>{choix.joueur_nom}</b>
            <span className="discret">{fini ? `${choix.buts} B, ${choix.passes} A` : detail ? `${detail.buts} B, ${detail.passes} A, en direct` : choix.equipe}</span>
          </span>
          {points !== null && (
            <span className="province-match-points">
              <b>{pts(points)}</b> pts
            </span>
          )}
          {choix.joker ? (
            <button
              type="button"
              className="pastille-joker actif"
              disabled={commence || envoi}
              onClick={() => basculer(false)}
              title={commence ? 'Joker joué : ce joueur compte double' : 'Retirer le joker'}
              aria-label={commence ? 'Joker joué' : 'Retirer le joker'}
            >
              x2
            </button>
          ) : (
            !commence &&
            restants > 0 && (
              <button type="button" className="pastille-joker" disabled={envoi} onClick={() => basculer(true)} title="Jouer mon joker sur ce joueur" aria-label="Jouer mon joker sur ce joueur">
                x2
              </button>
            )
          )}
          {!commence && (
            <button type="button" className="province-changer" onClick={onChoisir}>
              Changer
            </button>
          )}
        </div>
      ) : commence ? (
        <p className="discret province-match-vide">Pas de joueur choisi : 0 pt.</p>
      ) : (
        <button type="button" className="bouton-principal province-match-bouton" onClick={onChoisir}>
          Choisir mon joueur
        </button>
      )}
      {prono !== null && <PronoProvince match={match} prono={prono || null} commence={commence} onEnregistre={onProno} />}
    </li>
  )
}

// Pointage deviné d'un match : le score final (prolongation et tirs de barrage
// compris). Pile dessus : +2 pts. Fermé au début du match.
function PronoProvince({ match, prono, commence, onEnregistre }) {
  const { toast, lumiere } = useEffets()
  const [vis, setVis] = useState(prono?.score_vis ?? 0)
  const [dom, setDom] = useState(prono?.score_dom ?? 0)
  const [envoi, setEnvoi] = useState(false)
  const modifie = !prono || prono.score_vis !== vis || prono.score_dom !== dom

  if (commence) {
    if (!prono) return <p className="discret province-prono-ferme">Pointage deviné : aucun.</p>
    const enCours = estEnDirect(match) || estFini(match)
    const pile = enCours && match.vis.score === prono.score_vis && match.dom.score === prono.score_dom
    return (
      <p className={`province-prono-ferme${prono.bonus > 0 || (pile && prono.bonus == null) ? ' pile' : ''}`}>
        <span className="discret">Ton pointage :</span>{' '}
        <b>
          {match.vis.abbrev} {prono.score_vis} – {prono.score_dom} {match.dom.abbrev}
        </b>
        {prono.bonus > 0 ? ` 🎯 +${pts(prono.bonus)} pts` : prono.bonus === 0 ? '' : pile ? ' 🎯 pile en ce moment' : ''}
      </p>
    )
  }

  async function enregistrer() {
    if (vis === dom) return toast('Il y a toujours un gagnant : la prolongation et les tirs de barrage comptent.', 'erreur')
    setEnvoi(true)
    try {
      await appelFonction('province-choix', { action: 'prono', nhl_game_id: Number(match.id), score_vis: vis, score_dom: dom })
      lumiere()
      toast(`Pointage enregistré : ${match.vis.abbrev} ${vis}, ${match.dom.abbrev} ${dom}`)
      onEnregistre()
    } catch (e) {
      toast(e.message, 'erreur')
    } finally {
      setEnvoi(false)
    }
  }
  const Pas = ({ abbrev, valeur, changer }) => (
    <span className="province-prono-equipe">
      <span className="province-prono-abbrev">{abbrev}</span>
      <button type="button" onClick={() => changer(Math.max(0, valeur - 1))} disabled={valeur <= 0} aria-label={`Un but de moins pour ${abbrev}`}>
        −
      </button>
      <b>{valeur}</b>
      <button type="button" onClick={() => changer(Math.min(20, valeur + 1))} aria-label={`Un but de plus pour ${abbrev}`}>
        +
      </button>
    </span>
  )
  return (
    <div className="province-prono">
      <span className="province-prono-titre">
        Devine le pointage <span className="discret">+{pts(P_DEVINE)} pts si exact</span>
      </span>
      <div className="province-prono-ligne">
        <Pas abbrev={match.vis.abbrev} valeur={vis} changer={setVis} />
        <span className="discret">–</span>
        <Pas abbrev={match.dom.abbrev} valeur={dom} changer={setDom} />
        <button type="button" className="province-changer" disabled={!modifie || envoi} onClick={enregistrer}>
          {prono && !modifie ? '✓ Enregistré' : 'Enregistrer'}
        </button>
      </div>
    </div>
  )
}
const P_DEVINE = 2

// Choisir un joueur d'une des deux équipes du match.
function ChoixProvince({ match, actuel, onFermer, onChoisi }) {
  const { toast, lumiere } = useEffets()
  const [equipe, setEquipe] = useState(match?.vis.abbrev)
  const [rosters, setRosters] = useState({})
  const [recherche, setRecherche] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const equipes = match ? [match.vis.abbrev, match.dom.abbrev] : []
  const blessures = useBlessures(true)
  const forme = useForme(equipes, !!match)

  useEffect(() => {
    for (const e of equipes) {
      if (rosters[e]) continue
      lireFonction(`roster?equipe=${e}`, 30 * 60e3)
        .then((d) => setRosters((r) => ({ ...r, [e]: d.joueurs || [] })))
        .catch(() => setRosters((r) => ({ ...r, [e]: [] })))
    }
  }, [equipes.join(','), rosters]) // eslint-disable-line react-hooks/exhaustive-deps

  const joueurs = useMemo(() => {
    const t = recherche.trim().toLowerCase()
    return (rosters[equipe] || []).filter((j) => !t || j.nom.toLowerCase().includes(t))
  }, [rosters, equipe, recherche])

  async function choisir(j) {
    setEnvoi(true)
    try {
      await appelFonction('province-choix', { nhl_game_id: Number(match.id), joueur_nhl_id: j.nhl_id })
      lumiere()
      toast(`${j.nom} est ton joueur pour ${match.vis.abbrev} @ ${match.dom.abbrev}!`)
      onChoisi()
    } catch (e) {
      toast(e.message, 'erreur')
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <Feuille ouverte onFermer={onFermer} titre={`${actuel ? 'Changer' : 'Choisir'} : ${match.vis.abbrev} @ ${match.dom.abbrev}`}>
        {match && (
          <>
            <div className="bascule" role="tablist">
              {equipes.map((e) => (
                <button key={e} type="button" role="tab" aria-selected={equipe === e} className={equipe === e ? 'actif' : ''} onClick={() => setEquipe(e)}>
                  {e}
                </button>
              ))}
            </div>
            <input className="recherche" value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Chercher un joueur" aria-label="Chercher un joueur" />
            <ul className="liste-joueurs province-joueurs">
              {!rosters[equipe] ? (
                <li className="squelette petit" />
              ) : (
                joueurs.map((j) => {
                  const b = trouverBlessure(blessures, j.nom, j.equipe)
                  const f = forme?.[j.nhl_id]
                  return (
                    <li key={j.nhl_id}>
                      <button type="button" className="rangee-joueur" disabled={envoi} onClick={() => choisir(j)}>
                        <Photo nhlId={j.nhl_id} abbrev={j.equipe} numero={j.numero} taille={40} />
                        <span className="rangee-joueur-nom">
                          <span>
                            {j.nom}
                            {etatForme(f) === 'chaud' && ' 🔥'}
                            {etatForme(f) === 'froid' && ' 🧊'}
                          </span>
                          <span className="rangee-joueur-sous">
                            <span className="discret">{POSITIONS[j.position] || j.position}</span>
                            {b && (
                              <span className="badge-blesse" title={texteBlessure(b)}>
                                {b.statut}
                              </span>
                            )}
                          </span>
                        </span>
                        <span className="rangee-joueur-stats">
                          <b>{j.points}</b>
                          <span className="discret">
                            pts en {j.matchs}
                          </span>
                        </span>
                      </button>
                    </li>
                  )
                })
              )}
            </ul>
          </>
        )}
    </Feuille>
  )
}
