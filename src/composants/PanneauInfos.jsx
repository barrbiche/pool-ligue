import { useMemo, useState } from 'react'
import { naviguer } from '../lib/routeur'
import { useDonnees } from '../lib/useDonnees'
import { useResumePools } from '../lib/resumePools'
import { useScoresDuJour } from '../lib/scoresDuJour'
import { estEnDirect, estFini } from '../lib/direct'
import { nomCourt, rangFr } from '../lib/format'
import { equipe } from '../../netlify/functions/_equipes.js'
import { LogoEquipe, Photo } from './Pastilles'
import { Pub } from './Pub'
import StatutPool from './StatutPool'

// Le panneau d'infos : à droite sur grand écran, sous la page ailleurs.
// Tes pools, les derniers buts de la soirée et les meneurs de la LNH.
export default function PanneauInfos({ moi, page }) {
  return (
    <aside className="panneau-infos" aria-label="En un coup d’œil">
      {moi && page !== 'pools' && <TesPoolsMini moi={moi} />}
      <DerniersButs />
      <MeneursMini />
      <Pub key={page} emplacement="panneau" media="(min-width: 1280px)" />
    </aside>
  )
}

function Lien({ vers, children, className = 'lien-section' }) {
  return (
    <a
      href={vers}
      className={className}
      onClick={(e) => {
        e.preventDefault()
        naviguer(vers)
      }}
    >
      {children}
    </a>
  )
}

function TesPoolsMini({ moi }) {
  const { pools } = useResumePools(moi)
  const scores = useScoresDuJour()
  const actifs = (pools || []).filter((p) => p.statut === 'actif').slice(0, 4)
  if (pools && !actifs.length) return null
  return (
    <section className="carte-info">
      <div className="carte-info-entete">
        <h2>Tes pools</h2>
        <Lien vers="/pools">Tous</Lien>
      </div>
      {!pools ? (
        <div className="squelette petit" />
      ) : (
        <ul className="infos-pools">
          {actifs.map((p) => (
            <li key={p.id}>
              <button type="button" onClick={() => naviguer(`/pool/${p.id}`)}>
                <span className="infos-pool-haut">
                  <span className="infos-pool-nom">{p.nom}</span>
                  <span className="infos-pool-rang">
                    <b>{rangFr(p.rang)}</b> <span className="discret">{p.mesPoints} pts</span>
                  </span>
                </span>
                <StatutPool pool={p} moi={moi} matchsDuJour={scores.donnees?.matchs || []} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

// Les buts les plus récents : matchs en direct d'abord, puis les matchs finis.
export function DerniersButs() {
  const { donnees } = useScoresDuJour()
  const buts = useMemo(() => {
    const matchs = [...(donnees?.matchs || [])]
      .filter((m) => estEnDirect(m) || estFini(m))
      .sort((a, b) => estEnDirect(b) - estEnDirect(a))
    return matchs.flatMap((m) => [...(m.buts || [])].reverse().map((b) => ({ ...b, match: m }))).slice(0, 6)
  }, [donnees])
  if (!buts.length) return null
  return (
    <section className="carte-info">
      <div className="carte-info-entete">
        <h2>Derniers buts</h2>
        <Lien vers="/scores">Scores</Lien>
      </div>
      <ol className="infos-buts">
        {buts.map((b, i) => {
          const m = b.match
          const direct = estEnDirect(m)
          return (
            <li key={`${m.id}-${b.periode}-${b.temps}-${i}`} style={{ '--club': equipe(b.equipe).couleur }}>
              <Photo nhlId={b.joueur_id} abbrev={b.equipe} taille={42} />
              <span className="infos-but-texte">
                <Lien vers={`/joueur/${b.joueur_id}`} className="infos-but-nom">
                  {nomCourt(b.joueur)}
                  {b.total ? <span className="discret"> ({b.total})</span> : null}
                </Lien>
                <span className="discret">
                  {b.passes?.length ? `Passes : ${b.passes.map((p) => nomCourt(p.nom)).join(', ')}` : 'Sans aide'}
                </span>
              </span>
              <span className="infos-but-score">
                <span className="infos-but-equipes">
                  <LogoEquipe abbrev={m.vis.abbrev} taille={18} />
                  <b>
                    {b.score_vis}–{b.score_dom}
                  </b>
                  <LogoEquipe abbrev={m.dom.abbrev} taille={18} />
                </span>
                <span className={direct ? 'infos-but-quand direct' : 'infos-but-quand'}>
                  {b.type_periode === 'OT' ? 'Prol.' : `${b.periode}${b.periode === 1 ? 're' : 'e'}`}, {b.temps}
                </span>
              </span>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

const CATEGORIES = [
  { id: 'pts', libelle: 'Points' },
  { id: 'b', libelle: 'Buts' },
  { id: 'a', libelle: 'Passes' },
]

function MeneursMini() {
  const { donnees } = useDonnees('joueurs-lnh?type=saison', 0, 30 * 60e3)
  const [cat, setCat] = useState('pts')
  const liste = useMemo(
    () => (donnees?.joueurs || []).slice().sort((x, y) => y[cat] - x[cat] || y.pts - x.pts).slice(0, 5),
    [donnees, cat]
  )
  return (
    <section className="carte-info">
      <div className="carte-info-entete">
        <h2>Meneurs LNH</h2>
        <Lien vers="/joueurs">Joueurs</Lien>
      </div>
      <div className="bascule petite infos-bascule" role="tablist">
        {CATEGORIES.map((c) => (
          <button key={c.id} type="button" role="tab" aria-selected={cat === c.id} className={cat === c.id ? 'actif' : ''} onClick={() => setCat(c.id)}>
            {c.libelle}
          </button>
        ))}
      </div>
      {!donnees ? (
        <div className="squelette petit" />
      ) : (
        <ol className="infos-meneurs">
          {liste.map((j, i) => (
            <li key={j.id} className={i === 0 ? 'premier' : ''} style={{ '--club': equipe(j.equipe).couleur }}>
              <Lien vers={`/joueur/${j.id}`} className="infos-meneur">
                <span className="infos-meneur-rang">{i + 1}</span>
                <Photo nhlId={j.id} photo={j.photo} abbrev={j.equipe} taille={i === 0 ? 58 : 38} />
                <span className="infos-meneur-nom">
                  <span>{i === 0 ? j.nom : nomCourt(j.nom)}</span>
                  <span className="discret">{equipe(j.equipe).nom}</span>
                </span>
                <span className="infos-meneur-valeur">{j[cat]}</span>
              </Lien>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
