import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { NOM_SITE } from '../lib/marque'
import { Patinoire } from './Effets'

function messageConnexion(error) {
  const msg = String(error?.message || '').toLowerCase()
  const code = String(error?.code || '').toLowerCase()
  if (error?.status === 429 || msg.includes('rate limit')) return 'Trop d’essais de suite. Attends quelques minutes et réessaie.'
  if (msg.includes('not confirmed') || code === 'email_not_confirmed')
    return 'Ton compte n’est pas encore confirmé. Clique sur le lien dans le courriel qu’on t’a envoyé.'
  if (msg.includes('already registered') || code === 'user_already_exists')
    return 'Ce courriel a déjà un compte. Connecte-toi plutôt.'
  if (msg.includes('invalid login') || code === 'invalid_credentials')
    return 'Courriel ou mot de passe incorrect. Appuie sur « Voir » pour vérifier ce que tu écris.'
  if (msg.includes('password') && msg.includes('6')) return 'Le mot de passe doit avoir au moins 8 caractères.'
  if (msg.includes('failed to fetch') || msg.includes('network')) return 'Pas de connexion Internet. Vérifie ton réseau.'
  return error?.message || 'Ça n’a pas marché. Réessaie.'
}

const TITRES = {
  connexion: 'Se connecter',
  inscription: 'Créer ton compte',
  oubli: 'Mot de passe oublié',
}

export default function Connexion({ modeInitial = 'connexion', invitation, onRetour }) {
  // Connexion avec Google : Supabase ramène ici après (le code d'invitation
  // reste en mémoire dans le navigateur, l'app le reprend au retour).
  async function connexionGoogle() {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/` },
    })
    if (error) setErreur(error.message)
  }

  const [mode, setMode] = useState(modeInitial)
  const [pseudo, setPseudo] = useState('')
  const [courriel, setCourriel] = useState('')
  const [motDePasse, setMotDePasse] = useState('')
  const [voir, setVoir] = useState(false)
  const [erreur, setErreur] = useState('')
  const [info, setInfo] = useState('')
  const [occupe, setOccupe] = useState(false)

  async function envoyer(e) {
    e.preventDefault()
    setErreur('')
    setInfo('')
    const email = courriel.trim().toLowerCase()
    setOccupe(true)
    try {
      if (mode === 'connexion') {
        const { error } = await supabase.auth.signInWithPassword({ email, password: motDePasse })
        if (error) throw error
      } else if (mode === 'inscription') {
        if (pseudo.trim().length < 2) throw new Error('Ton nom dans les pools doit avoir au moins 2 lettres.')
        if (motDePasse.length < 8) throw new Error('Le mot de passe doit avoir au moins 8 caractères.')
        const retour = window.location.origin + (invitation ? `/rejoindre/${invitation}` : '/')
        const { data, error } = await supabase.auth.signUp({
          email,
          password: motDePasse,
          options: { data: { pseudo: pseudo.trim().slice(0, 24) }, emailRedirectTo: retour },
        })
        if (error) throw error
        if (!data.session) setInfo(`On t’a envoyé un courriel à ${email}. Clique sur le lien pour confirmer ton compte.`)
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: window.location.origin + '/',
        })
        if (error) throw error
        setInfo(`Si ${email} a un compte, tu vas recevoir un lien pour choisir un nouveau mot de passe.`)
      }
    } catch (err) {
      setErreur(messageConnexion(err))
    } finally {
      setOccupe(false)
    }
  }

  return (
    <div className="ecran-connexion">
      <Patinoire className="fond-patinoire" />
      <form className="carte-connexion" onSubmit={envoyer}>
        <button type="button" className="bouton-fantome retour" onClick={onRetour}>
          Retour
        </button>
        <span className="marque">{NOM_SITE}</span>
        <h1>{TITRES[mode]}</h1>
        {invitation && mode !== 'oubli' && (
          <p className="note">Après, tu vas pouvoir rejoindre le pool qui t’a invité.</p>
        )}
        {mode !== 'oubli' && (
          <>
            <button type="button" className="bouton-google" onClick={connexionGoogle}>
              Continuer avec Google
            </button>
            <p className="separateur-ou">
              <span>ou avec ton courriel</span>
            </p>
          </>
        )}

        {mode === 'inscription' && (
          <label className="champ">
            <span>Ton nom dans les pools</span>
            <input
              value={pseudo}
              onChange={(e) => setPseudo(e.target.value)}
              maxLength={24}
              autoComplete="nickname"
              placeholder="Ex. : Marco"
              required
            />
          </label>
        )}
        <label className="champ">
          <span>Courriel</span>
          <input
            type="email"
            inputMode="email"
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            value={courriel}
            onChange={(e) => setCourriel(e.target.value)}
            required
          />
        </label>
        {mode !== 'oubli' && (
          <label className="champ">
            <span>Mot de passe</span>
            <span className="champ-mdp">
              <input
                type={voir ? 'text' : 'password'}
                autoComplete={mode === 'inscription' ? 'new-password' : 'current-password'}
                value={motDePasse}
                onChange={(e) => setMotDePasse(e.target.value)}
                minLength={mode === 'inscription' ? 8 : undefined}
                required
              />
              <button type="button" className="bouton-fantome" onClick={() => setVoir((v) => !v)}>
                {voir ? 'Cacher' : 'Voir'}
              </button>
            </span>
          </label>
        )}

        {erreur && <p className="erreur" role="alert">{erreur}</p>}
        {info && <p className="info" role="status">{info}</p>}

        <button type="submit" className="bouton-principal large" disabled={occupe}>
          {occupe ? 'Un instant…' : mode === 'connexion' ? 'Se connecter' : mode === 'inscription' ? 'Créer mon compte' : 'Envoyer le lien'}
        </button>

        <div className="liens-connexion">
          {mode !== 'connexion' && (
            <button type="button" className="lien" onClick={() => setMode('connexion')}>
              J’ai déjà un compte
            </button>
          )}
          {mode !== 'inscription' && (
            <button type="button" className="lien" onClick={() => setMode('inscription')}>
              Créer un compte
            </button>
          )}
          {mode === 'connexion' && (
            <button type="button" className="lien" onClick={() => setMode('oubli')}>
              Mot de passe oublié
            </button>
          )}
        </div>
      </form>
    </div>
  )
}

// Après avoir cliqué le lien « mot de passe oublié » reçu par courriel.
export function NouveauMotDePasse({ onFini }) {
  const [motDePasse, setMotDePasse] = useState('')
  const [erreur, setErreur] = useState('')
  const [occupe, setOccupe] = useState(false)
  async function envoyer(e) {
    e.preventDefault()
    if (motDePasse.length < 8) return setErreur('Le mot de passe doit avoir au moins 8 caractères.')
    setOccupe(true)
    const { error } = await supabase.auth.updateUser({ password: motDePasse })
    setOccupe(false)
    if (error) setErreur(messageConnexion(error))
    else onFini()
  }
  return (
    <div className="ecran-connexion">
      <Patinoire className="fond-patinoire" />
      <form className="carte-connexion" onSubmit={envoyer}>
        <span className="marque">{NOM_SITE}</span>
        <h1>Nouveau mot de passe</h1>
        <label className="champ">
          <span>Mot de passe (8 caractères ou plus)</span>
          <input type="password" autoComplete="new-password" value={motDePasse} onChange={(e) => setMotDePasse(e.target.value)} required />
        </label>
        {erreur && <p className="erreur" role="alert">{erreur}</p>}
        <button type="submit" className="bouton-principal large" disabled={occupe}>
          Enregistrer le mot de passe
        </button>
      </form>
    </div>
  )
}
