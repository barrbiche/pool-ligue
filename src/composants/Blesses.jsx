import { useEffect, useState } from 'react'
import { lireFonction } from '../lib/api'
import { texteBlessure } from '../lib/joueursInfos'
import { LogoEquipe } from './Pastilles'

// Les blessés des équipes données (source non officielle).
export default function ListeBlesses({ equipes, limite = 0, compacte = false }) {
  const [liste, setListe] = useState(null)
  const [erreur, setErreur] = useState(false)
  useEffect(() => {
    let vivant = true
    lireFonction('blessures-lnh', 30 * 60e3)
      .then((d) => vivant && setListe(d.blessures || []))
      .catch(() => vivant && setErreur(true))
    return () => {
      vivant = false
    }
  }, [])
  if (erreur) return compacte ? null : <p className="note">La liste des blessés ne charge pas pour l’instant.</p>
  if (!liste) return <div className="squelette petit" aria-busy="true" />
  const ordre = new Map(equipes.map((e, i) => [e, i]))
  const blesses = liste
    .filter((b) => ordre.has(b.equipe))
    .sort((a, b) => ordre.get(a.equipe) - ordre.get(b.equipe) || a.nom.localeCompare(b.nom))
  const affiches = limite ? blesses.slice(0, limite) : blesses
  if (!blesses.length) return <p className="note">Aucun blessé signalé dans {equipes.length > 1 ? 'ces équipes' : 'cette équipe'}.</p>
  return (
    <>
      <ul className="liste-blesses">
        {affiches.map((b) => (
          <li key={`${b.equipe}-${b.nom}`}>
            <LogoEquipe abbrev={b.equipe} taille={compacte ? 26 : 32} />
            <span className="blesse-nom">
              <b>{b.nom}</b>
              <span className="discret">{texteBlessure(b)}</span>
            </span>
          </li>
        ))}
      </ul>
      {limite > 0 && blesses.length > limite && <p className="note">Et {blesses.length - limite} autres.</p>}
      {!compacte && <p className="note">Source non officielle (ESPN), mise à jour aux 30 minutes.</p>}
    </>
  )
}
