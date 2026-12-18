import { supabase } from './supabase'

// Appelle une fonction Netlify avec le jeton de la personne connectée.
export async function appelFonction(nom, corps) {
  const { data } = await supabase.auth.getSession()
  const jeton = data.session?.access_token
  const res = await fetch(`/.netlify/functions/${nom}`, {
    method: corps === undefined ? 'GET' : 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(jeton ? { Authorization: `Bearer ${jeton}` } : {}),
    },
    body: corps === undefined ? undefined : JSON.stringify(corps),
  })
  let json = null
  try {
    json = await res.json()
  } catch {
    // réponse vide
  }
  if (!res.ok) throw new Error(json?.error || `Erreur ${res.status}`)
  return json
}

// Lecture simple (GET) avec petit cache mémoire, pour l'alignement et la LNH.
const cache = new Map()
export async function lireFonction(chemin, dureeMs = 5 * 60e3) {
  const deja = cache.get(chemin)
  if (deja && Date.now() - deja.quand < dureeMs) return deja.valeur
  const res = await fetch(`/.netlify/functions/${chemin}`)
  const json = await res.json().catch(() => null)
  if (!res.ok) {
    // La raison technique (ex. « HTTP 400 ») aide à trouver ce qui bloque.
    const base = json?.error || `Erreur ${res.status}`
    throw new Error(json?.raison ? `${base} (${json.raison})` : base)
  }
  cache.set(chemin, { quand: Date.now(), valeur: json })
  return json
}
