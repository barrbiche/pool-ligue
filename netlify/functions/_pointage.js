// Règles de pointage d'un pool (pur : utilisé par le site et les fonctions).
export const POINTAGE_DEFAUT = { but: 2, passe: 1, chapeau: 3, devine: 2 }

// Valeurs propres : des entiers de 0 à 10, les manquantes prennent le défaut.
export function reglesPointage(brut) {
  const r = { ...POINTAGE_DEFAUT }
  for (const cle of Object.keys(POINTAGE_DEFAUT)) {
    const v = Number(brut?.[cle])
    if (Number.isInteger(v) && v >= 0 && v <= 10) r[cle] = v
  }
  return r
}

