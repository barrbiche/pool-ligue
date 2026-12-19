import { useEffect, useState } from 'react'
import { lireFonction } from '../lib/api'
import { supabase } from '../lib/supabase'
import { retour } from '../lib/routeur'
import { jourCourt } from '../lib/temps'
import { POSITIONS, age, enSecondes, libelleSaison, libelleSaisonCourt, minutes, plusMoins, pourcentage, rangFr } from '../lib/format'
import { couleurSurFonce, equipe as infoEquipe } from '../../netlify/functions/_equipes.js'
import { PastilleEquipe, Photo } from './Pastilles'
import { CourbeCourse } from './Graphiques'
import { texteBlessure, trouverBlessure } from '../lib/joueursInfos'
import { useBlessures } from '../lib/useJoueursInfos'

const PAYS = { CAN: 'Canada', USA: 'États-Unis', SWE: 'Suède', FIN: 'Finlande', RUS: 'Russie', CZE: 'Tchéquie', SVK: 'Slovaquie', CHE: 'Suisse', DEU: 'Allemagne', DNK: 'Danemark', LVA: 'Lettonie', NOR: 'Norvège', AUT: 'Autriche', FRA: 'France', SVN: 'Slovénie', BLR: 'Bélarus', KAZ: 'Kazakhstan', UKR: 'Ukraine', GBR: 'Royaume-Uni', AUS: 'Australie', NLD: 'Pays-Bas', POL: 'Pologne' }

// Page complète (route /joueur/:id), avec bouton de retour.
export function PageJoueur({ id }) {
  return (
    <div className="page page-large">
      <header className="entete">
        <button type="button" className="bouton-fantome" onClick={() => retour('/joueurs')}>
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
          Retour
        </button>
      </header>
      <main className="contenu">
        <FicheJoueur id={id} />
      </main>
    </div>
  )
}

// La fiche elle-même. « compact » : version courte dans la feuille de choix.
export default function FicheJoueur({ id, compact = false }) {
  const [etat, setEtat] = useState({ id: null, fiche: null, erreur: '' })
  const blessures = useBlessures()
  const [dansMesPools, setDansMesPools] = useState(null)

  useEffect(() => {
    let actif = true
    lireFonction(`joueur?id=${id}`, 15 * 60e3)
      .then((f) => actif && setEtat({ id, fiche: f, erreur: '' }))
      .catch((e) => actif && setEtat({ id, fiche: null, erreur: e.message }))
    // Ce que ce joueur a donné dans mes pools (les règles RLS limitent à mes pools)
    ;(async () => {
      const { data: session } = await supabase.auth.getSession()
      const moi = session.session?.user?.id
      const { data } = await supabase.from('pl_resultats').select('user_id, points').eq('joueur_nhl_id', id)
      if (!actif || !data) return
      const miens = data.filter((r) => r.user_id === moi)
      setDansMesPools({
        fois: data.length,
        mesFois: miens.length,
        mesPoints: miens.reduce((t, r) => t + r.points, 0),
      })
    })()
    return () => {
      actif = false
    }
  }, [id])

  if (etat.erreur && etat.id === id) return <p className="erreur">{etat.erreur}</p>
  if (!etat.fiche || etat.id !== id) return <div className="squelette grand" aria-busy="true" />
  const f = etat.fiche
  const eq = infoEquipe(f.equipe)
  const ans = age(f.naissance.date)
  const gardien = f.position === 'G'

  return (
    <article className={`fiche${compact ? ' compacte' : ''}`} style={{ '--club': eq.couleur }}>
      <header className="fiche-entete">
        <Photo nhlId={f.id} photo={f.photo} abbrev={f.equipe} numero={f.numero} taille={compact ? 76 : 120} />
        <div className="fiche-identite">
          <span className="fiche-prenom">{f.prenom}</span>
          <h1 className="fiche-nom">{f.nom}</h1>
          <span className="fiche-poste">
            {f.equipe && <PastilleEquipe abbrev={f.equipe} taille="petite" />}
            {POSITIONS[f.position] || f.position}
            {f.numero ? `, #${f.numero}` : ''}
          </span>
        </div>
      </header>

      {trouverBlessure(blessures, `${f.prenom} ${f.nom}`, f.equipe) && (
        <p className="bandeau-blesse" role="status">
          <b>Blessé</b> {texteBlessure(trouverBlessure(blessures, `${f.prenom} ${f.nom}`, f.equipe))}
          <span className="discret"> (source non officielle)</span>
        </p>
      )}

      <ul className="fiche-bio">
        {ans !== null && <li>{ans} ans</li>}
        {f.taille_cm && (
          <li>
            {(f.taille_cm / 100).toFixed(2).replace('.', ',')}&nbsp;m, {f.poids_kg}&nbsp;kg
          </li>
        )}
        {f.lance && <li>Lance de la {f.lance === 'L' ? 'gauche' : 'droite'}</li>}
        {f.naissance.ville && (
          <li>
            Né à {f.naissance.ville}
            {f.naissance.province ? ` (${f.naissance.province})` : ''}, {PAYS[f.naissance.pays] || f.naissance.pays}
          </li>
        )}
        {f.repechage ? (
          <li>
            Repêché en {f.repechage.annee}, {rangFr(f.repechage.rang)} au total ({f.repechage.equipe})
          </li>
        ) : (
          !compact && <li>Jamais repêché</li>
        )}
      </ul>

      {gardien ? (
        <p className="note">Les gardiens ne comptent pas dans le pool : leurs statistiques détaillées ne sont pas affichées.</p>
      ) : (
        <>
          <TableauSaison f={f} />
          <Forme matchs={f.matchs} />
          <Progression matchs={f.matchs} couleur={eq.couleur} />
          {dansMesPools && dansMesPools.fois > 0 && (
            <section className="bloc fiche-pools">
              <h2>Dans tes pools</h2>
              <p>
                Choisi {dansMesPools.fois} fois.{' '}
                {dansMesPools.mesFois > 0
                  ? `Toi, tu l’as pris ${dansMesPools.mesFois} fois pour ${dansMesPools.mesPoints} point${dansMesPools.mesPoints > 1 ? 's' : ''}.`
                  : 'Tu ne l’as jamais pris.'}
              </p>
            </section>
          )}
          <Journal matchs={f.matchs} compact={compact} serie={f.type_journal === 3} />
          {!compact && <Carriere f={f} />}
        </>
      )}
    </article>
  )
}

