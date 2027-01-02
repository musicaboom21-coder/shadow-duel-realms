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

// Cinemática compartida para cualquier aumento real de ATQ en el campo.
type AttackEntry = { key: string; name: string; attack: number }
export function AttackIncreaseFx({ entries }: { entries: AttackEntry[] }) {
  const previous = useRef<Map<string, number> | null>(null)
  const [boosts, setBoosts] = useState<Array<{ key: string; name: string; amount: number }>>([])
  useEffect(() => {
    const current = new Map(entries.map(entry => [entry.key, entry.attack]))
    if (previous.current) {
      const increased = entries.flatMap(entry => {
        const before = previous.current?.get(entry.key)
        return before !== undefined && entry.attack > before
          ? [{ key: entry.key, name: entry.name, amount: entry.attack - before }]
          : []
      })
      if (increased.length) setBoosts(increased)
    }
    previous.current = current
  }, [entries])
  useEffect(() => {
    if (!boosts.length) return
    const timer = window.setTimeout(() => setBoosts([]), 2500)
    return () => window.clearTimeout(timer)
  }, [boosts])
  if (!boosts.length) return null
  return <div className="attack-increase-cinema" aria-live="polite" aria-atomic="true">
    <div className="attack-increase-vortex" aria-hidden="true"><i /><i /><i /><i /><i /><i /><i /><i /></div>
    <div className="attack-increase-runes" aria-hidden="true">{Array.from({ length: 16 }, (_, index) => <i key={index} style={{ '--rune-index': index } as CSSProperties} />)}</div>
    <div className="attack-increase-content">
      <span className="attack-increase-kicker">✦ PODER DESATADO ✦</span>
      {boosts.map(boost => <div className="attack-increase-result" key={boost.key}>
        <strong>{boost.name}</strong><b>+{boost.amount.toLocaleString()} ATQ</b>
      </div>)}
      <small>¡EL PODER DEL MONSTRUO AUMENTA!</small>
    </div>
    <div className="attack-increase-shockwave" aria-hidden="true" />
    <div className="attack-increase-particles" aria-hidden="true">{Array.from({ length: 24 }, (_, index) => <i key={index} style={{ '--particle-index': index } as CSSProperties} />)}</div>
  </div>
}

// Temblor al recibir daño y reacciones del compañero.
export function DuelReactions({ playerLp, enemyLp, winner }: { playerLp: number; enemyLp: number; winner: string | null }) {
  const last = useRef({ playerLp, enemyLp })
  const [lifeBoost, setLifeBoost] = useState<{ side: 'player' | 'enemy'; amount: number; beat: number } | null>(null)
  const [reaction, setReaction] = useState<{ mood: Mood; beat: number }>({ mood: 'idle', beat: 0 })
  useEffect(() => {
    const before = last.current
    last.current = { playerLp, enemyLp }
    if (playerLp > before.playerLp) setLifeBoost({ side: 'player', amount: playerLp - before.playerLp, beat: Date.now() })
    else if (enemyLp > before.enemyLp) setLifeBoost({ side: 'enemy', amount: enemyLp - before.enemyLp, beat: Date.now() })
    const hurt = playerLp < before.playerLp
    const happy = enemyLp < before.enemyLp || playerLp > before.playerLp || enemyLp > before.enemyLp
    if (hurt || enemyLp < before.enemyLp) {
      document.querySelector('.duel-board')?.animate(
        [{ translate: '0' }, { translate: '-9px 3px' }, { translate: '8px -3px' }, { translate: '-4px 1px' }, { translate: '0' }],
        { duration: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 380 })
    }
    if (hurt || happy) setReaction(r => ({ mood: hurt ? 'hurt' : 'happy', beat: r.beat + 1 }))
  }, [playerLp, enemyLp])
  const mood: Mood = winner === 'player' ? 'win' : winner === 'enemy' ? 'lose' : reaction.mood
  useEffect(() => {
    if (!lifeBoost) return
    const timer = window.setTimeout(() => setLifeBoost(null), 2600)
    return () => window.clearTimeout(timer)
  }, [lifeBoost])
  return <>
    {lifeBoost && <div key={lifeBoost.beat} className={`life-restore-fx life-restore-${lifeBoost.side}`} aria-live="polite">
      <div className="life-restore-halo" aria-hidden="true" />
      <div className="life-restore-runes" aria-hidden="true">{Array.from({ length: 18 }, (_, index) => <i key={index} style={{ '--rune-index': index } as CSSProperties} />)}</div>
      <div className="life-restore-copy"><span>✧ ENERGÍA VITAL ✧</span><strong>+{lifeBoost.amount.toLocaleString()} LP</strong><small>¡PUNTOS DE VIDA RESTAURADOS!</small></div>
      <div className="life-restore-wave" aria-hidden="true" />
    </div>}
    <Suspense fallback={null}><Companion3D mood={mood} beat={reaction.beat} /></Suspense>
  </>
}
