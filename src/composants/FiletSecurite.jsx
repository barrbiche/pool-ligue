import { Component } from 'react'

// Si une section plante (donnée inattendue de l'API), on affiche un message
// au lieu d'une page blanche, et le reste du site continue de marcher.
export default class FiletSecurite extends Component {
  constructor(props) {
    super(props)
    this.state = { erreur: null }
  }

  static getDerivedStateFromError(erreur) {
    return { erreur }
  }

  componentDidCatch(erreur) {
    console.error('[pool-ligue]', erreur)
  }

  render() {
    if (!this.state.erreur) return this.props.children
    return (
      <div className="vide filet">
        <h2>Oups, cette page a eu un problème</h2>
        <p>Recharge la page. Si ça revient, envoie une capture de cet écran.</p>
        <button type="button" className="bouton-secondaire" onClick={() => window.location.reload()}>
          Recharger
        </button>
        <p className="discret">{String(this.state.erreur?.message || this.state.erreur)}</p>
      </div>
    )
  }
}
