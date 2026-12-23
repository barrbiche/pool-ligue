import { useEffect, useState } from 'react'
import { EQUIPES } from '../../netlify/functions/_equipes.js'
import { NOM_SITE } from '../lib/marque'
import ListeBlesses from './Blesses'

// Tous les blessés de la LNH, avec un filtre par équipe.
export default function PageBlesses() {
  const [equipe, setEquipe] = useState('')
  useEffect(() => {
    document.title = `Blessés : ${NOM_SITE}`
  }, [])
  const equipes = equipe ? [equipe] : EQUIPES.map((e) => e.abbrev)
  return (
    <div className="page">
      <main className="contenu">
        <h1 className="titre-page">Blessés</h1>
        <label className="champ">
          <span>Équipe</span>
          <select value={equipe} onChange={(e) => setEquipe(e.target.value)}>
            <option value="">Toutes les équipes</option>
            {EQUIPES.map((e) => (
              <option key={e.abbrev} value={e.abbrev}>
                {e.ville} {e.nom}
              </option>
            ))}
          </select>
        </label>
        <ListeBlesses equipes={equipes} />
      </main>
    </div>
  )
}
