import * as THREE from 'three'
import { Character, type PortraitFace } from '../../world/Character'

/**
 * 방에서 걷는 3D 캐릭터를 라면 게임 화면에 쓸 그림으로 찍어요.
 * 게임 창을 처음 열 때 작은 렌더러로 표정 · 포즈별 한 장씩 찍고(PNG), 렌더러는 바로 정리해요.
 * 그림 비율은 예전 2D 캐릭터와 같은 240 : 340이라 자리 · 크기를 그대로 써요.
 */
export type GirlMood = 'smile' | 'happy' | 'sulky'

const SHOTS: Record<GirlMood, [PortraitFace, 'down' | 'up' | 'scrub']> = {
  smile: ['normal', 'down'],
  happy: ['happy', 'up'],
  sulky: ['sulky', 'scrub'],
}
const W = 480
const H = 680

let shots: Record<GirlMood, string> | null = null

export function girlPortrait(mood: GirlMood) {
  shots ??= takeShots()
  return shots[mood]
}

function takeShots() {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
  renderer.setPixelRatio(1)
  renderer.setSize(W, H, false)
  renderer.setClearColor(0x000000, 0)

  const scene = new THREE.Scene()
  scene.add(new THREE.HemisphereLight('#ffffff', '#f3e6d6', 2.2))
  const sun = new THREE.DirectionalLight('#fff4e2', 2.2)
  sun.position.set(2, 4, 5)
  scene.add(sun)

  const character = new Character()
  scene.add(character.root)

  // 정면에서 살짝 위: 똥머리 끝(약 1.8)부터 발끝까지 들어오게
  const viewH = 1.9
  const viewW = (viewH * W) / H
  const camera = new THREE.OrthographicCamera(-viewW / 2, viewW / 2, viewH / 2, -viewH / 2, 0.1, 30)
  camera.position.set(0, 1.5, 8)
  camera.lookAt(0, 0.9, 0)
  camera.updateProjectionMatrix()

  const out = {} as Record<GirlMood, string>
  for (const mood of Object.keys(SHOTS) as GirlMood[]) {
    const [face, arms] = SHOTS[mood]
    character.posePortrait(face, arms)
    renderer.render(scene, camera)
    out[mood] = renderer.domElement.toDataURL('image/png')
  }

  character.root.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh) return
    mesh.geometry.dispose()
    for (const m of [mesh.material].flat()) {
      ;(m as THREE.MeshStandardMaterial).map?.dispose()
      m.dispose()
    }
  })
  renderer.dispose()
  renderer.forceContextLoss()
  return out
}
