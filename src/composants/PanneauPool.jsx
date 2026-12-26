import { naviguer } from '../lib/routeur'
import { useMemo } from 'react'
import { useDonnees } from '../lib/useDonnees'
import { statsPool } from '../lib/statsPool'
import { decompte, heure, jourCourt, useMaintenant } from '../lib/temps'
import { rangFr } from '../lib/format'
import { equipe, couleurSurFonce } from '../../netlify/functions/_equipes.js'
import { LogoEquipe, LogoFiligrane, PastilleMembre, Photo } from './Pastilles'
import ListeBlesses from './Blesses'
import LaUne from './LaUne'

// Le panneau à droite de la page d'un pool (grand écran) : le prochain
// match, le classement en bref, les trophées et les équipes suivies.
export default function PanneauPool({ donnees, classement, moi, allerA, voirMembre }) {
  return (
    <aside className="panneau-infos panneau-pool" aria-label="Le pool en un coup d’œil">
      <LaUne donnees={donnees} compacte />
      <ProchainMatch donnees={donnees} moi={moi} allerA={allerA} />
      <ClassementMini donnees={donnees} classement={classement} moi={moi} allerA={allerA} voirMembre={voirMembre} />
      <TropheesMini donnees={donnees} allerA={allerA} />
      <EquipesDuPool equipes={donnees.pool.equipes} eliminees={donnees.pool.equipes_eliminees || []} />
      <section className="carte-info">
        <div className="carte-info-entete">
          <h2>Blessés</h2>
          <button type="button" className="lien-section" onClick={() => naviguer('/blesses')}>
            Tous
          </button>
        </div>
        <ListeBlesses equipes={donnees.pool.equipes} limite={5} compacte />
      </section>
    </aside>
  )
}

function ProchainMatch({ donnees, moi, allerA }) {
  const maintenant = useMaintenant(30e3)
  const m = donnees.matchs.find((x) => x.statut === 'a_venir')
  if (!m) return null
  const debut = new Date(m.date_match).getTime()
  const reste = debut - maintenant
  const mien = donnees.choix.find((c) => c.match_id === m.id && c.user_id === moi)
  const position = (m.ordre_choix || []).indexOf(moi)
  const prono = donnees.pronostics.find((p) => p.match_id === m.id && p.user_id === moi)
  return (
    <section
      className="carte-info prochain-pool"
      style={{
        '--club-vis': couleurSurFonce(equipe(m.equipe_vis).couleur),
        '--club-dom': couleurSurFonce(equipe(m.equipe_dom).couleur),
      }}
    >
      <span className="prochain-filigranes" aria-hidden="true">
        <LogoFiligrane abbrev={m.equipe_vis} />
        <LogoFiligrane abbrev={m.equipe_dom} />
      </span>
      <div className="carte-info-entete">
        <h2>{reste <= 0 ? 'Match en cours' : 'Prochain match'}</h2>
        <span className="discret">
          {jourCourt(m.date_match)}, {heure(m.date_match)}
        </span>
      </div>
      <div className="prochain-face">
        <span className="prochain-equipe">
          <LogoEquipe abbrev={m.equipe_vis} taille={54} />
          <b>{m.equipe_vis}</b>
        </span>
        <span className="prochain-centre">
          {reste > 0 && reste < 24 * 3600e3 ? (
            <span className="prochain-decompte" aria-label="Temps avant le match">
              {String(decompte(reste).h).padStart(2, '0')}:{String(decompte(reste).m).padStart(2, '0')}
            </span>
          ) : (
            <span className="prochain-a">@</span>
          )}
        </span>
        <span className="prochain-equipe">
          <LogoEquipe abbrev={m.equipe_dom} taille={54} />
          <b>{m.equipe_dom}</b>
        </span>
      </div>
      <button type="button" className="prochain-moi" onClick={() => allerA('matchs')}>
        {mien ? (
          <span className="prochain-joueur">
            <Photo nhlId={mien.joueur_nhl_id} abbrev={mien.equipe} numero={mien.joueur_numero} taille={40} />
            <span>
              <span className="discret">Ton joueur</span>
              <b>{mien.joueur_nom}</b>
            </span>
          </span>
        ) : (
          <span className="prochain-joueur">
            <span className="rondelle petite" aria-hidden="true" />
            <span>
              <span className="discret">Ton joueur</span>
              <b>{position >= 0 ? `Tu choisis ${rangFr(position + 1)}` : 'Pas dans ce match'}</b>
            </span>
          </span>
        )}
        {donnees.pronosticsActifs && (
          <span className={`prochain-prono${prono ? ' fait' : ''}`}>
            <span className="discret">Pointage</span>
            <b>{prono ? `${prono.score_vis}–${prono.score_dom}` : 'À deviner'}</b>
          </span>
        )}
      </button>
    </section>
  )
}