function TableauSaison({ f }) {
  const s = f.saison
  const tgMoy = (() => {
    const t = f.matchs.map((m) => enSecondes(m.tg)).filter((v) => v !== null)
    return t.length ? t.reduce((a, b) => a + b, 0) / t.length : null
  })()
  if (!s || s.mj === 0) {
    return (
      <section className="bloc">
        <h2>Saison {libelleSaison(f.saison_code)}</h2>
        <p className="note">Pas encore de match cette saison.</p>
      </section>
    )
  }
  const grands = [
    ['Buts', s.b],
    ['Passes', s.a],
    ['Points', s.pts],
  ]
  const petits = [
    ['Matchs', s.mj],
    ['+/-', plusMoins(s.pm)],
    ['Points en AN', s.ppp],
    ['Tirs', s.tirs],
    ['% de tirs', pourcentage(s.pct_tir)],
    ['Temps de glace', minutes(tgMoy)],
    ['Buts gagnants', s.bg],
    ['Pénalités', `${s.pun} min`],
  ]
  return (
    <section className="bloc">
      <h2>Saison {libelleSaison(f.saison_code)}</h2>
      <div className="tableau-stats">
        {grands.map(([libelle, valeur]) => (
          <div key={libelle} className="tableau-stat">
            <span className="led led-stat">
              <span className="led-fond" aria-hidden="true">
                {String(valeur).replace(/\d/g, '8')}
              </span>
              <span className="led-texte">{valeur}</span>
            </span>
            <span className="tableau-stat-libelle">{libelle}</span>
          </div>
        ))}
      </div>
      <dl className="grille-stats">
        {petits.map(([libelle, valeur]) => (
          <div key={libelle}>
            <dt>{libelle}</dt>
            <dd>{valeur}</dd>
          </div>
        ))}
      </dl>
      {f.series && f.series.mj > 0 && (
        <p className="note">
          En séries : {f.series.mj} matchs, {f.series.b} B, {f.series.a} A, {f.series.pts} PTS.
        </p>
      )}
    </section>
  )
}

// Les 10 derniers matchs en barres : buts en rouge, passes en bleu.
const HAUTEUR_BARRES = 110
function Forme({ matchs }) {
  const derniers = matchs.slice(0, 10).reverse()
  if (derniers.length === 0) return null
  const cinq = matchs.slice(0, 5)
  const ptsCinq = cinq.reduce((t, m) => t + m.pts, 0)
  const total = derniers.reduce((t, m) => t + m.pts, 0)
  const etiquette = cinq.length === 5 && ptsCinq >= 5 ? 'En feu' : cinq.length === 5 && ptsCinq === 0 ? 'Froid' : null
  const max = Math.max(3, ...derniers.map((m) => m.pts))
  return (
    <section className="bloc">
      <div className="bloc-entete">
        <h2>Forme</h2>
        {etiquette && <span className={`etiquette etiquette-${etiquette === 'En feu' ? 'feu' : 'froid'}`}>{etiquette}</span>}
      </div>
      <p className="discret">
        {total} point{total > 1 ? 's' : ''} dans ses {derniers.length} derniers matchs
      </p>
      <div className="barres" role="img" aria-label={`Points par match, du plus ancien au plus récent : ${derniers.map((m) => m.pts).join(', ')}`}>
        {derniers.map((m, i) => (
          <div key={m.id} className="barre" style={{ '--delai': `${i * 45}ms` }}>
            <div className="barre-pile" style={{ height: `${Math.round((m.pts / max) * HAUTEUR_BARRES)}px` }}>
              {m.a > 0 && <span className="barre-passes" style={{ flexGrow: m.a }} />}
              {m.b > 0 && <span className="barre-buts" style={{ flexGrow: m.b }} />}
            </div>
            <span className="barre-valeur">{m.pts}</span>
            <span className="barre-adv">
              {m.domicile ? '' : '@'}
              {m.adversaire}
            </span>
          </div>
        ))}
      </div>
      <p className="legende-barres">
        <span className="pastille-legende buts" /> Buts <span className="pastille-legende passes" /> Passes
      </p>
    </section>
  )
}

