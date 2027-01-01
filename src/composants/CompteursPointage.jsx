import { POINTAGE_DEFAUT } from '../../netlify/lib/pointage.js'

// Les valeurs du pointage d'un pool, que le créateur peut régler (0 à 10, par demi-point).
export const CHAMPS_POINTAGE = [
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
export const virgule = (n) => Number(n).toLocaleString('fr-CA', { maximumFractionDigits: 1 })
export const estPointageDeBase = (v) => CHAMPS_POINTAGE.every(([c]) => v[c] === POINTAGE_DEFAUT[c])

export default function CompteursPointage({ valeurs, setValeurs }) {
  const changer = (cle, delta) => setValeurs((v) => ({ ...v, [cle]: Math.max(0, Math.min(10, v[cle] + delta)) }))
  return (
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
  )
}
