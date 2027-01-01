import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { appelFonction } from '../lib/api'
import { NOM_SITE } from '../lib/marque'
import { MIN, depuis, heure, problemes } from '../lib/qg'

// Le quartier général de l'admin : est-ce que tout roule, et les chiffres du site.
export function useEstAdmin(moi) {
  const [admin, setAdmin] = useState(false)
  useEffect(() => {
    if (!moi) return
    let vivant = true
    supabase.rpc('pl_est_admin').then(({ data }) => vivant && setAdmin(data === true))
    return () => {
      vivant = false
    }
  }, [moi])
  return moi ? admin : false
}

export default function QuartierGeneral({ moi }) {
  const admin = useEstAdmin(moi)
  const [qg, setQg] = useState(null)
  const [sante, setSante] = useState(null)
  const [retours, setRetours] = useState(null) // null = pas installé
  const [erreur, setErreur] = useState('')
  const [charge, setCharge] = useState(false)

  const charger = useCallback(async () => {
    setCharge(true)
    setErreur('')
    const [a, b, c] = await Promise.allSettled([supabase.rpc('pl_admin_qg'), appelFonction('admin-sante'), supabase.rpc('pl_admin_retours')])
    setRetours(c.status === 'fulfilled' && !c.value.error ? c.value.data || [] : null)
    if (a.status === 'fulfilled' && !a.value.error) setQg(a.value.data)
    else setErreur(a.value?.error?.message || a.reason?.message || 'Impossible de lire les données.')
    setSante(b.status === 'fulfilled' ? b.value : { tests: [{ nom: 'Fonctions Netlify', ok: false, detail: b.reason?.message || 'erreur' }] })
    setCharge(false)
  }, [])

  useEffect(() => {
    document.title = `Quartier général : ${NOM_SITE}`
  }, [])

  useEffect(() => {
    if (admin) charger()
  }, [admin, charger])

  if (!admin) {
    return (
      <div className="page">
        <main className="contenu">
          <h1 className="titre-page">Quartier général</h1>
          <p className="note">Cette page est réservée à l’admin du site.</p>
        </main>
      </div>
    )
  }

  const liste = problemes(qg, sante)

  return (
    <div className="page page-large">
      <main className="contenu qg">
        <div className="qg-entete">
          <h1 className="titre-page">Quartier général</h1>
          <button type="button" className="bouton-secondaire" onClick={charger} disabled={charge}>
            {charge ? 'Vérification…' : 'Revérifier'}
          </button>
        </div>

        {erreur && (
          <p className="erreur" role="alert">
            {erreur} Si ça parle de « pl_admin_qg », roule le SQL du quartier général dans Supabase.
          </p>
        )}

        {qg && (
          <div className={`qg-etat ${liste.length ? 'qg-etat-probleme' : 'qg-etat-ok'}`}>
            <b>{liste.length ? `${liste.length} problème${liste.length > 1 ? 's' : ''} à regarder` : 'Tout roule'}</b>
            {liste.length > 0 && (
              <ul>
                {liste.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div className="qg-grille">
          <section className="panneau qg-carte">
            <h2>Systèmes</h2>
            <ul className="qg-liste">
              <li>
                <span className={`qg-voyant ${qg?.robot?.maj && Date.now() - new Date(qg.robot.maj) < 40 * MIN ? 'ok' : 'ko'}`} />
                <span>Robot automatique</span>
                <span className="discret">{qg ? depuis(qg.robot?.maj) : '…'}</span>
              </li>
              {(sante?.tests || []).map((t) => (
                <li key={t.nom}>
                  <span className={`qg-voyant ${t.ok ? 'ok' : 'ko'}`} />
                  <span>{t.nom}</span>
                  <span className="discret">{t.ok ? `${t.detail}, ${t.ms} ms` : t.detail}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="panneau qg-carte">
            <h2>Le site en chiffres</h2>
            {qg ? (
              <div className="qg-chiffres">
                <Chiffre valeur={qg.membres} texte="membres" plus={qg.membres_7j} />
                <Chiffre valeur={qg.pools_actifs} texte="pools actifs" plus={qg.pools_7j} />
                <Chiffre valeur={qg.choix_24h} texte="choix en 24 h" detail={`${qg.choix_auto_24h} automatiques`} />
                <Chiffre valeur={qg.matchs_24h} texte="matchs de pool en 24 h" />
                <Chiffre valeur={qg.push_abonnes} texte="notifications actives" />
              </div>
            ) : (
              <div className="squelette" />
            )}
          </section>

          <section className="panneau qg-carte">
            <h2>Matchs en retard</h2>
            {!qg ? (
              <div className="squelette" />
            ) : qg.matchs_en_retard.length === 0 ? (
              <p className="note">Aucun : tous les matchs commencés ont leurs points.</p>
            ) : (
              <ul className="qg-liste">
                {qg.matchs_en_retard.map((m) => (
                  <li key={m.id}>
                    <span className="qg-voyant ko" />
                    <span>
                      {m.equipe_vis} @ {m.equipe_dom}
                    </span>
                    <span className="discret">
                      {heure(m.date_match)}, {m.pool}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <Retours retours={retours} setRetours={setRetours} />

          <section className="panneau qg-carte qg-journal">
            <h2>Journal du robot</h2>
            {!qg ? (
              <div className="squelette" />
            ) : qg.journal.length === 0 ? (
              <p className="note">Rien encore. Le robot écrit ici quand il calcule des points ou qu’il a une erreur.</p>
            ) : (
              <ul className="qg-liste">
                {qg.journal.map((j, i) => (
                  <li key={i}>
                    <span className={`qg-voyant ${j.niveau === 'erreur' ? 'ko' : 'ok'}`} />
                    <span className="qg-message">{j.message}</span>
                    <span className="discret">{heure(j.quand)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </main>
    </div>
  )
}

const TYPES_RETOUR = { bug: '🐞 Bug', idee: '💡 Idée', autre: '💬 Autre' }

// Messages des usagers (page « Écris-nous »)
function Retours({ retours, setRetours }) {
  const [tous, setTous] = useState(false)
  async function marquer(r, lu) {
    const { error } = await supabase.rpc('pl_admin_retour_lu', { p_id: r.id, p_lu: lu })
    if (!error) setRetours((liste) => liste.map((x) => (x.id === r.id ? { ...x, lu } : x)))
  }
  const nonLus = (retours || []).filter((r) => !r.lu)
  const affiches = tous ? retours || [] : nonLus
  return (
    <section className="panneau qg-carte qg-retours">
      <div className="qg-retours-entete">
        <h2>
          Messages des usagers {nonLus.length > 0 && <span className="qg-pastille">{nonLus.length} nouveau{nonLus.length > 1 ? 'x' : ''}</span>}
        </h2>
        {retours && retours.length > nonLus.length && (
          <button type="button" className="lien-action" onClick={() => setTous((v) => !v)}>
            {tous ? 'Seulement les nouveaux' : 'Voir aussi les lus'}
          </button>
        )}
      </div>
      {retours === null ? (
        <p className="note">Roule le SQL des messages dans Supabase pour les recevoir ici.</p>
      ) : affiches.length === 0 ? (
        <p className="note">Aucun nouveau message. Les usagers écrivent depuis Menu, puis « Signaler un bug ou une idée ».</p>
      ) : (
        <ul className="qg-retours-liste">
          {affiches.map((r) => (
            <li key={r.id} className={r.lu ? 'lu' : ''}>
              <div className="qg-retour-tete">
                <b>{TYPES_RETOUR[r.type] || r.type}</b>
                <span>{r.pseudo || 'Usager'}</span>
                {r.courriel && (
                  <a className="discret" href={`mailto:${r.courriel}`}>
                    {r.courriel}
                  </a>
                )}
                <span className="discret qg-retour-quand">{heure(r.quand)}</span>
              </div>
              <p className="qg-retour-message">{r.message}</p>
              <div className="qg-retour-pied">
                <span className="discret">{[r.page, r.appareil?.split(',')[0]].filter(Boolean).join(' · ')}</span>
                <button type="button" className="lien-action" onClick={() => marquer(r, !r.lu)}>
                  {r.lu ? 'Remettre en nouveau' : 'Marquer comme lu'}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function Chiffre({ valeur, texte, plus, detail }) {
  return (
    <div className="qg-chiffre">
      <b>{valeur}</b>
      <span>{texte}</span>
      {plus > 0 && <span className="qg-plus">+{plus} cette semaine</span>}
      {detail && <span className="discret">{detail}</span>}
    </div>
  )
}
