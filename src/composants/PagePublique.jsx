import { useEffect, useMemo, useState } from 'react'
import { lireFonction } from '../lib/api'
import { naviguer } from '../lib/routeur'
import { NOM_SITE } from '../lib/marque'
import { libelleSaison, pts } from '../lib/format'
import { statsPool } from '../lib/statsPool'
import { jourCourt } from '../lib/temps'
import { CourbeCourse } from './Graphiques'
import { LogoEquipe, PastilleMembre, Photo } from './Pastilles'
import { Bandes, DecorArena, Foule } from './Decor'
import LaUne from './LaUne'
import { BanniereChampion } from './Temple'

// La page publique d'un pool : le classement, la une, les trophées et les
// derniers matchs, sans compte. Seulement si le créateur l'a activée.
export default function PagePublique({ lien, connecte }) {
  const [donnees, setDonnees] = useState(null)
  const [erreur, setErreur] = useState('')

  useEffect(() => {
    let vivant = true
    lireFonction(`pool-public?lien=${lien}`, 60e3)
      .then((d) => vivant && setDonnees({ ...d, pronostics: [] }))
      .catch((e) => vivant && setErreur(e.message))
    return () => {
      vivant = false
    }
  }, [lien])

  useEffect(() => {
    if (donnees) document.title = `${donnees.pool.nom} : ${NOM_SITE}`
  }, [donnees])

  // Pas dans les moteurs de recherche : le lien se partage, il ne se cherche pas.
  useEffect(() => {
    const meta = document.createElement('meta')
    meta.name = 'robots'
    meta.content = 'noindex'
    document.head.appendChild(meta)
    return () => meta.remove()
  }, [])

  const classement = useMemo(() => {
    if (!donnees) return []
    const finis = new Set(donnees.matchs.filter((m) => m.statut === 'termine').map((m) => m.id))
    const t = Object.fromEntries(donnees.membres.map((m) => [m.user_id, { ...m, points: 0, buts: 0, passes: 0 }]))
    for (const r of donnees.resultats) {
      if (!finis.has(r.match_id) || !t[r.user_id]) continue
      t[r.user_id].points += r.points
      t[r.user_id].buts += r.buts || 0
      t[r.user_id].passes += r.passes || 0
    }
    const liste = Object.values(t).sort((a, b) => b.points - a.points)
    liste.forEach((c) => (c.rang = 1 + liste.filter((x) => x.points > c.points).length))
    return liste
  }, [donnees])

  const stats = useMemo(() => (donnees ? statsPool(donnees) : null), [donnees])

  const allerAuSite = () => naviguer(connecte ? '/pools' : '/')

  return (
    <div className="page page-large page-publique">
      <DecorArena />
      <Foule />
      <header className="entete">
        <span className="marque">{NOM_SITE}</span>
        <button type="button" className="bouton-principal" onClick={allerAuSite}>
          {connecte ? 'Mes pools' : 'Crée ton pool'}
        </button>
      </header>

      <main className="contenu">
        {erreur ? (
          <div className="vide">
            <h1 className="titre-page">Page introuvable</h1>
            <p>{erreur}</p>
          </div>
        ) : !donnees ? (
          <div className="squelette grand" aria-busy="true" />
        ) : (
          <Contenu donnees={donnees} classement={classement} stats={stats} allerAuSite={allerAuSite} connecte={connecte} />
        )}
      </main>
      <Bandes />
    </div>
  )
}

