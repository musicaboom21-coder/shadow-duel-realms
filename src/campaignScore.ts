// Partitura original de campaña: sintetizador procedural, sin archivos de audio externos.
export function startSound() {
  let ctx: AudioContext | undefined
  try { ctx = new AudioContext() } catch { /* audio no disponible */ }
  const master = ctx?.createGain()
  if (ctx && master) { master.gain.value = 0.20; master.connect(ctx.destination); void ctx.resume() }
  let scene = 1, tick = 0, stopped = false
  const themes = [
    [110,130.81,164.81,146.83,110,98,130.81,103.83],
    [130.81,155.56,196,174.61,155.56,130.81,116.54,98],
    [146.83,174.61,220,196,174.61,146.83,130.81,110],
    [164.81,196,246.94,220,196,164.81,146.83,123.47],
    [110,164.81,220,196,164.81,130.81,146.83,110]
  ]
  function note(freq: number, duration: number, volume: number, type: OscillatorType = 'sine') {
    if (!ctx || !master || stopped) return
    const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain()
    o.type = type; o.frequency.value = freq
    g.gain.setValueAtTime(0.001,t)
    g.gain.exponentialRampToValueAtTime(volume,t+0.06)
    g.gain.exponentialRampToValueAtTime(0.001,t+duration)
    o.connect(g); g.connect(master); o.start(t); o.stop(t+duration+0.02)
    o.onended = () => { o.disconnect(); g.disconnect() }
  }
  function beat() {
    const theme = themes[Math.max(0,Math.min(4,scene-1))]
    const f = theme[tick % theme.length]
    note(f*2,0.65,0.22,'sine')
    if (tick%4===0) { note(f/2,1.8,0.23,'triangle'); note(f*1.5,1.4,0.08,'sine') }
    if (scene===4 && tick%2===0) note(55,0.22,0.35,'triangle')
    tick++
  }
  beat()
  const timer = window.setInterval(beat, 460)
  return {
    setScene(n: number) { scene=n; tick=0 },
    hit() { note(73.42,0.6,0.5,'triangle'); note(293.66,0.9,0.22,'sine'); note(440,0.7,0.12,'sine') },
    mute(on: boolean) { if (ctx && master) master.gain.setTargetAtTime(on?0:0.20,ctx.currentTime,0.03) },
    stop() { stopped=true; window.clearInterval(timer); if(ctx) void ctx.close() }
  }
}
