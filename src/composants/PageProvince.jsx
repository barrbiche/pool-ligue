import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { appelFonction, lireFonction } from '../lib/api'
import { naviguer } from '../lib/routeur'
import { dateMontreal, saisonDe, semaine } from '../lib/province'
import { estEnDirect, estFini } from '../lib/direct'
import { detailProvince, POINTAGE_PROVINCE as P } from '../../netlify/functions/_pointage.js'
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
  const [monChoix, setMonChoix] = useState(undefined) // undefined = chargement
  const [installe, setInstalle] = useState(true)
  const [choisir, setChoisir] = useState(false)
  const [scores, setScores] = useState(null)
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
      const { data } = await supabase.from('pl_province_choix').select('*').eq('user_id', moi).eq('jour', aujourdhui).maybeSingle()
      setMonChoix(data || null)
      const { count, error } = await supabase
        .from('pl_province_choix')
        .select('jour', { count: 'exact', head: true })
        .eq('user_id', moi)
        .eq('saison', saison)
        .eq('joker', true)
        .neq('jour', aujourdhui)
        .not('annule', 'is', true)
      setJokersAilleurs(error ? null : count || 0)
    } else setMonChoix(null)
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
  const matchDuChoix = monChoix && scores?.matchs?.find((m) => Number(m.id) === Number(monChoix.nhl_game_id))
  const aVenir = (scores?.matchs || []).filter((m) => !estEnDirect(m) && !estFini(m) && new Date(m.debut || m.date || 0) > new Date())
  const verrouille = monChoix && new Date(monChoix.debut) <= new Date()

  async function jouerJoker(joker) {
    try {
      await appelFonction('province-choix', { action: 'joker', jour: monChoix.jour, joker })
      toast(joker ? 'Joker joué : tes points comptent double ce soir!' : 'Joker retiré.')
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
            Chaque soir, choisis <b>un joueur</b> parmi tous les matchs de la LNH. Le meilleur de la semaine gagne le titre.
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
            <h2>Ton joueur ce soir</h2>
            <span className="discret">{aVenir.length ? `${aVenir.length} match${aVenir.length > 1 ? 's' : ''} à venir` : ''}</span>
          </div>
          {!moi ? (
            <div className="province-invite">
              <p>Connecte-toi pour jouer. C’est gratuit, et ton pseudo apparaît au classement public.</p>
              <button type="button" className="bouton-principal large" onClick={() => naviguer('/')}>
                Me connecter pour jouer
              </button>
            </div>
          ) : monChoix === undefined ? (
            <div className="squelette petit" />
          ) : monChoix ? (
            <>
              <MonJoueur choix={monChoix} match={matchDuChoix} verrouille={verrouille} onChanger={() => setChoisir(true)} peutChanger={!verrouille && aVenir.length > 0} />
              <JokerProvince choix={monChoix} verrouille={verrouille} ailleurs={jokersAilleurs} onJoker={jouerJoker} />
            </>
          ) : aVenir.length ? (
            <button type="button" className="bouton-principal large pulse" onClick={() => setChoisir(true)}>
              Choisir mon joueur
            </button>
          ) : (
            <p className="note">Pas de match à venir aujourd’hui. Reviens demain!</p>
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
          matchs={aVenir}
          actuel={monChoix}
          onFermer={() => setChoisir(false)}
          onChoisi={() => {
            setChoisir(false)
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
  return (
    <details className="province-pointage">
      <summary>Comment on compte les points</summary>
      <ul>
        {LIGNES_POINTAGE.map(([nom, v], i) => (
          <li key={nom}>
            <span>{nom}</span>
            <b>{i < 2 ? `${pts(v)} pt${v > 1 ? 's' : ''}` : `+${pts(v)}`}</b>
          </li>
        ))}
      </ul>
      <p className="discret">
        Les bonus s’ajoutent : un but en avantage numérique vaut 2 + 1 = 3 pts. Les tirs de barrage ne comptent pas.
      </p>
      <p className="discret">Joker x2 : 2 par saison. Il double tes points d’un soir.</p>
    </details>
  )
}

function MonJoueur({ choix, match, verrouille, onChanger, peutChanger }) {
  const direct = match && estEnDirect(match)
  const detail = direct ? detailProvince(match.buts, choix.joueur_nhl_id) : null
  const provisoires = detail ? { ...detail, points: detail.points * (choix.joker ? 2 : 1) } : null
  return (
    <div className="mon-joueur-province">
      <Photo nhlId={choix.joueur_nhl_id} abbrev={choix.equipe} taille={64} />
      <div>
        <b className="mon-joueur-nom">{choix.joueur_nom}</b>
        <span className="discret">
          {choix.points !== null && choix.points !== undefined
            ? `${choix.buts} B, ${choix.passes} A`
            : direct
              ? 'En direct'
              : verrouille
                ? 'Match commencé'
                : `${choix.equipe}, match à ${heure(choix.debut)}`}
        </span>
      </div>
      <span className="mon-joueur-points">
        {choix.points !== null && choix.points !== undefined ? (
          <>
            <b>{pts(choix.points)}</b> pts
          </>
        ) : provisoires ? (
          <>
            <b>{pts(provisoires.points)}</b> pts
          </>
        ) : peutChanger ? (
          <button type="button" className="bouton-secondaire" onClick={onChanger}>
            Changer
          </button>
        ) : null}
      </span>
    </div>
  )
}

// Joker x2 : 2 par saison, jusqu'au début du match.
const JOKERS_PROVINCE = 2
function JokerProvince({ choix, verrouille, ailleurs, onJoker }) {
  const [envoi, setEnvoi] = useState(false)
  if (ailleurs === null) return null
  const restants = Math.max(0, JOKERS_PROVINCE - ailleurs)
  const basculer = async (v) => {
    setEnvoi(true)
    await onJoker(v)
    setEnvoi(false)
  }
  if (choix.joker) {
    return (
      <div className="joker-province actif">
        <span className="joker-province-pastille">x2</span>
        <span className="joker-province-texte">
          <b>Joker joué</b>
          <span className="discret">{verrouille ? 'Tes points de ce soir comptent double.' : 'Tes points comptent double. Tu peux le retirer avant le match.'}</span>
        </span>
        {!verrouille && (
          <button type="button" className="bouton-secondaire" disabled={envoi} onClick={() => basculer(false)}>
            Retirer
          </button>
        )}
      </div>
    )
  }
  if (verrouille) return null
  return (
    <div className="joker-province">
      <span className="joker-province-pastille">x2</span>
      <span className="joker-province-texte">
        <b>Joker</b>
        <span className="discret">
          {restants > 0 ? `Double tes points ce soir. Il t’en reste ${restants} sur ${JOKERS_PROVINCE} cette saison.` : `Tes ${JOKERS_PROVINCE} jokers sont joués cette saison.`}
        </span>
      </span>
      {restants > 0 && (
        <button type="button" className="bouton-secondaire" disabled={envoi} onClick={() => basculer(true)}>
          Jouer
        </button>
      )}
    </div>
  )
}

// Choisir : un match à venir, puis un joueur d'une des deux équipes.
function ChoixProvince({ matchs, actuel, onFermer, onChoisi }) {
  const { toast, lumiere } = useEffets()
  const [match, setMatch] = useState(matchs[0] || null)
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
      toast(`${j.nom} est ton joueur ce soir!`)
      onChoisi()
    } catch (e) {
      toast(e.message, 'erreur')
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <Feuille ouverte onFermer={onFermer} titre={actuel ? 'Changer mon joueur' : 'Choisir mon joueur'}>
        <div className="province-matchs" role="tablist" aria-label="Matchs à venir">
          {matchs.map((m) => (
            <button
              key={m.id}
              type="button"
              role="tab"
              aria-selected={match?.id === m.id}
              className={match?.id === m.id ? 'actif' : ''}
              onClick={() => {
                setMatch(m)
                setEquipe(m.vis.abbrev)
              }}
            >
              <LogoEquipe abbrev={m.vis.abbrev} taille={22} />
              <span>@</span>
              <LogoEquipe abbrev={m.dom.abbrev} taille={22} />
              <span className="discret">{heure(m.debut || m.date)}</span>
            </button>
          ))}
        </div>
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
