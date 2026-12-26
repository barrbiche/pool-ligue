import { libelleSaison, pts } from '../lib/format'
import { naviguer } from '../lib/routeur'

const noms = (liste) => (liste.length < 2 ? liste[0] : `${liste.slice(0, -1).join(', ')} et ${liste[liste.length - 1]}`)

// Une bannière de champion, comme celles accrochées au plafond des arénas.
export function BanniereChampion({ pool, champions, points, grande = false, onClick }) {
  const Balise = onClick ? 'button' : 'div'
  return (
    <Balise
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`banniere banniere-champion${grande ? ' grande' : ''}`}
      style={{ '--couleur': champions.length === 1 ? champions[0].couleur : '#8a6d1d', '--i': 0 }}
    >
      <div className="banniere-tissu">
        <span className="banniere-icone" aria-hidden="true">
          🏆
        </span>
        <span className="banniere-titre">{champions.length > 1 ? 'Champions' : 'Champion'}</span>
        <span className="banniere-gagnant">{noms(champions.map((c) => c.pseudo))}</span>
        <span className="banniere-detail">
          {pool.nom}
          <br />
          {libelleSaison(pool.saison)}, {pts(points)} pts
        </span>
      </div>
    </Balise>
  )
}

// Le Temple de la renommée : les champions de tous mes pools terminés.
export default function Temple({ pools }) {
  const termines = pools.filter((p) => p.statut !== 'actif' && p.champions?.length)
  return (
    <section className="temple" aria-labelledby="titre-temple">
      <div className="voute-entete">
        <h2 id="titre-temple">Temple de la renommée</h2>
        {termines.length > 0 && (
          <span className="discret">
            {termines.length} champion{termines.length > 1 ? 's' : ''}
          </span>
        )}
      </div>
      {termines.length === 0 ? (
        <div className="temple-vide">
          <span className="banniere-fantome" aria-hidden="true" />
          <p className="note">
            Quand un pool se termine, son champion a sa bannière ici, pour toujours. Le créateur termine le pool dans l’onglet
            Pool.
          </p>
        </div>
      ) : (
        <ul className="bannieres">
          {termines.map((p) => (
            <li key={p.id}>
              <BanniereChampion pool={p} champions={p.champions} points={p.pointsChampion} onClick={() => naviguer(`/pool/${p.id}?onglet=classement`)} />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
