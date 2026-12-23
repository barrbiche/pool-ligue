// Publicités Google AdSense et consentement aux témoins (Loi 25 du Québec).
//
// Tant que ADSENSE_CLIENT ou les blocs sont vides : aucune pub, aucun
// bandeau, aucun script de Google. Pour allumer les pubs, mettre ici le code de l'éditeur
// (« ca-pub-… », AdSense > Compte > Informations sur le compte), le même
// code dans index.html (balise google-adsense-account) et public/ads.txt.
export const ADSENSE_CLIENT = 'ca-pub-8930239787504104'

// Identifiants des blocs d'annonces (AdSense > Annonces > Par bloc
// d'annonces). Un seul bloc « display » responsive peut servir partout.
export const BLOCS = {
  bandeau: '3919024004', // « Pool Ligue », sous le contenu des pages ouvertes
  panneau: '', // panneau d'infos à droite, sur grand écran (vide : même bloc)
}

// Pages où une pub peut s'afficher sous le contenu. Jamais : connexion,
// choix du joueur, pages de pool, page publique, confidentialité.
export const PAGES_AVEC_PUB = ['scores', 'joueurs', 'classement', 'joueur', 'province', 'blesses']

const CLE = 'pl-consentement-pubs'
const EVENEMENT = 'pl-consentement'

// Allumées seulement avec un vrai code d'éditeur ET au moins un bloc
// d'annonces : sinon on ne demanderait pas le consentement pour rien.
export function pubsActives(client = ADSENSE_CLIENT, blocs = BLOCS) {
  return /^ca-pub-\d{10,20}$/.test(client || '') && Boolean(blocs.bandeau || blocs.panneau)
}

export function blocPour(emplacement, blocs = BLOCS) {
  return blocs[emplacement] || blocs.bandeau || ''
}

// 'accepte', 'refuse' ou null (pas encore choisi). Un choix vieux de plus de
// 13 mois est redemandé.
export function lireConsentement(stockage = globalThis.localStorage, maintenant = Date.now()) {
  try {
    const brut = stockage?.getItem(CLE)
    if (!brut) return null
    const { choix, date } = JSON.parse(brut)
    if (choix !== 'accepte' && choix !== 'refuse') return null
    if (!date || maintenant - date > 395 * 24 * 3600 * 1000) return null
    return choix
  } catch {
    return null
  }
}

export function enregistrerConsentement(choix, stockage = globalThis.localStorage, maintenant = Date.now()) {
  try {
    if (choix === null) stockage?.removeItem(CLE)
    else stockage?.setItem(CLE, JSON.stringify({ choix, date: maintenant }))
  } catch {
    // Navigation privée stricte : le choix ne dure que pour la page.
  }
  globalThis.window?.dispatchEvent(new Event(EVENEMENT))
}

export function surChangementConsentement(fn) {
  window.addEventListener(EVENEMENT, fn)
  window.addEventListener('storage', fn)
  return () => {
    window.removeEventListener(EVENEMENT, fn)
    window.removeEventListener('storage', fn)
  }
}

// Le script de Google n'est chargé qu'après « Accepter » : avant, aucun
// témoin publicitaire n'est déposé (la Loi 25 exige que ce soit désactivé par
// défaut).
let scriptAjoute = false
export function chargerScriptAdsense(client = ADSENSE_CLIENT) {
  if (scriptAjoute || !pubsActives(client) || typeof document === 'undefined') return
  scriptAjoute = true
  const s = document.createElement('script')
  s.async = true
  s.crossOrigin = 'anonymous'
  s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${client}`
  document.head.appendChild(s)
}
