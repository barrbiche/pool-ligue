import { useState } from 'react'
import { NOM_SITE } from '../lib/marque'
import { equipe } from '../../netlify/functions/_equipes.js'
import { useEffets } from './Effets'
import { lireFonction } from '../lib/api'
import { pts } from '../lib/format'

// Images à partager (Messenger, Facebook, texto) dessinées dans le
// navigateur : 1080 × 1350, le format portrait des réseaux sociaux. Pas de
// photo ni de logo de la LNH dedans : le chandail et les couleurs suffisent.
const L = 1080
const H = 1350
const TITRE = '"Big Shoulders Display", "Arial Narrow", sans-serif'
const TEXTE = '"Instrument Sans", system-ui, sans-serif'
const LED = '"Doto", ui-monospace, monospace'
const fmtJour = new Intl.DateTimeFormat('fr-CA', { day: 'numeric', month: 'long' })

async function chargerPolices() {
  try {
    await Promise.all([
      document.fonts.load(`900 120px ${TITRE}`),
      document.fonts.load(`700 40px ${TEXTE}`),
      document.fonts.load(`400 40px ${TEXTE}`),
      document.fonts.load(`800 120px ${LED}`),
    ])
  } catch {
    // Les polices de secours feront l'affaire
  }
}

function fond(ctx, c1, c2) {
  const g = ctx.createLinearGradient(0, 0, 0, H)
  g.addColorStop(0, '#0b1422')
  g.addColorStop(1, '#05080d')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, L, H)
  for (const [x, y, c] of [
    [0, 0, c1],
    [L, H * 0.55, c2],
  ]) {
    const r = ctx.createRadialGradient(x, y, 0, x, y, 760)
    r.addColorStop(0, `${c}88`)
    r.addColorStop(1, `${c}00`)
    ctx.fillStyle = r
    ctx.fillRect(0, 0, L, H)
  }
  // Les lignes de la patinoire, très pâles
  ctx.save()
  ctx.lineWidth = 10
  ctx.strokeStyle = 'rgba(255, 77, 94, 0.13)'
  ctx.beginPath()
  ctx.moveTo(0, H / 2)
  ctx.lineTo(L, H / 2)
  ctx.stroke()
  ctx.strokeStyle = 'rgba(106, 166, 255, 0.13)'
  for (const y of [H * 0.2, H * 0.8]) {
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(L, y)
    ctx.stroke()
  }
  ctx.lineWidth = 5
  ctx.beginPath()
  ctx.arc(L / 2, H / 2, 230, 0, Math.PI * 2)
  ctx.stroke()
  ctx.restore()
}

function entete(ctx, pool) {
  ctx.fillStyle = '#e9eef5'
  ctx.font = `900 46px ${TITRE}`
  ctx.textBaseline = 'alphabetic'
  ctx.fillText(NOM_SITE.toUpperCase(), 70, 110)
  ctx.fillStyle = 'rgba(233, 238, 245, 0.7)'
  ctx.font = `600 34px ${TEXTE}`
  ctx.fillText(raccourcir(ctx, pool.nom, L - 140), 70, 160)
}

// Les bandes de la patinoire en bas, avec l'adresse du site
function bandes(ctx) {
  ctx.fillStyle = '#0f1826'
  ctx.fillRect(0, H - 170, L, 130)
  ctx.fillStyle = '#e8b62c'
  ctx.fillRect(0, H - 40, L, 40)
  ctx.fillStyle = '#e9eef5'
  ctx.font = `900 46px ${TITRE}`
  ctx.textAlign = 'center'
  ctx.fillText('Joue avec ta gang', L / 2, H - 110)
  ctx.fillStyle = '#6aa6ff'
  ctx.font = `700 32px ${TEXTE}`
  ctx.fillText(window.location.host, L / 2, H - 62)
  ctx.textAlign = 'left'
}

function raccourcir(ctx, texte, max) {
  if (ctx.measureText(texte).width <= max) return texte
  let t = texte
  while (t.length > 1 && ctx.measureText(`${t}…`).width > max) t = t.slice(0, -1)
  return `${t}…`
}

