import { useEffect } from 'react'
import { NOM_SITE, CONTACT } from '../lib/marque'
import { pubsActives } from '../lib/pubs'
import { ChoixTemoins } from './Pub'

// Politique de confidentialité (exigée pour la connexion Google et les pubs).
export default function Confidentialite() {
  useEffect(() => {
    document.title = `Confidentialité : ${NOM_SITE}`
  }, [])
  return (
    <div className="page">
      <main className="contenu texte-long">
        <h1 className="titre-page">Confidentialité</h1>
        <p className="discret">Dernière mise à jour : décembre 2026</p>

        <h2>Ce qu’on garde</h2>
        <ul>
          <li>Ton courriel (ou ton compte Google) pour te connecter, et le pseudo que tu choisis.</li>
          <li>Ce que tu fais dans tes pools : tes choix de joueurs, tes pointages devinés, tes jokers, tes messages et réactions.</li>
          <li>Si tu les actives, de quoi t’envoyer des notifications sur ton appareil.</li>
        </ul>

        <h2>Qui le voit</h2>
        <ul>
          <li>Les membres de tes pools voient ton pseudo, tes choix, tes points et tes messages.</li>
          <li>Au pool de la province, ton pseudo et tes points apparaissent dans le classement public.</li>
          <li>Si le créateur d’un pool active sa page publique, les pseudos et les points de ce pool sont visibles par ceux qui ont le lien.</li>
          <li>Ton courriel n’est jamais affiché à personne.</li>
        </ul>

        <h2>Où c’est gardé</h2>
        <p>
          Les comptes et les données sont chez Supabase; le site est servi par Netlify. Les horaires et les statistiques
          viennent des données publiques de la LNH. On ne vend pas tes données.
        </p>
        <p>
          {NOM_SITE} est un site de partisans indépendant : il n’est ni affilié ni approuvé par la LNH ou ses équipes.
        </p>

        <h2>Témoins (cookies) et publicité</h2>
        {pubsActives() ? (
          <>
            <p>
              Le site est gratuit grâce aux publicités de Google AdSense. Le site lui-même garde seulement ce qu’il faut pour
              que tu restes connecté, tes préférences et ton choix sur les témoins.
            </p>
            <ul>
              <li>
                Si tu acceptes, Google et ses partenaires déposent des témoins pour afficher des pubs selon tes intérêts et
                mesurer leur efficacité.
              </li>
              <li>Si tu refuses, le script de Google n’est jamais chargé : aucune pub et aucun témoin publicitaire.</li>
              <li>Ton choix est redemandé après 13 mois, et tu peux le changer ici en tout temps.</li>
            </ul>
            <p>
              Pour savoir comment Google utilise ces données :{' '}
              <a href="https://policies.google.com/technologies/partner-sites" target="_blank" rel="noreferrer">
                policies.google.com/technologies/partner-sites
              </a>
              .
            </p>
          </>
        ) : (
          <p>
            Le site garde seulement ce qu’il faut pour que tu restes connecté et pour tes préférences. Si des publicités sont
            ajoutées, on te demandera ton accord avant tout témoin publicitaire.
          </p>
        )}
        <ChoixTemoins />

        <h2>Tes droits</h2>
        <p>
          Tu peux demander de voir, corriger ou supprimer tes données.
          {CONTACT ? (
            <>
              {' '}
              Écris à <a href={`mailto:${CONTACT}`}>{CONTACT}</a>.
            </>
          ) : (
            ' Écris au créateur du site.'
          )}{' '}
          Quitter un pool retire tes choix futurs; la suppression du compte efface tout.
        </p>
        {CONTACT && (
          <p>
            Responsable de la protection des renseignements personnels : le créateur du site, joignable à{' '}
            <a href={`mailto:${CONTACT}`}>{CONTACT}</a>.
          </p>
        )}
      </main>
    </div>
  )
}
