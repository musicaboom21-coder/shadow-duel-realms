import { useEffect, useMemo, useRef, useState } from 'react'
import { removeOwnCloudCard, updateOwnCloudCard, awardCloudCoins, buyCloudCard, cloudCardImageUrl, cloudConfigured as cloudAvailable, fetchMarketplace, fetchPlayerDeck, fetchPlayerInventory, initializeCloudPlayer, publishCloudCard, saveCloudDeck, type CloudCard } from './cloud'
import './App.css'

// The local test profile has its own save slots; shared game content stays unchanged.
const playerTestMode = new URLSearchParams(window.location.search).get('player-test') === '1'
const cloudConfigured = cloudAvailable && !playerTestMode
const playerSaveKeys = new Set(['shadow-progress', 'shadow-coins', 'shadow-defeated-rivals', 'shadow-active-deck', 'shadow-shop-owned'])
const gameStorage = {
  getItem(key: string) { return localStorage.getItem(playerTestMode && playerSaveKeys.has(key) ? 'shadow-test:' + key : key) },
  setItem(key: string, value: string) { localStorage.setItem(playerTestMode && playerSaveKeys.has(key) ? 'shadow-test:' + key : key, value) },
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
  rarity?: string
  artData?: string
  spellSubtype?: SpellSubtype
  trapSubtype?: TrapSubtype
  savedKey?: string
  shopPrice?: number
  destination?: 'base' | 'library'
}

type DuelCard = Card & { boardId: number; position?: 'attack' | 'defense'; faceDown?: boolean; positionTurn?: number }
type SavedCard = Card & { savedKey: string }
type CardAction = 'attack' | 'defense' | 'activate' | 'set'

type CardDraft = {
  name: string
  cardType: CardType
  element: Element
  level: string
  race: string
  atk: string
  def: string
  effect: string
  cardCode: string
  rarity: string
  artData: string
  spellSubtype: SpellSubtype
  trapSubtype: TrapSubtype
}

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
const ELEMENT_COLORS: Record<Element, string> = {
  Oscuridad: '#7b3fa1',
  Divinidad: '#fff4a8',
  Tierra: '#a66f45',
  Fuego: '#dc3f32',
  Luz: '#ffe36e',
  Agua: '#258fd1',
  Viento: '#42a96b',
}
const ELEMENT_SYMBOLS: Record<Element, string> = {
  Oscuridad: '闇',
  Divinidad: '神',
  Tierra: '地',
  Fuego: '炎',
  Luz: '光',
  Agua: '水',
  Viento: '風',
}
const MONSTER_RACES = [
  'Aqua',
  'Bestia',
  'Bestia alada',
  'Bestia divina',
  'Bestia guerrera',
  'Ciberso',
  'Dinosaurio',
  'Demonio',
  'Dragón',
  'Hada',
  'Ilusión',
  'Insecto',
  'Máquina',
  'Pez',
  'Piro',
  'Planta',
  'Psíquico',
  'Reptil',
  'Roca',
  'Serpiente marina',
  'Trueno',
  'Guerrero',
  'Zombi',
  'Wyrm',
  'Lanzador de conjuros',
  'Dios creador',
] as const
const SPELL_SUBTYPE_KEYS = Object.keys(SPELL_SUBTYPES) as SpellSubtype[]
const TRAP_SUBTYPE_KEYS = Object.keys(TRAP_SUBTYPES) as TrapSubtype[]
const CARD_STORAGE_KEY = 'shadow-custom-cards'
const DECK_STORAGE_KEY = 'shadow-active-deck'
const DEFEATED_STORAGE_KEY = 'shadow-defeated-rivals'

function isMonsterType(cardType: CardType) {
  return cardType !== 'spell' && cardType !== 'trap'
}

function createEmptyDraft(): CardDraft {
  return {
    name: '',
    cardType: 'normal',
    element: 'Luz',
    level: '4',
    race: '',
    atk: '1000',
    def: '1000',
    effect: '',
    cardCode: '',
    rarity: 'Común',
    artData: '',
    spellSubtype: 'normal',
    trapSubtype: 'normal',
  }
}

function normalizeElement(element: string): Element {
  return element === 'Sombra' ? 'Oscuridad' : CARD_ELEMENTS.find(option => option === element) ?? 'Luz'
}

function splitCardCode(code: string) {
  const separatorIndex = code.lastIndexOf('-')
  if (separatorIndex < 0) return { prefix: code, number: '' }
  return { prefix: code.slice(0, separatorIndex), number: code.slice(separatorIndex + 1) }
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
    return { cards: parsed.map(card => ({ ...card, element: normalizeElement(card.element) })), error: '' }
  } catch (error) {
    console.error('No se pudieron cargar las cartas guardadas.', error)
    return { cards: [], error: 'No se pudieron cargar las cartas guardadas de este navegador.' }
  }
}

function resizeCardArt(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Selecciona un archivo de imagen.'))
      return
    }
    if (file.size > 15 * 1024 * 1024) {
      reject(new Error('La imagen debe pesar menos de 15 MB.'))
      return
    }

    const objectUrl = URL.createObjectURL(file)
    const image = new Image()
    image.onload = () => {
      URL.revokeObjectURL(objectUrl)
      try {
        const scale = Math.min(1, 1200 / Math.max(image.naturalWidth, image.naturalHeight))
        const canvas = document.createElement('canvas')
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
        const context = canvas.getContext('2d')
        if (!context) {
          reject(new Error('No se pudo preparar la ilustración en este navegador.'))
          return
        }
        context.drawImage(image, 0, 0, canvas.width, canvas.height)
        resolve(canvas.toDataURL('image/jpeg', 0.82))
      } catch (error) {
        reject(error instanceof Error ? error : new Error('No se pudo procesar la ilustración.'))
      }
    }
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      reject(new Error('No se pudo abrir la imagen seleccionada.'))
    }
    image.src = objectUrl
  })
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

const CARD_POOL: Card[] = [
  { id: 1, name: 'Leon del Alba', cardType: 'effect', element: 'Luz', atk: 1800, def: 1400, glyph: '☀', effect: '+300 ATQ contra Oscuridad' },
  { id: 2, name: 'Dragon Carbon', cardType: 'normal', element: 'Fuego', atk: 2100, def: 1100, glyph: '◆', effect: 'Un antiguo guardian de las llamas.' },
  { id: 3, name: 'Serpiente Niebla', cardType: 'normal', element: 'Agua', atk: 1500, def: 1600, glyph: '◈', effect: 'Se desliza entre la bruma del valle.' },
  { id: 4, name: 'Golem del Valle', cardType: 'normal', element: 'Tierra', atk: 1700, def: 2200, glyph: '▲', effect: 'Protector de las ruinas olvidadas.' },
  { id: 5, name: 'Cuervo Eclipse', cardType: 'normal', element: 'Oscuridad', atk: 1900, def: 1200, glyph: '◉', effect: 'Su vuelo anuncia la noche.' },
  { id: 6, name: 'Halcon Celeste', cardType: 'normal', element: 'Viento', atk: 1600, def: 1300, glyph: '✦', effect: 'Vigila los cielos del reino.' },
  { id: 7, name: 'Fenix Ceniza', cardType: 'normal', element: 'Fuego', atk: 2400, def: 1000, glyph: '♨', effect: 'Renace entre brasas antiguas.' },
  { id: 8, name: 'Tortuga de Cristal', cardType: 'normal', element: 'Agua', atk: 1200, def: 2500, glyph: '❖', effect: 'Su caparazon refleja la luz.' },
  { id: 9, name: 'Cupula Solar', cardType: 'spell', element: 'Luz', atk: 0, def: 0, glyph: '☼', effect: 'Obtén 500 LP' },
  { id: 11, name: 'Raigeki', cardType: 'spell', spellSubtype: 'normal', element: 'Luz', atk: 0, def: 0, glyph: 'ϟ', effect: 'Destruye todos los monstruos que controle tu adversario.' },
]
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

function CardView({ card, onClick, compact = false, fullSize = false, faceDown = false, disabled = false }: { card: DuelCard | Card; onClick?: () => void; compact?: boolean; fullSize?: boolean; faceDown?: boolean; disabled?: boolean }) {
  if (faceDown) {
    return <button aria-label="Carta boca abajo" className={`card card-back ${compact ? 'compact' : ''}`} disabled={disabled} onClick={onClick} type="button" />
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
    <button className={`card card-${card.cardType} ${card.name.toLocaleLowerCase().includes('obelisk') ? 'card-divine-god' : ''} ${card.cardType === 'spell' ? `spell-${spellSubtype}` : ''} ${card.cardType === 'trap' ? `trap-${trapSubtype}` : ''} ${compact ? 'compact' : ''} ${fullSize ? 'full-size' : ''} element-${card.element.toLowerCase()}`} disabled={disabled} onClick={onClick} type="button">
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
        {isMonster && <em>ATQ/{card.atk} · DEF/{card.def}</em>}
      </span>
    </button>
  )
}

