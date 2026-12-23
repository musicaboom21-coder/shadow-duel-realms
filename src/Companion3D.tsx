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
    camera.position.set(0, 0.25, 6.4)
    scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x2a1840, 2.2))
    const sun = new THREE.DirectionalLight(0xffffff, 1.6)
    sun.position.set(2, 3, 4)
    scene.add(sun)

    renderer.toneMapping = THREE.ACESFilmicToneMapping
    const rim = new THREE.DirectionalLight(0x8f6bff, 3)
    rim.position.set(-3, 2, -3)
    scene.add(rim)

    const hero = new THREE.Group()
    scene.add(hero)
    const mat = (color: number, roughness = 0.75, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness, side: THREE.DoubleSide })
    const cloth = mat(0x3b2a86), dark = mat(0x21164f), skin = mat(0xd9a887, 0.6), hair = mat(0xdedbe6, 0.9), gold = mat(0xd9a93a, 0.3, 0.8), wood = mat(0x5a3a22), black = mat(0x141020, 0.2)
    const add = (parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0) => {
      const mesh = new THREE.Mesh(geometry, material)
      mesh.position.set(x, y, z)
      parent.add(mesh)
      return mesh
    }
    const ball = (r: number) => new THREE.SphereGeometry(r, 32, 24)

    // Cuerpo: túnica con pliegues, capa y cinturón
    const profile = [[0.72, -1.25], [0.62, -0.9], [0.4, -0.35], [0.38, -0.1], [0.45, 0.08], [0.2, 0.2]].map(([x, y]) => new THREE.Vector2(x, y))
    add(hero, new THREE.LatheGeometry(profile, 14), cloth)
    const cape = add(hero, new THREE.CylinderGeometry(0.4, 0.95, 1.4, 24, 1, true, Math.PI / 2, Math.PI), dark, 0, -0.52, -0.08)
    add(hero, new THREE.TorusGeometry(0.41, 0.05, 12, 40), gold, 0, -0.34).rotation.x = Math.PI / 2
    add(hero, new THREE.OctahedronGeometry(0.1), gold, 0, -0.34, 0.45)

    // Cabeza: ojos con párpado, cejas, nariz, bigote y barba
    const head = new THREE.Group()
    head.position.y = 0.5
    hero.add(head)
    add(head, ball(0.38), skin)
    const eyes = [-0.13, 0.13].map(x => {
      const eye = new THREE.Group()
      eye.position.set(x, 0.04, 0.34)
      head.add(eye)
      add(eye, ball(0.065), mat(0xffffff, 0.2))
      add(eye, ball(0.033), black, 0, 0, 0.055)
      add(head, new THREE.CapsuleGeometry(0.025, 0.11, 4, 8), hair, x, 0.14, 0.36).rotation.z = Math.PI / 2 + x
      return eye
    })
    add(head, ball(0.07), skin, 0, -0.06, 0.39)
    for (const side of [-1, 1]) add(head, new THREE.CapsuleGeometry(0.045, 0.2, 4, 12), hair, side * 0.11, -0.14, 0.37).rotation.z = side * 1.15
    const beard = add(head, new THREE.ConeGeometry(0.27, 0.72, 24), hair, 0, -0.48, 0.27)
    beard.rotation.x = Math.PI - 0.12

    // Sombrero
    add(head, new THREE.CylinderGeometry(0.62, 0.66, 0.05, 40), dark, 0, 0.27)
    add(head, new THREE.CylinderGeometry(0.19, 0.38, 0.5, 32), cloth, 0, 0.54)
    add(head, new THREE.ConeGeometry(0.19, 0.45, 32), cloth, 0.1, 0.96).rotation.z = -0.45
    add(head, new THREE.TorusGeometry(0.37, 0.035, 8, 40), gold, 0, 0.34).rotation.x = Math.PI / 2

    // Brazos articulados en el hombro y bastón con cristal
    const arms = [-1, 1].map(side => {
      const arm = new THREE.Group()
      arm.position.set(side * 0.34, 0, 0)
      hero.add(arm)
      add(arm, new THREE.CylinderGeometry(0.09, 0.19, 0.62, 20), cloth, 0, -0.3)
      add(arm, ball(0.1), skin, 0, -0.66)
      return arm
    })
    const staff = new THREE.Group()
    staff.position.set(0, -0.66, 0.08)
    arms[1].add(staff)
    add(staff, new THREE.CylinderGeometry(0.035, 0.045, 1.7, 12), wood, 0, 0.2)
    add(staff, new THREE.TorusGeometry(0.13, 0.025, 8, 24), gold, 0, 1.13)
    const glow = new THREE.MeshStandardMaterial({ color: 0x6fe8ff, emissive: 0x35cfff, emissiveIntensity: 1.5 })
    const crystal = add(staff, new THREE.OctahedronGeometry(0.11), glow, 0, 1.13)
    const light = new THREE.PointLight(0x55ddff, 2, 3)
    crystal.add(light)

    // Chispas mágicas en órbita
    const sparks = Array.from({ length: 18 }, () => add(hero, ball(0.022), glow))

    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    renderer.setAnimationLoop(now => {
      const { mood: current, since } = state.current
      const age = (now - since) / 1000
      const m = current === 'idle' || (age > 1.8 && (current === 'happy' || current === 'hurt')) ? 'idle' : current
      const t = calm ? 0 : now / 1000
      const cheering = m === 'happy' || m === 'win'
      const sad = m === 'hurt' || m === 'lose'
      const ease = (from: number, to: number) => from + (to - from) * (calm ? 1 : 0.12)

      hero.position.set(m === 'hurt' && !calm ? Math.sin(t * 40) * 0.07 : 0,
        -0.12 + (cheering && !calm ? Math.abs(Math.sin(t * 6)) * 0.25 : Math.sin(t * 1.8) * 0.06), 0)
      hero.rotation.y = ease(hero.rotation.y, cheering ? Math.sin(t * 4) * 0.5 : Math.sin(t * 0.7) * 0.3)
      hero.rotation.x = ease(hero.rotation.x, m === 'lose' ? 0.25 : m === 'hurt' ? -0.2 : 0)

      // Respira, mira alrededor y parpadea
      head.rotation.set(ease(head.rotation.x, sad ? 0.3 : Math.sin(t * 1.8) * 0.04), Math.sin(t * 0.9) * 0.25, Math.sin(t * 0.6) * 0.06)
      const blink = !calm && t % 3.4 < 0.13
      eyes.forEach(eye => { eye.scale.y = blink ? 0.1 : sad ? 0.45 : 1 })
      beard.rotation.z = Math.sin(t * 2.2) * 0.05
      cape.rotation.x = 0.06 + Math.sin(t * 2.5) * (cheering ? 0.14 : 0.04)

      // Saluda de vez en cuando; levanta el bastón al celebrar
      const waving = m === 'idle' && t % 9 > 7
      arms[0].rotation.z = ease(arms[0].rotation.z, cheering ? -2.5 : waving ? -2.2 + Math.sin(t * 10) * 0.35 : -0.35)
      arms[1].rotation.z = ease(arms[1].rotation.z, cheering ? 2.3 : sad ? 0.15 : 0.45)
      staff.rotation.z = -arms[1].rotation.z * 0.8

      glow.color.setHex(sad ? 0xff5570 : 0x6fe8ff)
      glow.emissive.setHex(sad ? 0xff2448 : 0x35cfff)
      light.color.copy(glow.emissive)
      light.intensity = cheering ? 6 : 2 + Math.sin(t * 3)
      crystal.rotation.y = t * 2
      sparks.forEach((spark, i) => {
        const angle = t * (cheering ? 4 : 1) + i * 2.4
        const rise = (t * (cheering ? 0.9 : 0.25) + i / sparks.length) % 1
        spark.position.set(Math.cos(angle) * 0.85, -1.2 + rise * 2.4, Math.sin(angle) * 0.6)
        spark.scale.setScalar(Math.sin(rise * Math.PI) * (cheering ? 1.8 : 1))
      })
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
