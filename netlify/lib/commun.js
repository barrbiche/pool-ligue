// Outils partagés par les fonctions Netlify. Tout ce qui est logique pure
// (rotation, pointage, séries) est séparé pour être testé sans Supabase.
import { createClient } from '@supabase/supabase-js'
import webpush from 'web-push'

const API = 'https://api-web.nhle.com/v1'

export function supabaseAdmin() {
  return createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
    auth: { persistSession: false },
  })
}

// ---------------------------------------------------------------------------
// API de la LNH
// ---------------------------------------------------------------------------

// fetch avec délai strict (les fonctions Netlify sont coupées après 10 à 30 s)
// et une 2e chance : une panne passagère de l'API est fréquente.
export async function fetchJson(url, delaiMs = 6000, essais = 2) {
  for (let essai = 1; essai <= essais; essai++) {
    const controleur = new AbortController()
    const minuterie = setTimeout(() => controleur.abort(), delaiMs)
    try {
      const res = await fetch(url, {
        signal: controleur.signal,
        headers: { 'User-Agent': 'pool-ligue/1.0', Accept: 'application/json' },
      })
      if (res.ok) return await res.json()
      if (res.status === 404) return null
    } catch {
      // on réessaie
    } finally {
      clearTimeout(minuterie)
    }
  }
  return null
}

export const urls = {
  calendrier: (equipe, saison) => `${API}/club-schedule-season/${equipe}/${saison}`,
  boxscore: (gameId) => `${API}/gamecenter/${gameId}/boxscore`,
  scoreDuJour: (date) => `${API}/score/${date}`,
  landing: (gameId) => `${API}/gamecenter/${gameId}/landing`,
  alignement: (equipe) => `${API}/roster/${equipe}/current`,
  statsEquipe: (equipe) => `${API}/club-stats/${equipe}/now`,
  classement: () => `${API}/standings/now`,
}

// Lance des appels par petits lots pour ne pas bombarder l'API.
export async function parLots(elements, taille, fn) {
  const resultats = []
  for (let i = 0; i < elements.length; i += taille) {
    resultats.push(...(await Promise.all(elements.slice(i, i + taille).map(fn))))
  }
  return resultats
}

// L'API a DEUX états pour un match fini : "FINAL" tout de suite, puis "OFF".
export function matchTermine(gameState) {
  return gameState === 'OFF' || gameState === 'FINAL'
}

export function saisonEnCours(date = new Date()) {
  const mois = date.getUTCMonth()
  const annee = mois >= 6 ? date.getUTCFullYear() : date.getUTCFullYear() - 1
  return { codeApi: `${annee}${annee + 1}`, libelle: `${annee}-${annee + 1}` }
}

// gameType de l'API : 2 = saison régulière, 3 = séries.
export const TYPE_API = { saison: 2, series: 3 }
// Types de match de la LNH suivis par un pool (« complet » = saison puis séries).
export const typesApi = (type) => (type === 'complet' ? [2, 3] : [TYPE_API[type]])
// Pools où les séries comptent (bracket, équipes éliminées remplaçables).
export const avecSeriesPool = (type) => type === 'series' || type === 'complet'

// ---------------------------------------------------------------------------
// Séries éliminatoires
// ---------------------------------------------------------------------------

function victoiresSerie(game) {
  const s = game.seriesStatus || {}
  return {
    requis: s.neededToWin || 4,
    haut: s.topSeedWins || 0,
    bas: s.bottomSeedWins || 0,
    numero: s.gameNumberOfSeries || null,
  }
}

export function serieDecidee(game) {
  if (!game.seriesStatus) return false
  const v = victoiresSerie(game)
  return v.haut >= v.requis || v.bas >= v.requis
}

// Un match de séries est « confirmé » quand on sait qu'il va être joué :
// les 4 premiers le sont toujours; le 5e, 6e ou 7e seulement quand tous les
// matchs d'avant sont joués et que personne n'a encore gagné la série.
// Sans ça, on ouvrirait les choix (et les rappels) pour un match 7 qui
// n'aura peut-être jamais lieu.
export function matchSeriesConfirme(game) {
  if (!game.seriesStatus) return true
  if (serieDecidee(game)) return false
  const v = victoiresSerie(game)
  if (!v.numero || v.numero <= v.requis) return true
  return v.haut + v.bas >= v.numero - 1
}

