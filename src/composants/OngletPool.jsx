import { useState } from 'react'
import { supabase, messageErreur } from '../lib/supabase'
import { appelFonction, lireFonction } from '../lib/api'
import { naviguer } from '../lib/routeur'
import { jourCourt, pasMinutes } from '../lib/temps'
import { EQUIPES, equipe } from '../../netlify/lib/equipes.js'
import { useEffets } from './Effets'
import { PastilleEquipe, PastilleMembre } from './Pastilles'
import BoutonNotifications from './BoutonNotifications'
import Inviter from './Inviter'
import SelecteurJoueur from './SelecteurJoueur'
import { POINTAGE_DEFAUT, reglesPointage } from '../../netlify/lib/pointage.js'
import { avecSeries } from '../lib/format'

export default function OngletPool({ donnees, moi, createur, recharger }) {
  const { pool, membres } = donnees
  return (
    <div className="onglet-pool">
      <Invitation pool={pool} />
      <section className="bloc">
        <h2>Notifications</h2>
        <p className="note">On te prévient quand c’est ton tour de choisir, et on t’envoie tes points après chaque match.</p>
        <BoutonNotifications />
      </section>
      <Membres donnees={donnees} moi={moi} createur={createur} recharger={recharger} />
      <Reglements pool={pool} nbMembres={membres.length} />
      {createur && <Gestion donnees={donnees} recharger={recharger} />}
      <ZoneDanger pool={pool} createur={createur} />
    </div>
  )
}

function Invitation({ pool }) {
  return (
    <section className="bloc invitation-bloc">
      <h2>Inviter du monde</h2>
      <Inviter pool={pool} />
      <p className="note">
        Code du pool : <b>{pool.code}</b>. Ceux qui ouvrent le lien créent leur compte et arrivent direct dans le pool. 20
        membres maximum.
      </p>
    </section>
  )
}

