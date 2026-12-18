import { createClient } from '@supabase/supabase-js'

export const supabase = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY)

// Supabase renvoie au plus 1000 lignes par requête : on lit par tranches.
// `construire(de, a)` doit retourner une requête avec .range(de, a).
export async function toutLire(construire) {
  const tout = []
  for (let de = 0; ; de += 1000) {
    const { data, error } = await construire(de, de + 999)
    if (error) throw error
    tout.push(...(data || []))
    if (!data || data.length < 1000) return tout
  }
}

// Message d'erreur lisible (les fonctions SQL lèvent déjà des phrases en français).
export function messageErreur(err) {
  const msg = String(err?.message || err || '')
  if (/failed to fetch|network|load failed/i.test(msg)) return 'Pas de connexion Internet. Vérifie ton réseau et réessaie.'
  if (/duplicate key.*joueur/i.test(msg)) return 'Ce joueur vient d’être pris par quelqu’un d’autre.'
  return msg || 'Erreur inconnue.'
}
