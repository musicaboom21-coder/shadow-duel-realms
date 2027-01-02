import GaleriaPersonajes from './GaleriaPersonajes'
import StoryEditor from './StoryEditor'
import { loadStory } from './story'
import { readHeroes, DEFAULT_HEROES, type Hero } from './Intro'
import { AttackIncreaseFx, CountingLp, DuelReactions, SlotFx } from './DuelFx'
import cardCatalogData from '../public/card-catalog.json'
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { removeOwnCloudCard, updateOwnCloudCard, awardCloudCoins, buyCloudCard, cloudCardImageUrl, cloudConfigured as cloudAvailable, fetchMarketplace, fetchPlayerDeck, fetchPlayerInventory, initializeCloudPlayer, publishCloudCard, saveCloudDeck, loadSharedGameSettings, saveSharedGameSettings, uploadSharedPresentationImage, signInGameAdministrator, signInGamePlayer, registerGamePlayer, signOutGamePlayer, getGameAdministratorEmail, type CloudCard } from './cloud'
import './App.css'
import DuelCinema from './DuelCinema'

// The local test profile has its own save slots; shared game content stays unchanged.
const playerTestMode = new URLSearchParams(window.location.search).get('player-test') === '1'
const cloudConfigured = cloudAvailable
const playerSaveKeys = new Set(['shadow-progress', 'shadow-coins', 'shadow-defeated-rivals', 'shadow-active-deck', 'shadow-shop-owned'])
function playerStorageKey(key: string) {
  if (!playerSaveKeys.has(key)) return key
  if (playerTestMode) return 'shadow-test:' + key
  try {
    const session = JSON.parse(localStorage.getItem('shadow-cloud-session-v1') || 'null')
    const userId = typeof session?.user?.id === 'string' ? session.user.id : ''
    return userId ? `shadow-player:${userId}:${key}` : key
  } catch { return key }
}
const gameStorage = {
  getItem(key: string) { return localStorage.getItem(playerStorageKey(key)) },
  setItem(key: string, value: string) { localStorage.setItem(playerStorageKey(key), value) },
}
function switchPlayerTest(enabled: boolean) {
  const url = new URL(window.location.href)
  if (enabled) url.searchParams.set('player-test', '1')
  else url.searchParams.delete('player-test')
  window.location.assign(url.toString())
}

type CardType = 'normal' | 'effect' | 'fusion' | 'ritual' | 'synchro' | 'xyz' | 'link' | 'pendulum' | 'spell' | 'trap'
type Element = 'Oscuridad' | 'Divinidad' | 'Tierra' | 'Fuego' | 'Luz' | 'Agua' | 'Viento'
type SpellSubtype = 'normal' | 'continuous' | 'quick-play' | 'field' | 'equip' | 'ritual'
type TrapSubtype = 'normal' | 'continuous' | 'counter'

type TemplateKey = 'normal' | 'effect' | 'fusion' | 'ritual' | 'synchro' | 'dark-synchro' | 'link' | 'slifer' | 'ra' | 'obelisk' | 'spell' | 'trap'

type Card = {
  id: number
  name: string
  cardType: CardType
  element: Element
  atk: number
  def: number
  glyph: string
  effect: string
  level?: number
  race?: string
  cardCode?: string
  serial?: string
  edition?: string
  codePrefix?: string
  atkDisplay?: string
  defDisplay?: string
  rarity?: string
  cardRarity?: 'common' | 'silver' | 'gold'
  artData?: string
  template?: TemplateKey
  fullCardImage?: string
  spellSubtype?: SpellSubtype
  trapSubtype?: TrapSubtype
  savedKey?: string
  shopPrice?: number
  destination?: 'base' | 'library' | 'private'
}

type DuelCard = Card & { boardId: number; position?: 'attack' | 'defense'; faceDown?: boolean; positionTurn?: number; turnsRemaining?: number; atkModifier?: number; defModifier?: number; temporaryAtkBonus?: number; equippedTo?: number; fieldSlot?: number; specialSummoned?: boolean; positionLocked?: boolean; sliferReduced?: boolean; summonCannotBeNegated?: boolean }
type SavedCard = Card & { savedKey: string }
type CardAction = 'attack' | 'defense' | 'activate' | 'set' | 'special'

type CardLibrary = {
  cards: SavedCard[]
  error: string
}

const CARD_TYPE_LABELS: Record<CardType, string> = {
  normal: 'Monstruo normal',
  effect: 'Monstruo de efecto',
  fusion: 'Monstruo de fusión',
  ritual: 'Monstruo ritual',
  synchro: 'Monstruo de sincronía',
  xyz: 'Monstruo Xyz',
  link: 'Monstruo de enlace',
  pendulum: 'Monstruo péndulo',
  spell: 'Mágica',
  trap: 'Trampa',
}

const SPELL_SUBTYPES: Record<SpellSubtype, { label: string; icon: string }> = {
  normal: { label: 'Mágica normal', icon: '' },
  continuous: { label: 'Mágica continua', icon: '∞' },
  'quick-play': { label: 'Mágica de juego rápido', icon: 'ϟ' },
  field: { label: 'Mágica de campo', icon: '✥' },
  equip: { label: 'Mágica de equipo', icon: '⚔' },
  ritual: { label: 'Mágica de ritual', icon: '♧' },
}

const TRAP_SUBTYPES: Record<TrapSubtype, { label: string; icon: string }> = {
  normal: { label: 'Trampa normal', icon: '' },
  continuous: { label: 'Trampa continua', icon: '∞' },
  counter: { label: 'Trampa de contraefecto', icon: '↗' },
}

const CARD_ELEMENTS: Element[] = ['Oscuridad', 'Divinidad', 'Tierra', 'Fuego', 'Luz', 'Agua', 'Viento']
const LEGACY_CARD_ELEMENTS = ['Sombra']
const ELEMENT_SYMBOLS: Record<Element, string> = {
  Oscuridad: '闇',
  Divinidad: '神',
  Tierra: '地',
  Fuego: '炎',
  Luz: '光',
  Agua: '水',
  Viento: '風',
}
const SPELL_SUBTYPE_KEYS = Object.keys(SPELL_SUBTYPES) as SpellSubtype[]
const TRAP_SUBTYPE_KEYS = Object.keys(TRAP_SUBTYPES) as TrapSubtype[]
const CARD_STORAGE_KEY = 'shadow-custom-cards'
const DECK_STORAGE_KEY = 'shadow-active-deck'
const DEFEATED_STORAGE_KEY = 'shadow-defeated-rivals'

function isMonsterType(cardType: CardType) {
  return cardType !== 'spell' && cardType !== 'trap'
}

function normalizeElement(element: string): Element {
  return element === 'Sombra' ? 'Oscuridad' : CARD_ELEMENTS.find(option => option === element) ?? 'Luz'
}

function isSavedCard(value: unknown): value is SavedCard {
  if (!value || typeof value !== 'object') return false
  const card = value as Record<string, unknown>
  return typeof card.savedKey === 'string'
    && typeof card.name === 'string'
    && typeof card.cardType === 'string'
    && Object.hasOwn(CARD_TYPE_LABELS, card.cardType)
    && typeof card.element === 'string'
    && (CARD_ELEMENTS.some(element => element === card.element) || LEGACY_CARD_ELEMENTS.some(element => element === card.element))
    && typeof card.atk === 'number'
    && typeof card.def === 'number'
    && typeof card.effect === 'string'
    && typeof card.glyph === 'string'
    && (card.artData === undefined || typeof card.artData === 'string')
    && (card.spellSubtype === undefined || SPELL_SUBTYPE_KEYS.some(subtype => subtype === card.spellSubtype))
    && (card.trapSubtype === undefined || TRAP_SUBTYPE_KEYS.some(subtype => subtype === card.trapSubtype))
    && (card.trapSubtype === undefined || TRAP_SUBTYPE_KEYS.some(subtype => subtype === card.trapSubtype))
}

function loadCardLibrary(): CardLibrary {
  try {
    const serialized = gameStorage.getItem(CARD_STORAGE_KEY)
    if (!serialized) return { cards: [], error: '' }
    const parsed: unknown = JSON.parse(serialized)
    if (!Array.isArray(parsed) || !parsed.every(isSavedCard)) {
      throw new Error('El archivo local de cartas tiene un formato no válido.')
    }
    const remainingCards = parsed.filter(card => !isRetiredCard(card))
    if (remainingCards.length !== parsed.length) gameStorage.setItem(CARD_STORAGE_KEY, JSON.stringify(remainingCards))
    return { cards: remainingCards.map(card => ({ ...card, element: normalizeElement(card.element) })), error: '' }
  } catch (error) {
    console.error('No se pudieron cargar las cartas guardadas.', error)
    return { cards: [], error: 'No se pudieron cargar las cartas guardadas de este navegador.' }
  }
}

function formatStoreCardImage(file: File): Promise<File> {
  return new Promise((resolve, reject) => {
    const extension = file.name.split('.').pop()?.toLowerCase() ?? ''
    const mimeByExtension: Record<string, string> = {
      jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png',
      webp: 'image/webp', gif: 'image/gif',
    }
    const mime = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)
      ? file.type
      : mimeByExtension[extension]
    if (!mime) {
      reject(new Error('Formato no compatible. Utiliza JPG, PNG, WEBP o GIF.'))
      return
    }
    if (file.size > 15 * 1024 * 1024) {
      reject(new Error('La imagen debe pesar menos de 15 MB.'))
      return
    }

    // Se conserva el archivo original: mismos bytes, dimensiones y calidad.
    // Solo se normaliza el MIME cuando el navegador no lo identifica correctamente.
    const uploadFile = file.type === mime ? file : new File([file], file.name, { type: mime, lastModified: file.lastModified })
    const objectUrl = URL.createObjectURL(uploadFile)
    const image = new Image()
    image.onload = () => {
      URL.revokeObjectURL(objectUrl)
      if (!image.naturalWidth || !image.naturalHeight) {
        reject(new Error('La imagen no tiene dimensiones válidas.'))
        return
      }
      resolve(uploadFile)
    }
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      reject(new Error('No se pudo abrir la imagen seleccionada.'))
    }
    image.src = objectUrl
  })
}

const originalCardAssets = import.meta.glob<string>(['../*.jpeg', '../*.jpg', '../*.png', '../*.webp'], { eager: true, query: '?url', import: 'default' })

// Edit public/card-catalog.json in GitHub to publish cards and their metadata.
const CARD_POOL: Card[] = cardCatalogData as Card[]
const SHOP_CARD_PRICES: Record<number, number> = {
  1: 120,
  2: 100,
  3: 90,
  4: 110,
  5: 130,
  6: 95,
  7: 160,
  8: 100,
  9: 80,
  11: 150,
}

const CAMPAIGN = [
  { name: 'La Pradera Antigua', enemy: 'Kael', reward: 100, stars: 1, story: 'Kael fue una vez el guardián de los caminos del reino. Tras encontrar un sello antiguo, juró proteger la pradera incluso de quienes antes fueron sus aliados.' },
  { name: 'Las Catacumbas', enemy: 'Nyx', reward: 150, stars: 2, story: 'Nyx explora las catacumbas en busca de secretos que la historia olvidó. Sus criaturas de sombra defienden cada pasillo y cada fragmento del sello.' },
  { name: 'Templo de Ceniza', enemy: 'Varek', reward: 220, stars: 3, story: 'Varek dirige el templo donde las llamas nunca se apagan. Cree que solo quien domine el fuego merece decidir el futuro de los reinos.' },
  { name: 'La Corona del Vacío', enemy: 'Mordran', reward: 300, stars: 4, story: 'Mordran reúne los sellos para abrir el portal del Vacío. Su poder amenaza con borrar los límites entre todos los mundos.' },
]
const RIVAL_ART_FILES = ['kael.svg', 'nyx.svg', 'varek.svg', 'mordran.svg']

function defaultRivalImage(index: number) {
  return `${import.meta.env.BASE_URL}duelistas/${RIVAL_ART_FILES[index]}`
}

function cardFromCloud(entry: CloudCard): Card | null {
  const raw = entry.card_data
  if (isRetiredCard({ id: typeof raw.id === 'number' ? raw.id : undefined, serial: typeof raw.serial === 'string' ? raw.serial : undefined, cardCode: typeof raw.cardCode === 'string' ? raw.cardCode : undefined, savedKey: typeof raw.savedKey === 'string' ? raw.savedKey : undefined })) return null
  if (
    typeof raw.name !== 'string'
    || typeof raw.cardType !== 'string'
    || !Object.hasOwn(CARD_TYPE_LABELS, raw.cardType)
    || typeof raw.element !== 'string'
    || typeof raw.effect !== 'string'
    || typeof raw.glyph !== 'string'
  ) return null

  const cardType = raw.cardType as CardType
  const image = cloudCardImageUrl(entry.image_path)
  return {
    id: Number.isInteger(raw.id) ? Number(raw.id) : 0,
    name: raw.name,
    cardType,
    element: normalizeElement(raw.element),
    atk: typeof raw.atk === 'number' && Number.isFinite(raw.atk) ? raw.atk : 0,
    def: typeof raw.def === 'number' && Number.isFinite(raw.def) ? raw.def : 0,
    effect: raw.effect,
    glyph: raw.glyph,
    level: typeof raw.level === 'number' && Number.isFinite(raw.level) ? raw.level : 1,
    race: typeof raw.race === 'string' ? raw.race : undefined,
    rarity: typeof raw.rarity === 'string' ? raw.rarity : undefined,
    cardCode: typeof raw.cardCode === 'string' ? raw.cardCode : undefined,
    spellSubtype: SPELL_SUBTYPE_KEYS.includes(raw.spellSubtype as SpellSubtype) ? raw.spellSubtype as SpellSubtype : undefined,
    trapSubtype: TRAP_SUBTYPE_KEYS.includes(raw.trapSubtype as TrapSubtype) ? raw.trapSubtype as TrapSubtype : undefined,
    artData: image,
  }
}

function makeDeck(prefix: number, source: Card[] = CARD_POOL): DuelCard[] {
  const cards = [...source].sort(() => Math.random() - 0.5)
  return cards.map((card, index) => ({ ...card, boardId: prefix * 100 + index }))
}

function loadStoredList<T extends string | number>(key: string, fallback: T[], expectedType: 'string' | 'number'): T[] {
  try {
    const stored: unknown = JSON.parse(gameStorage.getItem(key) ?? 'null')
    return Array.isArray(stored) ? stored.filter((value): value is T => typeof value === expectedType) : fallback
  } catch (error) {
    console.error(`No se pudo cargar ${key}.`, error)
    return fallback
  }
}

function OriginalCardArtwork({ src, atk, def, active }: { src: string; atk: number; def: number; active: boolean }) {
  const [renderedSrc, setRenderedSrc] = useState('')
  useEffect(() => {
    if (!active) { setRenderedSrc(''); return }
    let cancelled = false
    const image = new Image()
    if (/^https?:/i.test(src)) image.crossOrigin = 'anonymous'
    image.onload = () => {
      if (cancelled) return
      const canvas = document.createElement('canvas')
      canvas.width = image.naturalWidth
      canvas.height = image.naturalHeight
      const context = canvas.getContext('2d')
      if (!context) return
      context.drawImage(image, 0, 0)
      const width = canvas.width
      const height = canvas.height
      // La franja se toma del pergamino limpio de la propia carta para borrar
      // únicamente los números impresos, sin añadir una caja ni alterar el archivo.
      const sourceX = Math.round(width * 0.08)
      const patchY = Math.round(height * 0.913)
      const sourceWidth = Math.round(width * 0.39)
      const patchHeight = Math.round(height * 0.04)
      const destinationX = Math.round(width * 0.535)
      const destinationWidth = Math.round(width * 0.39)
      context.drawImage(image, sourceX, patchY, sourceWidth, patchHeight, destinationX, patchY, destinationWidth, patchHeight)
      context.save()
      context.scale(width / 1024, height / 1494)
      const stats = `ATK/${Math.round(atk)}  DEF/${Math.round(def)}`
      const maxTextWidth = 382
      let fontSize = 38
      context.font = `bold ${fontSize}px Georgia, "Times New Roman", serif`
      const measured = context.measureText(stats).width
      if (measured > maxTextWidth) {
        fontSize = fontSize * maxTextWidth / measured
        context.font = `bold ${fontSize}px Georgia, "Times New Roman", serif`
      }
      context.fillStyle = '#080706'
      context.textAlign = 'right'
      context.textBaseline = 'alphabetic'
      context.fillText(stats, 946, 1392)
      context.restore()
      try {
        const result = canvas.toDataURL('image/png')
        if (!cancelled) setRenderedSrc(result)
      } catch {
        if (!cancelled) setRenderedSrc('')
      }
    }
    image.onerror = () => { if (!cancelled) setRenderedSrc('') }
    image.src = src
    return () => { cancelled = true }
  }, [src, atk, def, active])
  return <img src={renderedSrc || src} alt="" aria-hidden="true" style={{ display: 'block', width: '100%', height: '100%', objectFit: 'contain' }} />
}

let openCardPreview: ((card: Card) => void) | null = null

function CardView({ card, onClick, compact = false, fullSize = false, faceDown = false, disabled = false, liveStats = false, liveAtk, liveDef, effectReady = false }: { card: DuelCard | Card; onClick?: () => void; compact?: boolean; fullSize?: boolean; faceDown?: boolean; disabled?: boolean; liveStats?: boolean; liveAtk?: number; liveDef?: number; effectReady?: boolean }) {
  const previewClick = onClick ?? (() => openCardPreview?.(card))
  const interactionDisabled = disabled && !previewClick
  if (faceDown) {
    return <button aria-label="Carta boca abajo" className={`card card-back ${compact ? 'compact' : ''}`} disabled={disabled} onClick={onClick} type="button" />
  }

  if (card.fullCardImage) {
    const imageSrc = card.fullCardImage.startsWith("data:") || card.fullCardImage.startsWith("https://") ? card.fullCardImage : (card.fullCardImage.startsWith('/') ? `${import.meta.env.BASE_URL}${card.fullCardImage.slice(1)}` : (originalCardAssets[`../${card.fullCardImage}`] ?? card.fullCardImage))
    const shownAtk = liveAtk ?? card.atk
    const shownDef = liveDef ?? card.def
    const replacePrintedStats = liveStats && isMonsterType(card.cardType) && (shownAtk !== card.atk || shownDef !== card.def)
    return <button className={`card original-card ${card.cardRarity ? `card-rarity-${card.cardRarity}` : ''} ${compact ? 'compact' : ''} ${fullSize ? 'full-size' : ''} ${effectReady ? 'effect-ready-glow' : ''}`} style={{ padding: 0, overflow: 'visible', background: 'transparent', border: 0 }} disabled={interactionDisabled} onClick={previewClick} type="button" aria-label={card.name}>
      <OriginalCardArtwork src={imageSrc} atk={shownAtk} def={shownDef} active={replacePrintedStats} />
    </button>
  }

  const isMonster = isMonsterType(card.cardType)
  const stars = card.level ?? Math.max(1, Math.ceil(card.atk / 700))
  const elementSymbols = ELEMENT_SYMBOLS
  const spellSubtype = card.spellSubtype ?? 'normal'
  const spellInfo = SPELL_SUBTYPES[spellSubtype]
  const trapSubtype = card.trapSubtype ?? 'normal'
  const trapInfo = TRAP_SUBTYPES[trapSubtype]
  const typeDescription = card.cardType === 'spell'
    ? spellInfo.label
    : card.cardType === 'trap'
      ? trapInfo.label
      : CARD_TYPE_LABELS[card.cardType]

  return (
    <button className={`card card-${card.cardType} ${card.cardRarity ? `card-rarity-${card.cardRarity}` : ''} ${card.name.toLocaleLowerCase().includes('obelisk') ? 'card-divine-god' : ''} ${card.cardType === 'spell' ? `spell-${spellSubtype}` : ''} ${card.cardType === 'trap' ? `trap-${trapSubtype}` : ''} ${compact ? 'compact' : ''} ${fullSize ? 'full-size' : ''} ${effectReady ? 'effect-ready-glow' : ''} element-${card.element.toLowerCase()}`} disabled={interactionDisabled} onClick={previewClick} type="button">
      <span className="card-heading">
        <span className="card-name">{card.name}</span>
        {isMonster && <span className="card-element" aria-label={card.element} title={card.element}>{elementSymbols[card.element]}</span>}
        {card.cardType === 'spell' && spellInfo.icon && <span className="card-kind" aria-label={spellInfo.label} title={spellInfo.label}>{spellInfo.icon}</span>}
        {card.cardType === 'trap' && trapInfo.icon && <span className="card-kind" aria-label={trapInfo.label} title={trapInfo.label}>{trapInfo.icon}</span>}
      </span>
      {!isMonster && <span className="card-stars card-stars-spacer" aria-hidden="true" />}
      {isMonster && <span className="card-stars" aria-label={`${stars} estrellas`}>{Array.from({ length: stars }, (_, index) => <i key={index}>★</i>)}</span>}
      <span className="card-art">{card.artData ? <img src={card.artData} alt={`Ilustración de ${card.name}`} /> : <b>{card.glyph}</b>}</span>
      <span className="card-code">{card.cardCode || 'SHADOW REALMS'} · {(isMonster ? card.rarity || 'Común' : typeDescription).toUpperCase()}</span>
      <span className="card-description">
        <b>[{isMonster ? card.race || 'Guardián' : typeDescription.toUpperCase()}]</b>
        <span>{card.effect}</span>
        {isMonster && <em>ATQ/{liveStats ? (liveAtk ?? card.atk) : card.atk} · DEF/{liveStats ? (liveDef ?? card.def) : card.def}</em>}
      </span>
    </button>
  )
}

function normalizeCardSearch(value: string) {
  return value.toLocaleLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function isRetiredCard(card: { id?: number; serial?: string; cardCode?: string; savedKey?: string }) {
  return card.id === 1014 || card.serial === '80604091' || card.cardCode === 'JHA1-00707' || card.savedKey === 'base-created:71878cc9-d1f9-4a93-af69-277800dd03e2' || card.id === 1022 || card.serial === '02863439'
}

export default function App() {
  const [heroImage, setHeroImage] = useState(() => localStorage.getItem('shadow-hero-image') || '')
  const [heroLabel, setHeroLabel] = useState(() => localStorage.getItem('shadow-hero-label') || 'GUARDIAN LEGENDARIO')
  const [heroTitle, setHeroTitle] = useState(() => localStorage.getItem('shadow-hero-title') || 'Dragon de la Noche')
  const [heroEditing, setHeroEditing] = useState(false)
  useEffect(() => {
    let active = true
    let busy = false
    let previous = ''
    const sync = async () => {
      if (busy) return
      busy = true
      try {
        const settings = await loadSharedGameSettings()
        if (!active || !settings) return
        const signature = JSON.stringify(settings)
        if (signature === previous) return
        previous = signature
        Object.entries(settings).forEach(([key, value]) => { if (typeof value === 'string') localStorage.setItem(key, value) })
        if (typeof settings['shadow-hero-image'] === 'string') setHeroImage(settings['shadow-hero-image'])
        if (typeof settings['shadow-hero-label'] === 'string') setHeroLabel(settings['shadow-hero-label'])
        if (typeof settings['shadow-hero-title'] === 'string') setHeroTitle(settings['shadow-hero-title'])
        window.dispatchEvent(new CustomEvent('shadow-shared-settings-loaded', { detail: settings }))
      } catch (error) { console.warn('No se pudo sincronizar la presentación compartida.', error) }
      finally { busy = false }
    }
    void sync()
    const timer = window.setInterval(() => { void sync() }, 15000)
    const onFocus = () => { void sync() }
    window.addEventListener('focus', onFocus)
    return () => { active = false; window.clearInterval(timer); window.removeEventListener('focus', onFocus) }
  }, [])
  const persistSharedSetting = (key: string, value: string) => { try { localStorage.setItem(key, value) } catch { /* almacenamiento local opcional */ } void saveSharedGameSettings({ [key]: value }).catch(error => console.warn('No se pudo sincronizar el ajuste compartido.', error)) }
  const handleHeroImage = async (file?: File) => {
    if (!file) return
    if (!file.type.startsWith('image/')) { window.alert('Selecciona un archivo de imagen válido.'); return }
    try {
      const imageUrl = await uploadSharedPresentationImage(file)
      await saveSharedGameSettings({ 'shadow-hero-image': imageUrl })
      setHeroImage(imageUrl)
      try { localStorage.setItem('shadow-hero-image', imageUrl) } catch { /* la nube conserva la imagen */ }
      window.alert('Imagen guardada y sincronizada correctamente.')
    } catch (error) {
      console.error('No se pudo guardar la imagen de presentación.', error)
      window.alert(error instanceof Error ? error.message : 'No se pudo guardar la imagen. Inténtalo nuevamente.')
    }
  }

  const saveHeroText = (key: string, value: string, setter: (value: string) => void) => {
    setter(value)
    persistSharedSetting(key, value)
  }

  const preview = new URLSearchParams(window.location.search).get('card-draft') === '1'
  return preview ? <CardFrameDraft /> : <Game heroImage={heroImage} heroLabel={heroLabel} heroTitle={heroTitle} heroEditing={heroEditing} handleHeroImage={handleHeroImage} saveHeroText={saveHeroText} persistSharedSetting={persistSharedSetting} setHeroImage={setHeroImage} setHeroLabel={setHeroLabel} setHeroTitle={setHeroTitle} setHeroEditing={setHeroEditing} />
}

function CardFrameDraft() {
  const card: Card = CARD_POOL[1] ?? { id: 0, name: 'Vista de prueba', cardType: 'normal' as CardType, element: 'Luz' as Element, atk: 0, def: 0, glyph: '✦', effect: '' }
  const [original, setOriginal] = useState(false)
  const stars = card.level ?? Math.max(1, Math.ceil(card.atk / 700))
  return <main className="frame-draft-page">
    <h1>Laboratorio de cartas — diseño 2</h1>
    <p>Vista de prueba: {card.name}. El catálogo original no se modifica.</p>
    <button type="button" onClick={() => setOriginal(!original)}>{original ? 'Ver borrador' : 'Ver carta original'}</button>
    {original ? <CardView card={card} fullSize /> : <article className="fd2-card">
      <div className="fd2-art">{card.artData ? <img src={card.artData} alt={card.name}/> : <b>{card.glyph}</b>}</div>
      <div className="fd2-bottom">
        <div className="fd2-meta"><div className="fd2-stars">{Array.from({length: stars}, (_, i) => <span key={i}>★</span>)}</div><span className="fd2-element" title={card.element}><small>{card.element}</small>{ELEMENT_SYMBOLS[card.element]}</span></div>
        <div className="fd2-stats"><span>{card.atk}</span><span>{card.def}</span></div>
      </div>
    </article>}
    <p>ATQ / DEF · {card.name}</p>
  </main>
}

type RivalOverride = { enemy: string; story: string; image: string; deck: string[] | null; bestCardKey?: string; duelFieldName?: string; duelFieldImage?: string; duelFieldSettings?: { monsterScale: number; backrowScale: number; zoneGap: number; verticalOffset: number; monsterX: number; monsterY: number; backrowX: number; backrowY: number; effects: string[] } }
const RIVAL_STORAGE = 'shadow-admin-rivals-v1'
// Store portraits outside localStorage's small quota, for every duelist.
function rivalImageDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('shadow-rival-portraits', 1)
    request.onupgradeneeded = () => { request.result.createObjectStore('portraits') }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}
