import { useState } from 'react'
import { supabase, messageErreur } from '../lib/supabase'
import { estEnDirect, estFini } from '../lib/direct'
import { useEffets } from './Effets'
import { LogoEquipe, PastilleMembre } from './Pastilles'

// Deviner le pointage final du match : +2 points si c'est exactement le bon
// (prolongation et tirs de barrage compris). Modifiable jusqu'au début du
// match; ceux des autres apparaissent seulement quand le match commence.
export default function PointageDevine({ match, moi, membres, pronostics, faits, commence, jeu, recharger, devine = 2 }) {
  const { toast, lumiere } = useEffets()
  const duMatch = pronostics.filter((p) => p.match_id === match.id)
  const mien = duMatch.find((p) => p.user_id === moi)
  const [vis, setVis] = useState(mien?.score_vis ?? 0)
  const [dom, setDom] = useState(mien?.score_dom ?? 0)
  const [envoi, setEnvoi] = useState(false)
  const modifie = !mien || mien.score_vis !== vis || mien.score_dom !== dom

  async function enregistrer() {
    setEnvoi(true)
    const { error } = await supabase.rpc('pl_faire_pronostic', { p_match: match.id, p_dom: dom, p_vis: vis })
    setEnvoi(false)
    if (error) {
      toast(messageErreur(error), 'erreur')
      return
    }
    lumiere()
    toast(`Pointage enregistré : ${match.equipe_vis} ${vis}, ${match.equipe_dom} ${dom}`)
    recharger()
  }

  if (commence) {
    const enDirect = jeu && (estEnDirect(jeu) || estFini(jeu))
    const score = enDirect ? { vis: jeu.vis.score ?? 0, dom: jeu.dom.score ?? 0 } : null
    const parUser = Object.fromEntries(duMatch.map((p) => [p.user_id, p]))
    const pile = score ? duMatch.filter((p) => p.score_vis === score.vis && p.score_dom === score.dom).length : 0
    return (
      <section className="bloc devine">
        <div className="bloc-entete">
          <h2>Pointage deviné</h2>
          <span className="discret">
            {score ? (pile ? `${pile} pile en ce moment` : 'Personne pile en ce moment') : `+${devine} pts si exact`}
          </span>
        </div>
        <ul className="devine-liste">
          {membres.map((m) => {
            const p = parUser[m.user_id]
            const bon = p && score && p.score_vis === score.vis && p.score_dom === score.dom
            return (
              <li key={m.user_id} className={`${bon ? 'pile' : ''}${m.user_id === moi ? ' moi' : ''}`}>
                <PastilleMembre couleur={m.couleur} pseudo={m.pseudo} taille={26} />
                <span className="devine-nom">{m.pseudo}</span>
                {p ? (
                  <span className="devine-score" aria-label={`${match.equipe_vis} ${p.score_vis}, ${match.equipe_dom} ${p.score_dom}`}>
                    <span>{match.equipe_vis}</span>
                    <b>{p.score_vis}</b>
                    <span className="devine-tiret">–</span>
                    <b>{p.score_dom}</b>
                    <span>{match.equipe_dom}</span>
                  </span>
                ) : (
                  <span className="discret">Pas deviné</span>
                )}
              </li>
            )
          })}
        </ul>
      </section>
    )
  }

  const ontDevine = new Set(faits.filter((f) => f.match_id === match.id).map((f) => f.user_id))
  if (mien) ontDevine.add(moi)

  return (
    <section className="bloc devine">
      <div className="bloc-entete">
        <h2>Pointage deviné</h2>
        <span className="devine-prime">+{devine} pts si exact</span>
      </div>

      <div className="devine-tableau">
        <Compteur abbrev={match.equipe_vis} valeur={vis} changer={setVis} />
        <span className="devine-tiret" aria-hidden="true">–</span>
        <Compteur abbrev={match.equipe_dom} valeur={dom} changer={setDom} />
      </div>

      {mien && !modifie ? (
        <p className="devine-ok" role="status">
          ✓ Ton pointage est enregistré. Tu peux le changer jusqu’au match.
        </p>
      ) : (
        <button type="button" className="bouton-principal large" disabled={envoi} onClick={enregistrer}>
          {envoi ? 'Enregistrement…' : mien ? 'Changer mon pointage' : 'Enregistrer mon pointage'}
        </button>
      )}

      <div className="devine-qui">
        <span className="devine-pastilles">
          {membres.map((m) => (
            <span key={m.user_id} className={ontDevine.has(m.user_id) ? 'fait' : 'pas-fait'} title={m.pseudo}>
              <PastilleMembre couleur={m.couleur} pseudo={m.pseudo} taille={24} />
            </span>
          ))}
        </span>
        <span className="discret">
          {ontDevine.size} sur {membres.length} {ontDevine.size > 1 ? 'ont deviné' : 'a deviné'}
        </span>
      </div>
      <p className="note">
        Le pointage final, prolongation et tirs de barrage compris. Ceux des autres apparaissent quand le match commence.
      </p>
    </section>
  )
}

// Une équipe : son logo, et son nombre de buts sur l'afficheur, avec + et −.
function Compteur({ abbrev, valeur, changer }) {
  const texte = String(valeur)
  return (
    <div className="devine-equipe">
      <span className="devine-logo">
        <LogoEquipe abbrev={abbrev} taille={34} />
        <span>{abbrev}</span>
      </span>
      <div className="devine-reglage">
        <button
          type="button"
          className="devine-bouton"
          onClick={() => changer(Math.max(0, valeur - 1))}
          disabled={valeur <= 0}
          aria-label={`Un but de moins pour ${abbrev}`}
        >
          −
        </button>
        <span className="led devine-led" aria-live="polite" aria-label={`${abbrev} : ${valeur}`}>
          <span className="led-fond" aria-hidden="true">
            {texte.replace(/[0-9]/g, '8')}
          </span>
          <span key={valeur} className="led-texte devine-chiffre">
            {texte}
          </span>
        </span>
        <button
          type="button"
          className="devine-bouton"
          onClick={() => changer(Math.min(20, valeur + 1))}
          disabled={valeur >= 20}
          aria-label={`Un but de plus pour ${abbrev}`}
        >
          +
        </button>
      </div>
    </div>
  )
}
