// Local OCR: images are processed in the browser; no API key is embedded.
type OCRResult = { data: { text: string } }
type OCRWorker = { recognize: (file: File) => Promise<OCRResult>; terminate: () => Promise<void> }
type OCRLibrary = { createWorker: (language: string) => Promise<OCRWorker> }
let loader: Promise<OCRLibrary> | undefined
function loadOCR(): Promise<OCRLibrary> {
  if (!loader) loader = new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js'
    script.onload = () => {
      const lib = (window as unknown as { Tesseract?: OCRLibrary }).Tesseract
      if (lib) resolve(lib); else reject(new Error('No se pudo cargar el lector.'))
    }
    script.onerror = () => reject(new Error('No se pudo cargar el lector OCR.'))
    document.head.appendChild(script)
  }).catch(error => { loader = undefined; throw error })
  return loader
}
export async function readCardImage(file: File): Promise<Record<string, string | number>> {
  const lib = await loadOCR()
  const worker = await lib.createWorker('spa+eng')
  try {
    const { data } = await worker.recognize(file)
    const text = data.text.replace(/\r/g, '')
    const lines = text.split('\n').map(x => x.trim()).filter(Boolean)
    const result: Record<string, string | number> = {}
    const stats = text.match(/(?:ATK|ATQ)\s*[/.:]?\s*(\d+|\?)\s*[/|\s]*\s*(?:DEF|DEFENSA)\s*[/.:]?\s*(\d+|\?)/i)
    if (stats) {
      result.atkDisplay = stats[1]; result.defDisplay = stats[2]
      if (stats[1] !== '?') result.atk = Number(stats[1])
      if (stats[2] !== '?') result.def = Number(stats[2])
    }
    const code = text.match(/\b([A-Z0-9]{2,6})[-–]([A-Z0-9]{2,8})\b/i)
    if (code) { result.cardCode = code[0]; result.codePrefix = code[1] }
    const serial = lines.find(x => /^\d{8}$/.test(x))
    if (serial) result.serial = serial
    const edition = text.match(/\b(?:1st Edition|First Edition|Limited Edition|Edici[oó]n 1|Primera Edici[oó]n|Edici[oó]n Limitada)\b/i)
    if (edition) result.edition = edition[0]
    const attribute = text.match(/\b(Oscuridad|Divinidad|Tierra|Fuego|Luz|Agua|Viento)\b/i)
    if (attribute) result.element = attribute[1][0].toUpperCase() + attribute[1].slice(1).toLowerCase()
    const level = text.match(/\b(?:Nivel|Level)\s*[:：]?\s*(\d{1,2})\b/i)
    if (level && +level[1] >= 1 && +level[1] <= 12) result.level = +level[1]
    const race = text.match(/\[\s*([^\]/\n]+?)(?:\s*\/[^\]]*)?\s*\]/)
    if (race) result.race = race[1].trim()
    // Read the printed type line rather than guessing from the effect text.
    const typeLine = (text.match(/\[([^\]\n]+)\]/)?.[1] ?? '').toLowerCase()
    const typeRules: [RegExp, string][] = [
      [/p[eé]ndulo|pendulum/, 'pendulum'], [/sincron[ií]a|synchron/, 'synchro'],
      [/fusi[oó]n|fusion/, 'fusion'], [/ritual/, 'ritual'], [/\bxyz\b/, 'xyz'],
      [/enlace|\blink\b/, 'link'], [/efecto|effect/, 'effect'], [/normal/, 'normal'],
      [/m[aá]gica|\bspell\b/, 'spell'], [/trampa|\btrap\b/, 'trap'],
    ]
    const detectedType = typeRules.find(([pattern]) => pattern.test(typeLine))
    if (detectedType) result.cardType = detectedType[1]
    const bracketLine = lines.findIndex(x => x.includes('[') && x.includes(']'))
    if (bracketLine >= 0) {
      const body: string[] = []
      for (const line of lines.slice(bracketLine + 1)) {
        if (/(?:ATK|ATQ|DEF|\b\d{8}\b)/i.test(line)) break
        if (!/^[A-Z0-9]{2,6}[-–][A-Z0-9]{2,8}$/i.test(line)) body.push(line)
      }
      if (body.length) result.effect = body.join(' ')
    }
    // Preserve the recognized text for review, without replacing the original card image.
    if (lines.length) result.ocrText = lines.join('\n')
    return result
  } finally { await worker.terminate() }
}
