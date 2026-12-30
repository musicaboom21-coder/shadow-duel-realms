export type CloudCard = {
  id: string
  created_by: string
  card_data: Record<string, unknown>
  image_path: string
  price: number
  is_active: boolean
  created_at: string
}

export type CloudProfile = {
  user_id: string
  coins: number
}

type CloudSession = {
  access_token: string
  refresh_token?: string
  expires_at?: number
  user: { id: string; email?: string }
}

const CLOUD_URL = import.meta.env.VITE_SUPABASE_URL?.replace(/\/+$/, '') ?? ''
const CLOUD_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY ?? ''
const SESSION_KEY = 'shadow-cloud-session-v1'
const ADMIN_SESSION_KEY = 'shadow-game-admin-session-v1'
const ADMIN_EMAIL = 'jharbyr@gmail.com'

export const cloudConfigured = Boolean(CLOUD_URL && CLOUD_KEY)

async function getSession(): Promise<CloudSession> {
  const cached = localStorage.getItem(SESSION_KEY)
  if (cached) {
    try {
      const session = JSON.parse(cached) as CloudSession
      if (session.access_token && session.user?.id && (!session.expires_at || session.expires_at > Date.now() / 1000 + 60)) return session
      if (session.refresh_token) {
        const response = await fetch(`${CLOUD_URL}/auth/v1/token?grant_type=refresh_token`, {
          method: 'POST',
          headers: { apikey: CLOUD_KEY, 'Content-Type': 'application/json' },
          body: JSON.stringify({ refresh_token: session.refresh_token }),
        })
        if (response.ok) {
          const refreshed = await response.json() as CloudSession & { expires_in?: number }
          refreshed.expires_at = Date.now() / 1000 + (refreshed.expires_in ?? 3600)
          localStorage.setItem(SESSION_KEY, JSON.stringify(refreshed))
          return refreshed
        }
      }
    } catch (error) {
      console.warn('La sesión de la nube guardada no se pudo reutilizar.', error)
    }
  }

  const response = await fetch(`${CLOUD_URL}/auth/v1/signup`, {
    method: 'POST',
    headers: { apikey: CLOUD_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ data: {} }),
  })
  if (!response.ok) throw new Error(`No se pudo crear la sesión en la nube (HTTP ${response.status}).`)
  const created = await response.json() as CloudSession & { expires_in?: number }
  if (!created.access_token || !created.user?.id) throw new Error('El servicio de autenticación no devolvió una sesión válida.')
  created.expires_at = Date.now() / 1000 + (created.expires_in ?? 3600)
  localStorage.setItem(SESSION_KEY, JSON.stringify(created))
  return created
}

async function cloudFetch<T>(path: string, init: RequestInit = {}, session?: CloudSession): Promise<T> {
  if (!cloudConfigured) throw new Error('La base de datos en la nube aún no está configurada.')
  const currentSession = session ?? await getSession()
  const response = await fetch(`${CLOUD_URL}${path}`, {
    ...init,
    headers: {
      apikey: CLOUD_KEY,
      Authorization: `Bearer ${currentSession.access_token}`,
      'Content-Type': 'application/json',
      ...init.headers,
    },
  })
  if (!response.ok) {
    const body = await response.text()
    throw new Error(`La solicitud a la base de datos falló (HTTP ${response.status}): ${body.slice(0, 240)}`)
  }
const body = await response.text()
if (!body) return undefined as T
return JSON.parse(body) as T
}


