import { useEffect, useState } from 'react'
import { supabase, messageErreur } from '../lib/supabase'
import { naviguer } from '../lib/routeur'
import { NOM_SITE } from '../lib/marque'

const TYPES = [
  ['bug', '🐞 Un bug', 'Quelque chose marche pas ou s’affiche mal'],
  ['idee', '💡 Une idée', 'Quelque chose que tu aimerais voir sur le site'],
  ['autre', '💬 Autre chose', 'Une question, un commentaire'],
]

// « Écris-nous » : les usagers envoient un bug ou une idée à l'admin.
export default function EcrisNous() {
  const [type, setType] = useState('bug')
  const [message, setMessage] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState('')
  const [envoye, setEnvoye] = useState(false)

  useEffect(() => {
    document.title = `Écris-nous : ${NOM_SITE}`
  }, [])

  async function envoyer(e) {
    e.preventDefault()
    setErreur('')
    if (message.trim().length < 3) return setErreur('Écris au moins quelques mots.')
    setEnvoi(true)
    const { error } = await supabase.rpc('pl_envoyer_retour', {
      p_type: type,
      p_message: message.trim(),
      p_page: document.referrer ? new URL(document.referrer).pathname : null,
      p_appareil: `${window.innerWidth}px, ${navigator.userAgent}`.slice(0, 200),
    })
    setEnvoi(false)
    if (error) {
      const manque = /pl_envoyer_retour/.test(error.message || '')
      return setErreur(manque ? 'Les messages ne sont pas encore installés. Réessaie plus tard.' : messageErreur(error))
    }
    setEnvoye(true)
    setMessage('')
  }

  if (envoye) {
    return (
      <div className="page">
        <main className="contenu ecris-nous">
          <h1 className="titre-page">Merci!</h1>
          <p className="ecris-nous-merci">Ton message est bien reçu. On lit tout, et ça aide vraiment à améliorer le site.</p>
          <div className="rangee-boutons">
            <button type="button" className="bouton-principal" onClick={() => setEnvoye(false)}>
              Envoyer un autre message
            </button>
            <button type="button" className="bouton-fantome" onClick={() => naviguer('/')}>
              Retour à l’accueil
            </button>
          </div>
        </main>
      </div>
    )
  }

  return (
    <div className="page">
      <main className="contenu ecris-nous">
        <h1 className="titre-page">Écris-nous</h1>
        <p className="ecris-nous-intro">
          {NOM_SITE} est en bêta. T’as vu un bug, quelque chose de mêlant, ou t’as une idée? Dis-le-nous ici.
        </p>
        <form onSubmit={envoyer}>
          <div className="ecris-nous-types" role="radiogroup" aria-label="Type de message">
            {TYPES.map(([valeur, titre, texte]) => (
              <button
                key={valeur}
                type="button"
                role="radio"
                aria-checked={type === valeur}
                className={`ecris-nous-type${type === valeur ? ' actif' : ''}`}
                onClick={() => setType(valeur)}
              >
                <b>{titre}</b>
                <span className="discret">{texte}</span>
              </button>
            ))}
          </div>
          <label className="ecris-nous-champ">
            <span>Ton message</span>
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={6}
              maxLength={2000}
              placeholder={
                type === 'bug'
                  ? 'Ex. : Dans mon pool, le bouton « Choisir » fait rien quand je clique dessus.'
                  : type === 'idee'
                    ? 'Ex. : Ce serait le fun de voir les stats de chaque membre contre les autres.'
                    : 'Écris ce que tu veux.'
              }
            />
            <span className="discret ecris-nous-compte">{message.length} / 2000</span>
          </label>
          <p className="note">Pour un bug, dis sur quelle page t’étais et ce que tu faisais. On voit aussi ton pseudo pour pouvoir te répondre.</p>
          {erreur && (
            <p className="erreur" role="alert">
              {erreur}
            </p>
          )}
          <button type="submit" className="bouton-principal large" disabled={envoi}>
            {envoi ? 'Envoi…' : 'Envoyer'}
          </button>
        </form>
      </main>
    </div>
  )
}