async function readRivalPortraits(): Promise<Record<string, string>> {
  const db = await rivalImageDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction('portraits', 'readonly')
    const store = tx.objectStore('portraits')
    const keys = store.getAllKeys(), values = store.getAll()
    tx.oncomplete = () => { const result: Record<string, string> = {}; keys.result.forEach((key, i) => { result[String(key)] = values.result[i] }); db.close(); resolve(result) }
    tx.onerror = () => { db.close(); reject(tx.error) }
  })
}
async function persistRivalOverrides(data: Record<number, RivalOverride>) {
  const db = await rivalImageDB()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('portraits', 'readwrite')
    const store = tx.objectStore('portraits')
    const keysRequest = store.getAllKeys()
    keysRequest.onsuccess = () => {
      keysRequest.result.forEach(key => { if (/^\\d+$/.test(String(key)) || String(key).startsWith('field:')) store.delete(key) })
      Object.entries(data).forEach(([id, rival]) => {
        if (rival.image) store.put(rival.image, id)
        if (rival.duelFieldImage) store.put(rival.duelFieldImage, 'field:' + id)
      })
    }
    keysRequest.onerror = () => { tx.abort(); reject(keysRequest.error) }
    tx.oncomplete = () => { db.close(); resolve() }
    tx.onerror = () => { db.close(); reject(tx.error) }
    tx.onabort = () => { db.close(); reject(tx.error) }
  })
  const metadata = Object.fromEntries(Object.entries(data).map(([id, rival]) => [id, { ...rival, image: '', duelFieldImage: '' }]))
  gameStorage.setItem(RIVAL_STORAGE, JSON.stringify(metadata))
}
function loadRivalOverrides(): Record<number, RivalOverride> {
  try { return JSON.parse(gameStorage.getItem(RIVAL_STORAGE) || '{}') || {} } catch { return {} }
}
type Mission = { id: number; name: string; enemy: string; story: string; reward: number; stars: number }
const CAMPAIGN_STORAGE = 'shadow-admin-campaign-v1'
function loadCampaign(): Mission[] {
  try {
    const saved = JSON.parse(gameStorage.getItem(CAMPAIGN_STORAGE) || 'null')
    if (Array.isArray(saved) && saved.length && saved.every(m => typeof m.id === 'number' && typeof m.name === 'string' && typeof m.enemy === 'string' && typeof m.story === 'string' && Number.isFinite(m.reward) && Number.isFinite(m.stars)) && new Set(saved.map(m => m.id)).size === saved.length) return saved
  } catch { /* use original campaign */ }
  return CAMPAIGN.map((m, id) => ({ ...m, id }))
}
function Game({ heroImage, heroLabel, heroTitle, heroEditing, handleHeroImage, saveHeroText, persistSharedSetting, setHeroImage, setHeroLabel, setHeroTitle, setHeroEditing }: { heroImage: string; heroLabel: string; heroTitle: string; heroEditing: boolean; handleHeroImage: (file?: File) => void; saveHeroText: (key: string, value: string, setter: (value: string) => void) => void; persistSharedSetting: (key: string, value: string) => void; setHeroImage: (value: string) => void; setHeroLabel: (value: string) => void; setHeroTitle: (value: string) => void; setHeroEditing: (value: boolean | ((current: boolean) => boolean)) => void }) {
  const [overrides, setOverrides] = useState(loadRivalOverrides)
  const [introSeason, setIntroSeason] = useState(() => localStorage.getItem('shadow-intro-season') || 'TEMPORADA I · LA ERA DEL DESPERTAR')
  const [introTitle, setIntroTitle] = useState(() => localStorage.getItem('shadow-intro-title') || 'El poder\nde las sombras')
  const [introSubtitle, setIntroSubtitle] = useState(() => localStorage.getItem('shadow-intro-subtitle') || 'Invoca guardianes ancestrales, domina los elementos y reclama los sellos perdidos.')
  const [introEditing, setIntroEditing] = useState(false)
  useEffect(() => { const apply = (event: Event) => { const settings = (event as CustomEvent<Record<string, unknown>>).detail; if (typeof settings['shadow-intro-season'] === 'string') setIntroSeason(settings['shadow-intro-season']); if (typeof settings['shadow-intro-title'] === 'string') setIntroTitle(settings['shadow-intro-title']); if (typeof settings['shadow-intro-subtitle'] === 'string') setIntroSubtitle(settings['shadow-intro-subtitle']) }; window.addEventListener('shadow-shared-settings-loaded', apply); return () => window.removeEventListener('shadow-shared-settings-loaded', apply) }, [])
  const saveIntroText = (key: string, value: string, setter: (value: string) => void) => { setter(value); persistSharedSetting(key, value) }
  useEffect(() => {
    let active = true
    void readRivalPortraits().then(images => { if (active) setOverrides(current => {
      const next = { ...current }
      Object.entries(images).forEach(([id, image]) => { if (id.startsWith('field:')) { const rivalId = Number(id.slice(6)); if (next[rivalId]) next[rivalId] = { ...next[rivalId], duelFieldImage: image } } else if (next[Number(id)] && !next[Number(id)].image) next[Number(id)] = { ...next[Number(id)], image } })
      return next
    }) }).catch(() => {})
    return () => { active = false }
  }, [])
  const [playerIdentity, setPlayerIdentity] = useState(() => {
    try {
      const p = JSON.parse(localStorage.getItem('shadow-player-identity') || '{}')
      const selected = JSON.parse(localStorage.getItem('shadow-hero') || 'null')
      const selectedName = typeof selected?.name === 'string' ? selected.name.trim() : ''
      const heroImage = typeof selected?.image === 'string' ? selected.image : (readHeroes()[0]?.image || '');
      return { name: selectedName || (typeof p.name === 'string' ? p.name : ''), title: typeof p.title === 'string' ? p.title : '', image: heroImage || (typeof p.image === 'string' ? p.image : '') }
    } catch { return { name: '', title: '', image: '' } }
  })
  useEffect(() => {
    const applyName = (value?: string) => {
      let chosenName = typeof value === 'string' ? value.trim() : ''
      if (!chosenName) {
        try {
          const selected = JSON.parse(localStorage.getItem('shadow-hero') || 'null')
          chosenName = typeof selected?.name === 'string' ? selected.name.trim() : ''
          const heroImage = typeof selected?.image === 'string' ? selected.image : (readHeroes()[0]?.image || '')
          if (heroImage) setPlayerIdentity(current => ({ ...current, image: heroImage }))
        } catch { /* se conserva el nombre actual */ }
      }
      if (!chosenName) return
      setPlayerIdentity(current => {
        const next = { ...current, name: chosenName }
        try { localStorage.setItem('shadow-player-identity', JSON.stringify(next)) } catch { /* nombre disponible en memoria */ }
        return next
      })
    }
    applyName()
    const updateName = (event: Event) => {
      const detail = (event as CustomEvent<{name?: string; image?: string}>).detail
      applyName(detail?.name)
      if (typeof detail?.image === 'string' && detail.image) setPlayerIdentity(current => {
        const next = { ...current, image: detail.image! }
        try { localStorage.setItem('shadow-player-identity', JSON.stringify(next)) } catch { /* imagen disponible en memoria */ }
        return next
      })
    }
    window.addEventListener('shadow-player-name-changed', updateName)
    return () => window.removeEventListener('shadow-player-name-changed', updateName)
  }, [])
  const [identityNotice, setIdentityNotice] = useState('')
  const [heroDrafts, setHeroDrafts] = useState<Hero[]>(readHeroes)
  const [heroIndex, setHeroIndex] = useState(0)
  const [editingHeroes, setEditingHeroes] = useState(false)
  const [editingStory, setEditingStory] = useState(false)
  const changeHero = (patch: Partial<Hero>) => setHeroDrafts(list => list.map((h, i) => i === heroIndex ? {...h, ...patch} : h))
  const [profileOpen, setProfileOpen] = useState(false)
  const [playerAccessMode, setPlayerAccessMode] = useState<'login' | 'register'>('login')
  const [playerAccessName, setPlayerAccessName] = useState('')
  const [playerAccessEmail, setPlayerAccessEmail] = useState('')
  const [playerAccessPassword, setPlayerAccessPassword] = useState('')
  const [playerAccessNotice, setPlayerAccessNotice] = useState('')
  const [playerAccessBusy, setPlayerAccessBusy] = useState(false)
  const [adminOpen, setAdminOpen] = useState(false)
  const [adminEmail, setAdminEmail] = useState('jharbyr@gmail.com')
  const [adminPassword, setAdminPassword] = useState('')
  const [adminAuthenticated, setAdminAuthenticated] = useState(false)
  const [adminLoginNotice, setAdminLoginNotice] = useState('')
  const [adminLoginBusy, setAdminLoginBusy] = useState(false)
  useEffect(() => { let active = true; void getGameAdministratorEmail().then(email => { if (active && email === 'jharbyr@gmail.com') setAdminAuthenticated(true) }); return () => { active = false } }, [])
  const [adminSection, setAdminSection] = useState<'home' | 'rival' | 'starter' | 'library' | 'campaign'>('home')
  const [adminNotice, setAdminNotice] = useState('')
  const [adminIndex, setAdminIndex] = useState(0)
  const [adminDraft, setAdminDraft] = useState<RivalOverride | null>(null)
    const [opponentCardSearch, setOpponentCardSearch] = useState('')
  const [opponentCardSort, setOpponentCardSort] = useState('name')
  const [enemyDeck, setEnemyDeck] = useState<DuelCard[]>([])
  const [, setPlayerBanished] = useState<DuelCard[]>([])
  const [, setEnemyBanished] = useState<DuelCard[]>([])
  const [missions, setMissions] = useState(loadCampaign)
  const [campaignAdmin, setCampaignAdmin] = useState(false)
  const [missionDraft, setMissionDraft] = useState<Mission[]>([])
  const [missionNotice, setMissionNotice] = useState('')
  const rivals = missions.map(r => ({ ...r, enemy: overrides[r.id]?.enemy || r.enemy, story: overrides[r.id]?.story ?? r.story }))
  function rivalImage(i: number) { return overrides[missions[i].id]?.image || defaultRivalImage(missions[i].id < RIVAL_ART_FILES.length ? missions[i].id : 0) }
  function bestRivalCard(i: number) {
    const key = overrides[missions[i]?.id]?.bestCardKey
    return cardCatalog.find(entry => entry.key === key)?.card ?? baseCards.filter(card => isMonsterType(card.cardType))[i % Math.max(1, baseCards.filter(card => isMonsterType(card.cardType)).length)] ?? baseCards[0]
  }
  function openCampaignAdmin() {
    setAdminSection('campaign'); setCampaignAdmin(true); setAdminDraft(null); setMissionDraft(missions.map(m => ({ ...m, enemy: overrides[m.id]?.enemy || m.enemy, story: overrides[m.id]?.story ?? m.story }))); setMissionNotice('')
  }
  async function saveCampaign() {
    if (!missionDraft.length || missionDraft.some(m => !m.name.trim() || !m.enemy.trim() || !Number.isFinite(m.reward) || m.reward < 0 || !Number.isInteger(m.stars) || m.stars < 1)) {
      setMissionNotice('Completa los nombres y usa recompensas y estrellas válidas. Debe quedar al menos una misión.'); return
    }
    const next = missionDraft.map(m => ({ ...m, name: m.name.trim(), enemy: m.enemy.trim() }))
    const changedOrder = next.map(m => m.id).join(',') !== missions.map(m => m.id).join(',')
    if (changedOrder && !window.confirm('Cambiar el orden o la cantidad de misiones reiniciará el progreso de campaña de este navegador. ¿Continuar?')) return
    try {
      const nextOverrides = { ...overrides }
      next.forEach(m => { if (nextOverrides[m.id]) nextOverrides[m.id] = { ...nextOverrides[m.id], enemy: m.enemy, story: m.story } })
      gameStorage.setItem(CAMPAIGN_STORAGE, JSON.stringify(next))
      await persistRivalOverrides(nextOverrides)
      setOverrides(nextOverrides)
      if (changedOrder) {
        gameStorage.setItem('shadow-progress', '0'); gameStorage.setItem(DEFEATED_STORAGE_KEY, '[]')
        setProgress(0); setDefeatedRivals([])
      }
      setMissions(next); setMissionDraft(next); setAdminIndex(0); setAdminDraft(null)
      setCampaignSelection(null); setDuelNowSelection(null)
      setMissionNotice('Campaña guardada en este navegador.')
    } catch { setMissionNotice('No se pudo guardar la campaña en este navegador.') }
  }
  function openAdminRival(i: number) {
    setAdminSection('rival')
    setOpponentCardSearch('')
    setOpponentCardSort('name')
    setAdminIndex(i)
    const id = missions[i].id
    setAdminDraft(overrides[id] ? { ...overrides[id], deck: overrides[id].deck ? [...overrides[id].deck!] : null } : { enemy: missions[i].enemy, story: missions[i].story, image: '', deck: null, duelFieldName: '', duelFieldImage: '' })
    setAdminNotice('')
  }
  async function saveAdminRival(reset = false) {
    if (!adminDraft && !reset) return
    if (!reset && adminDraft!.deck && adminDraft!.deck.filter(k => cardCatalog.find(e => e.key === k)?.card.cardType === 'fusion').length > 10) {
      setAdminNotice('Solo se permiten 10 monstruos de fusión en el mazo separado.')
      return
    }
    if (!reset && (!adminDraft!.enemy.trim() || (adminDraft!.deck !== null && adminDraft!.deck.length === 0))) {
      setAdminNotice('Escribe un nombre y selecciona al menos una carta para el deck.')
      return
    }
    const next = { ...overrides }
    if (reset) delete next[missions[adminIndex].id]
    else next[missions[adminIndex].id] = { ...adminDraft!, enemy: adminDraft!.enemy.trim() }
    try {
      await persistRivalOverrides(next)
      setOverrides(next)
      if (reset) setAdminDraft({ enemy: missions[adminIndex].enemy, story: missions[adminIndex].story, image: '', deck: null, duelFieldName: '', duelFieldImage: '' })
      setAdminNotice(reset ? 'Duelista restaurado.' : 'Cambios guardados en este navegador.')
    } catch { setAdminNotice('No se pudieron guardar los cambios. Prueba con una imagen más pequeña.') }
  }
  function uploadRival(file?: File) {
    if (!file) return
    if (!file.type.startsWith('image/') || file.size > 2 * 1024 * 1024) { setAdminNotice('Selecciona una imagen de hasta 2 MB.'); return }
    const reader = new FileReader()
    reader.onload = () => { if (typeof reader.result === 'string') { const image = reader.result; setAdminDraft(d => d ? { ...d, image } : d) } }
    reader.readAsDataURL(file)
  }
  function updateDuelFieldSettings(patch: Partial<NonNullable<RivalOverride['duelFieldSettings']>>) {
    setAdminDraft(d => d ? { ...d, duelFieldSettings: {
      monsterScale: d.duelFieldSettings?.monsterScale ?? 100,
      backrowScale: d.duelFieldSettings?.backrowScale ?? 100,
      zoneGap: d.duelFieldSettings?.zoneGap ?? 12,
      verticalOffset: d.duelFieldSettings?.verticalOffset ?? 0,
      monsterX: d.duelFieldSettings?.monsterX ?? 0,
      monsterY: d.duelFieldSettings?.monsterY ?? 0,
      backrowX: d.duelFieldSettings?.backrowX ?? 0,
      backrowY: d.duelFieldSettings?.backrowY ?? 0,
      effects: d.duelFieldSettings?.effects ?? [],
      ...patch
    } } : d)
  }
  function uploadDuelField(file?: File) {
    if (!file) return
    if (!file.type.startsWith('image/') || file.size > 8 * 1024 * 1024) { setAdminNotice('Selecciona una imagen de campo de hasta 8 MB.'); return }
    const reader = new FileReader()
    reader.onload = () => { if (typeof reader.result === 'string') setAdminDraft(d => d ? { ...d, duelFieldImage: reader.result as string } : d) }
    reader.readAsDataURL(file)
  }
  const [screen, setScreen] = useState<'menu' | 'campaign' | 'duelNow' | 'deck' | 'store' | 'duel' | 'editor'>('menu')
  const [screenHistory, setScreenHistory] = useState<Array<'menu' | 'campaign' | 'duelNow' | 'deck' | 'store' | 'duel' | 'editor'>>([])
  const [stage, setStage] = useState(0)
  const [campaignSelection, setCampaignSelection] = useState<number | null>(null)
  const [duelNowSelection, setDuelNowSelection] = useState<number | null>(null)
  const [playerLp, setPlayerLp] = useState(8000)
  const [enemyLp, setEnemyLp] = useState(8000)
  const [turn, setTurn] = useState<'player' | 'enemy'>('player')
  const [phase, setPhase] = useState<'Preparación' | 'Batalla'>('Preparación')
  const [playerHand, setPlayerHand] = useState<DuelCard[]>([])
  const [enemyHand, setEnemyHand] = useState<DuelCard[]>([])
  const [playerField, setPlayerField] = useState<DuelCard[]>([])
  const [enemyField, setEnemyField] = useState<DuelCard[]>([])
  const [playerBackrow, setPlayerBackrow] = useState<DuelCard[]>([])
  const [enemyBackrow, setEnemyBackrow] = useState<DuelCard[]>([])
  const [playerGraveyard, setPlayerGraveyard] = useState<DuelCard[]>([])
  const [enemyGraveyard, setEnemyGraveyard] = useState<DuelCard[]>([])
  const [playerDeck, setPlayerDeck] = useState<DuelCard[]>([])
  const [playerFusion, setPlayerFusion] = useState<DuelCard[]>([])
  const [enemyFusion, setEnemyFusion] = useState<DuelCard[]>([])
  const [effectReveal, setEffectReveal] = useState<DuelCard | null>(null)
  const [potDrawAnimation, setPotDrawAnimation] = useState<{ side: 'player' | 'enemy'; cards: DuelCard[] } | null>(null)
  const [effectTargetMode, setEffectTargetMode] = useState<{ card: DuelCard; effect: 'rush' | 'legendary' | 'lightning' | 'exorcism' } | null>(null)
  const [witchSearchChoice, setWitchSearchChoice] = useState<{ side: 'player' | 'enemy'; witch: DuelCard; candidates: DuelCard[]; turnId: number } | null>(null)
  const [spiralDiscardChoice, setSpiralDiscardChoice] = useState<{ side: 'player' | 'enemy'; drawn: DuelCard[] } | null>(null)
  const previousWitchFields = useRef<{ player: DuelCard[]; enemy: DuelCard[] }>({ player: [], enemy: [] })
  const witchUsedTurn = useRef<{ player: number; enemy: number }>({ player: -1, enemy: -1 })
  const witchNameLocks = useRef<{ player: { name: string; turnId: number } | null; enemy: { name: string; turnId: number } | null }>({ player: null, enemy: null })
  const [raigekiStrike, setRaigekiStrike] = useState(false)
  const raigekiTargets = useRef<number[]>([])
  const previousDuelFields = useRef<{ player: DuelCard[]; enemy: DuelCard[] }>({ player: [], enemy: [] })
  const effectContinuation = useRef<(() => void) | null>(null)
  const [shuffleEffect, setShuffleEffect] = useState<{ side: 'player' | 'enemy'; source: string } | null>(null)
  const [superiorChoice, setSuperiorChoice] = useState<DuelCard | null>(null)
  const [specialSummon, setSpecialSummon] = useState<DuelCard | null>(null)
  const [fusionView, setFusionView] = useState(false)
  const [fusionChoice, setFusionChoice] = useState(false)
  const [fusionTarget, setFusionTarget] = useState<DuelCard | null>(null)
  const [fusionMaterials, setFusionMaterials] = useState<number[]>([])
  const [fusionAnimation, setFusionAnimation] = useState<{ materials: DuelCard[]; target: DuelCard } | null>(null)
  const [fusionInspect, setFusionInspect] = useState<DuelCard | null>(null)
  const [fusionOffset, setFusionOffset] = useState(0)
  const [ascendedMagePicker, setAscendedMagePicker] = useState(false)
  const [ascendedMageChoice, setAscendedMageChoice] = useState<DuelCard | null>(null)
  const fusionDrag = useRef<{ y: number; offset: number } | null>(null)
  const [playerTurnNumber, setPlayerTurnNumber] = useState(1)
  const timeWizardUsedTurn = useRef<{ player: number; enemy: number }>({ player: -1, enemy: -1 })
  const [timeWizardChoice, setTimeWizardChoice] = useState<DuelCard | null>(null)
  const [timeCinema, setTimeCinema] = useState<{ guess: 'cara' | 'cruz'; result: 'cara' | 'cruz'; success: boolean; targets: DuelCard[]; side: 'player' | 'enemy'; stage: number } | null>(null)
  const [graveView, setGraveView] = useState<'player' | 'enemy' | null>(null)
  const [gravePreview, setGravePreview] = useState(false)
  const [enemyCinematics, setEnemyCinematics] = useState<DuelCard[]>([])
  const superiorMageDrawUsedTurn = useRef(-1)
  const [totalTurnCount, setTotalTurnCount] = useState(1)
  const [summonedThisTurn, setSummonedThisTurn] = useState(false)
  const [enemySummonedThisTurn, setEnemySummonedThisTurn] = useState(false)
  const [attackedCardIds, setAttackedCardIds] = useState<number[]>([])
  const [pendingCardAction, setPendingCardAction] = useState<{ card: DuelCard; actions: CardAction[]; source: 'hand' | 'backrow' } | null>(null)
  const [log, setLog] = useState('La partida ha comenzado.')
  const [progress, setProgress] = useState(() => Number(gameStorage.getItem('shadow-progress') || 0))
  const [defeatedRivals, setDefeatedRivals] = useState(() => loadStoredList(
    DEFEATED_STORAGE_KEY,
    Array.from({ length: Number(gameStorage.getItem('shadow-progress') || 0) }, (_, index) => index),
    'number',
  ))
  const [starterDeckKeys, setStarterDeckKeys] = useState<string[]>(() => loadStoredList('shadow-starter-deck', CARD_POOL.map(card => `base:${card.id}`).filter(key => key !== 'base:10'), 'string').filter(key => key !== 'base:1014' && key !== 'base:1022' && key !== 'base-created:71878cc9-d1f9-4a93-af69-277800dd03e2'))
  const [starterDraft, setStarterDraft] = useState<string[]>([])
  const [starterUseBase, setStarterUseBase] = useState(false)
  const [starterCardSearch, setStarterCardSearch] = useState('')
  const [starterCardSort, setStarterCardSort] = useState('name')
  const [starterCardFilter, setStarterCardFilter] = useState<{ kind: 'type' | 'rarity'; value: string } | null>(null)
  const [starterCardRace, setStarterCardRace] = useState('')
  const [starterCardAttribute, setStarterCardAttribute] = useState('')
  const [starterCardLevel, setStarterCardLevel] = useState('')
  const [editingStarter, setEditingStarter] = useState(false)
  const [starterNotice, setStarterNotice] = useState('')
  const [activeDeckKeys, setActiveDeckKeys] = useState(() => (playerTestMode ? [] : loadStoredList<string>(DECK_STORAGE_KEY, [], 'string')).filter(key => key !== 'base:10' && key !== 'base:1014' && key !== 'base:1022' && key !== 'base-created:71878cc9-d1f9-4a93-af69-277800dd03e2'))
  const [blockedCardKeys, setBlockedCardKeys] = useState<string[]>(() => loadStoredList('shadow-blocked-cards', [], 'string'))
  const [libraryFilter, setLibraryFilter] = useState('')
  const [librarySort, setLibrarySort] = useState('name')
  const [libraryTab, setLibraryTab] = useState<'collection' | 'deck' | 'search'>('collection')
  const [cardSearchOpen, setCardSearchOpen] = useState(false)
  const [cardSearchMode, setCardSearchMode] = useState<'name' | 'serial'>('name')
  const [cardSearchText, setCardSearchText] = useState('')
  const [cardSearchRace, setCardSearchRace] = useState('')
  const [cardSearchAttribute, setCardSearchAttribute] = useState('')
  const [cardSearchLevel, setCardSearchLevel] = useState('')
  const [drawAnimation, setDrawAnimation] = useState<{ side: 'player' | 'enemy'; card?: DuelCard } | null>(null)
  const [deckNotice, setDeckNotice] = useState('')
  const [storeNotice, setStoreNotice] = useState('')
  const [storeCategory, setStoreCategory] = useState<'all' | 'monsters' | 'spells' | 'traps'>('all')
  const [inspectedState, setInspected] = useState<{ card: Card; key: string; owned: number } | null>(null)
  const [storeEdit, setStoreEdit] = useState<{ item: CloudCard; card: Card; price: string } | null>(null)
  const [storeEditBusy, setStoreEditBusy] = useState(false)
  const [storeUploadOpen, setStoreUploadOpen] = useState(false)
  const [storeImageFile, setStoreImageFile] = useState<File | null>(null)
  const [storeCardKey, setStoreCardKey] = useState('')
  const [storeCardPrice, setStoreCardPrice] = useState('100')
  const storeFileInput = useRef<HTMLInputElement>(null)
  const [shopOwnedKeys, setShopOwnedKeys] = useState(() => loadStoredList<number>('shadow-shop-owned', [], 'number'))
  const [attackTargeting, setAttackTargeting] = useState<DuelCard | null>(null)
  const [selectedFieldCard, setSelectedFieldCard] = useState<DuelCard | null>(null)
  const [faceDownPreview, setFaceDownPreview] = useState<DuelCard | null>(null)
  const [deckCardPrompt, setDeckCardPrompt] = useState<{ card: Card; key: string; add: boolean } | null>(null)
  const resultProcessed = useRef(false)
  const [coins, setCoins] = useState(() => Number(gameStorage.getItem('shadow-coins') || 300))
  const [cloudStatus, setCloudStatus] = useState<'unconfigured' | 'loading' | 'ready' | 'error'>(cloudConfigured ? 'loading' : 'unconfigured')
  const [cloudError, setCloudError] = useState('')
  const [cloudMarketplace, setCloudMarketplace] = useState<CloudCard[]>([])
  const [cloudInventory, setCloudInventory] = useState<CloudCard[]>([])
  const [cloudUserId, setCloudUserId] = useState('')
  const [cardLibrary, setCardLibrary] = useState<CardLibrary>(loadCardLibrary)
  const savedCards = cardLibrary.cards
  const [selectedCard, setSelectedCard] = useState<Card | null>(null)
  useEffect(() => {
    openCardPreview = setSelectedCard
    return () => { openCardPreview = null }
  }, [])
  const [editorNotice, setEditorNotice] = useState(cardLibrary.error || '')

  const baseCards = useMemo(() => [
    ...CARD_POOL.map(card => savedCards.find(saved => saved.savedKey === `base:${card.id}`) ?? card).filter(card => card.destination !== 'library' && card.destination !== 'private'),
    ...savedCards.filter(card => card.savedKey.startsWith('base-created:') && card.destination !== 'library'),
  ], [savedCards])
  const baseCardCounts = useMemo(() => ({
    normal: baseCards.filter(card => card.cardType === 'normal').length,
    effect: baseCards.filter(card => card.cardType === 'effect').length,
    fusion: baseCards.filter(card => card.cardType === 'fusion').length,
    ritual: baseCards.filter(card => card.cardType === 'ritual').length,
    synchro: baseCards.filter(card => card.cardType === 'synchro').length,
    xyz: baseCards.filter(card => card.cardType === 'xyz').length,
    link: baseCards.filter(card => card.cardType === 'link').length,
    pendulum: baseCards.filter(card => card.cardType === 'pendulum').length,
    spell: baseCards.filter(card => card.cardType === 'spell').length,
    trap: baseCards.filter(card => card.cardType === 'trap').length,
    common: baseCards.filter(card => !card.cardRarity || card.cardRarity === 'common').length,
    silver: baseCards.filter(card => card.cardRarity === 'silver').length,
    gold: baseCards.filter(card => card.cardRarity === 'gold').length,
  }), [baseCards])
  const [baseCardFilter, setBaseCardFilter] = useState<{ kind: 'type' | 'rarity'; value: string } | null>(null)
  const [libraryCardFilter, setLibraryCardFilter] = useState<{ kind: 'type' | 'rarity'; value: string } | null>(null)
  const visibleBaseCards = useMemo(() => baseCardFilter
    ? baseCards.filter(card => baseCardFilter.kind === 'type'
      ? card.cardType === baseCardFilter.value
      : (card.cardRarity ?? 'common') === baseCardFilter.value)
    : baseCards, [baseCards, baseCardFilter])
  const customCards = savedCards.filter(card => !isRetiredCard(card) && card.destination !== 'private' && (card.savedKey !== 'base:10' && card.destination === 'library' || (!card.savedKey.startsWith('base:') && !card.savedKey.startsWith('base-created:'))))
  const cardCatalog = useMemo(() => [
    ...baseCards.map(card => ({ key: card.savedKey ?? `base:${card.id}`, card })),
    ...customCards.map(card => ({ key: card.savedKey.startsWith('base:') || card.savedKey.startsWith('base-created:') ? card.savedKey : `custom:${card.savedKey}`, card })),
    ...cloudInventory.flatMap(entry => {
      const card = cardFromCloud(entry)
      return card ? [{ key: `cloud:${entry.id}`, card }] : []
    }),
  ], [baseCards, customCards, cloudInventory])
  const isOwnedCard = (entry: { key: string; card: Card }) => ownedCardCount(entry.card, entry.key) > 0
  const availableCatalog = cardCatalog.filter(entry => !blockedCardKeys.includes(entry.key) && isOwnedCard(entry))
  const countOwnedCards = (predicate: (card: Card) => boolean) => availableCatalog.reduce((total, entry) => total + (predicate(entry.card) ? ownedCardCount(entry.card, entry.key) : 0), 0)
  const starterCardCounts = {
    normal: cardCatalog.filter(({card}) => card.cardType === 'normal').length,
    effect: cardCatalog.filter(({card}) => card.cardType === 'effect').length,
    fusion: cardCatalog.filter(({card}) => card.cardType === 'fusion').length,
    ritual: cardCatalog.filter(({card}) => card.cardType === 'ritual').length,
    synchro: cardCatalog.filter(({card}) => card.cardType === 'synchro').length,
    xyz: cardCatalog.filter(({card}) => card.cardType === 'xyz').length,
    link: cardCatalog.filter(({card}) => card.cardType === 'link').length,
    pendulum: cardCatalog.filter(({card}) => card.cardType === 'pendulum').length,
    spell: cardCatalog.filter(({card}) => card.cardType === 'spell').length,
    trap: cardCatalog.filter(({card}) => card.cardType === 'trap').length,
    common: cardCatalog.filter(({card}) => !card.cardRarity || card.cardRarity === 'common').length,
    silver: cardCatalog.filter(({card}) => card.cardRarity === 'silver').length,
    gold: cardCatalog.filter(({card}) => card.cardRarity === 'gold').length,
  }
  const libraryCardCounts = {
    normal: countOwnedCards(card => card.cardType === 'normal'),
    effect: countOwnedCards(card => card.cardType === 'effect'),
    fusion: countOwnedCards(card => card.cardType === 'fusion'),
    ritual: countOwnedCards(card => card.cardType === 'ritual'),
    synchro: countOwnedCards(card => card.cardType === 'synchro'),
    xyz: countOwnedCards(card => card.cardType === 'xyz'),
    link: countOwnedCards(card => card.cardType === 'link'),
    pendulum: countOwnedCards(card => card.cardType === 'pendulum'),
    spell: countOwnedCards(card => card.cardType === 'spell'),
    trap: countOwnedCards(card => card.cardType === 'trap'),
    common: countOwnedCards(card => !card.cardRarity || card.cardRarity === 'common'),
    silver: countOwnedCards(card => card.cardRarity === 'silver'),
    gold: countOwnedCards(card => card.cardRarity === 'gold'),
  }
  const visibleLibraryCards = libraryCardFilter
    ? availableCatalog.filter(({card}) => libraryCardFilter.kind === 'type'
      ? card.cardType === libraryCardFilter.value
      : (card.cardRarity ?? 'common') === libraryCardFilter.value)
    : availableCatalog
  const activeDeckEntries = activeDeckKeys.flatMap(key => { const entry = availableCatalog.find(item => item.key === key); return entry ? [entry] : [] })
  const activeDeckCards = activeDeckEntries.map(entry => entry.card)
  const creatureTypeOptions = [...new Set(cardCatalog.filter(({card}) => isMonsterType(card.cardType)).map(({card}) => card.race?.trim()).filter((value): value is string => !!value))].sort((a, b) => {
    if (normalizeCardSearch(a) === 'bestia divina') return -1
    if (normalizeCardSearch(b) === 'bestia divina') return 1
    return a.localeCompare(b, 'es')
  })
  const searchAttributeOptions = [...new Set(cardCatalog.filter(({card}) => isMonsterType(card.cardType)).map(({card}) => card.element))].sort((a, b) => {
    if (normalizeCardSearch(a) === 'divinidad') return -1
    if (normalizeCardSearch(b) === 'divinidad') return 1
    return a.localeCompare(b, 'es')
  })
  const searchLevelOptions = [...new Set(cardCatalog.filter(({card}) => isMonsterType(card.cardType)).map(({card}) => card.level ?? Math.max(1, Math.ceil(card.atk / 700))))].sort((a, b) => a - b)
  const hasCardSearchFilters = !!cardSearchText.trim() || !!cardSearchRace || !!cardSearchAttribute || !!cardSearchLevel
  const librarySearchResults = hasCardSearchFilters ? availableCatalog.filter(({card, key}) => {
    const textMatches = !cardSearchText.trim() || (cardSearchMode === 'name'
      ? normalizeCardSearch(cardSearchText).split(' ').filter(Boolean).every(word => normalizeCardSearch(card.name).includes(word))
      : normalizeCardSearch(card.cardCode || key).includes(normalizeCardSearch(cardSearchText)))
    const raceMatches = !cardSearchRace || normalizeCardSearch(card.race || '') === normalizeCardSearch(cardSearchRace)
    const attributeMatches = !cardSearchAttribute || normalizeCardSearch(card.element) === normalizeCardSearch(cardSearchAttribute)
    const level = card.level ?? Math.max(1, Math.ceil(card.atk / 700))
    const levelMatches = !cardSearchLevel || String(level) === cardSearchLevel
    return textMatches && raceMatches && attributeMatches && levelMatches
  }) : []
  useEffect(() => {
    if (!cloudConfigured) return
    let active = true
    async function loadCloudData() {
      try {
        const { profile, userId } = await initializeCloudPlayer()
        const [marketplace, inventory, cloudDeck] = await Promise.all([
          fetchMarketplace(),
          fetchPlayerInventory(),
          fetchPlayerDeck(),
        ])
        if (!active) return
        setCloudUserId(userId)
        setCoins(profile.coins)
        gameStorage.setItem('shadow-coins', String(profile.coins))
        setCloudMarketplace(marketplace)
        setCloudInventory(inventory)
        if (cloudDeck) setActiveDeckKeys(cloudDeck.filter(key => key !== 'base:10'))
        else setActiveDeckKeys(loadStoredList<string>(DECK_STORAGE_KEY, [], 'string').filter(key => key !== 'base:10'))
        setCloudStatus('ready')
        setCloudError('')
      } catch (error) {
        if (!active) return
        console.error('No se pudo sincronizar el juego con la base de datos en la nube.', error)
        setCloudStatus('error')
        setCloudError(error instanceof Error ? error.message : 'No se pudo conectar con la base de datos en la nube.')
      }
    }
    void loadCloudData()
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (cloudStatus !== 'ready') return
    const validKeys = activeDeckKeys.filter(key => availableCatalog.some(entry => entry.key === key))
    gameStorage.setItem(DECK_STORAGE_KEY, JSON.stringify(validKeys))
    const timer = window.setTimeout(() => {
      void saveCloudDeck(validKeys).catch(error => {
        console.error('No se pudo sincronizar automáticamente el Deck.', error)
        setDeckNotice(error instanceof Error ? error.message : 'No se pudo sincronizar el Deck.')
      })
    }, 450)
    return () => window.clearTimeout(timer)
  }, [activeDeckKeys, cloudStatus, availableCatalog])

  function ownedCardCount(card: Card, key: string) {
    if (card.savedKey?.startsWith('base-created:')) return 1
    if (key.startsWith('cloud:')) return cloudInventory.filter(item => item.id === key.slice(6)).length
    const starterCopies = starterDeckKeys.filter(k => k === key).length
    const purchasedCopies = key.startsWith('base:') ? shopOwnedKeys.filter(id => id === card.id).length : 0
    return starterCopies + purchasedCopies
  }

  function inspectCard(card: Card, key: string) {
    setInspected({ card, key, owned: ownedCardCount(card, key) })
    setSelectedCard(card)
  }

  function cardInspector(cardOverride?: Card) {
    const matchingEntry = cardOverride ? cardCatalog.find(entry => entry.card === cardOverride || (entry.card.id === cardOverride.id && entry.card.name === cardOverride.name)) : undefined
    const inspected = cardOverride
      ? { card: cardOverride, key: matchingEntry?.key ?? '', owned: matchingEntry ? ownedCardCount(cardOverride, matchingEntry.key) : 0 }
      : inspectedState
    const isFusion = inspected?.card.cardType === 'fusion'
    return <aside className="card-inspector" aria-live="polite">
      {inspected ? <>
        <p className="eyebrow">INFORMACIÓN DE LA CARTA</p>
        <h2>{inspected.card.name}</h2>
        <p><b>Tipo:</b> {inspected.card.cardType === 'fusion' ? 'Monstruo de Fusión' : inspected.card.cardType === 'spell' ? SPELL_SUBTYPES[inspected.card.spellSubtype || 'normal'].label : inspected.card.cardType === 'trap' ? TRAP_SUBTYPES[inspected.card.trapSubtype || 'normal'].label : CARD_TYPE_LABELS[inspected.card.cardType]}</p>
        {isMonsterType(inspected.card.cardType) && <>
          <p><b>Atributo:</b> {inspected.card.element.toLocaleUpperCase()}</p>
          <p><b>Tipo de criatura:</b> {inspected.card.race || 'Sin especificar'}</p>
          <p><b>Nivel:</b> {inspected.card.level ?? 'Sin especificar'} estrellas</p>
          <p className="inspector-stats"><b>ATQ:</b> {inspected.card.atkDisplay ?? inspected.card.atk.toLocaleString()} <b>DEF:</b> {inspected.card.defDisplay ?? inspected.card.def.toLocaleString()}</p>
        </>}
        <p className="inspector-description-title"><b>{isFusion ? 'Materiales' : 'Descripción / Efecto'}:</b></p>
        <p className="inspector-description">{inspected.card.effect || 'Sin descripción registrada.'}</p>
        {inspected.card.cardCode && <p><b>Código impreso en la imagen:</b> {inspected.card.cardCode}</p>}
        <p className="inspector-serial"><b>Serial:</b> {inspected.card.serial || 'Sin registrar'}</p>
        <p><b>Edición:</b> {inspected.card.edition || 'Sin registrar'}</p>
      </> : <p>Selecciona una carta para ver sus detalles.</p>}
    </aside>
  }
  function navigateTo(next: typeof screen) {
    if (playerTestMode && next === 'editor') return
    if (screen !== next) setScreenHistory(current => [...current, screen])
    setScreen(next)
  }

  function goBack() {
    const previous = screenHistory.at(-1) ?? 'menu'
    setScreenHistory(current => current.slice(0, -1))
    setScreen(previous)
  }

  async function saveDeck() {
    if (activeDeckEntries.length === 0) {
      setDeckNotice('Agrega al menos una carta antes de guardar tu Deck.')
      return
    }
    try {
      const validKeys = activeDeckKeys.filter(key => activeDeckEntries.some(entry => entry.key === key))
      if (!cloudConfigured) throw new Error('La conexión con la nube no está configurada en esta publicación.')
      await saveCloudDeck(validKeys)
      gameStorage.setItem(DECK_STORAGE_KEY, JSON.stringify(validKeys))
      setDeckNotice(`Deck guardado en tu cuenta en la nube con ${validKeys.length} cartas.`)
    } catch (error) {
      console.error('No se pudo guardar el Deck.', error)
      setDeckNotice(error instanceof Error ? error.message : 'No se pudo guardar el Deck.')
    }
  }

  function toggleDeckCard(add: boolean) {
    if (!deckCardPrompt) return
    const { card, key } = deckCardPrompt
    const fusion = card.cardType === 'fusion'
    const count = activeDeckKeys.filter(k => k === key).length
    const zoneCount = activeDeckEntries.filter(e => (e.card.cardType === 'fusion') === fusion).length
    const limit = fusion ? 10 : 40
    const owned = ownedCardCount(card, key)
    if (add && (zoneCount >= limit || count >= Math.min(3, owned))) return
    if (!add && count === 0) return
    setActiveDeckKeys(current => add ? [...current, key] : current.filter((k, index) => k !== key || index !== current.indexOf(key)))
    setDeckNotice('')
  }

  function purchaseShopCard(card: Card) {
    const price = card.shopPrice ?? 0
    if (!price || shopOwnedKeys.includes(card.id)) return
    if (coins < price) {
      setStoreNotice(`Necesitas ${price - coins} monedas más para comprar ${card.name}.`)
      return
    }

    const owned: SavedCard = {
      ...card,
      shopPrice: 0,
      id: Date.now(),
      savedKey: `store-${crypto.randomUUID()}`,
      cardCode: `SR-${String(savedCards.length + 1).padStart(4, '0')}`,
    }
    if (!persistSavedCards([...savedCards, owned])) return
    const balance = coins - price
    const nextOwned = [...shopOwnedKeys, card.id]
    setCoins(balance)
    setShopOwnedKeys(nextOwned)
    gameStorage.setItem('shadow-coins', String(balance))
    gameStorage.setItem('shadow-shop-owned', JSON.stringify(nextOwned))
    setStoreNotice(`${card.name} se agregó a La Biblioteca. Esta compra se guardó en este navegador.`)
  }

  async function purchaseCloudShopCard(item: CloudCard) {
    if (cloudStatus !== 'ready') {
      setStoreNotice('Conecta Supabase para comprar cartas de la tienda compartida.')
      return
    }
    try {
      const profile = await buyCloudCard(item.id)
      const inventory = await fetchPlayerInventory()
      setCoins(profile.coins)
      gameStorage.setItem('shadow-coins', String(profile.coins))
      setCloudInventory(inventory)
      setStoreNotice(`${String(item.card_data.name ?? 'Carta')} se agregó a La Biblioteca.`)
    } catch (error) {
      console.error('No se pudo completar la compra de la carta.', error)
      setStoreNotice(error instanceof Error ? error.message : 'No se pudo completar la compra.')
    }
  }

  async function deleteStorePublication(item: CloudCard) {
    if (item.created_by !== cloudUserId || storeEditBusy) return
    if (!window.confirm('¿Retirar esta carta de la tienda? Las copias ya compradas se conservarán.')) return
    setStoreEditBusy(true)
    try {
      await removeOwnCloudCard(item.id)
      setCloudMarketplace(current => current.filter(card => card.id !== item.id))
      setStoreEdit(null)
      setStoreNotice('Publicación retirada de la tienda.')
    } catch (error) {
      setStoreNotice(error instanceof Error ? error.message : 'No se pudo retirar la publicación.')
    } finally { setStoreEditBusy(false) }
  }

  async function saveStoreEdit() {
    if (!storeEdit || storeEdit.item.created_by !== cloudUserId || storeEditBusy) return
    const price = Number(storeEdit.price)
    if (!storeEdit.card.name.trim() || !Number.isInteger(price) || price < 1) {
      setStoreNotice('Introduce un nombre y un precio entero mayor que cero.')
      return
    }
    setStoreEditBusy(true)
    try {
      const { artData: _artData, ...metadata } = storeEdit.card
      const updated = await updateOwnCloudCard(storeEdit.item.id, metadata, price)
      setCloudMarketplace(current => current.map(item => item.id === updated.id ? updated : item))
      setCloudInventory(current => current.map(item => item.id === updated.id ? updated : item))
      setStoreEdit(null)
      setStoreNotice('Publicación actualizada.')
    } catch (error) {
      setStoreNotice(error instanceof Error ? error.message : 'No se pudo guardar la publicación.')
    } finally { setStoreEditBusy(false) }
  }

  async function uploadCardToStore() {
    if (!storeImageFile || !storeCardKey) {
      setStoreNotice('Selecciona una carta de tu colección y un archivo de imagen.')
      return
    }
    if (cloudStatus !== 'ready') {
      setStoreNotice('Conecta Supabase para publicar cartas en la tienda compartida.')
      return
    }
    const selected = cardCatalog.find(entry => entry.key === storeCardKey)
    if (!selected) {
      setStoreNotice('No se encontró la carta seleccionada.')
      return
    }
    const price = Number(storeCardPrice)
    if (!Number.isInteger(price) || price < 1) {
      setStoreNotice('El precio debe ser un número entero mayor que cero.')
      return
    }
    try {
      const image = await formatStoreCardImage(storeImageFile)
      const { artData: _artData, ...metadata } = selected.card
      const listing = await publishCloudCard(metadata, image, price)
      setCloudMarketplace(current => [listing, ...current])
      setStoreUploadOpen(false)
      setStoreImageFile(null)
      setStoreCardKey('')
      setStoreNotice(`${selected.card.name} se publicó en la tienda compartida.`)
    } catch (error) {
      console.error('No se pudo publicar la carta en la tienda.', error)
      setStoreNotice(error instanceof Error ? error.message : 'No se pudo publicar la carta.')
    }
  }

  const previousEnemyLp = useRef(8000)
  const [directAttack, setDirectAttack] = useState<{ card: DuelCard; damage: number; id: number; direct: boolean } | null>(null)
  useEffect(() => {
    if (!directAttack) return
    const timer = window.setTimeout(() => setDirectAttack(null), 1600)
    return () => window.clearTimeout(timer)
  }, [directAttack])
  const [rivalHit, setRivalHit] = useState(0)
  const [victoryIntro, setVictoryIntro] = useState(false)
  useEffect(() => {
    if (enemyLp < previousEnemyLp.current && screen === 'duel') setRivalHit(n => n + 1)
    previousEnemyLp.current = enemyLp
  }, [enemyLp, screen])

  const winner = useMemo(() => {
    if (playerLp <= 0) return 'enemy'
    if (enemyLp <= 0) return 'player'
    return null
  }, [playerLp, enemyLp])

  useEffect(() => {
    if (!winner || screen !== 'duel') { setVictoryIntro(false); return }
    setVictoryIntro(true)
    const timer = window.setTimeout(() => setVictoryIntro(false), 6000)
    return () => window.clearTimeout(timer)
  }, [winner, screen])

  useEffect(() => {
    if (!selectedFieldCard) return
    const current = playerField.find(card => card.boardId === selectedFieldCard.boardId)
      ?? enemyField.find(card => card.boardId === selectedFieldCard.boardId)
    if (current && current !== selectedFieldCard) setSelectedFieldCard(current)
  }, [playerField, enemyField, selectedFieldCard])

  useEffect(() => {
    if (!selectedCard) return

    const previousOverflow = document.body.style.overflow
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSelectedCard(null)
    }

    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', closeOnEscape)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', closeOnEscape)
    }
  }, [selectedCard])

  useEffect(() => {
    if (!import.meta.env.PROD) return

    const interval = window.setInterval(async () => {
      try {
        const response = await fetch(`${import.meta.env.BASE_URL}version.json?check=${Date.now()}`, {
          cache: 'no-store',
        })
        if (!response.ok) throw new Error(`HTTP ${response.status}`)

        const payload: { version?: unknown } = await response.json()
        if (typeof payload.version === 'string' && payload.version !== __GAME_BUILD_ID__) {
          window.location.reload()
        }
      } catch (error) {
        console.warn('No se pudo comprobar si hay una nueva versión del juego.', error)
      }
    }, 15_000)

    return () => window.clearInterval(interval)
  }, [])

  // Slifer applies its ATK reduction to every newly summoned opposing monster,
  // regardless of whether the summon came from a normal, special, or fusion effect.
  useEffect(() => {
    const previous = previousDuelFields.current
    const newPlayerCards = playerField.filter(card => !previous.player.some(old => old.boardId === card.boardId))
    const newEnemyCards = enemyField.filter(card => !previous.enemy.some(old => old.boardId === card.boardId))
    const enemySliferActive = enemyField.some(card => !card.faceDown && normalizeCardSearch(card.name).replace(/\s/g, '') === 'slifereldragondelcielo')
    const playerSliferActive = playerField.some(card => !card.faceDown && normalizeCardSearch(card.name).replace(/\s/g, '') === 'slifereldragondelcielo')
    const reduceNewCards = (field: DuelCard[], added: DuelCard[], sliferActive: boolean) => {
      if (!sliferActive) return { field, destroyed: [] as DuelCard[], changed: false }
      const targets = new Set(added.filter(card => card.position === 'attack' && !card.faceDown && !card.sliferReduced).map(card => card.boardId))
      if (!targets.size) return { field, destroyed: [] as DuelCard[], changed: false }
      const destroyed: DuelCard[] = []
      const next = field.flatMap(card => {
        if (!targets.has(card.boardId)) return [card]
        const reduced = { ...card, atkModifier: (card.atkModifier ?? 0) - 2000, sliferReduced: true }
        if (reduced.atk + (reduced.atkModifier ?? 0) <= 0) { destroyed.push(reduced); return [] }
        return [reduced]
      })
      return { field: next, destroyed, changed: true }
    }

    const playerResult = reduceNewCards(playerField, newPlayerCards, enemySliferActive)
    if (playerResult.changed) {
      setPlayerField(playerResult.field)
      if (playerResult.destroyed.length) setPlayerGraveyard(current => [...current, ...playerResult.destroyed])
      setLog(playerResult.destroyed.length
        ? 'Slifer redujo 2000 ATQ y destruyó los monstruos cuya fuerza llegó a 0 o menos.'
        : 'Slifer redujo 2000 ATQ a los monstruos del adversario recién invocados en Ataque.')
    }

    const enemyResult = reduceNewCards(enemyField, newEnemyCards, playerSliferActive)
    if (enemyResult.changed) {
      setEnemyField(enemyResult.field)
      if (enemyResult.destroyed.length) setEnemyGraveyard(current => [...current, ...enemyResult.destroyed])
      setLog(enemyResult.destroyed.length
        ? 'Slifer redujo 2000 ATQ y destruyó los monstruos cuya fuerza llegó a 0 o menos.'
        : 'Slifer redujo 2000 ATQ a los monstruos del adversario recién invocados en Ataque.')
    }

    previousDuelFields.current = { player: playerField, enemy: enemyField }
  }, [playerField, enemyField])

  // Bruja del Bosque Negro: detecta únicamente cartas que salen del Campo y llegan al Cementerio.
  useEffect(() => {
    const previous = previousWitchFields.current
    const removedPlayerWitches = previous.player.filter(old =>
      normalizeCardSearch(old.name).replace(/\s/g, '') === 'brujadelbosquenegro' &&
      !playerField.some(card => card.boardId === old.boardId) &&
      playerGraveyard.some(card => card.boardId === old.boardId)
    )
    const removedEnemyWitches = previous.enemy.filter(old =>
      normalizeCardSearch(old.name).replace(/\s/g, '') === 'brujadelbosquenegro' &&
      !enemyField.some(card => card.boardId === old.boardId) &&
      enemyGraveyard.some(card => card.boardId === old.boardId)
    )
    previousWitchFields.current = { player: playerField, enemy: enemyField }

    const resolveWitch = (side: 'player' | 'enemy', witch: DuelCard) => {
      if (witchUsedTurn.current[side] === totalTurnCount) return
      const deck = side === 'player' ? playerDeck : enemyDeck
      const candidates = deck.filter(card => isMonsterType(card.cardType) && card.def <= 1500)
      if (!candidates.length) return
      witchUsedTurn.current[side] = totalTurnCount
      if (side === 'player') {
        setWitchSearchChoice({ side, witch, candidates, turnId: totalTurnCount })
        setLog('Bruja del Bosque Negro fue enviada al Cementerio. Selecciona un monstruo con 1500 DEF o menos de tu Deck.')
      } else {
        const selected = [...candidates].sort((a, b) => b.def - a.def || a.atk - b.atk)[0]
        setEnemyDeck(current => current.filter(card => card.boardId !== selected.boardId))
        setEnemyHand(current => [...current, selected])
        witchNameLocks.current.enemy = { name: normalizeCardSearch(selected.name), turnId: totalTurnCount }
        setLog('Bruja del Bosque Negro del adversario activó su efecto y añadió ' + selected.name + ' a su mano.')
      }
    }
    removedPlayerWitches.forEach(witch => resolveWitch('player', witch))
    removedEnemyWitches.forEach(witch => resolveWitch('enemy', witch))
  }, [playerField, enemyField, playerGraveyard, enemyGraveyard, playerDeck, enemyDeck, totalTurnCount])

  function chooseWitchSearchCard(card: DuelCard) {
    const choice = witchSearchChoice
    if (!choice || choice.side !== 'player' || choice.turnId !== totalTurnCount) return
    const available = playerDeck.find(item => item.boardId === card.boardId)
    if (!available || available.def > 1500 || !isMonsterType(available.cardType)) { setWitchSearchChoice(null); return }
    setPlayerDeck(current => current.filter(item => item.boardId !== available.boardId))
    setPlayerHand(current => [...current, available])
    witchNameLocks.current.player = { name: normalizeCardSearch(available.name), turnId: totalTurnCount }
    setWitchSearchChoice(null)
    setLog('Bruja del Bosque Negro añadió ' + available.name + ' a tu mano. No podrás activar cartas o efectos con ese nombre durante el resto de este turno.')
  }

  useEffect(() => {
    const hasFaceUpFieldSpell = [...playerBackrow, ...enemyBackrow].some(card =>
      card.cardType === 'spell' && card.spellSubtype === 'field' && !card.faceDown
    )
    if (hasFaceUpFieldSpell) return
    const playerMalicious = playerField.filter(card => !card.faceDown && normalizeCardSearch(card.name).includes('malicioso'))
    const enemyMalicious = enemyField.filter(card => !card.faceDown && normalizeCardSearch(card.name).includes('malicioso'))
    if (!playerMalicious.length && !enemyMalicious.length) return
    setPlayerField(current => current.filter(card => !playerMalicious.some(target => target.boardId === card.boardId)))
    setEnemyField(current => current.filter(card => !enemyMalicious.some(target => target.boardId === card.boardId)))
    if (playerMalicious.length) setPlayerGraveyard(current => [...current, ...playerMalicious])
    if (enemyMalicious.length) setEnemyGraveyard(current => [...current, ...enemyMalicious])
    setLog('Malicioso Dragón Blanco fue destruido porque no hay una Mágica de Campo boca arriba.')
  }, [playerBackrow, enemyBackrow, playerField, enemyField])

  function persistSavedCards(nextCards: SavedCard[]) {
    try {
      gameStorage.setItem(CARD_STORAGE_KEY, JSON.stringify(nextCards))
      setCardLibrary({ cards: nextCards, error: '' })
      setEditorNotice('')
      return true
    } catch (error) {
      console.error('No se pudieron guardar las cartas.', error)
      setEditorNotice('No se pudieron guardar las cartas. Puede que el almacenamiento del navegador esté lleno.')
      return false
    }
  }

  function deleteSavedCard(card: SavedCard) {
    if (!window.confirm(`¿Eliminar la carta "${card.name}" de este navegador?`)) return
    const nextCards = savedCards.filter(saved => saved.savedKey !== card.savedKey)
    if (persistSavedCards(nextCards)) setEditorNotice('Carta eliminada.')
  }

  function startDuel(index = stage) {
    if (!activeDeckCards.some(card => card.cardType !== 'fusion')) {
      setDeckNotice('Tu mazo principal está vacío. Agrega cartas antes de iniciar un duelo.')
      navigateTo('deck')
      return
    }
    setDrawAnimation(null)
    setStage(index)
    resultProcessed.current = false
    setPlayerLp(8000)
    setEnemyLp(8000)
    setTurn('player')
    setPhase('Preparación')
    const deck = makeDeck(1, activeDeckCards.filter(card => card.cardType !== 'fusion'))
    setPlayerFusion(makeDeck(3, activeDeckCards.filter(card => card.cardType === 'fusion').slice(0, 10)))
    setFusionView(false); setFusionChoice(false); setFusionInspect(null)
    setPlayerDeck(deck.slice(5))
    setPlayerBanished([])
    setEnemyBanished([])
    setPlayerHand(deck.slice(0, 5))
    setDrawAnimation(deck[4] ? { side: 'player', card: deck[4] } : null)
    setPlayerTurnNumber(1)
    timeWizardUsedTurn.current = { player: -1, enemy: -1 }
    setTimeWizardChoice(null)
    setTimeCinema(null); setGraveView(null); setGravePreview(false); setEnemyCinematics([])
    superiorMageDrawUsedTurn.current = -1
    setTotalTurnCount(1)
    const rivalCards = overrides[missions[index].id]?.deck
      ? overrides[missions[index].id].deck!.flatMap(key => { const entry = cardCatalog.find(e => e.key === key); return entry ? [entry.card] : [] })
      : baseCards
    setEnemyFusion(makeDeck(4, rivalCards.filter(card => card.cardType === 'fusion').slice(0, 10)))
    const rivalDeck = makeDeck(2, rivalCards.filter(card => card.cardType !== 'fusion'))
    setEnemyHand(rivalDeck.slice(0, 5))
    setEnemyDeck(rivalDeck.slice(5))
    setEnemyDeck(rivalDeck.slice(5))
    previousDuelFields.current = { player: [], enemy: [] }
    setPlayerField([])
    setEnemyField([])
    setPlayerBackrow([])
    setEnemyBackrow([])
    setPlayerGraveyard([])
    setEnemyGraveyard([])
    setSummonedThisTurn(false)
    setEnemySummonedThisTurn(false)
    setAttackedCardIds([])
    setPendingCardAction(null)
    setLog('Turno de preparación. Invoca a tus guardianes.')
    navigateTo('duel')
  }

  function chooseHandCard(card: DuelCard) {
    if (turn !== 'player' || phase !== 'Preparación') return
    if (!isMonsterType(card.cardType)) {
      if (turn !== 'player' || phase !== 'Preparación') return
      const nameLock = witchNameLocks.current.player
      const nameIsLocked = !!nameLock && nameLock.turnId === totalTurnCount && nameLock.name === normalizeCardSearch(card.name)
      if (nameIsLocked) setLog('No puedes activar cartas o efectos de ' + card.name + ' durante el resto de este turno por el efecto de Bruja del Bosque Negro.')
      const canActivate = !nameIsLocked && canActivateCardEffect(card)
      const actions: CardAction[] = card.cardType === 'trap'
        ? (canActivate ? ['activate', 'set'] : ['set'])
        : (canActivate ? ['activate', 'set'] : ['set'])
      setPendingCardAction({ card, actions, source: 'hand' })
      return
    }
    if (card.cardType === 'fusion') { setLog('Un monstruo de fusión solo puede invocarse mediante un efecto.'); return }
    const normalizedName = normalizeCardSearch(card.name).replace(/\s/g, '')
    if (normalizedName === 'gaiaelcaballeroferozrapido' && playerHand.length !== 1) {
      setLog('Gaia el Caballero Feroz Rápido solo puede ser Invocado de Modo Normal si es la única carta en tu mano.')
      return
    }
    if (normalizedName === 'maliciosodragonblancodeojosazules') {
      const hasBlueEyes = playerDeck.some(item => normalizeCardSearch(item.name).replace(/\s/g, '') === 'dragonblancodeojosazules')
      const hasMalicious = [...playerField, ...enemyField].some(item => normalizeCardSearch(item.name).includes('malicioso'))
      if (!hasBlueEyes) { setLog('No puedes Invocar a Malicioso: no hay un Dragón Blanco de Ojos Azules en tu Deck para desterrar.'); return }
      if (hasMalicious) { setLog('Solo puede haber 1 monstruo «Malicioso/a» en el Campo.'); return }
      if (playerField.length >= 5) { setLog('Tus cinco espacios de monstruos están ocupados.'); return }
      setPendingCardAction({ card, actions: ['special'], source: 'hand' })
      return
    }
    if (normalizedName === 'slifereldragondelcielo') {
      if (playerField.length < 3) { setLog('Slifer requiere Sacrificar 3 monstruos para su Invocación Normal.'); return }
      if (summonedThisTurn) { setLog('Ya invocaste un monstruo este turno.'); return }
      setPendingCardAction({ card, actions: ['attack'], source: 'hand' })
      return
    }
    if (summonedThisTurn) {
      setLog('Ya invocaste un monstruo este turno.')
      return
    }
    if (playerField.length >= 5) {
      setLog('Tus cinco espacios de monstruos están ocupados.')
      return
    }
    setPendingCardAction({ card, actions: ['attack', 'defense'], source: 'hand' })
  }

  // Instant effects resolve before any further player action.
  function startDeckShuffle(side: 'player' | 'enemy', source: string) {
    setShuffleEffect({ side, source })
  }

  function revealEffect(card: DuelCard, resolve: () => void) {
    effectContinuation.current = resolve
    setEffectReveal(card)
  }

  useEffect(() => {
    if (!effectReveal) return
    const timer = window.setTimeout(() => {
      const resolve = effectContinuation.current
      effectContinuation.current = null
      setEffectReveal(null)
      resolve?.()
    }, 4000)
    return () => window.clearTimeout(timer)
  }, [effectReveal])

  useEffect(() => {
    if (!raigekiStrike) return
    const timer = window.setTimeout(() => {
      const ids = raigekiTargets.current
      setEnemyGraveyard(current => [...current, ...enemyField.filter(card => ids.includes(card.boardId))])
      setEnemyField(current => current.filter(card => !ids.includes(card.boardId)))
      setLog(`Raigeki destruyó ${ids.length} monstruo(s) del adversario y fue al cementerio.`)
      setRaigekiStrike(false)
      raigekiTargets.current = []
    }, 3200)
    return () => window.clearTimeout(timer)
  }, [raigekiStrike])

  function requestShuffleFromEffect(card: DuelCard, side: 'player' | 'enemy') {
    if (/baraj(?:a|ar|e|eo|ea|eas|eado|en|amos)?\s+(?:tu|su|el|mi)\s+(?:deck|mazo)/i.test(card.effect)) {
      startDeckShuffle(side, card.name)
    }
  }

  useEffect(() => {
    if (!shuffleEffect) return
    const timer = window.setTimeout(() => {
      const shuffle = (cards: DuelCard[]) => {
        const result = [...cards]
        for (let i = result.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1))
          ;[result[i], result[j]] = [result[j], result[i]]
        }
        return result
      }
      if (shuffleEffect.side === 'player') setPlayerDeck(shuffle)
      else setEnemyDeck(shuffle)
      setLog(shuffleEffect.source + ': el Deck fue barajado.')
      setShuffleEffect(null)
    }, 3200)
    return () => window.clearTimeout(timer)
  }, [shuffleEffect])

  useEffect(() => {
    if (!potDrawAnimation) return
    const timer = window.setTimeout(() => setPotDrawAnimation(null), 3600)
    return () => window.clearTimeout(timer)
  }, [potDrawAnimation])

  function completeSummon(position: 'attack' | 'defense') {
    const pending = pendingCardAction?.card
    const isSlifer = !!pending && normalizeCardSearch(pending.name).replace(/\s/g, '') === 'slifereldragondelcielo'
    if (!pending || pending.cardType === 'fusion' || !isMonsterType(pending.cardType) || turn !== 'player' || phase !== 'Preparación' || summonedThisTurn || (playerField.length >= 5 && !isSlifer)) return
    const pendingName = normalizeCardSearch(pending.name).replace(/\s/g, '')
    if (pendingName === 'gaiaelcaballeroferozrapido' && playerHand.length !== 1) { setLog('Gaia el Caballero Feroz Rápido solo puede ser Invocado de Modo Normal si es la única carta en tu mano.'); return }
    if (pendingName === 'maliciosodragonblancodeojosazules') { setLog('Malicioso Dragón Blanco solo puede ser Invocado de Modo Especial mediante su efecto.'); return }
    if (isSlifer && (position !== 'attack' || playerField.length < 3)) { setLog('Slifer requiere 3 Sacrificios y debe ser Invocado en posición de Ataque.'); return }
    const tributes = isSlifer ? playerField.slice(0, 3) : []
    const remainingField = playerField.filter(monster => !tributes.some(tribute => tribute.boardId === monster.boardId))
    const baseCard = { ...pending, position, faceDown: position === 'defense', positionTurn: playerTurnNumber, summonCannotBeNegated: isSlifer, fieldSlot: Array.from({ length: 5 }, (_, i) => i).find(i => !remainingField.some(c => c.fieldSlot === i)) ?? 0 }
    const card = baseCard
    setPlayerField(current => [...current.filter(monster => !tributes.some(tribute => tribute.boardId === monster.boardId)), card])
    if (tributes.length) setPlayerGraveyard(current => [...current, ...tributes])
    setPlayerHand(current => current.filter(item => item.boardId !== card.boardId))
    setSummonedThisTurn(true)
    setPendingCardAction(null)
    setLog(`${card.name} fue invocado en posición de ${position === 'attack' ? 'ataque, boca arriba' : 'defensa, boca abajo'}.`)
  }

  function setBackrow(card: DuelCard) {
    if (turn !== 'player' || phase !== 'Preparación' || isMonsterType(card.cardType)) return
    if (playerBackrow.length >= 5) {
      setLog('Tus cinco espacios de mágicas y trampas están ocupados.')
      return
    }
    setPlayerBackrow(current => [...current, { ...card, faceDown: true, positionTurn: playerTurnNumber }])
    setPlayerHand(current => current.filter(item => item.boardId !== card.boardId))
    setLog(`${card.name} fue colocada boca abajo en la zona de mágicas y trampas.`)
  }

  function offerFusionEffect(card: DuelCard) {
    if (card.cardType === 'spell' && normalizeCardSearch(card.name).replace(/\s/g, '') === 'polimerizacion') {
      setFusionTarget(null); setFusionMaterials([]); setFusionChoice(true); setFusionInspect(null); setFusionView(true)
    }
  }

  const fusionCandidates = [...playerHand, ...playerField, ...playerBackrow]
  const isAscendedMage = (card: Card) => normalizeCardSearch(card.name) === 'maga luminosa ascendida'
  const isSpiralSpearGaia = (card: DuelCard) => ['gaia el caballero feroz', 'gaia el caballero feroz rapido', 'gaia el campeon dragon'].includes(normalizeCardSearch(card.name))
  const isDragonChampion = (card: DuelCard) => normalizeCardSearch(card.name) === 'gaia el campeon dragon'
  const hasSpiralSpearFor = (side: 'player' | 'enemy') => (side === 'player' ? playerBackrow : enemyBackrow).some(card => normalizeCardSearch(card.name) === 'golpe de lanza en espiral' && !card.faceDown)
  const effectMonsterCount = playerField.concat(enemyField, playerGraveyard, enemyGraveyard).filter(card => card.cardType === 'effect').length
  const activeEquipments = playerBackrow.concat(enemyBackrow).filter(item => item.equippedTo !== undefined && !item.faceDown)
  const effectiveAttack = (card: DuelCard) => {
    const equipmentBonus = activeEquipments.filter(item => item.equippedTo === card.boardId).reduce((sum, item) => sum + (normalizeCardSearch(item.name).replace(/\s/g, '') === 'espadalegendaria' ? 300 : normalizeCardSearch(item.name).replace(/\s/g, '') === 'hojaderayos' ? 800 : 0), 0)
    const waterPenalty = card.element === 'Agua' && activeEquipments.some(item => normalizeCardSearch(item.name).replace(/\s/g, '') === 'hojaderayos') ? 500 : 0
    const sliferHandCount = playerField.some(monster => monster.boardId === card.boardId) ? playerHand.length : enemyHand.length
    const sliferBonus = normalizeCardSearch(card.name) === 'slifer el dragon del cielo' ? sliferHandCount * 1000 : 0
    return Math.max(0, card.atk + sliferBonus + (card.atkModifier ?? 0) + (card.temporaryAtkBonus ?? 0) + equipmentBonus - waterPenalty)
  }
  const effectiveDefense = (card: DuelCard) => card.def + (normalizeCardSearch(card.name) === 'slifer el dragon del cielo' ? (playerField.some(monster => monster.boardId === card.boardId) ? playerHand.length : enemyHand.length) * 1000 : 0) + (card.defModifier ?? 0) + (activeEquipments.some(item => item.equippedTo === card.boardId && normalizeCardSearch(item.name).replace(/\s/g, '') === 'espadalegendaria') ? 300 : 0)
  const arrangeBackrowSlots = (backrow: DuelCard[]) => {
    const slots: (DuelCard | null)[] = Array(5).fill(null)
    const unassigned: DuelCard[] = []
    backrow.forEach(item => {
      if (item.equippedTo !== undefined) {
        const playerTarget = playerField.find(monster => monster.boardId === item.equippedTo)
        const enemyTarget = enemyField.find(monster => monster.boardId === item.equippedTo)
        const targetIndex = playerTarget ? (playerTarget.fieldSlot ?? playerField.indexOf(playerTarget)) : enemyTarget ? (enemyTarget.fieldSlot ?? enemyField.indexOf(enemyTarget)) : -1
        if (targetIndex >= 0 && !slots[targetIndex]) slots[targetIndex] = item
        else unassigned.push(item)
      } else unassigned.push(item)
    })
    unassigned.forEach(item => {
      const freeIndex = slots.findIndex(slot => slot === null)
      if (freeIndex >= 0) slots[freeIndex] = item
    })
    return slots
  }
  const playerBackrowSlots = arrangeBackrowSlots(playerBackrow)
  const enemyBackrowSlots = arrangeBackrowSlots(enemyBackrow)

  const ascendedMageAttack = (card: DuelCard) => effectiveAttack(card) + (isAscendedMage(card) ? effectMonsterCount * 100 : 0)
  const ascendedMageCandidates = [...playerDeck, ...playerFusion].filter(card => ['guerrero', 'lanzador de conjuros'].includes(normalizeCardSearch(card.race || '')))
  function summonByAscendedMage(card: DuelCard) {
    if (!ascendedMagePicker || !selectedFieldCard || !isAscendedMage(selectedFieldCard) || turn !== 'player' || phase !== 'Preparación' || playerField.length >= 5) return
    setAscendedMageChoice(card)
  }
  function confirmAscendedMageSummon(position: 'attack' | 'defense') {
    const card = ascendedMageChoice
    if (!card || !ascendedMagePicker || !selectedFieldCard || !isAscendedMage(selectedFieldCard) || turn !== 'player' || phase !== 'Preparación' || playerField.length >= 5) return
    const fromExtraDeck = playerFusion.some(item => item.boardId === card.boardId)
    const stillAvailable = fromExtraDeck ? playerFusion.some(item => item.boardId === card.boardId) : playerDeck.some(item => item.boardId === card.boardId)
    if (!stillAvailable) { setAscendedMageChoice(null); return }
    setPlayerDeck(current => current.filter(item => item.boardId !== card.boardId))
    setPlayerFusion(current => current.filter(item => item.boardId !== card.boardId))
    setPlayerField(current => [...current, { ...card, position, faceDown: false, positionTurn: playerTurnNumber, fieldSlot: Array.from({ length: 5 }, (_, i) => i).find(i => !current.some(c => c.fieldSlot === i)) ?? 0 }])
    setSpecialSummon(card)
    window.setTimeout(() => setSpecialSummon(current => current?.boardId === card.boardId ? null : current), 3500)
    setAscendedMagePicker(false)
    setAscendedMageChoice(null)
    setSelectedFieldCard(null)
    setLog(`Maga Luminosa-Ascendida invocó especialmente a ${card.name} desde el ${fromExtraDeck ? 'Deck Extra' : 'Deck'} en posición de ${position === 'attack' ? 'ataque' : 'defensa'}, ignorando sus condiciones de Invocación.`)
  }
  function fusionMaterialRequirements(card: DuelCard): string[] {
    return (card.effect || '').split('.')[0].split('+').map(part => part.trim().replace(/^["“”'«»]|["“”'«»]$/g, '')).filter(Boolean)
  }
  function isFusionMaterialEligible(target: DuelCard, material: DuelCard): boolean {
    return fusionMaterialRequirements(target).some(requirement => {
      const attribute = requirement.match(/^1\s+monstruo\s+de\s+(LUZ|OSCURIDAD|FUEGO|AGUA|TIERRA|VIENTO)$/i)
      if (attribute) return isMonsterType(material.cardType) && normalizeCardSearch(material.element) === normalizeCardSearch(attribute[1])
      const requiredCard = CARD_POOL.find(card => normalizeCardSearch(card.name) === normalizeCardSearch(requirement))
      return !!requiredCard && normalizeCardSearch(material.name) === normalizeCardSearch(requiredCard.name) && material.cardType === requiredCard.cardType
    })
  }
  function isValidFusionMaterialSet(target: DuelCard, materials: DuelCard[]): boolean {
    const requirements = fusionMaterialRequirements(target)
    if (!requirements.length || materials.length !== requirements.length) return false
    const remaining = [...materials]
    for (const requirement of requirements) {
      const index = remaining.findIndex(material => isFusionMaterialEligible({ ...target, effect: requirement }, material))
      if (index < 0) return false
      remaining.splice(index, 1)
    }
    return remaining.length === 0
  }
  function hasCompleteFusionMaterials(target: DuelCard): boolean {
    const requirements = fusionMaterialRequirements(target)
    if (!requirements.length) return false
    const available = fusionCandidates.filter(material => isFusionMaterialEligible(target, material))
    if (available.length < requirements.length) return false
    function matchNext(index: number, remaining: DuelCard[]): boolean {
      if (index >= requirements.length) return true
      for (let i = 0; i < remaining.length; i++) {
        if (!isFusionMaterialEligible({ ...target, effect: requirements[index] }, remaining[i])) continue
        if (matchNext(index + 1, [...remaining.slice(0, i), ...remaining.slice(i + 1)])) return true
      }
      return false
    }
    return matchNext(0, available)
  }
  const availableFusionTargets = playerFusion.filter(card => hasCompleteFusionMaterials(card))
  function canActivatePolymerization(): boolean { return availableFusionTargets.length > 0 }
  function canActivateCardEffect(card: DuelCard): boolean {
    const name = normalizeCardSearch(card.name).replace(/\s/g, '')
    if (card.cardType === 'spell' && name === 'polimerizacion') return canActivatePolymerization()
    if (card.cardType === 'spell' && name === 'olladelacodicia') return playerDeck.length >= 2
    if (card.cardType === 'spell' && (name === 'hojaderayos' || name === 'espadalegendaria')) return [...playerField, ...enemyField].some(monster => !monster.faceDown && normalizeCardSearch(monster.race || '') === 'guerrero')
    if (card.cardType === 'spell' && name === 'arremetidaimprudente') return [...playerField, ...enemyField].some(monster => !monster.faceDown)
    return true
  }
  function canActivateBackrowNow(card: DuelCard): boolean {
    if (!canActivateCardEffect(card) || winner) return false
    if (turn === 'player') {
      if (phase !== 'Preparación' && phase !== 'Batalla') return false
    } else if (card.cardType !== 'trap') return false
    if (card.cardType === 'spell' && card.faceDown && (card.positionTurn ?? playerTurnNumber) >= playerTurnNumber) return false
    return true
  }
  function canActivateMonsterEffect(card: DuelCard, side: 'player' | 'enemy'): boolean {
    if (!isMonsterType(card.cardType) || card.faceDown) return false
    const name = normalizeCardSearch(card.name).replace(/\s/g, '')
    if (name === 'magodeltiempo') {
      const onField = (side === 'player' ? playerField : enemyField).some(item => item.boardId === card.boardId && !item.faceDown)
      return onField && turn === side && (side === 'player' ? phase === 'Preparación' : true)
        && timeWizardUsedTurn.current[side] !== totalTurnCount
    }
    if (name === 'magaoscurasuperior') {
      return side === 'player' && playerField.some(item => item.boardId === card.boardId && !item.faceDown)
        && turn === 'player' && phase === 'Preparación'
        && playerDeck.some(item => item.cardType === 'spell')
        && superiorMageDrawUsedTurn.current !== playerTurnNumber
    }
    if (name === 'magaluminosaascendida') {
      return side === 'player' && playerField.some(item => item.boardId === card.boardId && !item.faceDown)
        && turn === 'player' && phase === 'Preparación'
        && playerField.length < 5 && ascendedMageCandidates.length > 0
    }
    return false
  }
  const selectedFusionMaterials = fusionCandidates.filter(c => fusionMaterials.includes(c.boardId))
  const fusionMaterialsValid = !!fusionTarget && isValidFusionMaterialSet(fusionTarget, selectedFusionMaterials)
  function completePolymerization(position: "attack" | "defense") {
    if (!fusionTarget || !fusionMaterialsValid) return
    const materials = selectedFusionMaterials
    if (playerField.filter(c => !fusionMaterials.includes(c.boardId)).length >= 5) return
    setFusionAnimation({ materials, target: fusionTarget })
    const summonedFusion = fusionTarget
    window.setTimeout(() => {
      setSpecialSummon(summonedFusion)
      window.setTimeout(() => setSpecialSummon(current => current?.boardId === summonedFusion.boardId ? null : current), 3500)
    }, 4400)
    setPlayerHand(current => current.filter(c => !fusionMaterials.includes(c.boardId)))
    setPlayerBackrow(current => current.filter(c => !fusionMaterials.includes(c.boardId)))
    setPlayerField(current => { const remaining = current.filter(c => !fusionMaterials.includes(c.boardId)); return [...remaining, { ...fusionTarget, position, faceDown: position === 'defense', positionTurn: playerTurnNumber, fieldSlot: Array.from({ length: 5 }, (_, i) => i).find(i => !remaining.some(c => c.fieldSlot === i)) ?? 0 }] })
    setPlayerGraveyard(current => [...current, ...materials])
    setPlayerFusion(current => current.filter(c => c.boardId !== fusionTarget.boardId))
    setLog('Polimerización invocó por Fusión a ' + fusionTarget.name + '.')
    setFusionView(false); setFusionChoice(false); setFusionInspect(null); setFusionTarget(null); setFusionMaterials([])
  }

  useEffect(() => {
    if (!fusionAnimation) return
    const timer = window.setTimeout(() => setFusionAnimation(null), 4400)
    return () => window.clearTimeout(timer)
  }, [fusionAnimation])

  const isRevealingSwords = (card: Card) => card.cardType === 'spell' && normalizeCardSearch(card.name).replace(/\s/g, '') === 'espadasdelaluzreveladora'
  const isDragonCaptureJar = (card: Card) => normalizeCardSearch(card.name).replace(/\s/g, '') === 'jarradecapturadedragones'
  function activateSwords(card: DuelCard) {
    setPlayerBackrow(current => [...current.filter(c => c.boardId !== card.boardId), { ...card, faceDown: false, turnsRemaining: 3 }])
    if (enemyField.some(c => c.faceDown)) setEnemyField(current => current.map(c => ({ ...c, faceDown: false })))
    setLog('Espadas de la Luz Reveladora permanece en el campo y bloquea los ataques del adversario.')
  }

  useEffect(() => {
    const dragonJarActive = playerBackrow.concat(enemyBackrow).some(item => isDragonCaptureJar(item) && !item.faceDown)
    if (!dragonJarActive) {
      setPlayerField(current => current.some(monster => monster.positionLocked) ? current.map(monster => monster.positionLocked ? { ...monster, positionLocked: false } : monster) : current)
      setEnemyField(current => current.some(monster => monster.positionLocked) ? current.map(monster => monster.positionLocked ? { ...monster, positionLocked: false } : monster) : current)
    }
  }, [playerBackrow, enemyBackrow])

  useEffect(() => {
    const activeIds = new Set(playerField.concat(enemyField).map(monster => monster.boardId))
    const expiredPlayer = playerBackrow.filter(item => item.equippedTo !== undefined && !activeIds.has(item.equippedTo))
    const expiredEnemy = enemyBackrow.filter(item => item.equippedTo !== undefined && !activeIds.has(item.equippedTo))
    if (expiredPlayer.length) {
      setPlayerBackrow(current => current.filter(item => !expiredPlayer.some(expired => expired.boardId === item.boardId)))
      setPlayerGraveyard(current => [...current, ...expiredPlayer])
    }
    if (expiredEnemy.length) {
      setEnemyBackrow(current => current.filter(item => !expiredEnemy.some(expired => expired.boardId === item.boardId)))
      setEnemyGraveyard(current => [...current, ...expiredEnemy])
    }
  }, [playerField, enemyField, playerBackrow, enemyBackrow])

  function resolvePotOfGreed(card: DuelCard) {
    const drawn = playerDeck.slice(0, 2)
    if (drawn.length < 2) { setLog('Olla de la Codicia necesita al menos 2 cartas en tu Deck para activarse.'); return }
    setPlayerDeck(current => current.slice(2))
    setPlayerHand(current => [...current, ...drawn])
    setPotDrawAnimation({ side: 'player', cards: drawn })
    setLog('Olla de la Codicia: robaste 2 cartas.')
  }

  function resolveTimeWizard(card: DuelCard, guess: 'cara' | 'cruz') {
    if (turn !== 'player' || phase !== 'Preparación' || timeWizardUsedTurn.current.player === totalTurnCount || !playerField.some(c => c.boardId === card.boardId && !c.faceDown)) return
    timeWizardUsedTurn.current.player = totalTurnCount
    setTimeWizardChoice(null)
    revealEffect(card, () => {
      const result = Math.random() < 0.5 ? 'cara' : 'cruz'
      const success = guess === result
      const targets = (success ? enemyField : playerField).filter(c => !isAscendedMage(c))
      setTimeCinema({ guess, result, success, targets, side: 'player', stage: 0 })
    })
  }

  useEffect(() => {
    if (!timeCinema) return
    const timer = window.setTimeout(() => {
      if (timeCinema.stage < 2) { setTimeCinema(current => current ? { ...current, stage: current.stage + 1 } : null); return }
      if (timeCinema.side === 'enemy') { setTimeCinema(null); return }
      const { result, success, targets } = timeCinema
      const ids = new Set(targets.map(c => c.boardId))
      setTimeCinema(null)
      if (success) {
        setEnemyField(current => current.filter(c => !ids.has(c.boardId)))
        setEnemyGraveyard(current => [...current, ...targets])
      } else {
        const damage = Math.floor(targets.reduce((sum, c) => sum + (c.faceDown ? c.atk : ascendedMageAttack(c)), 0) / 2)
        setPlayerField(current => current.filter(c => !ids.has(c.boardId)))
        setPlayerGraveyard(current => [...current, ...targets])
        setPlayerLp(current => Math.max(0, current - damage))
        triggerSuperiorMage(targets)
        setLog('Mago del Tiempo: salió ' + result + '. Fallaste; destruiste tus monstruos y recibiste ' + damage + ' de daño.')
        return
      }
      setLog('Mago del Tiempo: salió ' + result + '. Acertaste y destruiste ' + targets.length + ' monstruos del adversario.')
    }, timeCinema.stage === 0 ? 1400 : timeCinema.stage === 1 ? 1200 : 1700)
    return () => window.clearTimeout(timer)
  }, [timeCinema])

  useEffect(() => {
    if (!enemyCinematics.length || timeCinema) return
    const timer = window.setTimeout(() => setEnemyCinematics(current => current.slice(1)), 4000)
    return () => window.clearTimeout(timer)
  }, [enemyCinematics, timeCinema])

  function activateResolvedSpell(card: DuelCard) {
    const name = normalizeCardSearch(card.name).replace(/\s/g, '')
    if (name === 'eliminaciondeguerreros') {
      const destroyedPlayer = playerField.filter(monster => normalizeCardSearch(monster.race || '') === 'guerrero')
      const destroyedEnemy = enemyField.filter(monster => normalizeCardSearch(monster.race || '') === 'guerrero')
      setPlayerField(current => current.filter(monster => normalizeCardSearch(monster.race || '') !== 'guerrero'))
      setEnemyField(current => current.filter(monster => normalizeCardSearch(monster.race || '') !== 'guerrero'))
      setPlayerGraveyard(current => [...current, ...destroyedPlayer])
      setEnemyGraveyard(current => [...current, ...destroyedEnemy])
      triggerSuperiorMage(destroyedPlayer)
      setPlayerBackrow(current => current.filter(item => item.boardId !== card.boardId))
      setPlayerGraveyard(current => [...current, card])
      setLog('Eliminación de Guerreros destruyó todos los monstruos Guerrero en ambos campos.')
      return
    }
    if (name === 'exorcismo') {
      const targets = enemyBackrow.filter(item => item.faceDown)
      if (!targets.length) {
        setPlayerBackrow(current => current.filter(item => item.boardId !== card.boardId))
        setPlayerGraveyard(current => [...current, card])
        setLog('Exorcismo no encontró cartas boca abajo en la zona de Mágicas y Trampas del oponente.')
        return
      }
      setPlayerBackrow(current => current.filter(item => item.boardId !== card.boardId))
      setPlayerGraveyard(current => [...current, card])
      setEffectTargetMode({ card, effect: 'exorcism' })
      setLog('Elige una carta boca abajo de la zona de Mágicas y Trampas del oponente. Si es Mágica, será destruida; si no, permanecerá.')
      return
    }
    if (name === 'olladelacodicia') { resolvePotOfGreed(card); return }
    if (name === 'medicinaroja') {
      setPlayerBackrow(current => current.filter(item => item.boardId !== card.boardId))
      setPlayerGraveyard(current => [...current, card])
      setPlayerLp(value => value + 500)
      setLog('Medicina Roja restauró 500 puntos de vida y fue al cementerio.')
      return
    }
    if (name === 'arremetidaimprudente' || name === 'espadalegendaria' || name === 'hojaderayos') {
      const kind = name === 'arremetidaimprudente' ? 'rush' : name === 'espadalegendaria' ? 'legendary' : 'lightning'
      const candidates = [...playerField, ...enemyField].filter(monster => !monster.faceDown && (kind === 'rush' || normalizeCardSearch(monster.race || '') === 'guerrero'))
      if (!candidates.length) {
        setPlayerBackrow(current => current.filter(item => item.boardId !== card.boardId))
        setPlayerGraveyard(current => [...current, card])
        setLog(card.name + ': no hay un monstruo válido para seleccionar.')
        return
      }
      if (kind === 'rush') {
        setPlayerBackrow(current => current.filter(item => item.boardId !== card.boardId))
        setPlayerGraveyard(current => [...current, card])
      }
      setEffectTargetMode({ card, effect: kind })
      setLog(kind === 'rush' ? 'Selecciona 1 monstruo boca arriba para aumentar su ATQ en 700 hasta el final del turno.' : 'Selecciona 1 monstruo Guerrero boca arriba para equiparle esta carta.')
      return
    }
    setPlayerBackrow(current => current.filter(item => item.boardId !== card.boardId))
    setPlayerGraveyard(current => [...current, card])
    setLog(card.name + ' se activó: ' + card.effect)
  }

  function chooseEffectTarget(target: DuelCard) {
    if (!effectTargetMode) return
    const { card, effect } = effectTargetMode
    if (effect === 'exorcism') {
      const selected = enemyBackrow.find(item => item.boardId === target.boardId && item.faceDown)
      if (!selected) return
      if (selected.cardType === 'spell') {
        setEnemyBackrow(current => current.filter(item => item.boardId !== target.boardId))
        setEnemyGraveyard(current => [...current, { ...selected, faceDown: false }])
        setLog('¡Adivinaste! Exorcismo reveló y destruyó la carta Mágica del oponente.')
      } else {
        setEnemyBackrow(current => current.map(item => item.boardId === target.boardId ? { ...item, faceDown: false } : item))
        setLog('No era una Mágica. Exorcismo reveló la carta, pero no la destruyó.')
      }
      setEffectTargetMode(null)
      return
    }
    if (effect === 'rush') {
      const bonus = (monster: DuelCard) => monster.boardId === target.boardId ? { ...monster, temporaryAtkBonus: (monster.temporaryAtkBonus ?? 0) + 700 } : monster
      setPlayerField(current => current.map(bonus))
      setEnemyField(current => current.map(bonus))
      setLog(target.name + ' gana 700 ATQ hasta el final de este turno.')
    } else {
      setPlayerBackrow(current => [...current.filter(item => item.boardId !== card.boardId), { ...card, faceDown: false, equippedTo: target.boardId }])
      setLog(effect === 'legendary' ? 'Espada Legendaria equipa a ' + target.name + ': gana 300 ATQ y 300 DEF.' : 'Hoja de Rayos equipa a ' + target.name + ': gana 800 ATQ. Los monstruos de AGUA pierden 500 ATQ mientras permanezca equipada.')
    }
    setEffectTargetMode(null)
  }

  function activateCardFromHand(card: DuelCard) {
    if (turn !== 'player' || phase !== 'Preparación') return
    if (card.cardType === 'spell' && normalizeCardSearch(card.name).replace(/\s/g, '') === 'polimerizacion' && !canActivatePolymerization()) { setLog('No puedes activar Polimerización: no tienes completos los materiales de ninguna carta de Fusión en tu mano o en tu campo.'); return }
    setPlayerHand(current => current.filter(item => item.boardId !== card.boardId))
    setPlayerBackrow(current => [...current, { ...card, faceDown: false }])
    revealEffect(card, () => {
      offerFusionEffect(card)
      requestShuffleFromEffect(card, 'player')
      if (isRevealingSwords(card)) {
        activateSwords(card)
      } else if (normalizeCardSearch(card.name) === 'golpe de lanza en espiral') {
        setPlayerBackrow(current => current.map(item => item.boardId === card.boardId ? { ...item, faceDown: false } : item))
        setLog('Golpe de Lanza en Espiral permanece boca arriba y habilita el daño de penetración de tus monstruos Gaia.')
      } else if (card.cardType === 'spell' && card.spellSubtype === 'field') {
        setPlayerBackrow(current => current.map(item => item.boardId === card.boardId ? { ...item, faceDown: false } : item))
        setLog(`${card.name} permanece boca arriba como Mágica de Campo.`)
      } else {
        setPlayerBackrow(current => current.filter(item => item.boardId !== card.boardId))
        setPlayerGraveyard(current => [...current, card])
        if (card.cardType === 'spell' && card.name.trim().toLowerCase() === 'raigeki') {
          const targets = [...enemyField]
          if (targets.length === 0) {
            setLog('Raigeki se activó, pero no había monstruos enemigos en el campo.')
          } else {
            const destroyable = targets.filter(target => !isAscendedMage(target))
            if (destroyable.length) {
              raigekiTargets.current = destroyable.map(target => target.boardId)
              setRaigekiStrike(true)
            } else setLog('Raigeki no pudo destruir a Maga Luminosa-Ascendida.')
          }
        } else if (normalizeCardSearch(card.name).replace(/\s/g, '') === 'olladelacodicia') {
          resolvePotOfGreed(card)
        } else if (normalizeCardSearch(card.name).replace(/\s/g, '') === 'olladelacodicia') {
          resolvePotOfGreed(card)
        } else if (card.name === 'Cupula Solar') {
          setPlayerLp(value => value + 500)
          setLog('Cúpula Solar restauró 500 LP y fue al cementerio.')
        } else {
          activateResolvedSpell(card)
        }
      }
      setPendingCardAction(null)
    })
  }
  function resolvePendingCardAction(action: CardAction) {
    const card = pendingCardAction?.card
    if (!card || !pendingCardAction.actions.includes(action)) return
    if (action === 'special' && normalizeCardSearch(card.name).replace(/\s/g, '') === 'maliciosodragonblancodeojosazules') {
      const target = playerDeck.find(item => normalizeCardSearch(item.name).replace(/\s/g, '') === 'dragonblancodeojosazules')
      const hasMalicious = [...playerField, ...enemyField].some(item => normalizeCardSearch(item.name).includes('malicioso'))
      if (!target || hasMalicious || playerField.length >= 5) {
        setPendingCardAction(null)
        setLog(!target ? 'No hay un Dragón Blanco de Ojos Azules en tu Deck para desterrar.' : hasMalicious ? 'Solo puede haber 1 monstruo «Malicioso/a» en el Campo.' : 'Tus cinco espacios de monstruos están ocupados.')
        return
      }
      const summoned = { ...card, position: 'attack' as const, faceDown: false, specialSummoned: true, positionTurn: playerTurnNumber, fieldSlot: Array.from({ length: 5 }, (_, i) => i).find(i => !playerField.some(c => c.fieldSlot === i)) ?? 0 }
      setPlayerDeck(current => current.filter(item => item.boardId !== target.boardId))
      setPlayerBanished(current => [...current, target])
      setPlayerHand(current => current.filter(item => item.boardId !== card.boardId))
      setPlayerField(current => [...current, summoned])
      setSummonedThisTurn(true)
      setPendingCardAction(null)
      setSpecialSummon(summoned)
      window.setTimeout(() => setSpecialSummon(current => current?.boardId === summoned.boardId ? null : current), 3500)
      setLog('Malicioso Dragón Blanco fue Invocado de Modo Especial desde tu mano. Dragón Blanco de Ojos Azules fue desterrado de tu Deck.')
      return
    }
    if (action === 'attack' || action === 'defense') {
      completeSummon(action)
      return
    }
    setPendingCardAction(null)
    if (action === 'activate') {
      if (pendingCardAction.source === 'backrow') activateBackrow(card, 'player')
      else activateCardFromHand(card)
    } else if (pendingCardAction.source === 'hand') setBackrow(card)
  }

  function activateBackrow(card: DuelCard, owner: 'player' | 'enemy') {
    if (owner !== 'player' || winner) return
    if (card.cardType === 'spell' && normalizeCardSearch(card.name).replace(/\s/g, '') === 'polimerizacion' && !canActivatePolymerization()) { setLog('No puedes activar Polimerización: no tienes completos los materiales de ninguna carta de Fusión en tu mano o en tu campo.'); return }
    if (turn !== 'player' && card.cardType !== 'trap') return
    if (turn === 'player' && phase !== 'Preparación' && phase !== 'Batalla') return
    if (card.cardType === 'spell' && card.faceDown && (card.positionTurn ?? playerTurnNumber) >= playerTurnNumber) {
      setLog('Una Mágica normal colocada boca abajo solo puede activarse a partir de tu siguiente turno.')
      return
    }

    setPlayerBackrow(current => current.map(item => item.boardId === card.boardId ? { ...item, faceDown: false } : item))
    revealEffect(card, () => {
      offerFusionEffect(card)
      requestShuffleFromEffect(card, 'player')
      if (isRevealingSwords(card)) {
        activateSwords(card)
      } else if (normalizeCardSearch(card.name) === 'golpe de lanza en espiral') {
        setPlayerBackrow(current => current.map(item => item.boardId === card.boardId ? { ...item, faceDown: false } : item))
        setLog('Golpe de Lanza en Espiral permanece boca arriba y habilita el daño de penetración de tus monstruos Gaia.')
      } else if (card.cardType === 'spell' && card.spellSubtype === 'field') {
        setPlayerBackrow(current => current.map(item => item.boardId === card.boardId ? { ...item, faceDown: false } : item))
        setLog(`${card.name} permanece boca arriba como Mágica de Campo.`)
      } else if (isDragonCaptureJar(card)) {
        const lockDragons = (field: DuelCard[]) => field.map(monster => normalizeCardSearch(monster.race || '') === 'dragon' && !monster.faceDown ? { ...monster, position: 'defense' as const, faceDown: false, positionLocked: true } : monster)
        setPlayerField(lockDragons)
        setEnemyField(lockDragons)
        setPlayerBackrow(current => current.map(item => item.boardId === card.boardId ? { ...item, faceDown: false } : item))
        setLog('Jarra de Captura de Dragones permanece boca arriba: cambia los Dragones boca arriba a Defensa y bloquea sus cambios de posición.')
      } else {
        setPlayerBackrow(current => current.filter(item => item.boardId !== card.boardId))
        setPlayerGraveyard(current => [...current, card])
        if (card.cardType === 'spell' && card.name.trim().toLowerCase() === 'raigeki') {
          const targets = [...enemyField]
          if (targets.length === 0) {
            setLog('Raigeki se activó, pero no había monstruos enemigos en el campo.')
          } else {
            const destroyable = targets.filter(target => !isAscendedMage(target))
            if (destroyable.length) {
              raigekiTargets.current = destroyable.map(target => target.boardId)
              setRaigekiStrike(true)
            } else setLog('Raigeki no pudo destruir a Maga Luminosa-Ascendida.')
          }
        } else if (normalizeCardSearch(card.name).replace(/\s/g, '') === 'olladelacodicia') {
          resolvePotOfGreed(card)
        } else if (card.name === 'Cupula Solar') {
          setPlayerLp(value => value + 500)
          setLog('Cúpula Solar restauró 500 LP y fue al cementerio.')
        } else if (card.name === 'Tormenta del Norte') {
          setEnemyLp(value => Math.max(0, value - 400))
          setLog('Tormenta del Norte infligió 400 puntos y fue al cementerio.')
        } else {
          activateResolvedSpell(card)
        }
      }
    })
  }
  function triggerSuperiorMage(destroyed: DuelCard[]) {
    if (!destroyed.some(c => normalizeCardSearch(c.race || '').replace(/\s/g, '') === 'lanzadordeconjuros')) return
    const mage = playerHand.find(c => c.name === 'Maga Oscura Superior')
    if (!mage || playerField.length >= 5) return
    setSuperiorChoice(mage)
  }
  function confirmSuperiorSummon(position: 'attack' | 'defense') {
    const mage = superiorChoice
    if (!mage || playerField.length >= 5 || !playerHand.some(c => c.boardId === mage.boardId)) { setSuperiorChoice(null); return }
    const slot = Array.from({ length: 5 }, (_, i) => i).find(i => !playerField.some(c => c.fieldSlot === i)) ?? 0
    setPlayerHand(current => current.filter(c => c.boardId !== mage.boardId))
    setPlayerField(current => [...current, { ...mage, position, faceDown: false, positionTurn: playerTurnNumber, fieldSlot: slot }])
    setSuperiorChoice(null)
    setSpecialSummon(mage)
    window.setTimeout(() => setSpecialSummon(current => current?.boardId === mage.boardId ? null : current), 3500)
    setLog('Maga Oscura Superior fue invocada especialmente por su efecto.')
  }

  function playerAttack(attacker: DuelCard, targetId?: number) {
    if (turn !== 'player' || phase !== 'Batalla' || attacker.position !== 'attack' || attackedCardIds.includes(attacker.boardId)) return
    if (!playerField.some(card => card.boardId === attacker.boardId)) return
    const playerControlsMalicious = playerField.some(card => !card.faceDown && normalizeCardSearch(card.name).includes('malicioso'))
    if (playerControlsMalicious && !normalizeCardSearch(attacker.name).includes('malicioso')) { setLog('Malicioso Dragón Blanco impide que tus otros monstruos declaren ataques.'); return }
    if (enemyBackrow.some(c => isRevealingSwords(c) && !c.faceDown)) { setLog('Espadas de la Luz Reveladora impide declarar ataques.'); return }
    const target = enemyField.find(card => card.boardId === targetId)
    if (enemyField.length > 0 && !target) return
    if (enemyField.length === 0 && targetId !== undefined) return
    setAttackedCardIds(current => [...current, attacker.boardId])
    if (enemyField.length === 0) {
      const damage = ascendedMageAttack(attacker) + (attacker.element === 'Luz' ? 100 : 0)
      setDirectAttack({ card: attacker, damage, id: Date.now(), direct: true })
      setEnemyLp(value => Math.max(0, value - damage))
      setLog(`${attacker.name} infligió ${damage} puntos directos.`)
      return
    }
    const defender = target!
    const attackerPower = ascendedMageAttack(attacker)
    const attack = attacker.element === 'Luz' && defender.element === 'Oscuridad' ? attackerPower + 300 : attackerPower
    const defenderPosition = defender.position ?? 'attack'
    const defense = defenderPosition === 'attack' ? ascendedMageAttack(defender) : effectiveDefense(defender)
    const spiralPiercing = hasSpiralSpearFor('player') && isSpiralSpearGaia(attacker) && defenderPosition === 'defense'
    if (attack > defense) {
      triggerSuperiorMage([defender])
      setEnemyField(current => current.filter(card => card.boardId !== defender.boardId))
      setEnemyGraveyard(current => [...current, defender])
      if (defenderPosition === 'attack') setEnemyLp(value => Math.max(0, value - (attack - defense)))
      else if (spiralPiercing) {
        const damage = attack - defense
        setEnemyLp(value => Math.max(0, value - damage))
        setDirectAttack({ card: attacker, damage, id: Date.now(), direct: false })
        if (isDragonChampion(attacker)) drawSpiralSpearCards('player')
      }
      setLog(spiralPiercing && defenderPosition === 'defense' ? attacker.name + ' destruyó a ' + defender.name + ' e infligió ' + (attack - defense) + ' puntos de daño de penetración.' : attacker.name + ' destruyó a ' + defender.name + '.')
    } else if (attack < defense && defenderPosition === 'attack') {
      triggerSuperiorMage([attacker])
      setPlayerField(current => current.filter(card => card.boardId !== attacker.boardId))
      setPlayerGraveyard(current => [...current, attacker])
      setPlayerLp(value => Math.max(0, value - (defense - attack)))
      setLog(`${attacker.name} fue destruido por ${defender.name}.`)
    } else if (attack < defense && defenderPosition === 'defense') {
      const damage = defense - attack
      setPlayerLp(value => Math.max(0, value - damage))
      setLog(`${attacker.name} no pudo superar la defensa de ${defender.name}. Pierdes ${damage} puntos de vida.`)
    } else if (attack === defense && defenderPosition === 'attack') {
      triggerSuperiorMage([attacker, defender])
      setPlayerField(current => current.filter(card => card.boardId !== attacker.boardId))
      setEnemyField(current => current.filter(card => card.boardId !== defender.boardId))
      setPlayerGraveyard(current => [...current, attacker])
      setEnemyGraveyard(current => [...current, defender])
      setLog(`Ambos monstruos fueron destruidos en el combate.`)
    } else {
      setLog(`${defender.name} resistió el ataque sin ser destruido.`)
    }
  }

  function drawSpiralSpearCards(side: 'player' | 'enemy') {
    if (side === 'player') {
      const drawn = playerDeck.slice(0, 2)
      if (!drawn.length) { setLog('Golpe de Lanza en Espiral no pudo robar: tu Deck está vacío.'); return }
      setPlayerDeck(current => current.slice(drawn.length))
      setPlayerHand(current => [...current, ...drawn])
      setPotDrawAnimation({ side: 'player', cards: drawn })
      setSpiralDiscardChoice({ side, drawn })
      setLog('Gaia el Campeón Dragón infligió daño de penetración. Roba ' + drawn.length + ' carta(s) y descarta 1 carta de tu mano.')
    } else {
      const drawn = enemyDeck.slice(0, 2)
      if (!drawn.length) return
      const resultingHand = [...enemyHand, ...drawn]
      const discard = [...resultingHand].sort((a, b) => a.atk - b.atk || a.def - b.def)[0]
      setEnemyDeck(current => current.slice(drawn.length))
      setEnemyHand(resultingHand.filter(card => card.boardId !== discard.boardId))
      setEnemyGraveyard(current => [...current, discard])
      setPotDrawAnimation({ side: 'enemy', cards: drawn })
      setLog('Gaia el Campeón Dragón del adversario infligió daño de penetración: robó ' + drawn.length + ' y descartó 1 carta.')
    }
  }

  function chooseSpiralDiscard(card: DuelCard) {
    if (!spiralDiscardChoice || spiralDiscardChoice.side !== 'player') return
    const selected = playerHand.find(item => item.boardId === card.boardId)
    if (!selected) return
    setPlayerHand(current => current.filter(item => item.boardId !== selected.boardId))
    setPlayerGraveyard(current => [...current, selected])
    setSpiralDiscardChoice(null)
    setLog('Descartaste ' + selected.name + ' por el efecto de Golpe de Lanza en Espiral.')
  }

  function attackSelectedFieldCard() {
    if (!selectedFieldCard) return
    if (enemyField.length === 0) {
      playerAttack(selectedFieldCard)
    } else {
      setAttackTargeting(selectedFieldCard)
      setLog('Selecciona en el campo al monstruo rival que deseas atacar.')
    }
    setSelectedFieldCard(null)
  }

  function selectAttackTarget(target: DuelCard) {
    if (!attackTargeting) return
    playerAttack(attackTargeting, target.boardId)
    setAttackTargeting(null)
  }

  function endTurn() {
    if (turn !== 'player' || winner) return
    // End Phase: count only turns of the opponent of each active Swords.
    const expiredEnemy = enemyBackrow.filter(c => isRevealingSwords(c) && !c.faceDown && (c.turnsRemaining ?? 3) <= 1)
    setEnemyBackrow(current => current.filter(c => !expiredEnemy.some(e => e.boardId === c.boardId)).map(c => isRevealingSwords(c) && !c.faceDown ? { ...c, turnsRemaining: (c.turnsRemaining ?? 3) - 1 } : c))
    if (expiredEnemy.length) setEnemyGraveyard(current => [...current, ...expiredEnemy])
    setPlayerField(current => current.map(card => card.temporaryAtkBonus ? { ...card, temporaryAtkBonus: 0 } : card))
    setEnemyField(current => current.map(card => card.temporaryAtkBonus ? { ...card, temporaryAtkBonus: 0 } : card))
    setTurn('enemy')
    if (enemyDeck.length) {
      setDrawAnimation({ side: 'enemy' })
    }
    setPhase('Preparación')
    setTotalTurnCount(current => current + 1)
    setEnemySummonedThisTurn(false)
    setAttackedCardIds([])
  }

  useEffect(() => {
    if (turn !== 'enemy' || winner || shuffleEffect || effectReveal || raigekiStrike) return
    const timer = window.setTimeout(() => {
      const activatedCards: DuelCard[] = []
      const nextEnemyHand = [...enemyHand, ...enemyDeck.slice(0, 1)]
      const nextEnemyDeck = [...enemyDeck.slice(1)]
      setEnemyDeck(current => current.slice(1))
      const nextEnemyField = [...enemyField]
      const nextEnemyBackrow = [...enemyBackrow]
      const nextEnemyGraveyard = [...enemyGraveyard]
      const nextPlayerField = [...playerField]
      const nextPlayerGraveyard = [...playerGraveyard]
      // Evaluate the board before choosing a summon and combat targets.
      const power = (card: DuelCard) => Math.max(card.atk, card.def)
      const threat = (card: DuelCard) => card.faceDown ? 1500 : card.position === 'defense' ? effectiveDefense(card) : ascendedMageAttack(card)
      const strongest = Math.max(0, ...nextPlayerField.map(threat))
      const candidates = nextEnemyHand.filter(card => isMonsterType(card.cardType) && card.cardType !== 'fusion' && normalizeCardSearch(card.name).replace(/\s/g, '') !== 'maliciosodragonblancodeojosazules' && (normalizeCardSearch(card.name).replace(/\s/g, '') !== 'slifereldragondelcielo' || nextEnemyField.length >= 3) && (normalizeCardSearch(card.name).replace(/\s/g, '') !== 'gaiaelcaballeroferozrapido' || nextEnemyHand.length === 1))
      const summonScore = (card: DuelCard) => {
        const attack = card.atk > strongest ? card.atk + 1000 : card.atk
        const defense = card.def >= strongest ? card.def + 250 : card.def
        return Math.max(attack, defense) + power(card) * 0.05
      }
      const summoned = !enemySummonedThisTurn && (nextEnemyField.length < 5 || candidates.some(card => normalizeCardSearch(card.name).replace(/\s/g, '') === 'slifereldragondelcielo'))
        ? candidates.sort((a, b) => summonScore(b) - summonScore(a))[0] : undefined
      if (summoned) {
        const isEnemySlifer = normalizeCardSearch(summoned.name).replace(/\s/g, '') === 'slifereldragondelcielo'
        if (isEnemySlifer) {
          const tributes = nextEnemyField.splice(0, 3)
          nextEnemyGraveyard.push(...tributes)
        }
        const defend = !isEnemySlifer && nextPlayerField.length > 0 && summoned.atk <= strongest && summoned.def > summoned.atk
        const enemySummonPosition = isEnemySlifer ? 'attack' : defend ? 'defense' : 'attack'
        nextEnemyField.push({ ...summoned, position: enemySummonPosition, faceDown: defend, summonCannotBeNegated: isEnemySlifer, fieldSlot: Array.from({ length: 5 }, (_, i) => i).find(i => !nextEnemyField.some(c => c.fieldSlot === i)) ?? 0 })
        nextEnemyHand.splice(nextEnemyHand.findIndex(card => card.boardId === summoned.boardId), 1)
      }

      // Malicioso's effect is a Special Summon, not the rival's Normal Summon.
      const enemyMaliciousInHand = nextEnemyHand.find(card => normalizeCardSearch(card.name).replace(/\s/g, '') === 'maliciosodragonblancodeojosazules')
      const enemyBlueEyesIndex = nextEnemyDeck.findIndex(card => normalizeCardSearch(card.name).replace(/\s/g, '') === 'dragonblancodeojosazules')
      const anyMaliciousOnField = [...nextEnemyField, ...nextPlayerField].some(card => normalizeCardSearch(card.name).includes('malicioso'))
      if (enemyMaliciousInHand && enemyBlueEyesIndex >= 0 && !anyMaliciousOnField && nextEnemyField.length < 5) {
        const banishedBlueEyes = nextEnemyDeck.splice(enemyBlueEyesIndex, 1)[0]
        const enemySpecial = { ...enemyMaliciousInHand, position: 'attack' as const, faceDown: false, specialSummoned: true, fieldSlot: Array.from({ length: 5 }, (_, i) => i).find(i => !nextEnemyField.some(c => c.fieldSlot === i)) ?? 0 }
        nextEnemyField.push(enemySpecial)
        nextEnemyHand.splice(nextEnemyHand.findIndex(card => card.boardId === enemyMaliciousInHand.boardId), 1)
        setEnemyBanished(current => [...current, banishedBlueEyes])
        setLog('El adversario Invocó especialmente a Malicioso Dragón Blanco y desterró Dragón Blanco de Ojos Azules de su Deck.')
      }

      // Use Raigeki when it can remove opposing monsters.
      const enemyNameLock = witchNameLocks.current.enemy
      const raigeki = [...nextEnemyHand, ...nextEnemyBackrow].find(card =>
        card.cardType === 'spell' && card.name.trim().toLowerCase() === 'raigeki' && nextPlayerField.length > 0 && !(enemyNameLock && enemyNameLock.turnId === totalTurnCount && enemyNameLock.name === normalizeCardSearch(card.name)))
      if (raigeki) {
        activatedCards.push(raigeki)
        const handIndex = nextEnemyHand.findIndex(card => card.boardId === raigeki.boardId)
        if (handIndex >= 0) nextEnemyHand.splice(handIndex, 1)
        else nextEnemyBackrow.splice(nextEnemyBackrow.findIndex(card => card.boardId === raigeki.boardId), 1)
        nextEnemyGraveyard.push(raigeki)
        const destroyed = nextPlayerField.filter(card => !isAscendedMage(card))
        nextPlayerGraveyard.push(...destroyed)
        for (let i = nextPlayerField.length - 1; i >= 0; i--) if (!isAscendedMage(nextPlayerField[i])) nextPlayerField.splice(i, 1)
        setLog(destroyed.length ? 'Raigeki del adversario destruyó tus monstruos.' : 'Raigeki no pudo destruir a Maga Luminosa-Ascendida.')
      }
      // The rival can activate the same continuous spell from hand or a set card.
      const swords = [...nextEnemyHand, ...nextEnemyBackrow].find(c => isRevealingSwords(c) && !(enemyNameLock && enemyNameLock.turnId === totalTurnCount && enemyNameLock.name === normalizeCardSearch(c.name)) && !(!c.faceDown && nextEnemyBackrow.some(b => b.boardId === c.boardId)) && (nextEnemyBackrow.some(b => b.boardId === c.boardId) || nextEnemyBackrow.length < 5))
      if (swords) {
        activatedCards.push(swords)
        const handIndex = nextEnemyHand.findIndex(c => c.boardId === swords.boardId)
        if (handIndex >= 0) nextEnemyHand.splice(handIndex, 1)
        const backIndex = nextEnemyBackrow.findIndex(c => c.boardId === swords.boardId)
        if (backIndex >= 0) nextEnemyBackrow.splice(backIndex, 1)
        nextEnemyBackrow.push({ ...swords, faceDown: false, turnsRemaining: 3 })
        if (nextPlayerField.some(c => c.faceDown)) {
          for (let i = 0; i < nextPlayerField.length; i++) nextPlayerField[i] = { ...nextPlayerField[i], faceDown: false }
        }
        setLog('El adversario activó Espadas de la Luz Reveladora.')
      }
      const enemySpiral = [...nextEnemyHand, ...nextEnemyBackrow].find(card => normalizeCardSearch(card.name) === 'golpe de lanza en espiral' && card.faceDown)
      if (enemySpiral && !nextEnemyBackrow.some(card => normalizeCardSearch(card.name) === 'golpe de lanza en espiral' && !card.faceDown)) {
        activatedCards.push(enemySpiral)
        nextEnemyHand.splice(nextEnemyHand.findIndex(card => card.boardId === enemySpiral.boardId), 1)
        nextEnemyBackrow.splice(nextEnemyBackrow.findIndex(card => card.boardId === enemySpiral.boardId), 1)
        nextEnemyBackrow.push({ ...enemySpiral, faceDown: false })
        setLog('El adversario activó Golpe de Lanza en Espiral.')
      }
      const backrowCard = nextEnemyHand.find(card => !isMonsterType(card.cardType))
      if (backrowCard && nextEnemyBackrow.length < 5) {
        nextEnemyBackrow.push({ ...backrowCard, faceDown: backrowCard.cardType === 'spell' && backrowCard.spellSubtype === 'field' ? false : true })
        nextEnemyHand.splice(nextEnemyHand.findIndex(card => card.boardId === backrowCard.boardId), 1)
      }

      let remainingPlayerLp = playerLp
      let remainingEnemyDamage = 0
      const enemyTimeWizard = nextEnemyField.find(c => !c.faceDown && normalizeCardSearch(c.name).replace(/\s/g, '') === 'magodeltiempo')
      const enemyTimeLock = witchNameLocks.current.enemy
      if (enemyTimeWizard && timeWizardUsedTurn.current.enemy !== totalTurnCount && !(enemyTimeLock && enemyTimeLock.turnId === totalTurnCount && enemyTimeLock.name === normalizeCardSearch(enemyTimeWizard.name))) {
        timeWizardUsedTurn.current.enemy = totalTurnCount
        const guess = Math.random() < 0.5 ? 'cara' : 'cruz'
        const result = Math.random() < 0.5 ? 'cara' : 'cruz'
        const success = guess === result
        const field = success ? nextPlayerField : nextEnemyField
        const grave = success ? nextPlayerGraveyard : nextEnemyGraveyard
        const destroyed = field.filter(c => !isAscendedMage(c))
        setTimeCinema({ guess, result, success, targets: destroyed, side: 'enemy', stage: 0 })
        if (!success) remainingEnemyDamage += Math.floor(destroyed.reduce((sum, c) => sum + (c.faceDown ? c.atk : ascendedMageAttack(c)), 0) / 2)
        grave.push(...destroyed)
        for (let i = field.length - 1; i >= 0; i--) if (!isAscendedMage(field[i])) field.splice(i, 1)
        setLog('El adversario activó Mago del Tiempo: salió ' + result + ' y ' + (success ? 'acertó.' : 'falló.'))
      }
      const enemyControlsMalicious = nextEnemyField.some(card => !card.faceDown && normalizeCardSearch(card.name).includes('malicioso'))
      const attackers = nextEnemyField.filter(card => card.position !== 'defense' && !card.faceDown && (!enemyControlsMalicious || normalizeCardSearch(card.name).includes('malicioso')) && !playerBackrow.some(c => isRevealingSwords(c) && !c.faceDown))
        .sort((a, b) => ascendedMageAttack(b) - ascendedMageAttack(a))
      for (const attacker of attackers) {
        if (remainingPlayerLp <= 0) break
        if (!nextPlayerField.length) {
          const damage = ascendedMageAttack(attacker)
          remainingPlayerLp = Math.max(0, remainingPlayerLp - damage)
          setLog(`${rivals[stage].enemy} atacó directamente con ${attacker.name} por ${damage}.`)
          continue
        }
        // Hidden cards are evaluated with an estimate, not their concealed stats.
        const targets = nextPlayerField.map((card, index) => {
          const defense = threat(card)
          const score = card.faceDown ? (attacker.atk >= 1500 ? 100 : -1000)
            : attacker.atk > defense ? 10000 + defense + (card.position === 'attack' ? attacker.atk - defense : 0)
            : attacker.atk === defense && card.position === 'attack' ? 5000
            : card.position === 'defense' ? -100 : -10000
          return { card, index, score }
        }).sort((a, b) => b.score - a.score)
        const best = targets[0]
        if (!best || best.score < 0) continue
        const defender = best.card
        const defense = defender.position === 'defense' ? effectiveDefense(defender) : ascendedMageAttack(defender)
        const enemySpiralPiercing = nextEnemyBackrow.some(card => normalizeCardSearch(card.name) === 'golpe de lanza en espiral' && !card.faceDown) && isSpiralSpearGaia(attacker) && defender.position === 'defense'
        const removeAttacker = () => {
          const i = nextEnemyField.findIndex(card => card.boardId === attacker.boardId)
          if (i >= 0) nextEnemyField.splice(i, 1)
          nextEnemyGraveyard.push(attacker)
        }
        if (ascendedMageAttack(attacker) > defense) {
          nextPlayerField.splice(best.index, 1)
          nextPlayerGraveyard.push(defender)
          if (defender.position !== 'defense') {
            const damage = ascendedMageAttack(attacker) - defense
            remainingPlayerLp = Math.max(0, remainingPlayerLp - damage)
            setDirectAttack({ card: attacker, damage, id: Date.now(), direct: false })
          } else if (enemySpiralPiercing) {
            const damage = ascendedMageAttack(attacker) - defense
            remainingPlayerLp = Math.max(0, remainingPlayerLp - damage)
            setDirectAttack({ card: attacker, damage, id: Date.now(), direct: false })
            if (isDragonChampion(attacker)) {
              const drawn = nextEnemyDeck.splice(0, 2)
              if (drawn.length) {
                const resultingHand = [...nextEnemyHand, ...drawn]
                const discard = [...resultingHand].sort((a, b) => a.atk - b.atk || a.def - b.def)[0]
                nextEnemyHand.splice(0, nextEnemyHand.length, ...resultingHand.filter(card => card.boardId !== discard.boardId))
                nextEnemyGraveyard.push(discard)
                setPotDrawAnimation({ side: 'enemy', cards: drawn })
              }
            }
          }
          setLog(enemySpiralPiercing && defender.position === 'defense' ? attacker.name + ' destruyó a ' + defender.name + ' e infligió daño de penetración.' : attacker.name + ' destruyó a ' + defender.name + '.')
        } else if (defender.position !== 'defense') {
          if (ascendedMageAttack(attacker) === defense) {
            nextPlayerField.splice(best.index, 1)
            nextPlayerGraveyard.push(defender)
            removeAttacker()
          } else {
            removeAttacker()
            remainingEnemyDamage += defense - ascendedMageAttack(attacker)
            setDirectAttack({ card: attacker, damage: defense - attacker.atk, id: Date.now(), direct: false })
          }
        } else if (effectiveDefense(defender) > ascendedMageAttack(attacker)) {
          const damage = effectiveDefense(defender) - ascendedMageAttack(attacker)
          remainingPlayerLp = Math.max(0, remainingPlayerLp - damage)
          setDirectAttack({ card: attacker, damage, id: Date.now(), direct: false })
          setLog(`${attacker.name} chocó contra la defensa de ${defender.name}. ${rivals[stage].enemy} pierde ${damage} puntos de vida.`)
        }
      }
      const expiredSwords = playerBackrow.filter(c => isRevealingSwords(c) && !c.faceDown && (c.turnsRemaining ?? 3) <= 1)
      setPlayerBackrow(current => current.filter(c => !expiredSwords.some(e => e.boardId === c.boardId)).map(c => isRevealingSwords(c) && !c.faceDown ? { ...c, turnsRemaining: (c.turnsRemaining ?? 3) - 1 } : c))
      nextPlayerGraveyard.push(...expiredSwords)
      if (activatedCards.length) setEnemyCinematics(activatedCards)
      setEnemyHand(nextEnemyHand)
      setEnemyDeck(nextEnemyDeck)
      setEnemyField(nextEnemyField)
      setEnemyBackrow(nextEnemyBackrow)
      setEnemyGraveyard(nextEnemyGraveyard)
      setPlayerField(nextPlayerField)
      setPlayerGraveyard(nextPlayerGraveyard)
      setPlayerLp(remainingPlayerLp)
      if (remainingEnemyDamage > 0) setEnemyLp(value => Math.max(0, value - remainingEnemyDamage))
      setTurn('player')
      setPhase('Preparación')
      setPlayerTurnNumber(current => current + 1)
      setSummonedThisTurn(false)
      setEnemySummonedThisTurn(true)
      setAttackedCardIds([])
      if (playerDeck.length) {
        const next = playerDeck[0]
        setPlayerDeck(current => current.slice(1))
        setPlayerHand(hand => [...hand, next])
        setDrawAnimation({ side: 'player', card: next })
      }
      setTotalTurnCount(current => current + 1)
      if (attackers.length === 0) setLog(`${rivals[stage].enemy} pasó sin atacar.`)
    }, 4200)
    return () => window.clearTimeout(timer)
  }, [turn, winner, shuffleEffect, effectReveal, raigekiStrike, playerDeck, enemyHand, enemyDeck, enemyField, enemyBackrow, enemyGraveyard, playerField, playerBackrow, playerGraveyard, playerLp, enemySummonedThisTurn, stage])

  useEffect(() => {
    if (!drawAnimation) return
    const el = document.querySelector<HTMLElement>('.draw-animation')
    const deck = document.querySelector<HTMLElement>(drawAnimation.side === 'player' ? '.player-sidebar .duel-deck-stack .card' : '.enemy-deck-stack .card')
    const hand = document.querySelector<HTMLElement>(drawAnimation.side === 'player' ? '.hand-panel .hand > .card:last-child' : '.enemy-hand > .incoming-enemy-card')
    let animation: Animation | undefined
    if (el && deck && hand) {
      const a = deck.getBoundingClientRect(), b = hand.getBoundingClientRect()
      el.style.left = a.left + 'px'
      el.style.top = a.top + 'px'
      el.style.width = b.width + 'px'
      el.style.height = b.height + 'px'
      animation = el.animate([
        { transform: `translate(${a.left - a.left}px,${a.top - a.top}px) scale(${a.width / b.width})`, opacity: 1 },
        { transform: `translate(${(b.left - a.left) * .2}px,${(b.top - a.top) * .2}px) scale(1)`, opacity: 1, offset: .25 },
        { transform: `translate(${b.left - a.left}px,${b.top - a.top}px) scale(1)`, opacity: 1 }
      ], { duration: 1000, easing: 'ease-in-out', fill: 'both' })
    }
    const timer = window.setTimeout(() => setDrawAnimation(null), 1000)
    return () => { window.clearTimeout(timer); animation?.cancel() }
  }, [drawAnimation])

  useEffect(() => {
    if (!winner || resultProcessed.current) return
    resultProcessed.current = true
    if (winner === 'player') {
      const nextProgress = Math.max(progress, stage + 1)
      const earned = rivals[stage].reward
      setProgress(nextProgress)
      gameStorage.setItem('shadow-progress', String(nextProgress))
      if (cloudStatus === 'ready') {
        void awardCloudCoins(earned).then(balance => {
          setCoins(balance)
          gameStorage.setItem('shadow-coins', String(balance))
        }).catch(error => {
          console.error('No se pudo guardar la recompensa en la nube.', error)
          setCloudError(error instanceof Error ? error.message : 'No se pudo guardar la recompensa.')
        })
      } else {
        setCoins(value => value + earned)
        gameStorage.setItem('shadow-coins', String(coins + earned))
      }
      if (!defeatedRivals.includes(stage)) {
        const nextDefeated = [...defeatedRivals, stage]
        setDefeatedRivals(nextDefeated)
        try {
          gameStorage.setItem(DEFEATED_STORAGE_KEY, JSON.stringify(nextDefeated))
        } catch (error) {
          console.error('No se pudo guardar la lista de duelistas derrotados.', error)
        }
      }
      setLog(`Victoria. Ganaste ${earned} monedas.`)
    } else {
      setLog('Has sido derrotado. Cambia tu estrategia e intenta de nuevo.')
    }
  }, [winner, progress, stage, coins, defeatedRivals, cloudStatus])

  return (
    <main className="app-shell">
      <header className="topbar">
        <button className="brand" onClick={() => { setScreenHistory([]); setScreen('menu') }} type="button">
          <span className="brand-mark">✦</span>
          <span><b>SHADOW</b><i>DUEL REALMS</i></span>
        </button>
        {screen !== 'duel' && <div className="wallet"><span>{playerTestMode ? 'PRUEBA · MONEDAS' : 'MONEDAS'}</span><b>{coins.toLocaleString()}</b></div>}
        {screen !== 'duel' && <button className="profile" type="button" aria-label="Abrir perfil" onClick={() => { setProfileOpen(true); setAdminOpen(false); setAdminDraft(null) }}>{playerIdentity.image ? <img src={playerIdentity.image} alt="Duelista" style={{width:"100%",height:"100%",objectFit:"cover",borderRadius:"50%"}} /> : (playerIdentity.name.trim().charAt(0).toUpperCase() || "P")}</button>}
      </header>

      {profileOpen && <div className="card-lightbox" onClick={e => { if (e.target === e.currentTarget) setProfileOpen(false) }}>
        <section className={`card-lightbox-content admin-profile ${adminOpen ? "admin-fullscreen" : ""}`} role="dialog" aria-modal="true" aria-label="Perfil del jugador">
          <div className="card-lightbox-heading"><div><p className="eyebrow">JUGADOR</p><h2>Mi perfil</h2></div>
            <button className="card-lightbox-close" type="button" onClick={() => setProfileOpen(false)} aria-label="Cerrar perfil">×</button></div>
          {playerIdentity.name && <h3>{playerIdentity.name}</h3>}
          {playerIdentity.title && <p>{playerIdentity.title}</p>}
          <p>Monedas: ◈ {coins.toLocaleString()}</p><p>Duelistas derrotados: {defeatedRivals.length}/{rivals.length}</p>
          <p>Cartas en el deck: {activeDeckKeys.length}</p>
          {!playerTestMode && <form className="admin-panel" onSubmit={async event => {
            event.preventDefault()
            setPlayerAccessBusy(true)
            setPlayerAccessNotice('')
            try {
              if (playerAccessMode === 'register') await registerGamePlayer(playerAccessName, playerAccessEmail, playerAccessPassword)
              else await signInGamePlayer(playerAccessEmail, playerAccessPassword)
              window.location.reload()
            } catch (error) {
              setPlayerAccessNotice(error instanceof Error ? error.message : 'No se pudo completar el acceso.')
            } finally { setPlayerAccessBusy(false) }
          }}>
            <p className="eyebrow">CUENTA DE JUGADOR</p>
            <div className="admin-actions">
              <button type="button" onClick={() => { setPlayerAccessMode('login'); setPlayerAccessNotice('') }}>INICIAR SESIÓN</button>
              <button type="button" onClick={() => { setPlayerAccessMode('register'); setPlayerAccessNotice('') }}>CREAR CUENTA</button>
            </div>
            {playerAccessMode === 'register' && <label>Nombre de jugador<input value={playerAccessName} onChange={event => setPlayerAccessName(event.target.value)} minLength={3} maxLength={24} autoComplete="nickname" required /></label>}
            <label>Correo electrónico<input type="email" value={playerAccessEmail} onChange={event => setPlayerAccessEmail(event.target.value)} autoComplete="email" required /></label>
            <label>Contraseña<input type="password" value={playerAccessPassword} onChange={event => setPlayerAccessPassword(event.target.value)} minLength={8} autoComplete={playerAccessMode === 'register' ? 'new-password' : 'current-password'} required /></label>
            <button className="primary-button" type="submit" disabled={playerAccessBusy}>{playerAccessBusy ? 'PROCESANDO…' : playerAccessMode === 'register' ? 'REGISTRARME' : 'ENTRAR A MI CUENTA'}</button>
            {playerAccessNotice && <p role="status">{playerAccessNotice}</p>}
            {cloudStatus === 'ready' && cloudUserId && <button type="button" onClick={() => { signOutGamePlayer(); window.location.reload() }}>CERRAR SESIÓN</button>}
          </form>}
          {!playerTestMode && <button className="secondary-button profile-admin-action" type="button" onClick={() => { setAdminOpen(!adminOpen); setAdminDraft(null); setAdminLoginNotice('') }}>ADMINISTRACIÓN</button>}
          {!playerTestMode && <button className="secondary-button profile-admin-action" type="button" onClick={() => switchPlayerTest(true)}>PROBAR COMO JUGADOR</button>}
          {playerTestMode && <button className="secondary-button" type="button" onClick={() => switchPlayerTest(false)}>SALIR DE MODO JUGADOR</button>}
          {!playerTestMode && adminOpen && !adminAuthenticated && <form className="admin-panel" onSubmit={async event => { event.preventDefault(); setAdminLoginBusy(true); setAdminLoginNotice(''); try { await signInGameAdministrator(adminEmail.trim(), adminPassword); setAdminAuthenticated(true); setAdminPassword(''); setAdminLoginNotice('Acceso de administrador confirmado.') } catch (error) { setAdminLoginNotice(error instanceof Error ? error.message : 'No se pudo iniciar sesión.') } finally { setAdminLoginBusy(false) } }}><p className="eyebrow">ACCESO DE ADMINISTRADOR</p><label>Correo electrónico<input type="email" autoComplete="username" value={adminEmail} onChange={event => setAdminEmail(event.target.value)} required /></label><label>Contraseña<input type="password" autoComplete="current-password" value={adminPassword} onChange={event => setAdminPassword(event.target.value)} required /></label><button className="primary-button" type="submit" disabled={adminLoginBusy}>{adminLoginBusy ? 'VERIFICANDO…' : 'INICIAR SESIÓN'}</button>{adminLoginNotice && <p role="status">{adminLoginNotice}</p>}</form>}
          {!playerTestMode && adminOpen && adminAuthenticated && <div className="admin-panel">
            {adminSection === "home" && <>
            <p className="eyebrow">PANEL DE ADMINISTRACIÓN LOCAL</p>
            <button className="secondary-button profile-admin-menu-action" type="button" onClick={() => { setHeroDrafts(readHeroes()); setHeroIndex(0); setIdentityNotice(''); setEditingHeroes(true) }}>EDITAR MI PERFIL</button>
            {editingStory && <StoryEditor close={() => setEditingStory(false)} opponents={missions.map(m => ({ id: String(m.id), label: `${m.enemy} · ${m.name}` }))} />}
            <button className="secondary-button profile-admin-menu-action" type="button" onClick={() => setEditingStory(true)}>EDITAR HISTORIA INTRODUCTORIA</button>
            {editingHeroes && <div role="dialog" aria-modal="true" aria-label="Editar mi perfil" style={{position:'fixed',inset:0,zIndex:10000,background:'#101522',color:'#fff',overflowY:'auto',padding:'clamp(16px,4vw,48px)'}}>
              <div style={{maxWidth:900,margin:'auto',display:'grid',gap:16}}>
              <button type="button" onClick={() => {setEditingHeroes(false);setIdentityNotice('')}}>← VOLVER A ADMINISTRACIÓN</button>
              <h2>Elige tu duelista</h2>
              <p>Selecciona un duelista para editarlo.</p>
              <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(120px,1fr))',gap:12}}>
              {heroDrafts.map((h,i) => <button key={i} type="button" aria-pressed={heroIndex===i} onClick={() => setHeroIndex(i)} style={{border:heroIndex===i?'2px solid #e8c46a':'1px solid #555',padding:12}}>
                {h.image && <img src={h.image} alt={h.name} style={{width:'100%',height:140,objectFit:'contain'}}/>}<b>{h.name}</b><br/>{h.trait}
              </button>)}
              </div>
              <label>Nombre del duelista<input value={heroDrafts[heroIndex].name} onChange={e=>changeHero({name:e.target.value})}/></label>
              <label>Letreros debajo del nombre<textarea value={heroDrafts[heroIndex].trait} onChange={e=>changeHero({trait:e.target.value})}/></label>
              <label>Color del duelista<input type="color" value={heroDrafts[heroIndex].color} onChange={e=>changeHero({color:e.target.value})}/></label>
              <GaleriaPersonajes key={heroIndex} onSelect={image=>changeHero({image})}/>
              <label>Imagen del duelista<input type="file" accept="image/*" onChange={e=>{
                const f=e.target.files?.[0]; if(!f)return;
                if(!f.type.startsWith('image/')||f.size>15*1024*1024){setIdentityNotice('Selecciona una imagen de hasta 15 MB.');return}
                const index=heroIndex; const reader=new FileReader();
                reader.onload=()=>{if(typeof reader.result!=='string')return; const img=new Image(); const src=reader.result;
                  img.onload=()=>{setHeroDrafts(list=>list.map((h,i)=>i===index?{...h,image:src}:h));setIdentityNotice('Imagen preparada sin reducir su resolución.') };img.onerror=()=>setIdentityNotice('No se pudo abrir la imagen.');img.src=src;
                };reader.readAsDataURL(f);
              }}/></label>
              <button type="button" onClick={()=>changeHero({image:''})}>Quitar imagen</button>
              <button type="button" onClick={()=>{try{if(heroDrafts.some(h=>!h.name.trim())){setIdentityNotice('Todos los duelistas necesitan un nombre.');return}localStorage.setItem('shadow-heroes',JSON.stringify(heroDrafts));setIdentityNotice('Duelistas guardados en este navegador.')}catch{setIdentityNotice('No se pudo guardar: almacenamiento lleno.')}}}>GUARDAR CAMBIOS</button>
              <button type="button" onClick={()=>{const selected=JSON.parse(localStorage.getItem('shadow-hero')||'null');const playerName=typeof selected?.name==='string'&&selected.name.trim()?selected.name.trim():DEFAULT_HEROES[0].name;setHeroDrafts(DEFAULT_HEROES.map((h,i)=>i===0?{...h,name:playerName}:{...h}))}}>Restaurar valores iniciales</button>
              {identityNotice && <p>{identityNotice}</p>}
              </div>
            </div>}
            <p>Selecciona un duelista para modificar su personaje y su deck. Los cambios se guardan en este navegador.</p>
            <button className="secondary-button profile-admin-menu-action" type="button" onClick={openCampaignAdmin}>EDITAR CAMPAÑA</button>
            <button className="secondary-button profile-admin-menu-action" type="button" onClick={() => setAdminSection("starter")}>DECK DE INICIO</button>
            <button className="secondary-button profile-admin-menu-action" type="button" onClick={() => setAdminSection("library")}>PERMISOS DE LA BIBLIOTECA</button>
            </>}
            <details open={adminSection === "starter"} className="admin-editor admin-subscreen" style={{display:adminSection === "starter" ? "block" : "none"}}><summary>DECK DE INICIO</summary><button type="button" onClick={() => setAdminSection("home")}>← VOLVER A ADMINISTRACIÓN</button>
              <p>Selecciona las cartas que recibirán los jugadores nuevos al iniciar el juego. Los decks ya guardados no se modifican.</p>
              <button type="button" onClick={() => { setStarterDraft([...starterDeckKeys]); setStarterUseBase(false); setStarterCardSearch(''); setStarterCardSort('name'); setEditingStarter(true); setStarterNotice('Editando deck de inicio.') }}>EDITAR DECK DE INICIO</button>
              {editingStarter && <>
                <label><input type="checkbox" checked={starterUseBase} onChange={e => { setStarterUseBase(e.target.checked); if (e.target.checked) setStarterDraft(baseCards.map(c => c.savedKey ?? `base:${c.id}`).filter(k => k !== 'base:10')) }} /> DECK BASE DEL OPONENTE</label>
              {starterUseBase ? <p>Actualmente utiliza el deck base. Desmarca la casilla para personalizarlo.</p> : <div className="admin-deck starter-deck-library">
                <p>Cartas del deck principal: {starterDraft.filter(k => cardCatalog.find(e => e.key === k)?.card.cardType !== 'fusion').length} · Fusiones: {starterDraft.filter(k => cardCatalog.find(e => e.key === k)?.card.cardType === 'fusion').length}/10 (mazo separado)</p>
                <button type="button" onClick={() => setStarterDraft([])}>Vaciar deck</button>
                <label className="opponent-deck-search">Buscar por nombre o serial
                  <input type="search" placeholder="Nombre o serial de la carta" value={starterCardSearch} onChange={e => setStarterCardSearch(e.target.value)} />
                </label>
                <label className="opponent-deck-sort">Ordenar cartas
                  <select value={starterCardSort} onChange={e => setStarterCardSort(e.target.value)}>
                    <option value="name">Nombre: A–Z</option>
                    <option value="attack">Ataque: mayor a menor</option>
                    <option value="defense">Defensa: mayor a menor</option>
                    <option value="spell">Cartas mágicas primero</option>
                    <option value="trap">Cartas de trampa primero</option>
                  </select>
                </label>
                <div className="base-card-type-counts library-card-type-counts" aria-label="Filtrar cartas del deck de inicio por categoría o rareza">
                  {([
                    ['normal', 'Normal'], ['effect', 'Efecto'], ['fusion', 'Fusión'], ['ritual', 'Ritual'],
                    ['synchro', 'Sincronía'], ['xyz', 'Xyz'], ['link', 'Enlace'], ['pendulum', 'Péndulo'],
                    ['spell', 'Mágicas'], ['trap', 'Trampas'],
                  ] as const).map(([value, label]) => <button type="button" key={value} className={`base-card-filter ${starterCardFilter?.kind === 'type' && starterCardFilter.value === value ? 'active' : ''}`} aria-pressed={starterCardFilter?.kind === 'type' && starterCardFilter.value === value} onClick={() => setStarterCardFilter(current => current?.kind === 'type' && current.value === value ? null : { kind: 'type', value })}>{label} <b>{starterCardCounts[value]}</b></button>)}
                  <span className="base-card-rarity-label">Rareza:</span>
                  {([
                    ['common', 'Común'], ['silver', 'Plata'], ['gold', 'Oro'],
                  ] as const).map(([value, label]) => <button type="button" key={value} className={`base-card-filter rarity-filter rarity-${value} ${starterCardFilter?.kind === 'rarity' && starterCardFilter.value === value ? 'active' : ''}`} aria-pressed={starterCardFilter?.kind === 'rarity' && starterCardFilter.value === value} onClick={() => setStarterCardFilter(current => current?.kind === 'rarity' && current.value === value ? null : { kind: 'rarity', value })}>{label} <b>{starterCardCounts[value]}</b></button>)}
                </div>
                <div className="card-search-filters library-collection-filters">
                  <label>Tipo De Criatura
                    <select value={starterCardRace} onChange={e => setStarterCardRace(e.target.value)}>
                      <option value="">Todos</option>
                      {creatureTypeOptions.map(option => <option key={option} value={option}>{option}</option>)}
                    </select>
                  </label>
                  <label>Atributo
                    <select value={starterCardAttribute} onChange={e => setStarterCardAttribute(e.target.value)}>
                      <option value="">Todos</option>
                      {searchAttributeOptions.map(option => <option key={option} value={option}>{normalizeCardSearch(option) === 'divinidad' ? 'DIVINIDAD' : option.toLocaleUpperCase('es')}</option>)}
                    </select>
                  </label>
                  <label>Nivel
                    <select value={starterCardLevel} onChange={e => setStarterCardLevel(e.target.value)}>
                      <option value="">Todos</option>
                      {searchLevelOptions.map(option => <option key={option} value={String(option)}>{option}</option>)}
                    </select>
                  </label>
                  {(starterCardFilter || starterCardRace || starterCardAttribute || starterCardLevel || starterCardSearch) && <button type="button" className="secondary-button" onClick={() => { setStarterCardSearch(''); setStarterCardFilter(null); setStarterCardRace(''); setStarterCardAttribute(''); setStarterCardLevel('') }}>LIMPIAR FILTROS</button>}
                </div>
                <div className="starter-deck-card-grid">
                  {cardCatalog.filter(({ key, card }) => {
                    const normalize = (v: string) => normalizeCardSearch(v).replace(/\s/g, '')
                    const query = normalize(starterCardSearch)
                    const textMatches = !query || [card.name, card.cardCode || '', key].some(v => normalize(v).includes(query))
                    const typeMatches = !starterCardFilter || (starterCardFilter.kind === 'type'
                      ? card.cardType === starterCardFilter.value
                      : (card.cardRarity ?? 'common') === starterCardFilter.value)
                    const raceMatches = !starterCardRace || normalizeCardSearch(card.race || '') === normalizeCardSearch(starterCardRace)
                    const attributeMatches = !starterCardAttribute || normalizeCardSearch(card.element) === normalizeCardSearch(starterCardAttribute)
                    const level = card.level ?? Math.max(1, Math.ceil(card.atk / 700))
                    const levelMatches = !starterCardLevel || String(level) === starterCardLevel
                    return textMatches && typeMatches && raceMatches && attributeMatches && levelMatches
                  }).sort((a, b) => {
                    const byName = a.card.name.localeCompare(b.card.name, 'es', { sensitivity: 'base' })
                    if (starterCardSort === 'attack') return b.card.atk - a.card.atk || byName
                    if (starterCardSort === 'defense') return b.card.def - a.card.def || byName
                    if (starterCardSort === 'spell' || starterCardSort === 'trap') return Number(b.card.cardType === starterCardSort) - Number(a.card.cardType === starterCardSort) || byName
                    return byName
                  }).map(({ key, card }) => <article className="starter-deck-card" key={key}>
                    <CardView card={card} compact onClick={() => setSelectedCard(card)} />
                    <small>En el Deck: {starterDraft.filter(k => k === key).length}</small>
                    <div className="library-quantity">
                      <button type="button" aria-label={`Quitar ${card.name}`} disabled={!starterDraft.includes(key)} onClick={() => { const d = [...starterDraft]; const i = d.indexOf(key); if (i >= 0) d.splice(i, 1); setStarterDraft(d) }}>−</button>
                      <span>{starterDraft.filter(k => k === key).length}</span>
                      <button type="button" aria-label={`Agregar ${card.name}`} disabled={card.cardType === 'fusion' && starterDraft.filter(k => cardCatalog.find(e => e.key === k)?.card.cardType === 'fusion').length >= 10} onClick={() => setStarterDraft([...starterDraft, key])}>+</button>
                    </div>
                  </article>)}
                </div>
              </div>}
                <button type="button" onClick={() => {
                  const next = starterDraft.filter(key => key !== 'base:10')
                  gameStorage.setItem('shadow-starter-deck', JSON.stringify(next));
                  localStorage.removeItem('shadow-test:shadow-active-deck');
                  setStarterDeckKeys(next); setEditingStarter(false); setStarterNotice('Deck de inicio guardado. La próxima prueba como jugador usará este deck.')
                }}>GUARDAR DECK DE INICIO</button>
              </>}
              <p role="status">{starterNotice}</p>
              <small>Configuración local de este navegador.</small>
            </details>
            <details open={adminSection === "library"} className="admin-editor admin-subscreen" style={{display:adminSection === "library" ? "block" : "none"}}><summary>PERMISOS DE LA BIBLIOTECA</summary><button type="button" onClick={() => setAdminSection("home")}>← VOLVER A ADMINISTRACIÓN</button>
              <p>Bloquea o desbloquea cartas para los jugadores.</p>
              {cardCatalog.map(({key, card}) => <div className="admin-deck-row" key={key}>
                <span>{card.name} · {card.cardCode || key}</span>
                <button type="button" onClick={() => {
                  const next = blockedCardKeys.includes(key) ? blockedCardKeys.filter(k => k !== key) : [...blockedCardKeys, key]
                  gameStorage.setItem('shadow-blocked-cards', JSON.stringify(next)); setBlockedCardKeys(next)
                }}>{blockedCardKeys.includes(key) ? 'DESBLOQUEAR' : 'BLOQUEAR'}</button>
              </div>)}
              <small>Configuración guardada en este navegador.</small>
            </details>
            {campaignAdmin && <div className="admin-editor admin-subscreen" style={{display:adminSection === "campaign" ? "block" : "none"}}>
              <button type="button" onClick={() => { setCampaignAdmin(false); setAdminSection("home"); setMissionNotice("") }}>← VOLVER A ADMINISTRACIÓN</button>
              <h3>Editor de campaña</h3>
              <p>Agrega, edita, elimina y ordena las misiones. Guarda los cambios para aplicarlos.</p>
              {missionDraft.map((m, i) => <div className="admin-panel" key={m.id}>
                <b>Misión {i + 1}</b>
                <label>Nombre de la misión<input value={m.name} onChange={e => setMissionDraft(a => a.map((v,j) => j === i ? { ...v, name:e.target.value } : v))} /></label>
                <label>Duelista<input value={m.enemy} onChange={e => setMissionDraft(a => a.map((v,j) => j === i ? { ...v, enemy:e.target.value } : v))} /></label>
                <label>Historia<textarea value={m.story} onChange={e => setMissionDraft(a => a.map((v,j) => j === i ? { ...v, story:e.target.value } : v))} /></label>
                <label>Recompensa en monedas<input type="number" min="0" value={m.reward} onChange={e => setMissionDraft(a => a.map((v,j) => j === i ? { ...v, reward:Number(e.target.value) } : v))} /></label>
                <label>Estrellas<input type="number" min="1" value={m.stars} onChange={e => setMissionDraft(a => a.map((v,j) => j === i ? { ...v, stars:Number(e.target.value) } : v))} /></label>
                <div className="admin-actions">
                  <button type="button" disabled={i === 0} onClick={() => setMissionDraft(a => { const b=[...a]; [b[i-1],b[i]]=[b[i],b[i-1]]; return b })}>↑ Subir</button>
                  <button type="button" disabled={i === missionDraft.length-1} onClick={() => setMissionDraft(a => { const b=[...a]; [b[i+1],b[i]]=[b[i],b[i+1]]; return b })}>↓ Bajar</button>
                  <button type="button" disabled={missionDraft.length === 1} onClick={() => { if(window.confirm('¿Eliminar esta misión del borrador?')) setMissionDraft(a => a.filter((_,j) => j !== i)) }}>Eliminar</button>
                </div>
              </div>)}
              <button type="button" onClick={() => setMissionDraft(a => [...a, { id: Math.max(...a.map(m => m.id), ...missions.map(m => m.id), ...Object.keys(overrides).map(Number), 3)+1, name:'Nueva misión', enemy:'Nuevo duelista', story:'', reward:100, stars:1 }])}>+ NUEVA MISIÓN</button>
              <div className="admin-actions"><button className="primary-button" type="button" onClick={saveCampaign}>GUARDAR CAMPAÑA</button><button type="button" onClick={() => { setCampaignAdmin(false); setAdminSection("home"); setMissionNotice('') }}>Cerrar editor</button></div>
              {missionNotice && <p role="status">{missionNotice}</p>}
            </div>}
            <div className="admin-rivals" style={{display:adminSection === "home" ? "grid" : "none"}}>{rivals.map((r, i) => <button key={i} type="button" onClick={() => openAdminRival(i)}><img src={rivalImage(i)} alt="" />{r.enemy}</button>)}</div>
            {adminDraft && <div className="admin-editor admin-subscreen opponent-editor" style={{display:adminSection === "rival" ? "block" : "none"}}>
              <button type="button" onClick={() => { setAdminDraft(null); setAdminSection("home") }}>← VOLVER A OPONENTES</button>
              <h3>EDITAR OPONENTE</h3>
              <div className="opponent-profile-compact"><img className="admin-portrait" src={adminDraft.image || defaultRivalImage(adminIndex)} alt="Retrato del duelista" />
              <label>Nombre<input value={adminDraft.enemy} onChange={e => setAdminDraft({ ...adminDraft, enemy: e.target.value })} /></label>
              <div className="opponent-image-control"><label>Imagen del personaje<input type="file" accept="image/*" onChange={e => uploadRival(e.target.files?.[0])} /></label>
              <button type="button" onClick={() => setAdminDraft({ ...adminDraft, image: '' })}>Restaurar imagen original</button></div>
              <label>Mejor carta del duelista<select value={adminDraft.bestCardKey || ""} onChange={e => setAdminDraft({ ...adminDraft, bestCardKey: e.target.value })}>
                <option value="">Carta predeterminada</option>
                {cardCatalog.map(({ key, card }) => <option key={key} value={key}>{card.name}</option>)}
              </select></label>
              {adminDraft.bestCardKey && cardCatalog.find(e => e.key === adminDraft.bestCardKey) && <div className="admin-best-card-preview"><CardView card={cardCatalog.find(e => e.key === adminDraft.bestCardKey)!.card} fullSize onClick={() => setSelectedCard(cardCatalog.find(e => e.key === adminDraft.bestCardKey)!.card)} /></div>}
              </div><label className="opponent-story-editor">Historia / descripción<textarea value={adminDraft.story} onChange={e => setAdminDraft({ ...adminDraft, story: e.target.value })} /></label>
              <h3 className="opponent-deck-heading">DECK DEL OPONENTE</h3>
              <p>Selecciona las cartas que tendrá este oponente.</p>
              <label className="opponent-base-toggle"><input type="checkbox" checked={adminDraft.deck === null} onChange={e => setAdminDraft({ ...adminDraft, deck: e.target.checked ? null : baseCards.map(c => c.savedKey ?? `base:${c.id}`) })} /> Usar deck base</label>
              {adminDraft.deck === null ? <p>Actualmente utiliza el deck base. Desmarca la casilla para personalizarlo.</p> : <div className="admin-deck opponent-deck-list">
                <div className="opponent-deck-counts">
                  <p>DECK PRINCIPAL: {adminDraft.deck.filter(k => cardCatalog.find(e => e.key === k)?.card.cardType !== 'fusion').length}</p>
                  <p>DECK FUSIONES: {adminDraft.deck.filter(k => cardCatalog.find(e => e.key === k)?.card.cardType === 'fusion').length}/10</p>
                </div>
                <button type="button" onClick={() => setAdminDraft({ ...adminDraft, deck: [] })}>Vaciar deck</button>
                <div className="library-filter-row opponent-library-filter-row">
                  <label className="opponent-deck-search">Buscar por nombre o serial
                    <input type="search" placeholder="Nombre o serial de la carta" value={opponentCardSearch} onChange={e => setOpponentCardSearch(e.target.value)} />
                  </label>
                  <label className="opponent-deck-sort">Ordenar cartas
                    <select value={opponentCardSort} onChange={e => setOpponentCardSort(e.target.value)}>
                      <option value="name">Nombre: A–Z</option>
                      <option value="attack">Ataque: mayor a menor</option>
                      <option value="defense">Defensa: mayor a menor</option>
                      <option value="spell">Cartas mágicas primero</option>
                      <option value="trap">Cartas de trampa primero</option>
                    </select>
                  </label>
                </div>
                {cardCatalog.filter(({ key, card }) => {
                  const normalize = (v: string) => normalizeCardSearch(v).replace(/\s/g, '')
                  const query = normalize(opponentCardSearch)
                  return !query || [card.name, card.cardCode || '', key].some(v => normalize(v).includes(query))
                }).sort((a, b) => {
                  const byName = a.card.name.localeCompare(b.card.name, 'es', { sensitivity: 'base' })
                  if (opponentCardSort === 'attack') return b.card.atk - a.card.atk || byName
                  if (opponentCardSort === 'defense') return b.card.def - a.card.def || byName
                  if (opponentCardSort === 'spell' || opponentCardSort === 'trap') return Number(b.card.cardType === opponentCardSort) - Number(a.card.cardType === opponentCardSort) || byName
                  return byName
                }).map(({ key, card }) => <div className="admin-deck-row" key={key}>
                  <div className="admin-card-preview" role="button" tabIndex={0} aria-label={`Ampliar ${card.name}`} onClick={() => inspectCard(card, key)} onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); inspectCard(card, key) } }}><CardView card={card} fullSize onClick={() => {}} /></div>
                  <div className="opponent-card-quantity">
                  <button type="button" aria-label={`Quitar ${card.name}`} disabled={!adminDraft.deck!.includes(key)} onClick={() => { const d = [...adminDraft.deck!]; const i = d.indexOf(key); if (i >= 0) d.splice(i, 1); setAdminDraft({ ...adminDraft, deck: d }) }}>−</button>
                  <span>{adminDraft.deck!.filter(k => k === key).length}</span>
                  <button type="button" aria-label={`Agregar ${card.name}`} disabled={card.cardType === 'fusion' && adminDraft.deck!.filter(k => cardCatalog.find(e => e.key === k)?.card.cardType === 'fusion').length >= 10} onClick={() => setAdminDraft({ ...adminDraft, deck: [...adminDraft.deck!, key] })}>+</button>
                  </div>
                </div>)}
              </div>}
              <div className="admin-actions"><button className="primary-button" type="button" onClick={() => saveAdminRival()}>GUARDAR CAMBIOS</button>
              <button type="button" onClick={() => { if (window.confirm('¿Restaurar este duelista y su deck originales?')) saveAdminRival(true) }}>Restaurar</button></div>
            </div>}
            {adminNotice && adminSection === "rival" && <p role="status">{adminNotice}</p>}
          </div>}
        </section>
      </div>}

      {screen === 'menu' && (
        <section className="menu-screen">
          <div className="menu-copy">
            <div className="intro-season-row">
              <p className="eyebrow">{introSeason}</p>
              {!playerTestMode && adminAuthenticated && <button className="hero-edit-toggle intro-edit-toggle" type="button" onClick={() => setIntroEditing(value => !value)}>{introEditing ? 'CERRAR EDICIÓN' : 'EDITAR PRESENTACIÓN'}</button>}
            </div>
            <h1>{introTitle.split('\n').map((line, index) => <span key={index}>{index > 0 && <br />}{line}</span>)}</h1>
            <p className="subtitle">{introSubtitle}</p>
            {!playerTestMode && introEditing && <div className="hero-editor intro-editor" onClick={event => event.stopPropagation()}>
              <label>TEMPORADA<input value={introSeason} onChange={event => saveIntroText('shadow-intro-season', event.target.value, setIntroSeason)} /></label>
              <label>TÍTULO PRINCIPAL<textarea rows={2} value={introTitle} onChange={event => saveIntroText('shadow-intro-title', event.target.value, setIntroTitle)} /></label>
              <label>DESCRIPCIÓN<textarea rows={3} value={introSubtitle} onChange={event => saveIntroText('shadow-intro-subtitle', event.target.value, setIntroSubtitle)} /></label>
            </div>}
          </div>
          <div className="hero-card">
            <div className="moon"></div>
            {heroImage ? <img className="hero-uploaded-image" src={heroImage} alt="Imagen del guardián legendario" /> : <div className="hero-dragon">◆</div>}
            <div className="hero-name"><span>{heroLabel}</span><b>{heroTitle}</b></div>
            {!playerTestMode && adminAuthenticated && <>
              <button className="hero-edit-toggle" type="button" onClick={() => setHeroEditing(value => !value)}>{heroEditing ? 'CERRAR EDICIÓN' : 'EDITAR RECUADRO'}</button>
              {heroEditing && <div className="hero-editor" onClick={event => event.stopPropagation()}>
                <label>SUBIR IMAGEN<input type="file" accept="image/*" onChange={event => handleHeroImage(event.target.files?.[0])} /></label>
                {heroImage && <button type="button" onClick={() => { setHeroImage(''); localStorage.removeItem('shadow-hero-image'); persistSharedSetting('shadow-hero-image', '') }}>QUITAR IMAGEN</button>}
                <label>TEXTO SUPERIOR<input value={heroLabel} onChange={event => saveHeroText('shadow-hero-label', event.target.value, setHeroLabel)} /></label>
                <label>TÍTULO PRINCIPAL<input value={heroTitle} onChange={event => saveHeroText('shadow-hero-title', event.target.value, setHeroTitle)} /></label>
              </div>}
            </>}
          </div>
          <nav className="menu-actions menu-actions-bottom" aria-label="Menús principales">
            <button className="menu-tile menu-world" onClick={() => navigateTo('campaign')} type="button">ENTRAR AL MUNDO</button>
            <button className="menu-tile menu-rematch" onClick={() => navigateTo('duelNow')} type="button">DUELO REVANCHA</button>
            <button className="menu-tile menu-library" onClick={() => { setLibraryTab('collection'); setCardSearchText(''); navigateTo('deck') }} type="button">BIBLIOTECA</button>
            {!playerTestMode && <button className="menu-tile menu-creator" onClick={() => navigateTo('editor')} type="button">CREADOR DE CARTAS</button>}
            <button className="menu-tile menu-store" onClick={() => navigateTo('store')} type="button">TIENDA</button>
          </nav>
        </section>
      )}

      {screen === 'campaign' && (
        <section className="campaign-screen">
          <div className="section-heading">
            <div><p className="eyebrow">MODO CAMPAÑA</p><h2>El Camino de los Sellos</h2></div>
            <div className="campaign-heading-actions"><span>{progress}/{rivals.length} sellos</span><button className="secondary-button" onClick={goBack} type="button">← ATRÁS</button></div>
          </div>
          <div className="campaign-grid">
            {rivals.map((mission, index) => {
              const locked = index > progress
              return (
                <button className={`mission-card ${locked ? 'locked' : ''}`} data-rival={mission.enemy.toLocaleLowerCase()} key={mission.name}
                  onClick={() => !locked && setCampaignSelection(index)} type="button">
                  <div className="mission-number">{locked ? '🔒' : `0${index + 1}`}</div>
                  <div className="mission-art" aria-hidden="true"><img src={rivalImage(index)} alt="" /></div>
                  <div className="mission-body">
                    <span>Duelista · {mission.enemy}</span><h3>{mission.name}</h3>
                    <div className="mission-reward"><b>◈ {mission.reward}</b><i>{'★'.repeat(mission.stars)}</i></div>
                  </div>
                </button>
              )
            })}
          </div>
          {campaignSelection !== null && (
            <div className="rival-detail-overlay">
              <section className="rival-detail" role="dialog" aria-modal="true" aria-labelledby="rival-detail-title">
                <button className="card-lightbox-close" onClick={() => setCampaignSelection(null)} type="button" aria-label="Cerrar historia">×</button>
                <div className="rival-detail-copy">
                  <p className="eyebrow">DUELISTA · {rivals[campaignSelection].name}</p>
                  <h2 id="rival-detail-title">{rivals[campaignSelection].enemy}</h2>
                  <div className={`rival-detail-portrait rival-portrait-${campaignSelection}`} aria-hidden="true"><img src={rivalImage(campaignSelection)} alt="" /></div>
                  <div className="rival-best-card">
                    <p className="eyebrow">MEJOR CARTA</p>
                    {bestRivalCard(campaignSelection) ? <CardView card={bestRivalCard(campaignSelection)} fullSize onClick={() => setSelectedCard(bestRivalCard(campaignSelection))} /> : <p>Sin carta asignada.</p>}
                  </div>
                  <p className="rival-story-text">{rivals[campaignSelection].story}</p>
                  <button className="primary-button" onClick={() => {
                    const selected = campaignSelection
                    setCampaignSelection(null)
                    startDuel(selected)
                  }} type="button">DUELO</button>
                </div>
              </section>
            </div>
          )}
        </section>
      )}

      {screen === 'duelNow' && (
        <section className="campaign-screen">
          <div className="section-heading">
            <div><p className="eyebrow">REVANCHAS</p><h2>Duelistas derrotados</h2></div>
            <button className="secondary-button" onClick={goBack} type="button">← ATRÁS</button>
          </div>
          {defeatedRivals.length === 0
            ? <p className="empty-collection">Aún no has derrotado a ningún duelista de la campaña. Completa un duelo para desbloquear una revancha.</p>
            : <div className="campaign-grid rematch-grid">
              {defeatedRivals.map(index => {
                const rival = rivals[index]
                if (!rival) return null
                return <button className="defeated-rival-card" key={rival.enemy} onClick={() => setDuelNowSelection(index)} type="button">
                  <img src={rivalImage(index)} alt="" />
                  <span><b>DUELISTA DERROTADO</b><strong>{rival.enemy}</strong></span>
                </button>
              })}
            </div>}
          {duelNowSelection !== null && (
            <div className="rival-detail-overlay">
              <section className="rival-detail rematch-detail" role="dialog" aria-modal="true" aria-labelledby="rematch-title">
                <button className="card-lightbox-close" onClick={() => setDuelNowSelection(null)} type="button" aria-label="Cerrar duelo">×</button>
                <div className="rival-detail-copy">
                  <p className="eyebrow">REVANCHA · DUELISTA DERROTADO</p>
                  <h2 id="rematch-title">{rivals[duelNowSelection].enemy}</h2>
                  <div className={`rival-detail-portrait rival-portrait-${duelNowSelection}`} aria-hidden="true"><img src={rivalImage(duelNowSelection)} alt="" /></div>
                  <div className="rival-best-card">
                    <p className="eyebrow">MEJOR CARTA</p>
                    {bestRivalCard(duelNowSelection) ? <CardView card={bestRivalCard(duelNowSelection)} fullSize onClick={() => setSelectedCard(bestRivalCard(duelNowSelection))} /> : <p>Sin carta asignada.</p>}
                  </div>
                  <p className="rival-story-text">{rivals[duelNowSelection].story}</p>
                  <button className="primary-button" onClick={() => {
                    const selected = duelNowSelection
                    setDuelNowSelection(null)
                    startDuel(selected)
                  }} type="button">DUELO</button>
                </div>
              </section>
            </div>
          )}
        </section>
      )}

      {screen === 'store' && (
        <section className="campaign-screen store-screen">
          <div className="store-heading">
            <div><p className="eyebrow">SHADOW DUEL REALMS · MERCADO</p><h2>Tienda de Cartas</h2></div>
            <div className="store-heading-actions"><span className="store-wallet">✦ {coins.toLocaleString()} MONEDAS</span><button className="secondary-button" onClick={goBack} type="button">← ATRÁS</button></div>
          </div>
          {storeNotice && <p className="store-notice" role="status">{storeNotice}</p>}
          {cloudStatus === 'unconfigured' && <p className="store-notice">La tienda compartida necesita configurar Supabase; las cartas iniciales se pueden comprar en este navegador.</p>}
          {cloudStatus === 'error' && <p className="store-notice" role="alert">No se pudo conectar con la tienda compartida: {cloudError}</p>}
          <div className="store-tabs" role="tablist" aria-label="Categorías de cartas">
            <button className={storeCategory === 'all' ? 'active' : ''} onClick={() => setStoreCategory('all')} type="button">Todas</button>
            <button className={storeCategory === 'monsters' ? 'active' : ''} onClick={() => setStoreCategory('monsters')} type="button">Monstruos</button>
            <button className={storeCategory === 'spells' ? 'active' : ''} onClick={() => setStoreCategory('spells')} type="button">Hechizos</button>
            <button className={storeCategory === 'traps' ? 'active' : ''} onClick={() => setStoreCategory('traps')} type="button">Trampas</button>
          </div>
          <div className="store-layout">
            <div className="store-catalog">
              <div className="store-card-grid">
                {[...baseCards, ...customCards.filter(card => (card.shopPrice ?? 0) > 0)].filter(card => (card.shopPrice ?? 0) > 0).filter(card => storeCategory === 'all' || (storeCategory === 'monsters' ? isMonsterType(card.cardType) : storeCategory === 'spells' ? card.cardType === 'spell' : card.cardType === 'trap')).map(card => {
                  const key = card.savedKey && !card.savedKey.startsWith('base:') && !card.savedKey.startsWith('base-created:') ? `custom:${card.savedKey}` : (card.savedKey ?? `base:${card.id}`)
                  const owned = ownedCardCount(card, key) > 0
                  const price = card.shopPrice ?? 0
                  const active = (inspectedState?.key ?? `base:${baseCards[0]?.id}`) === key
                  return <article className={`store-tile ${active ? 'selected' : ''}`} key={card.id}>
                    <CardView card={card} compact onClick={() => setInspected({ card, key, owned: owned ? 1 : 0 })} />
                    <p>{owned ? 'EN TU BIBLIOTECA' : `✦ ${price.toLocaleString()}`}</p>
                    <button className="store-tile-select" type="button" onClick={() => setInspected({ card, key, owned: owned ? 1 : 0 })}>{active ? 'SELECCIONADA' : 'VER CARTA'}</button>
                  </article>
                })}
                {cloudMarketplace.filter(item => item.created_by !== cloudUserId).map(item => {
                  const card = cardFromCloud(item)
                  if (!card || (storeCategory !== 'all' && !(storeCategory === 'monsters' ? isMonsterType(card.cardType) : storeCategory === 'spells' ? card.cardType === 'spell' : card.cardType === 'trap'))) return null
                  const owned = cloudInventory.some(ownedCard => ownedCard.id === item.id)
                  const active = inspectedState?.key === `cloud:${item.id}`
                  return <article className={`store-tile ${active ? 'selected' : ''}`} key={item.id}>
                    <CardView card={card} compact onClick={() => setInspected({ card, key: `cloud:${item.id}`, owned: owned ? 1 : 0 })} />
                    <p>{owned ? 'EN TU BIBLIOTECA' : `✦ ${item.price.toLocaleString()}`}</p>
                    <button className="store-tile-select" type="button" onClick={() => setInspected({ card, key: `cloud:${item.id}`, owned: owned ? 1 : 0 })}>{active ? 'SELECCIONADA' : 'VER CARTA'}</button>
                  </article>
                })}
              </div>
            </div>
            {(() => {
              const selected = inspectedState?.card
              const selectedKey = inspectedState?.key ?? ''
              const selectedCloudItem = selectedKey.startsWith('cloud:') ? cloudMarketplace.find(item => item.id === selectedKey.slice(6)) : undefined
              const selectedOwned = selected ? ownedCardCount(selected, selectedKey) > 0 : false
              if (!selected) return <aside className="store-detail-panel"><p>No hay cartas disponibles.</p></aside>
              return <aside className="store-detail-panel">
                <p className="eyebrow">VISTA PREVIA · CARTA SELECCIONADA</p>
                <div className="store-featured-card"><CardView card={selected} fullSize disabled /></div>
                <div className="store-detail-data">
                  <h3>{selected.name}</h3>
                  <p><b>Tipo:</b> {CARD_TYPE_LABELS[selected.cardType]}</p>
                  <p><b>Atributo:</b> <span className={`store-attribute element-${selected.element.toLowerCase()}`}>{ELEMENT_SYMBOLS[selected.element]} {selected.element}</span></p>
                  {isMonsterType(selected.cardType) && <p><b>Nivel:</b> <span className="store-stars">{'★'.repeat(selected.level ?? Math.max(1, Math.ceil(selected.atk / 700)))}</span></p>}
                  <p className="store-description-label"><b>Descripción / Efecto</b></p>
                  <p className="store-description">{selected.effect}</p>
                  {isMonsterType(selected.cardType) && <p className="store-detail-stats"><b>ATQ {selected.atk.toLocaleString()}</b><b>DEF {selected.def.toLocaleString()}</b></p>}
                  <p><b>Rareza:</b> {selected.rarity || 'Común'}</p>
                  <p><b>Poseídas:</b> {selectedOwned ? 'Sí' : 'No'}</p>
                </div>
                <button className="store-buy-button" type="button" disabled={selectedOwned || (selectedCloudItem ? cloudStatus !== 'ready' : false)} onClick={() => selectedCloudItem ? void purchaseCloudShopCard(selectedCloudItem) : void purchaseShopCard(selected)}>
                  {selectedOwned ? 'EN TU BIBLIOTECA' : `✦ COMPRAR · ${(selectedCloudItem?.price ?? selected.shopPrice ?? SHOP_CARD_PRICES[selected.id] ?? 100).toLocaleString()} MONEDAS`}
                </button>
              </aside>
            })()}
          </div>
          {cloudMarketplace.some(item => item.created_by === cloudUserId) && <section className="shop-grid store-own-list">
            <h3>Mis publicaciones</h3>
            {cloudMarketplace.filter(item => item.created_by === cloudUserId).map(item => {
              const card = cardFromCloud(item)
              if (!card) return null
              return <article className="shop-card" key={item.id}>
                <CardView card={card} compact onClick={() => inspectCard(card, `cloud:${item.id}`)} />
                <p>{item.price} MONEDAS</p>
                <button className="secondary-button" type="button" onClick={() => setStoreEdit({ item, card: { ...card }, price: String(item.price) })}>EDITAR PUBLICACIÓN</button>
                <button className="secondary-button" type="button" disabled={storeEditBusy} onClick={() => void deleteStorePublication(item)}>ELIMINAR PUBLICACIÓN</button>
              </article>
            })}
          </section>}
          {storeEdit && <div className="summon-overlay">
            <section className="store-upload-dialog" role="dialog" aria-modal="true" aria-label="Editar publicación">
              <h2>Editar publicación</h2>
              <label>Nombre<input value={storeEdit.card.name} onChange={e => setStoreEdit({ ...storeEdit, card: { ...storeEdit.card, name: e.target.value } })} /></label>
              <label>Descripción<textarea value={storeEdit.card.effect} onChange={e => setStoreEdit({ ...storeEdit, card: { ...storeEdit.card, effect: e.target.value } })} /></label>
              {isMonsterType(storeEdit.card.cardType) && <><label>ATQ<input type="number" min="0" value={storeEdit.card.atk} onChange={e => setStoreEdit({ ...storeEdit, card: { ...storeEdit.card, atk: Math.max(0, Number(e.target.value)) } })} /></label>
              <label>DEF<input type="number" min="0" value={storeEdit.card.def} onChange={e => setStoreEdit({ ...storeEdit, card: { ...storeEdit.card, def: Math.max(0, Number(e.target.value)) } })} /></label>
              <label>Nivel<input type="number" min="1" max="12" value={storeEdit.card.level ?? Math.max(1, Math.ceil(storeEdit.card.atk / 700))} onChange={e => setStoreEdit({ ...storeEdit, card: { ...storeEdit.card, level: Math.min(12, Math.max(1, Number(e.target.value))) } })} /></label></>}
              <label>Precio<input type="number" min="1" value={storeEdit.price} onChange={e => setStoreEdit({ ...storeEdit, price: e.target.value })} /></label>
              <button className="primary-button" disabled={storeEditBusy} onClick={() => void saveStoreEdit()} type="button">GUARDAR CAMBIOS</button>
              <button className="secondary-button" disabled={storeEditBusy} onClick={() => setStoreEdit(null)} type="button">CANCELAR</button>
              {storeNotice && <p role="status">{storeNotice}</p>}
            </section>
          </div>}
          {storeUploadOpen && (
            <div className="summon-overlay" onClick={event => {
              if (event.target === event.currentTarget) setStoreUploadOpen(false)
            }}>
              <section className="store-upload-dialog" role="dialog" aria-modal="true" aria-labelledby="store-upload-title">
                <button className="card-lightbox-close" type="button" onClick={() => setStoreUploadOpen(false)} aria-label="Cerrar">×</button>
                <p className="eyebrow">PUBLICACIÓN COMPARTIDA</p>
                <h2 id="store-upload-title">Subir carta a Tienda</h2>
                <label>Carta de tu colección
                  <select value={storeCardKey} onChange={event => setStoreCardKey(event.target.value)}>
                    <option value="">Selecciona una carta</option>
                    {cardCatalog.map(({ key, card }) => <option value={key} key={key}>{card.name}</option>)}
                  </select>
                </label>
                <label>Imagen JPEG
                  <input ref={storeFileInput} type="file" accept="image/jpeg,.jpg,.jpeg" onChange={event => { const file = event.currentTarget.files?.[0] ?? null; setStoreImageFile(file) }} />
                  <small>Se aceptan imágenes JPEG de cualquier dimensión. La ilustración conservará sus proporciones y se adaptará al espacio de arte de la carta.</small>
                </label>
                <label>Precio en monedas
                  <input type="number" min="1" value={storeCardPrice} onChange={event => setStoreCardPrice(event.target.value)} />
                </label>
                <button className="primary-button" disabled={!storeCardKey || !storeImageFile} onClick={() => void uploadCardToStore()} type="button">PUBLICAR CARTA</button>
              </section>
            </div>
          )}
        </section>
      )}

      {screen === 'deck' && (
        <section className="editor-screen deck-screen">
          <div className="section-heading editor-heading">
            <div><p className="eyebrow">COLECCIÓN DE {(playerIdentity.name.trim() || "JUGADOR").toLocaleUpperCase("es")}</p><h2>Biblioteca</h2></div>
            <div className="deck-heading-actions">
              <button className="primary-button" onClick={saveDeck} type="button">GUARDAR DECK</button>
              <button className="secondary-button" onClick={goBack} type="button">← ATRÁS</button>
            </div>
          </div>
          <div className="store-tabs">
            <button type="button" className={libraryTab === 'collection' ? 'active' : ''} onClick={() => setLibraryTab('collection')}>MIS CARTAS · {availableCatalog.reduce((n, e) => n + ownedCardCount(e.card, e.key), 0)}</button>
            <button type="button" className={libraryTab === 'deck' ? 'active' : ''} onClick={() => setLibraryTab('deck')}>DECK DE DUELISTA · {activeDeckKeys.length}</button>
            <button type="button" className={libraryTab === 'search' ? 'active' : ''} onClick={() => { setLibraryTab('search'); setCardSearchText('') }}>BÚSQUEDA DE CARTAS</button>
          </div>
          {libraryTab === 'search' && (
            <section className="card-search-panel">
              <div className="deck-heading-actions">
                <button type="button" className="secondary-button" onClick={() => { setCardSearchMode('name'); setCardSearchText('') }}>NOMBRE</button>
                <button type="button" className="secondary-button" onClick={() => { setCardSearchMode('serial'); setCardSearchText('') }}>SERIAL</button>
              </div>
              <input aria-label="Buscar carta" placeholder={cardSearchMode === 'name' ? 'Buscar por nombre…' : 'Buscar por serial…'} value={cardSearchText} onChange={e => setCardSearchText(e.target.value)} />
              <div className="card-search-filters">
                <label>Tipo De Criatura
                  <select value={cardSearchRace} onChange={e => setCardSearchRace(e.target.value)}>
                    <option value="">Todos</option>
                    {creatureTypeOptions.map(option => <option key={option} value={option}>{option}</option>)}
                  </select>
                </label>
                <label>Atributo
                  <select value={cardSearchAttribute} onChange={e => setCardSearchAttribute(e.target.value)}>
                    <option value="">Todos</option>
                    {searchAttributeOptions.map(option => <option key={option} value={option}>{normalizeCardSearch(option) === 'divinidad' ? 'DIVINIDAD' : option.toLocaleUpperCase('es')}</option>)}
                  </select>
                </label>
                <label>Nivel
                  <select value={cardSearchLevel} onChange={e => setCardSearchLevel(e.target.value)}>
                    <option value="">Todos</option>
                    {searchLevelOptions.map(option => <option key={option} value={String(option)}>{option}</option>)}
                  </select>
                </label>
                {(cardSearchRace || cardSearchAttribute || cardSearchLevel || cardSearchText) && <button type="button" className="secondary-button" onClick={() => { setCardSearchText(''); setCardSearchRace(''); setCardSearchAttribute(''); setCardSearchLevel('') }}>LIMPIAR FILTROS</button>}
              </div>
              <div className="card-search-results">
                {librarySearchResults.map(({ key, card }) => (
                  <article key={key} className="card-search-result">
                    <CardView card={card} onClick={() => inspectCard(card, key)} /><b>{card.name}</b><small>Serial: {card.cardCode || key}</small>
                    <button type="button" onClick={() => setDeckCardPrompt({ card, key, add: true })} disabled={activeDeckEntries.filter(e => (e.card.cardType === 'fusion') === (card.cardType === 'fusion')).length >= (card.cardType === 'fusion' ? 10 : 40) || activeDeckKeys.filter(k => k === key).length >= Math.min(3, ownedCardCount(card, key))}>{'AGREGAR AL DECK'}</button>
                  </article>
                ))}
              </div>
            </section>
          )}
          {libraryTab !== 'search' && <div className="library-filter-row">
            <label>Buscar por nombre o serial<input type="search" value={libraryFilter} onChange={e => setLibraryFilter(e.target.value)} placeholder="Nombre o serial" /></label>
            <label>Ordenar cartas<select value={librarySort} onChange={e => setLibrarySort(e.target.value)}>
              <option value="name">Nombre: A–Z</option><option value="attack">Ataque: mayor a menor</option><option value="defense">Defensa: mayor a menor</option>
            </select></label>
          </div>}
          {libraryTab === 'collection' && <>
            <div className="base-card-type-counts library-card-type-counts" aria-label="Filtrar cartas de la biblioteca por categoría o rareza">
              {([
                ['normal', 'Normal'], ['effect', 'Efecto'], ['fusion', 'Fusión'], ['ritual', 'Ritual'],
                ['synchro', 'Sincronía'], ['xyz', 'Xyz'], ['link', 'Enlace'], ['pendulum', 'Péndulo'],
                ['spell', 'Mágicas'], ['trap', 'Trampas'],
              ] as const).map(([value, label]) => <button type="button" key={value} className={`base-card-filter ${libraryCardFilter?.kind === 'type' && libraryCardFilter.value === value ? 'active' : ''}`} aria-pressed={libraryCardFilter?.kind === 'type' && libraryCardFilter.value === value} onClick={() => setLibraryCardFilter(current => current?.kind === 'type' && current.value === value ? null : { kind: 'type', value })}>{label} <b>{libraryCardCounts[value]}</b></button>)}
              <span className="base-card-rarity-label">Rareza:</span>
              {([
                ['common', 'Común'], ['silver', 'Plata'], ['gold', 'Oro'],
              ] as const).map(([value, label]) => <button type="button" key={value} className={`base-card-filter rarity-filter rarity-${value} ${libraryCardFilter?.kind === 'rarity' && libraryCardFilter.value === value ? 'active' : ''}`} aria-pressed={libraryCardFilter?.kind === 'rarity' && libraryCardFilter.value === value} onClick={() => setLibraryCardFilter(current => current?.kind === 'rarity' && current.value === value ? null : { kind: 'rarity', value })}>{label} <b>{libraryCardCounts[value]}</b></button>)}
            </div>
            {libraryCardFilter && <p className="base-card-filter-status">Mostrando {visibleLibraryCards.length} cartas: {libraryCardFilter.kind === 'type' ? ({ normal: 'Normal', effect: 'Efecto', fusion: 'Fusión', ritual: 'Ritual', synchro: 'Sincronía', xyz: 'Xyz', link: 'Enlace', pendulum: 'Péndulo', spell: 'Mágicas', trap: 'Trampas' } as Record<string, string>)[libraryCardFilter.value] : ({ common: 'Común', silver: 'Plata', gold: 'Oro' } as Record<string, string>)[libraryCardFilter.value]} <button type="button" onClick={() => setLibraryCardFilter(null)}>Mostrar todas</button></p>}
          </>}
          {libraryTab === 'collection' && <div className="card-search-filters library-collection-filters">
            <label>Tipo De Criatura
              <select value={cardSearchRace} onChange={e => setCardSearchRace(e.target.value)}>
                <option value="">Todos</option>
                {creatureTypeOptions.map(option => <option key={option} value={option}>{option}</option>)}
              </select>
            </label>
            <label>Atributo
              <select value={cardSearchAttribute} onChange={e => setCardSearchAttribute(e.target.value)}>
                <option value="">Todos</option>
                {searchAttributeOptions.map(option => <option key={option} value={option}>{normalizeCardSearch(option) === 'divinidad' ? 'DIVINIDAD' : option.toLocaleUpperCase('es')}</option>)}
              </select>
            </label>
            <label>Nivel
              <select value={cardSearchLevel} onChange={e => setCardSearchLevel(e.target.value)}>
                <option value="">Todos</option>
                {searchLevelOptions.map(option => <option key={option} value={String(option)}>{option}</option>)}
              </select>
            </label>
            {(cardSearchRace || cardSearchAttribute || cardSearchLevel || libraryFilter) && <button type="button" className="secondary-button" onClick={() => { setLibraryFilter(''); setCardSearchRace(''); setCardSearchAttribute(''); setCardSearchLevel('') }}>LIMPIAR FILTROS</button>}
          </div>}
          {deckNotice && <p className="deck-notice" role="status">{deckNotice}</p>}
          <div className="inspect-layout">
            <div className="deck-columns">
              {libraryTab === 'deck' && (
                <section className="deck-column">
                  <h3>Deck activo <span>{activeDeckEntries.filter(e => e.card.cardType !== 'fusion').length} de 40</span></h3>
                  <p>Fusión: {activeDeckEntries.filter(e => e.card.cardType === 'fusion').length} de 10 · Se separa automáticamente durante el duelo.</p>
                  <p>Cartas que usarás en tus próximos duelos. Las de fusión se muestran al final, por separado.</p>
                  {activeDeckCards.length === 0 ? <p className="empty-collection">Tu Deck está vacío. Agrega cartas desde La Biblioteca.</p> : (
                    <>
                      <div className="deck-card-grid">
                        {activeDeckEntries.filter(e => e.card.cardType !== 'fusion').map(({ key, card }, index) => (
                          <article className="deck-card-item" key={`${key}-main-${index}`}>
                            <CardView card={card} compact onClick={() => inspectCard(card, key)} />
                            <button type="button" onClick={() => setDeckCardPrompt({ card, key, add: false })}>GESTIONAR CARTA</button>
                          </article>
                        ))}
                      </div>
                      <h3 className="fusion-deck-heading">MONSTRUOS DE FUSIÓN · {activeDeckEntries.filter(e => e.card.cardType === 'fusion').length} de 10</h3>
                      <div className="deck-card-grid">
                        {activeDeckEntries.filter(e => e.card.cardType === 'fusion').map(({ key, card }, index) => (
                          <article className="deck-card-item" key={`${key}-fusion-${index}`}>
                            <CardView card={card} compact onClick={() => inspectCard(card, key)} />
                            <button type="button" onClick={() => setDeckCardPrompt({ card, key, add: false })}>GESTIONAR CARTA</button>
                          </article>
                        ))}
                      </div>
                    </>
                  )}
                </section>
              )}
              {libraryTab === 'collection' && (
                <section className="deck-column">
                  <h3>Mis cartas <span>{availableCatalog.reduce((total, entry) => total + ownedCardCount(entry.card, entry.key), 0)}</span></h3>
                  <h3>Mi Deck <span>{activeDeckKeys.length}</span></h3>
                  {adminAuthenticated && <p>Cartas recibidas del administrador o compradas por el jugador.</p>}
                  {availableCatalog.length === 0 ? <p className="empty-collection">No tienes cartas disponibles en tu biblioteca.</p> : (
                    <div className="deck-card-grid">
                      {visibleLibraryCards.filter(({key, card}) => {
                        const q = normalizeCardSearch(libraryFilter).replace(/\s/g, '')
                        const textMatches = !q || [card.name, card.cardCode || key].some(v => normalizeCardSearch(v).replace(/\s/g, '').includes(q))
                        const raceMatches = !cardSearchRace || normalizeCardSearch(card.race || '') === normalizeCardSearch(cardSearchRace)
                        const attributeMatches = !cardSearchAttribute || normalizeCardSearch(card.element) === normalizeCardSearch(cardSearchAttribute)
                        const level = card.level ?? Math.max(1, Math.ceil(card.atk / 700))
                        const levelMatches = !cardSearchLevel || String(level) === cardSearchLevel
                        return textMatches && raceMatches && attributeMatches && levelMatches
                      }).sort((a, b) => librarySort === 'attack' ? b.card.atk - a.card.atk : librarySort === 'defense' ? b.card.def - a.card.def : a.card.name.localeCompare(b.card.name, 'es')).map(({ key, card }) => (
                        <article className="deck-card-item" key={key}>
                          <CardView card={card} compact onClick={() => inspectCard(card, key)} />
                          <small>Posees: {ownedCardCount(card, key)} · En tu Deck: {activeDeckKeys.filter(deckKey => deckKey === key).length}</small>
                          <div className="library-quantity">
                            <button type="button" aria-label="Quitar del deck" disabled={!activeDeckKeys.includes(key)} onClick={() => setActiveDeckKeys(current => current.filter((k, i) => k !== key || i !== current.indexOf(key)))}>−</button>
                            <span>{activeDeckKeys.filter(k => k === key).length}</span>
                            <button type="button" aria-label="Agregar al deck" disabled={activeDeckKeys.filter(k => k === key).length >= Math.min(3, ownedCardCount(card, key)) || activeDeckEntries.filter(e => (e.card.cardType === 'fusion') === (card.cardType === 'fusion')).length >= (card.cardType === 'fusion' ? 10 : 40)} onClick={() => setActiveDeckKeys(current => [...current, key])}>+</button>
                          </div>
                        </article>
                      ))}
                    </div>
                  )}
                </section>
              )}
            </div>
          </div>
          {deckCardPrompt && (
            <div className="summon-overlay">
              <section className="deck-card-dialog" role="dialog" aria-modal="true" aria-labelledby="deck-card-title">
                <CardView card={deckCardPrompt.card} fullSize />
                <div>
                  <p className="eyebrow">GESTIONAR CARTA</p>
                  <h2 id="deck-card-title">{deckCardPrompt.card.name}</h2>
                  <p>En el Deck: {activeDeckKeys.filter(k => k === deckCardPrompt.key).length} · Posees: {ownedCardCount(deckCardPrompt.card, deckCardPrompt.key)}</p>
                  <button type="button" disabled={activeDeckEntries.filter(e => (e.card.cardType === 'fusion') === (deckCardPrompt.card.cardType === 'fusion')).length >= (deckCardPrompt.card.cardType === 'fusion' ? 10 : 40) || activeDeckKeys.filter(k => k === deckCardPrompt.key).length >= Math.min(3, ownedCardCount(deckCardPrompt.card, deckCardPrompt.key))} onClick={() => toggleDeckCard(true)}>AGREGAR AL DECK</button>
                  <button type="button" disabled={!activeDeckKeys.includes(deckCardPrompt.key)} onClick={() => toggleDeckCard(false)}>QUITAR DEL DECK</button>
                  <button className="summon-cancel" type="button" onClick={() => setDeckCardPrompt(null)}>CERRAR</button>
                </div>
              </section>
            </div>
          )}
        </section>
      )}

      {!playerTestMode && screen === 'editor' && (
        <section className="editor-screen">
          <div className="section-heading editor-heading">
            <div><p className="eyebrow">TALLER PERSONAL</p><h2>Creador de cartas</h2></div>
            <div className="deck-heading-actions">
              <button className="secondary-button" onClick={() => navigateTo('deck')} type="button">Deck</button>
              <button className="secondary-button" type="button" onClick={() => { setCardSearchOpen(!cardSearchOpen); setCardSearchText('') }}>BÚSQUEDA DE CARTAS</button>
              <button className="secondary-button" onClick={goBack} type="button">← ATRÁS</button>
            </div>
          </div>

          {cardSearchOpen && <section className="card-search-panel">
            <div className="deck-heading-actions">
              <button className="secondary-button" type="button" onClick={() => { setCardSearchMode('name'); setCardSearchText('') }}>NOMBRE</button>
              <button className="secondary-button" type="button" onClick={() => { setCardSearchMode('serial'); setCardSearchText('') }}>SERIAL</button>
            </div>
            <input aria-label={cardSearchMode === 'name' ? 'Nombre de carta' : 'Número de serie'} placeholder={cardSearchMode === 'name' ? 'Buscar por nombre…' : 'Buscar por números del código…'} value={cardSearchText} onChange={e => setCardSearchText(e.target.value)} />
            <div className="card-search-filters">
              <label>Tipo De Criatura
                <select value={cardSearchRace} onChange={e => setCardSearchRace(e.target.value)}>
                  <option value="">Todos</option>
                  {creatureTypeOptions.map(option => <option key={option} value={option}>{option}</option>)}
                </select>
              </label>
              <label>Atributo
                <select value={cardSearchAttribute} onChange={e => setCardSearchAttribute(e.target.value)}>
                  <option value="">Todos</option>
                  {searchAttributeOptions.map(option => <option key={option} value={option}>{normalizeCardSearch(option) === 'divinidad' ? 'DIVINIDAD' : option.toLocaleUpperCase('es')}</option>)}
                </select>
              </label>
              <label>Nivel
                <select value={cardSearchLevel} onChange={e => setCardSearchLevel(e.target.value)}>
                  <option value="">Todos</option>
                  {searchLevelOptions.map(option => <option key={option} value={String(option)}>{option}</option>)}
                </select>
              </label>
              {(cardSearchRace || cardSearchAttribute || cardSearchLevel || cardSearchText) && <button type="button" className="secondary-button" onClick={() => { setCardSearchText(''); setCardSearchRace(''); setCardSearchAttribute(''); setCardSearchLevel('') }}>LIMPIAR FILTROS</button>}
            </div>
            <div className="card-search-results">
              {(hasCardSearchFilters ? cardCatalog.filter(({card, key}) => {
                const textMatches = !cardSearchText.trim() || (cardSearchMode === 'name'
                  ? normalizeCardSearch(cardSearchText).split(' ').filter(Boolean).every(word => normalizeCardSearch(card.name).includes(word))
                  : !!cardSearchText.replace(/\D/g, '') && (card.cardCode || '').replace(/\D/g, '').includes(cardSearchText.replace(/\D/g, '')))
                const raceMatches = !cardSearchRace || normalizeCardSearch(card.race || '') === normalizeCardSearch(cardSearchRace)
                const attributeMatches = !cardSearchAttribute || normalizeCardSearch(card.element) === normalizeCardSearch(cardSearchAttribute)
                const level = card.level ?? Math.max(1, Math.ceil(card.atk / 700))
                const levelMatches = !cardSearchLevel || String(level) === cardSearchLevel
                return textMatches && raceMatches && attributeMatches && levelMatches
              }) : []).map(({key, card}) => {
                  const owned = ownedCardCount(card, key)
                  const inDeck = activeDeckKeys.filter(k => k === key).length
                  return <article key={key} className="card-search-result">
                    <div className={owned ? '' : 'unowned-card'}><CardView card={card} onClick={() => inspectCard(card, key)} /></div>
                    <b>{card.name}</b><small>Serial: {card.cardCode || key}</small><span>En propiedad: {owned}</span>
                    <button type="button" className="secondary-button" disabled={!inDeck && (!owned || activeDeckEntries.filter(e => (e.card.cardType === 'fusion') === (card.cardType === 'fusion')).length >= (card.cardType === 'fusion' ? 10 : 40))} onClick={() => {
                      setActiveDeckKeys(current => current.includes(key) ? current.filter(k => k !== key) : owned > 0 ? [...current, key] : current)
                      setDeckNotice(inDeck ? 'Carta retirada del Deck activo. Guarda el Deck para confirmar.' : 'Carta añadida al Deck activo. Guarda el Deck para confirmar.')
                    }}>{inDeck ? 'QUITAR DEL DECK' : 'AL DECK'}</button>
                  </article>
                })}
            </div>
          </section>}
          {editorNotice && <p role="status">{editorNotice}</p>}
          <div className="inspect-layout"><div><section className="saved-cards">
            <div className="saved-heading base-cards-heading"><div><p className="eyebrow">ADMINISTRACIÓN</p><h3>Cartas base <span>{baseCards.length}</span></h3></div><div className="base-card-type-counts" aria-label="Filtrar cartas por categoría o rareza">
              {([
                ['normal', 'Normal'], ['effect', 'Efecto'], ['fusion', 'Fusión'], ['ritual', 'Ritual'],
                ['synchro', 'Sincronía'], ['xyz', 'Xyz'], ['link', 'Enlace'], ['pendulum', 'Péndulo'],
                ['spell', 'Mágicas'], ['trap', 'Trampas'],
              ] as const).map(([value, label]) => <button type="button" key={value} className={`base-card-filter ${baseCardFilter?.kind === 'type' && baseCardFilter.value === value ? 'active' : ''}`} aria-pressed={baseCardFilter?.kind === 'type' && baseCardFilter.value === value} onClick={() => setBaseCardFilter(current => current?.kind === 'type' && current.value === value ? null : { kind: 'type', value })}>{label} <b>{baseCardCounts[value]}</b></button>)}
              <span className="base-card-rarity-label">Rareza:</span>
              {([
                ['common', 'Común'], ['silver', 'Plata'], ['gold', 'Oro'],
              ] as const).map(([value, label]) => <button type="button" key={value} className={`base-card-filter rarity-filter rarity-${value} ${baseCardFilter?.kind === 'rarity' && baseCardFilter.value === value ? 'active' : ''}`} aria-pressed={baseCardFilter?.kind === 'rarity' && baseCardFilter.value === value} onClick={() => setBaseCardFilter(current => current?.kind === 'rarity' && current.value === value ? null : { kind: 'rarity', value })}>{label} <b>{baseCardCounts[value]}</b></button>)}
            </div></div>
            {baseCardFilter && <p className="base-card-filter-status">Mostrando {visibleBaseCards.length} cartas: {baseCardFilter.kind === 'type' ? ({ normal: 'Normal', effect: 'Efecto', fusion: 'Fusión', ritual: 'Ritual', synchro: 'Sincronía', xyz: 'Xyz', link: 'Enlace', pendulum: 'Péndulo', spell: 'Mágicas', trap: 'Trampas' } as Record<string, string>)[baseCardFilter.value] : ({ common: 'Común', silver: 'Plata', gold: 'Oro' } as Record<string, string>)[baseCardFilter.value]} <button type="button" onClick={() => setBaseCardFilter(null)}>Mostrar todas</button></p>}
            <div className="saved-grid base-cards-grid">
              {[...visibleBaseCards].reverse().map(card => {
                const key = card.savedKey ?? `base:${card.id}`
                const modified = key.startsWith('base:') && savedCards.some(saved => saved.savedKey === key)
                return <article className="saved-card" key={key}>
                  <CardView card={card} onClick={() => { inspectCard(card, key) }} />
                  <div className="saved-card-actions">
                    
                    {key.startsWith('base-created:') && <button type="button" onClick={() => deleteSavedCard({ ...card, savedKey: key })}>ELIMINAR</button>}
                    {modified && <button type="button" onClick={() => {
                      if (window.confirm(`¿Restaurar la carta original "${card.name}"?`)) {
                        if (persistSavedCards(savedCards.filter(saved => saved.savedKey !== key))) {
                          setEditorNotice('Carta base restaurada.')
                        }
                      }
                    }}>RESTAURAR</button>}
                  </div>
                </article>
              })}
            </div>
          </section>
          <section className="saved-cards">
            <div className="saved-heading"><div><p className="eyebrow">TU COLECCIÓN</p><h3>Cartas guardadas <span>{customCards.length}</span></h3></div></div>
            {customCards.length === 0
              ? <p className="empty-collection">Todavía no has guardado cartas.</p>
              : <div className="saved-grid">
                {customCards.map(card => (
                  <article className="saved-card" key={card.savedKey}>
                    <CardView card={card} onClick={() => { inspectCard(card, card.savedKey.startsWith('base:') || card.savedKey.startsWith('base-created:') ? card.savedKey : `custom:${card.savedKey}`) }} />
                    <div className="saved-card-actions">
                      
                      <button type="button" onClick={() => deleteSavedCard(card)}>ELIMINAR</button>
                    </div>
                  </article>
                ))}
              </div>}
          </section>
          </div>{cardInspector()}</div>
          <section className="editor-store-entry">
            <div><p className="eyebrow">MERCADO COMPARTIDO</p><h3>SUBIR A TIENDA</h3><p>Publica una carta de tu colección con una imagen de cualquier formato y un precio.</p></div>
            <button className="secondary-button" type="button" onClick={() => {
              setStoreNotice('')
              navigateTo('store')
              setStoreUploadOpen(true)
            }}>CARTA</button>
          </section>
        </section>
      )}

      {faceDownPreview && screen === 'duel' && (
        <div className="card-lightbox" onClick={event => {
          if (event.target === event.currentTarget) setFaceDownPreview(null)
        }}>
          <section className="card-lightbox-content face-down-preview" role="dialog" aria-modal="true" aria-label="Vista de carta boca abajo">
            <div className="card-lightbox-heading">
              <div><p className="eyebrow">CARTA BOCA ABAJO</p><h2>{faceDownPreview.name}</h2></div>
              <button type="button" className="card-lightbox-close" onClick={() => setFaceDownPreview(null)} aria-label="Cerrar vista de carta">×</button>
            </div>
            <div className="inspect-layout">
              <CardView card={faceDownPreview} fullSize onClick={() => setFaceDownPreview(null)} />
              {cardInspector(faceDownPreview)}
            </div>
            {playerBackrow.some(card => card.boardId === faceDownPreview.boardId) && canActivateBackrowNow(faceDownPreview) && (
              <button type="button" className="primary-button" onClick={event => {
                event.stopPropagation()
                const card = faceDownPreview
                setFaceDownPreview(null)
                activateBackrow(card, 'player')
              }}>ACTIVAR</button>
            )}
          </section>
        </div>
      )}

      {selectedCard && createPortal(
        <div
          className="card-lightbox"
          onClick={event => {
            if (event.target === event.currentTarget) setSelectedCard(null)
          }}
        >
          <section className="card-lightbox-content" role="dialog" aria-modal="true" aria-labelledby="card-lightbox-title">
            <div className="card-lightbox-heading">
              <div><p className="eyebrow">VISTA AMPLIADA</p><h2 id="card-lightbox-title">Detalles de la carta</h2></div>
              <button type="button" className="card-lightbox-close" onClick={() => setSelectedCard(null)} aria-label="Cerrar carta ampliada">×</button>
            </div>
            <div className="inspect-layout"><CardView card={selectedCard} fullSize />{cardInspector(selectedCard)}</div>
          </section>
        </div>
      , document.body)}

      {screen === 'duel' && (
        <section className="duel-screen" style={overrides[missions[stage]?.id]?.duelFieldImage ? { backgroundImage: 'url(' + overrides[missions[stage].id].duelFieldImage + '), radial-gradient(circle at 50% 45%,#24273a 0,#10131c 48%,#080a10 100%)', backgroundSize: 'cover', backgroundPosition: 'center' } : undefined}>
          <div className={'duel-field-atmosphere ' + (overrides[missions[stage]?.id]?.duelFieldSettings?.effects ?? []).map(effect => 'effect-' + effect).join(' ')} aria-hidden="true"><i /><i /><i /><i /><i /><i /><i /><i /></div>
          <DuelReactions key={stage} playerLp={playerLp} enemyLp={enemyLp} winner={winner} />
          <AttackIncreaseFx entries={[...playerField.map(card => ({ key: 'player-' + card.boardId, name: card.name, attack: effectiveAttack(card) })), ...enemyField.map(card => ({ key: 'enemy-' + card.boardId, name: card.name, attack: effectiveAttack(card) }))]} />
          <aside className="duel-sidebar">
            <div className="duel-sidebar-heading"><button onClick={goBack} type="button">← ATRÁS</button>
            <p>DESAFÍO</p><h3>{rivals[stage].name}</h3></div>
            <div className="duel-rival-profile">
              <img key={rivalHit} className={rivalHit ? "rival-hit" : ""} src={rivalImage(stage)} alt={`Retrato de ${rivals[stage].enemy}`} />
              <span>OPONENTE · IA</span><b>{rivals[stage].enemy}</b>
              <div className="rival-duel-stats"><strong><CountingLp value={enemyLp} /> LP</strong><div className="life-bar"><i style={{ width: `${enemyLp / 80}%` }} /></div><span>MANO: {enemyHand.length} CARTAS</span><span>MAZO: {enemyDeck.length} CARTAS</span></div>
            </div>
            <div className="duel-deck-stack enemy-deck-stack" aria-label="Mazo del oponente"><span>MAZO</span><div className="card card-back" /></div>
            <div className="duel-deck-stack" aria-label="Fusión del oponente, privada"><span>FUSIÓN · {enemyFusion.length}</span><div className="card card-back" /></div>
            <button type="button" className="duel-deck-stack grave-stack" onClick={() => setGraveView('enemy')}><span>CEMENTERIO · {enemyGraveyard.length}</span><div className="grave-stack-art">{enemyGraveyard.length ? <CardView card={enemyGraveyard[enemyGraveyard.length - 1]} disabled compact /> : 'Vacío'}</div></button>
          </aside>
          <div className="duel-board" style={{ transform: 'translateY(' + (overrides[missions[stage]?.id]?.duelFieldSettings?.verticalOffset ?? 0) + 'px)' }}>
            {overrides[missions[stage]?.id]?.duelFieldName && <div className="duel-field-name">{overrides[missions[stage].id].duelFieldName}</div>}
            <div className="life-row enemy-life">

              <span>LP</span><b><CountingLp value={enemyLp} /></b>
              <div className="life-bar"><i style={{ width: `${enemyLp / 80}%` }}></i></div></div>
            <div className="field backrow-field enemy-backrow" aria-label="Cinco zonas de mágicas y trampas del rival" style={{ gap: (overrides[missions[stage]?.id]?.duelFieldSettings?.zoneGap ?? 12) + 'px', transform: 'translate(' + (overrides[missions[stage]?.id]?.duelFieldSettings?.backrowX ?? 0) + 'px,' + (overrides[missions[stage]?.id]?.duelFieldSettings?.backrowY ?? 0) + 'px) scale(' + ((overrides[missions[stage]?.id]?.duelFieldSettings?.backrowScale ?? 100) / 100) + ')' }}>
              {Array.from({ length: 5 }, (_, index) => {
                const card = enemyBackrowSlots[index]
                return <div className={`board-slot ${card ? 'filled' : ''}`} key={index}
                  onClick={() => {
                     if (!card || card.faceDown) return
                     setSelectedFieldCard(card)
                   }}
                   style={card && !card.faceDown ? { cursor: 'pointer' } : undefined}>
                  <SlotFx card={card} graveyard={enemyGraveyard} />
                  {card && <CardView key={card.boardId} card={card} compact faceDown={card.faceDown} onClick={() => {
                    if (!card.faceDown) setSelectedFieldCard(card)
                  }} />}
                </div>
              })}
            </div>
            <div className="field monster-field enemy-field" aria-label="Cinco zonas de monstruos del rival" style={{ gap: (overrides[missions[stage]?.id]?.duelFieldSettings?.zoneGap ?? 12) + 'px', transform: 'translate(' + (overrides[missions[stage]?.id]?.duelFieldSettings?.monsterX ?? 0) + 'px,' + (overrides[missions[stage]?.id]?.duelFieldSettings?.monsterY ?? 0) + 'px) scale(' + ((overrides[missions[stage]?.id]?.duelFieldSettings?.monsterScale ?? 100) / 100) + ')' }}>
              {playerBackrow.some(c => isRevealingSwords(c) && !c.faceDown) && <div className="revealing-swords-effect" aria-hidden="true">{Array.from({ length: 5 }, (_, i) => <span className="light-sword" key={i} style={{ animationDelay: (i * -0.22) + "s" }}><svg viewBox="0 0 120 620" role="presentation"><defs><linearGradient id={"swordBlade"+i} x1="0" x2="1"><stop stopColor="#7a4c18"/><stop offset=".18" stopColor="#fff1a0"/><stop offset=".42" stopColor="#fff"/><stop offset=".58" stopColor="#d9faff"/><stop offset=".82" stopColor="#fff0a0"/><stop offset="1" stopColor="#81521b"/></linearGradient><linearGradient id={"swordGold"+i} x1="0" x2="1"><stop stopColor="#71400c"/><stop offset=".25" stopColor="#f4c65c"/><stop offset=".5" stopColor="#fff2b0"/><stop offset=".72" stopColor="#d99b35"/><stop offset="1" stopColor="#63380d"/></linearGradient><linearGradient id={"swordGlow"+i} x1="0" y1="0" x2="0" y2="1"><stop stopColor="#fff"/><stop offset=".45" stopColor="#c9f7ff"/><stop offset="1" stopColor="#75bfff"/></linearGradient></defs><path className="sword-aura" d="M60 8 L91 435 L60 594 L29 435Z"/><path className="sword-blade" d="M60 10 L78 425 L60 570 L42 425Z" fill={"url(#swordBlade"+i+")"}/><path d="M60 35 L65 422 L60 526 L55 422Z" fill={"url(#swordGlow"+i+")"} opacity=".8"/><path className="sword-rune" d="M60 130l-8 15 8 15 8-15z M60 220l-6 12 6 12 6-12z M60 310l-5 10 5 10 5-10z" fill="#fff" opacity=".9"/><path d="M47 414 Q60 430 73 414 L82 448 Q60 467 38 448Z" fill={"url(#swordGold"+i+")"} stroke="#fff0a4" strokeWidth="3"/><path d="M15 430 Q60 451 105 430 L99 458 Q60 481 21 458Z" fill={"url(#swordGold"+i+")"} stroke="#fff1a4" strokeWidth="4"/><path d="M60 448 L60 550" stroke="#fff0b2" strokeWidth="13"/><path d="M60 448 L60 550" stroke="#805018" strokeWidth="4"/><path d="M60 542 Q91 565 60 606 Q29 565 60 542Z" fill={"url(#swordGold"+i+")"} stroke="#fff4c0" strokeWidth="4"/><circle cx="60" cy="458" r="11" fill="#8beaff" stroke="#fff" strokeWidth="4"/></svg><i className="sword-sparkle"/><i className="sword-sparkle second"/></span>)}</div>}
              {Array.from({ length: 5 }, (_, index) => {
                const card = enemyField.find(item => (item.fieldSlot ?? enemyField.indexOf(item)) === index)
                return <div className={`board-slot ${card?.position === 'defense' ? 'defense-slot' : ''} ${card ? 'filled' : ''}`} key={index}>
                  <SlotFx card={card} graveyard={enemyGraveyard} />
                  {card && <CardView key={card.boardId} card={card} liveAtk={ascendedMageAttack(card)} liveDef={effectiveDefense(card)} compact liveStats faceDown={card.faceDown} effectReady={canActivateMonsterEffect(card, 'enemy')} onClick={attackTargeting ? () => selectAttackTarget(card) : card.faceDown ? undefined : () => setSelectedFieldCard(card)} />}

                  {card && raigekiStrike && raigekiTargets.current.includes(card.boardId) && <div className="raigeki-strike" aria-hidden="true">
                    <svg className="raigeki-main-bolt" viewBox="0 0 100 160" preserveAspectRatio="none"><path className="raigeki-bolt" d="M58 -35 L30 40 L52 40 L29 100 L48 91 L39 145 L79 69 L57 74 L75 19 L54 24 L76 -35 Z"/><path className="raigeki-bolt-secondary" d="M8 -15 L35 45 L19 48 L52 111 L40 72 L61 75 L38 15 L52 20 L29 -20Z"/><path className="raigeki-bolt-secondary third" d="M91 -20 L65 39 L82 43 L55 105 L69 70 L48 75 L72 14 L57 18 L81 -25Z"/><path className="raigeki-branch" d="M48 35 L15 58 L30 61 L4 91"/><path className="raigeki-branch" d="M57 48 L88 70 L72 75 L98 105"/><path className="raigeki-branch" d="M42 82 L18 105 L34 108 L20 135"/><path className="raigeki-branch" d="M62 90 L83 112 L69 116 L84 143"/></svg>
                    <span className="raigeki-impact"/><span className="raigeki-wave"/><span className="raigeki-core"/><span className="raigeki-shards">{Array.from({ length: 24 }, (_, shard) => <i key={shard}/>)}</span>
                  </div>}
                </div>
              })}
            </div>
            {attackTargeting && <div className="phase-bar"><b>Selecciona un monstruo rival para atacar</b><button type="button" onClick={() => setAttackTargeting(null)}>Cancelar</button></div>}
            <div className={`phase-bar ${turn}`}><span>TURNO TOTAL {totalTurnCount}</span><b>{phase}</b></div>
            <div className="field monster-field player-field" aria-label="Cinco zonas de monstruos del jugador" style={{ gap: (overrides[missions[stage]?.id]?.duelFieldSettings?.zoneGap ?? 12) + 'px', transform: 'translate(' + (overrides[missions[stage]?.id]?.duelFieldSettings?.monsterX ?? 0) + 'px,' + (overrides[missions[stage]?.id]?.duelFieldSettings?.monsterY ?? 0) + 'px) scale(' + ((overrides[missions[stage]?.id]?.duelFieldSettings?.monsterScale ?? 100) / 100) + ')' }}>
              {enemyBackrow.some(c => isRevealingSwords(c) && !c.faceDown) && <div className="revealing-swords-effect" aria-hidden="true">{Array.from({ length: 5 }, (_, i) => <span className="light-sword" key={i} style={{ animationDelay: (i * -0.22) + "s" }}><svg viewBox="0 0 120 620" role="presentation"><defs><linearGradient id={"swordBlade"+i} x1="0" x2="1"><stop stopColor="#7a4c18"/><stop offset=".18" stopColor="#fff1a0"/><stop offset=".42" stopColor="#fff"/><stop offset=".58" stopColor="#d9faff"/><stop offset=".82" stopColor="#fff0a0"/><stop offset="1" stopColor="#81521b"/></linearGradient><linearGradient id={"swordGold"+i} x1="0" x2="1"><stop stopColor="#71400c"/><stop offset=".25" stopColor="#f4c65c"/><stop offset=".5" stopColor="#fff2b0"/><stop offset=".72" stopColor="#d99b35"/><stop offset="1" stopColor="#63380d"/></linearGradient><linearGradient id={"swordGlow"+i} x1="0" y1="0" x2="0" y2="1"><stop stopColor="#fff"/><stop offset=".45" stopColor="#c9f7ff"/><stop offset="1" stopColor="#75bfff"/></linearGradient></defs><path className="sword-aura" d="M60 8 L91 435 L60 594 L29 435Z"/><path className="sword-blade" d="M60 10 L78 425 L60 570 L42 425Z" fill={"url(#swordBlade"+i+")"}/><path d="M60 35 L65 422 L60 526 L55 422Z" fill={"url(#swordGlow"+i+")"} opacity=".8"/><path className="sword-rune" d="M60 130l-8 15 8 15 8-15z M60 220l-6 12 6 12 6-12z M60 310l-5 10 5 10 5-10z" fill="#fff" opacity=".9"/><path d="M47 414 Q60 430 73 414 L82 448 Q60 467 38 448Z" fill={"url(#swordGold"+i+")"} stroke="#fff0a4" strokeWidth="3"/><path d="M15 430 Q60 451 105 430 L99 458 Q60 481 21 458Z" fill={"url(#swordGold"+i+")"} stroke="#fff1a4" strokeWidth="4"/><path d="M60 448 L60 550" stroke="#fff0b2" strokeWidth="13"/><path d="M60 448 L60 550" stroke="#805018" strokeWidth="4"/><path d="M60 542 Q91 565 60 606 Q29 565 60 542Z" fill={"url(#swordGold"+i+")"} stroke="#fff4c0" strokeWidth="4"/><circle cx="60" cy="458" r="11" fill="#8beaff" stroke="#fff" strokeWidth="4"/></svg><i className="sword-sparkle"/><i className="sword-sparkle second"/></span>)}</div>}
              {Array.from({ length: 5 }, (_, index) => {
                const card = playerField.find(item => (item.fieldSlot ?? playerField.indexOf(item)) === index)
                const hasAttacked = card ? attackedCardIds.includes(card.boardId) : false
                return <div className={`board-slot ${card?.position === 'defense' ? 'defense-slot' : ''} ${card ? 'filled' : ''} ${hasAttacked ? 'has-attacked' : ''}`} key={index} onClick={() => {
                  if (card?.faceDown) setFaceDownPreview(card)
                }}>
                  <SlotFx card={card} graveyard={playerGraveyard} />
                  {card && <CardView key={card.boardId} card={card} liveAtk={ascendedMageAttack(card)} liveDef={effectiveDefense(card)} compact liveStats faceDown={card.faceDown} effectReady={canActivateMonsterEffect(card, 'player')} onClick={() => card.faceDown ? setFaceDownPreview(card) : setSelectedFieldCard(card)} />}
                </div>
              })}
            </div>
            <div className="field backrow-field player-backrow" aria-label="Cinco zonas de mágicas y trampas del jugador" style={{ gap: (overrides[missions[stage]?.id]?.duelFieldSettings?.zoneGap ?? 12) + 'px', transform: 'translate(' + (overrides[missions[stage]?.id]?.duelFieldSettings?.backrowX ?? 0) + 'px,' + (overrides[missions[stage]?.id]?.duelFieldSettings?.backrowY ?? 0) + 'px) scale(' + ((overrides[missions[stage]?.id]?.duelFieldSettings?.backrowScale ?? 100) / 100) + ')' }}>
              {Array.from({ length: 5 }, (_, index) => {
                const card = playerBackrowSlots[index]
                return <div className={`board-slot ${card ? 'filled' : ''}`} key={index}
                  onClick={() => {
                    if (!card) return
                    if (card.faceDown) setFaceDownPreview(card)
                    else setSelectedFieldCard(card)
                  }}
                  style={card ? { cursor: 'pointer' } : undefined}>
                  <SlotFx card={card} graveyard={playerGraveyard} />
                  {card && <CardView key={card.boardId} card={card} compact faceDown={card.faceDown} />}
                </div>
              })}
            </div>
            <div className="life-row player-life">

              <span>LP</span><b><CountingLp value={playerLp} /></b>
              <div className="life-bar"><i style={{ width: `${playerLp / 80}%` }}></i></div></div>
          </div>
          <aside className="player-sidebar">
            <div className="player-duel-profile">
              <div className="player-avatar" aria-label="Personaje del jugador">{playerIdentity.image ? <img src={playerIdentity.image} alt={playerIdentity.name || "Tu personaje"} /> : "♙"}</div>
              <span>DUELISTA · JUGADOR</span><b>{playerIdentity.name.trim() || 'Tu duelista'}</b>
              <div className="rival-duel-stats"><strong><CountingLp value={playerLp} /> LP</strong><div className="life-bar"><i style={{ width: `${playerLp / 80}%` }} /></div><span>MANO: {playerHand.length} CARTAS</span><span>MAZO: {playerDeck.length} CARTAS</span></div>
            </div>
            <div className="duel-deck-stack" aria-label="Tu mazo"><span>MAZO</span><div className="card card-back" /></div>
            <button type="button" className="duel-deck-stack" onClick={() => { setFusionChoice(false); setFusionTarget(null); setFusionMaterials([]); setFusionInspect(null); setFusionOffset(0); setFusionView(true) }}><span>FUSIÓN · {playerFusion.length}/10</span><div className="card card-back" /></button>
            <button type="button" className="duel-deck-stack grave-stack" onClick={() => setGraveView('player')}><span>CEMENTERIO · {playerGraveyard.length}</span><div className="grave-stack-art">{playerGraveyard.length ? <CardView card={playerGraveyard[playerGraveyard.length - 1]} disabled compact /> : 'Vacío'}</div></button>
          </aside>
          {fusionView && <div className="summon-overlay" onClick={e => { if (e.target === e.currentTarget && !fusionChoice) { setFusionView(false); setFusionChoice(false); setFusionTarget(null); setFusionMaterials([]) } }}>
            <section className="deck-card-dialog fusion-dialog" style={{ transform: `translateY(${fusionOffset}px)` }} role="dialog" aria-modal="true" aria-label="Tu mazo de fusión">
              <div className="fusion-drag-handle" onPointerDown={e => { if (e.button !== 0) return; fusionDrag.current = { y: e.clientY, offset: fusionOffset }; e.currentTarget.setPointerCapture(e.pointerId) }} onPointerMove={e => { if (fusionDrag.current) setFusionOffset(Math.max(-window.innerHeight * .3, Math.min(window.innerHeight * .3, fusionDrag.current.offset + e.clientY - fusionDrag.current.y))) }} onPointerUp={() => { fusionDrag.current = null }} onPointerCancel={() => { fusionDrag.current = null }}></div>
              <h2 className="fusion-external-title">{fusionChoice ? 'Selecciona un monstruo de fusión' : 'Tu mazo de fusión'}</h2>
              {fusionChoice && !fusionTarget && availableFusionTargets.length === 0 && <p>No puedes invocar por Fusión todavía: no tienes todos los materiales requeridos en tu mano o en el campo.</p>}
              {fusionChoice && !fusionTarget && <button type="button" className="fusion-back-button" onClick={() => { setFusionView(false); setFusionChoice(false); setFusionTarget(null); setFusionMaterials([]); setFusionInspect(null); setFusionOffset(0) }}>ATRÁS</button>}
              {!fusionTarget && <div className="deck-card-grid">{(fusionChoice ? availableFusionTargets : playerFusion).map(card => <article className="deck-card-item" key={card.boardId}>
                <CardView card={card} compact onClick={() => setFusionInspect(card)} />
                {fusionChoice && <button type="button" onClick={() => { setFusionTarget(card); setFusionMaterials([]); setFusionInspect(null) }}>SELECCIONAR FUSIÓN</button>}
              </article>)}</div>}
              {fusionChoice && fusionTarget && <div className="fusion-material-panel">
                <h3>Materiales para {fusionTarget.name}</h3>
                <p>Selecciona únicamente los materiales exactos indicados en esta carta, disponibles en tu mano o en el campo.</p>
                <div className="fusion-invocation-summary">
                  <div className="fusion-selected-materials">
                    {fusionCandidates.filter(card => fusionMaterials.includes(card.boardId)).map(card => <div key={card.boardId}>
                      <CardView card={card} compact onClick={() => setFusionInspect(card)} />
                      <button type="button" onClick={() => setFusionMaterials(current => current.filter(id => id !== card.boardId))}>QUITAR MATERIAL</button>
                    </div>)}
                  </div>
                  <div className="fusion-position-choice">
                    <h3>Elige la posición de invocación:</h3>
                    <button type="button" disabled={!fusionMaterialsValid || playerField.filter(c => !fusionMaterials.includes(c.boardId)).length >= 5} onClick={() => completePolymerization('attack')}>INVOCAR EN ATAQUE</button>
                    <button type="button" disabled={!fusionMaterialsValid || playerField.filter(c => !fusionMaterials.includes(c.boardId)).length >= 5} onClick={() => completePolymerization('defense')}>INVOCAR EN DEFENSA</button>
                  </div>
                  <div className="fusion-result-preview">
                    <CardView card={fusionTarget} compact onClick={() => setFusionInspect(fusionTarget)} />
                  </div>
                </div>
                <h3>Materiales permitidos para esta Fusión</h3>
                <div className="deck-card-grid">{fusionCandidates.filter(card => !fusionMaterials.includes(card.boardId) && !!fusionTarget && isFusionMaterialEligible(fusionTarget, card)).map(card => <article className="deck-card-item" key={card.boardId}>
                  <CardView card={card} compact onClick={() => setFusionInspect(card)} />
                  <p>{playerHand.some(c => c.boardId === card.boardId) ? 'Mano' : 'Campo'}</p>
                  <button type="button" onClick={() => setFusionMaterials(current => current.includes(card.boardId) ? current.filter(id => id !== card.boardId) : [...current, card.boardId])}>{fusionMaterials.includes(card.boardId) ? 'QUITAR MATERIAL' : 'USAR MATERIAL'}</button>
                </article>)}</div>
                <button type="button" onClick={() => { setFusionTarget(null); setFusionMaterials([]) }}>VOLVER</button>
              </div>}
              {!fusionChoice && <button type="button" onClick={() => { setFusionView(false); setFusionChoice(false); setFusionInspect(null); setFusionTarget(null); setFusionMaterials([]) }}>CERRAR</button>}
            </section></div>}
          {fusionInspect && fusionView && <div className="fusion-preview-overlay" onClick={() => setFusionInspect(null)} role="dialog" aria-modal="true" aria-label="Vista ampliada de la carta"><div className="fusion-preview-card"><CardView card={fusionInspect} fullSize onClick={() => setFusionInspect(null)} /></div></div>}
          <section className="enemy-hand-panel" aria-label="Mano del oponente">
            <div className="enemy-hand">{enemyHand.map(card => <CardView key={card.boardId} card={card} faceDown disabled />)}
              {drawAnimation?.side === 'enemy' && <div className="card card-back incoming-enemy-card" />}</div>
          </section>
          <section className={`hand-panel ${drawAnimation?.side === 'player' ? 'drawing-player' : ''}`} aria-label="Mano del jugador">
            <div className="phase-actions">
              {phase === 'Preparación'
                ? <button type="button" disabled={turn !== 'player'} onClick={() => setPhase('Batalla')}>FASE BATALLA</button>
                : <button type="button" onClick={endTurn}>TERMINAR TURNO</button>}
            </div>
            <p>TURNO · {playerTurnNumber} <span>· {playerHand.length} CARTAS</span></p>
            <div className="hand">{playerHand.map(card => <CardView key={card.boardId} card={card}
              onClick={() => {
                setSelectedFieldCard(card)
                if (turn === 'player' && phase === 'Preparación') chooseHandCard(card)
              }} />)}</div>
            <div className="battle-log"><span>REGISTRO</span><p>{log}</p></div>
          </section>
          {ascendedMagePicker && selectedFieldCard && isAscendedMage(selectedFieldCard) && !ascendedMageChoice && <div className="summon-overlay" onClick={event => { if (event.target === event.currentTarget) setAscendedMagePicker(false) }}><section className="deck-card-dialog fusion-dialog mage-effect-dialog" role="dialog" aria-modal="true" aria-label="Invocar monstruo con Maga Luminosa-Ascendida"><h2>ELIGE UN MONSTRUO PARA INVOCAR</h2><p>Desde tu Deck o Deck Extra. Solo Guerrero o Lanzador De Conjuros.</p><div className="deck-card-grid">{ascendedMageCandidates.map(card => <article className="deck-card-item" key={card.boardId}><CardView card={card} compact onClick={() => setFusionInspect(card)} /><p>{playerFusion.some(item => item.boardId === card.boardId) ? 'Deck Extra' : 'Deck'}</p><button type="button" onClick={() => summonByAscendedMage(card)}>INVOCAR</button></article>)}</div><button type="button" onClick={() => setAscendedMagePicker(false)}>ATRÁS</button></section></div>}
          {ascendedMageChoice && <div className="special-choice-overlay" role="dialog" aria-label="Posición de invocación especial"><div className="special-choice-panel"><strong>¡INVOCACIÓN ESPECIAL!</strong><div className="special-choice-card"><CardView card={ascendedMageChoice} fullSize disabled /></div><p>{ascendedMageChoice.name}</p><button onClick={() => confirmAscendedMageSummon('attack')}>ATAQUE</button><button onClick={() => confirmAscendedMageSummon('defense')}>DEFENSA</button><button onClick={() => setAscendedMageChoice(null)}>ATRÁS</button></div></div>}
          {graveView && <div className="summon-overlay" onClick={e => { if (e.target === e.currentTarget) { setGraveView(null); setGravePreview(false); setSelectedFieldCard(null) } }}><section className="deck-card-dialog graveyard-dialog" role="dialog" aria-modal="true" aria-label="Cementerio"><h2>CEMENTERIO · {graveView === 'player' ? 'TUYO' : 'OPONENTE'}</h2>
            {(graveView === 'player' ? playerGraveyard : enemyGraveyard).length === 0 && <p>Vacío</p>}
            <div className="deck-card-grid">{(graveView === 'player' ? playerGraveyard : enemyGraveyard).map(card => <article className="deck-card-item" key={card.boardId}><CardView card={card} compact onClick={() => { setGravePreview(true); setSelectedFieldCard(card) }} /></article>)}</div>
            <button type="button" onClick={() => { setGraveView(null); setGravePreview(false); setSelectedFieldCard(null) }}>CERRAR</button></section></div>}
          {timeWizardChoice && <div className="summon-overlay"><section className="deck-card-dialog" role="dialog" aria-modal="true" aria-label="Mago del Tiempo"><h2>MAGO DEL TIEMPO</h2><div className="time-choice-emblem" aria-hidden="true">◷</div><p>Elige el resultado de la moneda.</p><div className="time-choice-options"><button type="button" onClick={() => resolveTimeWizard(timeWizardChoice, 'cara')}>☀ CARA</button><button type="button" onClick={() => resolveTimeWizard(timeWizardChoice, 'cruz')}>☾ CRUZ</button></div><button type="button" onClick={() => setTimeWizardChoice(null)}>CANCELAR</button></section></div>}
          {selectedFieldCard && (
            <div className="card-lightbox" onClick={event => {
              if (event.target === event.currentTarget) {
                if (gravePreview) { setSelectedFieldCard(null); setGravePreview(false); return }
                setPendingCardAction(current => current?.source === 'hand' && current.card.boardId === selectedFieldCard.boardId ? null : current)
                setSelectedFieldCard(null)
              }
            }}>
              <section className="field-card-dialog" role="dialog" aria-modal="true" aria-labelledby="field-card-title">
                <div className="card-lightbox-heading">
                  <div><p className="eyebrow">{gravePreview ? 'CARTA DEL CEMENTERIO' : 'CARTA EN EL CAMPO'}</p><h2 id="field-card-title">{selectedFieldCard.name}</h2></div>
                  <button type="button" className="card-lightbox-close" onClick={() => {
                    if (gravePreview) { setGravePreview(false); setSelectedFieldCard(null); return }
                    setPendingCardAction(current => current?.source === 'hand' && current.card.boardId === selectedFieldCard.boardId ? null : current)
                    setSelectedFieldCard(null)
                  }} aria-label="Cerrar carta ampliada">×</button>
                </div>
                <div className="inspect-layout">
                  <CardView card={selectedFieldCard} liveAtk={ascendedMageAttack(selectedFieldCard)} liveDef={effectiveDefense(selectedFieldCard)} fullSize liveStats />
                  <aside className="card-inspector" aria-live="polite">
                    <p className="eyebrow">INFORMACIÓN DE LA CARTA</p>
                    <h2>{selectedFieldCard.name}</h2>
                    <p><b>Tipo:</b> {selectedFieldCard.cardType === 'fusion' ? 'Monstruo de Fusión' : CARD_TYPE_LABELS[selectedFieldCard.cardType]}</p>
                    <p><b>Atributo:</b> {selectedFieldCard.element.toLocaleUpperCase()}</p>
                    {isMonsterType(selectedFieldCard.cardType) && <>
                      <p><b>Tipo de criatura:</b> {selectedFieldCard.race || 'Sin especificar'}</p>
                      <p><b>Nivel:</b> {selectedFieldCard.level ?? Math.max(1, Math.ceil(selectedFieldCard.atk / 700))} estrellas</p>
                      <p className="inspector-stats"><b>ATQ:</b> {ascendedMageAttack(selectedFieldCard).toLocaleString()} <b>DEF:</b> {effectiveDefense(selectedFieldCard).toLocaleString()}</p>
                    </>}
                    <p className="inspector-description-title"><b>{selectedFieldCard.cardType === 'fusion' ? 'Materiales' : 'Descripción / Efecto'}:</b></p>
                    <p className="inspector-description">{selectedFieldCard.effect}</p>
                    {!gravePreview && normalizeCardSearch(selectedFieldCard.name).replace(/\s/g, '') === 'magodeltiempo' && playerField.some(c => c.boardId === selectedFieldCard.boardId && !c.faceDown) && <button type="button" disabled={turn !== 'player' || phase !== 'Preparación' || timeWizardUsedTurn.current.player === totalTurnCount} onClick={() => { setTimeWizardChoice(selectedFieldCard); setSelectedFieldCard(null) }}>ACTIVAR EFECTO</button>}
                    {!gravePreview && selectedFieldCard.name === 'Maga Oscura Superior' && playerField.some(c => c.boardId === selectedFieldCard.boardId) && !selectedFieldCard.faceDown && <button type="button" disabled={turn !== 'player' || phase !== 'Preparación' || !playerDeck.some(c => c.cardType === 'spell') || superiorMageDrawUsedTurn.current === playerTurnNumber} onClick={() => {
                      if (superiorMageDrawUsedTurn.current === playerTurnNumber) { setLog('Maga Oscura Superior solo puede activar este efecto una vez por turno.'); return }
                      const spell = playerDeck.find(c => c.cardType === 'spell')
                      if (!spell) return
                      superiorMageDrawUsedTurn.current = playerTurnNumber
                      const source = selectedFieldCard
                      setSelectedFieldCard(null)
                      revealEffect(source, () => {
                        setPlayerDeck(current => current.filter(c => c.boardId !== spell.boardId))
                        setPlayerHand(current => [...current, spell])
                        setDrawAnimation({ side: 'player', card: spell })
                        setLog(source.name + ' robó ' + spell.name + ' del Deck. No puede volver a activar este efecto hasta tu próximo turno.')
                      })
                    }}>ACTIVAR EFECTO</button>}
                    {!gravePreview && isAscendedMage(selectedFieldCard) && <button type="button" disabled={turn !== 'player' || phase !== 'Preparación' || playerField.length >= 5 || ascendedMageCandidates.length === 0} onClick={() => setAscendedMagePicker(true)}>ACTIVAR EFECTO</button>}
                    {selectedFieldCard.cardCode && <p><b>Código impreso en la imagen:</b> {selectedFieldCard.cardCode}</p>}
                    <p className="inspector-serial"><b>Serial:</b> {selectedFieldCard.serial || 'Sin registrar'}</p>
                    <p><b>Edición:</b> {selectedFieldCard.edition || 'Sin registrar'}</p>
                    {!gravePreview && pendingCardAction?.source === 'hand' && pendingCardAction.card.boardId === selectedFieldCard.boardId && <div className="card-action-buttons">
                      {pendingCardAction.actions.map(action => <button key={action} type="button" onClick={() => {
                        resolvePendingCardAction(action)
                        setSelectedFieldCard(null)
                      }}>
                        {{ attack: 'ATAQUE', defense: 'DEFENSA', activate: 'ACTIVAR', set: 'COLOCAR', special: 'INVOCAR ESPECIAL' }[action]}
                      </button>)}
                    </div>}
                  </aside>
                </div>
                {!gravePreview && playerField.some(card => card.boardId === selectedFieldCard.boardId)
                  && turn === 'player' && phase === 'Preparación'
                  && (selectedFieldCard.positionTurn ?? 0) < playerTurnNumber
                  && !selectedFieldCard.positionLocked
                  && <button className="primary-button field-card-attack" type="button" onClick={() => {
                    if (selectedFieldCard.positionLocked) { setLog('Jarra de Captura de Dragones impide cambiar la posición de este monstruo.'); return }
                    const nextPosition = selectedFieldCard.position === 'defense' ? 'attack' : 'defense'
                    setPlayerField(current => current.map(card => card.boardId === selectedFieldCard.boardId
                      ? { ...card, position: nextPosition, faceDown: false, positionTurn: playerTurnNumber } : card))
                    setLog(`${selectedFieldCard.name} cambió a posición de ${nextPosition === 'attack' ? 'ataque' : 'defensa'}.`)
                    if (selectedFieldCard.name.trim().toLocaleLowerCase() === 'sabiduría manchada' && selectedFieldCard.position === 'attack' && nextPosition === 'defense') {
                      const source = selectedFieldCard
                      revealEffect(source, () => startDeckShuffle('player', source.name))
                    }
                    setSelectedFieldCard(null)
                  }}>CAMBIAR A {selectedFieldCard.position === 'defense' ? 'ATAQUE' : 'DEFENSA'}</button>}
                {playerField.some(card => card.boardId === selectedFieldCard.boardId)
                  && selectedFieldCard.position === 'attack'
                  && turn === 'player'
                  && phase === 'Batalla'
                  && !attackedCardIds.includes(selectedFieldCard.boardId)
                  && <button className="primary-button field-card-attack" type="button" onClick={attackSelectedFieldCard}>{enemyField.length === 0 ? 'ATAQUE DIRECTO' : 'ATACAR'}</button>}
              </section>
            </div>
          )}
          {effectTargetMode && (
            <div className="summon-overlay" role="presentation">
              <section className="deck-card-dialog fusion-dialog" role="dialog" aria-modal="true" aria-label="Seleccionar objetivo del efecto">
                <h2>{effectTargetMode.effect === 'exorcism' ? 'ELIGE UNA MÁGICA O TRAMPA' : effectTargetMode.effect === 'rush' ? 'ELIGE UN MONSTRUO BOCA ARRIBA' : 'ELIGE UN MONSTRUO GUERRERO'}</h2>
                <p>{effectTargetMode.effect === 'exorcism' ? 'Si seleccionas una Mágica, será destruida. Si seleccionas una carta colocada, primero se revelará.' : effectTargetMode.effect === 'rush' ? 'Ganará 700 ATQ hasta el final de este turno.' : effectTargetMode.effect === 'legendary' ? 'Ganará 300 ATQ y 300 DEF mientras esté equipado.' : 'Ganará 800 ATQ y todos los monstruos de AGUA perderán 500 ATQ mientras esté equipada.'}</p>
                <div className="deck-card-grid">{(effectTargetMode.effect === 'exorcism' ? enemyBackrow.filter(item => item.faceDown) : [...playerField, ...enemyField].filter(monster => !monster.faceDown && (effectTargetMode.effect === 'rush' || normalizeCardSearch(monster.race || '') === 'guerrero'))).map(monster => <article className="deck-card-item" key={monster.boardId}>
                  <CardView card={monster} compact disabled={effectTargetMode.effect !== 'exorcism'} faceDown={effectTargetMode.effect === 'exorcism'} />
                  <p>{effectTargetMode.effect === 'exorcism' ? 'Carta del oponente · Boca abajo' : playerField.some(item => item.boardId === monster.boardId) || playerBackrow.some(item => item.boardId === monster.boardId) ? 'Tu campo' : 'Campo rival'}</p>
                  <button type="button" onClick={() => chooseEffectTarget(monster)}>SELECCIONAR</button>
                </article>)}</div>
              </section>
            </div>
          )}
          {pendingCardAction && !(selectedFieldCard && selectedFieldCard.boardId === pendingCardAction.card.boardId) && (
            <div className="summon-overlay" role="presentation" onClick={event => {
              if (event.target === event.currentTarget) setPendingCardAction(null)
            }}>
              <section className="card-action-dialog" role="dialog" aria-modal="true" aria-labelledby="card-action-title">
                <div className="card-action-preview"><CardView card={pendingCardAction.card} fullSize /></div>
                <div className="card-action-content">
                  <p className="eyebrow">{isMonsterType(pendingCardAction.card.cardType) ? 'INVOCACIÓN' : pendingCardAction.card.cardType === 'trap' ? 'TRAMPA' : 'MÁGICA'}</p>
                  <h2 id="card-action-title">{pendingCardAction.card.name}</h2>
                  <p className="card-action-effect">{pendingCardAction.card.effect}</p>
                  {isMonsterType(pendingCardAction.card.cardType) && <p className="card-action-stats">ATQ/{pendingCardAction.card.atk} · DEF/{pendingCardAction.card.def}</p>}
                  <div className="card-action-buttons">
                    {pendingCardAction.actions.map(action => (
                      <button key={action} type="button" onClick={() => resolvePendingCardAction(action)}>
                        {{ attack: 'ATAQUE', defense: 'DEFENSA', activate: 'ACTIVAR', set: 'COLOCAR', special: 'INVOCAR ESPECIAL' }[action]}
                      </button>
                    ))}
                    {!pendingCardAction.actions.includes('activate') && pendingCardAction.source === 'backrow' && <p className="card-action-effect">Todavía no se cumplen las condiciones para activar esta carta. Podrás activarla cuando se cumplan.</p>}
                  </div>
                  <button className="summon-cancel" type="button" onClick={() => setPendingCardAction(null)}>CANCELAR</button>
                </div>
              </section>
            </div>
          )}
          {spiralDiscardChoice && spiralDiscardChoice.side === 'player' && <div className="summon-overlay" role="dialog" aria-modal="true" aria-label="Descartar carta por Golpe de Lanza en Espiral"><section className="deck-card-dialog fusion-dialog mage-effect-dialog"><h2>GOLPE DE LANZA EN ESPIRAL</h2><p>Elige 1 carta de tu mano para descartar al Cementerio.</p><div className="deck-card-grid">{playerHand.map(card => <article className="deck-card-item" key={card.boardId}><CardView card={card} compact disabled /><button type="button" onClick={() => chooseSpiralDiscard(card)}>DESCARTAR</button></article>)}</div></section></div>}
          {witchSearchChoice && witchSearchChoice.side === 'player' && <div className="summon-overlay" role="dialog" aria-modal="true" aria-label="Buscar monstruo con Bruja del Bosque Negro"><section className="deck-card-dialog fusion-dialog mage-effect-dialog"><h2>BRUJA DEL BOSQUE NEGRO</h2><p>Selecciona 1 monstruo con 1500 DEF o menos para añadirlo a tu mano.</p><div className="deck-card-grid">{witchSearchChoice.candidates.filter(card => playerDeck.some(item => item.boardId === card.boardId)).map(card => <article className="deck-card-item" key={card.boardId}><CardView card={card} compact disabled /><p>DEF: {card.def.toLocaleString()}</p><button type="button" onClick={() => chooseWitchSearchCard(card)}>AÑADIR A LA MANO</button></article>)}</div><button type="button" onClick={() => setWitchSearchChoice(null)}>CERRAR</button></section></div>}
          {superiorChoice && <div className="special-choice-overlay" role="dialog" aria-label="Invocación especial"><div className="special-choice-panel"><strong>¡INVOCACIÓN ESPECIAL!</strong><div className="special-choice-card"><CardView card={superiorChoice} fullSize disabled /></div><p>Maga Oscura Superior</p><button onClick={() => confirmSuperiorSummon('attack')}>ATAQUE</button><button onClick={() => confirmSuperiorSummon('defense')}>DEFENSA</button><button onClick={() => setSuperiorChoice(null)}>CANCELAR</button></div></div>}
          {specialSummon && <div className="special-summon-cinematic" role="status"><div className="special-summon-ring"/><div className="special-summon-ring second"/><strong>¡INVOCACIÓN ESPECIAL!</strong><div className="special-summon-card"><CardView card={specialSummon} fullSize disabled /></div><b>{specialSummon.name}</b></div>}
          {fusionAnimation && <DuelCinema kind="fusion"/>}
          {enemyCinematics.length > 0 && !timeCinema && <div className="effect-reveal-overlay enemy-effect-reveal" role="status" aria-live="polite"><div className="effect-reveal-content"><strong>¡EFECTO DEL ADVERSARIO!</strong><CardView card={enemyCinematics[0]} fullSize disabled /><div className="effect-reveal-description"><b>{enemyCinematics[0].name}</b><p>{enemyCinematics[0].effect}</p></div></div></div>}
          {timeCinema && <div className="time-cinema" role="status" aria-live="polite"><div className="time-cinema-clock" aria-hidden="true">◷</div><div className="time-cinema-content">
            <strong>¡MAGO DEL TIEMPO!</strong><span>{timeCinema.side === 'player' ? 'Tu efecto' : 'Efecto del adversario'} · Elección: {timeCinema.guess}</span>
            <div className={'time-coin ' + (timeCinema.stage === 0 ? 'spinning' : '')}>{timeCinema.stage === 0 ? '◈' : timeCinema.result === 'cara' ? '☀' : '☾'}</div>
            <h2>{timeCinema.stage === 0 ? '¡LANZANDO LA MONEDA!' : timeCinema.stage === 1 ? '¡SALIO ' + timeCinema.result.toUpperCase() + '!' : timeCinema.success ? '¡ACIERTO! DESTRUCCIÓN' : '¡FALLO! DESTRUCCIÓN Y DAÑO'}</h2>
            {timeCinema.stage === 2 && <div className="time-destruction">{timeCinema.targets.map(c => <div key={c.boardId}><CardView card={c} disabled faceDown={c.faceDown}/></div>)}</div>}
          </div></div>}
          {effectReveal && <DuelCinema kind="magic"/>}
          {directAttack && <DuelCinema key={directAttack.id} kind="attack"/>}
          {fusionAnimation && <div className="fusion-cinematic" role="status" aria-live="polite"><strong>¡FUSIÓN!</strong><div className="fusion-cinematic-materials">{fusionAnimation.materials.map(c => <div key={c.boardId} className="fusion-cinematic-material"><CardView card={c} fullSize disabled /></div>)}</div><div className="fusion-cinematic-result"><CardView card={fusionAnimation.target} fullSize disabled /></div></div>}
          {effectReveal && <div className="effect-reveal-overlay" role="status" aria-live="polite">
            <div className="effect-reveal-content"><strong>¡EFECTO ACTIVADO!</strong><CardView card={effectReveal} fullSize disabled /><div className="effect-reveal-description"><b>{effectReveal.name}</b><p>{effectReveal.effect}</p></div></div>
          </div>}
          {potDrawAnimation && <div className="pot-greed-cinematic" role="status" aria-live="polite">
            <div className="pot-greed-aura" />
            <div className="pot-greed-title"><span>¡OLLA DE LA CODICIA!</span><strong>¡DOS CARTAS ROBADAS!</strong></div>
            <div className="pot-greed-cards">{potDrawAnimation.cards.map((card, index) => <div className={`pot-greed-card pot-greed-card-${index + 1}`} key={card.boardId}>{potDrawAnimation.side === 'player' ? <CardView card={card} disabled /> : <div className="card card-back" />}</div>)}</div>
            <div className="pot-greed-sparks" />
          </div>}
          {shuffleEffect && <div className="shuffle-effect-overlay" role="status" aria-live="polite">
            <div className="shuffle-effect-content">
              <div className="shuffle-effect-deck" aria-hidden="true"><div className="card card-back shuffle-card-a" /><div className="card card-back shuffle-card-b" /><div className="card card-back shuffle-card-c" /></div>
              <strong>BARAJANDO EL DECK</strong><span>{shuffleEffect.source}</span>
            </div>
          </div>}
          {drawAnimation && <div className={`draw-animation ${drawAnimation.side}`} role="status" aria-label="Robando carta">
            {drawAnimation.card && drawAnimation.side === 'player' ? <CardView card={drawAnimation.card} disabled /> : <div className="card card-back" />}
          </div>}
          {directAttack && <div className="direct-attack-fx" key={directAttack.id} role="status" aria-label={`Ataque directo: ${directAttack.damage} puntos de daño`}>
            <div className="direct-attack-burst" />
            <div className="direct-attack-damage">−{directAttack.damage.toLocaleString()}</div>
            <strong>{directAttack.direct ? '¡ATAQUE DIRECTO!' : '¡DAÑO DE COMBATE!'}</strong>
            <div className="direct-attack-card"><CardView card={directAttack.card} compact /></div>
          </div>}
          {winner && victoryIntro && <div className="victory-intro" role="status"><div><strong>{(winner === 'enemy' ? rivals[stage].enemy : (playerIdentity.name.trim() || 'JUGADOR')).toLocaleUpperCase('es')}</strong><span>GANA EL DUELO</span></div></div>}
          {winner && !victoryIntro && (
            <div className="result-overlay"><div className="result-card">
              <span>{winner === 'player' ? 'VICTORIA' : 'DERROTA'}</span>
              <h2>{winner === 'player' ? 'Sello conquistado' : 'La oscuridad prevalece'}</h2>
              {winner === 'player' && <p>Recompensa: ◈ {rivals[stage].reward}</p>}
              <button className="primary-button" onClick={async () => {
                if (winner !== 'player') { startDuel(stage); return }
                const story = await loadStory()
                const isFirstVictory = !defeatedRivals.includes(stage)
                if (isFirstVictory && story.gateOpponentId === String(missions[stage].id)) {
                  window.dispatchEvent(new Event('shadow-story-continue'))
                  goBack()
                } else goBack()
              }} type="button">
                {winner === 'player' ? 'CONTINUAR' : 'REINTENTAR'}
              </button>
            </div></div>
          )}
        </section>
      )}
    </main>
  )
}
