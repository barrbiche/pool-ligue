import { useState } from 'react'
import { NOM_SITE } from '../lib/marque'
import { naviguer } from '../lib/routeur'
import { decompte, useMaintenant } from '../lib/temps'
import { Patinoire } from './Effets'
import { PastilleEquipe, PastilleMembre, Photo } from './Pastilles'
import Connexion from './Connexion'

// Page publique : ce que voit quelqu'un qui arrive sans compte.
export default function Accueil({ invitation }) {
  const [connexion, setConnexion] = useState(invitation ? 'inscription' : null)
  const [code, setCode] = useState('')
  const [saisieCode, setSaisieCode] = useState(false)

  if (connexion) {
    return (
      <Connexion
        modeInitial={connexion}
        invitation={invitation}
        onRetour={() => setConnexion(null)}
      />
    )
  }

  function allerAuCode(e) {
    e.preventDefault()
    const propre = code.trim().toUpperCase()
    if (/^[A-Z0-9]{6}$/.test(propre)) naviguer(`/rejoindre/${propre}`)
  }

  return (
    <div className="accueil">
      <header className="accueil-entete">
        <span className="marque">{NOM_SITE}</span>
        <nav className="accueil-liens" aria-label="Pages ouvertes à tous">
          {[
            ['/province', 'Pool de la province'],
            ['/scores', 'Scores'],
            ['/joueurs', 'Stats'],
          ].map(([chemin, libelle]) => (
            <a
              key={chemin}
              href={chemin}
              onClick={(e) => {
                e.preventDefault()
                naviguer(chemin)
              }}
            >
              {libelle}
            </a>
          ))}
        </nav>
        <button type="button" className="bouton-fantome" onClick={() => setConnexion('connexion')}>
          Se connecter
        </button>
      </header>

      <section className="accueil-heros">
        <Patinoire className="heros-patinoire" />
        <div className="heros-contenu">
          {invitation && (
            <p className="bandeau-invitation">
              Tu es invité dans un pool. Crée ton compte ou connecte-toi pour le rejoindre.
            </p>
          )}
          <h1 className="heros-titre">
            Ton pool de hockey, tous les soirs.
          </h1>
          <p className="heros-texte">
            Pas un pool que tu remplis en octobre pis que t’oublies. Avant chaque match de tes
            équipes, chacun choisit son joueur à tour de rôle, pis les points montent en direct.
          </p>
          <div className="heros-actions">
            <button type="button" className="bouton-principal" onClick={() => setConnexion('inscription')}>
              Créer mon pool
            </button>
            {saisieCode ? (
              <form className="saisie-code" onSubmit={allerAuCode}>
                <input
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="Code à 6 caractères"
                  maxLength={6}
                  autoCapitalize="characters"
                  autoCorrect="off"
                  spellCheck={false}
                  aria-label="Code d'invitation"
                  autoFocus
                />
                <button type="submit" className="bouton-secondaire">
                  Rejoindre
                </button>
              </form>
            ) : (
              <button type="button" className="bouton-secondaire" onClick={() => setSaisieCode(true)}>
                J’ai un code d’invitation
              </button>
            )}
          </div>
          <div className="rondelle" aria-hidden="true" />
        </div>
        <DemoTableau />
      </section>

      <section className="accueil-section">
        <h2>Un pool qui bouge tous les jours</h2>
        <ol className="etapes">
          <li>
            <h3>Crée ton pool</h3>
            <p>
              Choisis tes équipes. Plus t’en prends, plus il y a de matchs : avec 3 ou 4 équipes, t’as un choix à faire
              presque tous les soirs.
            </p>
          </li>
          <li>
            <h3>Invite ta gang</h3>
            <p>Tu envoies un lien. Pas d’application à installer : ça marche dans le navigateur du cellulaire.</p>
          </li>
          <li>
            <h3>Choisis ton joueur</h3>
            <p>
              Avant chaque match, à ton tour, pis devine le pointage final pour des points en bonus. Celui qui choisit en
              premier passe dernier au match suivant.
            </p>
          </li>
          <li>
            <h3>Suis le match en direct</h3>
            <p>Tes points montent à chaque but, le classement bouge, pis tu niaises ta gang dans le vestiaire du pool.</p>
          </li>
        </ol>
        <p className="note accueil-province">
          Pas encore de pool? Le{' '}
          <a
            href="/province"
            onClick={(e) => {
              e.preventDefault()
              naviguer('/province')
            }}
          >
            pool de la province
          </a>{' '}
          : chaque soir, un joueur parmi tous les matchs de la LNH, contre tout le Québec.
        </p>
      </section>

      <section className="accueil-section">
        <h2>Le pointage</h2>
        <div className="pointage-led">
          <div>
            <span className="led-chiffre">2</span>
            <span>points par but</span>
          </div>
          <div>
            <span className="led-chiffre">1</span>
            <span>point par passe</span>
          </div>
          <div>
            <span className="led-chiffre">+3</span>
            <span>pour un tour du chapeau</span>
          </div>
          <div>
            <span className="led-chiffre">+2</span>
            <span>pour le pointage final deviné</span>
          </div>
        </div>
        <p className="note">
          Tu oublies de choisir? On te donne ton joueur du match d’avant, ou le meilleur pointeur encore libre.
        </p>
      </section>

      <section className="accueil-section deux-colonnes">
        <div>
          <h2>Saison régulière</h2>
          <p>Le pool suit tes équipes du début à la fin de la saison. Tu peux le partir n’importe quand.</p>
        </div>
        <div>
          <h2>Séries éliminatoires</h2>
          <p>
            Ton équipe se fait sortir? Le créateur du pool la remplace par une équipe encore en vie, et
            le pool continue jusqu’à la coupe.
          </p>
        </div>
      </section>

      <footer className="accueil-pied">
        <button type="button" className="bouton-principal" onClick={() => setConnexion('inscription')}>
          Créer mon pool
        </button>
        <p>{NOM_SITE} est un site de partisans indépendant, sans lien avec la Ligue nationale de hockey ni ses équipes.</p>
        <p>
          <a
            href="/confidentialite"
            onClick={(e) => {
              e.preventDefault()
              naviguer('/confidentialite')
            }}
          >
            Politique de confidentialité
          </a>
        </p>
      </footer>
    </div>
  )
}

