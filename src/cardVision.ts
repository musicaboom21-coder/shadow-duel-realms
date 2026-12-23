import { getVisionAccessToken } from './cloud'
export type VisionFields = Record<string, string | number>
export const visionConfigured = Boolean(import.meta.env.VITE_CARD_VISION_URL)
export async function analyzeCardImage(file: File): Promise<VisionFields> {
  const url = import.meta.env.VITE_CARD_VISION_URL
  if (!url) throw new Error('El servicio de visión avanzada aún no está configurado.')
  const image = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('No se pudo leer la imagen.'))
    reader.readAsDataURL(file)
  })
  const token = await getVisionAccessToken()
  const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ image }) })
  if (!response.ok) throw new Error('El servicio de visión no pudo analizar la imagen.')
  const data = await response.json() as { fields?: VisionFields }
  if (!data.fields || typeof data.fields !== 'object') throw new Error('Respuesta de visión inválida.')
  return data.fields
}
