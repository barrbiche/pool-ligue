import { useEffect, useState } from 'react'
import { supabase, messageErreur } from './lib/supabase'
import { lireRoute, naviguer, useChemin } from './lib/routeur'
import { NOM_SITE } from './lib/marque'
import { FournisseurEffets } from './composants/Effets'
import Accueil from './composants/Accueil'
import PagePublique from './composants/PagePublique'
import PageProvince from './composants/PageProvince'
import Confidentialite from './composants/Confidentialite'
import { NouveauMotDePasse } from './composants/Connexion'
import MesPools from './composants/MesPools'
import CreerPool from './composants/CreerPool'
import Rejoindre from './composants/Rejoindre'
import Pool from './composants/Pool'
import Coquille from './composants/Coquille'
import Joueurs from './composants/Joueurs'
import { PageJoueur } from './composants/FicheJoueur'
import CeSoir from './composants/CeSoir'
import Scores from './composants/Scores'
import Classement from './composants/Classement'
import PageBlesses from './composants/PageBlesses'
import QuartierGeneral from './composants/QuartierGeneral'

const CLE_INVITATION = 'invitation-en-attente'

function lireInvitation() {
  try {
    return localStorage.getItem(CLE_INVITATION)
  } catch {
    return null
  }
}

// Les pages que tout le monde peut voir, connecté ou non.
const PAGES_OUVERTES = ['scores', 'joueurs', 'classement', 'joueur', 'province', 'blesses', 'confidentialite']

function pageOuverte(route, moi) {
  if (route.page === 'joueurs') return <Joueurs />
  if (route.page === 'scores') return <Scores />
  if (route.page === 'classement') return <Classement />
  if (route.page === 'joueur') return <PageJoueur key={route.id} id={route.id} />
  if (route.page === 'province') return <PageProvince moi={moi} />
  if (route.page === 'blesses') return <PageBlesses />
  return <Confidentialite />
}

export default function App() {
  const chemin = useChemin()
  const route = lireRoute(chemin)
  const [session, setSession] = useState(undefined) // undefined = on vérifie encore
  const [profil, setProfil] = useState(undefined)
  const [recuperation, setRecuperation] = useState(false)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((evenement, s) => {
      setSession(s)
      if (evenement === 'PASSWORD_RECOVERY') setRecuperation(true)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  // Une invitation ouverte sans être connecté est gardée pour après la connexion.
  useEffect(() => {
    if (route.page === 'rejoindre') {
      try {
        localStorage.setItem(CLE_INVITATION, route.code)
      } catch {
        // navigation privée : tant pis, le lien reste dans la barre d'adresse
      }
    }
  }, [route.page, route.code])

  const userId = session?.user?.id
  useEffect(() => {
    if (!userId) {
      setProfil(undefined)
      return
    }
    let actif = true
    ;(async () => {
      const { data } = await supabase.from('pl_profils').select('pseudo').eq('user_id', userId).maybeSingle()
      if (!actif) return
      if (data) return setProfil(data)
      // Le pseudo donné à l'inscription est dans les métadonnées du compte.
      const pseudo = session?.user?.user_metadata?.pseudo
      if (pseudo && pseudo.trim().length >= 2) {
        const { data: cree } = await supabase
          .from('pl_profils')
          .insert({ user_id: userId, pseudo: pseudo.trim().slice(0, 24) })
          .select('pseudo')
          .single()
        if (actif) setProfil(cree || null)
      } else {
        setProfil(null)
      }
    })()
    return () => {
      actif = false
    }
  }, [userId, session?.user?.user_metadata?.pseudo])

  // Connecté avec une invitation en attente : on y va.
  useEffect(() => {
    if (!userId || !profil) return
    const code = lireInvitation()
    if (code && route.page !== 'rejoindre') naviguer(`/rejoindre/${code}`, { remplacer: true })
  }, [userId, profil, route.page])

  let contenu
  if (route.page === 'public') {
    // La page publique d'un pool : visible sans compte
    contenu = <PagePublique lien={route.lien} connecte={!!session} />
  } else if (session === undefined || (session && profil === undefined)) {
    contenu = <Chargement />
  } else if (recuperation) {
    contenu = <NouveauMotDePasse onFini={() => setRecuperation(false)} />
  } else if (!session && PAGES_OUVERTES.includes(route.page)) {
    // Scores, joueurs, classement, province : ouverts à tous, sans compte
    contenu = (
      <Coquille page={route.page} moi={null}>
        {pageOuverte(route, null)}
      </Coquille>
    )
  } else if (!session) {
    contenu = <Accueil invitation={route.page === 'rejoindre' ? route.code : null} />
  } else if (!profil) {
    contenu = <ChoisirPseudo userId={userId} onFini={setProfil} />
  } else {
    let page
    if (PAGES_OUVERTES.includes(route.page)) {
      page = pageOuverte(route, userId)
    } else if (route.page === 'pool') {
      page = <Pool key={route.id} poolId={route.id} session={session} profil={profil} />
    } else if (route.page === 'qg') {
      page = <QuartierGeneral moi={session.user.id} />
    } else if (route.page === 'creer') {
      page = <CreerPool />
    } else if (route.page === 'pools') {
      page = <MesPools profil={profil} moi={userId} />
    } else if (route.page === 'rejoindre') {
      page = (
        <Rejoindre
          code={route.code}
          onFini={() => {
            try {
              localStorage.removeItem(CLE_INVITATION)
            } catch {
              // rien
            }
          }}
        />
      )
    } else {
      page = <CeSoir profil={profil} session={session} />
    }
    contenu = (
      <Coquille page={route.page} moi={userId}>
        {page}
      </Coquille>
    )
  }

  return <FournisseurEffets>{contenu}</FournisseurEffets>
}

function Chargement() {
  return (
    <div className="ecran-chargement" aria-busy="true">
      <span className="marque">{NOM_SITE}</span>
      <span className="rondelle-chargement" aria-hidden="true" />
    </div>
  )
}

function ChoisirPseudo({ userId, onFini }) {
  const [pseudo, setPseudo] = useState('')
  const [erreur, setErreur] = useState('')
  async function envoyer(e) {
    e.preventDefault()
    if (pseudo.trim().length < 2) return setErreur('Au moins 2 lettres.')
    const { data, error } = await supabase
      .from('pl_profils')
      .upsert({ user_id: userId, pseudo: pseudo.trim().slice(0, 24) })
      .select('pseudo')
      .single()
    if (error) setErreur(messageErreur(error))
    else onFini(data)
  }
  return (
    <div className="ecran-connexion">
      <form className="carte-connexion" onSubmit={envoyer}>
        <span className="marque">{NOM_SITE}</span>
        <h1>Comment on t’appelle?</h1>
        <p className="note">C’est le nom que les autres vont voir dans tes pools.</p>
        <label className="champ">
          <span>Ton nom</span>
          <input value={pseudo} onChange={(e) => setPseudo(e.target.value)} maxLength={24} autoFocus required />
        </label>
        {erreur && <p className="erreur" role="alert">{erreur}</p>}
        <button type="submit" className="bouton-principal large">
          Continuer
        </button>
      </form>
    </div>
  )
}