function normalizeCardSearch(value: string) {
  return value.toLocaleLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

export default function App() {
  const preview = new URLSearchParams(window.location.search).get('card-draft') === '1'
  return preview ? <CardFrameDraft /> : <Game />
}

function CardFrameDraft() {
  const card = CARD_POOL[1]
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

type RivalOverride = { enemy: string; story: string; image: string; deck: string[] | null; bestCardKey?: string }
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
    store.clear()
    Object.entries(data).forEach(([id, rival]) => { if (rival.image) store.put(rival.image, id) })
    tx.oncomplete = () => { db.close(); resolve() }
    tx.onerror = () => { db.close(); reject(tx.error) }
    tx.onabort = () => { db.close(); reject(tx.error) }
  })
  const metadata = Object.fromEntries(Object.entries(data).map(([id, rival]) => [id, { ...rival, image: '' }]))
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
function Game() {
  const [overrides, setOverrides] = useState(loadRivalOverrides)
  useEffect(() => {
    let active = true
    void readRivalPortraits().then(images => { if (active) setOverrides(current => {
      const next = { ...current }
      Object.entries(images).forEach(([id, image]) => { if (next[Number(id)] && !next[Number(id)].image) next[Number(id)] = { ...next[Number(id)], image } })
      return next
    }) }).catch(() => {})
    return () => { active = false }
  }, [])
  const [profileOpen, setProfileOpen] = useState(false)
  const [adminOpen, setAdminOpen] = useState(false)
  const [adminIndex, setAdminIndex] = useState(0)
  const [adminDraft, setAdminDraft] = useState<RivalOverride | null>(null)
  const [adminNotice, setAdminNotice] = useState('')
  const [opponentPreview, setOpponentPreview] = useState(false)
  const [opponentCardSearch, setOpponentCardSearch] = useState('')
  const [opponentCardSort, setOpponentCardSort] = useState('name')
  const [enemyDeck, setEnemyDeck] = useState<DuelCard[]>([])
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
    setCampaignAdmin(true); setAdminDraft(null); setMissionDraft(missions.map(m => ({ ...m, enemy: overrides[m.id]?.enemy || m.enemy, story: overrides[m.id]?.story ?? m.story }))); setMissionNotice('')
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
    setOpponentCardSearch('')
    setOpponentCardSort('name')
    setAdminIndex(i)
    const id = missions[i].id
    setAdminDraft(overrides[id] ? { ...overrides[id], deck: overrides[id].deck ? [...overrides[id].deck!] : null } : { enemy: missions[i].enemy, story: missions[i].story, image: '', deck: null })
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
      if (reset) setAdminDraft({ enemy: missions[adminIndex].enemy, story: missions[adminIndex].story, image: '', deck: null })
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
  const [raigekiStrike, setRaigekiStrike] = useState(false)
  const raigekiTargets = useRef<number[]>([])
  const effectContinuation = useRef<(() => void) | null>(null)
  const [shuffleEffect, setShuffleEffect] = useState<{ side: 'player' | 'enemy'; source: string } | null>(null)
  const [fusionView, setFusionView] = useState(false)
  const [fusionChoice, setFusionChoice] = useState(false)
  const [fusionInspect, setFusionInspect] = useState<DuelCard | null>(null)
  const [fusionOffset, setFusionOffset] = useState(0)
  const fusionDrag = useRef<{ y: number; offset: number } | null>(null)
  const [playerTurnNumber, setPlayerTurnNumber] = useState(1)
  const [totalTurnCount, setTotalTurnCount] = useState(1)
  const [summonedThisTurn, setSummonedThisTurn] = useState(false)
  const [enemySummonedThisTurn, setEnemySummonedThisTurn] = useState(false)
  const [attackedCardIds, setAttackedCardIds] = useState<number[]>([])
  const [pendingCardAction, setPendingCardAction] = useState<{ card: DuelCard; actions: CardAction[] } | null>(null)
  const [log, setLog] = useState('La partida ha comenzado.')
  const [progress, setProgress] = useState(() => Number(gameStorage.getItem('shadow-progress') || 0))
  const [defeatedRivals, setDefeatedRivals] = useState(() => loadStoredList(
    DEFEATED_STORAGE_KEY,
    Array.from({ length: Number(gameStorage.getItem('shadow-progress') || 0) }, (_, index) => index),
    'number',
  ))
  const [starterDeckKeys, setStarterDeckKeys] = useState<string[]>(() => loadStoredList('shadow-starter-deck', CARD_POOL.map(card => `base:${card.id}`).filter(key => key !== 'base:10'), 'string'))
  const [starterDraft, setStarterDraft] = useState<string[]>([])
  const [starterNotice, setStarterNotice] = useState('')
  const [activeDeckKeys, setActiveDeckKeys] = useState(() => loadStoredList(DECK_STORAGE_KEY, starterDeckKeys, 'string').filter(key => key !== 'base:10'))
  const [blockedCardKeys, setBlockedCardKeys] = useState<string[]>(() => loadStoredList('shadow-blocked-cards', [], 'string'))
  const [libraryTab, setLibraryTab] = useState<'collection' | 'deck' | 'search'>('collection')
  const [cardSearchOpen, setCardSearchOpen] = useState(false)
  const [cardSearchMode, setCardSearchMode] = useState<'name' | 'serial'>('name')
  const [cardSearchText, setCardSearchText] = useState('')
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
  const [selectedCard, setSelectedCard] = useState<SavedCard | null>(null)
  const [draft, setDraft] = useState<CardDraft>(createEmptyDraft)
  const [editingKey, setEditingKey] = useState<string | null>(null)
  const [newCardDestination, setNewCardDestination] = useState<'base' | 'library'>('library')
  const [offerInShop, setOfferInShop] = useState(false)
  const [offerPrice, setOfferPrice] = useState('100')
  const [editorError, setEditorError] = useState(cardLibrary.error)
  const [editorNotice, setEditorNotice] = useState('')

  const baseCards = useMemo(() => [
    ...CARD_POOL.map(card => savedCards.find(saved => saved.savedKey === `base:${card.id}`) ?? card).filter(card => card.destination !== 'library'),
    ...savedCards.filter(card => card.savedKey.startsWith('base-created:') && card.destination !== 'library'),
  ], [savedCards])
  const customCards = savedCards.filter(card => card.savedKey !== 'base:10' && card.destination === 'library' || (!card.savedKey.startsWith('base:') && !card.savedKey.startsWith('base-created:')))
  const cardCatalog = useMemo(() => [
    ...baseCards.map(card => ({ key: card.savedKey ?? `base:${card.id}`, card })),
    ...customCards.map(card => ({ key: card.savedKey.startsWith('base:') || card.savedKey.startsWith('base-created:') ? card.savedKey : `custom:${card.savedKey}`, card })),
    ...cloudInventory.flatMap(entry => {
      const card = cardFromCloud(entry)
      return card ? [{ key: `cloud:${entry.id}`, card }] : []
    }),
  ], [baseCards, customCards, cloudInventory])
  const isOwnedCard = (entry: { key: string; card: Card }) => {
    if (entry.key.startsWith('cloud:')) return cloudInventory.some(item => item.id === entry.key.slice(6))
    if (entry.key.startsWith('base:')) return shopOwnedKeys.includes(entry.card.id) || starterDeckKeys.includes(entry.key) || activeDeckKeys.includes(entry.key) || !(entry.card.shopPrice ?? SHOP_CARD_PRICES[entry.card.id])
    return true
  }
  const availableCatalog = cardCatalog.filter(entry => !blockedCardKeys.includes(entry.key) && isOwnedCard(entry))
  const activeDeckEntries = availableCatalog.filter(entry => activeDeckKeys.includes(entry.key))
  const activeDeckCards = activeDeckEntries.map(entry => entry.card)
  const librarySearchResults = cardSearchText.trim() ? availableCatalog.filter(({card, key}) => cardSearchMode === 'name'
    ? normalizeCardSearch(cardSearchText).split(' ').filter(Boolean).every(word => normalizeCardSearch(card.name).includes(word))
    : normalizeCardSearch(card.cardCode || key).includes(normalizeCardSearch(cardSearchText))) : []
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
        else setActiveDeckKeys(starterDeckKeys.filter(key => key !== 'base:10'))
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

  function ownedCardCount(card: Card, key: string) {
    if (key.startsWith('cloud:')) return cloudInventory.filter(item => item.id === key.slice(6)).length
    if (key.startsWith('base:')) return isOwnedCard({ card, key }) ? 1 : 0
    const savedKey = key.startsWith('custom:') ? key.slice(7) : key
    return savedCards.filter(item => item.savedKey === savedKey).length
  }

  function inspectCard(card: Card, key: string) {
    setInspected({ card, key, owned: ownedCardCount(card, key) })
    setSelectedCard(card)
  }

  function cardInspector(cardOverride?: Card) {
    const matchingEntry = cardOverride ? cardCatalog.find(entry => entry.card === cardOverride || (entry.card.id === cardOverride.id && entry.card.name === cardOverride.name)) : undefined
    const inspected = cardOverride
      ? matchingEntry ? { card: cardOverride, key: matchingEntry.key, owned: ownedCardCount(cardOverride, matchingEntry.key) } : null
      : inspectedState
    return <aside className="card-inspector" aria-live="polite">
      {inspected ? <>
        <p className="eyebrow">INFORMACIÓN DE LA CARTA</p>
        <h2>{inspected.card.name}</h2>
        <p><b>Tipo:</b> {CARD_TYPE_LABELS[inspected.card.cardType]}</p>
        <p><b>Atributo:</b> {inspected.card.element}</p>
        {isMonsterType(inspected.card.cardType) && <>
          <p><b>Tipo de criatura:</b> {inspected.card.race || 'Guardián'}</p>
          <p><b>Nivel:</b> {inspected.card.level ?? Math.max(1, Math.ceil(inspected.card.atk / 700))}</p>
          <p className="inspector-stats"><b>ATQ:</b> {inspected.card.atk.toLocaleString()} <b>DEF:</b> {inspected.card.def.toLocaleString()}</p>
        </>}
        <p className="inspector-description-title"><b>Descripción y efecto</b></p>
        <p className="inspector-description">{inspected.card.effect}</p>
        <p><b>Rareza:</b> {inspected.card.rarity || 'Común'}</p>
        <p><b>Cartas que posees:</b> {ownedCardCount(inspected.card, inspected.key)}</p>
        <p><b>Estado:</b> {blockedCardKeys.includes(inspected.key) ? 'Bloqueada por el administrador' : ownedCardCount(inspected.card, inspected.key) > 0 ? 'Disponible para jugar' : 'No posees esta carta'}</p>
        <p className="inspector-serial"><b>Serial:</b> {inspected.card.cardCode || inspected.key}</p>
      </> : <p>Selecciona una carta para ver sus detalles.</p>}
    </aside>
  }

  function navigateTo(next: typeof screen) {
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
      if (cloudStatus === 'ready') await saveCloudDeck(validKeys)
      gameStorage.setItem(DECK_STORAGE_KEY, JSON.stringify(validKeys))
      setDeckNotice(cloudStatus === 'ready'
        ? `Deck guardado en la nube con ${activeDeckKeys.length} cartas.`
        : `Deck guardado solo en este navegador; conecta la base de datos para compartirlo.`)
    } catch (error) {
      console.error('No se pudo guardar el Deck.', error)
      setDeckNotice(error instanceof Error ? error.message : 'No se pudo guardar el Deck.')
    }
  }

  function toggleDeckCard() {
    if (!deckCardPrompt) return
    if (deckCardPrompt.add && deckCardPrompt.card.cardType === 'fusion' && activeDeckEntries.filter(e => e.card.cardType === 'fusion').length >= 10) { setDeckNotice('El mazo de fusión admite un máximo de 10 cartas.'); setDeckCardPrompt(null); return }
    setActiveDeckKeys(current => deckCardPrompt.add
      ? [...current, deckCardPrompt.key]
      : current.filter(key => key !== deckCardPrompt.key))
    setDeckCardPrompt(null)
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
  const [directAttack, setDirectAttack] = useState<{ card: DuelCard; damage: number; id: number } | null>(null)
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

  function persistSavedCards(nextCards: SavedCard[]) {
    try {
      gameStorage.setItem(CARD_STORAGE_KEY, JSON.stringify(nextCards))
      setCardLibrary({ cards: nextCards, error: '' })
      setEditorError('')
      return true
    } catch (error) {
      console.error('No se pudieron guardar las cartas.', error)
      setEditorError('No se pudieron guardar las cartas. Puede que el almacenamiento del navegador esté lleno.')
      return false
    }
  }

  async function handleArtUpload(file?: File) {
    if (!file) return
    try {
      const artData = await resizeCardArt(file)
      setDraft(current => ({ ...current, artData }))
      setEditorError('')
    } catch (error) {
      console.error('No se pudo cargar la ilustración.', error)
      setEditorError(error instanceof Error ? error.message : 'No se pudo cargar la ilustración.')
    }
  }

  function saveDraft() {
    const name = draft.name.trim()
    const effect = draft.effect.trim()
    if (!name || !effect) {
      setEditorError('Completa el nombre y la descripción de la carta.')
      return
    }

    const monster = isMonsterType(draft.cardType)
    if (monster && !draft.race.trim()) {
      setEditorError('Escribe un tipo de criatura.')
      return
    }

    const cardCode = draft.cardCode.trim()
    const { prefix, number } = splitCardCode(cardCode)
    if (cardCode.includes('-') && (!/^[a-z]+$/i.test(prefix) || !/^\d+$/.test(number))) {
      setEditorError('El código debe tener letras en la primera parte y números después del guion.')
      return
    }

    const atk = monster ? Number(draft.atk) : 0
    const def = monster ? Number(draft.def) : 0
    const level = monster ? Number(draft.level) : 0
    if (monster && (!Number.isInteger(atk) || atk < 0 || !Number.isInteger(def) || def < 0 || !Number.isInteger(level) || level < 1 || level > 12)) {
      setEditorError('ATQ y DEF deben ser números válidos; el nivel debe estar entre 1 y 12.')
      return
    }

    const previous = editingKey ? savedCards.find(card => card.savedKey === editingKey) : undefined
    const base = editingKey?.startsWith('base:') ? CARD_POOL.find(card => `base:${card.id}` === editingKey) : undefined
    if (offerInShop && (!Number.isInteger(Number(offerPrice)) || Number(offerPrice) < 1)) {
      setEditorError('El precio debe ser un número entero mayor que cero.'); return
    }
    const card: SavedCard = {
      destination: newCardDestination,
      shopPrice: offerInShop ? Number(offerPrice) : 0,
      id: base?.id ?? previous?.id ?? Date.now(),
      savedKey: editingKey ?? (newCardDestination === 'base' ? `base-created:${crypto.randomUUID()}` : crypto.randomUUID()),
      name,
      cardType: draft.cardType,
      element: draft.element,
      atk,
      def,
      level,
      race: monster
        ? draft.race.trim() || 'Guardián'
        : draft.cardType === 'spell'
          ? SPELL_SUBTYPES[draft.spellSubtype].label
          : TRAP_SUBTYPES[draft.trapSubtype].label,
      effect,
      glyph: previous?.glyph ?? base?.glyph ?? '✦',
      cardCode: cardCode || `SR-${String(savedCards.length + 1).padStart(4, '0')}`,
      rarity: draft.rarity,
      artData: draft.artData || undefined,
      spellSubtype: draft.cardType === 'spell' ? draft.spellSubtype : undefined,
      trapSubtype: draft.cardType === 'trap' ? draft.trapSubtype : undefined,
    }
    const nextCards = previous
      ? savedCards.map(saved => saved.savedKey === card.savedKey ? card : saved)
      : [...savedCards, card]

    if (persistSavedCards(nextCards)) {
      setDraft(createEmptyDraft())
      setEditingKey(null)
      setNewCardDestination('library')
      setOfferInShop(false); setOfferPrice('100')
      setEditorNotice(previous || base ? 'Carta actualizada y guardada en este navegador.' : `Carta creada y guardada en ${newCardDestination === 'base' ? 'las cartas base del juego' : 'La Biblioteca'}.`)
    }
  }

  function editSavedCard(card: SavedCard) {
    setDraft({
      name: card.name,
      cardType: card.cardType,
      element: normalizeElement(card.element),
      level: String(card.level ?? 1),
      race: isMonsterType(card.cardType)
        ? card.race?.trim() || ''
        : '',
      atk: String(card.atk),
      def: String(card.def),
      effect: card.effect,
      cardCode: card.cardCode ?? '',
      rarity: card.rarity ?? 'Común',
      artData: card.artData ?? '',
      spellSubtype: card.spellSubtype ?? 'normal',
      trapSubtype: card.trapSubtype ?? 'normal',
    })
    setEditingKey(card.savedKey)
    const price = card.shopPrice ?? 0
    setOfferInShop(price > 0); setOfferPrice(String(price || 100))
    setNewCardDestination(card.destination ?? (card.savedKey.startsWith('base-created:') || card.savedKey.startsWith('base:') ? 'base' : 'library'))
    setEditorError('')
    setEditorNotice('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function deleteSavedCard(card: SavedCard) {
    if (!window.confirm(`¿Eliminar la carta "${card.name}" de este navegador?`)) return
    const nextCards = savedCards.filter(saved => saved.savedKey !== card.savedKey)
    if (persistSavedCards(nextCards)) setEditorNotice('Carta eliminada.')
  }

  function resetDraft() {
    setDraft(createEmptyDraft())
    setEditingKey(null)
    setNewCardDestination('library')
    setOfferInShop(false); setOfferPrice('100')
    setEditorError('')
    setEditorNotice('')
  }

  const draftPreview: Card = {
    id: 0,
    name: draft.name.trim() || 'Nombre de la carta',
    cardType: draft.cardType,
    element: draft.element,
    atk: isMonsterType(draft.cardType) ? Number(draft.atk) || 0 : 0,
    def: isMonsterType(draft.cardType) ? Number(draft.def) || 0 : 0,
    level: isMonsterType(draft.cardType) ? Number(draft.level) || 1 : 0,
    race: isMonsterType(draft.cardType)
      ? draft.race.trim() || 'Tipo de criatura'
      : draft.cardType === 'spell'
        ? SPELL_SUBTYPES[draft.spellSubtype].label
        : draft.race || 'Trampa normal',
    effect: draft.effect.trim() || 'La descripción y los efectos aparecerán aquí.',
    glyph: '✦',
    cardCode: draft.cardCode.trim() || 'SR-PREVIEW',
    rarity: draft.rarity,
    artData: draft.artData || undefined,
    spellSubtype: draft.spellSubtype,
    trapSubtype: draft.trapSubtype,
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
    setPlayerHand(deck.slice(0, 5))
    setDrawAnimation(deck[4] ? { side: 'player', card: deck[4] } : null)
    setPlayerTurnNumber(1)
    setTotalTurnCount(1)
    const rivalCards = overrides[missions[index].id]?.deck
      ? overrides[missions[index].id].deck!.flatMap(key => { const entry = cardCatalog.find(e => e.key === key); return entry ? [entry.card] : [] })
      : baseCards
    setEnemyFusion(makeDeck(4, rivalCards.filter(card => card.cardType === 'fusion').slice(0, 10)))
    const rivalDeck = makeDeck(2, rivalCards.filter(card => card.cardType !== 'fusion'))
    setEnemyHand(rivalDeck.slice(0, 5))
    setEnemyDeck(rivalDeck.slice(5))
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
      const actions: CardAction[] = card.cardType === 'trap' ? ['set'] : ['activate', 'set']
      setPendingCardAction({ card, actions })
      return
    }
    if (card.cardType === 'fusion') { setLog('Un monstruo de fusión solo puede invocarse mediante un efecto.'); return }
    if (summonedThisTurn) {
      setLog('Ya invocaste un monstruo este turno.')
      return
    }
    if (playerField.length >= 5) {
      setLog('Tus cinco espacios de monstruos están ocupados.')
      return
    }
    setPendingCardAction({ card, actions: ['attack', 'defense'] })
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
    }, 1800)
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

  function completeSummon(position: 'attack' | 'defense') {
    const pending = pendingCardAction?.card
    if (!pending || pending.cardType === 'fusion' || !isMonsterType(pending.cardType) || turn !== 'player' || phase !== 'Preparación' || summonedThisTurn || playerField.length >= 5) return
    const card = { ...pending, position, faceDown: position === 'defense', positionTurn: playerTurnNumber }
    setPlayerField(current => [...current, card])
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
    setPlayerBackrow(current => [...current, { ...card, faceDown: true }])
    setPlayerHand(current => current.filter(item => item.boardId !== card.boardId))
    setLog(`${card.name} fue colocada boca abajo en la zona de mágicas y trampas.`)
  }

  function offerFusionEffect(card: DuelCard) {
    if (/fusi[oó]n/i.test(card.effect) && /invoc/i.test(card.effect) && playerFusion.length && playerField.length < 5) { setFusionChoice(true); setFusionInspect(null); setFusionView(true) }
  }

  function activateCardFromHand(card: DuelCard) {
    if (turn !== 'player' || phase !== 'Preparación') return
    setPlayerHand(current => current.filter(item => item.boardId !== card.boardId))
    setPlayerGraveyard(current => [...current, card])
    revealEffect(card, () => {
    offerFusionEffect(card)
    requestShuffleFromEffect(card, 'player')
    if (card.cardType === 'spell' && card.name.trim().toLowerCase() === 'raigeki') {
      const targets = [...enemyField]
      if (targets.length === 0) {
        setLog('Raigeki se activó, pero no había monstruos enemigos en el campo.')
      } else {
        raigekiTargets.current = targets.map(card => card.boardId)
        setRaigekiStrike(true)
      }
    } else if (card.name === 'Cupula Solar') {
      setPlayerLp(value => Math.min(8000, value + 500))
      setLog('Cúpula Solar restauró 500 LP y fue al cementerio.')
    } else {
      setLog(`${card.name} se activó: ${card.effect}`)
    }
    setPendingCardAction(null)
    })
  }

  function resolvePendingCardAction(action: CardAction) {
    const card = pendingCardAction?.card
    if (!card || !pendingCardAction.actions.includes(action)) return
    if (action === 'attack' || action === 'defense') {
      completeSummon(action)
      return
    }
    setPendingCardAction(null)
    if (action === 'activate') activateCardFromHand(card)
    else setBackrow(card)
  }

  function activateBackrow(card: DuelCard, owner: 'player' | 'enemy') {
    if (owner !== 'player' || winner) return
    if (turn !== 'player' && card.cardType !== 'trap') return
    if (turn === 'player' && phase !== 'Preparación' && phase !== 'Batalla') return

    setPlayerBackrow(current => current.filter(item => item.boardId !== card.boardId))
    setPlayerGraveyard(current => [...current, card])
    revealEffect(card, () => {
    offerFusionEffect(card)
    requestShuffleFromEffect(card, 'player')
    if (card.cardType === 'spell' && card.name.trim().toLowerCase() === 'raigeki') {
      const targets = [...enemyField]
      if (targets.length === 0) {
        setLog('Raigeki se activó, pero no había monstruos enemigos en el campo.')
      } else {
        raigekiTargets.current = targets.map(card => card.boardId)
        setRaigekiStrike(true)
      }
    } else if (card.name === 'Cupula Solar') {
      setPlayerLp(value => Math.min(8000, value + 500))
      setLog('Cúpula Solar restauró 500 LP y fue al cementerio.')
    } else if (card.name === 'Tormenta del Norte') {
      setEnemyLp(value => Math.max(0, value - 400))
      setLog('Tormenta del Norte infligió 400 puntos y fue al cementerio.')
    } else {
      setLog(`${card.name} se activó: ${card.effect}`)
    }
    })
  }

  function playerAttack(attacker: DuelCard, targetId?: number) {
    if (turn !== 'player' || phase !== 'Batalla' || attacker.position !== 'attack' || attackedCardIds.includes(attacker.boardId)) return
    if (!playerField.some(card => card.boardId === attacker.boardId)) return
    const target = enemyField.find(card => card.boardId === targetId)
    if (enemyField.length > 0 && !target) return
    if (enemyField.length === 0 && targetId !== undefined) return
    setAttackedCardIds(current => [...current, attacker.boardId])
    if (enemyField.length === 0) {
      const damage = attacker.atk + (attacker.element === 'Luz' ? 100 : 0)
      setDirectAttack({ card: attacker, damage, id: Date.now() })
      setEnemyLp(value => Math.max(0, value - damage))
      setLog(`${attacker.name} infligió ${damage} puntos directos.`)
      return
    }
    const defender = target!
    const attack = attacker.element === 'Luz' && defender.element === 'Oscuridad' ? attacker.atk + 300 : attacker.atk
    const defenderPosition = defender.position ?? 'attack'
    const defense = defenderPosition === 'attack' ? defender.atk : defender.def
    if (attack > defense) {
      setEnemyField(current => current.filter(card => card.boardId !== defender.boardId))
      setEnemyGraveyard(current => [...current, defender])
      if (defenderPosition === 'attack') setEnemyLp(value => Math.max(0, value - (attack - defense)))
      setLog(`${attacker.name} destruyó a ${defender.name}.`)
    } else if (attack < defense && defenderPosition === 'attack') {
      setPlayerField(current => current.filter(card => card.boardId !== attacker.boardId))
      setPlayerGraveyard(current => [...current, attacker])
      setPlayerLp(value => Math.max(0, value - (defense - attack)))
      setLog(`${attacker.name} fue destruido por ${defender.name}.`)
    } else if (attack === defense && defenderPosition === 'attack') {
      setPlayerField(current => current.filter(card => card.boardId !== attacker.boardId))
      setEnemyField(current => current.filter(card => card.boardId !== defender.boardId))
      setPlayerGraveyard(current => [...current, attacker])
      setEnemyGraveyard(current => [...current, defender])
      setLog(`Ambos monstruos fueron destruidos en el combate.`)
    } else {
      setLog(`${defender.name} resistió el ataque sin ser destruido.`)
    }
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
      const nextEnemyHand = [...enemyHand, ...enemyDeck.slice(0, 1)]
      setEnemyDeck(current => current.slice(1))
      const nextEnemyField = [...enemyField]
      const nextEnemyBackrow = [...enemyBackrow]
      const nextEnemyGraveyard = [...enemyGraveyard]
      const nextPlayerField = [...playerField]
      const nextPlayerGraveyard = [...playerGraveyard]
      // Evaluate the board before choosing a summon and combat targets.
      const power = (card: DuelCard) => Math.max(card.atk, card.def)
      const threat = (card: DuelCard) => card.faceDown ? 1500 : card.position === 'defense' ? card.def : card.atk
      const strongest = Math.max(0, ...nextPlayerField.map(threat))
      const candidates = nextEnemyHand.filter(card => isMonsterType(card.cardType) && card.cardType !== 'fusion')
      const summonScore = (card: DuelCard) => {
        const attack = card.atk > strongest ? card.atk + 1000 : card.atk
        const defense = card.def >= strongest ? card.def + 250 : card.def
        return Math.max(attack, defense) + power(card) * 0.05
      }
      const summoned = !enemySummonedThisTurn && nextEnemyField.length < 5
        ? candidates.sort((a, b) => summonScore(b) - summonScore(a))[0] : undefined
      if (summoned) {
        const defend = nextPlayerField.length > 0 && summoned.atk <= strongest && summoned.def > summoned.atk
        nextEnemyField.push({ ...summoned, position: defend ? 'defense' : 'attack', faceDown: defend })
        nextEnemyHand.splice(nextEnemyHand.findIndex(card => card.boardId === summoned.boardId), 1)
      }

      // Use Raigeki when it can remove opposing monsters.
      const raigeki = [...nextEnemyHand, ...nextEnemyBackrow].find(card =>
        card.cardType === 'spell' && card.name.trim().toLowerCase() === 'raigeki' && nextPlayerField.length > 0)
      if (raigeki) {
        const handIndex = nextEnemyHand.findIndex(card => card.boardId === raigeki.boardId)
        if (handIndex >= 0) nextEnemyHand.splice(handIndex, 1)
        else nextEnemyBackrow.splice(nextEnemyBackrow.findIndex(card => card.boardId === raigeki.boardId), 1)
        nextEnemyGraveyard.push(raigeki)
        nextPlayerGraveyard.push(...nextPlayerField)
        nextPlayerField.length = 0
        setLog('Raigeki del adversario destruyó tus monstruos.')
      }
      const backrowCard = nextEnemyHand.find(card => !isMonsterType(card.cardType))
      if (backrowCard && nextEnemyBackrow.length < 5) {
        nextEnemyBackrow.push({ ...backrowCard, faceDown: true })
        nextEnemyHand.splice(nextEnemyHand.findIndex(card => card.boardId === backrowCard.boardId), 1)
      }

      let remainingPlayerLp = playerLp
      let remainingEnemyDamage = 0
      const attackers = nextEnemyField.filter(card => card.position !== 'defense' && !card.faceDown)
        .sort((a, b) => b.atk - a.atk)
      for (const attacker of attackers) {
        if (remainingPlayerLp <= 0) break
        if (!nextPlayerField.length) {
          remainingPlayerLp = Math.max(0, remainingPlayerLp - attacker.atk)
          setLog(`${rivals[stage].enemy} atacó directamente con ${attacker.name} por ${attacker.atk}.`)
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
        const defense = defender.position === 'defense' ? defender.def : defender.atk
        const removeAttacker = () => {
          const i = nextEnemyField.findIndex(card => card.boardId === attacker.boardId)
          if (i >= 0) nextEnemyField.splice(i, 1)
          nextEnemyGraveyard.push(attacker)
        }
        if (attacker.atk > defense) {
          nextPlayerField.splice(best.index, 1)
          nextPlayerGraveyard.push(defender)
          if (defender.position !== 'defense') remainingPlayerLp = Math.max(0, remainingPlayerLp - (attacker.atk - defense))
          setLog(`${attacker.name} destruyó a ${defender.name}.`)
        } else if (defender.position !== 'defense') {
          if (attacker.atk === defense) {
            nextPlayerField.splice(best.index, 1)
            nextPlayerGraveyard.push(defender)
            removeAttacker()
          } else {
            removeAttacker()
            remainingEnemyDamage += defense - attacker.atk
          }
        } else if (defender.def > attacker.atk) {
          remainingEnemyDamage += defender.def - attacker.atk
        }
      }
      setEnemyHand(nextEnemyHand)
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
  }, [turn, winner, shuffleEffect, effectReveal, raigekiStrike, playerDeck, enemyHand, enemyDeck, enemyField, enemyBackrow, enemyGraveyard, playerField, playerGraveyard, playerLp, enemySummonedThisTurn, stage])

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
        {screen !== 'duel' && <button className="profile" type="button" aria-label="Abrir perfil" onClick={() => { setProfileOpen(true); setAdminOpen(false); setAdminDraft(null) }}>P</button>}
      </header>

      {profileOpen && <div className="card-lightbox" onClick={e => { if (e.target === e.currentTarget) setProfileOpen(false) }}>
        <section className="card-lightbox-content admin-profile" role="dialog" aria-modal="true" aria-label="Perfil del jugador">
          <div className="card-lightbox-heading"><div><p className="eyebrow">JUGADOR</p><h2>Mi perfil</h2></div>
            <button className="card-lightbox-close" type="button" onClick={() => setProfileOpen(false)} aria-label="Cerrar perfil">×</button></div>
          <p>Monedas: ◈ {coins.toLocaleString()}</p><p>Duelistas derrotados: {defeatedRivals.length}/{rivals.length}</p>
          <p>Cartas en el deck: {activeDeckKeys.length}</p>
          {!playerTestMode && <button className="secondary-button" type="button" onClick={() => { setAdminOpen(!adminOpen); setAdminDraft(null) }}>ADMINISTRACIÓN</button>}
          {!playerTestMode && <button className="secondary-button" type="button" onClick={() => switchPlayerTest(true)}>PROBAR COMO JUGADOR</button>}
          {playerTestMode && <button className="secondary-button" type="button" onClick={() => switchPlayerTest(false)}>REGRESAR A ADMINISTRACIÓN</button>}
          {!playerTestMode && adminOpen && <div className="admin-panel">
            <p className="eyebrow">PANEL DE ADMINISTRACIÓN LOCAL</p>
            <p>Selecciona un duelista para modificar su personaje y su deck. Los cambios se guardan en este navegador.</p>
            <button className="secondary-button" type="button" onClick={openCampaignAdmin}>EDITAR CAMPAÑA</button>
            <details className="admin-editor"><summary>DECK DE INICIO</summary>
              <p>Selecciona las cartas que recibirán los jugadores nuevos al iniciar el juego. Los decks ya guardados no se modifican.</p>
              <button type="button" onClick={() => { setStarterDraft([...starterDeckKeys]); setStarterNotice('Editando deck de inicio.') }}>EDITAR DECK DE INICIO</button>
              {starterDraft.length > 0 || starterNotice === 'Editando deck de inicio.' ? <>
                {cardCatalog.map(({key, card}) => <div className="admin-deck-row" key={key}>
                  <span>{card.name} · {card.cardCode || key}</span>
                  <button type="button" onClick={() => setStarterDraft(current => current.includes(key) ? current.filter(k => k !== key) : [...current, key])}>{starterDraft.includes(key) ? 'QUITAR' : 'AGREGAR'}</button>
                </div>)}
                <button type="button" onClick={() => {
                  const next = starterDraft.filter(key => key !== 'base:10')
                  gameStorage.setItem('shadow-starter-deck', JSON.stringify(next)); setStarterDeckKeys(next); setStarterNotice('Deck de inicio guardado en este navegador.')
                }}>GUARDAR DECK DE INICIO</button>
              </> : null}
              <p role="status">{starterNotice}</p>
              <small>Configuración local de este navegador.</small>
            </details>
            <details className="admin-editor"><summary>PERMISOS DE LA BIBLIOTECA</summary>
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
            {campaignAdmin && <div className="admin-editor">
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
              <div className="admin-actions"><button className="primary-button" type="button" onClick={saveCampaign}>GUARDAR CAMPAÑA</button><button type="button" onClick={() => { setCampaignAdmin(false); setMissionNotice('') }}>Cerrar editor</button></div>
              {missionNotice && <p role="status">{missionNotice}</p>}
            </div>}
            <div className="admin-rivals">{rivals.map((r, i) => <button key={i} type="button" onClick={() => openAdminRival(i)}><img src={rivalImage(i)} alt="" />{r.enemy}</button>)}</div>
            {adminDraft && <div className="admin-editor">
              <h3>EDITAR OPONENTE</h3>
              <img className="admin-portrait" src={adminDraft.image || defaultRivalImage(adminIndex)} alt="Retrato del duelista" />
              <label>Nombre<input value={adminDraft.enemy} onChange={e => setAdminDraft({ ...adminDraft, enemy: e.target.value })} /></label>
              <label>Historia / descripción<textarea value={adminDraft.story} onChange={e => setAdminDraft({ ...adminDraft, story: e.target.value })} /></label>
              <label>Imagen del personaje<input type="file" accept="image/*" onChange={e => uploadRival(e.target.files?.[0])} /></label>
              <button type="button" onClick={() => setAdminDraft({ ...adminDraft, image: '' })}>Restaurar imagen original</button>
              <label>Mejor carta del duelista<select value={adminDraft.bestCardKey || ""} onChange={e => setAdminDraft({ ...adminDraft, bestCardKey: e.target.value })}>
                <option value="">Carta predeterminada</option>
                {cardCatalog.map(({ key, card }) => <option key={key} value={key}>{card.name}</option>)}
              </select></label>
              {adminDraft.bestCardKey && cardCatalog.find(e => e.key === adminDraft.bestCardKey) && <div className="admin-best-card-preview"><CardView card={cardCatalog.find(e => e.key === adminDraft.bestCardKey)!.card} fullSize onClick={() => setSelectedCard(cardCatalog.find(e => e.key === adminDraft.bestCardKey)!.card)} /></div>}
              <h3>DECK DEL OPONENTE</h3>
              <p>Selecciona las cartas que tendrá este oponente. Usa + para agregar copias y − para quitarlas.</p>
              <label><input type="checkbox" checked={adminDraft.deck === null} onChange={e => setAdminDraft({ ...adminDraft, deck: e.target.checked ? null : baseCards.map(c => c.savedKey ?? `base:${c.id}`) })} /> Usar deck base</label>
              {adminDraft.deck === null ? <p>Actualmente utiliza el deck base. Desmarca la casilla para personalizarlo.</p> : <div className="admin-deck">
                <p>Cartas del deck principal: {adminDraft.deck.filter(k => cardCatalog.find(e => e.key === k)?.card.cardType !== 'fusion').length} · Fusiones: {adminDraft.deck.filter(k => cardCatalog.find(e => e.key === k)?.card.cardType === 'fusion').length}/10 (mazo separado)</p>
                <button type="button" onClick={() => setAdminDraft({ ...adminDraft, deck: [] })}>Vaciar deck</button>
                <label>Buscar por nombre o serial
                  <input type="search" placeholder="Nombre o serial de la carta" value={opponentCardSearch} onChange={e => setOpponentCardSearch(e.target.value)} />
                </label>
                <label>Ordenar cartas
                  <select value={opponentCardSort} onChange={e => setOpponentCardSort(e.target.value)}>
                    <option value="name">Nombre: A–Z</option>
                    <option value="attack">Ataque: mayor a menor</option>
                    <option value="defense">Defensa: mayor a menor</option>
                    <option value="spell">Cartas mágicas primero</option>
                    <option value="trap">Cartas de trampa primero</option>
                  </select>
                </label>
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
                  <button type="button" className="admin-card-preview" onClick={() => { setOpponentPreview(true); setSelectedCard(card) }}>{card.name} · {card.cardCode || key} · Ver carta</button>
                  <button type="button" aria-label={`Quitar ${card.name}`} disabled={!adminDraft.deck!.includes(key)} onClick={() => { const d = [...adminDraft.deck!]; const i = d.indexOf(key); if (i >= 0) d.splice(i, 1); setAdminDraft({ ...adminDraft, deck: d }) }}>−</button>
                  <span>{adminDraft.deck!.filter(k => k === key).length}</span>
                  <button type="button" aria-label={`Agregar ${card.name}`} disabled={card.cardType === 'fusion' && adminDraft.deck!.filter(k => cardCatalog.find(e => e.key === k)?.card.cardType === 'fusion').length >= 10} onClick={() => setAdminDraft({ ...adminDraft, deck: [...adminDraft.deck!, key] })}>+</button>
                </div>)}
              </div>}
              <div className="admin-actions"><button className="primary-button" type="button" onClick={() => saveAdminRival()}>GUARDAR CAMBIOS</button>
              <button type="button" onClick={() => { if (window.confirm('¿Restaurar este duelista y su deck originales?')) saveAdminRival(true) }}>Restaurar</button></div>
            </div>}
            {adminNotice && <p role="status">{adminNotice}</p>}
          </div>}
        </section>
      </div>}

      {screen === 'menu' && (
        <section className="menu-screen">
          <div className="menu-copy">
            <p className="eyebrow">TEMPORADA I · LA ERA DEL DESPERTAR</p>
            <h1>El poder<br />de las sombras</h1>
            <p className="subtitle">Invoca guardianes ancestrales, domina los elementos y reclama los sellos perdidos.</p>
            <div className="menu-actions">
              <button className="primary-button" onClick={() => navigateTo('campaign')} type="button">ENTRAR AL MUNDO</button>
              <button className="secondary-button" onClick={() => navigateTo('duelNow')} type="button">DUELO REVANCHA</button>
              <button className="secondary-button" onClick={() => { setLibraryTab('collection'); setCardSearchText(''); navigateTo('deck') }} type="button">BIBLIOTECA</button>
              {!playerTestMode && <button className="secondary-button editor-entry" onClick={() => { resetDraft(); navigateTo('editor') }} type="button">CREADOR DE CARTAS</button>}
              <button className="secondary-button editor-entry" onClick={() => navigateTo('store')} type="button">TIENDA</button>
            </div>
          </div>
          <div className="hero-card">
            <div className="moon"></div><div className="hero-dragon">◆</div>
            <div className="hero-name"><span>GUARDIAN LEGENDARIO</span><b>Dragon de la Noche</b></div>
          </div>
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
                <button className={`mission-card ${locked ? 'locked' : ''}`} key={mission.name}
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
                <div className={`rival-detail-portrait rival-portrait-${campaignSelection}`} aria-hidden="true"><img src={rivalImage(campaignSelection)} alt="" /></div>
                <div className="rival-detail-copy">
                  <p className="eyebrow">DUELISTA · {rivals[campaignSelection].name}</p>
                  <h2 id="rival-detail-title">{rivals[campaignSelection].enemy}</h2>
                  <p>{rivals[campaignSelection].story}</p>
                  <button className="primary-button" onClick={() => {
                    const selected = campaignSelection
                    setCampaignSelection(null)
                    startDuel(selected)
                  }} type="button">DUELO</button>
                </div>
                <div className="rival-best-card">
                  <p className="eyebrow">MEJOR CARTA</p>
                  <CardView card={bestRivalCard(campaignSelection)} fullSize onClick={() => setSelectedCard(bestRivalCard(campaignSelection))} />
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
                <div className={`rival-detail-portrait rival-portrait-${duelNowSelection}`} aria-hidden="true"><img src={rivalImage(duelNowSelection)} alt="" /></div>
                <div className="rival-detail-copy">
                  <p className="eyebrow">REVANCHA · DUELISTA DERROTADO</p>
                  <h2 id="rematch-title">{rivals[duelNowSelection].enemy}</h2>
                  <p>{rivals[duelNowSelection].story}</p>
                  <button className="primary-button" onClick={() => {
                    const selected = duelNowSelection
                    setDuelNowSelection(null)
                    startDuel(selected)
                  }} type="button">DUELO</button>
                </div>
                <div className="rival-best-card">
                  <p className="eyebrow">MEJOR CARTA</p>
                  <CardView card={bestRivalCard(duelNowSelection)} fullSize onClick={() => setSelectedCard(bestRivalCard(duelNowSelection))} />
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
                  <input ref={storeFileInput} type="file" accept="image/jpeg,.jpg,.jpeg" onChange={event => setStoreImageFile(event.currentTarget.files?.[0] ?? null)} />
                  <small>Se aceptan imágenes JPEG de cualquier dimensión. La ilustración conservará sus proporciones y se adaptará al espacio de arte de la carta.</small>
                </label>
                <label>Precio en monedas
                  <input type="number" min="1" value={storeCardPrice} onChange={event => setStoreCardPrice(event.target.value)} />
                </label>
                <button className="primary-button" disabled={!storeCardKey || !storeImageFile} onClick={() => void publishStoreCard()} type="button">PUBLICAR CARTA</button>
              </section>
            </div>
          )}
        </section>
      )}

      {screen === 'deck' && (
        <section className="editor-screen deck-screen">
          <div className="section-heading editor-heading">
            <div><p className="eyebrow">COLECCIÓN DEL JUGADOR</p><h2>Biblioteca</h2></div>
            <div className="deck-heading-actions">
              <button className="primary-button" onClick={saveDeck} type="button">GUARDAR DECK</button>
              <button className="secondary-button" onClick={goBack} type="button">← ATRÁS</button>
            </div>
          </div>
          <div className="store-tabs">
            <button type="button" className={libraryTab === 'collection' ? 'active' : ''} onClick={() => setLibraryTab('collection')}>MIS CARTAS</button>
            <button type="button" className={libraryTab === 'deck' ? 'active' : ''} onClick={() => setLibraryTab('deck')}>DECK</button>
            <button type="button" className={libraryTab === 'search' ? 'active' : ''} onClick={() => { setLibraryTab('search'); setCardSearchText('') }}>BÚSQUEDA DE CARTAS</button>
          </div>
          {libraryTab === 'search' && (
            <section className="card-search-panel">
              <div className="deck-heading-actions">
                <button type="button" className="secondary-button" onClick={() => { setCardSearchMode('name'); setCardSearchText('') }}>NOMBRE</button>
                <button type="button" className="secondary-button" onClick={() => { setCardSearchMode('serial'); setCardSearchText('') }}>SERIAL</button>
              </div>
              <input aria-label="Buscar carta" placeholder={cardSearchMode === 'name' ? 'Buscar por nombre…' : 'Buscar por serial…'} value={cardSearchText} onChange={e => setCardSearchText(e.target.value)} />
              <div className="card-search-results">
                {librarySearchResults.map(({ key, card }) => (
                  <article key={key} className="card-search-result">
                    <CardView card={card} onClick={() => inspectCard(card, key)} /><b>{card.name}</b><small>Serial: {card.cardCode || key}</small>
                    <button type="button" onClick={() => setDeckCardPrompt({ card, key, add: !activeDeckKeys.includes(key) })}>{activeDeckKeys.includes(key) ? 'QUITAR DEL DECK' : 'AGREGAR AL DECK'}</button>
                  </article>
                ))}
              </div>
            </section>
          )}
          {deckNotice && <p className="deck-notice" role="status">{deckNotice}</p>}
          <div className="inspect-layout">
            <div className="deck-columns">
              {libraryTab === 'deck' && (
                <section className="deck-column">
                  <h3>Deck activo <span>{activeDeckKeys.length}</span></h3>
                  <p>Fusión: {activeDeckEntries.filter(e => e.card.cardType === 'fusion').length}/10 · Se separa automáticamente durante el duelo.</p>
                  <p>Cartas que usarás en tus próximos duelos.</p>
                  {activeDeckCards.length === 0 ? <p className="empty-collection">Tu Deck está vacío. Agrega cartas desde La Biblioteca.</p> : (
                    <div className="deck-card-grid">
                      {activeDeckEntries.map(({ key, card }) => (
                        <article className="deck-card-item" key={key}>
                          <CardView card={card} compact onClick={() => inspectCard(card, key)} />
                          <button type="button" onClick={() => setDeckCardPrompt({ card, key, add: false })}>QUITAR DEL DECK</button>
                        </article>
                      ))}
                    </div>
                  )}
                </section>
              )}
              {libraryTab === 'collection' && (
                <section className="deck-column">
                  <h3>La Biblioteca <span>{availableCatalog.length}</span></h3>
                  <p>Todas tus cartas disponibles, incluidas las que están en el Deck.</p>
                  {availableCatalog.length === 0 ? <p className="empty-collection">No tienes cartas disponibles en tu biblioteca.</p> : (
                    <div className="deck-card-grid">
                      {availableCatalog.map(({ key, card }) => (
                        <article className="deck-card-item" key={key}>
                          <CardView card={card} compact onClick={() => inspectCard(card, key)} />
                          <button type="button" onClick={() => setDeckCardPrompt({ card, key, add: !activeDeckKeys.includes(key) })}>{activeDeckKeys.includes(key) ? 'QUITAR DEL DECK' : 'AGREGAR AL DECK'}</button>
                        </article>
                      ))}
                    </div>
                  )}
                </section>
              )}
            </div>
            {cardInspector()}
          </div>
          {deckCardPrompt && (
            <div className="summon-overlay">
              <section className="deck-card-dialog" role="dialog" aria-modal="true" aria-labelledby="deck-card-title">
                <CardView card={deckCardPrompt.card} fullSize />
                <div>
                  <p className="eyebrow">GESTIONAR CARTA</p>
                  <h2 id="deck-card-title">{deckCardPrompt.card.name}</h2>
                  <button type="button" onClick={toggleDeckCard}>{deckCardPrompt.add ? 'AGREGAR AL DECK' : 'QUITAR DEL DECK'}</button>
                  <button className="summon-cancel" type="button" onClick={() => setDeckCardPrompt(null)}>CANCELAR</button>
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
              <button className="secondary-button" type="button" onClick={() => { setCardSearchMode('serial'); setCardSearchText('') }}>SERIA</button>
            </div>
            <input aria-label={cardSearchMode === 'name' ? 'Nombre de carta' : 'Número de serie'} placeholder={cardSearchMode === 'name' ? 'Buscar por nombre…' : 'Buscar por números del código…'} value={cardSearchText} onChange={e => setCardSearchText(e.target.value)} />
            <div className="card-search-results">
              {cardSearchText.trim() && cardCatalog.filter(({card}) => cardSearchMode === 'name'
                ? normalizeCardSearch(cardSearchText).split(' ').filter(Boolean).every(word => normalizeCardSearch(card.name).includes(word))
                : !!cardSearchText.replace(/\D/g, '') && (card.cardCode || '').replace(/\D/g, '').includes(cardSearchText.replace(/\D/g, '')))
                .map(({key, card}) => {
                  const owned = ownedCardCount(card, key)
                  const inDeck = activeDeckKeys.filter(k => k === key).length
                  return <article key={key} className="card-search-result">
                    <div className={owned ? '' : 'unowned-card'}><CardView card={card} onClick={() => inspectCard(card, key)} /></div>
                    <b>{card.name}</b><small>Serial: {card.cardCode || key}</small><span>En propiedad: {owned}</span>
                    <button type="button" className="secondary-button" disabled={!inDeck && !owned} onClick={() => {
                      setActiveDeckKeys(current => current.includes(key) ? current.filter(k => k !== key) : [...current, key])
                      setDeckNotice(inDeck ? 'Carta retirada del Deck activo. Guarda el Deck para confirmar.' : 'Carta añadida al Deck activo. Guarda el Deck para confirmar.')
                    }}>{inDeck ? 'QUITAR DEL DECK' : 'AL DECK'}</button>
                  </article>
                })}
            </div>
          </section>}
          <div className="editor-layout">
            <form className="editor-form" onSubmit={event => { event.preventDefault(); saveDraft() }}>
              <div className="editor-form-title">
                <div><h3>{editingKey ? 'Editar carta' : 'Crear una carta'}</h3><p>Elige dónde guardar la carta.</p></div>
                <button className="editor-reset" onClick={resetDraft} type="button">NUEVA</button>
              </div>
              {<label className="editor-destination">Guardar en
                <select value={newCardDestination} onChange={event => setNewCardDestination(event.target.value as 'base' | 'library')}>
                  <option value="base">Cartas base del juego</option>
                  <option value="library">La Biblioteca</option>
                </select>
              </label>}
              <label className="editor-destination">Guardar en
                <span><input type="checkbox" checked={offerInShop} onChange={e => setOfferInShop(e.target.checked)} /> Tienda de cartas</span>
              </label>
              {offerInShop && <label className="editor-destination">Precio en monedas
                <input type="number" min="1" step="1" required value={offerPrice} onChange={e => setOfferPrice(e.target.value)} />
              </label>}
              <div className="editor-fields">
                <label>Nombre de la carta
                  <input value={draft.name} maxLength={36} onChange={event => setDraft(current => ({ ...current, name: event.target.value }))} placeholder="Ej. Guardián del crepúsculo" required />
                </label>
                <label>Tipo de carta
                  <select value={draft.cardType} onChange={event => setDraft(current => {
                    const cardType = event.target.value as CardType
                    return { ...current, cardType, race: '' }
                  })}>
                    {(Object.keys(CARD_TYPE_LABELS) as CardType[]).map(type => <option key={type} value={type}>{CARD_TYPE_LABELS[type]}</option>)}
                  </select>
                </label>
                {draft.cardType === 'spell' ? (
                  <label>Tipo de mágica
                    <select value={draft.spellSubtype} onChange={event => setDraft(current => ({ ...current, spellSubtype: event.target.value as SpellSubtype }))}>
                      {SPELL_SUBTYPE_KEYS.map(subtype => <option key={subtype} value={subtype}>{SPELL_SUBTYPES[subtype].label}</option>)}
                    </select>
                  </label>
                ) : draft.cardType === 'trap' ? (
                  <label>Tipo de trampa
                    <select value={draft.trapSubtype} onChange={event => setDraft(current => ({ ...current, trapSubtype: event.target.value as TrapSubtype }))}>
                      {TRAP_SUBTYPE_KEYS.map(subtype => <option key={subtype} value={subtype}>{TRAP_SUBTYPES[subtype].label}</option>)}
                    </select>
                  </label>
                ) : (
                  <>
                    <label className="attribute-field">
                      <span className="attribute-label">Atributo</span>
                      <span className="attribute-picker">
                        <i style={{ background: ELEMENT_COLORS[draft.element] }} aria-hidden="true" />
                        <select value={draft.element} onChange={event => setDraft(current => ({ ...current, element: event.target.value as Element }))}>
                          {CARD_ELEMENTS.map(element => <option key={element} value={element}>{ELEMENT_SYMBOLS[element]} {element.toUpperCase()}</option>)}
                        </select>
                      </span>
                    </label>
                    <label>Tipo de criatura
                      <input
                        value={draft.race}
                        list="monster-races"
                        onChange={event => setDraft(current => ({ ...current, race: event.target.value }))}
                        placeholder="Ej. Dragón, Guerrero, Hada..."
                        required
                      />
                      <datalist id="monster-races">
                        {MONSTER_RACES.map(race => <option key={race} value={race} />)}
                      </datalist>
                    </label>
                  </>
                )}
                {isMonsterType(draft.cardType) && (
                  <>
                    <label>Nivel
                      <select value={draft.level} onChange={event => setDraft(current => ({ ...current, level: event.target.value }))}>
                        {Array.from({ length: 12 }, (_, index) => String(index + 1)).map(level => <option key={level} value={level}>{level}</option>)}
                      </select>
                    </label>
                    <label>Rareza
                      <select value={draft.rarity} onChange={event => setDraft(current => ({ ...current, rarity: event.target.value }))}>
                        {['Común', 'Poco común', 'Rara', 'Épica', 'Legendaria'].map(rarity => <option key={rarity} value={rarity}>{rarity}</option>)}
                      </select>
                    </label>
                    <label>ATQ
                      <input type="number" min="0" max="99999" step="50" value={draft.atk} onChange={event => setDraft(current => ({ ...current, atk: event.target.value }))} />
                    </label>
                    <label>DEF
                      <input type="number" min="0" max="99999" step="50" value={draft.def} onChange={event => setDraft(current => ({ ...current, def: event.target.value }))} />
                    </label>
                  </>
                )}
                <div className="editor-code-group editor-wide">
                  <label>Letras del código
                    <input
                      value={splitCardCode(draft.cardCode).prefix}
                      maxLength={8}
                      onChange={event => setDraft(current => {
                        const { number } = splitCardCode(current.cardCode)
                        return { ...current, cardCode: `${event.target.value}-${number}` }
                      })}
                      placeholder="SR"
                      title="Usa solo letras."
                    />
                  </label>
                  <span aria-hidden="true">-</span>
                  <label>Números del código
                    <input
                      value={splitCardCode(draft.cardCode).number}
                      maxLength={8}
                      inputMode="numeric"
                      onChange={event => setDraft(current => {
                        const { prefix } = splitCardCode(current.cardCode)
                        return { ...current, cardCode: `${prefix}-${event.target.value}` }
                      })}
                      placeholder="0001"
                      title="Usa solo números."
                    />
                  </label>
                </div>
                <label className="editor-wide">Descripción / efecto
                  <textarea value={draft.effect} rows={6} onChange={event => setDraft(current => ({ ...current, effect: event.target.value }))} placeholder="Escribe aquí la descripción o el efecto de la carta." required />
                </label>
                <label className="editor-wide">Ilustración
                  <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={event => void handleArtUpload(event.currentTarget.files?.[0])} />
                  <small>Imágenes hasta 15 MB; se optimizan para guardarse localmente.</small>
                  {draft.artData && <button className="remove-art" onClick={() => setDraft(current => ({ ...current, artData: '' }))} type="button">Quitar ilustración</button>}
                </label>
              </div>
              {editorError && <p className="editor-message error" role="alert">{editorError}</p>}
              {editorNotice && <p className="editor-message success" role="status">{editorNotice}</p>}
              <button className="primary-button save-card-button" type="submit">{editingKey ? 'GUARDAR CAMBIOS' : 'GUARDAR CARTA'}</button>
            </form>

            <aside className="editor-preview">
              <p className="eyebrow">VISTA PREVIA</p>
              <CardView card={draftPreview} />
              <span>La vista se actualiza al editar los campos.</span>
            </aside>
          </div>

          <div className="inspect-layout"><div><section className="saved-cards">
            <div className="saved-heading"><div><p className="eyebrow">ADMINISTRACIÓN</p><h3>Cartas base <span>{baseCards.length}</span></h3></div></div>
            <p className="empty-collection">Edita las cartas originales. Los cambios se guardan en este navegador.</p>
            <div className="saved-grid">
              {baseCards.map(card => {
                const key = card.savedKey ?? `base:${card.id}`
                const modified = key.startsWith('base:') && savedCards.some(saved => saved.savedKey === key)
                return <article className="saved-card" key={key}>
                  <CardView card={card} onClick={() => { inspectCard(card, key) }} />
                  <div className="saved-card-actions">
                    <button type="button" onClick={() => editSavedCard({ ...card, savedKey: key })}>EDITAR</button>
                    {key.startsWith('base-created:') && <button type="button" onClick={() => deleteSavedCard({ ...card, savedKey: key })}>ELIMINAR</button>}
                    {modified && <button type="button" onClick={() => {
                      if (window.confirm(`¿Restaurar la carta original "${card.name}"?`)) {
                        if (persistSavedCards(savedCards.filter(saved => saved.savedKey !== key))) {
                          resetDraft()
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
              ? <p className="empty-collection">Todavía no has guardado cartas. Crea una arriba para verla aquí.</p>
              : <div className="saved-grid">
                {customCards.map(card => (
                  <article className="saved-card" key={card.savedKey}>
                    <CardView card={card} onClick={() => { inspectCard(card, card.savedKey.startsWith('base:') || card.savedKey.startsWith('base-created:') ? card.savedKey : `custom:${card.savedKey}`) }} />
                    <div className="saved-card-actions">
                      <button type="button" onClick={() => editSavedCard(card)}>EDITAR</button>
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

      {(screen === 'deck' || (!playerTestMode && screen === 'editor')) && selectedCard && (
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
      )}

      {screen === 'duel' && (
        <section className="duel-screen">
          <aside className="duel-sidebar">
            <div className="duel-sidebar-heading"><button onClick={goBack} type="button">← ATRÁS</button>
            <p>DESAFÍO</p><h3>{rivals[stage].name}</h3></div>
            <div className="duel-rival-profile">
              <img key={rivalHit} className={rivalHit ? "rival-hit" : ""} src={rivalImage(stage)} alt={`Retrato de ${rivals[stage].enemy}`} />
              <span>OPONENTE · IA</span><b>{rivals[stage].enemy}</b>
              <div className="rival-duel-stats"><strong>{enemyLp.toLocaleString()} LP</strong><div className="life-bar"><i style={{ width: `${enemyLp / 80}%` }} /></div><span>MANO: {enemyHand.length} CARTAS</span><span>MAZO: {enemyDeck.length} CARTAS</span><div className="grave-pile"><b>CEMENTERIO</b><span>{enemyGraveyard.length} cartas</span><small>{enemyGraveyard.slice(-2).map(card => card.name).join(' · ') || 'Vacío'}</small></div></div>
            </div>
            <div className="duel-deck-stack enemy-deck-stack" aria-label="Mazo del oponente"><span>MAZO</span><div className="card card-back" /></div>
            <div className="duel-deck-stack" aria-label="Fusión del oponente, privada"><span>FUSIÓN · {enemyFusion.length}</span><div className="card card-back" /></div>
          </aside>
          <div className="duel-board">
            <div className="life-row enemy-life">

              <span>LP</span><b>{enemyLp.toLocaleString()}</b>
              <div className="life-bar"><i style={{ width: `${enemyLp / 80}%` }}></i></div></div>
            <div className="field backrow-field enemy-backrow" aria-label="Cinco zonas de mágicas y trampas del rival">
              {Array.from({ length: 5 }, (_, index) => {
                const card = enemyBackrow[index]
                return <div className={`board-slot ${card ? 'filled' : ''}`} key={index}>
                  {card && <CardView card={card} compact faceDown />}
                </div>
              })}
            </div>
            <div className="field monster-field enemy-field" aria-label="Cinco zonas de monstruos del rival">
              {Array.from({ length: 5 }, (_, index) => {
                const card = enemyField[index]
                return <div className={`board-slot ${card?.position === 'defense' ? 'defense-slot' : ''} ${card ? 'filled' : ''}`} key={index}>
                  {card && <CardView card={card} compact faceDown={card.faceDown} onClick={attackTargeting ? () => selectAttackTarget(card) : card.faceDown ? undefined : () => setSelectedFieldCard(card)} />}
                  {card && raigekiStrike && raigekiTargets.current.includes(card.boardId) && <div className="raigeki-strike" aria-hidden="true">
                    <svg viewBox="0 0 100 160" preserveAspectRatio="none"><path className="raigeki-bolt" d="M58 -35 L30 40 L52 40 L29 100 L48 91 L39 145 L79 69 L57 74 L75 19 L54 24 L76 -35 Z" /></svg>
                    <span className="raigeki-impact" />
                  </div>}
                </div>
              })}
            </div>
            {attackTargeting && <div className="phase-bar"><b>Selecciona un monstruo rival para atacar</b><button type="button" onClick={() => setAttackTargeting(null)}>Cancelar</button></div>}
            <div className={`phase-bar ${turn}`}><span>TURNO TOTAL {totalTurnCount}</span><b>{phase}</b></div>
            <div className="field monster-field player-field" aria-label="Cinco zonas de monstruos del jugador">
              {Array.from({ length: 5 }, (_, index) => {
                const card = playerField[index]
                const hasAttacked = card ? attackedCardIds.includes(card.boardId) : false
                return <div className={`board-slot ${card?.position === 'defense' ? 'defense-slot' : ''} ${card ? 'filled' : ''} ${hasAttacked ? 'has-attacked' : ''}`} key={index}>
                  {card && <CardView card={card} compact faceDown={card.faceDown} onClick={() => setSelectedFieldCard(card)} />}
                </div>
              })}
            </div>
            <div className="field backrow-field player-backrow" aria-label="Cinco zonas de mágicas y trampas del jugador">
              {Array.from({ length: 5 }, (_, index) => {
                const card = playerBackrow[index]
                return <div className={`board-slot ${card ? 'filled' : ''}`} key={index}>
                  {card && <CardView card={card} compact faceDown onClick={() => activateBackrow(card, 'player')} />}
                </div>
              })}
            </div>
            <div className="life-row player-life">

              <span>LP</span><b>{playerLp.toLocaleString()}</b>
              <div className="life-bar"><i style={{ width: `${playerLp / 80}%` }}></i></div></div>
          </div>
          <aside className="player-sidebar">
            <div className="player-duel-profile">
              <div className="player-avatar" aria-label="Avatar del jugador">♙</div>
              <span>DUELISTA · JUGADOR</span><b>Tu duelista</b>
              <div className="rival-duel-stats"><strong>{playerLp.toLocaleString()} LP</strong><div className="life-bar"><i style={{ width: `${playerLp / 80}%` }} /></div><span>MANO: {playerHand.length} CARTAS</span><span>MAZO: {playerDeck.length} CARTAS</span><div className="grave-pile"><b>CEMENTERIO</b><span>{playerGraveyard.length} cartas</span><small>{playerGraveyard.slice(-2).map(card => card.name).join(' · ') || 'Vacío'}</small></div></div>
            </div>
            <div className="duel-deck-stack" aria-label="Tu mazo"><span>MAZO</span><div className="card card-back" /></div>
            <button type="button" className="duel-deck-stack" onClick={() => { setFusionChoice(false); setFusionInspect(null); setFusionOffset(0); setFusionView(true) }}><span>FUSIÓN · {playerFusion.length}/10</span><div className="card card-back" /></button>
          </aside>
          {fusionView && <div className="summon-overlay" onClick={e => { if (e.target === e.currentTarget) { setFusionView(false); setFusionChoice(false) } }}>
            <section className="deck-card-dialog fusion-dialog" style={{ transform: `translateY(${fusionOffset}px)` }} role="dialog" aria-modal="true" aria-label="Tu mazo de fusión">
              <div className="fusion-drag-handle" onPointerDown={e => { if (e.button !== 0) return; fusionDrag.current = { y: e.clientY, offset: fusionOffset }; e.currentTarget.setPointerCapture(e.pointerId) }} onPointerMove={e => { if (fusionDrag.current) setFusionOffset(Math.max(-window.innerHeight * .3, Math.min(window.innerHeight * .3, fusionDrag.current.offset + e.clientY - fusionDrag.current.y))) }} onPointerUp={() => { fusionDrag.current = null }} onPointerCancel={() => { fusionDrag.current = null }}><h2>{fusionChoice ? 'Selecciona un monstruo de fusión' : 'Tu mazo de fusión'}</h2>
              <p>Solo tú puedes ver estas cartas. {playerFusion.length}/10</p></div>
              <div className="deck-card-grid">{playerFusion.map(card => <article className="deck-card-item" key={card.boardId}>
                <CardView card={card} compact onClick={() => setFusionInspect(card)} />
                {fusionChoice && <button type="button" onClick={() => {
                  if (playerField.length >= 5) return
                  setPlayerFusion(current => current.filter(c => c.boardId !== card.boardId))
                  setPlayerField(current => [...current, { ...card, position: 'attack', faceDown: false, positionTurn: playerTurnNumber }])
                  setLog(card.name + ' fue invocado por efecto de fusión.')
                  setFusionView(false); setFusionChoice(false); setFusionInspect(null)
                }}>INVOCAR POR EFECTO</button>}
              </article>)}</div>
              <button type="button" onClick={() => { setFusionView(false); setFusionChoice(false); setFusionInspect(null) }}>CERRAR</button>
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
              disabled={turn !== 'player' || phase !== 'Preparación' || drawAnimation?.side === 'player'}
              onClick={() => chooseHandCard(card)} />)}</div>
            <div className="battle-log"><span>REGISTRO</span><p>{log}</p></div>
          </section>
          {selectedFieldCard && (
            <div className="card-lightbox" onClick={event => {
              if (event.target === event.currentTarget) setSelectedFieldCard(null)
            }}>
              <section className="field-card-dialog" role="dialog" aria-modal="true" aria-labelledby="field-card-title">
                <div className="card-lightbox-heading">
                  <div><p className="eyebrow">CARTA EN EL CAMPO</p><h2 id="field-card-title">{selectedFieldCard.name}</h2></div>
                  <button type="button" className="card-lightbox-close" onClick={() => setSelectedFieldCard(null)} aria-label="Cerrar carta ampliada">×</button>
                </div>
                <div className="inspect-layout">
                  <CardView card={selectedFieldCard} fullSize />
                  <aside className="card-inspector" aria-live="polite">
                    <p className="eyebrow">INFORMACIÓN DE LA CARTA</p>
                    <h2>{selectedFieldCard.name}</h2>
                    <p><b>Tipo:</b> {CARD_TYPE_LABELS[selectedFieldCard.cardType]}</p>
                    <p><b>Atributo:</b> {selectedFieldCard.element}</p>
                    {isMonsterType(selectedFieldCard.cardType) && <>
                      <p><b>Tipo de criatura:</b> {selectedFieldCard.race || 'Guardián'}</p>
                      <p><b>Nivel:</b> {selectedFieldCard.level ?? Math.max(1, Math.ceil(selectedFieldCard.atk / 700))}</p>
                      <p className="inspector-stats"><b>ATQ:</b> {selectedFieldCard.atk.toLocaleString()} <b>DEF:</b> {selectedFieldCard.def.toLocaleString()}</p>
                    </>}
                    <p className="inspector-description-title"><b>Descripción y efecto</b></p>
                    <p className="inspector-description">{selectedFieldCard.effect}</p>
                    <p><b>Rareza:</b> {selectedFieldCard.rarity || 'Común'}</p>
                    <p className="inspector-serial"><b>Serial:</b> {selectedFieldCard.cardCode || selectedFieldCard.id}</p>
                  </aside>
                </div>
                {playerField.some(card => card.boardId === selectedFieldCard.boardId)
                  && turn === 'player' && phase === 'Preparación'
                  && (selectedFieldCard.positionTurn ?? 0) < playerTurnNumber
                  && <button className="primary-button field-card-attack" type="button" onClick={() => {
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
          {pendingCardAction && (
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
                        {{ attack: 'ATAQUE', defense: 'DEFENSA', activate: 'ACTIVAR', set: 'COLOCAR' }[action]}
                      </button>
                    ))}
                  </div>
                  <button className="summon-cancel" type="button" onClick={() => setPendingCardAction(null)}>CANCELAR</button>
                </div>
              </section>
            </div>
          )}
          {effectReveal && <div className="effect-reveal-overlay" role="status" aria-live="polite">
            <div className="effect-reveal-content"><strong>¡EFECTO ACTIVADO!</strong><CardView card={effectReveal} fullSize disabled /><div className="effect-reveal-description"><b>{effectReveal.name}</b><p>{effectReveal.effect}</p></div></div>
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
            <strong>¡ATAQUE DIRECTO!</strong>
            <div className="direct-attack-card"><CardView card={directAttack.card} compact /></div>
          </div>}
          {winner && victoryIntro && <div className="victory-intro" role="status"><div><strong>{(winner === 'enemy' ? rivals[stage].enemy : 'JUGADOR').toUpperCase()}</strong><span>GANA EL DUELO</span></div></div>}
          {winner && !victoryIntro && (
            <div className="result-overlay"><div className="result-card">
              <span>{winner === 'player' ? 'VICTORIA' : 'DERROTA'}</span>
              <h2>{winner === 'player' ? 'Sello conquistado' : 'La oscuridad prevalece'}</h2>
              {winner === 'player' && <p>Recompensa: ◈ {rivals[stage].reward}</p>}
              <button className="primary-button" onClick={() => winner === 'player' ? goBack() : startDuel(stage)} type="button">
                {winner === 'player' ? 'CONTINUAR' : 'REINTENTAR'}
              </button>
            </div></div>
          )}
        </section>
      )}
    </main>
  )
}{screen === 'menu' && (
        <section className="menu-screen">
          <div className="menu-copy">
            <p className="eyebrow">TEMPORADA I · LA ERA DEL DESPERTAR</p>
            <h1>El poder<br />de las sombras</h1>
            <p className="subtitle">Invoca guardianes ancestrales, domina los elementos y reclama los sellos perdidos.</p>
            <div className="menu-actions">
              <button className="primary-button" onClick={() => navigateTo('campaign')} type="button">ENTRAR AL MUNDO</button>
              <button className="secondary-button" onClick={() => navigateTo('duelNow')} type="button">DUELO REVANCHA</button>
              <button className="secondary-button" onClick={() => { setLibraryTab('collection'); setCardSearchText(''); navigateTo('deck') }} type="button">BIBLIOTECA</button>
              {!playerTestMode && <button className="secondary-button editor-entry" onClick={() => { resetDraft(); navigateTo('editor') }} type="button">CREADOR DE CARTAS</button>}
              <button className="secondary-button editor-entry" onClick={() => navigateTo('store')} type="button">TIENDA</button>
            </div>
          </div>
          <div className="hero-card">
            <div className="moon"></div><div className="hero-dragon">◆</div>
            <div className="hero-name"><span>GUARDIAN LEGENDARIO</span><b>Dragon de la Noche</b></div>
          </div>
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
                <button className={`mission-card ${locked ? 'locked' : ''}`} key={mission.name}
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
                <div className={`rival-detail-portrait rival-portrait-${campaignSelection}`} aria-hidden="true"><img src={rivalImage(campaignSelection)} alt="" /></div>
                <div className="rival-detail-copy">
                  <p className="eyebrow">DUELISTA · {rivals[campaignSelection].name}</p>
                  <h2 id="rival-detail-title">{rivals[campaignSelection].enemy}</h2>
                  <p>{rivals[campaignSelection].story}</p>
                  <button className="primary-button" onClick={() => {
                    const selected = campaignSelection
                    setCampaignSelection(null)
                    startDuel(selected)
                  }} type="button">DUELO</button>
                </div>
                <div className="rival-best-card">
                  <p className="eyebrow">MEJOR CARTA</p>
                  <CardView card={bestRivalCard(campaignSelection)} fullSize onClick={() => setSelectedCard(bestRivalCard(campaignSelection))} />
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
                <div className={`rival-detail-portrait rival-portrait-${duelNowSelection}`} aria-hidden="true"><img src={rivalImage(duelNowSelection)} alt="" /></div>
                <div className="rival-detail-copy">
                  <p className="eyebrow">REVANCHA · DUELISTA DERROTADO</p>
                  <h2 id="rematch-title">{rivals[duelNowSelection].enemy}</h2>
                  <p>{rivals[duelNowSelection].story}</p>
                  <button className="primary-button" onClick={() => {
                    const selected = duelNowSelection
                    setDuelNowSelection(null)
                    startDuel(selected)
                  }} type="button">DUELO</button>
                </div>
                <div className="rival-best-card">
                  <p className="eyebrow">MEJOR CARTA</p>
                  <CardView card={bestRivalCard(duelNowSelection)} fullSize onClick={() => setSelectedCard(bestRivalCard(duelNowSelection))} />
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
                  <input ref={storeFileInput} type="file" accept="image/jpeg,.jpg,.jpeg" onChange={event => setStoreImageFile(event.currentTarget.files?.[0] ?? null)} />
                  <small>Se aceptan imágenes JPEG de cualquier dimensión. La ilustración conservará sus proporciones y se adaptará al espacio de arte de la carta.</small>
                </label>
                <label>Precio en monedas
                  <input type="number" min="1" value={storeCardPrice} onChange={event => setStoreCardPrice(event.target.value)} />
                </label>
                <button className="primary-button" disabled={!storeCardKey || !storeImageFile} onClick={() => void publishStoreCard()} type="button">PUBLICAR CARTA</button>
              </section>
            </div>
          )}
        </section>
      )}

      {screen === 'deck' && (
        <section className="editor-screen deck-screen">
          <div className="section-heading editor-heading">
            <div><p className="eyebrow">COLECCIÓN DEL JUGADOR</p><h2>Biblioteca</h2></div>
            <div className="deck-heading-actions">
              <button className="primary-button" onClick={saveDeck} type="button">GUARDAR DECK</button>
              <button className="secondary-button" onClick={goBack} type="button">← ATRÁS</button>
            </div>
          </div>
          <div className="store-tabs">
            <button type="button" className={libraryTab === 'collection' ? 'active' : ''} onClick={() => setLibraryTab('collection')}>MIS CARTAS</button>
            <button type="button" className={libraryTab === 'deck' ? 'active' : ''} onClick={() => setLibraryTab('deck')}>DECK</button>
            <button type="button" className={libraryTab === 'search' ? 'active' : ''} onClick={() => { setLibraryTab('search'); setCardSearchText('') }}>BÚSQUEDA DE CARTAS</button>
          </div>
          {libraryTab === 'search' && (
            <section className="card-search-panel">
              <div className="deck-heading-actions">
                <button type="button" className="secondary-button" onClick={() => { setCardSearchMode('name'); setCardSearchText('') }}>NOMBRE</button>
                <button type="button" className="secondary-button" onClick={() => { setCardSearchMode('serial'); setCardSearchText('') }}>SERIAL</button>
              </div>
              <input aria-label="Buscar carta" placeholder={cardSearchMode === 'name' ? 'Buscar por nombre…' : 'Buscar por serial…'} value={cardSearchText} onChange={e => setCardSearchText(e.target.value)} />
              <div className="card-search-results">
                {librarySearchResults.map(({ key, card }) => (
                  <article key={key} className="card-search-result">
                    <CardView card={card} onClick={() => inspectCard(card, key)} /><b>{card.name}</b><small>Serial: {card.cardCode || key}</small>
                    <button type="button" onClick={() => setDeckCardPrompt({ card, key, add: !activeDeckKeys.includes(key) })}>{activeDeckKeys.includes(key) ? 'QUITAR DEL DECK' : 'AGREGAR AL DECK'}</button>
                  </article>
                ))}
              </div>
            </section>
          )}
          {deckNotice && <p className="deck-notice" role="status">{deckNotice}</p>}
          <div className="inspect-layout">
            <div className="deck-columns">
              {libraryTab === 'deck' && (
                <section className="deck-column">
                  <h3>Deck activo <span>{activeDeckKeys.length}</span></h3>
                  <p>Fusión: {activeDeckEntries.filter(e => e.card.cardType === 'fusion').length}/10 · Se separa automáticamente durante el duelo.</p>
                  <p>Cartas que usarás en tus próximos duelos.</p>
                  {activeDeckCards.length === 0 ? <p className="empty-collection">Tu Deck está vacío. Agrega cartas desde La Biblioteca.</p> : (
                    <div className="deck-card-grid">
                      {activeDeckEntries.map(({ key, card }) => (
                        <article className="deck-card-item" key={key}>
                          <CardView card={card} compact onClick={() => inspectCard(card, key)} />
                          <button type="button" onClick={() => setDeckCardPrompt({ card, key, add: false })}>QUITAR DEL DECK</button>
                        </article>
                      ))}
                    </div>
                  )}
                </section>
              )}
              {libraryTab === 'collection' && (
                <section className="deck-column">
                  <h3>La Biblioteca <span>{availableCatalog.length}</span></h3>
                  <p>Todas tus cartas disponibles, incluidas las que están en el Deck.</p>
                  {availableCatalog.length === 0 ? <p className="empty-collection">No tienes cartas disponibles en tu biblioteca.</p> : (
                    <div className="deck-card-grid">
                      {availableCatalog.map(({ key, card }) => (
                        <article className="deck-card-item" key={key}>
                          <CardView card={card} compact onClick={() => inspectCard(card, key)} />
                          <button type="button" onClick={() => setDeckCardPrompt({ card, key, add: !activeDeckKeys.includes(key) })}>{activeDeckKeys.includes(key) ? 'QUITAR DEL DECK' : 'AGREGAR AL DECK'}</button>
                        </article>
                      ))}
                    </div>
                  )}
                </section>
              )}
            </div>
            {cardInspector()}
          </div>
          {deckCardPrompt && (
            <div className="summon-overlay">
              <section className="deck-card-dialog" role="dialog" aria-modal="true" aria-labelledby="deck-card-title">
                <CardView card={deckCardPrompt.card} fullSize />
                <div>
                  <p className="eyebrow">GESTIONAR CARTA</p>
                  <h2 id="deck-card-title">{deckCardPrompt.card.name}</h2>
                  <button type="button" onClick={toggleDeckCard}>{deckCardPrompt.add ? 'AGREGAR AL DECK' : 'QUITAR DEL DECK'}</button>
                  <button className="summon-cancel" type="button" onClick={() => setDeckCardPrompt(null)}>CANCELAR</button>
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
              <button className="secondary-button" type="button" onClick={() => { setCardSearchMode('serial'); setCardSearchText('') }}>SERIA</button>
            </div>
            <input aria-label={cardSearchMode === 'name' ? 'Nombre de carta' : 'Número de serie'} placeholder={cardSearchMode === 'name' ? 'Buscar por nombre…' : 'Buscar por números del código…'} value={cardSearchText} onChange={e => setCardSearchText(e.target.value)} />
            <div className="card-search-results">
              {cardSearchText.trim() && cardCatalog.filter(({card}) => cardSearchMode === 'name'
                ? normalizeCardSearch(cardSearchText).split(' ').filter(Boolean).every(word => normalizeCardSearch(card.name).includes(word))
                : !!cardSearchText.replace(/\D/g, '') && (card.cardCode || '').replace(/\D/g, '').includes(cardSearchText.replace(/\D/g, '')))
                .map(({key, card}) => {
                  const owned = ownedCardCount(card, key)
                  const inDeck = activeDeckKeys.filter(k => k === key).length
                  return <article key={key} className="card-search-result">
                    <div className={owned ? '' : 'unowned-card'}><CardView card={card} onClick={() => inspectCard(card, key)} /></div>
                    <b>{card.name}</b><small>Serial: {card.cardCode || key}</small><span>En propiedad: {owned}</span>
                    <button type="button" className="secondary-button" disabled={!inDeck && !owned} onClick={() => {
                      setActiveDeckKeys(current => current.includes(key) ? current.filter(k => k !== key) : [...current, key])
                      setDeckNotice(inDeck ? 'Carta retirada del Deck activo. Guarda el Deck para confirmar.' : 'Carta añadida al Deck activo. Guarda el Deck para confirmar.')
                    }}>{inDeck ? 'QUITAR DEL DECK' : 'AL DECK'}</button>
                  </article>
                })}
            </div>
          </section>}
          <div className="editor-layout">
            <form className="editor-form" onSubmit={event => { event.preventDefault(); saveDraft() }}>
              <div className="editor-form-title">
                <div><h3>{editingKey ? 'Editar carta' : 'Crear una carta'}</h3><p>Elige dónde guardar la carta.</p></div>
                <button className="editor-reset" onClick={resetDraft} type="button">NUEVA</button>
              </div>
              {<label className="editor-destination">Guardar en
                <select value={newCardDestination} onChange={event => setNewCardDestination(event.target.value as 'base' | 'library')}>
                  <option value="base">Cartas base del juego</option>
                  <option value="library">La Biblioteca</option>
                </select>
              </label>}
              <label className="editor-destination">Guardar en
                <span><input type="checkbox" checked={offerInShop} onChange={e => setOfferInShop(e.target.checked)} /> Tienda de cartas</span>
              </label>
              {offerInShop && <label className="editor-destination">Precio en monedas
                <input type="number" min="1" step="1" required value={offerPrice} onChange={e => setOfferPrice(e.target.value)} />
              </label>}
              <div className="editor-fields">
                <label>Nombre de la carta
                  <input value={draft.name} maxLength={36} onChange={event => setDraft(current => ({ ...current, name: event.target.value }))} placeholder="Ej. Guardián del crepúsculo" required />
                </label>
                <label>Tipo de carta
                  <select value={draft.cardType} onChange={event => setDraft(current => {
                    const cardType = event.target.value as CardType
                    return { ...current, cardType, race: '' }
                  })}>
                    {(Object.keys(CARD_TYPE_LABELS) as CardType[]).map(type => <option key={type} value={type}>{CARD_TYPE_LABELS[type]}</option>)}
                  </select>
                </label>
                {draft.cardType === 'spell' ? (
                  <label>Tipo de mágica
                    <select value={draft.spellSubtype} onChange={event => setDraft(current => ({ ...current, spellSubtype: event.target.value as SpellSubtype }))}>
                      {SPELL_SUBTYPE_KEYS.map(subtype => <option key={subtype} value={subtype}>{SPELL_SUBTYPES[subtype].label}</option>)}
                    </select>
                  </label>
                ) : draft.cardType === 'trap' ? (
                  <label>Tipo de trampa
                    <select value={draft.trapSubtype} onChange={event => setDraft(current => ({ ...current, trapSubtype: event.target.value as TrapSubtype }))}>
                      {TRAP_SUBTYPE_KEYS.map(subtype => <option key={subtype} value={subtype}>{TRAP_SUBTYPES[subtype].label}</option>)}
                    </select>
                  </label>
                ) : (
                  <>
                    <label className="attribute-field">
                      <span className="attribute-label">Atributo</span>
                      <span className="attribute-picker">
                        <i style={{ background: ELEMENT_COLORS[draft.element] }} aria-hidden="true" />
                        <select value={draft.element} onChange={event => setDraft(current => ({ ...current, element: event.target.value as Element }))}>
                          {CARD_ELEMENTS.map(element => <option key={element} value={element}>{ELEMENT_SYMBOLS[element]} {element.toUpperCase()}</option>)}
                        </select>
                      </span>
                    </label>
                    <label>Tipo de criatura
                      <input
                        value={draft.race}
                        list="monster-races"
                        onChange={event => setDraft(current => ({ ...current, race: event.target.value }))}
                        placeholder="Ej. Dragón, Guerrero, Hada..."
                        required
                      />
                      <datalist id="monster-races">
                        {MONSTER_RACES.map(race => <option key={race} value={race} />)}
                      </datalist>
                    </label>
                  </>
                )}
                {isMonsterType(draft.cardType) && (
                  <>
                    <label>Nivel
                      <select value={draft.level} onChange={event => setDraft(current => ({ ...current, level: event.target.value }))}>
                        {Array.from({ length: 12 }, (_, index) => String(index + 1)).map(level => <option key={level} value={level}>{level}</option>)}
                      </select>
                    </label>
                    <label>Rareza
                      <select value={draft.rarity} onChange={event => setDraft(current => ({ ...current, rarity: event.target.value }))}>
                        {['Común', 'Poco común', 'Rara', 'Épica', 'Legendaria'].map(rarity => <option key={rarity} value={rarity}>{rarity}</option>)}
                      </select>
                    </label>
                    <label>ATQ
                      <input type="number" min="0" max="99999" step="50" value={draft.atk} onChange={event => setDraft(current => ({ ...current, atk: event.target.value }))} />
                    </label>
                    <label>DEF
                      <input type="number" min="0" max="99999" step="50" value={draft.def} onChange={event => setDraft(current => ({ ...current, def: event.target.value }))} />
                    </label>
                  </>
                )}
                <div className="editor-code-group editor-wide">
                  <label>Letras del código
                    <input
                      value={splitCardCode(draft.cardCode).prefix}
                      maxLength={8}
                      onChange={event => setDraft(current => {
                        const { number } = splitCardCode(current.cardCode)
                        return { ...current, cardCode: `${event.target.value}-${number}` }
                      })}
                      placeholder="SR"
                      title="Usa solo letras."
                    />
                  </label>
                  <span aria-hidden="true">-</span>
                  <label>Números del código
                    <input
                      value={splitCardCode(draft.cardCode).number}
                      maxLength={8}
                      inputMode="numeric"
                      onChange={event => setDraft(current => {
                        const { prefix } = splitCardCode(current.cardCode)
                        return { ...current, cardCode: `${prefix}-${event.target.value}` }
                      })}
                      placeholder="0001"
                      title="Usa solo números."
                    />
                  </label>
                </div>
                <label className="editor-wide">Descripción / efecto
                  <textarea value={draft.effect} rows={6} onChange={event => setDraft(current => ({ ...current, effect: event.target.value }))} placeholder="Escribe aquí la descripción o el efecto de la carta." required />
                </label>
                <label className="editor-wide">Ilustración
                  <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={event => void handleArtUpload(event.currentTarget.files?.[0])} />
                  <small>Imágenes hasta 15 MB; se optimizan para guardarse localmente.</small>
                  {draft.artData && <button className="remove-art" onClick={() => setDraft(current => ({ ...current, artData: '' }))} type="button">Quitar ilustración</button>}
                </label>
              </div>
              {editorError && <p className="editor-message error" role="alert">{editorError}</p>}
              {editorNotice && <p className="editor-message success" role="status">{editorNotice}</p>}
              <button className="primary-button save-card-button" type="submit">{editingKey ? 'GUARDAR CAMBIOS' : 'GUARDAR CARTA'}</button>
            </form>

            <aside className="editor-preview">
              <p className="eyebrow">VISTA PREVIA</p>
              <CardView card={draftPreview} />
              <span>La vista se actualiza al editar los campos.</span>
            </aside>
          </div>

          <div className="inspect-layout"><div><section className="saved-cards">
            <div className="saved-heading"><div><p className="eyebrow">ADMINISTRACIÓN</p><h3>Cartas base <span>{baseCards.length}</span></h3></div></div>
            <p className="empty-collection">Edita las cartas originales. Los cambios se guardan en este navegador.</p>
            <div className="saved-grid">
              {baseCards.map(card => {
                const key = card.savedKey ?? `base:${card.id}`
                const modified = key.startsWith('base:') && savedCards.some(saved => saved.savedKey === key)
                return <article className="saved-card" key={key}>
                  <CardView card={card} onClick={() => { inspectCard(card, key) }} />
                  <div className="saved-card-actions">
                    <button type="button" onClick={() => editSavedCard({ ...card, savedKey: key })}>EDITAR</button>
                    {key.startsWith('base-created:') && <button type="button" onClick={() => deleteSavedCard({ ...card, savedKey: key })}>ELIMINAR</button>}
                    {modified && <button type="button" onClick={() => {
                      if (window.confirm(`¿Restaurar la carta original "${card.name}"?`)) {
                        if (persistSavedCards(savedCards.filter(saved => saved.savedKey !== key))) {
                          resetDraft()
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
              ? <p className="empty-collection">Todavía no has guardado cartas. Crea una arriba para verla aquí.</p>
              : <div className="saved-grid">
                {customCards.map(card => (
                  <article className="saved-card" key={card.savedKey}>
                    <CardView card={card} onClick={() => { inspectCard(card, card.savedKey.startsWith('base:') || card.savedKey.startsWith('base-created:') ? card.savedKey : `custom:${card.savedKey}`) }} />
                    <div className="saved-card-actions">
                      <button type="button" onClick={() => editSavedCard(card)}>EDITAR</button>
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

      {(screen === 'deck' || (!playerTestMode && screen === 'editor')) && selectedCard && (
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
      )}

      {screen === 'duel' && (
        <section className="duel-screen">
          <aside className="duel-sidebar">
            <div className="duel-sidebar-heading"><button onClick={goBack} type="button">← ATRÁS</button>
            <p>DESAFÍO</p><h3>{rivals[stage].name}</h3></div>
            <div className="duel-rival-profile">
              <img key={rivalHit} className={rivalHit ? "rival-hit" : ""} src={rivalImage(stage)} alt={`Retrato de ${rivals[stage].enemy}`} />
              <span>OPONENTE · IA</span><b>{rivals[stage].enemy}</b>
              <div className="rival-duel-stats"><strong>{enemyLp.toLocaleString()} LP</strong><div className="life-bar"><i style={{ width: `${enemyLp / 80}%` }} /></div><span>MANO: {enemyHand.length} CARTAS</span><span>MAZO: {enemyDeck.length} CARTAS</span><div className="grave-pile"><b>CEMENTERIO</b><span>{enemyGraveyard.length} cartas</span><small>{enemyGraveyard.slice(-2).map(card => card.name).join(' · ') || 'Vacío'}</small></div></div>
            </div>
            <div className="duel-deck-stack enemy-deck-stack" aria-label="Mazo del oponente"><span>MAZO</span><div className="card card-back" /></div>
            <div className="duel-deck-stack" aria-label="Fusión del oponente, privada"><span>FUSIÓN · {enemyFusion.length}</span><div className="card card-back" /></div>
          </aside>
          <div className="duel-board">
            <div className="life-row enemy-life">

              <span>LP</span><b>{enemyLp.toLocaleString()}</b>
              <div className="life-bar"><i style={{ width: `${enemyLp / 80}%` }}></i></div></div>
            <div className="field backrow-field enemy-backrow" aria-label="Cinco zonas de mágicas y trampas del rival">
              {Array.from({ length: 5 }, (_, index) => {
                const card = enemyBackrow[index]
                return <div className={`board-slot ${card ? 'filled' : ''}`} key={index}>
                  {card && <CardView card={card} compact faceDown />}
                </div>
              })}
            </div>
            <div className="field monster-field enemy-field" aria-label="Cinco zonas de monstruos del rival">
              {Array.from({ length: 5 }, (_, index) => {
                const card = enemyField[index]
                return <div className={`board-slot ${card?.position === 'defense' ? 'defense-slot' : ''} ${card ? 'filled' : ''}`} key={index}>
                  {card && <CardView card={card} compact faceDown={card.faceDown} onClick={attackTargeting ? () => selectAttackTarget(card) : card.faceDown ? undefined : () => setSelectedFieldCard(card)} />}
                  {card && raigekiStrike && raigekiTargets.current.includes(card.boardId) && <div className="raigeki-strike" aria-hidden="true">
                    <svg viewBox="0 0 100 160" preserveAspectRatio="none"><path className="raigeki-bolt" d="M58 -35 L30 40 L52 40 L29 100 L48 91 L39 145 L79 69 L57 74 L75 19 L54 24 L76 -35 Z" /></svg>
                    <span className="raigeki-impact" />
                  </div>}
                </div>
              })}
            </div>
            {attackTargeting && <div className="phase-bar"><b>Selecciona un monstruo rival para atacar</b><button type="button" onClick={() => setAttackTargeting(null)}>Cancelar</button></div>}
            <div className={`phase-bar ${turn}`}><span>TURNO TOTAL {totalTurnCount}</span><b>{phase}</b></div>
            <div className="field monster-field player-field" aria-label="Cinco zonas de monstruos del jugador">
              {Array.from({ length: 5 }, (_, index) => {
                const card = playerField[index]
                const hasAttacked = card ? attackedCardIds.includes(card.boardId) : false
                return <div className={`board-slot ${card?.position === 'defense' ? 'defense-slot' : ''} ${card ? 'filled' : ''} ${hasAttacked ? 'has-attacked' : ''}`} key={index}>
                  {card && <CardView card={card} compact faceDown={card.faceDown} onClick={() => setSelectedFieldCard(card)} />}
                </div>
              })}
            </div>
            <div className="field backrow-field player-backrow" aria-label="Cinco zonas de mágicas y trampas del jugador">
              {Array.from({ length: 5 }, (_, index) => {
                const card = playerBackrow[index]
                return <div className={`board-slot ${card ? 'filled' : ''}`} key={index}>
                  {card && <CardView card={card} compact faceDown onClick={() => activateBackrow(card, 'player')} />}
                </div>
              })}
            </div>
            <div className="life-row player-life">

              <span>LP</span><b>{playerLp.toLocaleString()}</b>
              <div className="life-bar"><i style={{ width: `${playerLp / 80}%` }}></i></div></div>
          </div>
          <aside className="player-sidebar">
            <div className="player-duel-profile">
              <div className="player-avatar" aria-label="Avatar del jugador">♙</div>
              <span>DUELISTA · JUGADOR</span><b>Tu duelista</b>
              <div className="rival-duel-stats"><strong>{playerLp.toLocaleString()} LP</strong><div className="life-bar"><i style={{ width: `${playerLp / 80}%` }} /></div><span>MANO: {playerHand.length} CARTAS</span><span>MAZO: {playerDeck.length} CARTAS</span><div className="grave-pile"><b>CEMENTERIO</b><span>{playerGraveyard.length} cartas</span><small>{playerGraveyard.slice(-2).map(card => card.name).join(' · ') || 'Vacío'}</small></div></div>
            </div>
            <div className="duel-deck-stack" aria-label="Tu mazo"><span>MAZO</span><div className="card card-back" /></div>
            <button type="button" className="duel-deck-stack" onClick={() => { setFusionChoice(false); setFusionInspect(null); setFusionOffset(0); setFusionView(true) }}><span>FUSIÓN · {playerFusion.length}/10</span><div className="card card-back" /></button>
          </aside>
          {fusionView && <div className="summon-overlay" onClick={e => { if (e.target === e.currentTarget) { setFusionView(false); setFusionChoice(false) } }}>
            <section className="deck-card-dialog fusion-dialog" style={{ transform: `translateY(${fusionOffset}px)` }} role="dialog" aria-modal="true" aria-label="Tu mazo de fusión">
              <div className="fusion-drag-handle" onPointerDown={e => { if (e.button !== 0) return; fusionDrag.current = { y: e.clientY, offset: fusionOffset }; e.currentTarget.setPointerCapture(e.pointerId) }} onPointerMove={e => { if (fusionDrag.current) setFusionOffset(Math.max(-window.innerHeight * .3, Math.min(window.innerHeight * .3, fusionDrag.current.offset + e.clientY - fusionDrag.current.y))) }} onPointerUp={() => { fusionDrag.current = null }} onPointerCancel={() => { fusionDrag.current = null }}><h2>{fusionChoice ? 'Selecciona un monstruo de fusión' : 'Tu mazo de fusión'}</h2>
              <p>Solo tú puedes ver estas cartas. {playerFusion.length}/10</p></div>
              <div className="deck-card-grid">{playerFusion.map(card => <article className="deck-card-item" key={card.boardId}>
                <CardView card={card} compact onClick={() => setFusionInspect(card)} />
                {fusionChoice && <button type="button" onClick={() => {
                  if (playerField.length >= 5) return
                  setPlayerFusion(current => current.filter(c => c.boardId !== card.boardId))
                  setPlayerField(current => [...current, { ...card, position: 'attack', faceDown: false, positionTurn: playerTurnNumber }])
                  setLog(card.name + ' fue invocado por efecto de fusión.')
                  setFusionView(false); setFusionChoice(false); setFusionInspect(null)
                }}>INVOCAR POR EFECTO</button>}
              </article>)}</div>
              <button type="button" onClick={() => { setFusionView(false); setFusionChoice(false); setFusionInspect(null) }}>CERRAR</button>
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
              disabled={turn !== 'player' || phase !== 'Preparación' || drawAnimation?.side === 'player'}
              onClick={() => chooseHandCard(card)} />)}</div>
            <div className="battle-log"><span>REGISTRO</span><p>{log}</p></div>
          </section>
          {selectedFieldCard && (
            <div className="card-lightbox" onClick={event => {
              if (event.target === event.currentTarget) setSelectedFieldCard(null)
            }}>
              <section className="field-card-dialog" role="dialog" aria-modal="true" aria-labelledby="field-card-title">
                <div className="card-lightbox-heading">
                  <div><p className="eyebrow">CARTA EN EL CAMPO</p><h2 id="field-card-title">{selectedFieldCard.name}</h2></div>
                  <button type="button" className="card-lightbox-close" onClick={() => setSelectedFieldCard(null)} aria-label="Cerrar carta ampliada">×</button>
                </div>
                <div className="inspect-layout">
                  <CardView card={selectedFieldCard} fullSize />
                  <aside className="card-inspector" aria-live="polite">
                    <p className="eyebrow">INFORMACIÓN DE LA CARTA</p>
                    <h2>{selectedFieldCard.name}</h2>
                    <p><b>Tipo:</b> {CARD_TYPE_LABELS[selectedFieldCard.cardType]}</p>
                    <p><b>Atributo:</b> {selectedFieldCard.element}</p>
                    {isMonsterType(selectedFieldCard.cardType) && <>
                      <p><b>Tipo de criatura:</b> {selectedFieldCard.race || 'Guardián'}</p>
                      <p><b>Nivel:</b> {selectedFieldCard.level ?? Math.max(1, Math.ceil(selectedFieldCard.atk / 700))}</p>
                      <p className="inspector-stats"><b>ATQ:</b> {selectedFieldCard.atk.toLocaleString()} <b>DEF:</b> {selectedFieldCard.def.toLocaleString()}</p>
                    </>}
                    <p className="inspector-description-title"><b>Descripción y efecto</b></p>
                    <p className="inspector-description">{selectedFieldCard.effect}</p>
                    <p><b>Rareza:</b> {selectedFieldCard.rarity || 'Común'}</p>
                    <p className="inspector-serial"><b>Serial:</b> {selectedFieldCard.cardCode || selectedFieldCard.id}</p>
                  </aside>
                </div>
                {playerField.some(card => card.boardId === selectedFieldCard.boardId)
                  && turn === 'player' && phase === 'Preparación'
                  && (selectedFieldCard.positionTurn ?? 0) < playerTurnNumber
                  && <button className="primary-button field-card-attack" type="button" onClick={() => {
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
          {pendingCardAction && (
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
                        {{ attack: 'ATAQUE', defense: 'DEFENSA', activate: 'ACTIVAR', set: 'COLOCAR' }[action]}
                      </button>
                    ))}
                  </div>
                  <button className="summon-cancel" type="button" onClick={() => setPendingCardAction(null)}>CANCELAR</button>
                </div>
              </section>
            </div>
          )}
          {effectReveal && <div className="effect-reveal-overlay" role="status" aria-live="polite">
            <div className="effect-reveal-content"><strong>¡EFECTO ACTIVADO!</strong><CardView card={effectReveal} fullSize disabled /><div className="effect-reveal-description"><b>{effectReveal.name}</b><p>{effectReveal.effect}</p></div></div>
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
            <strong>¡ATAQUE DIRECTO!</strong>
            <div className="direct-attack-card"><CardView card={directAttack.card} compact /></div>
          </div>}
          {winner && victoryIntro && <div className="victory-intro" role="status"><div><strong>{(winner === 'enemy' ? rivals[stage].enemy : 'JUGADOR').toUpperCase()}</strong><span>GANA EL DUELO</span></div></div>}
          {winner && !victoryIntro && (
            <div className="result-overlay"><div className="result-card">
              <span>{winner === 'player' ? 'VICTORIA' : 'DERROTA'}</span>
              <h2>{winner === 'player' ? 'Sello conquistado' : 'La oscuridad prevalece'}</h2>
              {winner === 'player' && <p>Recompensa: ◈ {rivals[stage].reward}</p>}
              <button className="primary-button" onClick={() => winner === 'player' ? goBack() : startDuel(stage)} type="button">
                {winner === 'player' ? 'CONTINUAR' : 'REINTENTAR'}
              </button>
            </div></div>
          )}
        </section>
      )}
    </main>
  )
}