export async function signInGameAdministrator(email: string, password: string): Promise<void> {
  if (!cloudConfigured) throw new Error('La conexión con la base de datos no está configurada.')
  if (email.toLowerCase() !== ADMIN_EMAIL) throw new Error('Esta cuenta no tiene autorización de administrador.')
  const response = await fetch(`${CLOUD_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: CLOUD_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  })
  if (!response.ok) {
    const body = await response.text()
    throw new Error(response.status === 400 || response.status === 401
      ? 'Correo o contraseña incorrectos. Tu contraseña actual no se ha modificado.'
      : `No se pudo verificar el acceso (HTTP ${response.status}).`)
  }
  const session = await response.json() as CloudSession & { expires_in?: number }
  if (!session.access_token || session.user?.email?.toLowerCase() !== ADMIN_EMAIL) throw new Error('La cuenta autenticada no coincide con el administrador autorizado.')
  session.expires_at = Date.now() / 1000 + (session.expires_in ?? 3600)
  localStorage.setItem(ADMIN_SESSION_KEY, JSON.stringify(session))
}

export async function getGameAdministratorEmail(): Promise<string> {
  try {
    const session = JSON.parse(localStorage.getItem(ADMIN_SESSION_KEY) || 'null') as CloudSession | null
    if (!session?.access_token || !session.user?.email || session.user.email.toLowerCase() !== ADMIN_EMAIL) return ''
    if (session.expires_at && session.expires_at <= Date.now() / 1000 + 60) {
      if (!session.refresh_token) return ''
      const response = await fetch(`${CLOUD_URL}/auth/v1/token?grant_type=refresh_token`, {
        method: 'POST', headers: { apikey: CLOUD_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: session.refresh_token }),
      })
      if (!response.ok) { localStorage.removeItem(ADMIN_SESSION_KEY); return '' }
      const refreshed = await response.json() as CloudSession & { expires_in?: number }
      if (refreshed.user?.email?.toLowerCase() !== ADMIN_EMAIL) { localStorage.removeItem(ADMIN_SESSION_KEY); return '' }
      refreshed.expires_at = Date.now() / 1000 + (refreshed.expires_in ?? 3600)
      localStorage.setItem(ADMIN_SESSION_KEY, JSON.stringify(refreshed))
    }
    return ADMIN_EMAIL
  } catch { return '' }
}

export async function uploadSharedPresentationImage(file: File): Promise<string> {
  if (!cloudConfigured) throw new Error('La conexión con la nube no está configurada.')
  const stored = localStorage.getItem(ADMIN_SESSION_KEY)
  if (!stored) throw new Error('Inicia sesión como administrador antes de subir la imagen.')
  let session = JSON.parse(stored) as CloudSession
  if (session.expires_at && session.expires_at <= Date.now() / 1000 + 60) {
    await getGameAdministratorEmail()
    const refreshed = localStorage.getItem(ADMIN_SESSION_KEY)
    if (!refreshed) throw new Error('La sesión de administrador venció. Vuelve a entrar.')
    session = JSON.parse(refreshed) as CloudSession
  }
  if (!session.access_token || session.user?.email?.toLowerCase() !== ADMIN_EMAIL) throw new Error('La sesión de administrador no es válida.')
  const extension = file.name.match(/\.([a-z0-9]+)$/i)?.[1]?.toLowerCase() || 'png'
  const path = `${session.user.id}/presentacion/${crypto.randomUUID()}.${extension}`
  const response = await fetch(`${CLOUD_URL}/storage/v1/object/marketplace-cards/${path.split('/').map(encodeURIComponent).join('/')}`, {
    method: 'POST',
    headers: {
      apikey: CLOUD_KEY,
      Authorization: `Bearer ${session.access_token}`,
      'Content-Type': file.type || 'application/octet-stream',
      'x-upsert': 'true',
    },
    body: file,
  })
  if (!response.ok) {
    const body = await response.text()
    throw new Error(`No se pudo subir la imagen (HTTP ${response.status}): ${body.slice(0, 220)}`)
  }
  return `${CLOUD_URL}/storage/v1/object/public/marketplace-cards/${path.split('/').map(encodeURIComponent).join('/')}`
}

export async function loadSharedGameSettings(): Promise<Record<string, unknown> | null> {
  if (!cloudConfigured) return null
  const response = await fetch(`${CLOUD_URL}/rest/v1/game_settings?setting_key=eq.presentation&select=setting_value`, {
    headers: { apikey: CLOUD_KEY },
  })
  if (!response.ok) throw new Error(`No se pudo leer la presentación compartida (HTTP ${response.status}).`)
  const rows = await response.json() as Array<{ setting_value?: Record<string, unknown> }>
  return rows[0]?.setting_value ?? null
}

let sharedSettingsWriteQueue: Promise<void> = Promise.resolve()

export async function saveSharedGameSettings(patch: Record<string, unknown>): Promise<void> {
  const operation = sharedSettingsWriteQueue.then(async () => {
    const stored = localStorage.getItem(ADMIN_SESSION_KEY)
    if (!stored) throw new Error('Inicia sesión como administrador para guardar los cambios compartidos.')
    let session = JSON.parse(stored) as CloudSession
    if (session.expires_at && session.expires_at <= Date.now() / 1000 + 60) {
      await getGameAdministratorEmail()
      const refreshed = localStorage.getItem(ADMIN_SESSION_KEY)
      if (!refreshed) throw new Error('La sesión de administrador venció. Vuelve a entrar.')
      session = JSON.parse(refreshed) as CloudSession
    }
    if (!session?.access_token || session.user?.email?.toLowerCase() !== ADMIN_EMAIL) throw new Error('Inicia sesión como administrador para guardar los cambios compartidos.')
    const current = await loadSharedGameSettings()
    const settingValue = { ...(current || {}), ...patch }
    const response = await fetch(`${CLOUD_URL}/rest/v1/game_settings?on_conflict=setting_key`, {
      method: 'POST',
      headers: {
        apikey: CLOUD_KEY,
        Authorization: `Bearer ${session.access_token}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: JSON.stringify({ setting_key: 'presentation', setting_value: settingValue, updated_by: session.user.id }),
    })
    if (!response.ok) {
      const body = await response.text()
      throw new Error(`No se pudo guardar la presentación compartida (HTTP ${response.status}): ${body.slice(0, 240)}`)
    }
  })
  sharedSettingsWriteQueue = operation.catch(() => undefined)
  return operation
}

