// No paid API calls. Card recognition is performed locally in the browser.
import { readCardImage } from './cardOcr'
export type VisionFields = Record<string, string | number>
export const visionConfigured = false
export async function analyzeCardImage(file: File): Promise<VisionFields> {
  return readCardImage(file)
}
