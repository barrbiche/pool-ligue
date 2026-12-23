// Les badges à collectionner dans un pool. Calculés à partir des stats du
// membre (statsPool) : rien à enregistrer, ils s'allument tout seuls.
export const BADGES = [
  { cle: 'premier-but', icone: '🚨', titre: 'Premier but', texte: 'Un but de ton joueur', cible: 1, valeur: (s) => s.buts },
  { cle: 'chapeau', icone: '🎩', titre: 'Chapeau!', texte: 'Un tour du chapeau', cible: 1, valeur: (s) => s.chapeaux },
  { cle: 'gros-soir', icone: '💥', titre: 'Gros soir', texte: '5 pts de ton joueur en un match', cible: 5, valeur: (s) => s.meilleurMatch?.points || 0 },
  { cle: 'oeil', icone: '🎯', titre: 'Œil de lynx', texte: 'Un pointage deviné exact', cible: 1, valeur: (s) => s.exacts },
  { cle: 'voyant', icone: '🔮', titre: 'Voyant', texte: '5 pointages devinés exacts', cible: 5, valeur: (s) => s.exacts },
  { cle: 'en-feu', icone: '🔥', titre: 'En feu', texte: '5 matchs de suite avec des points', cible: 5, valeur: (s) => s.serie },
  { cle: 'vainqueur', icone: '🥇', titre: 'Meilleur du soir', texte: 'Gagner un match du pool', cible: 1, valeur: (s) => s.victoires },
  { cle: 'habitue', icone: '🏅', titre: 'Habitué', texte: 'Gagner 5 matchs du pool', cible: 5, valeur: (s) => s.victoires },
  { cle: 'demi', icone: '⭐', titre: 'Demi-siècle', texte: '50 points au total', cible: 50, valeur: (s) => s.points },
  { cle: 'centurion', icone: '💯', titre: 'Centurion', texte: '100 points au total', cible: 100, valeur: (s) => s.points },
  { cle: 'avantage', icone: '⚡', titre: 'Avantage numérique', texte: '5 buts en avantage de tes joueurs', cible: 5, valeur: (s) => s.butsAn || 0 },
  { cle: 'desavantage', icone: '🛡️', titre: 'En désavantage', texte: 'Un but en désavantage numérique', cible: 1, valeur: (s) => s.butsDn || 0 },
  { cle: 'franc-tireur', icone: '🏒', titre: 'Franc-tireur', texte: '25 buts de tes joueurs', cible: 25, valeur: (s) => s.buts },
  { cle: 'magicien', icone: '🍎', titre: 'Magicien', texte: '40 passes de tes joueurs', cible: 40, valeur: (s) => s.passes },
  { cle: 'fidele', icone: '❤️', titre: 'Fidèle', texte: 'Le même joueur 10 fois', cible: 10, valeur: (s) => s.favori?.fois || 0 },
  { cle: 'explorateur', icone: '🧭', titre: 'Explorateur', texte: '15 joueurs différents', cible: 15, valeur: (s) => s.joueursDifferents || 0 },
  { cle: 'genie', icone: '🃏', titre: 'Coup de génie', texte: 'Un joker qui rapporte 8 pts', cible: 8, valeur: (s) => s.meilleurJoker || 0 },
  { cle: 'roi', icone: '👑', titre: 'Roi du pool', texte: 'Être 1er au classement', cible: 1, valeur: (s, ctx) => (ctx?.rang === 1 && s.points > 0 ? 1 : 0) },
  { cle: 'mur', icone: '🧊', titre: 'Mur de glace', texte: '3 blanchissages de suite (ouch)', cible: 3, valeur: (s) => s.serieZeros || 0 },
]

export function badgesMembre(stats, ctx = {}) {
  return BADGES.map((b) => {
    const v = b.valeur(stats, ctx)
    return { cle: b.cle, icone: b.icone, titre: b.titre, texte: b.texte, cible: b.cible, progres: Math.min(v, b.cible), gagne: v >= b.cible }
  })
}