export async function registerGamePlayer(username: string, email: string, password: string): Promise<void> {
  if (!cloudConfigured) throw new Error('La conexión con la nube no está configurada.')
  const cleanName = username.trim()
  const cleanEmail = email.trim().toLowerCase()
  if (cleanName.length < 3) throw new Error('El nombre de jugador debe tener al menos 3 caracteres.')
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) throw new Error('Introduce un correo electrónico válido.')
  if (password.length < 8) throw new Error('La contraseña debe tener al menos 8 caracteres.')
  const response = await fetch(`${CLOUD_URL}/auth/v1/signup`, {
    method: 'POST',
    headers: { apikey: CLOUD_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: cleanEmail, password, data: { username: cleanName, display_name: cleanName } }),
  })
  if (!response.ok) {
    const body = await response.text()
    throw new Error(response.status === 409 ? 'Ese correo ya está registrado. Inicia sesión.' : `No se pudo crear la cuenta (HTTP ${response.status}): ${body.slice(0, 180)}`)
  }
  const session = await response.json() as CloudSession & { expires_in?: number }
  if (!session.access_token || !session.user?.id) throw new Error('La cuenta fue creada. Revisa tu correo para confirmar el registro y después inicia sesión.')
  session.expires_at = Date.now() / 1000 + (session.expires_in ?? 3600)
  localStorage.setItem(SESSION_KEY, JSON.stringify(session))
  let selectedName = ''
  try {
    const selected = JSON.parse(localStorage.getItem('shadow-hero') || 'null')
    selectedName = typeof selected?.name === 'string' ? selected.name.trim() : ''
  } catch { /* se usa el nombre de la cuenta */ }
  localStorage.setItem('shadow-player-identity', JSON.stringify({ name: selectedName || cleanName, title: '', image: '' }))
}