function Contenu({ donnees, classement, stats, allerAuSite, connecte }) {
  const { pool, membres, matchs, resultats } = donnees
  const parId = Object.fromEntries(membres.map((m) => [m.user_id, m]))
  const finis = matchs.filter((m) => m.statut === 'termine')
  const derniers = finis.slice(-5).reverse()
  const courbe = (() => {
    if (finis.length < 2) return null
    const parMatch = {}
    for (const r of resultats) (parMatch[r.match_id] ||= {})[r.user_id] = r.points
    return classement.slice(0, 6).map((c) => {
      let total = 0
      return { cle: c.user_id, libelle: c.pseudo, couleur: c.couleur, valeurs: [0, ...finis.map((m) => (total += parMatch[m.id]?.[c.user_id] || 0))] }
    })
  })()

  return (
    <>
      <section className="public-hero">
        <span className="public-logos" aria-hidden="true">
          {pool.equipes.map((e) => (
            <LogoEquipe key={e} abbrev={e} taille={56} />
          ))}
        </span>
        <h1 className="titre-page">{pool.nom}</h1>
        <p className="discret">
          {pool.type === 'series' ? 'Pool des séries' : pool.type === 'complet' ? 'Pool saison + séries' : 'Pool de la saison'} {libelleSaison(pool.saison)}, {membres.length} membre
          {membres.length > 1 ? 's' : ''}, {finis.length} match{finis.length > 1 ? 's' : ''} joué{finis.length > 1 ? 's' : ''}
        </p>
      </section>

      {pool.statut !== 'actif' && classement[0]?.points > 0 && (
        <div className="champion-pool">
          <BanniereChampion pool={pool} champions={classement.filter((c) => c.rang === 1)} points={classement[0].points} grande />
        </div>
      )}

      <LaUne donnees={donnees} />

      <div className="public-grille">
        <section className="bloc">
          <h2>Classement</h2>
          <ol className="classement-mini public-classement">
            {classement.map((c) => (
              <li key={c.user_id}>
                <span className="classement-mini-rang">{c.rang}</span>
                <PastilleMembre couleur={c.couleur} pseudo={c.pseudo} taille={28} />
                <span className="classement-mini-nom">
                  <span>{c.pseudo}</span>
                  <span className="discret bracket-detail">
                    {c.buts} B, {c.passes} A
                  </span>
                </span>
                <span />
                <b className="classement-mini-points">{pts(c.points)}</b>
              </li>
            ))}
          </ol>
        </section>
        {courbe && (
          <section className="bloc">
            <h2>La course</h2>
            <CourbeCourse series={courbe} hauteur={240} />
          </section>
        )}
      </div>

      {stats?.trophees.length > 0 && (
        <section className="voute">
          <div className="voute-entete">
            <h2>Les trophées</h2>
          </div>
          <ul className="bannieres">
            {stats.trophees.map((t, i) => (
              <li
                key={t.cle}
                className="banniere"
                style={{ '--couleur': t.gagnants.length === 1 ? t.gagnants[0].couleur : '#4a5a75', '--i': i }}
              >
                <div className="banniere-tissu">
                  <span className="banniere-icone" aria-hidden="true">
                    {t.icone}
                  </span>
                  <span className="banniere-titre">{t.titre}</span>
                  <span className={`banniere-gagnant${t.gagnants.length > 2 ? ' plusieurs' : ''}`}>
                    {t.gagnants.map((g) => g.pseudo).join(', ')}
                  </span>
                  <span className="banniere-detail">{t.detail}</span>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {derniers.length > 0 && (
        <section className="bloc">
          <h2>Derniers matchs</h2>
          <ul className="public-matchs">
            {derniers.map((m) => (
              <li key={m.id}>
                <div className="public-match-entete">
                  <span className="discret">{jourCourt(m.date_match)}</span>
                  <b>
                    {m.equipe_vis} {m.score_vis}–{m.score_dom} {m.equipe_dom}
                  </b>
                </div>
                <ul className="public-choix">
                  {resultats
                    .filter((r) => r.match_id === m.id && parId[r.user_id])
                    .sort((a, b) => b.points - a.points)
                    .map((r) => (
                      <li key={r.user_id}>
                        <PastilleMembre couleur={parId[r.user_id].couleur} pseudo={parId[r.user_id].pseudo} taille={20} />
                        <span>{parId[r.user_id].pseudo}</span>
                        <Photo nhlId={r.joueur_nhl_id} taille={24} />
                        <span className="discret">{r.joueur_nom}</span>
                        <b>{pts(r.points)}</b>
                      </li>
                    ))}
                </ul>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="public-cta">
        <h2>Ton pool à toi, avec ta gang</h2>
        <p>Un joueur par match, le pointage à deviner, les trophées et le trash talk. Gratuit.</p>
        <button type="button" className="bouton-principal large" onClick={allerAuSite}>
          {connecte ? 'Retour à mes pools' : 'Créer mon pool'}
        </button>
      </section>
    </>
  )
}