// Une équipe est éliminée quand un adversaire a gagné sa série contre elle.
// On compte les victoires match par match dans son propre calendrier : ça
// marche sans dépendre d'autres champs de l'API.
export function equipeEliminee(abbrev, matchsCalendrier) {
  const parAdversaire = {}
  for (const g of matchsCalendrier || []) {
    if (g.gameType !== 3 || !matchTermine(g.gameState)) continue
    const domicile = g.homeTeam?.abbrev === abbrev
    const adversaire = domicile ? g.awayTeam?.abbrev : g.homeTeam?.abbrev
    if (!adversaire) continue
    const pour = domicile ? g.homeTeam?.score : g.awayTeam?.score
    const contre = domicile ? g.awayTeam?.score : g.homeTeam?.score
    const serie = (parAdversaire[adversaire] ||= {
      pour: 0,
      contre: 0,
      requis: g.seriesStatus?.neededToWin || 4,
    })
    if (pour > contre) serie.pour++
    else if (contre > pour) serie.contre++
  }
  return Object.values(parAdversaire).some((s) => s.contre >= s.requis)
}

// ---------------------------------------------------------------------------
// Quels matchs de la LNH appartiennent à un pool
// ---------------------------------------------------------------------------

const JOURS_A_LAVANCE = 30

// Retourne, pour un pool, les matchs à créer / mettre à jour / annuler.
// `calendriers` : { [abbrev]: [games de l'API] }. Fonction pure (testée).
export function planifierMatchs(pool, calendriers, existants, maintenant = new Date()) {
  const types = typesApi(pool.type)
  const debut = new Date(pool.date_debut)
  const limite = new Date(maintenant.getTime() + JOURS_A_LAVANCE * 864e5)
  const suivies = new Set(pool.equipes)

  const games = new Map()
  for (const abbrev of pool.equipes) {
    for (const g of calendriers[abbrev] || []) {
      if (types.includes(g.gameType) && !games.has(g.id)) games.set(g.id, g)
    }
  }

  const parGameId = new Map(existants.map((m) => [Number(m.nhl_game_id), m]))
  const aCreer = []
  const aModifier = []
  const aAnnuler = []

  for (const g of games.values()) {
    const date = new Date(g.startTimeUTC)
    if (date < debut) continue
    const dom = g.homeTeam?.abbrev
    const vis = g.awayTeam?.abbrev
    const equipesChoix = [vis, dom].filter((e) => suivies.has(e))
    const fini = matchTermine(g.gameState)
    const annuleLnh = g.gameScheduleState === 'CNCL'
    const existant = parGameId.get(Number(g.id))

    if (!existant) {
      if (fini || annuleLnh || date <= maintenant || date > limite) continue
      if (g.gameScheduleState && g.gameScheduleState !== 'OK') continue
      if (g.gameType === 3 && !matchSeriesConfirme(g)) continue
      if (equipesChoix.length === 0) continue
      aCreer.push({
        pool_id: pool.id,
        nhl_game_id: g.id,
        date_match: date.toISOString(),
        equipe_dom: dom,
        equipe_vis: vis,
        equipes_choix: equipesChoix,
        numero_serie: g.seriesStatus?.gameNumberOfSeries || null,
      })
      continue
    }

    // Un match reporté sans nouvelle date avait été annulé : il revient
    // quand la LNH le replace au calendrier.
    if (existant.statut === 'annule') {
      const revient =
        !fini &&
        !annuleLnh &&
        (!g.gameScheduleState || g.gameScheduleState === 'OK') &&
        date > maintenant &&
        date <= limite &&
        equipesChoix.length > 0 &&
        (g.gameType !== 3 || matchSeriesConfirme(g))
      if (revient) {
        aModifier.push({ id: existant.id, statut: 'a_venir', date_match: date.toISOString(), equipes_choix: equipesChoix })
      }
      continue
    }
    if (existant.statut !== 'a_venir' || fini) continue
    const pasJoue = !g.gameState || g.gameState === 'FUT' || g.gameState === 'PRE'
    if (
      annuleLnh ||
      equipesChoix.length === 0 ||
      (g.gameType === 3 && pasJoue && serieDecidee(g))
    ) {
      aAnnuler.push(existant.id)
      continue
    }
    const changements = {}
    if (new Date(existant.date_match).getTime() !== date.getTime()) {
      changements.date_match = date.toISOString()
    }
    if ((existant.equipes_choix || []).join() !== equipesChoix.join()) {
      changements.equipes_choix = equipesChoix
    }
    if (Object.keys(changements).length > 0) aModifier.push({ id: existant.id, ...changements })
  }

  return { aCreer, aModifier, aAnnuler }
}

