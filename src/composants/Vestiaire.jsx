import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase, messageErreur } from '../lib/supabase'
import { useEffets } from './Effets'
import { PastilleMembre } from './Pastilles'

export const EMOJIS = ['😂', '🔥', '🤡', '😱', '👏', '🍿']
const MAX = 280

function ilYa(date, maintenant = Date.now()) {
  const s = Math.max(0, (maintenant - new Date(date).getTime()) / 1000)
  if (s < 60) return 'à l’instant'
  if (s < 3600) return `il y a ${Math.floor(s / 60)} min`
  if (s < 86400) return `il y a ${Math.floor(s / 3600)} h`
  return new Intl.DateTimeFormat('fr-CA', { day: 'numeric', month: 'short' }).format(new Date(date))
}

// Le trash talk d'un match : messages, réactions, en temps réel.
// L'auteur ou le créateur du pool peut supprimer un message.
export default function Vestiaire({ match, moi, parId, createurId, compact = false }) {
  const { toast } = useEffets()
  const [messages, setMessages] = useState(null) // null = chargement, false = table absente
  const [reactions, setReactions] = useState([])
  const [texte, setTexte] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const [choixEmoji, setChoixEmoji] = useState(null)
  const [aSupprimer, setASupprimer] = useState(null)
  const fin = useRef(null)
  const premier = useRef(true)

  const charger = useCallback(async () => {
    const { data, error } = await supabase
      .from('pl_messages')
      .select('id, user_id, texte, created_at')
      .eq('match_id', match.id)
      .order('created_at', { ascending: false })
      .limit(100)
    if (error) {
      setMessages(false)
      return
    }
    const liste = (data || []).reverse()
    setMessages(liste)
    if (liste.length) {
      const { data: r } = await supabase
        .from('pl_reactions')
        .select('message_id, user_id, emoji')
        .in(
          'message_id',
          liste.map((m) => m.id)
        )
      setReactions(r || [])
    } else setReactions([])
  }, [match.id])

  useEffect(() => {
    charger()
    const canal = supabase
      .channel(`vestiaire-${match.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'pl_messages', filter: `match_id=eq.${match.id}` }, charger)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'pl_reactions', filter: `pool_id=eq.${match.pool_id}` }, charger)
      .subscribe()
    return () => {
      supabase.removeChannel(canal)
    }
  }, [match.id, match.pool_id, charger])

  // Descendre au dernier message quand il en arrive un (pas au premier chargement)
  const nb = messages ? messages.length : 0
  useEffect(() => {
    if (!nb) return
    if (premier.current) {
      premier.current = false
      return
    }
    fin.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [nb])

  if (messages === false) return null

  async function envoyer(e) {
    e.preventDefault()
    const propre = texte.trim()
    if (!propre) return
    setEnvoi(true)
    const { error } = await supabase.rpc('pl_ecrire_message', { p_match: match.id, p_texte: propre })
    setEnvoi(false)
    if (error) {
      toast(messageErreur(error), 'erreur')
      return
    }
    setTexte('')
    charger()
  }

  async function reagir(id, emoji) {
    setChoixEmoji(null)
    const { error } = await supabase.rpc('pl_reagir', { p_message: id, p_emoji: emoji })
    if (error) toast(messageErreur(error), 'erreur')
    else charger()
  }

  async function supprimer(id) {
    setASupprimer(null)
    const { error } = await supabase.rpc('pl_supprimer_message', { p_message: id })
    if (error) toast(messageErreur(error), 'erreur')
    else charger()
  }

  return (
    <section className={`bloc vestiaire${compact ? ' compact' : ''}`}>
      <div className="bloc-entete">
        <h2>Trash talk</h2>
        <span className="discret">{messages ? `${messages.length} message${messages.length > 1 ? 's' : ''}` : ''}</span>
      </div>

      {messages === null ? (
        <div className="squelette petit" aria-busy="true" />
      ) : messages.length === 0 ? (
        <p className="note vestiaire-vide">Personne n’a encore parlé. Lance la première pique!</p>
      ) : (
        <ol className="messages">
          {messages.map((m) => {
            const auteur = parId[m.user_id]
            const mien = m.user_id === moi
            const peutSupprimer = mien || createurId === moi
            const groupes = EMOJIS.map((emoji) => {
              const qui = reactions.filter((r) => r.message_id === m.id && r.emoji === emoji)
              return { emoji, nb: qui.length, moi: qui.some((r) => r.user_id === moi), noms: qui.map((r) => parId[r.user_id]?.pseudo || '?') }
            }).filter((g) => g.nb > 0)
            return (
              <li key={m.id} className={`message${mien ? ' mien' : ''}`}>
                <PastilleMembre couleur={auteur?.couleur || '#4a5a75'} pseudo={auteur?.pseudo || '?'} taille={30} />
                <div className="bulle">
                  <span className="bulle-auteur">
                    <b>{mien ? 'Toi' : auteur?.pseudo || 'Ancien membre'}</b>
                    <time dateTime={m.created_at}>{ilYa(m.created_at)}</time>
                    {peutSupprimer && (
                      <button
                        type="button"
                        className={`supprimer-message${aSupprimer === m.id ? ' confirmer' : ''}`}
                        onClick={() => (aSupprimer === m.id ? supprimer(m.id) : setASupprimer(m.id))}
                        onBlur={() => setASupprimer((x) => (x === m.id ? null : x))}
                        aria-label={aSupprimer === m.id ? 'Confirmer la suppression' : 'Supprimer le message'}
                      >
                        {aSupprimer === m.id ? 'Supprimer?' : '×'}
                      </button>
                    )}
                  </span>
                  <p>{m.texte}</p>
                  <span className="reactions">
                    {groupes.map((g) => (
                      <button
                        key={g.emoji}
                        type="button"
                        className={`reaction${g.moi ? ' mienne' : ''}`}
                        onClick={() => reagir(m.id, g.emoji)}
                        title={g.noms.join(', ')}
                        aria-pressed={g.moi}
                      >
                        {g.emoji} {g.nb}
                      </button>
                    ))}
                    <button
                      type="button"
                      className="reaction ajouter"
                      onClick={() => setChoixEmoji(choixEmoji === m.id ? null : m.id)}
                      aria-expanded={choixEmoji === m.id}
                      aria-label="Réagir"
                    >
                      +
                    </button>
                    {choixEmoji === m.id && (
                      <span className="choix-emojis">
                        {EMOJIS.map((emoji) => (
                          <button key={emoji} type="button" onClick={() => reagir(m.id, emoji)} aria-label={`Réagir ${emoji}`}>
                            {emoji}
                          </button>
                        ))}
                      </span>
                    )}
                  </span>
                </div>
              </li>
            )
          })}
          <li ref={fin} aria-hidden="true" className="fin-messages" />
        </ol>
      )}

      <form className="ecrire-message" onSubmit={envoyer}>
        <input
          value={texte}
          onChange={(e) => setTexte(e.target.value.slice(0, MAX))}
          placeholder="Écris quelque chose à ta gang…"
          maxLength={MAX}
          aria-label="Message"
        />
        <button type="submit" className="bouton-principal" disabled={!texte.trim() || envoi}>
          Envoyer
        </button>
      </form>
      {texte.length > MAX - 40 && <p className="note">{MAX - texte.length} caractères restants</p>}
    </section>
  )
}
