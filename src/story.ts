export type Line = { scene: number; who: string; text: string; fx?: 'flash' | 'hit' | 'shatter'; lp?: number }
const n = (scene: number, text: string, extra: Partial<Line> = {}): Line => ({ scene, who: 'narrator', text, ...extra })
const i = (scene: number, text: string, extra: Partial<Line> = {}): Line => ({ scene, who: 'ishizu', text, ...extra })
const h = (scene: number, text: string): Line => ({ scene, who: 'hero', text })

export const SCRIPT: Line[] = [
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


export type StoryCharacter = { id: string; name: string; image?: string }
export type Story = { lines: Line[]; characters: StoryCharacter[]; backgrounds: Record<string,string>; cast?: Record<string,string[]>; backgroundEffects?: Record<string,number>; gateOpponentId?: string }
export const DEFAULT_STORY: Story = { lines: SCRIPT, characters: [{id:'ishizu',name:'Ishizu'}], backgrounds: {} }
export function readStory(): Story {
  try {
    const saved = JSON.parse(localStorage.getItem('shadow-intro-story-v1') || 'null')
    if (saved && Array.isArray(saved.lines) && saved.lines.length && Array.isArray(saved.characters)) return {...saved, backgrounds: saved.backgrounds || {}}
  } catch { /* usar historia original */ }
  return DEFAULT_STORY
}

function storyDB(): Promise<IDBDatabase> {
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open('shadow-story-storage',1)
    request.onupgradeneeded=()=>request.result.createObjectStore('stories')
    request.onsuccess=()=>resolve(request.result)
    request.onerror=()=>reject(request.error)
  })
}
export async function saveStory(story: Story): Promise<void> {
  const db=await storyDB()
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('stories','readwrite')
    tx.objectStore('stories').put(story,'intro')
    tx.oncomplete=()=>{db.close();resolve()}
    tx.onerror=()=>{db.close();reject(tx.error)}
    tx.onabort=()=>{db.close();reject(tx.error)}
  })
}
export async function loadStory(): Promise<Story> {
  try {
    const db=await storyDB()
    return await new Promise<Story>((resolve,reject)=>{
      const tx=db.transaction('stories','readonly')
      const req=tx.objectStore('stories').get('intro')
      req.onsuccess=()=>resolve(req.result || readStory())
      req.onerror=()=>reject(req.error)
      tx.oncomplete=()=>db.close()
    })
  } catch { return readStory() }
}
