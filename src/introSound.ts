// Música y ambiente generados en el navegador: no usan archivos.
export function startSound() {
  const ctx = new AudioContext()
  const master = ctx.createGain()
  master.gain.value = 0.5
  master.connect(ctx.destination)

  // Ruido filtrado: lluvia en el callejón, viento en las demás escenas
  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
  noise.getChannelData(0).forEach((_, i, data) => { data[i] = Math.random() * 2 - 1 })
  const source = ctx.createBufferSource()
  source.buffer = noise
  source.loop = true
  const filter = ctx.createBiquadFilter()
  const air = ctx.createGain()
  source.connect(filter).connect(air).connect(master)
  source.start()

  const tone = (frequency: number, type: OscillatorType, volume: number, attack: number, length: number) => {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    const now = ctx.currentTime
    osc.type = type
    osc.frequency.value = frequency
    gain.gain.setValueAtTime(0, now)
    gain.gain.linearRampToValueAtTime(volume, now + attack)
    gain.gain.exponentialRampToValueAtTime(0.001, now + length)
    osc.connect(gain).connect(master)
    osc.start(now)
    osc.stop(now + length)
  }

  // Escala árabe sobre re, para el aire egipcio
  const scale = [293.66, 311.13, 369.99, 392, 440, 466.16, 554.37, 587.33]
  let scene = 1
  let beat = 0
  const timer = window.setInterval(() => {
    const battle = scene === 4
    if (beat % 16 === 0) { tone(73.42, 'sawtooth', 0.07, 2, 8); tone(110, 'sine', 0.12, 2, 8) }
    if (battle && beat % 2 === 0) tone(55, 'sine', 0.5, 0.01, 0.35)
    if (battle || beat % 3 === 0) tone(scale[[0, 1, 2, 4, 3, 2, 1, 0, 5, 4, 7, 6][beat % 12]], 'triangle', 0.09, 0.03, battle ? 0.5 : 1.8)
    beat += 1
  }, 420)

  return {
    setScene(next: number) {
      scene = next
      filter.type = next === 1 ? 'highpass' : 'lowpass'
      filter.frequency.value = next === 1 ? 1800 : 450
      air.gain.value = next === 1 ? 0.09 : 0.14
    },
    hit() { tone(48, 'sawtooth', 0.6, 0.01, 0.8) },
    mute(value: boolean) { master.gain.value = value ? 0 : 0.5 },
    stop() { window.clearInterval(timer); void ctx.close() },
  }
}