// Un chandail simple aux couleurs de l'équipe, avec le numéro
function chandail(ctx, cx, cy, taille, couleur, numero) {
  const s = taille / 100
  ctx.save()
  ctx.translate(cx - 50 * s, cy - 50 * s)
  ctx.scale(s, s)
  ctx.beginPath()
  ctx.moveTo(30, 6)
  ctx.lineTo(42, 12)
  ctx.quadraticCurveTo(50, 16, 58, 12)
  ctx.lineTo(70, 6)
  ctx.lineTo(96, 22)
  ctx.lineTo(86, 44)
  ctx.lineTo(76, 39)
  ctx.lineTo(76, 96)
  ctx.lineTo(24, 96)
  ctx.lineTo(24, 39)
  ctx.lineTo(14, 44)
  ctx.lineTo(4, 22)
  ctx.closePath()
  ctx.fillStyle = couleur
  ctx.shadowColor = 'rgba(0,0,0,0.5)'
  ctx.shadowBlur = 30
  ctx.fill()
  ctx.shadowBlur = 0
  ctx.fillStyle = 'rgba(255,255,255,0.85)'
  ctx.fillRect(24, 78, 52, 6)
  if (numero) {
    ctx.fillStyle = '#fff'
    ctx.font = `900 34px ${TITRE}`
    ctx.textAlign = 'center'
    ctx.fillText(String(numero), 50, 64)
    ctx.textAlign = 'left'
  }
  ctx.restore()
}

export async function imageMatch({ pool, match, ligne, lignes, parId, moi, numero, abbrev }) {
  await chargerPolices()
  const canvas = document.createElement('canvas')
  canvas.width = L
  canvas.height = H
  const ctx = canvas.getContext('2d')
  const club = equipe(abbrev || match.equipe_dom).couleur
  fond(ctx, equipe(match.equipe_vis).couleur, equipe(match.equipe_dom).couleur)
  entete(ctx, pool)

  // Les points, en grosses lettres de tableau indicateur
  ctx.textAlign = 'center'
  ctx.fillStyle = '#ff4d5e'
  ctx.shadowColor = 'rgba(255, 77, 94, 0.6)'
  ctx.shadowBlur = 40
  ctx.font = `800 210px ${LED}`
  ctx.fillText(`+${pts(ligne.points)}`, L / 2, 420)
  ctx.shadowBlur = 0
  ctx.fillStyle = '#e9eef5'
  ctx.font = `900 64px ${TITRE}`
  ctx.fillText(ligne.points > 1 ? 'POINTS CE SOIR' : 'POINT CE SOIR', L / 2, 500)

  chandail(ctx, L / 2, 700, 250, club, numero)

  ctx.fillStyle = '#ffffff'
  ctx.font = `900 92px ${TITRE}`
  ctx.fillText(raccourcir(ctx, ligne.joueur_nom, L - 120), L / 2, 930)
  ctx.fillStyle = 'rgba(233, 238, 245, 0.8)'
  ctx.font = `600 40px ${TEXTE}`
  const stats = [`${ligne.buts} but${ligne.buts > 1 ? 's' : ''}`, `${ligne.passes} passe${ligne.passes > 1 ? 's' : ''}`]
  if (ligne.tour_chapeau) stats.push('tour du chapeau')
  if (ligne.bonus > 0) stats.push(`pointage deviné +${ligne.bonus}`)
  ctx.fillText(stats.join(', '), L / 2, 995)

  const rang = 1 + lignes.filter((l) => l.points > ligne.points).length
  ctx.fillStyle = rang === 1 ? '#ffc43d' : '#6aa6ff'
  ctx.font = `900 48px ${TITRE}`
  ctx.fillText(rang === 1 ? 'MEILLEUR DU POOL CE SOIR' : `${rang}e SUR ${lignes.length} CE SOIR`, L / 2, 1070)

  ctx.fillStyle = 'rgba(233, 238, 245, 0.6)'
  ctx.font = `600 32px ${TEXTE}`
  const pseudo = parId[moi]?.pseudo || ''
  ctx.fillText(
    `${pseudo ? `${pseudo}, ` : ''}${match.equipe_vis} ${match.score_vis ?? ''} – ${match.score_dom ?? ''} ${match.equipe_dom}, ${fmtJour.format(new Date(match.date_match))}`,
    L / 2,
    1125
  )
  ctx.textAlign = 'left'
  bandes(ctx)
  return canvas
}

