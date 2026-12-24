import { useEffect, useRef, useState, type CSSProperties } from 'react'
import ishizu from './assets/ishizu.webp'
import { startSound } from './campaignScore'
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

type Line = { scene: number; who: 'ishizu' | 'hero' | 'narrator'; text: string; fx?: 'flash' | 'hit' | 'shatter'; lp?: number }
const n = (scene: number, text: string, extra: Partial<Line> = {}): Line => ({ scene, who: 'narrator', text, ...extra })
const i = (scene: number, text: string, extra: Partial<Line> = {}): Line => ({ scene, who: 'ishizu', text, ...extra })
const h = (scene: number, text: string): Line => ({ scene, who: 'hero', text })

const SCRIPT: Line[] = [
  n(1, 'La tarde cae sobre la ciudad. Hace días que una mujer pregunta por ti. También has visto a desconocidos observándote desde lejos.'),
  n(1, 'No sabes qué quieren. Cada vez que alguien te propone un duelo, prefieres marcharte.'),
  i(1, 'Por fin te encuentro, {nombre}.'),
  h(1, '¿Quién eres? ¿Por qué me estás buscando?'),
  i(1, 'Soy Ishizu. Mi hermana Marit y yo hemos seguido tu rastro. Hay algo que debes saber.'),
  h(1, 'No estoy interesado en un duelo. Déjame pasar.'),
  i(2, 'No he venido a hacerte daño. Quiero ver tu conexión con el corazón en las cartas.', { fx: 'flash' }),
  h(2, '¿Mi conexión con el corazón? No entiendo de qué hablas.'),
  i(2, 'Los sellos antiguos han comenzado a despertar. Una oscuridad olvidada amenaza con regresar.'),
  i(2, 'Necesitamos encontrar a alguien capaz de escuchar la voz de las cartas.'),
  h(2, '¿Y por qué crees que esa persona soy yo?'),
  i(3, 'Porque una carta legendaria te ha estado esperando.'),
  n(3, 'Ishizu abre una pequeña caja. Una luz violeta ilumina el rostro de ambos. El Mago Oscuro aparece ante tus ojos.', { fx: 'flash' }),
  h(3, '¡El Mago Oscuro! ¿De dónde sacaste esa carta?'),
  i(3, 'Esta carta ha permanecido protegida durante mucho tiempo. Quiero que la tengas.'),
  h(3, '¿Me la vas a dar a mí?'),
  i(3, 'Sí. No como premio por vencerme, sino porque creo que te ha elegido.'),
  n(3, 'Tomas la carta entre tus manos. Por un instante sientes una energía que nunca habías experimentado.'),
  h(3, 'Está bien. Ahora sí me interesa. Acepto tu duelo.'),
  n(4, 'Sonríes mientras preparas tu disco de duelo. Ishizu hace lo mismo.'),
  i(4, 'Que las cartas revelen la verdad de tu corazón.', { fx: 'flash' }),
  n(4, '¡DUELO!', { fx: 'flash', lp: 8000 }),
  h(4, '¡Mago Oscuro, adelante!'),
  n(4, 'Una energía mágica se eleva sobre el campo de duelo.', { fx: 'flash' }),
  i(4, 'Tu vínculo con esa carta es más fuerte de lo que imaginaba.'),
  n(5, 'El duelo termina, pero el misterio apenas comienza.'),
  i(5, 'Los sellos han despertado. Debemos encontrar a Marit y descubrir qué está ocurriendo.'),
  h(5, 'Entonces iremos juntos. Quiero saber la verdad.'),
  n(5, 'Así comienza tu historia en los Reinos del Duelo de Sombras.', { fx: 'flash' }),
]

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
  const line = SCRIPT[step]
  const player = name.trim() || hero.name
  const text = line?.text.replace('{nombre}', player) ?? ''

  useEffect(() => {
    if (typed >= text.length) return
    const timer = window.setTimeout(() => setTyped(typed + 1), 24)
    return () => window.clearTimeout(timer)
  }, [typed, text])

  const sound = useRef<ReturnType<typeof startSound> | null>(null)
  const [muted, setMuted] = useState(false)
  useEffect(() => () => { sound.current?.stop(); window.speechSynthesis?.cancel() }, [])
  useEffect(() => {
    const current = SCRIPT[step]
    if (!current) return
    sound.current?.setScene(current.scene)
    if (current.fx) sound.current?.hit()
    // Voz sintetizada del dispositivo; no se cargan grabaciones del proyecto.
    if (!('speechSynthesis' in window) || muted) return
    const speech = new SpeechSynthesisUtterance(current.text.replace('{nombre}', player))
    speech.lang = 'es-ES'
    speech.rate = current.who === 'narrator' ? 0.92 : 1
    speech.pitch = current.who === 'ishizu' ? 1.15 : current.who === 'narrator' ? 0.82 : 1
    const voices = window.speechSynthesis.getVoices().filter(v => v.lang.startsWith('es'))
    if (voices.length) speech.voice = voices[current.who === 'ishizu' && voices.length > 1 ? 1 : 0]
    window.speechSynthesis.cancel()
    window.speechSynthesis.speak(speech)
    return () => window.speechSynthesis.cancel()
  }, [step, muted, player])
  const toggleSound = () => {
    setMuted(!muted)
    sound.current?.mute(!muted)
    if (!muted) window.speechSynthesis?.cancel()
  }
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
    <button type="button" className="intro-go" onClick={() => { sound.current = startSound(); setStep(0) }}>Comenzar historia</button>
    <small>Música original de campaña · Voces sintetizadas del dispositivo</small>
  </div>

  if (!line) return <div className="intro intro-title">
    <h1>Shadow Duel Realms</h1><p>El primer sello te espera, {player}.</p>
    <button type="button" className="intro-go" onClick={finish}>Comenzar el juego</button>
  </div>

  const src = media(line.scene)
  return <div className={`intro scene-${line.scene}`} onClick={next}>
    <div className={`intro-stage ${line.fx ?? ''}`} key={step}>
      {src ? (src.includes('.mp4') ? <video src={src} autoPlay muted loop playsInline /> : <img className="intro-bg" src={src} alt="" />)
        : <div className="intro-bg drawn">{Array.from({ length: 40 }, (_, k) => <i key={k} style={{ '--x': (k * 37) % 100, '--d': (k % 9) / 4 } as CSSProperties} />)}{line.scene === 2 && <><span className="sun" /><span className="pyramid a" /><span className="pyramid b" /></>}</div>}
      {!src && line.scene !== 2 && <div className="intro-cast">
        <div className={line.who === 'hero' ? 'talking' : ''}>{hero.image ? <img src={hero.image} alt={player} style={{height:"100%",maxWidth:"100%",objectFit:"contain"}} /> : <Figure color={hero.color} />}</div>
        <div className={`ishizu ${line.who === 'ishizu' ? 'talking' : ''}`}><img src={ishizu} alt="Ishizu" /></div>
      </div>}
      {line.fx && <span className="intro-fx" />}
    </div>
    {line.lp !== undefined && <div className="intro-lp"><span>{player}: <b>{line.lp.toLocaleString()} LP</b></span><span>Ishizu: <b>8,000 LP</b></span></div>}
    <button type="button" className="intro-mute" onClick={event => { event.stopPropagation(); toggleSound() }}>{muted ? 'Activar sonido' : 'Silenciar'}</button>
    <button type="button" className="intro-skip" onClick={event => { event.stopPropagation(); setTyped(0); setStep(SCRIPT.length) }}>Saltar</button>
    <div className="intro-dialog">
      {line.who !== 'narrator' && <b style={{ color: line.who === 'hero' ? hero.color : '#e8c46a' }}>{line.who === 'hero' ? player : 'Ishizu'}</b>}
      <p>{text.slice(0, typed)}</p>
      <button type="button">Continuar</button>
    </div>
  </div>
}
