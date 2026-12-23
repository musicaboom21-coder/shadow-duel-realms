import { lazy, Suspense, useEffect, useRef, useState, type CSSProperties } from 'react'
import type { Mood } from './Companion3D'
import './duelFx.css'

const Companion3D = lazy(() => import('./Companion3D'))
const COLORS: Record<string, string> = { Oscuridad: '#a45cff', Divinidad: '#fff1a8', Tierra: '#c8924a', Fuego: '#ff5b2e', Luz: '#ffe066', Agua: '#3fb8ff', Viento: '#5ee6a0' }

type FxCard = { boardId: number; element?: string }

// Destello al llegar una carta y fragmentos cuando pasa al cementerio.
export function SlotFx({ card, graveyard }: { card?: FxCard; graveyard: FxCard[] }) {
  const previous = useRef<FxCard | undefined>(card)
  const [broken, setBroken] = useState<FxCard | null>(null)
  useEffect(() => {
    const before = previous.current
    previous.current = card
    if (before && before.boardId !== card?.boardId && graveyard.some(c => c.boardId === before.boardId)) setBroken(before)
  }, [card, graveyard])
  useEffect(() => {
    if (!broken) return
    const timer = window.setTimeout(() => setBroken(null), 700)
    return () => window.clearTimeout(timer)
  }, [broken])
  const tint = (c: FxCard) => ({ '--fx': COLORS[c.element ?? ''] ?? '#9db7ff' }) as CSSProperties
  return <>
    {card && <span key={card.boardId} className="summon-flash" style={tint(card)} aria-hidden="true" />}
    {broken && <span className="shatter" style={tint(broken)} aria-hidden="true">{Array.from({ length: 9 }, (_, i) =>
      <i key={i} style={{ '--x': (i % 3) - 1, '--y': Math.floor(i / 3) - 1 } as CSSProperties} />)}</span>}
  </>
}

// Puntos de vida que bajan o suben contando.
export function CountingLp({ value }: { value: number }) {
  const [shown, setShown] = useState(value)
  const from = useRef(value)
  useEffect(() => {
    const start = from.current
    const began = performance.now()
    let frame = requestAnimationFrame(function step(now) {
      const p = Math.min(1, (now - began) / 700)
      from.current = Math.round(start + (value - start) * p)
      setShown(from.current)
      if (p < 1) frame = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(frame)
  }, [value])
  return <>{shown.toLocaleString()}</>
}

// Temblor al recibir daño y reacciones del compañero.
export function DuelReactions({ playerLp, enemyLp, winner }: { playerLp: number; enemyLp: number; winner: string | null }) {
  const last = useRef({ playerLp, enemyLp })
  const [reaction, setReaction] = useState<{ mood: Mood; beat: number }>({ mood: 'idle', beat: 0 })
  useEffect(() => {
    const before = last.current
    last.current = { playerLp, enemyLp }
    const hurt = playerLp < before.playerLp
    const happy = enemyLp < before.enemyLp || (playerLp > before.playerLp && playerLp !== 8000)
    if (hurt || enemyLp < before.enemyLp) {
      document.querySelector('.duel-board')?.animate(
        [{ translate: '0' }, { translate: '-9px 3px' }, { translate: '8px -3px' }, { translate: '-4px 1px' }, { translate: '0' }],
        { duration: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 380 })
    }
    if (hurt || happy) setReaction(r => ({ mood: hurt ? 'hurt' : 'happy', beat: r.beat + 1 }))
  }, [playerLp, enemyLp])
  const mood: Mood = winner === 'player' ? 'win' : winner === 'enemy' ? 'lose' : reaction.mood
  return <Suspense fallback={null}><Companion3D mood={mood} beat={reaction.beat} /></Suspense>
}