// ---------------------------------------------------------------------------
// Ordre de choix (rotation : le 1er passe à la fin au match suivant)
// ---------------------------------------------------------------------------

export function ordreBase(membres) {
  return [...membres].sort((a, b) => a.rang - b.rang).map((m) => m.user_id)
}

function completer(ordre, base) {
  const o = (Array.isArray(ordre) ? ordre : []).filter((id) => base.includes(id))
  return [...o, ...base.filter((id) => !o.includes(id))]
}

function memeOrdre(a, b) {
  return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => v === b[i])
}

// Recalcule l'ordre de choix des matchs d'un pool (triés par date).
// Un match commencé, fini ou qui a déjà des choix est figé. Les autres
// suivent la rotation à partir du dernier ordre connu.
export function recalculerOrdres(matchs, idsAvecChoix, base, maintenant = new Date()) {
  const changements = []
  let precedent = null
  for (const m of matchs) {
    if (m.statut === 'annule') continue
    const brut = Array.isArray(m.ordre_choix) ? m.ordre_choix : []
    const commence = new Date(m.date_match) <= maintenant
    const fige = m.statut !== 'a_venir' || commence || idsAvecChoix.has(String(m.id))
    if (!fige) {
      const attendu = precedent
        ? (() => {
            const p = completer(precedent, base)
            return p.length > 1 ? [...p.slice(1), p[0]] : p
          })()
        : [...base]
      if (!memeOrdre(brut, attendu)) changements.push({ id: m.id, ordre: attendu })
      precedent = attendu
    } else {
      precedent = brut.length > 0 ? brut : precedent
      if (m.statut === 'a_venir' && !commence) {
        const complet = completer(brut, base)
        if (!memeOrdre(complet, brut)) changements.push({ id: m.id, ordre: complet })
      }
    }
  }
  return changements
}

// Délai pour choisir selon sa place : le dernier a jusqu'à 30 min avant le
// match, l'avant-dernier 1 h, etc. Plus il y a de monde, plus le pas est
// court, pour que le 1er n'ait jamais à choisir plus de 6 h d'avance.
export function pasMinutes(total) {
  return Math.max(15, Math.min(30, Math.floor(360 / Math.max(1, total))))
}

export function heureLimite(dateMatch, position, total) {
  const minutes = (total - position) * pasMinutes(total)
  return new Date(new Date(dateMatch).getTime() - minutes * 60000)
}

export function prochainAChoisir(ordre, idsAyantChoisi) {
  return (ordre || []).find((id) => !idsAyantChoisi.has(id)) || null
}

// ---------------------------------------------------------------------------
// Pointage : par défaut 2 pts par but, 1 par passe, +3 pour un tour du
// chapeau, +2 pour le pointage deviné. Le créateur du pool peut changer ces
// valeurs (pl_pools.pointage); ça s'applique aux matchs calculés ensuite.
// ---------------------------------------------------------------------------

import { POINTAGE_DEFAUT, pointsSelonRegles, reglesPointage } from './pointage.js'
export { POINTAGE_DEFAUT, reglesPointage }

// extra : { an, dn, pan, pdn, bg } (buts et passes en AN / DN, but gagnant).
export function calculerPointage(buts, passes, regles = POINTAGE_DEFAUT, extra = {}) {
  const tourChapeau = buts >= 3
  return {
    tour_chapeau: tourChapeau,
    points: pointsSelonRegles({ ...extra, buts, passes }, { ...POINTAGE_DEFAUT, ...regles }),
  }
}

// Pointage deviné : bonus si le pointage final (prolongation et tirs de
// barrage compris) est exactement celui prédit.
export const POINTS_POINTAGE_DEVINE = POINTAGE_DEFAUT.devine
export function bonusPronostic(prono, scoreDom, scoreVis, regles = POINTAGE_DEFAUT) {
  if (!prono || !Number.isInteger(scoreDom) || !Number.isInteger(scoreVis)) return 0
  return prono.score_dom === scoreDom && prono.score_vis === scoreVis ? regles.devine : 0
}

// Rang de chacun avant et après un match (pour « tu montes 2e »). totaux :
// Map user -> points après le match; gains : Map user -> points du match.
export function rangsAvantApres(membres, totaux, gains) {
  const apres = new Map(membres.map((u) => [u, totaux.get(u) || 0]))
  const avant = new Map(membres.map((u) => [u, (totaux.get(u) || 0) - (gains.get(u) || 0)]))
  const rang = (m, u) => 1 + [...m.values()].filter((v) => v > m.get(u)).length
  return new Map(membres.map((u) => [u, { avant: rang(avant, u), apres: rang(apres, u), total: apres.get(u) }]))
}

