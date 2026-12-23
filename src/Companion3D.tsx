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
    camera.position.set(0, 0.35, 6)
    scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x2a1840, 2.2))
    const sun = new THREE.DirectionalLight(0xffffff, 1.6)
    sun.position.set(2, 3, 4)
    scene.add(sun)

    const hero = new THREE.Group()
    scene.add(hero)
    const add = (geometry: THREE.BufferGeometry, color: number, x = 0, y = 0, z = 0) => {
      const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: 0.55 }))
      mesh.position.set(x, y, z)
      hero.add(mesh)
      return mesh
    }
    const robe = add(new THREE.ConeGeometry(0.75, 1.3, 24), 0x4b3a9b, 0, -0.55)
    add(new THREE.SphereGeometry(0.55, 32, 24), 0xf2d3b8, 0, 0.35)
    const eyes = [-0.19, 0.19].map(x => add(new THREE.SphereGeometry(0.08, 16, 12), 0x151225, x, 0.38, 0.51))
    add(new THREE.TorusGeometry(0.55, 0.1, 12, 32), 0x2d2266, 0, 0.72).rotation.x = Math.PI / 2
    add(new THREE.ConeGeometry(0.48, 0.95, 24), 0x4b3a9b, 0, 1.2)
    add(new THREE.OctahedronGeometry(0.14), 0xffd35a, 0, 1.75)
    const hands = [-0.8, 0.8].map(x => add(new THREE.SphereGeometry(0.16, 16, 12), 0xf2d3b8, x, -0.35, 0.2))

    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    renderer.setAnimationLoop(now => {
      const { mood: current, since } = state.current
      const age = (now - since) / 1000
      const m = current === 'idle' || (age > 1.8 && (current === 'happy' || current === 'hurt')) ? 'idle' : current
      const t = calm ? 0 : now / 1000
      const cheering = m === 'happy' || m === 'win'
      hero.position.set(
        m === 'hurt' && !calm ? Math.sin(t * 40) * 0.12 : 0,
        -0.2 + (cheering && !calm ? Math.abs(Math.sin(t * 7)) * 0.4 : Math.sin(t * 2) * 0.08), 0)
      hero.rotation.set(m === 'lose' ? 0.35 : 0, cheering && !calm ? Math.sin(t * 5) * 0.6 : Math.sin(t) * 0.25, m === 'hurt' ? -0.18 : 0)
      hands.forEach(hand => { hand.position.y = cheering ? 0.45 : m === 'lose' ? -0.75 : -0.35 })
      eyes.forEach(eye => { eye.scale.y = m === 'hurt' || m === 'lose' ? 0.3 : 1 })
      ;(robe.material as THREE.MeshStandardMaterial).color.setHex(m === 'hurt' ? 0xb8345c : 0x4b3a9b)
      renderer.render(scene, camera)
    })

    return () => {
      renderer.setAnimationLoop(null)
      scene.traverse(object => {
        if (object instanceof THREE.Mesh) { object.geometry.dispose(); (object.material as THREE.Material).dispose() }
      })
      renderer.dispose()
      renderer.forceContextLoss()
      renderer.domElement.remove()
    }
  }, [])

  return <div ref={host} className="companion-3d" aria-hidden="true" />
}
