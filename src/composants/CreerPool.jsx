import { useState } from 'react'
import { supabase, messageErreur } from '../lib/supabase'
import { appelFonction } from '../lib/api'
import { naviguer } from '../lib/routeur'
import { EQUIPES, texteSur } from '../../netlify/functions/_equipes.js'
import { useEffets } from './Effets'
import { LogoEquipe } from './Pastilles'
import { oublierResumePools } from '../lib/resumePools'

export default function CreerPool() {
  const [nom, setNom] = useState('')
  const [type, setType] = useState('saison')
  const [equipes, setEquipes] = useState([])
  const [erreur, setErreur] = useState('')
  const [occupe, setOccupe] = useState(false)
  const { toast } = useEffets()

  const basculer = (abbrev) =>
    setEquipes((liste) => (liste.includes(abbrev) ? liste.filter((e) => e !== abbrev) : [...liste, abbrev]))

  async function creer(e) {
    e.preventDefault()
    setErreur('')
    if (nom.trim().length < 2) return setErreur('Donne un nom d’au moins 2 lettres au pool.')
    if (equipes.length === 0) return setErreur('Choisis au moins une équipe.')
    setOccupe(true)
    try {
      const { data: id, error } = await supabase.rpc('pl_creer_pool', {
        p_nom: nom.trim(),
        p_type: type,
        p_equipes: equipes,
      })
      if (error) throw error
      // Crée les matchs à venir tout de suite (sinon le cron le fait dans les 3 h).
      await appelFonction('preparer-pool', { pool_id: id }).catch(() => {})
      toast(`Pool « ${nom.trim()} » créé`)
      oublierResumePools()
      naviguer(`/pool/${id}`, { remplacer: true })
    } catch (err) {
      setErreur(messageErreur(err))
      setOccupe(false)
    }
  }

  const parConference = ['Est', 'Ouest'].map((c) => ({ conference: c, equipes: EQUIPES.filter((e) => e.conference === c) }))

  return (
    <div className="page">
      <header className="entete">
        <button type="button" className="bouton-fantome" onClick={() => naviguer('/pools')}>
          Mes pools
        </button>
      </header>
      <main className="contenu">
        <h1 className="titre-page">Nouveau pool</h1>
        <form className="formulaire" onSubmit={creer}>
          <label className="champ">
            <span>Nom du pool</span>
            <input value={nom} onChange={(e) => setNom(e.target.value)} maxLength={40} placeholder="Ex. : Le pool du chalet" required />
          </label>

          <fieldset className="champ">
            <legend>Quand</legend>
            <div className="bascule" role="radiogroup">
              {[
                ['saison', 'Saison régulière'],
                ['series', 'Séries éliminatoires'],
              ].map(([valeur, libelle]) => (
                <button
                  key={valeur}
                  type="button"
                  role="radio"
                  aria-checked={type === valeur}
                  className={type === valeur ? 'actif' : ''}
                  onClick={() => setType(valeur)}
                >
                  {libelle}
                </button>
              ))}
            </div>
            <p className="note">
              {type === 'saison'
                ? 'Le pool compte les matchs de saison à partir d’aujourd’hui.'
                : 'Le pool compte seulement les matchs des séries. Si une de tes équipes est éliminée, tu pourras la remplacer.'}
            </p>
          </fieldset>

          <fieldset className="champ">
            <legend>
              Équipes suivies {equipes.length > 0 && <span className="discret">({equipes.length})</span>}
            </legend>
            <p className="note">
              À chaque match de ces équipes, on choisit un joueur. Les équipes ne changent plus une fois le pool créé.
            </p>
            {parConference.map(({ conference, equipes: liste }) => (
              <div key={conference} className="grille-conference">
                <h3>{conference}</h3>
                <div className="grille-equipes">
                  {liste.map((e) => {
                    const choisie = equipes.includes(e.abbrev)
                    return (
                      <button
                        key={e.abbrev}
                        type="button"
                        className={`tuile-equipe${choisie ? ' choisie' : ''}`}
                        style={{ '--club': e.couleur, '--club-texte': texteSur(e.couleur) }}
                        aria-pressed={choisie}
                        onClick={() => basculer(e.abbrev)}
                      >
                        <LogoEquipe abbrev={e.abbrev} taille={34} />
                        <span className="tuile-texte">
                          <span className="tuile-abbrev">{e.abbrev}</span>
                          <span className="tuile-nom">{e.nom}</span>
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            ))}
          </fieldset>

          {erreur && <p className="erreur" role="alert">{erreur}</p>}
          <div className="barre-collante">
            <button type="submit" className="bouton-principal large" disabled={occupe}>
              {occupe ? 'Création…' : 'Créer le pool'}
            </button>
          </div>
        </form>
      </main>
    </div>
  )
}