// Points cumulés de la saison, match après match.
function Progression({ matchs, couleur }) {
  if (matchs.length < 3) return null
  let total = 0
  const valeurs = [0, ...[...matchs].reverse().map((m) => (total += m.pts))]
  return (
    <section className="bloc">
      <h2>Progression</h2>
      <CourbeCourse
        series={[{ cle: 'pts', libelle: 'Points', couleur: couleurSurFonce(couleur), valeurs }]}
        hauteur={170}
        remplir
        etiquetteFin={false}
      />
      <p className="discret">
        {total} points en {matchs.length} matchs cette saison.
      </p>
    </section>
  )
}

function Journal({ matchs, compact, serie }) {
  const [tout, setTout] = useState(false)
  if (!matchs.length) return null
  const visibles = tout ? matchs : matchs.slice(0, compact ? 5 : 10)
  return (
    <section className="bloc">
      <h2>{serie ? 'Matchs des séries' : 'Matchs de la saison'}</h2>
      <table className="table-lnh table-journal">
        <thead>
          <tr>
            <th scope="col" className="gauche">Date</th>
            <th scope="col" className="gauche">Adv.</th>
            <th scope="col" title="Buts">B</th>
            <th scope="col" title="Passes">A</th>
            <th scope="col" title="Points">PTS</th>
            <th scope="col" title="Plus-moins" className="col-ordi">+/-</th>
            <th scope="col" title="Tirs" className="col-ordi">T</th>
            <th scope="col" title="Temps de glace">TG</th>
          </tr>
        </thead>
        <tbody>
          {visibles.map((m) => (
            <tr key={m.id} className={m.pts >= 3 ? 'gros-match' : ''}>
              <td className="gauche">{jourCourt(`${m.date}T17:00:00Z`)}</td>
              <td className="gauche">
                <span className="cellule-equipe">
                  <span className="discret">{m.domicile ? 'vs' : '@'}</span>
                  <PastilleEquipe abbrev={m.adversaire} taille="petite" />
                </span>
              </td>
              <td>{m.b}</td>
              <td>{m.a}</td>
              <td className="fort">{m.pts}</td>
              <td className="col-ordi">{plusMoins(m.pm)}</td>
              <td className="col-ordi">{m.tirs}</td>
              <td>{m.tg || '–'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {matchs.length > visibles.length && (
        <button type="button" className="bouton-fantome" onClick={() => setTout(true)}>
          Voir les {matchs.length} matchs
        </button>
      )}
    </section>
  )
}

function Carriere({ f }) {
  const [toutesLigues, setToutesLigues] = useState(false)
  const lnh = f.saisons.filter((s) => s.ligue === 'NHL')
  const lignes = toutesLigues || lnh.length === 0 ? f.saisons : lnh
  if (!lignes.length) return null
  return (
    <section className="bloc">
      <div className="bloc-entete">
        <h2>Carrière</h2>
        {lnh.length > 0 && lnh.length < f.saisons.length && (
          <button type="button" className="bouton-fantome" onClick={() => setToutesLigues((v) => !v)}>
            {toutesLigues ? 'LNH seulement' : 'Toutes les ligues'}
          </button>
        )}
      </div>
      <table className="table-lnh">
        <thead>
          <tr>
            <th scope="col" className="gauche">Saison</th>
            <th scope="col" className="gauche">Équipe</th>
            <th scope="col" title="Matchs joués">MJ</th>
            <th scope="col" title="Buts">B</th>
            <th scope="col" title="Passes">A</th>
            <th scope="col" title="Points">PTS</th>
          </tr>
        </thead>
        <tbody>
          {lignes.map((s, i) => (
            <tr key={`${s.saison}-${s.equipe}-${i}`}>
              <td className="gauche">{libelleSaisonCourt(s.saison)}</td>
              <td className="gauche nom-equipe-carriere">
                {s.ligue === 'NHL' ? s.equipe_court || s.equipe : s.equipe}
                {toutesLigues && s.ligue !== 'NHL' ? <span className="discret"> ({s.ligue})</span> : null}
              </td>
              <td>{s.mj}</td>
              <td>{s.b}</td>
              <td>{s.a}</td>
              <td className="fort">{s.pts}</td>
            </tr>
          ))}
          {f.carriere && (
            <tr className="total">
              <td className="gauche" colSpan={2}>
                Total LNH
              </td>
              <td>{f.carriere.mj}</td>
              <td>{f.carriere.b}</td>
              <td>{f.carriere.a}</td>
              <td className="fort">{f.carriere.pts}</td>
            </tr>
          )}
        </tbody>
      </table>
    </section>
  )
}