function ClassementMini({ donnees, classement, moi, allerA, voirMembre }) {
  // La photo du dernier joueur de chacun
  const derniers = useMemo(() => {
    const d = {}
    for (const r of donnees.resultats) d[r.user_id] = r
    return d
  }, [donnees.resultats])
  if (!classement.length) return null
  const haut = classement.slice(0, 6)
  const moiLigne = classement.find((c) => c.user_id === moi)
  const lignes = moiLigne && !haut.includes(moiLigne) ? [...haut, moiLigne] : haut
  const meneur = classement[0].points
  return (
    <section className="carte-info">
      <div className="carte-info-entete">
        <h2>Classement</h2>
        <button type="button" className="lien-section" onClick={() => allerA('classement')}>
          Complet
        </button>
      </div>
      <ol className="classement-mini">
        {lignes.map((c) => {
          const r = derniers[c.user_id]
          return (
            <li key={c.user_id} className={c.user_id === moi ? 'moi' : ''}>
              <span className="classement-mini-rang">{c.rang}</span>
              <PastilleMembre couleur={c.couleur} pseudo={c.pseudo} taille={24} />
              <button type="button" className="classement-mini-nom lien-membre" onClick={() => voirMembre?.(c.user_id)}>
                <span>{c.pseudo}</span>
                <span className="classement-mini-barre" style={{ '--part': meneur ? c.points / meneur : 0, '--couleur': c.couleur }} />
              </button>
              {r ? <Photo nhlId={r.joueur_nhl_id} taille={28} /> : <span />}
              <b className="classement-mini-points">{c.points}</b>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

function TropheesMini({ donnees, allerA }) {
  const trophees = useMemo(() => statsPool(donnees).trophees.slice(0, 4), [donnees])
  if (!trophees.length) return null
  return (
    <section className="carte-info">
      <div className="carte-info-entete">
        <h2>Trophées</h2>
        <button type="button" className="lien-section" onClick={() => allerA('classement')}>
          Tous
        </button>
      </div>
      <ul className="trophees-mini">
        {trophees.map((t) => (
          <li key={t.cle} style={{ '--couleur': t.gagnants.length === 1 ? t.gagnants[0].couleur : '#4a5a75' }}>
            <span className="trophee-mini-icone" aria-hidden="true">
              {t.icone}
            </span>
            <span className="trophee-mini-texte">
              <b>{t.titre}</b>
              <span className="discret">
                {t.gagnants.length > 2 ? `${t.gagnants.length} ex æquo` : t.gagnants.map((g) => g.pseudo).join(' et ')}, {t.detail}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}

function EquipesDuPool({ equipes, eliminees }) {
  const { donnees } = useDonnees('classement-nhl', 0, 15 * 60e3)
  const parAbbrev = Object.fromEntries((donnees?.equipes || []).map((e) => [e.abbrev, e]))
  return (
    <section className="carte-info">
      <div className="carte-info-entete">
        <h2>{equipes.length > 1 ? 'Les équipes du pool' : 'L’équipe du pool'}</h2>
      </div>
      <ul className="equipes-pool">
        {equipes.map((abbrev) => {
          const e = equipe(abbrev)
          const c = parAbbrev[abbrev]
          return (
            <li key={abbrev} className={eliminees.includes(abbrev) ? 'eliminee' : ''} style={{ '--club': couleurSurFonce(e.couleur) }}>
              <LogoEquipe abbrev={abbrev} taille={44} />
              <span className="equipe-pool-nom">
                <b>
                  {e.ville} {e.nom}
                </b>
                <span className="discret">
                  {eliminees.includes(abbrev)
                    ? 'Éliminée'
                    : c
                      ? `${c.victoires}-${c.defaites}-${c.defaites_prol}, ${c.rang_division === 1 ? '1re' : `${c.rang_division}e`} ${c.division}`
                      : ' '}
                </span>
              </span>
              {c && <b className="equipe-pool-points">{c.points}</b>}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
