import { decompte, jour, heure, useMaintenant } from '../lib/temps'
import { equipe } from '../../netlify/functions/_equipes.js'
import { PastilleEquipe } from './Pastilles'

// Le tableau indicateur de l'aréna : les deux équipes, et au centre un
// afficheur à points lumineux (décompte avant le match, ou pointage final).
export function Tableau({ match, compact = false }) {
  const maintenant = useMaintenant(1000)
  const debut = new Date(match.date_match).getTime()
  const enCours = match.statut === 'a_venir' && maintenant >= debut
  const fini = match.statut === 'termine'
  const annule = match.statut === 'annule'

  let ecran
  let legende
  if (fini) {
    ecran = `${match.score_vis ?? '-'}  ${match.score_dom ?? '-'}`
    legende = 'Final'
  } else if (annule) {
    ecran = '--:--'
    legende = 'Annulé'
  } else if (enCours) {
    ecran = 'LIVE'
    legende = 'En cours, points calculés après le match'
  } else {
    ecran = decompte(debut - maintenant).texte
    legende = `${jour(match.date_match)}, ${heure(match.date_match)}`
  }

  return (
    <div className={`tableau${compact ? ' compact' : ''}${enCours ? ' en-direct' : ''}`}>
      <div className="tableau-equipe">
        <PastilleEquipe abbrev={match.equipe_vis} taille="grande" />
        <span className="tableau-ville">{equipe(match.equipe_vis).nom}</span>
      </div>
      <div className="tableau-centre">
        {match.numero_serie ? <span className="tableau-serie">Match {match.numero_serie}</span> : null}
        <div className="led" aria-label={legende}>
          <span className="led-fond" aria-hidden="true">
            {ecran.replace(/[0-9A-Z]/g, '8')}
          </span>
          <span className="led-texte">{ecran}</span>
        </div>
        <span className="tableau-legende">{legende}</span>
      </div>
      <div className="tableau-equipe">
        <PastilleEquipe abbrev={match.equipe_dom} taille="grande" />
        <span className="tableau-ville">{equipe(match.equipe_dom).nom}</span>
      </div>
    </div>
  )
}
