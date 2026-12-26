import { useCallback, useEffect, useRef, useState } from 'react'
import { useNouveauxButs } from '../lib/scoresDuJour'
import { chargerMesEquipes } from '../lib/mesEquipes'
import { supabase } from '../lib/supabase'
import { equipe } from '../../netlify/functions/_equipes.js'
import { useEffets } from './Effets'
import { LogoEquipe, Photo } from './Pastilles'
import { pts } from '../lib/format'

const FORCES = { pp: 'en avantage numérique', sh: 'en désavantage numérique' }

// Quand un but est compté dans un match de tes équipes : la lumière rouge
// s'allume et le but s'affiche en grand. Si c'est ton joueur (ou sa passe),
// tu vois tes points tout de suite.
export default function CelebrationBut() {
  const [file, setFile] = useState([])
  const { lumiere } = useEffets()
  const moiRef = useRef(null)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => (moiRef.current = data.session?.user?.id || null))
  }, [])

  const surBut = useCallback(async ({ match, but }) => {
    const ids = [but.joueur_id, ...but.passes.map((p) => p.id)]
    let mien = null
    if (moiRef.current) {
      const { data } = await supabase
        .from('pl_choix')
        .select('joueur_nhl_id, pl_matchs!inner(nhl_game_id)')
        .eq('user_id', moiRef.current)
        .eq('pl_matchs.nhl_game_id', match.id)
        .in('joueur_nhl_id', ids)
      if (data?.length) {
        const id = Number(data[0].joueur_nhl_id)
        mien = id === Number(but.joueur_id) ? { role: 'but', points: 2 } : { role: 'passe', points: 1 }
      }
    }
    const suivies = await chargerMesEquipes()
    if (!mien && !suivies.has(match.vis.abbrev) && !suivies.has(match.dom.abbrev)) return
    setFile((f) => [...f, { cle: `${match.id}-${but.temps}-${but.joueur_id}`, match, but, mien }])
  }, [])
  useNouveauxButs(surBut)

  const courant = file[0]
  useEffect(() => {
    if (!courant) return undefined
    lumiere()
    const id = setTimeout(() => setFile((f) => f.slice(1)), 5200)
    return () => clearTimeout(id)
  }, [courant, lumiere])

  if (!courant) return null
  const { match, but, mien } = courant
  const club = equipe(but.equipe)
  return (
    <div className="celebration" role="status" aria-live="assertive" onClick={() => setFile((f) => f.slice(1))}>
      <div className="celebration-carte" style={{ '--club': club.couleur }}>
        <span className="celebration-mot" aria-hidden="true">
          {'BUT!'.split('').map((l, i) => (
            <span key={i} style={{ '--i': i }}>
              {l}
            </span>
          ))}
        </span>
        <div className="celebration-joueur">
          <Photo nhlId={but.joueur_id} abbrev={but.equipe} taille={92} />
          <div className="celebration-texte">
            <span className="celebration-equipe">
              <LogoEquipe abbrev={but.equipe} taille={26} /> {club.nom}
            </span>
            <strong>
              {but.joueur}
              {but.total ? ` (${but.total})` : ''}
            </strong>
            <span className="discret">
              {but.passes.length ? `Passes : ${but.passes.map((p) => p.nom).join(', ')}` : 'Sans aide'}
              {FORCES[but.force] ? `, ${FORCES[but.force]}` : ''}
              {but.filet_desert ? ', dans un filet désert' : ''}
            </span>
          </div>
        </div>
        <div className="celebration-score">
          <LogoEquipe abbrev={match.vis.abbrev} taille={30} />
          <span>
            {match.vis.abbrev} {but.score_vis} – {but.score_dom} {match.dom.abbrev}
          </span>
          <LogoEquipe abbrev={match.dom.abbrev} taille={30} />
        </div>
        {mien && (
          <div className="celebration-mien">
            {mien.role === 'but' ? 'Ton joueur a marqué!' : 'Ton joueur a une passe!'}
            <span className="provisoire marque">+{pts(mien.points)}</span>
          </div>
        )}
      </div>
    </div>
  )
}
