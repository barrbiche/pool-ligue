import { useState } from 'react'
import { supabase, messageErreur } from '../lib/supabase'
import { appelFonction } from '../lib/api'
import { naviguer } from '../lib/routeur'
import { EQUIPES, texteSur } from '../../netlify/lib/equipes.js'
import { useEffets } from './Effets'
import { LogoEquipe } from './Pastilles'
import { oublierResumePools } from '../lib/resumePools'
import { libelleType } from '../lib/format'
import CompteursPointage, { estPointageDeBase, virgule } from './CompteursPointage'
import { POINTAGE_DEFAUT } from '../../netlify/lib/pointage.js'

// Créer un pool en 3 étapes : le pool, les équipes, la confirmation.
const ETAPES = ['Ton pool', 'Tes équipes', 'Ton pointage', 'C’est parti']

// Une équipe joue environ un soir sur deux : avec n équipes, il y a un match
// à peu près 7 × (1 − 0,5ⁿ) soirs par semaine. Juste une estimation.
export function soirsParSemaine(n) {
  if (n <= 0) return 0
  return Math.min(7, Math.round(7 * (1 - 0.5 ** n)))
}

export default function CreerPool() {
  const [etape, setEtape] = useState(0)
  const [nom, setNom] = useState('')
  const [type, setType] = useState('saison')
  const [equipes, setEquipes] = useState([])
  const [pointage, setPointage] = useState({ ...POINTAGE_DEFAUT })
  const [nbHasard, setNbHasard] = useState(0) // 0 = pas de tirage, tu choisis toi-même
  // Tirage au hasard : ajoute nbHasard équipes parmi celles pas encore choisies
  // (tes équipes choisies à la main restent).
  const restantes = EQUIPES.length - equipes.length
  const tirer = () => {
    const n = Math.min(nbHasard, restantes)
    if (n < 1) return
    const melange = EQUIPES.map((e) => e.abbrev).filter((a) => !equipes.includes(a))
    for (let i = melange.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[melange[i], melange[j]] = [melange[j], melange[i]]
    }
    setEquipes([...equipes, ...melange.slice(0, n)])
    setNbHasard(0)
    setErreur('')
  }
  const [erreur, setErreur] = useState('')
  const [occupe, setOccupe] = useState(false)
  const { toast } = useEffets()

  const basculer = (abbrev) =>
    setEquipes((liste) => (liste.includes(abbrev) ? liste.filter((e) => e !== abbrev) : [...liste, abbrev]))

  function suivant(e) {
    e?.preventDefault()
    setErreur('')
    if (etape === 0 && nom.trim().length < 2) return setErreur('Donne un nom d’au moins 2 lettres à ton pool.')
    if (etape === 1 && equipes.length === 0) return setErreur('Choisis au moins une équipe.')
    setEtape((x) => Math.min(ETAPES.length - 1, x + 1))
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function retour() {
    setErreur('')
    if (etape === 0) naviguer('/pools')
    else setEtape((x) => x - 1)
  }

  async function creer() {
    setErreur('')
    setOccupe(true)
    try {
      const { data: id, error } = await supabase.rpc('pl_creer_pool', {
        p_nom: nom.trim(),
        p_type: type,
        p_equipes: equipes,
      })
      if (error) throw error
      // Pointage choisi à la création (sinon : celui de base)
      if (!estPointageDeBase(pointage)) {
        const { error: e } = await supabase.rpc('pl_regler_pointage', { p_pool: id, p_regles: pointage })
        if (e) toast('Pool créé, mais le pointage n’a pas pu être enregistré. Change-le dans Pool > Outils du créateur.', 'erreur')
      }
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

  const soirs = soirsParSemaine(equipes.length)

  return (
    <div className="page creer">
      <main className="contenu creer-contenu">
        <div className="creer-haut">
          <button type="button" className="creer-retour" onClick={retour}>
            ← {etape === 0 ? 'Mes pools' : 'Retour'}
          </button>
          <span className="discret">
            Étape {etape + 1} sur {ETAPES.length}
          </span>
        </div>
        <div className="creer-progression" aria-hidden="true">
          {ETAPES.map((t, i) => (
            <span key={t} className={i <= etape ? 'fait' : ''} />
          ))}
        </div>

        {etape === 0 && (
          <form onSubmit={suivant} className="creer-etape">
            <h1 className="creer-titre">Crée ton pool</h1>
            <p className="creer-sous-titre">Un nom, pis quand ça se joue. Ça prend 30 secondes.</p>

            <label className="creer-champ">
              <span>Nom du pool</span>
              <input
                value={nom}
                onChange={(e) => setNom(e.target.value)}
                maxLength={40}
                placeholder="Le pool du chalet"
                autoFocus
              />
            </label>

            <div className="creer-champ">
              <span>Quand</span>
              <div className="creer-choix" role="radiogroup">
                {[
                  ['saison', 'Saison régulière', 'Les matchs de saison, à partir d’aujourd’hui.'],
                  ['series', 'Séries', 'Seulement les séries. Une équipe éliminée peut être remplacée.'],
                  ['complet', 'Saison + séries', 'Toute l’année : la saison, puis les séries. Une équipe éliminée peut être remplacée.'],
                ].map(([valeur, titre, texte]) => (
                  <button
                    key={valeur}
                    type="button"
                    role="radio"
                    aria-checked={type === valeur}
                    className={`creer-option${type === valeur ? ' actif' : ''}`}
                    onClick={() => setType(valeur)}
                  >
                    <span className="creer-option-rond" aria-hidden="true" />
                    <span>
                      <b>{titre}</b>
                      <span className="discret">{texte}</span>
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {erreur && <p className="erreur" role="alert">{erreur}</p>}
            <button type="submit" className="bouton-principal large creer-suivant">
              Continuer
            </button>
          </form>
        )}

        {etape === 1 && (
          <div className="creer-etape">
            <h1 className="creer-titre">Tes équipes</h1>
            <p className="creer-sous-titre">
              À chaque match de ces équipes, chacun choisit un joueur. Plus t’en prends, plus ça bouge.
            </p>

            <div className="creer-hasard">
              <span className="creer-hasard-texte">
                <b>Au hasard</b>
                <span className="discret">Choisis tes équipes plus bas, pis ajoutes-en au hasard si tu veux. Les équipes tirées s’ajoutent à celles que t’as choisies.</span>
              </span>
              <div className="creer-hasard-actions">
                <div className="pointage-compteur">
                  <button type="button" onClick={() => setNbHasard((n) => Math.max(0, n - 1))} disabled={nbHasard <= 0} aria-label="Une équipe de moins">
                    −
                  </button>
                  <b>{nbHasard}</b>
                  <button type="button" onClick={() => setNbHasard((n) => Math.min(restantes, n + 1))} disabled={nbHasard >= restantes} aria-label="Une équipe de plus">
                    +
                  </button>
                </div>
                <button type="button" className="bouton-secondaire" onClick={tirer} disabled={nbHasard < 1}>
                  {nbHasard < 1 ? 'Pas de tirage' : `🎲 Ajouter ${nbHasard} au hasard`}
                </button>
              </div>
            </div>

            {['Est', 'Ouest'].map((c) => (
              <section key={c} className="creer-conference">
                <h2>{c}</h2>
                <div className="creer-equipes">
                  {EQUIPES.filter((e) => e.conference === c).map((e) => {
                    const choisie = equipes.includes(e.abbrev)
                    return (
                      <button
                        key={e.abbrev}
                        type="button"
                        className={`creer-equipe${choisie ? ' choisie' : ''}`}
                        style={{ '--club': e.couleur, '--club-texte': texteSur(e.couleur) }}
                        aria-pressed={choisie}
                        onClick={() => basculer(e.abbrev)}
                      >
                        <LogoEquipe abbrev={e.abbrev} taille={36} />
                        <span className="creer-equipe-nom">
                          <b>{e.nom}</b>
                          <span>{e.ville}</span>
                        </span>
                        <span className="creer-coche" aria-hidden="true">
                          ✓
                        </span>
                      </button>
                    )
                  })}
                </div>
              </section>
            ))}

            <div className="creer-barre">
              <div className="creer-barre-texte">
                <b>
                  {equipes.length === 0
                    ? 'Aucune équipe'
                    : `${equipes.length} équipe${equipes.length > 1 ? 's' : ''}`}
                </b>
                <span className="discret">
                  {equipes.length === 0 ? 'Touche une équipe pour la choisir' : `Environ ${soirs} soir${soirs > 1 ? 's' : ''} de match sur 7`}
                </span>
              </div>
              <button type="button" className="bouton-principal" onClick={suivant}>
                Continuer
              </button>
            </div>
            {erreur && <p className="erreur" role="alert">{erreur}</p>}
          </div>
        )}

        {etape === 2 && (
          <div className="creer-etape">
            <h1 className="creer-titre">Ton pointage</h1>
            <p className="creer-sous-titre">Combien vaut chaque chose dans ton pool. Garde le pointage de base ou change ce que tu veux.</p>
            <CompteursPointage valeurs={pointage} setValeurs={setPointage} />
            <div className="rangee-boutons creer-pointage-actions">
              {!estPointageDeBase(pointage) && (
                <button type="button" className="bouton-fantome" onClick={() => setPointage({ ...POINTAGE_DEFAUT })}>
                  Revenir au pointage de base
                </button>
              )}
            </div>
            <p className="note">Tu pourras encore le changer plus tard dans Pool, puis Outils du créateur.</p>
            <button type="button" className="bouton-principal large creer-suivant" onClick={suivant}>
              Continuer
            </button>
          </div>
        )}

        {etape === 3 && (
          <div className="creer-etape">
            <h1 className="creer-titre">Tout est prêt</h1>
            <p className="creer-sous-titre">Vérifie, crée ton pool, pis invite ta gang avec le lien.</p>

            <div className="creer-resume">
              <div className="creer-resume-ligne">
                <span className="discret">Nom</span>
                <b>{nom.trim()}</b>
                <button type="button" className="creer-changer" onClick={() => setEtape(0)}>
                  Changer
                </button>
              </div>
              <div className="creer-resume-ligne">
                <span className="discret">Quand</span>
                <b>{type === 'saison' ? 'Saison régulière' : libelleType(type)}</b>
                <button type="button" className="creer-changer" onClick={() => setEtape(0)}>
                  Changer
                </button>
              </div>
              <div className="creer-resume-ligne">
                <span className="discret">Équipes</span>
                <span className="creer-resume-equipes">
                  {equipes.map((a) => (
                    <LogoEquipe key={a} abbrev={a} taille={30} />
                  ))}
                </span>
                <button type="button" className="creer-changer" onClick={() => setEtape(1)}>
                  Changer
                </button>
              </div>
              <div className="creer-resume-ligne">
                <span className="discret">Pointage</span>
                <b>
                  {estPointageDeBase(pointage)
                    ? 'De base'
                    : `But ${virgule(pointage.but)}, passe ${virgule(pointage.passe)}, personnalisé`}
                </b>
                <button type="button" className="creer-changer" onClick={() => setEtape(2)}>
                  Changer
                </button>
              </div>
            </div>
            <p className="note">
              Les équipes ne changent plus une fois le pool créé. Ensuite, tu invites tes amis avec un lien (Messenger, texto,
              WhatsApp) ou le code du pool : ils créent leur compte et arrivent direct dans ton pool.
            </p>

            {erreur && <p className="erreur" role="alert">{erreur}</p>}
            <button type="button" className="bouton-principal large creer-suivant" disabled={occupe} onClick={creer}>
              {occupe ? 'Création…' : 'Créer mon pool'}
            </button>
          </div>
        )}
      </main>
    </div>
  )
}
