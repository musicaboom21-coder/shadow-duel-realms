import { useEffect, useRef } from 'react'
import * as THREE from 'three'

export type Mood = 'idle' | 'happy' | 'hurt' | 'win' | 'lose'

// Compañero 3D hecho con figuras básicas: no necesita archivos de modelo.
export default function Companion3D({ mood, beat }: { mood: Mood; beat: number }) {
  const host = useRef<HTMLDivElement>(null)
  const state = useRef({ mood, since: 0 })
  useEffect(() => { state.current = { mood, since: performance.now() } }, [mood, beat])

  useEffect(() => {
    const el = host.current
    if (!el) return
    let renderer: THREE.WebGLRenderer
    try { renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true }) } catch { return }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.setSize(el.clientWidth, el.clientHeight)
    el.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(35, el.clientWidth / el.clientHeight, 0.1, 20)
    camera.position.set(0, 0.05, 5)
    scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x2a1840, 2.2))
    const sun = new THREE.DirectionalLight(0xffffff, 1.6)
    sun.position.set(2, 3, 4)
    scene.add(sun)

    const hero = new THREE.Group()
    scene.add(hero)
    // Sombreado de dibujo animado: tres tonos y contorno oscuro
    const ramp = new THREE.DataTexture(new Uint8Array([110, 185, 255]), 3, 1, THREE.RedFormat)
    ramp.needsUpdate = true
    const toon = (color: number) => new THREE.MeshToonMaterial({ color, gradientMap: ramp })
    const ink = new THREE.MeshBasicMaterial({ color: 0x0d0a14, side: THREE.BackSide })
    const skin = toon(0xf1c29e), hair = toon(0x14a89c), jacket = toon(0xf1eee6), shirt = toon(0x24304f), trim = toon(0xf08a24), pants = toon(0x343b55), white = toon(0xffffff), black = toon(0x17121f), iris = toon(0xd9771c)
    const add = (parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0, outline = true) => {
      const mesh = new THREE.Mesh(geometry, material)
      mesh.position.set(x, y, z)
      if (outline) {
        const edge = new THREE.Mesh(geometry, ink)
        edge.scale.setScalar(1.07)
        mesh.add(edge)
      }
      parent.add(mesh)
      return mesh
    }
    const group = (parent: THREE.Object3D, x: number, y: number, z = 0) => {
      const g = new THREE.Group()
      g.position.set(x, y, z)
      parent.add(g)
      return g
    }
    const capsule = (r: number, length: number) => new THREE.CapsuleGeometry(r, length, 8, 20)
    const ball = (r: number) => new THREE.SphereGeometry(r, 32, 24)

    for (const x of [-0.14, 0.14]) {
      add(hero, capsule(0.11, 0.56), pants, x, -0.84)
      add(hero, capsule(0.12, 0.12), black, x, -1.25, 0.07).rotation.x = Math.PI / 2
    }
    add(hero, new THREE.CylinderGeometry(0.3, 0.23, 0.68, 24), jacket, 0, -0.15).scale.z = 0.7
    add(hero, new THREE.BoxGeometry(0.17, 0.62, 0.04), shirt, 0, -0.15, 0.2, false)
    add(hero, new THREE.CylinderGeometry(0.245, 0.245, 0.09, 24), trim, 0, -0.49).scale.z = 0.72
    for (const side of [-1, 1]) add(hero, new THREE.ConeGeometry(0.1, 0.24, 4), trim, side * 0.16, 0.2, 0.14).rotation.z = side * -0.8
    add(hero, capsule(0.08, 0.1), skin, 0, 0.26)

    const head = group(hero, 0, 0.62)
    add(head, ball(0.33), skin).scale.set(0.95, 1.05, 0.95)
    add(head, new THREE.SphereGeometry(0.36, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.4), hair, 0, 0.04, -0.02).rotation.x = -0.25
    add(head, ball(0.3), hair, 0, -0.01, -0.13)
    // Mechones: flequillo hacia un lado y puntas cortas en la nuca
    const lock = (x: number, y: number, z: number, length: number, rz: number, rx = 0) => add(head, new THREE.ConeGeometry(0.09, length, 8), hair, x, y, z).rotation.set(rx, 0, rz)
    for (let i = 0; i < 5; i++) lock(-0.2 + i * 0.1, 0.24 - i * 0.012, 0.26, 0.24, Math.PI - 0.55, -0.15)
    for (let i = 0; i < 5; i++) lock(-0.26 + i * 0.13, -0.17, -0.22, 0.3, Math.PI + (i - 2) * 0.25, 0.35)

    const eyes = [-0.12, 0.12].map(x => {
      const eye = group(head, x, -0.01, 0.305)
      add(eye, ball(0.075), white, 0, 0, 0, false).scale.set(1, 1.15, 0.35)
      add(eye, ball(0.047), iris, 0, -0.005, 0.022, false).scale.set(1, 1.2, 0.35)
      add(eye, ball(0.024), black, 0, -0.005, 0.038, false)
      add(eye, ball(0.013), white, 0.018, 0.022, 0.058, false)
      add(eye, capsule(0.012, 0.14), black, 0, 0.085, 0.02, false).rotation.z = Math.PI / 2 - x
      return eye
    })
    const brows = [-1, 1].map(side => add(head, capsule(0.012, 0.11), black, side * 0.12, 0.14, 0.33, false))
    const mouth = add(head, new THREE.TorusGeometry(0.055, 0.011, 8, 20, Math.PI), black, 0, -0.15, 0.31, false)

    // Brazos con codo; el izquierdo lleva un disco de luz y la mano derecha una carta
    const arms = [-1, 1].map(side => {
      const shoulder = group(hero, side * 0.36, 0.1)
      add(shoulder, capsule(0.085, 0.2), jacket, 0, -0.16)
      const elbow = group(shoulder, 0, -0.33)
      add(elbow, capsule(0.07, 0.2), jacket, 0, -0.14)
      add(elbow, new THREE.CylinderGeometry(0.08, 0.08, 0.07, 16), trim, 0, -0.24)
      add(elbow, ball(0.075), skin, 0, -0.35)
      return { shoulder, elbow }
    })
    const glow = new THREE.MeshBasicMaterial({ color: 0x55e6ff })
    const disc = group(arms[0].elbow, -0.11, -0.16)
    disc.rotation.z = Math.PI / 2
    add(disc, new THREE.CylinderGeometry(0.19, 0.19, 0.04, 32), shirt)
    add(disc, new THREE.TorusGeometry(0.19, 0.022, 8, 40), glow, 0, 0, 0, false).rotation.x = Math.PI / 2
    const card = group(arms[1].elbow, 0, -0.47, 0.06)
    add(card, new THREE.BoxGeometry(0.18, 0.26, 0.012), trim)
    add(card, new THREE.OctahedronGeometry(0.045), glow, 0, 0, 0.02, false)

    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    renderer.setAnimationLoop(now => {
      const { mood: current, since } = state.current
      const age = (now - since) / 1000
      const m = current === 'idle' || (age > 1.8 && (current === 'happy' || current === 'hurt')) ? 'idle' : current
      const t = calm ? 0 : now / 1000
      const happy = m === 'happy', win = m === 'win', hurt = m === 'hurt', lose = m === 'lose'
      const drawing = m === 'idle' && t % 8 > 5.8
      const ease = (from: number, to: number) => from + (to - from) * (calm ? 1 : 0.13)
      const pose = (i: number, x: number, z: number, bend: number) => {
        const { shoulder, elbow } = arms[i]
        shoulder.rotation.x = ease(shoulder.rotation.x, x)
        shoulder.rotation.z = ease(shoulder.rotation.z, z)
        elbow.rotation.x = ease(elbow.rotation.x, bend)
      }
      // Izquierdo: disco al frente. Derecho: señala, celebra, se cubre o muestra la carta
      if (hurt) { pose(0, -1.1, 0.3, -1.6); pose(1, -1.1, -0.3, -1.6) }
      else if (win) { pose(0, 0, -2.6, -0.2); pose(1, 0, 2.6, -0.2) }
      else if (lose) { pose(0, 0.1, -0.1, 0); pose(1, 0.1, 0.1, 0) }
      else {
        pose(0, -0.35, -0.3, -1.1)
        if (happy) pose(1, -1.5, 0.1, -0.05)
        else if (drawing) pose(1, -0.6, 0.55, -1.9)
        else pose(1, Math.sin(t * 1.6) * 0.06, 0.22, -0.35)
      }
      card.visible = !win && !lose

      hero.position.set(hurt && !calm ? Math.sin(t * 40) * 0.05 : 0,
        -0.05 + (win && !calm ? Math.abs(Math.sin(t * 6)) * 0.18 : Math.sin(t * 1.8) * 0.02), 0)
      hero.rotation.y = ease(hero.rotation.y, happy || drawing ? -0.2 : Math.sin(t * 0.7) * 0.3)
      hero.rotation.x = ease(hero.rotation.x, lose ? 0.16 : hurt ? -0.16 : 0)
      head.rotation.set(ease(head.rotation.x, lose ? 0.4 : hurt ? 0.15 : 0), Math.sin(t * 0.9) * 0.18, Math.sin(t * 0.6) * 0.05)

      const blink = !calm && t % 3.4 < 0.12
      eyes.forEach(eye => { eye.scale.y = blink || hurt ? 0.15 : lose ? 0.55 : 1 })
      brows.forEach((brow, i) => { brow.rotation.z = Math.PI / 2 + (i ? 1 : -1) * (happy || drawing ? 0.28 : hurt || lose ? -0.3 : 0.05) })
      mouth.rotation.z = hurt || lose ? 0 : Math.PI
      glow.color.setHex(hurt || lose ? 0xff4668 : 0x55e6ff)
      renderer.render(scene, camera)
    })

    return () => {
      renderer.setAnimationLoop(null)
      scene.traverse(object => {
        if (object instanceof THREE.Mesh) { object.geometry.dispose(); (object.material as THREE.Material).dispose() }
      })
      ramp.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
      renderer.domElement.remove()
    }
  }, [])

  return <div ref={host} className="companion-3d" aria-hidden="true" />
}
