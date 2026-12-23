import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { supabase, toutLire, messageErreur } from '../lib/supabase'
import { naviguer } from '../lib/routeur'
import OngletMatchs from './OngletMatchs'
import OngletClassement, { calculerClassement } from './OngletClassement'
import OngletHistorique from './OngletHistorique'
import OngletStats from './OngletStats'
import OngletLnh from './OngletLnh'
import OngletPool from './OngletPool'
import PanneauPool from './PanneauPool'
import PageMembre from './PageMembre'
import OngletBracket from './OngletBracket'
import { LogoFiligrane } from './Pastilles'
import { oublierResumePools } from '../lib/resumePools'

const ONGLETS = [
  { id: 'matchs', libelle: 'Matchs' },
  { id: 'classement', libelle: 'Classement' },
  { id: 'stats', libelle: 'Stats' },
  { id: 'bracket', libelle: 'Bracket' },
  { id: 'historique', libelle: 'Historique' },
  { id: 'lnh', libelle: 'LNH' },
  { id: 'pool', libelle: 'Pool' },
]

export default function Pool({ poolId, session, profil }) {
  const [donnees, setDonnees] = useState(null)
  const [erreur, setErreur] = useState('')
  // L'onglet est gardé dans l'adresse : en revenant d'une fiche joueur, on
  // retombe au même endroit.
  const [onglet, setOnglet] = useState(() => {
    const demande = new URLSearchParams(window.location.search).get('onglet')
    return ONGLETS.some((o) => o.id === demande) ? demande : 'matchs'
  })
  const [sens, setSens] = useState('droite')
  // La page d'un membre, ouverte par-dessus l'onglet (gardée dans l'adresse)
  const [membreVu, setMembreVu] = useState(() => new URLSearchParams(window.location.search).get('membre'))
  const moi = session.user.id

  const charger = useCallback(async () => {
    try {
      const [poolR, membresR, matchsR, blessuresR] = await Promise.all([
        supabase.from('pl_pools').select('*').eq('id', poolId).maybeSingle(),
        supabase.from('pl_membres').select('user_id, rang, couleur').eq('pool_id', poolId).order('rang'),
        supabase.from('pl_matchs').select('*').eq('pool_id', poolId).order('date_match', { ascending: true }),
        supabase.from('pl_blessures').select('joueur_nhl_id, joueur_nom').eq('pool_id', poolId),
      ])
      for (const r of [poolR, membresR, matchsR, blessuresR]) if (r.error) throw r.error
      if (!poolR.data) {
        setDonnees(false)
        return
      }
      const matchs = matchsR.data || []
      const ouverts = matchs.filter((m) => m.statut === 'a_venir').map((m) => m.id)
      const [profilsR, choixR, resultats, pronostics, faitsR, jokersR] = await Promise.all([
        supabase.from('pl_profils').select('user_id, pseudo').in('user_id', (membresR.data || []).map((m) => m.user_id)),
        ouverts.length
          ? supabase.from('pl_choix').select('*').in('match_id', ouverts)
          : Promise.resolve({ data: [] }),
        toutLire((de, a) =>
          supabase.from('pl_resultats').select('*').eq('pool_id', poolId).order('match_id').range(de, a)
        ),
        // Pointage deviné : le mien, et ceux des autres une fois le match commencé.
        // null = la table n'existe pas encore (SQL de l'ajout pas roulé).
        toutLire((de, a) =>
          supabase
            .from('pl_pronostics')
            .select('match_id, user_id, score_dom, score_vis')
            .eq('pool_id', poolId)
            .order('match_id')
            .range(de, a)
        ).catch(() => null),
        supabase.rpc('pl_pronostics_faits', { p_pool: poolId }),
        supabase.from('pl_jokers').select('match_id, user_id').eq('pool_id', poolId),
      ])
      if (choixR.error) throw choixR.error
      const pseudos = Object.fromEntries((profilsR.data || []).map((p) => [p.user_id, p.pseudo]))
      const membres = (membresR.data || []).map((m) => ({ ...m, pseudo: pseudos[m.user_id] || 'Membre' }))
      setDonnees({
        pool: poolR.data,
        membres,
        parId: Object.fromEntries(membres.map((m) => [m.user_id, m])),
        matchs,
        choix: choixR.data || [],
        resultats,
        bloques: blessuresR.data || [],
        pronostics: pronostics || [],
        pronosticsActifs: pronostics !== null,
        // Qui a déjà deviné le pointage des matchs pas encore commencés
        pronosticsFaits: faitsR.error ? [] : faitsR.data || [],
        // null = table des jokers absente (SQL de l'ajout pas roulé)
        jokers: jokersR.error ? null : jokersR.data || [],
      })
      setErreur('')
    } catch (err) {
      setErreur(messageErreur(err))
    }
  }, [poolId])

  // Chargement, puis mises à jour en direct des choix et rafraîchissement
  // régulier (pointages finaux, nouveaux matchs) tant que la page est ouverte.
  const chargerRef = useRef(charger)
  useEffect(() => {
    chargerRef.current = charger
  }, [charger])
  useEffect(() => {
    charger()
    const canal = supabase
      .channel(`pool-${poolId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'pl_choix', filter: `pool_id=eq.${poolId}` }, () =>
        chargerRef.current()
      )
      .subscribe()
    const minuterie = setInterval(() => document.visibilityState === 'visible' && chargerRef.current(), 180e3)
    const auRetour = () => document.visibilityState === 'visible' && chargerRef.current()
    document.addEventListener('visibilitychange', auRetour)
    return () => {
      oublierResumePools() // le résumé de Mes pools sera relu (choix faits ici)
      supabase.removeChannel(canal)
      clearInterval(minuterie)
      document.removeEventListener('visibilitychange', auRetour)
    }
  }, [charger, poolId])

  const classement = useMemo(() => (donnees ? calculerClassement(donnees) : []), [donnees])

  function changerOnglet(id) {
    const avant = ONGLETS.findIndex((o) => o.id === onglet)
    const apres = ONGLETS.findIndex((o) => o.id === id)
    setSens(apres >= avant ? 'droite' : 'gauche')
    setOnglet(id)
    setMembreVu(null)
    window.history.replaceState(null, '', `/pool/${poolId}${id === 'matchs' ? '' : `?onglet=${id}`}`)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function voirMembre(uid) {
    setMembreVu(uid)
    window.history.replaceState(null, '', `/pool/${poolId}?onglet=${onglet}${uid ? `&membre=${uid}` : ''}`)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  if (donnees === false) {
    return (
      <div className="page">
        <main className="contenu contenu-centre">
          <div className="vide">
            <h1 className="titre-page">Pool introuvable</h1>
            <p>Ce pool n’existe plus, ou tu n’en fais pas partie.</p>
            <button type="button" className="bouton-secondaire" onClick={() => naviguer('/pools')}>
              Aller à mes pools
            </button>
          </div>
        </main>
      </div>
    )
  }

  const createur = donnees && donnees.pool.createur_id === moi
  const maLigne = classement.find((c) => c.user_id === moi)

  return (
    <div className="page page-pool">
      <header className="entete entete-pool">
        {donnees && (
          <span className="entete-pool-filigranes" aria-hidden="true">
            {donnees.pool.equipes.slice(0, 4).map((e) => (
              <LogoFiligrane key={e} abbrev={e} />
            ))}
          </span>
        )}
        <button type="button" className="bouton-fantome entete-retour" onClick={() => naviguer('/pools')} aria-label="Retour à mes pools">
          <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </button>
        <div className="entete-pool-titre">
          <span className="entete-pool-nom">{donnees ? donnees.pool.nom : ' '}</span>
          {maLigne && (
            <span className="entete-pool-rang">
              {maLigne.rang === 1 ? '1er' : `${maLigne.rang}e`} sur {classement.length}, {maLigne.points} pts
            </span>
          )}
        </div>
        <span className="entete-pool-type">{donnees?.pool.type === 'series' ? 'Séries' : 'Saison'}</span>
        <nav className="onglets-pool" aria-label="Sections du pool">
          {ONGLETS.filter((o) => o.id !== 'bracket' || donnees?.pool.type === 'series').map((o) => (
            <button
              key={o.id}
              type="button"
              className={onglet === o.id ? 'actif' : ''}
              aria-current={onglet === o.id ? 'page' : undefined}
              onClick={() => changerOnglet(o.id)}
            >
              {o.libelle}
            </button>
          ))}
        </nav>
      </header>

      {erreur && (
        <p className="erreur bandeau-erreur" role="alert">
          {erreur}{' '}
          <button type="button" className="lien" onClick={charger}>
            Réessayer
          </button>
        </p>
      )}

      <div className="pool-corps">
      <main className="contenu">
        {!donnees ? (
          <div className="squelette grand" aria-busy="true" />
        ) : (
          <div key={membreVu ? `membre-${membreVu}` : onglet} className={`onglet-contenu entree-${sens}`}>
            {membreVu && (
              <PageMembre donnees={donnees} classement={classement} membre={membreVu} moi={moi} onRetour={() => voirMembre(null)} />
            )}
            {!membreVu && onglet === 'matchs' && (
              <OngletMatchs donnees={donnees} moi={moi} recharger={charger} allerA={changerOnglet} />
            )}
            {!membreVu && onglet === 'classement' && (
              <OngletClassement donnees={donnees} classement={classement} moi={moi} voirMembre={voirMembre} />
            )}
            {!membreVu && onglet === 'stats' && <OngletStats donnees={donnees} moi={moi} voirMembre={voirMembre} />}
            {!membreVu && onglet === 'bracket' && <OngletBracket donnees={donnees} moi={moi} />}
            {!membreVu && onglet === 'historique' && <OngletHistorique donnees={donnees} moi={moi} />}
            {!membreVu && onglet === 'lnh' && <OngletLnh pool={donnees.pool} />}
            {!membreVu && onglet === 'pool' && (
              <OngletPool donnees={donnees} moi={moi} createur={createur} profil={profil} recharger={charger} />
            )}
          </div>
        )}
      </main>
      {donnees && <PanneauPool donnees={donnees} classement={classement} moi={moi} allerA={changerOnglet} voirMembre={voirMembre} />}
      </div>
    </div>
  )
}
