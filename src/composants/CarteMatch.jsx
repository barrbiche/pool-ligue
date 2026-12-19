import { couleurSurFonce, equipe } from '../../netlify/functions/_equipes.js'
import { etatMatch, estEnDirect, estFini } from '../lib/direct'
import { heure } from '../lib/temps'
import { LogoEquipe, LogoFiligrane } from './Pastilles'

// Carte d'un match de la LNH : les deux équipes, le pointage et l'état.
export default function CarteMatch({ match, onClick, compacte = false, children }) {
  const direct = estEnDirect(match)
  const fini = estFini(match)
  const avant = !direct && !fini
  const gagnant = fini ? (match.vis.score > match.dom.score ? 'vis' : 'dom') : null
  const Balise = onClick ? 'button' : 'div'

  return (
    <Balise
      type={onClick ? 'button' : undefined}
      className={`carte-match${direct ? ' en-direct' : ''}${fini ? ' finie' : ''}${compacte ? ' compacte' : ''}`}
      style={{
        '--club-vis': couleurSurFonce(equipe(match.vis.abbrev).couleur),
        '--club-dom': couleurSurFonce(equipe(match.dom.abbrev).couleur),
      }}
      onClick={onClick}
    >
      <span className="carte-match-filigranes" aria-hidden="true">
        <LogoFiligrane abbrev={match.vis.abbrev} />
        <LogoFiligrane abbrev={match.dom.abbrev} />
      </span>
      {[
        ['vis', match.vis],
        ['dom', match.dom],
      ].map(([cote, t]) => (
        <span key={cote} className={`carte-match-equipe${gagnant && gagnant !== cote ? ' perdante' : ''}`}>
          <LogoEquipe abbrev={t.abbrev} taille={compacte ? 30 : 36} />
          <span className="carte-match-nom">
            <span className="carte-match-abbrev">{t.abbrev}</span>
            {!compacte && <span className="discret">{equipe(t.abbrev).nom}</span>}
          </span>
          {!avant && <span className="carte-match-score">{t.score ?? 0}</span>}
        </span>
      ))}
      <span className="carte-match-etat">
        {direct && <span className="point-direct" aria-hidden="true" />}
        <span>{etatMatch(match, heure)}</span>
        {!avant && match.vis.tirs !== null && (
          <span className="discret carte-match-tirs">
            Tirs {match.vis.tirs}–{match.dom.tirs}
          </span>
        )}
        {match.serie && (
          <span className="discret carte-match-tirs">
            Match {match.serie.numero}
          </span>
        )}
      </span>
      {children}
    </Balise>
  )
}
