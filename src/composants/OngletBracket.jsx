import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { appelFonction, lireFonction } from '../lib/api'
import { NOMS_RONDE, POINTS_RONDE, classementBracket, pointsPrediction } from '../lib/bracket'
import { jourCourt, heure } from '../lib/temps'
import { useEffets } from './Effets'
import { LogoEquipe, PastilleMembre } from './Pastilles'

// Le bracket des séries : on prédit le gagnant et le nombre de matchs de
// chaque série avant son premier match. Un classement à part du pool.
export default function OngletBracket({ donnees, moi }) {
  const { pool, membres, parId } = donnees
  const [bracket, setBracket] = useState(null)
  const [erreur, setErreur] = useState('')
  const [predictions, setPredictions] = useState([])
  const [faits, setFaits] = useState([])

  const chargerPredictions = useCallback(async () => {
    const [{ data, error }, f] = await Promise.all([
      supabase.from('pl_bracket').select('user_id, lettre, gagnant, matchs').eq('pool_id', pool.id).eq('saison', pool.saison),
      supabase.rpc('pl_bracket_faits', { p_pool: pool.id }),
    ])
    if (!error) setPredictions(data || [])
    setFaits(f.error ? [] : f.data || [])
  }, [pool.id, pool.saison])

  useEffect(() => {
    let vivant = true
    lireFonction(`bracket?saison=${pool.saison}`, 60e3)
      .then((b) => vivant && setBracket(b))
      .catch((e) => vivant && setErreur(e.message))
    chargerPredictions()
    return () => {
      vivant = false
    }
  }, [pool.saison, chargerPredictions])

  const classement = useMemo(
    () => (bracket?.ouvert ? classementBracket(membres, bracket.series, predictions) : []),
    [bracket, membres, predictions]
  )

  if (erreur) return <p className="erreur">{erreur}</p>
  if (!bracket) return <div className="squelette grand" aria-busy="true" />

  if (!bracket.ouvert) {
    return (
      <div className="bracket-attente">
        <div className="bracket-fantome" aria-hidden="true">
          {[8, 4, 2, 1].map((n, i) => (
            <div key={i} className="colonne-fantome">
              {Array.from({ length: n }, (_, k) => (
                <span key={k} />
              ))}
            </div>
          ))}
        </div>
        <h2>Le bracket ouvre au début des séries</h2>
        <p>
          Dès que l’horaire d’une série est connu, chacun prédit qui va gagner et en combien de matchs. Les prédictions se
          ferment au premier match de la série.
        </p>
        <Regles />
      </div>
    )
  }

  const finies = bracket.series.filter((s) => s.gagnant).length
  return (
    <div className="bracket">
      {finies > 0 && (
        <section className="bloc">
          <div className="bloc-entete">
            <h2>Classement du bracket</h2>
            <span className="discret">
              {finies} série{finies > 1 ? 's' : ''} finie{finies > 1 ? 's' : ''}
            </span>
          </div>
          <ol className="classement-mini">
            {classement.map((c) => (
              <li key={c.user_id} className={c.user_id === moi ? 'moi' : ''}>
                <span className="classement-mini-rang">{c.rang}</span>
                <PastilleMembre couleur={c.couleur} pseudo={c.pseudo} taille={24} />
                <span className="classement-mini-nom">
                  <span>{c.pseudo}</span>
                  <span className="discret bracket-detail">
                    {c.bonnes} bonne{c.bonnes > 1 ? 's' : ''}, {c.exactes} exacte{c.exactes > 1 ? 's' : ''}
                  </span>
                </span>
                <span />
                <b className="classement-mini-points">{c.points}</b>
              </li>
            ))}
          </ol>
        </section>
      )}

      {[1, 2, 3, 4].map((ronde) => {
        const series = bracket.series.filter((s) => s.ronde === ronde)
        if (!series.length) return null
        return (
          <section key={ronde} className="ronde">
            <h2 className="ronde-titre">
              {NOMS_RONDE[ronde]} <span className="discret">{POINTS_RONDE[ronde]} pts par bonne équipe, +1 pour le nombre de matchs</span>
            </h2>
            <div className="grille-series">
              {series.map((s) => (
                <CarteSerie
                  key={s.lettre}
                  serie={s}
                  pool={pool}
                  moi={moi}
                  membres={membres}
                  parId={parId}
                  predictions={predictions.filter((p) => p.lettre === s.lettre)}
                  faits={faits.filter((f) => f.lettre === s.lettre).map((f) => f.user_id)}
                  recharger={chargerPredictions}
                />
              ))}
            </div>
          </section>
        )
      })}
      <Regles />
    </div>
  )
}