export async function signInGamePlayer(email: string, password: string): Promise<void> {
  if (!cloudConfigured) throw new Error('La conexión con la nube no está configurada.')
  const response = await fetch(`${CLOUD_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: CLOUD_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
  })
  if (!response.ok) {
    const body = await response.text()
    throw new Error(response.status === 400 || response.status === 401
      ? 'Correo o contraseña incorrectos.'
      : `No se pudo iniciar sesión (HTTP ${response.status}): ${body.slice(0, 180)}`)
  }
  const session = await response.json() as CloudSession & { expires_in?: number }
  if (!session.access_token || !session.user?.id) throw new Error('El servicio no devolvió una sesión válida.')
  session.expires_at = Date.now() / 1000 + (session.expires_in ?? 3600)
  localStorage.setItem(SESSION_KEY, JSON.stringify(session))
  const username = typeof (session.user as CloudSession['user'] & { user_metadata?: { username?: string; display_name?: string } }).user_metadata?.username === 'string'
    ? (session.user as CloudSession['user'] & { user_metadata?: { username?: string; display_name?: string } }).user_metadata!.username!
    : ''
  let selectedName = ''
  try {
    const selected = JSON.parse(localStorage.getItem('shadow-hero') || 'null')
    selectedName = typeof selected?.name === 'string' ? selected.name.trim() : ''
  } catch { /* se usa el nombre de la cuenta */ }
  const displayName = selectedName || username
  if (displayName) localStorage.setItem('shadow-player-identity', JSON.stringify({ name: displayName, title: '', image: '' }))
}

export function signOutGamePlayer(): void {
  localStorage.removeItem(SESSION_KEY)
}

export async function initializeCloudPlayer(): Promise<{ profile: CloudProfile; userId: string }> {
  const session = await getSession()
  await cloudFetch('/rest/v1/player_profiles?on_conflict=user_id', {
    method: 'POST',
    headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' },
    body: JSON.stringify({ user_id: session.user.id }),
  }, session)
  const rows = await cloudFetch<CloudProfile[]>(`/rest/v1/player_profiles?user_id=eq.${session.user.id}&select=user_id,coins`, {}, session)
  const profile = rows[0]
  if (!profile || !Number.isInteger(profile.coins)) throw new Error('No se pudo cargar el monedero del jugador.')
  return { profile, userId: session.user.id }
}

function isRetiredCardData(card: Record<string, unknown>) {
  return card.id === 1014 || card.serial === '80604091' || card.cardCode === 'JHA1-00707' || card.id === 1022 || card.serial === '02863439'
}

export async function fetchMarketplace(): Promise<CloudCard[]> {
  const cards = await cloudFetch<CloudCard[]>('/rest/v1/marketplace_cards?select=id,created_by,card_data,image_path,price,is_active,created_at&is_active=eq.true&order=created_at.desc')
  return cards.filter(card => !isRetiredCardData(card.card_data))
}

export async function fetchPlayerInventory(): Promise<CloudCard[]> {
  const rows = await cloudFetch<Array<{ marketplace_cards: CloudCard | null }>>(
    '/rest/v1/player_inventory?select=marketplace_cards(id,created_by,card_data,image_path,price,is_active,created_at)',
  )
  return rows.flatMap(row => row.marketplace_cards && !isRetiredCardData(row.marketplace_cards.card_data) ? [row.marketplace_cards] : [])
}

export async function fetchPlayerDeck(): Promise<string[] | null> {
  const session = await getSession()
  const rows = await cloudFetch<Array<{ card_keys: unknown }>>(
    `/rest/v1/player_decks?user_id=eq.${session.user.id}&select=card_keys`,
    {},
    session,
  )
  return Array.isArray(rows[0]?.card_keys) && rows[0].card_keys.every(key => typeof key === 'string') ? rows[0].card_keys : null
}

export function cloudCardImageUrl(path: string) {
  return `${CLOUD_URL}/storage/v1/object/public/marketplace-cards/${path}`
}

export async function saveCloudDeck(cardKeys: string[]): Promise<void> {
  const session = await getSession()
  await cloudFetch('/rest/v1/player_decks?on_conflict=user_id', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ user_id: session.user.id, card_keys: cardKeys }),
  }, session)
}

export async function buyCloudCard(cardId: string): Promise<CloudProfile> {
  const rows = await cloudFetch<CloudProfile[]>('/rest/v1/rpc/purchase_marketplace_card', {
    method: 'POST',
    body: JSON.stringify({ requested_card_id: cardId }),
  })
  if (!rows[0]) throw new Error('La compra no devolvió el saldo actualizado.')
  return rows[0]
}

export async function awardCloudCoins(amount: number): Promise<number> {
  const rows = await cloudFetch<CloudProfile[]>('/rest/v1/rpc/award_player_coins', {
    method: 'POST',
    body: JSON.stringify({ amount_to_award: amount }),
  })
  if (!rows[0]) throw new Error('No se recibió el saldo actualizado tras la recompensa.')
  return rows[0].coins
}

export async function publishCloudCard(card: Record<string, unknown>, image: File, price: number): Promise<CloudCard> {
  const session = await getSession()
  const extension = image.name.match(/\.([a-z0-9]+)$/i)?.[1]?.toLowerCase() || 'img'
  const imagePath = `${session.user.id}/${crypto.randomUUID()}.${extension}`
  const uploadResponse = await fetch(`${CLOUD_URL}/storage/v1/object/marketplace-cards/${imagePath}`, {
    method: 'POST',
    headers: {
      apikey: CLOUD_KEY,
      Authorization: `Bearer ${session.access_token}`,
      'Content-Type': image.type || 'application/octet-stream',
      'x-upsert': 'false',
    },
    body: image,
  })
  if (!uploadResponse.ok) {
    const body = await uploadResponse.text()
    throw new Error(`No se pudo subir la imagen (HTTP ${uploadResponse.status}): ${body.slice(0, 240)}`)
  }
  const rows = await cloudFetch<CloudCard[]>('/rest/v1/marketplace_cards', {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ created_by: session.user.id, card_data: card, image_path: imagePath, price, is_active: true }),
  }, session)
  if (!rows[0]) throw new Error('La carta no quedó registrada en la tienda.')
  return rows[0]
}

export async function updateOwnCloudCard(id: string, card: Record<string, unknown>, price: number): Promise<CloudCard> {
  const session = await getSession()
  const rows = await cloudFetch<CloudCard[]>(`/rest/v1/marketplace_cards?id=eq.${encodeURIComponent(id)}&created_by=eq.${session.user.id}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ card_data: card, price }),
  }, session)
  if (!rows[0]) throw new Error('No se pudo editar la publicación. Comprueba los permisos de la tienda.')
  return rows[0]
}

