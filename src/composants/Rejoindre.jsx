import { useEffect, useState } from 'react'
import { supabase, messageErreur } from '../lib/supabase'
import { appelFonction } from '../lib/api'
import { naviguer } from '../lib/routeur'
import { PastilleEquipe } from './Pastilles'
import { useEffets } from './Effets'
import { oublierResumePools } from '../lib/resumePools'

export default function Rejoindre({ code, onFini }) {
  const [apercu, setApercu] = useState(undefined)
  const [erreur, setErreur] = useState('')
  const [occupe, setOccupe] = useState(false)
  const { toast, lumiere } = useEffets()

  useEffect(() => {
    supabase.rpc('pl_apercu_pool', { p_code: code }).then(({ data, error }) => {
      if (error) setErreur(messageErreur(error))
      setApercu(data?.[0] || null)
    })
  }, [code])

  async function rejoindre() {
    setOccupe(true)
    setErreur('')
    const { data: id, error } = await supabase.rpc('pl_rejoindre_pool', { p_code: code })
    if (error) {
      setErreur(messageErreur(error))
      setOccupe(false)
      return
    }
    onFini()
    await appelFonction('preparer-pool', { pool_id: id }).catch(() => {})
    lumiere()
    toast(`Bienvenue dans « ${apercu.nom} »`)
    oublierResumePools()
    naviguer(`/pool/${id}`, { remplacer: true })
  }

  function ignorer() {
    onFini()
    naviguer('/pools', { remplacer: true })
  }

  return (
    <div className="page">
      <main className="contenu contenu-centre">
        {apercu === undefined ? (
          <div className="squelette" aria-busy="true" />
        ) : apercu === null ? (
          <div className="vide">
            <h1 className="titre-page">Invitation introuvable</h1>
            <p>Le code {code} ne correspond à aucun pool actif. Vérifie le lien avec la personne qui te l’a envoyé.</p>
            {erreur && <p className="erreur">{erreur}</p>}
            <button type="button" className="bouton-secondaire" onClick={ignorer}>
              Aller à mes pools
            </button>
          </div>
        ) : (
          <div className="invitation">
            <p className="discret">{apercu.createur} t’invite dans</p>
            <h1 className="titre-page">{apercu.nom}</h1>
            <p>
              {apercu.type === 'series' ? 'Pool des séries' : apercu.type === 'complet' ? 'Pool saison + séries' : 'Pool de saison'}, {apercu.nb_membres} membre
              {apercu.nb_membres > 1 ? 's' : ''}
            </p>
            <div className="rangee-pool-equipes">
              {apercu.equipes.map((e) => (
                <PastilleEquipe key={e} abbrev={e} />
              ))}
            </div>
            {erreur && <p className="erreur" role="alert">{erreur}</p>}
            <button type="button" className="bouton-principal large" onClick={rejoindre} disabled={occupe}>
              {occupe ? 'Un instant…' : 'Rejoindre le pool'}
            </button>
            <button type="button" className="bouton-fantome" onClick={ignorer}>
              Pas maintenant
            </button>
          </div>
        )}
      </main>
    </div>
  )
}