function Membres({ donnees, moi, createur, recharger }) {
  const { pool, membres } = donnees
  const { toast } = useEffets()
  const [aConfirmer, setAConfirmer] = useState(null)
  async function retirer(m) {
    const { error } = await supabase.rpc('pl_retirer_membre', { p_pool: pool.id, p_user: m.user_id })
    setAConfirmer(null)
    if (error) return toast(messageErreur(error), 'erreur')
    toast(`${m.pseudo} a été retiré du pool`)
    recharger()
  }
  return (
    <section className="bloc">
      <h2>Membres ({membres.length})</h2>
      <ul className="liste-membres">
        {membres.map((m) => (
          <li key={m.user_id}>
            <PastilleMembre couleur={m.couleur} pseudo={m.pseudo} taille={30} />
            <span className="membre-nom">
              {m.pseudo}
              {m.user_id === pool.createur_id && <span className="discret"> (créateur)</span>}
              {m.user_id === moi && <span className="discret"> (toi)</span>}
            </span>
            {createur && m.user_id !== moi && (
              aConfirmer === m.user_id ? (
                <span className="confirmation">
                  <button type="button" className="bouton-danger" onClick={() => retirer(m)}>
                    Retirer
                  </button>
                  <button type="button" className="bouton-fantome" onClick={() => setAConfirmer(null)}>
                    Annuler
                  </button>
                </span>
              ) : (
                <button type="button" className="bouton-fantome" onClick={() => setAConfirmer(m.user_id)}>
                  Retirer
                </button>
              )
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}

const pts = (n) => `${Number(n).toLocaleString('fr-CA', { maximumFractionDigits: 1 })} point${n > 1 ? 's' : ''}`

function Reglements({ pool, nbMembres }) {
  const r = reglesPointage(pool.pointage)
  const pas = pasMinutes(nbMembres)
  const premier = nbMembres * pas
  const enHeures = (min) => (min >= 60 ? `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60}` : ''}` : `${min} min`)
  return (
    <section className="bloc reglements">
      <h2>Règlements</h2>
      <ul>
        <li>
          À chaque match {pool.equipes.length > 1 ? 'd’une des équipes suivies' : `des ${equipe(pool.equipes[0]).nom}`}, chaque
          membre choisit un joueur (attaquant ou défenseur). Un joueur ne peut être pris qu’une fois par match.
        </li>
        <li>On choisit à tour de rôle. Celui qui choisit en premier passe dernier au match suivant.</li>
        <li>
          Délais : avec {nbMembres} membre{nbMembres > 1 ? 's' : ''}, le 1er doit avoir choisi {enHeures(premier)} avant le
          match, puis {pas} minutes de plus pour chaque suivant. Le dernier a jusqu’à {pas} minutes avant le match.
        </li>
        <li>
          Délai manqué : on te donne ton joueur du match d’avant s’il est libre, sinon le meilleur pointeur encore disponible.
        </li>
        <li>Tu peux changer de joueur jusqu’au début du match, s’il n’est pas déjà pris.</li>
        <li>
          Pointage : {pts(r.but)} par but, {pts(r.passe)} par passe. En plus : but en avantage numérique +{virgule(r.but_an)}, passe en
          avantage numérique +{virgule(r.passe_an)}, but en désavantage numérique +{virgule(r.but_dn)}, passe en désavantage numérique +
          {virgule(r.passe_dn)}, but gagnant +{virgule(r.but_gagnant)}, tour du chapeau +{virgule(r.chapeau)}. Les buts en tirs de barrage ne
          comptent pas.
        </li>
        <li>
          Pointage deviné : devine le pointage final de chaque match (prolongation et tirs de barrage compris). Pile
          dessus : {pts(r.devine)} de plus. Tu peux le changer jusqu’au début du match.
        </li>
        {pool.type === 'complet' ? (
          <li>
            Saison + séries : on suit les matchs de la saison, puis ceux des séries. Si une équipe suivie est éliminée en séries, le
            créateur la remplace par une équipe encore en vie.
          </li>
        ) : pool.type === 'series' ? (
          <li>Pool des séries : si une équipe suivie est éliminée, le créateur la remplace par une équipe encore en vie.</li>
        ) : (
          <li>Les équipes suivies ne changent pas pendant la saison.</li>
        )}
      </ul>
      <div className="rangee-pool-equipes">
        {pool.equipes.map((e) => (
          <PastilleEquipe key={e} abbrev={e} />
        ))}
      </div>
    </section>
  )
}

// ---------------------------------------------------------------------------
// Outils du créateur
// ---------------------------------------------------------------------------

function Gestion({ donnees, recharger }) {
  const { pool } = donnees
  return (
    <section className="bloc gestion">
      <h2>Outils du créateur</h2>
      <ReglerPointage pool={pool} recharger={recharger} />
      {avecSeries(pool.type) && <RemplacerEquipe pool={pool} recharger={recharger} />}
      <JoueursBloques donnees={donnees} recharger={recharger} />
      <CorrigerChoix donnees={donnees} recharger={recharger} />
      <PagePubliqueOutil pool={pool} recharger={recharger} />
      <TerminerPool pool={pool} recharger={recharger} />
    </section>
  )
}

// Le lien public : n'importe qui avec le lien voit le classement (sans compte).
// Le créateur choisit combien vaut chaque chose. S'applique aux prochains matchs.
const CHAMPS_POINTAGE = [
  ['but', 'Un but'],
  ['passe', 'Une passe'],
  ['but_an', 'But en avantage numérique (en plus)'],
  ['passe_an', 'Passe en avantage numérique (en plus)'],
  ['but_dn', 'But en désavantage numérique (en plus)'],
  ['passe_dn', 'Passe en désavantage numérique (en plus)'],
  ['but_gagnant', 'But gagnant (en plus)'],
  ['chapeau', 'Tour du chapeau (en plus)'],
  ['devine', 'Pointage deviné exact'],
]
const virgule = (n) => Number(n).toLocaleString('fr-CA', { maximumFractionDigits: 1 })

function ReglerPointage({ pool, recharger }) {
  const { toast } = useEffets()
  const depart = reglesPointage(pool.pointage)
  const [valeurs, setValeurs] = useState(depart)
  const [envoi, setEnvoi] = useState(false)
  const modifie = CHAMPS_POINTAGE.some(([c]) => valeurs[c] !== depart[c])
  const changer = (cle, delta) => setValeurs((v) => ({ ...v, [cle]: Math.max(0, Math.min(10, v[cle] + delta)) }))
  async function enregistrer() {
    setEnvoi(true)
    const { error } = await supabase.rpc('pl_regler_pointage', { p_pool: pool.id, p_regles: valeurs })
    setEnvoi(false)
    if (error) {
      const manque = /pl_regler_pointage|pointage/.test(error.message || '') && /function|column/i.test(error.message || '')
      return toast(manque ? 'Il faut d’abord rouler le SQL du pointage dans Supabase.' : messageErreur(error), 'erreur')
    }
    toast('Pointage enregistré')
    recharger()
  }
  return (
    <div className="outil">
      <h3>Pointage</h3>
      <div className="pointage-reglage">
        {CHAMPS_POINTAGE.map(([cle, libelle]) => (
          <div key={cle} className="pointage-ligne">
            <span>{libelle}</span>
            <div className="pointage-compteur">
              <button type="button" onClick={() => changer(cle, -0.5)} aria-label={`Moins pour ${libelle}`} disabled={valeurs[cle] <= 0}>
                −
              </button>
              <b>{virgule(valeurs[cle])}</b>
              <button type="button" onClick={() => changer(cle, 0.5)} aria-label={`Plus pour ${libelle}`} disabled={valeurs[cle] >= 10}>
                +
              </button>
            </div>
          </div>
        ))}
      </div>
      <p className="note">Le changement compte pour les prochains matchs. Les points déjà donnés ne changent pas.</p>
      <div className="rangee-boutons">
        <button type="button" className="bouton-principal" disabled={!modifie || envoi} onClick={enregistrer}>
          {envoi ? 'Enregistrement…' : 'Enregistrer'}
        </button>
        {CHAMPS_POINTAGE.some(([c]) => valeurs[c] !== POINTAGE_DEFAUT[c]) && (
          <button type="button" className="bouton-fantome" onClick={() => setValeurs({ ...POINTAGE_DEFAUT })}>
            Revenir au pointage de base
          </button>
        )}
      </div>
    </div>
  )
}

function PagePubliqueOutil({ pool, recharger }) {
  const { toast } = useEffets()
  const [envoi, setEnvoi] = useState(false)
  const url = pool.lien_public ? `${window.location.origin}/p/${pool.lien_public}` : ''

  async function basculer(actif) {
    setEnvoi(true)
    const { error } = await supabase.rpc('pl_lien_public', { p_pool: pool.id, p_actif: actif })
    setEnvoi(false)
    if (error) return toast(messageErreur(error), 'erreur')
    toast(actif ? 'Page publique activée' : 'Page publique retirée : l’ancien lien ne marche plus.')
    recharger()
  }

  async function copier() {
    try {
      await navigator.clipboard.writeText(url)
      toast('Lien copié')
    } catch {
      toast('Copie impossible : sélectionne le lien à la main.', 'erreur')
    }
  }

  return (
    <div className="outil">
      <h3>Page publique</h3>
      <p className="note">
        Un lien à montrer à d’autres gangs : le classement, la une et les derniers matchs, sans compte. Les pseudos et les
        points sont visibles par toute personne qui a le lien. Ce n’est pas le code d’invitation : personne ne peut rejoindre
        avec.
      </p>
      {url ? (
        <>
          <div className="lien-public">
            <input readOnly value={url} onFocus={(e) => e.target.select()} aria-label="Lien de la page publique" />
            <button type="button" className="bouton-secondaire" onClick={copier}>
              Copier
            </button>
          </div>
          <div className="rangee-boutons">
            <a className="bouton-fantome" href={url} target="_blank" rel="noreferrer">
              Voir la page
            </a>
            <button type="button" className="bouton-fantome danger" disabled={envoi} onClick={() => basculer(false)}>
              Retirer la page publique
            </button>
          </div>
        </>
      ) : (
        <button type="button" className="bouton-secondaire" disabled={envoi} onClick={() => basculer(true)}>
          Activer la page publique
        </button>
      )}
    </div>
  )
}

// Terminer le pool : le champion entre au Temple de la renommée.
function TerminerPool({ pool, recharger }) {
  const { toast, lumiere } = useEffets()
  const [confirmer, setConfirmer] = useState(false)
  const termine = pool.statut !== 'actif'

  async function basculer() {
    const { error } = await supabase.rpc('pl_terminer_pool', { p_pool: pool.id, p_termine: !termine })
    setConfirmer(false)
    if (error) return toast(messageErreur(error), 'erreur')
    if (!termine) lumiere()
    toast(termine ? 'Pool rouvert' : 'Pool terminé : le champion entre au Temple de la renommée!')
    recharger()
  }

  return (
    <div className="outil">
      <h3>{termine ? 'Pool terminé' : 'Fin du pool'}</h3>
      <p className="note">
        {termine
          ? 'Le champion a sa bannière au Temple de la renommée. Tu peux rouvrir le pool si c’était une erreur.'
          : 'À la fin de la saison ou des séries : le meneur devient champion et entre au Temple de la renommée. Plus de choix ni de jokers après.'}
      </p>
      {confirmer ? (
        <div className="rangee-boutons">
          <button type="button" className={termine ? 'bouton-secondaire' : 'bouton-principal'} onClick={basculer}>
            {termine ? 'Oui, rouvrir' : 'Oui, terminer le pool'}
          </button>
          <button type="button" className="bouton-fantome" onClick={() => setConfirmer(false)}>
            Annuler
          </button>
        </div>
      ) : (
        <button type="button" className="bouton-secondaire" onClick={() => setConfirmer(true)}>
          {termine ? 'Rouvrir le pool' : 'Terminer le pool'}
        </button>
      )}
    </div>
  )
}

function RemplacerEquipe({ pool, recharger }) {
  const { toast, lumiere } = useEffets()
  const eliminees = pool.equipes.filter((e) => (pool.equipes_eliminees || []).includes(e))
  const disponibles = EQUIPES.filter((e) => !pool.equipes.includes(e.abbrev) && !(pool.equipes_eliminees || []).includes(e.abbrev))
  const [choix, setChoix] = useState({})

  async function remplacer(eliminee) {
    const nouvelle = choix[eliminee]
    if (!nouvelle) return
    const { error } = await supabase.rpc('pl_remplacer_equipe', { p_pool: pool.id, p_eliminee: eliminee, p_nouvelle: nouvelle })
    if (error) return toast(messageErreur(error), 'erreur')
    await appelFonction('preparer-pool', { pool_id: pool.id }).catch(() => {})
    lumiere()
    toast(`${equipe(nouvelle).ville} remplace ${equipe(eliminee).ville}`)
    recharger()
  }

  return (
    <div className="outil">
      <h3>Équipes éliminées</h3>
      {eliminees.length === 0 ? (
        <p className="note">Toutes tes équipes sont encore en vie.</p>
      ) : (
        eliminees.map((e) => (
          <div key={e} className="remplacement">
            <PastilleEquipe abbrev={e} eteinte />
            <select value={choix[e] || ''} onChange={(ev) => setChoix((c) => ({ ...c, [e]: ev.target.value }))} aria-label={`Remplacer ${equipe(e).nom} par`}>
              <option value="">Remplacer par…</option>
              {disponibles.map((d) => (
                <option key={d.abbrev} value={d.abbrev}>
                  {d.ville} {d.nom}
                </option>
              ))}
            </select>
            <button type="button" className="bouton-secondaire" disabled={!choix[e]} onClick={() => remplacer(e)}>
              Remplacer
            </button>
          </div>
        ))
      )}
    </div>
  )
}

function JoueursBloques({ donnees, recharger }) {
  const { pool, bloques } = donnees
  const { toast } = useEffets()
  const [equipeVue, setEquipeVue] = useState('')
  const [alignement, setAlignement] = useState(null)

  async function voirEquipe(abbrev) {
    setEquipeVue(abbrev)
    setAlignement(null)
    if (!abbrev) return
    try {
      setAlignement((await lireFonction(`roster?equipe=${abbrev}`)).joueurs)
    } catch (err) {
      toast(err.message, 'erreur')
    }
  }

  async function basculer(j, bloquer) {
    const { error } = await supabase.rpc('pl_bloquer_joueur', {
      p_pool: pool.id,
      p_nhl_id: j.joueur_nhl_id ?? j.nhl_id,
      p_nom: j.joueur_nom ?? j.nom,
      p_bloque: bloquer,
    })
    if (error) return toast(messageErreur(error), 'erreur')
    toast(bloquer ? `${j.nom} est bloqué` : `${j.joueur_nom ?? j.nom} est débloqué`)
    recharger()
  }

  const idsBloques = new Set(bloques.map((b) => Number(b.joueur_nhl_id)))
  return (
    <div className="outil">
      <h3>Joueurs blessés</h3>
      <p className="note">Un joueur bloqué ne peut plus être choisi, ni assigné automatiquement.</p>
      {bloques.length > 0 && (
        <ul className="liste-bloques">
          {bloques.map((b) => (
            <li key={b.joueur_nhl_id}>
              <span>{b.joueur_nom}</span>
              <button type="button" className="bouton-fantome" onClick={() => basculer(b, false)}>
                Débloquer
              </button>
            </li>
          ))}
        </ul>
      )}
      <select value={equipeVue} onChange={(e) => voirEquipe(e.target.value)} aria-label="Équipe">
        <option value="">Bloquer un joueur de…</option>
        {pool.equipes.map((e) => (
          <option key={e} value={e}>
            {equipe(e).ville} {equipe(e).nom}
          </option>
        ))}
      </select>
      {equipeVue && !alignement && <div className="squelette" aria-busy="true" />}
      {alignement && (
        <ul className="liste-bloques">
          {alignement
            .filter((j) => !idsBloques.has(j.nhl_id))
            .map((j) => (
              <li key={j.nhl_id}>
                <span>
                  #{j.numero} {j.nom}
                </span>
                <button type="button" className="bouton-fantome" onClick={() => basculer(j, true)}>
                  Bloquer
                </button>
              </li>
            ))}
        </ul>
      )}
    </div>
  )
}

function CorrigerChoix({ donnees, recharger }) {
  const { pool, matchs, membres } = donnees
  const { toast } = useEffets()
  const [matchId, setMatchId] = useState('')
  const [userId, setUserId] = useState('')
  const [selecteur, setSelecteur] = useState(false)
  const [calcul, setCalcul] = useState(false)
  const passes = matchs.filter((m) => m.statut !== 'annule' && new Date(m.date_match) <= new Date()).slice(-20).reverse()
  const match = passes.find((m) => String(m.id) === matchId)

  async function corriger(joueur) {
    const { error } = await supabase.rpc('pl_corriger_choix', {
      p_match: match.id,
      p_user: userId,
      p_nhl_id: joueur.nhl_id,
      p_nom: joueur.nom,
      p_equipe: joueur.equipe,
      p_numero: joueur.numero ?? null,
    })
    if (error) {
      toast(messageErreur(error), 'erreur')
      return false
    }
    setSelecteur(false)
    toast('Choix corrigé. Recalcul des points…')
    await recalculer()
    return true
  }

  async function recalculer() {
    setCalcul(true)
    try {
      await appelFonction('recalculer', { pool_id: pool.id })
      toast('Points recalculés')
      recharger()
    } catch (err) {
      toast(err.message, 'erreur')
    } finally {
      setCalcul(false)
    }
  }

  return (
    <div className="outil">
      <h3>Corriger un choix</h3>
      <p className="note">Pour un match déjà commencé ou fini. Les points du match sont recalculés tout de suite.</p>
      <select value={matchId} onChange={(e) => setMatchId(e.target.value)} aria-label="Match">
        <option value="">Match…</option>
        {passes.map((m) => (
          <option key={m.id} value={m.id}>
            {jourCourt(m.date_match)} : {m.equipe_vis} @ {m.equipe_dom}
          </option>
        ))}
      </select>
      <select value={userId} onChange={(e) => setUserId(e.target.value)} aria-label="Membre">
        <option value="">Membre…</option>
        {membres.map((m) => (
          <option key={m.user_id} value={m.user_id}>
            {m.pseudo}
          </option>
        ))}
      </select>
      <div className="rangee-boutons">
        <button type="button" className="bouton-secondaire" disabled={!match || !userId} onClick={() => setSelecteur(true)}>
          Choisir le joueur
        </button>
        <button type="button" className="bouton-fantome" onClick={recalculer} disabled={calcul}>
          {calcul ? 'Calcul…' : 'Recalculer les points'}
        </button>
      </div>
      {match && (
        <SelecteurJoueur
          ouvert={selecteur}
          onFermer={() => setSelecteur(false)}
          match={match}
          pris={{}}
          bloques={new Set()}
          actuel={null}
          onChoisir={corriger}
          titre="Corriger le choix"
          libelleBouton="Mettre"
        />
      )}
    </div>
  )
}

function ZoneDanger({ pool, createur }) {
  const { toast } = useEffets()
  const [confirmation, setConfirmation] = useState('')
  const [ouvert, setOuvert] = useState(false)

  async function quitter() {
    const { error } = await supabase.rpc('pl_quitter_pool', { p_pool: pool.id })
    if (error) return toast(messageErreur(error), 'erreur')
    toast(`Tu as quitté « ${pool.nom} »`)
    naviguer('/pools', { remplacer: true })
  }
  async function supprimer() {
    const { error } = await supabase.rpc('pl_supprimer_pool', { p_pool: pool.id })
    if (error) return toast(messageErreur(error), 'erreur')
    toast(`« ${pool.nom} » a été supprimé`)
    naviguer('/pools', { remplacer: true })
  }

  return (
    <section className="bloc danger">
      {!ouvert ? (
        <button type="button" className="bouton-fantome danger-texte" onClick={() => setOuvert(true)}>
          {createur ? 'Supprimer le pool' : 'Quitter le pool'}
        </button>
      ) : createur ? (
        <>
          <p>Tout le pool sera effacé : matchs, choix et classement. Écris le nom du pool pour confirmer.</p>
          <input value={confirmation} onChange={(e) => setConfirmation(e.target.value)} placeholder={pool.nom} aria-label="Nom du pool" />
          <div className="rangee-boutons">
            <button type="button" className="bouton-danger" disabled={confirmation.trim() !== pool.nom} onClick={supprimer}>
              Supprimer pour de bon
            </button>
            <button type="button" className="bouton-fantome" onClick={() => setOuvert(false)}>
              Annuler
            </button>
          </div>
        </>
      ) : (
        <>
          <p>Tu ne seras plus dans l’ordre de choix et tu disparaîtras du classement.</p>
          <div className="rangee-boutons">
            <button type="button" className="bouton-danger" onClick={quitter}>
              Quitter le pool
            </button>
            <button type="button" className="bouton-fantome" onClick={() => setOuvert(false)}>
              Annuler
            </button>
          </div>
        </>
      )}
    </section>
  )
}
