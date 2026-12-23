import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import {
  ADSENSE_CLIENT,
  blocPour,
  chargerScriptAdsense,
  enregistrerConsentement,
  lireConsentement,
  pubsActives,
  surChangementConsentement,
} from '../lib/pubs'
import { naviguer } from '../lib/routeur'
import { NOM_SITE } from '../lib/marque'

export function useConsentement() {
  return useSyncExternalStore(surChangementConsentement, () => lireConsentement(), () => null)
}

function useMedia(requete) {
  const [ok, setOk] = useState(() => !requete || window.matchMedia(requete).matches)
  useEffect(() => {
    if (!requete) return
    const mq = window.matchMedia(requete)
    const maj = () => setOk(mq.matches)
    maj()
    mq.addEventListener('change', maj)
    return () => mq.removeEventListener('change', maj)
  }, [requete])
  return ok
}

// Un bloc d'annonce. Rien du tout tant que les pubs ne sont pas allumées ou
// que la personne n'a pas accepté. `media` : seulement si l'écran correspond
// (un bloc caché ferait une erreur chez Google).
export function Pub({ emplacement = 'bandeau', media, className = '' }) {
  const consentement = useConsentement()
  const ecranOk = useMedia(media)
  const bloc = blocPour(emplacement)
  const actif = pubsActives() && consentement === 'accepte' && Boolean(bloc) && ecranOk
  const insRef = useRef(null)

  useEffect(() => {
    if (!actif) return
    chargerScriptAdsense()
    const ins = insRef.current
    if (!ins || ins.dataset.pousse) return
    ins.dataset.pousse = '1'
    try {
      ;(window.adsbygoogle = window.adsbygoogle || []).push({})
    } catch {
      // Bloqueur de pub ou script pas encore prêt : l'espace reste vide.
    }
  }, [actif])

  if (!actif) return null
  return (
    <aside className={`pub pub-${emplacement} ${className}`} aria-label="Publicité">
      <span className="pub-etiquette">Publicité</span>
      <ins
        ref={insRef}
        className="adsbygoogle"
        style={{ display: 'block' }}
        data-ad-client={ADSENSE_CLIENT}
        data-ad-slot={bloc}
        data-ad-format={emplacement === 'panneau' ? 'rectangle' : 'auto'}
        data-full-width-responsive="true"
      />
    </aside>
  )
}

// Bandeau du premier passage. Accepter et Refuser ont le même poids : la Loi 25
// demande un vrai choix, et le site marche pareil si on refuse.
export function BandeauConsentement() {
  const consentement = useConsentement()
  if (!pubsActives() || consentement) return null
  return (
    <div className="bandeau-consentement" role="dialog" aria-live="polite" aria-label="Témoins publicitaires">
      <p>
        {NOM_SITE} est gratuit grâce aux pubs. Si tu acceptes, Google dépose des témoins pour afficher des pubs selon tes
        intérêts. Si tu refuses, aucune pub ni témoin de Google : le site marche pareil.{' '}
        <a
          href="/confidentialite"
          onClick={(e) => {
            e.preventDefault()
            naviguer('/confidentialite')
          }}
        >
          En savoir plus
        </a>
      </p>
      <div className="bandeau-consentement-choix">
        <button type="button" className="bouton-choix" onClick={() => enregistrerConsentement('refuse')}>
          Refuser
        </button>
        <button type="button" className="bouton-choix" onClick={() => enregistrerConsentement('accepte')}>
          Accepter
        </button>
      </div>
    </div>
  )
}

// Sur la page Confidentialité : voir et changer son choix en tout temps.
export function ChoixTemoins() {
  const consentement = useConsentement()
  if (!pubsActives()) {
    return <p>Il n’y a pas de publicité sur le site pour l’instant, donc aucun témoin publicitaire.</p>
  }
  const changer = (choix) => {
    const avant = consentement
    enregistrerConsentement(choix)
    // Le script de Google déjà chargé ne s'enlève qu'en rechargeant la page.
    if (avant === 'accepte' && choix !== 'accepte') window.location.reload()
  }
  return (
    <div className="choix-temoins">
      <p>
        Ton choix actuel :{' '}
        <b>{consentement === 'accepte' ? 'pubs personnalisées acceptées' : consentement === 'refuse' ? 'refusé' : 'pas encore choisi'}</b>
      </p>
      <div className="bandeau-consentement-choix">
        <button type="button" className="bouton-choix" disabled={consentement === 'refuse'} onClick={() => changer('refuse')}>
          Refuser
        </button>
        <button type="button" className="bouton-choix" disabled={consentement === 'accepte'} onClick={() => changer('accepte')}>
          Accepter
        </button>
      </div>
    </div>
  )
}
