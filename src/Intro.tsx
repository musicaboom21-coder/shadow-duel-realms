import { useEffect, useRef, useState, type CSSProperties } from 'react'
import ishizu from './assets/ishizu.webp'
import { startSound } from './introSound'
import './intro.css'

// Para usar tus imágenes o videos: súbelos a src/assets/intro/ con los nombres
// escena1.jpg ... escena5.mp4 (jpg, png, webp o mp4). Reemplazan al fondo dibujado.
const MEDIA = import.meta.glob<string>('./assets/intro/*.{jpg,png,webp,mp4}', { eager: true, query: '?url', import: 'default' })
const media = (n: number) => Object.entries(MEDIA).find(([path]) => path.includes(`/escena${n}.`))?.[1]

const VOICES = import.meta.glob<string>('./assets/audio/*.mp3', { eager: true, query: '?url', import: 'default' })

const HEROES = [
  { name: 'Alex', trait: 'Decidido y bromista', color: '#f08a24' },
  { name: 'Dana', trait: 'Calculadora', color: '#35cfff' },
  { name: 'Leo', trait: 'Desconfiado', color: '#5ee6a0' },
  { name: 'Mía', trait: 'Valiente e impulsiva', color: '#ff5c8a' },
]

type Line = { scene: number; who: 'ishizu' | 'hero' | 'narrator'; text: string; fx?: 'flash' | 'hit' | 'shatter'; lp?: number }
const n = (scene: number, text: string, extra: Partial<Line> = {}): Line => ({ scene, who: 'narrator', text, ...extra })
const i = (scene: number, text: string, extra: Partial<Line> = {}): Line => ({ scene, who: 'ishizu', text, ...extra })
const h = (scene: number, text: string): Line => ({ scene, who: 'hero', text })

const SCRIPT: Line[] = [
  n(1, 'Llueve. Tomas el callejón de siempre para volver a casa… pero hoy alguien te espera.'),
  i(1, 'Te he buscado durante mucho tiempo, {nombre}.'),
  h(1, '¿Nos conocemos?'),
  i(1, 'Yo a ti sí. Me llamo Ishizu. Y antes de que te vayas, vas a escucharme.', { fx: 'flash' }),
  i(2, 'Hace tres mil años, un faraón selló una gran oscuridad. El precio fueron sus propios recuerdos.'),
  i(2, 'Siglos después, un muchacho llamado Yugi Moto armó el Rompecabezas del Milenio y despertó su espíritu.'),
  i(2, 'Juntos vencieron a quienes codiciaban los Artículos del Milenio. Incluso a mi hermano, Marik.'),
  i(2, 'Al final, el faraón recordó su nombre, Atem, detuvo a la oscuridad y partió al más allá.'),
  h(1, 'Ok, buena historia. Pero no me interesa.'),
  i(3, 'Entonces juguemos.', { fx: 'flash' }),
  h(3, 'Si gano, me dejas en paz.'),
  i(3, 'Si ganas.'),
  n(4, '¡DUELO!', { fx: 'flash', lp: 8000 }),
  h(4, '¡Ataco con todo lo que tengo!'),
  i(4, 'Predecible. Mi carta boca abajo anula tu ataque.', { fx: 'hit', lp: 5500 }),
  n(4, 'Una criatura inmensa se alza detrás de ella. Tus cartas tiemblan.', { fx: 'hit', lp: 2500 }),
  i(4, 'Se acabó.', { fx: 'shatter', lp: 0 }),
  i(5, 'Los Artículos han vuelto a brillar. El mundo está en peligro.'),
  i(5, 'Todo puede repetirse… y esta vez no están ni el faraón ni Yugi Moto.'),
  i(5, 'Ahora la responsabilidad es tuya, {nombre}.', { fx: 'flash' }),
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
  const [hero, setHero] = useState(HEROES[0])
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
  const voice = useRef<HTMLAudioElement | null>(null)
  const [muted, setMuted] = useState(false)

  useEffect(() => () => sound.current?.stop(), [])

  // Cada línea: su escena, su voz y, al terminar la voz, pasa a la siguiente
  useEffect(() => {
    const current = SCRIPT[step]
    if (!current) return
    sound.current?.setScene(current.scene)
    if (current.fx === 'hit' || current.fx === 'shatter') sound.current?.hit()
    const female = current.who === 'hero' && (hero.name === 'Dana' || hero.name === 'Mía')
    const url = VOICES[`./assets/audio/${female ? 'f' : 'l'}${step}.mp3`]
    if (!url) return
    const audio = new Audio(url)
    voice.current = audio
    audio.muted = muted
    let timer = 0
    audio.onended = () => { timer = window.setTimeout(() => { setTyped(0); setStep(step + 1) }, 900) }
    audio.play().catch(() => { /* sin sonido: se avanza con clic */ })
    return () => { window.clearTimeout(timer); audio.onended = null; audio.pause() }
  }, [step])

  const toggleSound = () => {
    setMuted(!muted)
    sound.current?.mute(!muted)
    if (voice.current) voice.current.muted = !muted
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
    <div className="intro-heroes">{HEROES.map(option => <button type="button" key={option.name} aria-pressed={option === hero} style={{ '--c': option.color } as CSSProperties} onClick={() => setHero(option)}>
      <Figure color={option.color} /><b>{option.name}</b><small>{option.trait}</small></button>)}</div>
    <label>Tu nombre <input value={name} maxLength={16} placeholder={hero.name} onChange={event => setName(event.target.value)} /></label>
    <button type="button" className="intro-go" onClick={() => { sound.current = startSound(); setStep(0) }}>Comenzar historia</button>
    <small>Voces: Piper (es_AR «daniela», CC BY-SA 4.0; es_MX «claude» y «ald»)</small>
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
        <div className={line.who === 'hero' ? 'talking' : ''}><Figure color={hero.color} /></div>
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