export function phraseRang({ avant, apres }) {
  const r = apres === 1 ? '1er' : `${apres}e`
  if (apres < avant) return `Tu montes ${r}!`
  if (apres > avant) return `Tu glisses ${r}.`
  return apres === 1 ? 'Tu restes 1er.' : `Tu restes ${r}.`
}

// Buts et passes de chaque patineur d'un match (les buts en tirs de barrage
// ne sont pas comptés par l'API dans les stats du joueur : même règle ici).
export function statsDuBoxscore(boxscore) {
  const stats = new Map()
  for (const cote of ['awayTeam', 'homeTeam']) {
    const groupe = boxscore?.playerByGameStats?.[cote] || {}
    for (const j of [...(groupe.forwards || []), ...(groupe.defense || [])]) {
      stats.set(Number(j.playerId), { buts: j.goals || 0, passes: j.assists || 0 })
    }
  }
  return stats
}

// ---------------------------------------------------------------------------
// Notifications push (un abonnement par appareil)
// ---------------------------------------------------------------------------

let vapidPret = false
function preparerVapid() {
  if (vapidPret) return true
  if (!process.env.VAPID_PUBLIC_KEY || !process.env.VAPID_PRIVATE_KEY) return false
  webpush.setVapidDetails(
    process.env.VAPID_CONTACT || 'mailto:pool-ligue@example.com',
    process.env.VAPID_PUBLIC_KEY,
    process.env.VAPID_PRIVATE_KEY
  )
  vapidPret = true
  return true
}

export async function envoyerPush(supabase, userId, message) {
  if (!preparerVapid()) return 0
  const { data } = await supabase
    .from('pl_abonnements_push')
    .select('endpoint, subscription')
    .eq('user_id', userId)
  let envoyes = 0
  for (const a of data || []) {
    try {
      await webpush.sendNotification(a.subscription, JSON.stringify(message))
      envoyes++
    } catch (err) {
      // 404/410 : l'appareil a retiré la permission, on oublie cet abonnement
      if (err.statusCode === 404 || err.statusCode === 410) {
        await supabase.from('pl_abonnements_push').delete().eq('endpoint', a.endpoint)
      }
    }
  }
  return envoyes
}

// ---------------------------------------------------------------------------
// Réponses HTTP et authentification
// ---------------------------------------------------------------------------

export function json(statusCode, corps, entetes = {}) {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json', ...entetes },
    body: JSON.stringify(corps),
  }
}

export const SANS_CACHE = { 'Cache-Control': 'no-store' }
export const CACHE_15_MIN = {
  'Cache-Control': 'public, max-age=60',
  'Netlify-CDN-Cache-Control': 'public, s-maxage=1800, stale-while-revalidate=3600', // 30 min
}

export async function utilisateurConnecte(supabase, event) {
  const entete = event.headers?.authorization || event.headers?.Authorization || ''
  const jeton = entete.startsWith('Bearer ') ? entete.slice(7) : ''
  if (!jeton) return null
  const { data, error } = await supabase.auth.getUser(jeton)
  if (error || !data?.user) return null
  return data.user
}

export function lireCorps(event) {
  try {
    return JSON.parse(event.body || '{}')
  } catch {
    return null
  }
}

export const libelleMatch = (m) => `${m.equipe_vis} @ ${m.equipe_dom}`

// Date d'un match à l'heure de Montréal (AAAA-MM-JJ), comme l'API de la LNH.
export function dateMontreal(iso) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto' }).format(new Date(iso))
}

// Buts en avantage (pp) et en désavantage numérique (sh) de chaque joueur
// pour un match, à partir de la page des scores du jour : Map(id → { an, dn }).
export function butsSpeciaux(scoreJour, gameId) {
  const speciaux = new Map()
  const match = (scoreJour?.games || []).find((g) => Number(g.id) === Number(gameId))
  for (const b of match?.goals || []) {
    if (b.strength !== 'pp' && b.strength !== 'sh') continue
    const s = speciaux.get(Number(b.playerId)) || { an: 0, dn: 0 }
    if (b.strength === 'pp') s.an += 1
    else s.dn += 1
    speciaux.set(Number(b.playerId), s)
  }
  return speciaux
}
