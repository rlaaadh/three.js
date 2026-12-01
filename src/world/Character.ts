import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type { Spot, SpotAction } from './Room'
import { groundHeight, planPath, slideMove } from './Navigation'
import { damp, dampAngle, easeInOutCubic } from '../utils/math'
import { handFont } from '../utils/fonts'

type State = 'idle' | 'walk' | 'steer' | 'transition' | SpotAction

/** 동작 중에 머리 위에 떠 있는 손글씨 */
export const EMOTE_TEXTS: Partial<Record<SpotAction, string>> = { eat: '냠냠' }

const WALK_SPEED = 2.6
const TRANSITION_TIME = 0.55
/** 발자국 간격 */
const STEP_LENGTH = 0.3

const COLORS = {
  skin: '#ffe1cc',
  hair: '#d9822f',
  denim: '#8fb3dc',
  denimCuff: '#a9c6e6',
  button: '#f2c230',
  shoe: '#8a4f2a',
  nose: '#f07a3c',
}

/** 게임 그림용 정지 포즈 표정 */
export type PortraitFace = 'normal' | 'happy' | 'sulky'

const material = (color: string, roughness = 0.6) => new THREE.MeshStandardMaterial({ color, roughness })

/**
 * 임시 캐릭터 (일자 앞머리 아이).
 * 나중에 GLB 모델 + 애니메이션으로 교체할 때는 build()와 pose 부분만 바꾸면 돼요.
 * 상태: idle → walk(클릭) / steer(드래그) → transition → lie / sit / eat / wash / chill / cook
 */
export class Character {
  readonly root = new THREE.Group()
  /** 동작별 머리 위 글씨 (Zzz, 냠냠) */
  readonly emotes = new THREE.Group()
  state: State = 'idle'
  /** 한 걸음 디딜 때마다 호출돼요 (발자국 찍기용) */
  onStep: ((x: number, y: number, z: number, yaw: number) => void) | null = null
  /** 침대 · 책상 · 식탁 · 주방 동작을 시작하면 그 동작, 일어나기 시작하면 null로 불려요 */
  onAction: ((action: SpotAction | null) => void) | null = null

  private readonly model = new THREE.Group()
  private readonly head = new THREE.Group()
  private readonly hips: THREE.Group[] = []
  private readonly shoulders: THREE.Group[] = []

  private path: THREE.Vector3[] = []
  private stepDistance = 0
  private stepSide = 1
  private onArrive: (() => void) | null = null
  private yaw = Math.PI / 4 // 처음엔 카메라 쪽을 바라봐요
  private time = 0
  /** 타자 치기 · 설거지 박박처럼 손을 빠르게 놀리는 남은 시간 */
  private busyHandsTime = 0
  /** 활짝 웃는 표정 남은 시간 */
  private smileTime = 0
  private readonly faces = { normal: faceTexture('normal'), happy: faceTexture('happy'), sleep: faceTexture('sleep') }
  private readonly faceMaterial = new THREE.MeshStandardMaterial({ map: this.faces.normal, roughness: 0.65 })
  /** 설거지 벌칙 표정 (게임 그림에서만 써서 필요할 때 만들어요) */
  private sulkyFace: THREE.CanvasTexture | null = null
  private spot: Spot | null = null
  /** 드래그 방향 (월드 xz 단위 벡터)과 세기(0~1). null이면 드래그 중이 아니에요 */
  private steerDir: THREE.Vector3 | null = null
  private steerStrength = 0
  /** 드래그 중 실제로 움직였는지 (벽에 막히면 제자리에 서요) */
  private moving = false
  private readonly emoteSprites: Partial<Record<SpotAction, THREE.Sprite>> = {}
  private transition: {
    fromP: THREE.Vector3
    toP: THREE.Vector3
    fromQ: THREE.Quaternion
    toQ: THREE.Quaternion
    t: number
    done: () => void
  } | null = null