function Regles() {
  return (
    <ul className="regles-bracket">
      <li>Bonne équipe : 2 pts en 1re ronde, 3 en 2e ronde, 4 en finale d’association, 5 en finale de la Coupe.</li>
      <li>Bon nombre de matchs avec la bonne équipe : 1 pt de plus.</li>
      <li>Les prédictions des autres apparaissent au premier match de la série.</li>
      <li>Le bracket a son propre classement : il ne change pas les points du pool.</li>
    </ul>
  )
}

function CarteSerie({ serie, pool, moi, membres, parId, predictions, faits, recharger }) {
  const { toast, lumiere } = useEffets()
  const mienne = predictions.find((p) => p.user_id === moi)
  const [gagnant, setGagnant] = useState(mienne?.gagnant || null)
  const [matchs, setMatchs] = useState(mienne?.matchs || 6)
  const [envoi, setEnvoi] = useState(false)
  const ouverte = serie.haut && serie.bas && serie.debut && new Date(serie.debut) > new Date() && !serie.gagnant
  const commencee = serie.debut && new Date(serie.debut) <= new Date()
  const modifie = !mienne || mienne.gagnant !== gagnant || mienne.matchs !== matchs

  async function enregistrer() {
    setEnvoi(true)
    try {
      await appelFonction('bracket-choix', { pool_id: pool.id, lettre: serie.lettre, gagnant, matchs })
      lumiere()
      toast(`Prédiction enregistrée : ${gagnant} en ${matchs}`)
      recharger()
    } catch (e) {
      toast(e.message, 'erreur')
    } finally {
      setEnvoi(false)
    }
  }

  const ligneEquipe = (e) =>
    e ? (
      <button
        type="button"
        className={`serie-equipe${serie.gagnant === e.abbrev ? ' gagnante' : ''}${serie.gagnant && serie.gagnant !== e.abbrev ? ' eliminee' : ''}${ouverte && gagnant === e.abbrev ? ' choisie' : ''}`}
        disabled={!ouverte}
        onClick={() => setGagnant(e.abbrev)}
        aria-pressed={ouverte ? gagnant === e.abbrev : undefined}
      >
        <LogoEquipe abbrev={e.abbrev} taille={34} />
        <span className="serie-abbrev">
          {e.abbrev}
          {e.rang && <span className="discret"> {e.rang}</span>}
        </span>
        <span className="serie-victoires">{e.victoires}</span>
      </button>
    ) : (
      <span className="serie-equipe a-determiner">
        <span className="rondelle petite" aria-hidden="true" />
        <span className="discret">À déterminer</span>
      </span>
    )

  return (
    <article className={`carte-serie${ouverte ? ' ouverte' : ''}`}>
      {ligneEquipe(serie.haut)}
      {ligneEquipe(serie.bas)}
      <p className="serie-etat discret">
        {serie.gagnant
          ? `${serie.gagnant} gagne en ${serie.matchs}`
          : commencee
            ? `En cours, match ${serie.matchs + 1}`
            : serie.debut
              ? `1er match : ${jourCourt(serie.debut)}, ${heure(serie.debut)}`
              : 'Horaire à venir'}
      </p>

      {ouverte && (
        <div className="serie-prediction">
          <div className="serie-matchs" role="radiogroup" aria-label="En combien de matchs">
            {[4, 5, 6, 7].map((n) => (
              <button key={n} type="button" role="radio" aria-checked={matchs === n} className={matchs === n ? 'actif' : ''} onClick={() => setMatchs(n)}>
                {n}
              </button>
            ))}
          </div>
          <button type="button" className="bouton-principal large" disabled={!gagnant || !modifie || envoi} onClick={enregistrer}>
            {envoi ? 'Un instant…' : !gagnant ? 'Touche une équipe' : mienne && !modifie ? `${mienne.gagnant} en ${mienne.matchs} : enregistré` : `${gagnant} en ${matchs}`}
          </button>
          <span className="devine-pastilles serie-qui">
            {membres.map((m) => (
              <span key={m.user_id} className={faits.includes(m.user_id) || (m.user_id === moi && mienne) ? 'fait' : 'pas-fait'} title={m.pseudo}>
                <PastilleMembre couleur={m.couleur} pseudo={m.pseudo} taille={20} />
              </span>
            ))}
          </span>
        </div>
      )}

      {!ouverte && predictions.length > 0 && (
        <ul className="serie-predictions">
          {predictions.map((p) => {
            const m = parId[p.user_id]
            const pts = pointsPrediction(serie, p)
            return (
              <li key={p.user_id} className={p.user_id === moi ? 'moi' : ''}>
                <PastilleMembre couleur={m?.couleur || '#4a5a75'} pseudo={m?.pseudo || '?'} taille={20} />
                <span>{m?.pseudo || 'Ancien membre'}</span>
                <span className="serie-choix">
                  {p.gagnant} en {p.matchs}
                </span>
                {serie.gagnant && <b className={pts ? 'serie-points' : 'serie-points zero'}>{pts ? `+${pts}` : '0'}</b>}
              </li>
            )
          })}
        </ul>
      )}
    </article>
  )
}
