import { useEffect, useState } from 'react'
import { supabase, messageErreur } from '../lib/supabase'
import { naviguer } from '../lib/routeur'
import { NOM_SITE } from '../lib/marque'
import { jourCourt, heure } from '../lib/temps'
import { PastilleEquipe } from './Pastilles'
import BoutonNotifications from './BoutonNotifications'

export default function MesPools({ profil }) {
  const [pools, setPools] = useState(null)
  const [prochains, setProchains] = useState({})
  const [erreur, setErreur] = useState('')
  const [code, setCode] = useState('')

  useEffect(() => {
    ;(async () => {
      try {
        const { data, error } = await supabase
          .from('pl_pools')
          .select('id, nom, type, equipes, statut, created_at, pl_membres(count)')
          .order('created_at', { ascending: false })
        if (error) throw error
        setPools(data || [])
        if (data?.length) {
          const { data: matchs } = await supabase
            .from('pl_matchs')
            .select('pool_id, date_match, equipe_dom, equipe_vis')
            .eq('statut', 'a_venir')
            .gte('date_match', new Date(Date.now() - 4 * 3600e3).toISOString())
            .order('date_match', { ascending: true })
            .limit(200)
          const premiers = {}
          for (const m of matchs || []) if (!premiers[m.pool_id]) premiers[m.pool_id] = m
          setProchains(premiers)
        }
      } catch (err) {
        setErreur(messageErreur(err))
        setPools([])
      }
    })()
  }, [])

  function rejoindre(e) {
    e.preventDefault()
    const propre = code.trim().toUpperCase()
    if (/^[A-Z0-9]{6}$/.test(propre)) naviguer(`/rejoindre/${propre}`)
    else setErreur('Le code d’invitation a 6 caractères (lettres et chiffres).')
  }

  return (
    <div className="page">
      <header className="entete entete-cell">
        <span className="marque">{NOM_SITE}</span>
        <div className="entete-actions">
          <BoutonNotifications compact />
          <button type="button" className="bouton-fantome" onClick={() => supabase.auth.signOut()}>
            Déconnexion
          </button>
        </div>
      </header>

      <main className="contenu">
        <h1 className="titre-page">Salut {profil.pseudo}</h1>

        {pools === null ? (
          <div className="squelette" aria-busy="true" />
        ) : pools.length === 0 ? (
          <div className="vide">
            <p>Tu n’as pas encore de pool. Crée le tien et invite ta gang, ou entre le code qu’on t’a envoyé.</p>
          </div>
        ) : (
          <ul className="liste-pools">
            {pools.map((p) => {
              const prochain = prochains[p.id]
              return (
                <li key={p.id}>
                  <button type="button" className="rangee-pool" onClick={() => naviguer(`/pool/${p.id}`)}>
                    <span className="rangee-pool-haut">
                      <span className="rangee-pool-nom">{p.nom}</span>
                      <span className={`etiquette etiquette-${p.type}`}>{p.type === 'series' ? 'Séries' : 'Saison'}</span>
                    </span>
                    <span className="rangee-pool-equipes">
                      {p.equipes.map((e) => (
                        <PastilleEquipe key={e} abbrev={e} taille="petite" />
                      ))}
                      <span className="discret">
                        {p.pl_membres?.[0]?.count ?? 1} membre{(p.pl_membres?.[0]?.count ?? 1) > 1 ? 's' : ''}
                      </span>
                    </span>
                    <span className="rangee-pool-prochain">
                      {prochain
                        ? `Prochain match : ${jourCourt(prochain.date_match)}, ${heure(prochain.date_match)}, ${prochain.equipe_vis} @ ${prochain.equipe_dom}`
                        : 'Aucun match prévu pour l’instant'}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}

        {erreur && <p className="erreur" role="alert">{erreur}</p>}

        <div className="actions-pools">
          <button type="button" className="bouton-principal large" onClick={() => naviguer('/creer')}>
            Créer un pool
          </button>
          <form className="saisie-code" onSubmit={rejoindre}>
            <input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Code d’invitation"
              maxLength={6}
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              aria-label="Code d'invitation"
            />
            <button type="submit" className="bouton-secondaire">
              Rejoindre
            </button>
          </form>
        </div>
      </main>
    </div>
  )
}
