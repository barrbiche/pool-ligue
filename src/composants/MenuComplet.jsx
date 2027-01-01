import { useCallback, useState } from 'react'
import { supabase } from '../lib/supabase'
import { naviguer } from '../lib/routeur'
import { rangFr } from '../lib/format'
import { useResumePools } from '../lib/resumePools'
import { Feuille } from './Effets'
import BoutonNotifications from './BoutonNotifications'
import { useEstAdmin } from './QuartierGeneral'
import InstallerApp from './InstallerApp'

// Le menu complet : un bouton « Menu » qui ouvre toutes les pages du site,
// regroupées, avec un raccourci vers chacun de tes pools.
const GROUPES = [
  {
    titre: 'Ce soir',
    liens: [
      ['/', 'Accueil', 'Les matchs, tes pools et les stats de ce soir'],
      ['/scores', 'Scores', 'Tous les matchs, en direct'],
    ],
  },
  {
    titre: 'Stats de la LNH',
    liens: [
      ['/joueurs', 'Stats des joueurs', 'Points, buts, passes de tous les joueurs'],
      ['/classement', 'Classement de la LNH', 'Divisions, associations, ligue'],
      ['/blesses', 'Blessés', 'Les joueurs blessés de chaque équipe'],
    ],
  },
]

// variante « nav » : l'onglet Menu au bout du menu du bas, sur cellulaire.
export default function MenuComplet({ moi, variante = 'bouton', actif = false, className = '' }) {
  const [ouvert, setOuvert] = useState(false)
  const fermer = useCallback(() => setOuvert(false), [])
  const aller = (chemin) => {
    setOuvert(false)
    naviguer(chemin)
  }
  const icone = (taille) => (
    <svg width={taille} height={taille} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 7h16M4 12h16M4 17h16" fill="none" stroke="currentColor" strokeWidth={variante === 'nav' ? 1.8 : 2} strokeLinecap="round" />
    </svg>
  )
  return (
    <>
      {variante === 'nav' ? (
        <a
          href="#menu"
          role="button"
          className={`${className}${actif ? ' actif' : ''}`}
          aria-haspopup="dialog"
          aria-expanded={ouvert}
          onClick={(e) => {
            e.preventDefault()
            setOuvert(true)
          }}
        >
          {icone(22)}
          <span>Menu</span>
        </a>
      ) : (
        <button type="button" className="bouton-menu" aria-haspopup="dialog" aria-expanded={ouvert} onClick={() => setOuvert(true)}>
          {icone(18)}
          Menu
        </button>
      )}
      <Feuille ouverte={ouvert} onFermer={fermer} titre="Menu">
        {ouvert && <ContenuMenu moi={moi} aller={aller} />}
      </Feuille>
    </>
  )
}

// Une ligne courte : le nom de la page, et à droite un petit détail (rang).
function Lien({ chemin, titre, valeur, aller }) {
  return (
    <a
      href={chemin}
      className="menu-lien"
      onClick={(e) => {
        e.preventDefault()
        aller(chemin)
      }}
    >
      <span className="menu-lien-titre">{titre}</span>
      {valeur && <span className="menu-lien-valeur">{valeur}</span>}
    </a>
  )
}

function ContenuMenu({ moi, aller }) {
  const admin = useEstAdmin(moi)
  return (
    <nav className="menu-complet" aria-label="Toutes les pages">
      <section className={moi ? 'menu-deja-en-bas' : ''}>
        <h3>{GROUPES[0].titre}</h3>
        {GROUPES[0].liens
          .filter(([chemin]) => moi || chemin !== '/')
          .map(([chemin, titre]) => (
            <Lien key={chemin} chemin={chemin} titre={titre} aller={aller} />
          ))}
      </section>

      {moi && <SectionPools moi={moi} aller={aller} />}

      <section>
        <h3>{GROUPES[1].titre}</h3>
        {GROUPES[1].liens.map(([chemin, titre]) => (
          <Lien key={chemin} chemin={chemin} titre={titre} aller={aller} />
        ))}
      </section>

      <section>
        <h3>Ton compte</h3>
        {moi ? (
          <>
            <div className="menu-notif"><BoutonNotifications /></div>
            <InstallerApp />
            <Lien chemin="/ecris-nous" titre="Signaler un bug ou une idée" valeur="Bêta" aller={aller} />
            {admin && <Lien chemin="/qg" titre="Quartier général" valeur="Admin" aller={aller} />}
            <Lien chemin="/confidentialite" titre="Confidentialité" aller={aller} />
            <button type="button" className="menu-lien menu-deconnexion" onClick={() => supabase.auth.signOut()}>
              <span className="menu-lien-titre">Déconnexion</span>
            </button>
          </>
        ) : (
          <>
            <Lien chemin="/" titre="Se connecter ou s’enregistrer" aller={aller} />
            <Lien chemin="/confidentialite" titre="Confidentialité" aller={aller} />
          </>
        )}
      </section>
    </nav>
  )
}

function SectionPools({ moi, aller }) {
  const { pools } = useResumePools(moi)
  const actifs = (pools || []).filter((p) => p.statut === 'actif')
  return (
    <section>
      <h3>Tes pools</h3>
      {actifs.map((p) => (
        <Lien
          key={p.id}
          chemin={`/pool/${p.id}?onglet=classement`}
          titre={p.nom}
          valeur={`${rangFr(p.rang)}, ${p.mesPoints} pts`}
          aller={aller}
        />
      ))}
      <Lien chemin="/pools" titre="Gérer mes pools" aller={aller} />
      <Lien chemin="/creer" titre="Créer un pool" aller={aller} />
    </section>
  )
}
