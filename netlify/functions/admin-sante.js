// Quartier général : vérifie que les sources du site répondent (API de la
// LNH, blessés ESPN, base de données). Réservé à l'admin, appelé seulement
// quand l'admin ouvre la page.
import { SANS_CACHE, json, supabaseAdmin, utilisateurConnecte } from '../lib/commun.js'

async function tester(nom, f) {
  const debut = Date.now()
  try {
    const detail = await f()
    return { nom, ok: true, ms: Date.now() - debut, detail }
  } catch (err) {
    return { nom, ok: false, ms: Date.now() - debut, detail: String(err?.message || err).slice(0, 200) }
  }
}

async function lire(url) {
  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), 6000)
  try {
    const r = await fetch(url, { signal: ctrl.signal, headers: { 'user-agent': 'pool-ligue' } })
    if (!r.ok) throw new Error(`HTTP ${r.status}`)
    return await r.json()
  } finally {
    clearTimeout(t)
  }
}

export async function handler(event) {
  try {
    const supabase = supabaseAdmin()
    const user = await utilisateurConnecte(supabase, event)
    if (!user) return json(401, { error: 'Connecte-toi.' }, SANS_CACHE)
    const { data: admin } = await supabase.from('pl_admins').select('user_id').eq('user_id', user.id).maybeSingle()
    if (!admin) return json(403, { error: 'Réservé à l’admin du site.' }, SANS_CACHE)
    const jour = new Date().toISOString().slice(0, 10)
    const tests = await Promise.all([
      tester('API de la LNH', async () => {
        const d = await lire(`https://api-web.nhle.com/v1/score/${jour}`)
        return `${(d.games || []).length} match(s) aujourd’hui`
      }),
      tester('Blessés (ESPN)', async () => {
        const d = await lire('https://site.api.espn.com/apis/site/v2/sports/hockey/nhl/injuries')
        return `${(d.injuries || []).length} équipe(s)`
      }),
      tester('Base de données', async () => {
        const { count, error } = await supabase.from('pl_pools').select('id', { count: 'exact', head: true })
        if (error) throw error
        return `${count} pool(s)`
      }),
    ])
    return json(200, { tests, quand: new Date().toISOString() }, SANS_CACHE)
  } catch (err) {
    return json(500, { error: err.message }, SANS_CACHE)
  }
}
