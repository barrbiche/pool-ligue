import { useMemo } from 'react'
import { manchettes as ecrireManchettes } from '../lib/une'
import { jourCourt } from '../lib/temps'

// La une du pool : les manchettes du dernier match, comme un journal.
export default function LaUne({ donnees, compacte = false }) {
  const { match, manchettes } = useMemo(() => ecrireManchettes(donnees), [donnees])
  if (!match || !manchettes.length) return null
  const [grande, ...breves] = manchettes
  return (
    <section className={`la-une${compacte ? ' compacte' : ''}`} aria-labelledby={compacte ? undefined : 'titre-une'}>
      <header className="une-entete">
        <span className="une-journal">La Une du pool</span>
        <span className="une-date">
          Après {match.equipe_vis} {match.score_vis}–{match.score_dom} {match.equipe_dom}, {jourCourt(match.date_match)}
        </span>
      </header>
      <h2 className="une-titre" id={compacte ? undefined : 'titre-une'}>
        <span aria-hidden="true">{grande.icone}</span> {grande.titre}
      </h2>
      <p className="une-texte">{grande.texte}</p>
      {!compacte && breves.length > 0 && (
        <ul className="une-breves">
          {breves.map((b) => (
            <li key={b.titre}>
              <span aria-hidden="true">{b.icone}</span>
              <span>
                <b>{b.titre}</b> {b.texte}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
