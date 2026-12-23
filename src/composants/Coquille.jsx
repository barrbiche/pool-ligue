import { supabase } from '../lib/supabase'
import { naviguer } from '../lib/routeur'
import { NOM_SITE } from '../lib/marque'
import BoutonNotifications from './BoutonNotifications'
import BandeauScores from './BandeauScores'
import CelebrationBut from './CelebrationBut'
import FiletSecurite from './FiletSecurite'
import PanneauInfos from './PanneauInfos'
import { BandeauConsentement, Pub } from './Pub'
import MenuComplet from './MenuComplet'
import { PAGES_AVEC_PUB } from '../lib/pubs'
import { Bandes, DecorArena, Foule } from './Decor'

// Menu principal : en bas de l'écran sur cellulaire, sur le côté sur ordi.
const SECTIONS = [
  { id: 'soir', libelle: 'Ce soir', chemin: '/', pages: ['accueil'], icone: 'M12 3v2M5.6 5.6l1.4 1.4M3 12h2M18.4 5.6 17 7M21 12h-2M7 17a5 5 0 1 1 10 0M3 21h18' },
  { id: 'pools', libelle: 'Pools', chemin: '/pools', pages: ['pools', 'pool', 'creer', 'rejoindre'], icone: 'M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM2 20a6 6 0 0 1 12 0M17 11a2.5 2.5 0 1 0 0-5M16 14a5 5 0 0 1 6 6' },
  { id: 'province', libelle: 'Province', chemin: '/province', pages: ['province'], icone: 'M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4ZM17 6h3a3 3 0 0 1-3 4M7 6H4a3 3 0 0 0 3 4' },
  { id: 'scores', libelle: 'Scores', chemin: '/scores', pages: ['scores'], icone: 'M3 6h18v12H3zM12 6v12M7 10v4M17 10v4' },
  { id: 'joueurs', libelle: 'Joueurs', chemin: '/joueurs', pages: ['joueurs', 'joueur', 'blesses'], icone: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21a8 8 0 0 1 16 0' },
  { id: 'classement', libelle: 'Classement', chemin: '/classement', pages: ['classement'], icone: 'M6 20V10M12 20V4M18 20v-7' },
]

// Pages qui ont le panneau d'infos (à droite sur grand écran). Sur cellulaire,
// il s'affiche sous la page seulement là où il ne l'allonge pas trop.
const AVEC_PANNEAU = ['pools', 'scores', 'joueurs', 'classement', 'joueur', 'province']
// Sans compte : seulement les pages ouvertes, plus un lien pour se connecter
const SECTIONS_VISITEUR = ['province', 'scores', 'joueurs', 'classement']
const CONNEXION = { id: 'connexion', libelle: 'Connexion', chemin: '/', pages: [], icone: 'M10 17l5-5-5-5M15 12H3M14 3h5a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-5' }
const PANNEAU_EN_BAS = ['pools', 'scores', 'classement']
// Sur cellulaire (connecté), le menu du bas garde 4 pages + Menu, qui ouvre
// le menu complet; ces pages-là y sont.
const SEULEMENT_ORDI = ['joueurs', 'classement']
const PAGES_DU_MENU = ['joueurs', 'joueur', 'classement', 'blesses', 'confidentialite']

export default function Coquille({ page, moi, children }) {
  const panneau = AVEC_PANNEAU.includes(page)
  return (
    <div className="coquille">
      <DecorArena />
      <nav className="nav-principale" aria-label="Menu principal">
        <span className="marque nav-marque">{NOM_SITE}</span>
        <div className="nav-liens">
          {(moi ? SECTIONS : [...SECTIONS.filter((s) => SECTIONS_VISITEUR.includes(s.id)), CONNEXION]).map((s) => {
            const actif = s.pages.includes(page)
            const classes = [actif ? 'actif' : '', moi && SEULEMENT_ORDI.includes(s.id) ? 'seulement-ordi' : ''].filter(Boolean).join(' ')
            return (
              <a
                key={s.id}
                href={s.chemin}
                className={classes}
                aria-current={actif ? 'page' : undefined}
                onClick={(e) => {
                  e.preventDefault()
                  naviguer(s.chemin)
                }}
              >
                <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
                  <path d={s.icone} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span>{s.libelle}</span>
              </a>
            )
          })}
          {moi && <MenuComplet moi={moi} variante="nav" className="seulement-cell" actif={PAGES_DU_MENU.includes(page)} />}
        </div>
        <div className="nav-bas">
          {moi ? (
            <>
              <BoutonNotifications />
              <button type="button" className="bouton-fantome" onClick={() => supabase.auth.signOut()}>
                Déconnexion
              </button>
            </>
          ) : (
            <button type="button" className="bouton-principal" onClick={() => naviguer('/')}>
              Se connecter
            </button>
          )}
          <a
            className="lien-discret"
            href="/confidentialite"
            onClick={(e) => {
              e.preventDefault()
              naviguer('/confidentialite')
            }}
          >
            Confidentialité
          </a>
        </div>
      </nav>
      <div className="coquille-contenu">
        <Foule />
        <FiletSecurite>
          <BandeauScores />
        </FiletSecurite>
        {/* Sur ordi : plus de barre à gauche, le nom du site et le bouton Menu en
            haut de chaque page (l'accueil a déjà son bouton à côté de Salut). */}
        {!(moi && page === 'accueil') && (
          <header className="barre-ordi">
            <a
              href="/"
              className="marque"
              onClick={(e) => {
                e.preventDefault()
                naviguer('/')
              }}
            >
              {NOM_SITE}
            </a>
            <div className="barre-ordi-actions">
              <MenuComplet moi={moi} />
              {!moi && (
                <button type="button" className="bouton-entete" onClick={() => naviguer('/')}>
                  Se connecter
                </button>
              )}
            </div>
          </header>
        )}
        <div className={`zone-page${panneau ? ' avec-panneau' : ''}${PANNEAU_EN_BAS.includes(page) ? ' panneau-en-bas' : ''}`}>
          <div key={page} className="entree-page">
            <FiletSecurite key={page}>{children}</FiletSecurite>
            {PAGES_AVEC_PUB.includes(page) && (
              <FiletSecurite>
                <Pub key={window.location.pathname} emplacement="bandeau" />
              </FiletSecurite>
            )}
          </div>
          {panneau && (
            <FiletSecurite>
              <PanneauInfos moi={moi} page={page} />
            </FiletSecurite>
          )}
        </div>
        <Bandes />
      </div>
      <FiletSecurite>
        <CelebrationBut />
      </FiletSecurite>
      <FiletSecurite>
        <BandeauConsentement />
      </FiletSecurite>
    </div>
  )
}
