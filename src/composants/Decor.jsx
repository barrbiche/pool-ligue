import { NOM_SITE } from '../lib/marque'

// ---------------------------------------------------------------------------
// La patinoire, dessinée à l'échelle (1 pied = 10 unités, 200 × 85 pi),
// très pâle derrière tout le site. À l'horizontale sur ordi, à la verticale
// sur cellulaire.
// ---------------------------------------------------------------------------
const CERCLES_ZONE = [
  [310, 205],
  [310, 645],
  [1690, 205],
  [1690, 645],
]
const POINTS_NEUTRES = [
  [800, 205],
  [800, 645],
  [1200, 205],
  [1200, 645],
]

function Marques() {
  return (
    <g fill="none" strokeLinecap="round">
      <rect x="4" y="4" width="1992" height="842" rx="280" className="glace-surface" />
      <line x1="110" y1="40" x2="110" y2="810" className="glace-rouge" strokeWidth="4" />
      <line x1="1890" y1="40" x2="1890" y2="810" className="glace-rouge" strokeWidth="4" />
      <line x1="750" y1="4" x2="750" y2="846" className="glace-bleue" strokeWidth="12" />
      <line x1="1250" y1="4" x2="1250" y2="846" className="glace-bleue" strokeWidth="12" />
      <line x1="1000" y1="4" x2="1000" y2="846" className="glace-rouge" strokeWidth="12" strokeDasharray="34 10" />
      <circle cx="1000" cy="425" r="150" className="glace-bleue" strokeWidth="4" />
      <circle cx="1000" cy="425" r="8" className="glace-point-bleu" />
      <path d="M900 846 A100 100 0 0 1 1100 846" className="glace-rouge" strokeWidth="4" />
      {CERCLES_ZONE.map(([x, y]) => (
        <g key={`${x}-${y}`}>
          <circle cx={x} cy={y} r="150" className="glace-rouge" strokeWidth="4" />
          <circle cx={x} cy={y} r="11" className="glace-point-rouge" />
          <path
            d={`M${x - 20} ${y - 150}v-28M${x + 20} ${y - 150}v-28M${x - 20} ${y + 150}v28M${x + 20} ${y + 150}v28`}
            className="glace-rouge"
            strokeWidth="4"
          />
        </g>
      ))}
      {POINTS_NEUTRES.map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="11" className="glace-point-rouge" />
      ))}
      {[110, 1890].map((x) => {
        const sens = x < 1000 ? 1 : -1
        return (
          <g key={x}>
            <path d={`M${x} 365 A60 60 0 0 ${sens > 0 ? 1 : 0} ${x} 485`} className="glace-enclave" strokeWidth="4" />
            <rect x={sens > 0 ? x - 40 : x} y="395" width="40" height="60" rx="8" className="glace-rouge" strokeWidth="4" />
          </g>
        )
      })}
    </g>
  )
}

export function DecorArena() {
  return (
    <div className="decor-arena" aria-hidden="true">
      <svg className="glace-horizontale" viewBox="0 0 2000 850" preserveAspectRatio="xMidYMid slice">
        <Marques />
      </svg>
      <svg className="glace-verticale" viewBox="0 0 850 2000" preserveAspectRatio="xMidYMid slice">
        <g transform="translate(850 0) rotate(90)">
          <Marques />
        </g>
      </svg>
    </div>
  )
}

// ---------------------------------------------------------------------------
// La foule dans les gradins, en haut de chaque page, avec des flashs de
// cellulaires qui s'allument ici et là. Tirée au hasard une fois, mais
// toujours la même (graine fixe) pour ne pas sauter d'une page à l'autre.
// ---------------------------------------------------------------------------
function hasard(graine) {
  let s = graine
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648
    return s / 2147483648
  }
}

const FOULE = (() => {
  const h = hasard(7)
  const rangees = [
    { y: 52, r: 7, pas: 17, teinte: '#0e1626' },
    { y: 74, r: 8.5, pas: 20, teinte: '#0b121f' },
    { y: 100, r: 10, pas: 24, teinte: '#080e18' },
  ]
  const gens = []
  rangees.forEach((rg, i) => {
    for (let x = -10 + h() * rg.pas; x < 1610; x += rg.pas * (0.85 + h() * 0.35)) {
      const r = rg.r * (0.85 + h() * 0.3)
      gens.push({ x, y: rg.y + (h() - 0.5) * 4, r, teinte: rg.teinte, rangee: i, bras: h() < 0.06 })
    }
  })
  const flashs = Array.from({ length: 22 }, () => ({
    x: 20 + h() * 1560,
    y: 40 + h() * 55,
    delai: (h() * 9).toFixed(2),
    duree: (5 + h() * 7).toFixed(2),
  }))
  return { gens, flashs }
})()

export function Foule() {
  return (
    <div className="foule" aria-hidden="true">
      <svg viewBox="0 0 1600 120" preserveAspectRatio="xMidYMax slice">
        <defs>
          <radialGradient id="lueur-flash">
            <stop offset="0" stopColor="#fff" />
            <stop offset="0.35" stopColor="#dfe9ff" stopOpacity="0.8" />
            <stop offset="1" stopColor="#dfe9ff" stopOpacity="0" />
          </radialGradient>
        </defs>
        {FOULE.gens.map((g, i) => (
          <g key={i} fill={g.teinte}>
            <circle cx={g.x} cy={g.y} r={g.r} />
            <ellipse cx={g.x} cy={g.y + g.r * 2.3} rx={g.r * 1.75} ry={g.r * 1.5} />
            {g.bras && <rect x={g.x + g.r * 0.9} y={g.y - g.r * 2.6} width={g.r * 0.55} height={g.r * 3.6} rx={g.r * 0.27} />}
          </g>
        ))}
        {FOULE.flashs.map((f, i) => (
          <circle
            key={i}
            className="flash"
            cx={f.x}
            cy={f.y}
            r="9"
            fill="url(#lueur-flash)"
            style={{ animationDelay: `${f.delai}s`, animationDuration: `${f.duree}s` }}
          />
        ))}
      </svg>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Les bandes de la patinoire, en bas de chaque page : la baie vitrée, les
// panneaux lumineux qui défilent et la plinthe jaune.
// ---------------------------------------------------------------------------
const PANNEAUX = [
  { gros: NOM_SITE, petit: 'Le pool de ta gang' },
  { gros: '1 joueur', petit: 'par match' },
  { gros: 'Devine', petit: 'le pointage final' },
  { gros: 'Chaque soir', petit: 'un nouveau choix' },
  { gros: 'En direct', petit: 'tes points montent' },
  { gros: '20', petit: 'chums par pool' },
]

export function Bandes() {
  const suite = [...PANNEAUX, ...PANNEAUX]
  return (
    <footer className="bandes">
      <div className="bandes-vitre" aria-hidden="true" />
      <div className="bandes-panneaux" aria-hidden="true">
        <div className="bandes-defile">
          {suite.map((p, i) => (
            <span key={i} className="bande-panneau">
              <b>{p.gros}</b>
              <span>{p.petit}</span>
            </span>
          ))}
        </div>
      </div>
      <div className="bandes-plinthe" aria-hidden="true" />
      <p className="bandes-note">
        {NOM_SITE} est un site de partisans indépendant, non affilié à la LNH ni à ses équipes. Statistiques : données publiques de la LNH.
      </p>
    </footer>
  )
}
