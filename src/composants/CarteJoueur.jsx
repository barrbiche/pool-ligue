import { equipe } from '../../netlify/functions/_equipes.js'
import { POSITIONS } from '../lib/format'
import { naviguer } from '../lib/routeur'
import { LogoEquipe, Photo } from './Pastilles'

// Carte de hockey à collectionner : photo, couleurs de l'équipe, et la stat
// sur un petit afficheur. Un reflet passe dessus au survol.
export default function CarteJoueur({ joueur, categorie, valeur }) {
  if (!joueur) return null
  const e = equipe(joueur.equipe)
  return (
    <a
      href={`/joueur/${joueur.id}`}
      className="carte-hockey"
      style={{ '--club': e.couleur }}
      onClick={(ev) => {
        ev.preventDefault()
        naviguer(`/joueur/${joueur.id}`)
      }}
    >
      <span className="carte-hockey-fond" aria-hidden="true">
        <span className="carte-hockey-filigrane">{joueur.equipe}</span>
      </span>
      <span className="carte-hockey-haut">
        <span className="carte-hockey-categorie">{categorie}</span>
        <span className="led carte-hockey-led">
          <span className="led-fond" aria-hidden="true">
            {String(valeur).replace(/\d/g, '8')}
          </span>
          <span className="led-texte">{valeur}</span>
        </span>
      </span>
      <span className="carte-hockey-photo">
        <Photo nhlId={joueur.id} photo={joueur.photo} abbrev={joueur.equipe} taille={150} libre />
      </span>
      <span className="carte-hockey-bas">
        <LogoEquipe abbrev={joueur.equipe} taille={28} />
        <span className="carte-hockey-nom">
          <strong>{joueur.nom}</strong>
          <span>{POSITIONS[joueur.position] || joueur.position}</span>
        </span>
      </span>
      <span className="carte-hockey-reflet" aria-hidden="true" />
    </a>
  )
}
