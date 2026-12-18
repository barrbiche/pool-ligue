import { equipe } from '../../netlify/functions/_equipes.js'
import { decompte, heure, useMaintenant } from '../lib/temps'
import { etatMatch, estEnDirect, estFini } from '../lib/direct'
import { naviguer } from '../lib/routeur'
import { LogoEquipe, Photo } from './Pastilles'

// Le match le plus intéressant pour toi : en direct avec une de tes équipes,
// sinon le prochain de tes équipes, sinon le premier en direct.
export function choisirVedette(matchs, suivies) {
  const miens = (m) => !!suivies && (suivies.has(m.vis.abbrev) || suivies.has(m.dom.abbrev))
  return (
    matchs.find((m) => estEnDirect(m) && miens(m)) ||
    matchs.find((m) => !estFini(m) && miens(m)) ||
    matchs.find(miens) ||
    matchs.find(estEnDirect) ||
    matchs.find((m) => !estFini(m)) ||
    matchs[0] ||
    null
  )
}

// Grand écran d'aréna (jumbotron) en haut de la page Ce soir.
export default function MatchVedette({ match }) {
  const maintenant = useMaintenant(1000)
  if (!match) return null
  const direct = estEnDirect(match)
  const fini = estFini(match)
  const avant = !direct && !fini
  const ecran = avant ? decompte(new Date(match.debut) - maintenant).texte : `${match.vis.score ?? 0}  ${match.dom.score ?? 0}`
  const derniers = match.buts.slice(-3).reverse()

  return (
    <button
      type="button"
      className={`vedette${direct ? ' en-direct' : ''}`}
      style={{ '--club-vis': equipe(match.vis.abbrev).couleur, '--club-dom': equipe(match.dom.abbrev).couleur }}
      onClick={() => naviguer(`/scores?match=${match.id}`)}
    >
      <span className="vedette-projecteurs" aria-hidden="true" />
      <span className="vedette-etiquette">
        {direct ? (
          <>
            <span className="point-direct" aria-hidden="true" /> En direct
          </>
        ) : fini ? (
          'Final'
        ) : (
          'Match vedette'
        )}
      </span>
      <span className="vedette-equipes">
        {[match.vis, match.dom].map((t, i) => (
          <span key={t.abbrev} className={`vedette-equipe ${i === 0 ? 'gauche' : 'droite'}`}>
            <LogoEquipe abbrev={t.abbrev} taille={92} />
            <span className="vedette-abbrev">{t.abbrev}</span>
            <span className="vedette-nom">{equipe(t.abbrev).ville}</span>
          </span>
        ))}
        <span className="vedette-centre">
          <span className="led vedette-led">
            <span className="led-fond" aria-hidden="true">
              {ecran.replace(/[0-9A-Z]/g, '8')}
            </span>
            <span className="led-texte">{ecran}</span>
          </span>
          <span className="vedette-etat">{avant ? `Ce soir, ${heure(match.debut)}` : etatMatch(match, heure)}</span>
          {!avant && match.vis.tirs !== null && (
            <span className="vedette-tirs">
              Tirs {match.vis.tirs} – {match.dom.tirs}
            </span>
          )}
        </span>
      </span>
      {derniers.length > 0 && (
        <span className="vedette-buts">
          {derniers.map((b, i) => (
            <span key={`${b.temps}-${i}`} className="vedette-but">
              <Photo nhlId={b.joueur_id} abbrev={b.equipe} taille={30} />
              <span>
                <strong>{b.joueur}</strong>
                <span className="discret">
                  {' '}
                  {b.periode === 1 ? '1re' : `${b.periode}e`}, {b.temps}
                </span>
              </span>
            </span>
          ))}
        </span>
      )}
    </button>
  )
}