  constructor() {
    this.root.add(this.model)
    this.root.rotation.y = this.yaw
    this.build()
    this.root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.castShadow = true
    })
    this.emoteSprites.lie = createZzz()
    for (const [action, text] of Object.entries(EMOTE_TEXTS) as [SpotAction, string][]) {
      this.emoteSprites[action] = createEmote(text)
    }
    this.emotes.add(...Object.values(this.emoteSprites))
  }

  /**
   * 게임 창 같은 2D 화면에 그림으로 쓸 정지 포즈 (src/ui/ramen/portrait.ts).
   * 정면을 보고 서서 표정 · 팔만 바꿔요. 방에서 움직이는 캐릭터와는 따로 만든 인스턴스에만 쓰세요.
   */
  posePortrait(face: PortraitFace, arms: 'down' | 'up' | 'scrub' = 'down') {
    this.root.rotation.y = 0
    this.head.rotation.set(0, 0, 0)
    this.faceMaterial.map = face === 'sulky' ? (this.sulkyFace ??= faceTexture('sulky')) : this.faces[face]
    this.shoulders.forEach((shoulder, i) => {
      const s = i === 0 ? -1 : 1
      // 만세: 팔을 양옆 위로 · 설거지: 두 팔을 앞으로 내밀어요
      shoulder.rotation.set(arms === 'scrub' ? -1.1 : arms === 'up' ? -0.35 : 0, 0, arms === 'up' ? s * 1.95 : s * 0.08)
    })
  }

  /** 바닥의 한 지점으로 걸어가요 */
  moveTo(point: THREE.Vector3) {
    if (this.state === 'transition') return
    this.leaveSpot(() => this.walk(point, null))
  }

  /**
   * 드래그한 방향으로 계속 걸어가요. 손을 떼면 null로 불러서 멈춰요.
   * @param dir 월드 xz 방향 (길이 무관)
   * @param strength 0~1, 드래그를 짧게 하면 천천히 걸어요
   */
  steer(dir: THREE.Vector3 | null, strength = 1) {
    if (!dir || dir.lengthSq() < 1e-8) {
      this.steerDir = null
      if (this.state === 'steer') this.state = 'idle'
      return
    }
    const starting = !this.steerDir
    this.steerDir = (this.steerDir ?? new THREE.Vector3()).set(dir.x, 0, dir.z).normalize()
    this.steerStrength = THREE.MathUtils.clamp(strength, 0, 1)
    if (!starting) return
    // 누워있거나 앉아있으면 먼저 일어나요. 클릭으로 가던 길은 취소해요
    this.path = []
    this.onArrive = null
    if (this.state !== 'transition') this.leaveSpot(() => {})
  }

  /** 침대 · 책상 같은 지점으로 가서 동작해요 */
  perform(spot: Spot) {
    if (this.state === 'transition' || this.spot === spot) return
    this.leaveSpot(() => this.walk(spot.approach, () => this.enter(spot)))
  }

  /** 하던 걸 다 멈추고 그 자리에 바로 서요 (집 ↔ 게임방으로 넘어갈 때, 화면이 덮여 있는 동안) */
  placeAt(point: THREE.Vector3, yaw: number) {
    this.spot = null
    this.transition = null
    this.path = []
    this.onArrive = null
    this.steerDir = null
    this.state = 'idle'
    this.yaw = yaw
    this.root.position.copy(point)
    this.root.rotation.set(0, yaw, 0)
  }

  /** 동작 중이면 일어나서 제자리에 서요 */
  standUp() {
    if (this.state === 'transition') return
    this.leaveSpot(() => {})
  }

  /** 책상에 앉아 있을 때 잠깐 타닥타닥 빠르게 타자를 쳐요 */
  typeKey() {
    this.busyHandsTime = 0.25
  }

  /** 싱크대 앞에서 잠깐 박박 접시를 문질러요 */
  scrub() {
    this.busyHandsTime = 0.2
  }

  /** 가스레인지 앞에서 잠깐 냄비에 재료를 넣거나 휘휘 저어요 */
  stir() {
    this.busyHandsTime = 0.3
  }

  /** 오락기 버튼을 딸깍딸깍 */
  pressButtons() {
    this.busyHandsTime = 0.2
  }

  /** 냉장고 앞에서 잠깐 튜브를 꾹꾹 주물러요 */
  knead() {
    this.busyHandsTime = 0.2
  }

  /** 잠깐 활짝 웃어요 */
  smile(duration = 1.8) {
    this.smileTime = Math.max(this.smileTime, duration)
    this.updateFace()
  }

  update(dt: number) {
    this.time += dt
    this.busyHandsTime = Math.max(this.busyHandsTime - dt, 0)
    this.smileTime = Math.max(this.smileTime - dt, 0)
    this.updateFace()

    if (this.steerDir && (this.state === 'idle' || this.state === 'walk')) this.state = 'steer'
    if (this.state === 'walk') this.updateWalk(dt)
    if (this.state === 'steer') this.updateSteer(dt)
    if (this.state === 'transition') this.updateTransition(dt)
    this.updatePose(dt)
    this.updateEmotes()
  }

  // ---------- 이동 ----------

  private walk(point: THREE.Vector3, onArrive: (() => void) | null) {
    // 벽에 막히면 벽 끝을 돌아가는 경로로 걸어가요
    this.path = planPath(this.root.position, point)
    this.onArrive = onArrive
    this.state = 'walk'
  }

  private updateWalk(dt: number) {
    const pos = this.root.position
    const target = this.path[0]
    if (!target) {
      this.state = 'idle'
      const cb = this.onArrive
      this.onArrive = null
      cb?.()
      return
    }

    const dx = target.x - pos.x
    const dz = target.z - pos.z
    const dist = Math.hypot(dx, dz)
    if (dist < 0.03) {
      this.path.shift()
      return
    }

    const step = Math.min(WALK_SPEED * dt, dist)
    pos.x += (dx / dist) * step
    pos.z += (dz / dist) * step
    this.afterMove(step, Math.atan2(dx, dz), dt)
  }

  private updateSteer(dt: number) {
    const dir = this.steerDir
    if (!dir) return
    const pos = this.root.position
    const speed = WALK_SPEED * (0.45 + 0.55 * this.steerStrength)
    const next = slideMove(pos, dir.x * speed * dt, dir.z * speed * dt)
    const step = Math.hypot(next.x - pos.x, next.z - pos.z)
    pos.x = next.x
    pos.z = next.z
    this.moving = step > speed * dt * 0.2
    // 막혀 있어도 누른 방향으로는 몸을 돌려요
    this.afterMove(step, Math.atan2(dir.x, dir.z), dt)
  }

  /** 걸은 뒤 공통 처리: 바닥 높이 · 방향 · 발자국 */
  private afterMove(step: number, heading: number, dt: number) {
    const pos = this.root.position
    // 집 ↔ 종이 사이 단차를 부드럽게 오르내려요
    pos.y = damp(pos.y, groundHeight(pos.x, pos.z), 18, dt)
    this.yaw = dampAngle(this.yaw, heading, 12, dt)
    this.root.rotation.set(0, this.yaw, 0)

    // 일정 거리마다 왼발 · 오른발 번갈아 발자국
    this.stepDistance += step
    if (this.stepDistance >= STEP_LENGTH) {
      this.stepDistance = 0
      this.stepSide *= -1
      const side = this.stepSide * 0.1
      const x = pos.x + Math.cos(this.yaw) * side
      const z = pos.z - Math.sin(this.yaw) * side
      this.onStep?.(x, groundHeight(x, z), z, this.yaw)
    }
  }

  // ---------- 침대 · 책상 · 식탁 · 주방 진입 / 이탈 ----------

  private enter(spot: Spot) {
    this.spot = spot
    this.startTransition(spot.position, spot.quaternion, () => {
      this.state = spot.action
      this.onAction?.(spot.action)
    })
  }

  private leaveSpot(next: () => void) {
    const spot = this.spot
    if (!spot || this.state !== spot.action) {
      this.spot = null
      next()
      return
    }
    this.spot = null
    this.onAction?.(null)
    this.yaw = Math.atan2(spot.approach.x - spot.position.x, spot.approach.z - spot.position.z)
    const standQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, this.yaw, 0))
    this.startTransition(spot.approach, standQ, () => {
      this.state = 'idle'
      next()
    })
  }

  private startTransition(toP: THREE.Vector3, toQ: THREE.Quaternion, done: () => void) {
    this.state = 'transition'
    this.transition = {
      fromP: this.root.position.clone(),
      toP: toP.clone(),
      fromQ: this.root.quaternion.clone(),
      toQ: toQ.clone(),
      t: 0,
      done,
    }
  }

  private updateTransition(dt: number) {
    const tr = this.transition
    if (!tr) return
    tr.t = Math.min(tr.t + dt / TRANSITION_TIME, 1)
    const e = easeInOutCubic(tr.t)
    this.root.position.lerpVectors(tr.fromP, tr.toP, e)
    this.root.position.y += Math.sin(e * Math.PI) * 0.35 // 폴짝
    this.root.quaternion.slerpQuaternions(tr.fromQ, tr.toQ, e)
    if (tr.t >= 1) {
      this.transition = null
      tr.done()
    }
  }

  // ---------- 자세 ----------

  private updatePose(dt: number) {
    const [hipL, hipR] = this.hips
    const [shL, shR] = this.shoulders
    let legL = 0
    let legR = 0
    let armL = 0
    let armR = 0
    let bob = 0

    let stirZ = 0

    if (this.state === 'walk' || (this.state === 'steer' && this.moving)) {
      const phase = Math.sin(this.time * 11)
      legL = phase * 0.7
      legR = -phase * 0.7
      armL = -phase * 0.6
      armR = phase * 0.6
      bob = Math.abs(Math.sin(this.time * 11)) * 0.05
    } else if (this.state === 'sit') {
      legL = legR = -Math.PI / 2
      if (this.busyHandsTime > 0) {
        // 타자 게임: 양손을 번갈아 빠르게 타닥타닥
        armL = -0.95 + Math.sin(this.time * 32) * 0.12
        armR = -0.95 - Math.sin(this.time * 32) * 0.12
      } else {
        armL = armR = -0.9 + Math.sin(this.time * 6) * 0.08 // 공부하는 척 끄적끄적
      }
    } else if (this.state === 'eat') {
      legL = legR = -Math.PI / 2
      armL = -0.9
      armR = -1.0 - (Math.sin(this.time * 4) * 0.5 + 0.5) * 1.0 // 냠냠: 숟가락을 입으로
    } else if (this.state === 'wash') {
      // 설거지: 두 손을 싱크대로 뻗고, 문지를 때는 박박 빠르게
      const fast = this.busyHandsTime > 0
      const swing = Math.sin(this.time * (fast ? 30 : 4)) * (fast ? 0.2 : 0.05)
      armL = -1.15 + swing
      armR = -1.15 - swing
      stirZ = fast ? Math.cos(this.time * 30) * 0.25 : 0
    } else if (this.state === 'chill') {
      // 얼초 만들기: 두 손으로 튜브를 쥐고, 주무르거나 토핑을 뿌릴 때는 꾹꾹
      const fast = this.busyHandsTime > 0
      const squeeze = fast ? Math.sin(this.time * 24) * 0.18 : Math.sin(this.time * 3) * 0.04
      armL = -1.0 + squeeze
      armR = -1.0 + squeeze
    }

    if (this.state === 'cook') {
      // 라면 끓이기: 왼손은 냄비 손잡이, 오른손은 젓가락. 재료를 넣거나 옮길 때는 휘휘 빠르게
      const fast = this.busyHandsTime > 0
      armL = -1.1
      armR = -1.2 + Math.sin(this.time * (fast ? 18 : 3)) * (fast ? 0.15 : 0.04)
      stirZ = fast ? Math.sin(this.time * 18) * 0.3 : 0
    }

    if (this.state === 'play') {
      // 오락기: 왼손은 조이스틱, 오른손은 버튼. 젤리를 움직일 때는 딸깍딸깍 빠르게
      const fast = this.busyHandsTime > 0
      armL = -1.05 + Math.sin(this.time * (fast ? 26 : 3)) * (fast ? 0.12 : 0.03)
      armR = -1.05 - Math.sin(this.time * (fast ? 30 : 3)) * (fast ? 0.14 : 0.03)
    }

    hipL.rotation.x = damp(hipL.rotation.x, legL, 14, dt)
    hipR.rotation.x = damp(hipR.rotation.x, legR, 14, dt)
    shL.rotation.x = damp(shL.rotation.x, armL, 14, dt)
    shR.rotation.x = damp(shR.rotation.x, armR, 14, dt)
    shR.rotation.z = damp(shR.rotation.z, stirZ, 16, dt)
    this.model.position.y = damp(this.model.position.y, bob, 20, dt)

    // 숨쉬기 · 고개 까딱
    this.model.scale.y = 1 + Math.sin(this.time * 2.4) * 0.015
    this.head.rotation.z = Math.sin(this.time * 1.4) * (this.state === 'lie' ? 0.02 : 0.06)
  }

  /** 표정: 웃는 중이면 활짝, 침대에 누워 있으면 눈 감고 쿨쿨, 아니면 평소 */
  private updateFace() {
    const face = this.smileTime > 0 ? this.faces.happy : this.state === 'lie' ? this.faces.sleep : this.faces.normal
    if (this.faceMaterial.map !== face) this.faceMaterial.map = face
  }

  private updateEmotes() {
    for (const [action, sprite] of Object.entries(this.emoteSprites) as [SpotAction, THREE.Sprite][]) {
      sprite.visible = this.state === action
      if (!sprite.visible) continue
      this.head.getWorldPosition(sprite.position)
      // Zzz는 누운 머리 옆, 냠냠은 머리 위로 (앞머리 · 번 머리에 가리지 않게)
      sprite.position.y += (action === 'lie' ? 0.6 : 0.95) + Math.sin(this.time * 2) * 0.08
      sprite.position.x += 0.2
      const material = sprite.material as THREE.SpriteMaterial
      material.opacity = 0.6 + Math.sin(this.time * 2) * 0.3
    }
  }

  // ---------- 모델링 (임시 도형) ----------

  private build() {
    const hair = material(COLORS.hair, 0.45)
    const skin = material(COLORS.skin, 0.65)
    const denim = material(COLORS.denim, 0.85)
    const stripes = new THREE.MeshStandardMaterial({ map: stripeTexture(4), roughness: 0.8, side: THREE.DoubleSide })
    const sleeveStripes = new THREE.MeshStandardMaterial({ map: stripeTexture(3), roughness: 0.8 })

    const add = (
      parent: THREE.Object3D,
      geometry: THREE.BufferGeometry,
      mat: THREE.Material,
      position: [number, number, number],
      scale?: [number, number, number],
      rotation?: [number, number, number],
    ) => {
      const mesh = new THREE.Mesh(geometry, mat)
      mesh.position.set(...position)
      if (scale) mesh.scale.set(...scale)
      if (rotation) mesh.rotation.set(...rotation)
      parent.add(mesh)
      return mesh
    }
    const sphere = (r = 1, w = 32, h = 24) => new THREE.SphereGeometry(r, w, h)
    const roundBox = (w: number, h: number, d: number, r: number) => new RoundedBoxGeometry(w, h, d, 3, r)

    for (const s of [-1, 1]) {
      // 다리: 멜빵바지 + 롤업 밑단 + 로퍼 (엉덩이 관절 기준으로 회전)
      const hip = new THREE.Group()
      hip.position.set(s * 0.11, 0.3, 0)
      this.model.add(hip)
      this.hips.push(hip)
      add(hip, new THREE.CylinderGeometry(0.1, 0.105, 0.2, 20), denim, [0, -0.08, 0])
      add(hip, new THREE.CylinderGeometry(0.115, 0.115, 0.06, 20), material(COLORS.denimCuff, 0.85), [0, -0.19, 0])
      add(hip, sphere(), material(COLORS.shoe, 0.35), [0, -0.255, 0.035], [0.105, 0.065, 0.155])

      // 팔: 줄무늬 소매 + 손 (어깨 관절 기준으로 회전)
      const shoulder = new THREE.Group()
      shoulder.position.set(s * 0.19, 0.74, 0)
      this.model.add(shoulder)
      this.shoulders.push(shoulder)
      add(shoulder, new THREE.CapsuleGeometry(0.075, 0.14, 4, 16), sleeveStripes, [s * 0.04, -0.1, 0], undefined, [0, 0, s * 0.35])
      add(shoulder, sphere(0.07), skin, [s * 0.08, -0.26, 0.01], [1, 1.1, 0.9])
    }

    // 몸통: 줄무늬 티 + 멜빵바지 (가슴판, 주머니, 끈, 노란 단추)
    // 상체: 어깨가 둥글게 이어지는 한 덩어리 (옆에서 본 윤곽을 회전시켜 만든 모양)
    const torsoProfile = [
      [0.23, 0.48],
      [0.235, 0.6],
      [0.23, 0.68],
      [0.215, 0.73],
      [0.18, 0.775],
      [0.12, 0.805],
      [0.06, 0.818],
      [0.001, 0.82],
    ].map(([r, y]) => new THREE.Vector2(r, y))
    add(this.model, new THREE.LatheGeometry(torsoProfile, 40), stripes, [0, 0, 0])
    add(this.model, new THREE.CylinderGeometry(0.24, 0.26, 0.26, 32), denim, [0, 0.42, 0])
    add(this.model, roundBox(0.28, 0.22, 0.06, 0.025), denim, [0, 0.6, 0.2], undefined, [-0.12, 0, 0])
    add(this.model, roundBox(0.12, 0.08, 0.02, 0.008), material(COLORS.denimCuff, 0.85), [0, 0.59, 0.237], undefined, [-0.12, 0, 0])
    for (const s of [-1, 1]) {
      add(this.model, roundBox(0.06, 0.18, 0.03, 0.012), denim, [s * 0.11, 0.73, 0.195], undefined, [-0.45, 0, 0])
      add(this.model, sphere(0.022, 12, 8), material(COLORS.button, 0.3), [s * 0.11, 0.68, 0.235])
    }

    // 머리: 얼굴(텍스처로 그린 눈 · 볼 · 입) + 머리카락
    const head = this.head
    head.position.set(0, 1.32, 0)
    head.rotation.x = -0.12 // 위에서 내려다보는 카메라라 고개를 살짝 들어 얼굴이 잘 보이게
    this.model.add(head)

    const face = add(head, sphere(0.41, 64, 48), this.faceMaterial, [0, -0.04, 0.13])
    face.name = 'face'
    add(head, sphere(0.032, 16, 12), material(COLORS.nose, 0.35), [0, -0.135, 0.528])

    // 정수리부터 눈썹 위까지 덮는 머리 (앞쪽 끝선이 일자 앞머리가 돼요)
    add(head, new THREE.SphereGeometry(0.43, 64, 24, 0, Math.PI * 2, 0, 1.45), hair, [0, -0.04, 0.13])
    // 뒷머리: 뒤통수만 감싸고, 아래로 내려오지 않게 해서 목이 보이게
    add(head, sphere(0.43, 48, 32), hair, [0, 0.0, 0.05], [1, 0.97, 0.95])
    for (const s of [-1, 1]) {
      // 양쪽 똥머리
      add(head, sphere(0.17, 32, 24), hair, [s * 0.33, 0.3, 0.0])
      // 귀
      add(head, sphere(0.075, 20, 16), skin, [s * 0.4, -0.1, 0.12], [0.6, 1, 0.85])
    }

    // 목 + 티셔츠 깃
    add(this.model, new THREE.CylinderGeometry(0.085, 0.09, 0.14, 20), skin, [0, 0.85, 0.02])
    add(this.model, new THREE.TorusGeometry(0.095, 0.028, 10, 24), material('#fbfbf8', 0.8), [0, 0.81, 0.02], undefined, [Math.PI / 2, 0, 0])
  }
}