export async function imageClassement({ pool, classement, moi }) {
  await chargerPolices()
  const canvas = document.createElement('canvas')
  canvas.width = L
  canvas.height = H
  const ctx = canvas.getContext('2d')
  const couleurs = pool.equipes.map((e) => equipe(e).couleur)
  fond(ctx, couleurs[0], couleurs[1] || couleurs[0])
  entete(ctx, pool)
  ctx.fillStyle = '#ffffff'
  ctx.font = `900 110px ${TITRE}`
  ctx.fillText('CLASSEMENT', 70, 300)

  const lignes = classement.slice(0, 8)
  const moiLigne = classement.find((c) => c.user_id === moi)
  if (moiLigne && !lignes.includes(moiLigne)) lignes[lignes.length - 1] = moiLigne
  const max = Math.max(1, classement[0]?.points || 1)
  lignes.forEach((c, i) => {
    const y = 360 + i * 98
    const mien = c.user_id === moi
    ctx.fillStyle = mien ? 'rgba(106, 166, 255, 0.18)' : 'rgba(255,255,255,0.04)'
    ctx.beginPath()
    ctx.roundRect(60, y, L - 120, 82, 16)
    ctx.fill()
    ctx.fillStyle = c.rang === 1 ? '#ffc43d' : 'rgba(233,238,245,0.7)'
    ctx.font = `900 52px ${TITRE}`
    ctx.textAlign = 'center'
    ctx.fillText(String(c.rang), 115, y + 60)
    ctx.fillStyle = c.couleur
    ctx.beginPath()
    ctx.arc(200, y + 41, 26, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#fff'
    ctx.font = `700 28px ${TEXTE}`
    ctx.fillText((c.pseudo || '?').slice(0, 1).toUpperCase(), 200, y + 51)
    ctx.textAlign = 'left'
    ctx.font = `700 40px ${TEXTE}`
    ctx.fillText(raccourcir(ctx, c.pseudo || '?', 440), 250, y + 55)
    // Barre de progression vers le meneur
    ctx.fillStyle = 'rgba(255,255,255,0.08)'
    ctx.fillRect(700, y + 38, 200, 8)
    ctx.fillStyle = c.couleur
    ctx.fillRect(700, y + 38, (200 * c.points) / max, 8)
    ctx.fillStyle = '#fff'
    ctx.font = `900 54px ${TITRE}`
    ctx.textAlign = 'right'
    ctx.fillText(String(c.points), L - 85, y + 60)
    ctx.textAlign = 'left'
  })
  bandes(ctx)
  return canvas
}

// Ouvre le menu de partage du cellulaire; sinon, télécharge l'image.
export async function partagerCanvas(canvas, nomFichier, texte) {
  const blob = await new Promise((ok) => canvas.toBlob(ok, 'image/png'))
  if (!blob) throw new Error('Image impossible à créer.')
  const fichier = new File([blob], nomFichier, { type: 'image/png' })
  if (navigator.canShare?.({ files: [fichier] })) {
    try {
      await navigator.share({ files: [fichier], text: texte })
      return 'partage'
    } catch (e) {
      if (e?.name === 'AbortError') return 'annule'
    }
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nomFichier
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
  return 'telecharge'
}

function BoutonPartager({ fabriquer, nomFichier, texte, libelle }) {
  const { toast } = useEffets()
  const [occupe, setOccupe] = useState(false)
  return (
    <button
      type="button"
      className="bouton-secondaire bouton-partager"
      disabled={occupe}
      onClick={async () => {
        setOccupe(true)
        try {
          const resultat = await partagerCanvas(await fabriquer(), nomFichier, texte)
          if (resultat === 'telecharge') toast('Image téléchargée : tu peux l’envoyer à ta gang.')
        } catch (e) {
          toast(e.message || 'Le partage n’a pas marché.', 'erreur')
        } finally {
          setOccupe(false)
        }
      }}
    >
      <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 3v12M7 8l5-5 5 5M5 14v5h14v-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {occupe ? 'Préparation…' : libelle}
    </button>
  )
}

export function BoutonPartagerMatch({ pool, match, ligne, lignes, parId, moi }) {
  return (
    <BoutonPartager
      libelle="Partager mon match"
      nomFichier="pool-ligue-mon-match.png"
      texte={`${pts(ligne.points)} pts avec ${ligne.joueur_nom} dans ${pool.nom}!`}
      fabriquer={async () => {
        // Le numéro et l'équipe du joueur, pour son chandail
        const fiche = await lireFonction(`joueur?id=${ligne.joueur_nhl_id}`, 15 * 60e3).catch(() => null)
        const abbrev = [match.equipe_vis, match.equipe_dom].includes(fiche?.equipe) ? fiche.equipe : null
        return imageMatch({ pool, match, ligne, lignes, parId, moi, numero: fiche?.numero, abbrev })
      }}
    />
  )
}

export function BoutonPartagerClassement({ pool, classement, moi }) {
  return (
    <BoutonPartager
      libelle="Partager le classement"
      nomFichier="pool-ligue-classement.png"
      texte={`Le classement de ${pool.nom}`}
      fabriquer={() => imageClassement({ pool, classement, moi })}
    />
  )
}
