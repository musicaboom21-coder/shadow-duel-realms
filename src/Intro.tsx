import { StoryEffects } from './StoryEffects'
import { useEffect, useState, type CSSProperties } from 'react'
import ishizu from './assets/hero.png'
import { readStory, loadStory } from './story'
import './intro.css'

// Para usar tus imágenes o videos: súbelos a src/assets/intro/ con los nombres
// escena1.jpg ... escena5.mp4 (jpg, png, webp o mp4). Reemplazan al fondo dibujado.
const MEDIA = import.meta.glob<string>('./assets/intro/*.{jpg,png,webp,mp4}', { eager: true, query: '?url', import: 'default' })
const media = (n: number) => Object.entries(MEDIA).find(([path]) => path.includes(`/escena${n}.`))?.[1]



export const DEFAULT_HEROES = [
  { name: 'Alex', trait: 'Decidido y bromista', color: '#f08a24' },
  { name: 'Dana', trait: 'Calculadora', color: '#35cfff' },
  { name: 'Leo', trait: 'Desconfiado', color: '#5ee6a0' },
  { name: 'Mía', trait: 'Valiente e impulsiva', color: '#ff5c8a' },
  { name: 'Duelista 5', trait: 'Por definir', color: '#b68cff' },
  { name: 'Duelista 6', trait: 'Por definir', color: '#f0cf65' },
]

export type Hero = { name: string; trait: string; color: string; image?: string }
export function readHeroes(): Hero[] {
  try { const data = JSON.parse(localStorage.getItem('shadow-heroes') || 'null'); return Array.isArray(data) && data.length >= 4 ? DEFAULT_HEROES.map((h, i) => data[i] || h) : DEFAULT_HEROES } catch { return DEFAULT_HEROES }
}

function read() {
  try { return JSON.parse(localStorage.getItem('shadow-hero') ?? 'null') as { name: string; color: string } | null } catch { return null }
}

function Figure({ color }: { color: string }) {
  return <svg viewBox="0 0 200 320" className="intro-figure" style={{ '--c': color } as CSSProperties} aria-hidden="true">
    <path className="body" d="M100 40a42 46 0 1 1-.1 0ZM70 132C40 150 34 220 30 320H170C166 220 160 150 130 132Q100 150 70 132Z" />
    <path className="eye" d="M82 84h12M106 84h12" />
  </svg>
}

export default function Intro() {
  const [open] = useState(() => new URLSearchParams(location.search).has('intro') || !read())
  const [heroes] = useState(readHeroes)
  const [hero, setHero] = useState(heroes[0])
  const [name, setName] = useState('')
  const [step, setStep] = useState(-1)
  const [typed, setTyped] = useState(0)
  const [story, setStory] = useState(readStory)
  useEffect(()=>{let active=true;loadStory().then(s=>{if(active)setStory(s)});return ()=>{active=false}},[])
  const line = story.lines[step]
  const sceneCast = story.cast?.[String(line?.scene)] ?? (line?.scene === 2 ? [] : ['ishizu'])
  // Solo el protagonista y un personaje de la escena. No añadir el retrato
  // antiguo por defecto si la escena ya tiene otro personaje seleccionado.
  const candidates = story.characters.filter(c => sceneCast.includes(c.id) || c.id === line?.who)
  const visibleCharacters = candidates
    .sort((a, b) => Number(b.id === line?.who) - Number(a.id === line?.who)
      || Number(Boolean(b.image)) - Number(Boolean(a.image))
      || Number(a.id === 'ishizu') - Number(b.id === 'ishizu'))
    .slice(0, 1)
  const speaker = story.characters.find(c => c.id === line?.who)
  const player = name.trim() || hero.name
  const text = line?.text.replace('{nombre}', player) ?? ''

  useEffect(() => {
    if (typed >= text.length) return
    const timer = window.setTimeout(() => setTyped(typed + 1), 24)
    return () => window.clearTimeout(timer)
  }, [typed, text])

  if (!open) return null
  const finish = () => {
    try { localStorage.setItem('shadow-hero', JSON.stringify({ name: player, color: hero.color })) } catch { /* sin almacenamiento */ }
    // Recarga sin ?intro para que el juego lea el nombre elegido
    location.replace(location.pathname)
  }
  const next = () => {
    if (typed < text.length) return setTyped(text.length)
    setTyped(0)
    setStep(step + 1)
  }

  if (step < 0) return <div className="intro intro-select">
    <h1>Elige tu duelista</h1>
    <div className="intro-heroes">{heroes.map((option, index) => <button type="button" key={index} aria-pressed={option === hero} style={{ '--c': option.color } as CSSProperties} onClick={() => setHero(option)}>
      {option.image ? <img src={option.image} alt={option.name} className="intro-hero-image" /> : <Figure color={option.color} />}<b>{option.name}</b><small>{option.trait}</small></button>)}</div>
    <label>Tu nombre <input value={name} maxLength={16} placeholder={hero.name} onChange={event => setName(event.target.value)} /></label>
    <button type="button" className="intro-go" onClick={() => { setStep(0) }}>Comenzar historia</button>
    <small>Introducción sin audio</small>
  </div>

  if (!line) return <div className="intro intro-title">
    <h1>Shadow Duel Realms</h1><p>El primer sello te espera, {player}.</p>
    <button type="button" className="intro-go" onClick={finish}>Comenzar el juego</button>
  </div>

  const src = story.backgrounds[String(line.scene)] || media(line.scene)
  return <div className={`intro scene-${line.scene}`} onClick={next}>
    <div className={`intro-stage ${line.fx ?? ''}`} key={step}>
      {src ? (src.includes('.mp4') ? <video src={src} autoPlay muted loop playsInline /> : <img className="intro-bg" src={src} alt="" />)
        : <div className="intro-bg drawn">{Array.from({ length: 40 }, (_, k) => <i key={k} style={{ '--x': (k * 37) % 100, '--d': (k % 9) / 4 } as CSSProperties} />)}{line.scene === 2 && <><span className="sun" /><span className="pyramid a" /><span className="pyramid b" /></>}</div>}
      <StoryEffects effect={story.backgroundEffects?.[String(line.scene)]}/>
      {<div className="intro-cast">
        <div className={line.who === 'hero' ? 'talking' : ''}>{hero.image ? <img src={hero.image} alt={player} style={{height:"100%",maxWidth:"100%",objectFit:"contain"}} /> : <Figure color={hero.color} />}</div>
        {visibleCharacters.map(c => <div key={c.id} className={`ishizu ${line.who === c.id ? 'talking' : ''}`}>{c.image || c.id === "ishizu" ? <img src={c.image || ishizu} alt={c.name} /> : <Figure color="#e8c46a" />}</div>)}
      </div>}
      {line.fx && <span className="intro-fx" />}
    </div>
    {line.lp !== undefined && <div className="intro-lp"><span>{player}: <b>{line.lp.toLocaleString()} LP</b></span><span>Ishizu: <b>8,000 LP</b></span></div>}
    <button type="button" className="intro-skip" onClick={event => { event.stopPropagation(); setTyped(0); setStep(story.lines.length) }}>Saltar</button>
    <div className="intro-dialog">
      {line.who !== 'narrator' && <b style={{ color: line.who === 'hero' ? hero.color : '#e8c46a' }}>{line.who === 'hero' ? player : speaker?.name || 'Ishizu'}</b>}
      <p>{text.slice(0, typed)}</p>
      <button type="button">Continuar</button>
    </div>
  </div>
}