export async function deleteOwnCloudCard(id: string, imagePath: string): Promise<void> {
  const session = await getSession()
  const rows = await cloudFetch<CloudCard[]>(`/rest/v1/marketplace_cards?id=eq.${encodeURIComponent(id)}&created_by=eq.${session.user.id}&select=id`, {
    method: 'DELETE',
    headers: { Prefer: 'return=representation' },
  }, session)
  if (!rows[0]) throw new Error('No se pudo borrar la carta de la nube: no pertenece a esta cuenta o no existe.')
  const storageResponse = await fetch(`${CLOUD_URL}/storage/v1/object/marketplace-cards/${imagePath.split('/').map(encodeURIComponent).join('/')}`, {
    method: 'DELETE',
    headers: { apikey: CLOUD_KEY, Authorization: `Bearer ${session.access_token}` },
  })
  if (!storageResponse.ok && storageResponse.status !== 404) {
    console.warn('La carta se borró, pero no se pudo retirar su imagen de la nube.')
  }
}

export async function removeOwnCloudCard(id: string): Promise<void> {
  const session = await getSession()
  const rows = await cloudFetch<CloudCard[]>(`/rest/v1/marketplace_cards?id=eq.${encodeURIComponent(id)}&created_by=eq.${session.user.id}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ is_active: false }),
  }, session)
  if (!rows[0]) throw new Error('No se pudo retirar la publicación. Comprueba los permisos de la tienda.')
}

export async function getVisionAccessToken(): Promise<string> { return (await getSession()).access_token }
