import { useCallback, useState } from 'react'
import { useNouveauxButs, useScoresDuJour } from '../lib/scoresDuJour'
import { etatMatch, estEnDirect, estFini } from '../lib/direct'
import { heure } from '../lib/temps'
import { naviguer } from '../lib/routeur'
import { LogoEquipe } from './Pastilles'

// Bandeau de scores qui défile en haut du site, comme à la télé.
// Un match où un but vient d'être compté s'allume quelques secondes.
export default function BandeauScores() {
  const { donnees } = useScoresDuJour()
  const [allumes, setAllumes] = useState(() => new Set())
  const surBut = useCallback(({ match }) => {
    setAllumes((s) => new Set(s).add(match.id))
    setTimeout(() => setAllumes((s) => {
      const n = new Set(s)
      n.delete(match.id)
      return n
    }), 8000)
  }, [])
  useNouveauxButs(surBut)

  const matchs = donnees?.matchs || []
  if (!matchs.length) return null

  const elements = (cache) =>
    matchs.map((m) => {
      const avant = !estEnDirect(m) && !estFini(m)
      return (
        <a
          key={`${m.id}${cache ? '-b' : ''}`}
          href={`/scores?match=${m.id}`}
          tabIndex={cache ? -1 : undefined}
          aria-hidden={cache || undefined}
          className={`bandeau-match${estEnDirect(m) ? ' direct' : ''}${allumes.has(m.id) ? ' but' : ''}`}
          onClick={(e) => {
            e.preventDefault()
            naviguer(`/scores?match=${m.id}`)
          }}
        >
          <LogoEquipe abbrev={m.vis.abbrev} taille={20} />
          <span className="bandeau-abbrev">{m.vis.abbrev}</span>
          {!avant && <span className="bandeau-score">{m.vis.score}</span>}
          <span className="bandeau-sep">{avant ? '@' : '–'}</span>
          {!avant && <span className="bandeau-score">{m.dom.score}</span>}
          <span className="bandeau-abbrev">{m.dom.abbrev}</span>
          <LogoEquipe abbrev={m.dom.abbrev} taille={20} />
          <span className="bandeau-etat">
            {estEnDirect(m) && <span className="point-direct" aria-hidden="true" />}
            {etatMatch(m, heure)}
          </span>
        </a>
      )
    })

  return (
    <div className="bandeau-scores" role="region" aria-label="Scores du jour">
      <div className="bandeau-piste" style={{ '--duree': `${Math.max(24, matchs.length * 7)}s` }}>
        {elements(false)}
        {elements(true)}
      </div>
    </div>
  )
}
