import { useNotifications } from '../lib/notifications'
import { useEffets } from './Effets'

// Bouton pour activer les notifications (« c'est ton tour », résultats).
export default function BoutonNotifications({ compact = false }) {
  const { etat, occupe, activer, desactiver } = useNotifications()
  const { toast } = useEffets()

  if (etat === 'chargement' || etat === 'indisponible') {
    return compact ? null : <p className="note">Ce navigateur ne peut pas recevoir de notifications.</p>
  }
  if (etat === 'installer') {
    return compact ? null : (
      <p className="note">
        Sur iPhone, ajoute d’abord le site à ton écran d’accueil (bouton Partager, puis « Sur l’écran
        d’accueil »), ouvre-le de là, puis active les notifications.
      </p>
    )
  }
  if (etat === 'refuse') {
    return compact ? null : (
      <p className="note">Les notifications sont bloquées. Tu peux les permettre dans les réglages du navigateur.</p>
    )
  }

  async function basculer() {
    try {
      if (etat === 'actif') {
        await desactiver()
        toast('Notifications désactivées')
      } else if (await activer()) {
        toast('Notifications activées')
      }
    } catch (err) {
      toast(err.message, 'erreur')
    }
  }

  return (
    <button
      type="button"
      className={`bouton-cloche${etat === 'actif' ? ' active' : ''}`}
      onClick={basculer}
      disabled={occupe}
      aria-pressed={etat === 'actif'}
      aria-label={etat === 'actif' ? 'Notifications activées' : 'Activer les notifications'}
    >
      <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
        <path
          d="M12 3a6 6 0 0 0-6 6v3.6L4.3 16a1 1 0 0 0 .9 1.4h13.6a1 1 0 0 0 .9-1.4L18 12.6V9a6 6 0 0 0-6-6Zm-2.5 16a2.5 2.5 0 0 0 5 0"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
      {compact ? null : <span>{etat === 'actif' ? 'Notifications activées' : 'Activer les notifications'}</span>}
    </button>
  )
}