// Tableau de démonstration : un vrai décompte, des choix fictifs.
const DEPART_DEMO = Date.now() + (2 * 3600 + 13 * 60 + 41) * 1000
const DEMO = [
  { pseudo: 'Sylvie', couleur: '#1F5FBF', joueur: 'N. Suzuki', numero: 14, id: 8480018 },
  { pseudo: 'Marco', couleur: '#D7263D', joueur: 'L. Hutson', numero: 48, id: 8483457 },
  { pseudo: 'Ginette', couleur: '#E3A21A', joueur: null },
  { pseudo: 'Phil', couleur: '#1B998B', joueur: null },
]

function DemoTableau() {
  const maintenant = useMaintenant(1000)
  const ecran = decompte(DEPART_DEMO - maintenant).texte
  return (
    <div className="demo" aria-label="Exemple d'un match dans un pool">
      <div className="tableau compact">
        <div className="tableau-equipe">
          <PastilleEquipe abbrev="MTL" taille="grande" />
        </div>
        <div className="tableau-centre">
          <div className="led">
            <span className="led-fond" aria-hidden="true">88:88:88</span>
            <span className="led-texte">{ecran}</span>
          </div>
          <span className="tableau-legende">Ce soir, 19 h</span>
        </div>
        <div className="tableau-equipe">
          <PastilleEquipe abbrev="TOR" taille="grande" />
        </div>
      </div>
      <ol className="ordre ordre-demo">
        {DEMO.map((m, i) => (
          <li key={m.pseudo} className={i === 2 ? 'a-son-tour' : ''}>
            <span className="ordre-rang">{i + 1}</span>
            <PastilleMembre couleur={m.couleur} pseudo={m.pseudo} taille={26} />
            <span className="ordre-nom">{m.pseudo}</span>
            {m.joueur ? (
              <span className="ordre-joueur">
                <Photo nhlId={m.id} numero={m.numero} abbrev="MTL" taille={30} />
                {m.joueur}
              </span>
            ) : (
              <span className="ordre-attente">{i === 2 ? 'À son tour' : 'En attente'}</span>
            )}
          </li>
        ))}
      </ol>
    </div>
  )
}
