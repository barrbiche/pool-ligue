import { useEffect, useRef, useState } from 'react'
import QRCode from 'qrcode'
import { useEffets } from './Effets'

// Inviter en un clic : partager le lien (Messenger, texto, WhatsApp, copier)
// ou montrer un code QR à un chum en personne.
export function lienInvitation(code, origine = window.location.origin) {
  return `${origine}/rejoindre/${code}`
}

export function liensPartage(lien, nomPool) {
  const texte = `Viens jouer dans mon pool de hockey « ${nomPool} » : ${lien}`
  return {
    texto: `sms:?&body=${encodeURIComponent(texte)}`,
    messenger: `fb-messenger://share/?link=${encodeURIComponent(lien)}`,
    whatsapp: `https://wa.me/?text=${encodeURIComponent(texte)}`,
  }
}

export default function Inviter({ pool, compact = false }) {
  const { toast } = useEffets()
  const [qr, setQr] = useState(false)
  const lien = lienInvitation(pool.code)
  const liens = liensPartage(lien, pool.nom)
  const mobile = typeof navigator !== 'undefined' && /android|iphone|ipad/i.test(navigator.userAgent)

  async function partager() {
    if (navigator.share) {
      try {
        await navigator.share({ title: pool.nom, text: `Viens jouer dans mon pool de hockey « ${pool.nom} »`, url: lien })
        return
      } catch {
        // partage annulé : on copie plutôt
      }
    }
    copier()
  }

  async function copier() {
    try {
      await navigator.clipboard.writeText(lien)
      toast('Lien copié')
    } catch {
      toast(lien)
    }
  }

  return (
    <div className={`inviter${compact ? ' inviter-compact' : ''}`}>
      <button type="button" className="bouton-principal large" onClick={partager}>
        Inviter ta gang
      </button>
      <div className="inviter-options">
        {mobile && (
          <a className="inviter-option" href={liens.messenger}>
            Messenger
          </a>
        )}
        <a className="inviter-option" href={liens.texto}>
          Texto
        </a>
        <a className="inviter-option" href={liens.whatsapp} target="_blank" rel="noreferrer">
          WhatsApp
        </a>
        <button type="button" className="inviter-option" onClick={copier}>
          Copier
        </button>
        <button type="button" className="inviter-option" onClick={() => setQr((v) => !v)} aria-expanded={qr}>
          Code QR
        </button>
      </div>
      {qr && <CodeQR texte={lien} code={pool.code} />}
      <CommentRejoindre code={pool.code} />
    </div>
  )
}

// Les étapes pour tes amis, expliquées simplement.
export function CommentRejoindre({ code }) {
  return (
    <div className="rejoindre-etapes">
      <h3>Comment tes amis rejoignent ton pool</h3>
      <ol>
        <li>
          <b>Envoie-leur le lien</b>
          <span>Touche « Inviter ta gang » : Messenger, texto, WhatsApp ou Copier. En personne, montre-leur le code QR.</span>
        </li>
        <li>
          <b>Ils ouvrent le lien et créent leur compte</b>
          <span>C’est gratuit et ça prend 30 secondes. Ceux qui ont déjà un compte se connectent, tout simplement.</span>
        </li>
        <li>
          <b>Ils arrivent direct dans ton pool</b>
          <span>Rien d’autre à faire. Tu les vois apparaître dans la liste des membres.</span>
        </li>
      </ol>
      <p className="rejoindre-code">
        Pas de lien? Ils vont dans <b>Pools</b>, tapent le code <b className="code-pool">{code}</b> dans « Code d’invitation », puis touchent
        Rejoindre.
      </p>
    </div>
  )
}

function CodeQR({ texte, code }) {
  const canvas = useRef(null)
  useEffect(() => {
    if (canvas.current) QRCode.toCanvas(canvas.current, texte, { width: 220, margin: 1, color: { dark: '#0b1220', light: '#ffffff' } })
  }, [texte])
  return (
    <div className="inviter-qr">
      <canvas ref={canvas} aria-label="Code QR pour rejoindre le pool" />
      <p className="note">
        Ton chum le scanne avec sa caméra, ou entre le code <b>{code}</b>.
      </p>
    </div>
  )
}