/** 흰색 + 네이비 가로 줄무늬 */
function stripeTexture(repeat: number) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fbfbf8'
  ctx.fillRect(0, 0, 64, 64)
  ctx.fillStyle = '#2f3b6b'
  ctx.fillRect(0, 22, 64, 22)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(1, repeat)
  return texture
}

/**
 * 얼굴 텍스처.
 * 구의 UV는 가로 2 : 세로 1이고, 정면(+z)은 가로 1/4 지점 · 세로 가운데에 와요.
 * happy: 눈은 ^^ 모양, 입은 활짝 벌린 미소
 */
function faceTexture(expression: 'normal' | 'happy' | 'sleep' | 'sulky' = 'normal') {
  const happy = expression === 'happy'
  const sleep = expression === 'sleep'
  const sulky = expression === 'sulky'
  const W = 1024
  const H = 512
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!
  const cx = W * 0.25
  const cy = H * 0.5

  ctx.fillStyle = COLORS.skin
  ctx.fillRect(0, 0, W, H)

  // 볼터치
  for (const s of [-1, 1]) {
    const x = cx + s * 98
    const y = cy + 62
    const g = ctx.createRadialGradient(x, y, 0, x, y, 40)
    g.addColorStop(0, `rgba(255, 128, 140, ${happy ? 0.8 : 0.6})`)
    g.addColorStop(1, 'rgba(255, 128, 140, 0)')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.ellipse(x, y, 42, 30, 0, 0, Math.PI * 2)
    ctx.fill()
  }

  for (const s of [-1, 1]) {
    const ex = cx + s * 60
    const ey = cy + 32

    if (happy) {
      // 웃는 눈: 위로 볼록한 곡선 + 바깥쪽 속눈썹
      ctx.strokeStyle = '#3a2216'
      ctx.lineCap = 'round'
      ctx.lineWidth = 8
      ctx.beginPath()
      ctx.arc(ex, ey + 12, 22, Math.PI * 1.12, Math.PI * 1.88)
      ctx.stroke()
      ctx.lineWidth = 4
      ctx.beginPath()
      ctx.moveTo(ex + s * 21, ey + 2)
      ctx.lineTo(ex + s * 33, ey - 6)
      ctx.stroke()
      // 눈썹 (살짝 올라가요)
      ctx.strokeStyle = '#a8602c'
      ctx.lineWidth = 5
      ctx.beginPath()
      ctx.moveTo(ex - 20, cy - 12)
      ctx.quadraticCurveTo(ex, cy - 24, ex + 20, cy - 12)
      ctx.stroke()
      continue
    }

    if (sulky) {
      // 반쯤 감은 눈: 일자 눈꺼풀 아래로 반달 눈동자 + 살짝 찡그린 눈썹
      ctx.fillStyle = '#3a2216'
      ctx.beginPath()
      ctx.arc(ex, ey + 4, 15, 0, Math.PI)
      ctx.fill()
      ctx.strokeStyle = '#3a2216'
      ctx.lineCap = 'round'
      ctx.lineWidth = 7
      ctx.beginPath()
      ctx.moveTo(ex - 26, ey + 4)
      ctx.lineTo(ex + 26, ey + 4)
      ctx.stroke()
      ctx.strokeStyle = '#a8602c'
      ctx.lineWidth = 5
      ctx.beginPath()
      ctx.moveTo(ex - s * 20, cy - 18)
      ctx.lineTo(ex + s * 20, cy - 8)
      ctx.stroke()
      continue
    }

    if (sleep) {
      // 감은 눈: 아래로 둥근 곡선 + 아래로 내려온 속눈썹
      ctx.strokeStyle = '#3a2216'
      ctx.lineCap = 'round'
      ctx.lineWidth = 7
      ctx.beginPath()
      ctx.arc(ex, ey - 6, 24, Math.PI * 0.12, Math.PI * 0.88)
      ctx.stroke()
      ctx.lineWidth = 4
      for (const [dx, dy, lx, ly] of [
        [20, 10, 30, 20],
        [8, 17, 12, 29],
      ]) {
        ctx.beginPath()
        ctx.moveTo(ex + s * dx, ey + dy)
        ctx.lineTo(ex + s * lx, ey + ly)
        ctx.stroke()
      }
      // 눈썹 (편안하게 살짝 내려가요)
      ctx.strokeStyle = '#a8602c'
      ctx.lineWidth = 5
      ctx.beginPath()
      ctx.moveTo(ex - 20, cy - 2)
      ctx.quadraticCurveTo(ex, cy - 10, ex + 20, cy - 2)
      ctx.stroke()
      continue
    }

    // 흰자
    ctx.fillStyle = '#ffffff'
    ctx.beginPath()
    ctx.ellipse(ex, ey, 27, 29, 0, 0, Math.PI * 2)
    ctx.fill()

    // 홍채 (아래로 갈수록 밝은 갈색)
    const iris = ctx.createLinearGradient(ex, ey - 22, ex, ey + 24)
    iris.addColorStop(0, '#5a2c12')
    iris.addColorStop(1, '#c47a3e')
    ctx.fillStyle = iris
    ctx.beginPath()
    ctx.arc(ex, ey + 3, 22, 0, Math.PI * 2)
    ctx.fill()

    // 동공
    ctx.fillStyle = '#2a140a'
    ctx.beginPath()
    ctx.arc(ex, ey + 3, 11, 0, Math.PI * 2)
    ctx.fill()

    // 하이라이트
    ctx.fillStyle = '#ffffff'
    ctx.beginPath()
    ctx.arc(ex + 8, ey - 7, 7, 0, Math.PI * 2)
    ctx.fill()
    ctx.beginPath()
    ctx.arc(ex - 8, ey + 12, 3.5, 0, Math.PI * 2)
    ctx.fill()

    // 윗눈꺼풀 라인 + 바깥쪽 속눈썹
    ctx.strokeStyle = '#3a2216'
    ctx.lineCap = 'round'
    ctx.lineWidth = 6
    ctx.beginPath()
    ctx.ellipse(ex, ey, 29, 31, 0, Math.PI * 1.08, Math.PI * 1.92)
    ctx.stroke()
    ctx.lineWidth = 4
    for (const [dx, dy, lx, ly] of [
      [26, -12, 38, -18],
      [28, -4, 41, -6],
    ]) {
      ctx.beginPath()
      ctx.moveTo(ex + s * dx, ey + dy)
      ctx.lineTo(ex + s * lx, ey + ly)
      ctx.stroke()
    }

    // 눈썹
    ctx.strokeStyle = '#a8602c'
    ctx.lineWidth = 5
    ctx.beginPath()
    ctx.moveTo(ex - 20, cy - 6)
    ctx.quadraticCurveTo(ex, cy - 16, ex + 20, cy - 6)
    ctx.stroke()
  }

  // 입
  if (happy) {
    // 활짝 벌린 입 + 혀
    ctx.save()
    ctx.beginPath()
    ctx.moveTo(cx - 28, cy + 86)
    ctx.quadraticCurveTo(cx, cy + 92, cx + 28, cy + 86)
    ctx.quadraticCurveTo(cx, cy + 136, cx - 28, cy + 86)
    ctx.closePath()
    ctx.fillStyle = '#b8424a'
    ctx.fill()
    ctx.clip()
    ctx.fillStyle = '#ff8f9c'
    ctx.beginPath()
    ctx.ellipse(cx, cy + 116, 16, 10, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  } else if (sulky) {
    // 삐죽 물결 입
    ctx.strokeStyle = '#c4524c'
    ctx.lineWidth = 5
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(cx - 20, cy + 100)
    ctx.quadraticCurveTo(cx - 10, cy + 90, cx, cy + 100)
    ctx.quadraticCurveTo(cx + 10, cy + 110, cx + 20, cy + 100)
    ctx.stroke()
  } else if (sleep) {
    // 쌔근쌔근 살짝 벌린 작은 입
    ctx.fillStyle = '#c4524c'
    ctx.beginPath()
    ctx.ellipse(cx, cy + 98, 9, 11, 0, 0, Math.PI * 2)
    ctx.fill()
  } else {
    ctx.strokeStyle = '#c4524c'
    ctx.lineWidth = 5
    ctx.beginPath()
    ctx.moveTo(cx - 18, cy + 92)
    ctx.quadraticCurveTo(cx, cy + 106, cx + 18, cy + 92)
    ctx.stroke()
  }

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

/** 머리 위에 띄우는 손글씨 한 줄 (냠냠) */
function createEmote(text: string) {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')!
  ctx.font = handFont(72)
  canvas.width = Math.ceil(ctx.measureText(text).width + 24)
  canvas.height = 112
  ctx.font = handFont(72)
  ctx.fillStyle = '#e8604c'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, 12, 60)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true }))
  const height = 0.42
  sprite.scale.set((height * canvas.width) / canvas.height, height, 1)
  sprite.visible = false
  return sprite
}

function createZzz() {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 128
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#6b6b6b'
  ctx.font = handFont(64)
  ctx.fillText('z', 30, 110)
  ctx.font = handFont(80)
  ctx.fillText('Z', 90, 85)
  ctx.font = handFont(56)
  ctx.fillText('z', 170, 50)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true }))
  sprite.scale.set(0.9, 0.45, 1)
  sprite.visible = false
  return sprite
}
