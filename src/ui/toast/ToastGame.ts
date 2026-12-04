import './toast.css'
import type { Chiptune } from '../Chiptune'
import { RetroWindow } from '../RetroWindow'
import * as A from './art'
import { NICKNAME_MAX, RANK_LIMIT, limitNickname, rankingEnabled, rememberNickname, savedNickname, submitMessage } from '../typing/ranking'
import { celebrateChampion, championBefore, showChampionNote } from '../champion'
import { TOAST_BOARD, fetchToastTop, submitToastScore, toastBetter, type ToastScore } from './ranking'

/** 제한 시간(초) */
export const TIME_LIMIT = 60
/** 성공으로 치는 돈: 1분이 끝날 때 이만큼 넘게 모았으면 성공 (바꾸려면 이 숫자만 고치면 돼요) */
export const GOAL = 8000
/** 토스트 한 개 값 */
const PRICE = 1000
/** 주문이랑 다르게 만들면 (빼 달란 걸 넣으면) 손님이 그냥 가요 */
const PRICE_WRONG = 0
/** 불판에 올린 뒤 익기까지(초) */
const COOK_TIME: Record<Food, number> = { bread: 4, ham: 3, egg: 3.5 }
/** 다 익은 뒤 타기까지(초) */
const BURN_TIME = 6
/** 타기 직전 연기가 피어오르는 시간(초) */
const SMOKE_TIME = 2
/** 다 익은 재료를 톡 눌러 뒤집으면 구운 시간이 이만큼 줄어요(초). 계속 뒤집어 줘야 안 타요 (노릇한 것보다 덜 익지는 않아요) */
const FLIP_BACK = 1
/** 양배추 한 번에 넣는 양 (톡톡 썬 횟수) */
const PORTION = 3
/** 도마에 모아 둘 수 있는 최대 양 */
const MAX_SHREDS = 9
/** 한 번 썰 때 양배추가 줄어드는 폭 (그림 단위, 72까지 썰면 새 양배추) */
const CHOP_STEP = 12
/** 내 최고 기록 { money, time } (모은 돈 많은 순 → 목표까지 걸린 시간 짧은 순) */
const BEST_KEY = 'tiny-room-toast-best-v2'

type Phase = 'intro' | 'playing' | 'over'
type Food = 'bread' | 'ham' | 'egg'
type View = 'griddle' | 'board'
type ShelfKey = Food | 'sauce' | 'cabbage' | 'pickle'
/** 집어 드는 것: 선반 재료 · 소스 · 피클 · 도마(채 썬 양배추) · 불판 칸(번호) */
type Source = Food | 'sauce' | 'pickle' | 'board' | 'wrap' | number
type WrapPart = 'bread' | 'ham' | 'egg' | 'cabbage' | 'pickle'
/** 손님이 빼 달라고 할 수 있는 것 (빵은 언제나 들어가요) */
type Extra = Exclude<WrapPart, 'bread'> | 'sauce'

interface Slot {
  food: Food
  /** 불판에 올라간 뒤 지난 시간 (칸마다 불 세기가 조금씩 달라요) */
  t: number
  speed: number
  sauce: boolean
}

/** 손님 주문: skip에 있는 건 빼 달래요 */
interface Order {
  no: number
  skip: Extra[]
}

interface Wrap {
  bread: boolean
  sauce: boolean
  ham: boolean
  egg: boolean
  cabbage: boolean
  pickle: boolean
}

/** 장면 배치 (가로 · 세로 화면) */
interface Layout {
  W: number
  H: number
  wallY: number
  plank: { y: number; w: number }
  shelf: Record<ShelfKey, [number, number]>
  labelY: number
  hud: { x: number; y: number; w: number }
  /** 큰 불판 (왼쪽 위) */
  G: [number, number]
  /** 작게 줄어든 불판 · 도마 자리 (왼쪽 위, 배율) */
  mini: [number, number, number]
  wrap: [number, number]
  /** 주문서 (왼쪽 위, 너비, 높이, 한 줄에 몇 칸) */
  order: [number, number, number, number, number]
  /** 쓰레기통 (왼쪽 위) */
  trash: [number, number]
  bear: [number, number, number]
  say: [number, number]
}

const GW = 566
const GH = 380
const BH = GH - 40
const CW = (GW - 40) / 3
const CH = (GH - 40) / 2
const WRAP_W = 192
const WRAP_H = 190
const TRASH_W = 96
const TRASH_H = 100

const LANDSCAPE: Layout = {
  W: 1074,
  H: 660,
  wallY: 250,
  plank: { y: 118, w: 700 },
  shelf: { bread: [22, 26], sauce: [150, 10], ham: [232, 48], egg: [346, 46], cabbage: [484, 36], pickle: [606, 26] },
  labelY: 140,
  hud: { x: 726, y: 12, w: 334 },
  G: [252, 264],
  mini: [18, 278, 214 / GW],
  wrap: [864, 300],
  order: [866, 116, 188, 146, 2],
  trash: [918, 530],
  bear: [24, 488, 122],
  say: [128, 500],
}

const PORTRAIT: Layout = {
  W: 660,
  H: 1100,
  wallY: 300,
  plank: { y: 228, w: 660 },
  shelf: { bread: [16, 136], sauce: [138, 127], ham: [212, 158], egg: [322, 156], cabbage: [452, 151], pickle: [560, 136] },
  labelY: 250,
  hud: { x: 16, y: 14, w: 628 },
  G: [47, 320],
  mini: [24, 740, 300 / GW],
  wrap: [444, 746],
  order: [330, 742, 108, 196, 1],
  trash: [532, 972],
  bear: [340, 944, 100],
  say: [24, 980],
}

const SHELF_ART: Record<ShelfKey, () => string> = {
  bread: A.breadBag,
  sauce: () => A.bottle(56),
  ham: A.hamPack,
  egg: A.eggBasket,
  cabbage: () => A.cabbage(90),
  pickle: A.pickleJar,
}
const SHELF_W: Record<ShelfKey, number> = { bread: 104, sauce: 56, ham: 92, egg: 112, cabbage: 90, pickle: 78 }
const SHELF_NAME: Record<ShelfKey, string> = { bread: '식빵', sauce: '소스', ham: '햄', egg: '계란', cabbage: '양배추', pickle: '피클' }
/** 불판 위 재료 크기 */
const FOOD_W: Record<Food, number> = { bread: 118, ham: 112, egg: 116 }

const won = (n: number) => `${n.toLocaleString('ko-KR')}원`
const clock = (sec: number) => {
  const s = Math.max(0, Math.ceil(sec))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
/** 60초 → 1분, 90초 → 1분 30초 */
const timeText = (sec: number) => (sec % 60 === 0 ? `${sec / 60}분` : sec > 60 ? `${Math.floor(sec / 60)}분 ${sec % 60}초` : `${sec}초`)
const secText = (sec: number) => `${(Math.round(sec * 10) / 10).toFixed(1)}초`

function doneness(s: Slot): A.Doneness {
  const cook = COOK_TIME[s.food]
  if (s.t < cook) return 'raw'
  if (s.t < cook + BURN_TIME) return 'cooked'
  return 'burnt'
}

/** 다 익었지만 곧 탈 것 같은 때 (연기가 피어올라요) */
function smoky(s: Slot) {
  return doneness(s) === 'cooked' && s.t >= COOK_TIME[s.food] + BURN_TIME - SMOKE_TIME
}

function foodArt(food: Food, st: A.Doneness, w: number, sauce = false) {
  if (food === 'bread') return A.bread(st, w, sauce)
  if (food === 'ham') return A.ham(st, w)
  return A.egg(st, w)
}

const emptyWrap = (): Wrap => ({ bread: false, sauce: false, ham: false, egg: false, cabbage: false, pickle: false })

/** 주문서에 적는 순서 */
const ORDER_ROWS: (WrapPart | 'sauce')[] = ['bread', 'sauce', 'ham', 'egg', 'cabbage', 'pickle']
const ORDER_ICON: Record<WrapPart | 'sauce', () => string> = {
  bread: () => A.bread('cooked', 22),
  sauce: () => A.bottle(12),
  ham: () => A.ham('cooked', 24),
  egg: () => A.egg('cooked', 22),
  cabbage: () => A.cabbage(22),
  pickle: () => A.pickle(18),
}

/** 새 손님 주문: 첫 손님은 다 넣어 달래요, 그다음부터는 한두 가지를 빼 달라기도 해요 (피클 · 양배추 · 소스가 더 자주) */
function makeOrder(no: number): Order {
  if (no === 1) return { no, skip: [] }
  const r = Math.random()
  const count = r < 0.3 ? 0 : r < 0.8 ? 1 : 2
  const pool: Extra[] = ['pickle', 'pickle', 'cabbage', 'cabbage', 'sauce', 'sauce', 'ham', 'egg']
  const skip: Extra[] = []
  while (skip.length < count) {
    const pick = pool[Math.floor(Math.random() * pool.length)]
    if (skip.includes(pick)) continue
    // 햄 · 계란을 둘 다 빼면 너무 심심하니까 하나만
    if ((pick === 'ham' && skip.includes('egg')) || (pick === 'egg' && skip.includes('ham'))) continue
    skip.push(pick)
  }
  return { no, skip }
}

/**
 * 가스레인지에서 여는 토스트 만들기 게임 (길거리 토스트.app).
 * 식빵 · 햄 · 계란을 끌어다 불판(6칸)에 올려 굽고, 노릇한 빵엔 소스를 쭉. 다 익은 재료를 톡 누르면 뒤집혀서 구운 시간이 1초 줄어요 (자주 뒤집어 주면 덜 타요).
 * 도마를 누르면 도마가 가운데로 커지고 양배추를 톡톡 썰어요 (불판을 누르면 다시 불판이 가운데로).
 * 손님 주문서를 보고 포장지에 빵 → 햄 · 계란 · 양배추 · 피클을 모으면 토스트 완성, 한 개 1,000원.
 * 손님이 빼 달란 걸 넣으면 돈을 못 받고 손님이 가요 (잘못 만든 건 포장지째 쓰레기통에).
 * 1분 동안 팔아서 8,000원을 넘기면 성공 (모은 돈 많은 순 → 8,000원까지 걸린 시간 짧은 순으로 랭킹), 너무 오래 두면 까맣게 타요.
 * 탄 재료나 잘못 올린 재료 · 남는 양배추는 쓰레기통에 끌어다 버려요.
 */
export class ToastGame {
  /** 재료를 올리거나 옮길 때 (캐릭터가 휘휘 저어요) */
  onWork: (() => void) | null = null
  /** 토스트를 팔았을 때 (캐릭터가 웃어요) */
  onGood: (() => void) | null = null
  onClose: (() => void) | null = null

  private readonly win: RetroWindow
  private phase: Phase = 'intro'
  private view: View = 'griddle'
  private slots: (Slot | null)[] = []
  private slotKeys: string[] = []
  private wrap: Wrap = emptyWrap()
  private order: Order = makeOrder(1)
  private selling = false
  private cut = 0
  private shredCount = 0
  private money = 0
  private toasts = 0
  private elapsed = 0
  /** 목표 금액을 넘긴 시각(초), 아직이면 null */
  private reachedAt: number | null = null

  private root: HTMLElement | null = null
  private stage: HTMLElement | null = null
  private layout: Layout = LANDSCAPE
  private scale = 1
  private resizeObserver: ResizeObserver | null = null
  private press: { src: Source; el: HTMLElement; x: number; y: number; moved: boolean } | null = null
  private bearMood: A.BearMood = 'base'
  private bearTimer = 0
  private blinkIn = 3
  private sayTimer = 0
  private sellTimer = 0
  private finishTimer = 0

  constructor(private readonly music: Chiptune) {
    this.win = new RetroWindow(music, '길거리 토스트.app', '토스트 만들기 게임')
    this.win.onClose = () => {
      this.stopTimers()
      this.music.setSizzle(0)
      this.resizeObserver?.disconnect()
      this.onClose?.()
    }
    A.ensureToastDefs()
  }

  get isOpen() {
    return this.win.isOpen
  }

  open() {
    if (this.win.isOpen) return
    this.win.open()
    this.showIntro()
  }

  close() {
    this.win.close()
  }

  update(dt: number) {
    if (!this.win.isOpen || this.phase !== 'playing') return
    this.elapsed += dt
    for (const s of this.slots) if (s) this.stepSlot(s, dt)
    // 지글지글: 불판 위 재료가 많을수록 크게 (탄 건 빼고)
    const frying = this.slots.filter((s) => s && doneness(s) !== 'burnt').length
    this.music.setSizzle(frying ? 0.35 + frying * 0.11 : 0)
    this.renderSlots()
    this.renderHud()
    // 가끔 눈을 깜빡여요
    if (this.bearMood === 'base' && (this.blinkIn -= dt) <= 0) {
      this.blinkIn = 2.5 + Math.random() * 2.5
      this.setBear('blink', 0.16)
    }
    // 1분이 다 되면 끝: 목표 금액을 넘겼으면 성공
    if (this.elapsed >= TIME_LIMIT) this.finish(this.reachedAt !== null)
  }

  // ---------- 진행 ----------

  private reset() {
    this.stopTimers()
    this.music.setSizzle(0)
    this.view = 'griddle'
    this.slots = Array.from({ length: 6 }, () => null)
    this.slotKeys = Array.from({ length: 6 }, () => '')
    this.wrap = emptyWrap()
    this.order = makeOrder(1)
    this.selling = false
    this.cut = 0
    this.shredCount = 0
    this.money = 0
    this.toasts = 0
    this.elapsed = 0
    this.reachedAt = null
    this.press = null
    this.bearMood = 'base'
  }

  private stopTimers() {
    window.clearTimeout(this.bearTimer)
    window.clearTimeout(this.sayTimer)
    window.clearTimeout(this.sellTimer)
    window.clearTimeout(this.finishTimer)
  }

  private showIntro() {
    this.phase = 'intro'
    this.music.stop()
    this.reset()
    this.mountScene()
    const intro = document.createElement('div')
    intro.className = 'ts-intro'
    intro.innerHTML = `
      <div class="ts-intro__hero" aria-hidden="true">
        <div class="ts-bubble ts-intro__say">오늘 목표는 <b>${won(GOAL)}</b>!<br />맛있는 토스트 만들어 볼까?</div>
        <div class="ts-intro__bear">${A.bear('hello')}</div>
        <div class="ts-intro__toast">${A.wrappedToast(110)}</div>
      </div>
      <div class="ts-card ts-intro__card" role="dialog" aria-label="토스트 게임 방법">
        <p class="ts-intro__title">길거리 토스트 오픈!</p>
        <p class="ts-intro__goal"><b>${timeText(TIME_LIMIT)}</b> 동안 토스트를 팔아 <b>${won(GOAL)}</b> 넘게 모으기<br /><small>많이 모을수록 랭킹이 올라가요</small></p>
        <ol class="ts-steps">
          <li><span>1</span>식빵 · 햄 · 계란을 끌어다 불판에 올려요</li>
          <li><span>2</span>노릇해진 빵에 소스를 끌어다 쭉</li>
          <li><span>3</span>도마를 누르고 양배추를 톡톡 썰어요</li>
          <li><span>4</span>주문서를 보고 포장지에 빵부터, 주문대로 모으면 완성!</li>
        </ol>
        <p class="ts-tip">익은 재료를 톡 누르면 뒤집혀서 ${FLIP_BACK}초 덜 타요 · 자주 뒤집어 주기!</p>
        <p class="ts-warn">빼 달란 걸 넣으면 손님이 그냥 가요 · 잘못 만든 건 포장지째 쓰레기통에 휙</p>
        <div class="ts-buttons">
          <button type="button" class="tbutton tbutton--main" data-action="start">시작하기</button>
          ${rankingEnabled() ? '<button type="button" class="tbutton" data-action="ranking">🏆 랭킹 보기</button>' : ''}
        </div>
      </div>
    `
    this.root!.append(intro)
    this.root!.classList.add('is-intro')
    intro.querySelector('[data-action="start"]')!.addEventListener('click', () => this.start())
    intro.querySelector('[data-action="ranking"]')?.addEventListener('click', () => this.openRanking())
    setTimeout(() => intro.querySelector<HTMLButtonElement>('[data-action="start"]')?.focus({ preventScroll: true }), 450)
  }

  private start() {
    this.reset()
    this.phase = 'playing'
    this.root?.querySelector('.ts-intro')?.remove()
    this.root?.querySelector('.ts-rankpop')?.remove()
    this.root?.classList.remove('is-intro')
    this.renderScene()
    this.say('빵부터 올려 볼까?', 'hello', 1.8)
    this.music.start(144, 'toast')
  }

  private stepSlot(s: Slot, dt: number) {
    const before = doneness(s)
    const wasSmoky = smoky(s)
    s.t += dt * s.speed
    const after = doneness(s)
    // 타기 직전 연기가 나기 시작하면 치지직
    if (!wasSmoky && smoky(s)) this.music.sfx('smoke')
    if (after === before) return
    if (after === 'cooked') this.music.sfx('tick')
    else if (after === 'burnt') {
      this.music.sfx('burn')
      this.say('앗, 탔어… 쓰레기통에 휙!', 'sad', 1.6)
    }
  }

  // ---------- 재료 놓기 ----------

  /** 불판에 올리기: 놓은 곳에서 가장 가까운 빈 칸 */
  private placeFood(food: Food, x: number, y: number) {
    const i = this.nearestSlot(x, y, (s) => s === null)
    if (i < 0) {
      this.no(this.stage?.querySelector('.ts-griddle'))
      return
    }
    this.slots[i] = { food, t: 0, speed: 0.9 + Math.random() * 0.25, sauce: false }
    this.music.sfx('sear')
    this.onWork?.()
    this.renderSlots()
  }

  /** 빵에 소스 바르기 (불판 위 빵 또는 포장지 위 빵) */
  private sauceSlot(x: number, y: number) {
    const i = this.nearestSlot(x, y, (s) => !!s && s.food === 'bread' && !s.sauce && doneness(s) !== 'burnt')
    if (i < 0) {
      this.no(this.stage?.querySelector('.ts-griddle'))
      return
    }
    this.slots[i]!.sauce = true
    this.music.sfx('squirt')
    this.onWork?.()
    this.renderSlots()
  }

  /** 포장지에 올리기. 안 되면 이유를 곰돌이가 말해요 */
  private addToWrap(part: WrapPart | 'sauce', from: Slot | null = null): boolean {
    const w = this.wrap
    const fail = (line: string) => {
      this.no(this.stage?.querySelector('.ts-wrap'))
      if (line) this.say(line, 'base', 1.4)
      return false
    }
    if (this.selling) return fail('')
    if (part === 'bread') {
      if (w.bread) return fail('')
    } else if (!w.bread) return fail('빵부터 올려야 해')
    else if (part === 'sauce' ? w.sauce : w[part]) return fail('')
    if (part === 'cabbage' && this.shredCount < PORTION) return fail('양배추를 조금 더 썰자')

    if (part === 'sauce') {
      w.sauce = true
      this.music.sfx('squirt')
    } else {
      w[part] = true
      if (part === 'bread') w.sauce = !!from?.sauce
      if (part === 'cabbage') {
        this.shredCount -= PORTION
        this.renderBoard()
      }
      this.music.sfx(part === 'pickle' ? 'tick' : 'squish')
    }
    this.onWork?.()
    this.renderWrap()
    // 주문서에 있는 건 소스까지 다 모여야 완성 (소스를 마지막에 뿌려도 기다려 줘요)
    const skip = this.order.skip
    const parts: Exclude<WrapPart, 'bread'>[] = ['ham', 'egg', 'cabbage', 'pickle']
    const filled = w.bread && parts.every((p) => w[p] || skip.includes(p))
    if (filled && (w.sauce || skip.includes('sauce'))) this.sell()
    else if (filled && part !== 'sauce') this.say('소스도 쭉 뿌려 줘', 'hello', 1.6)
    return true
  }

  /** 불판 칸 → 포장지 */
  private slotToWrap(i: number) {
    const s = this.slots[i]
    if (!s) return
    const st = doneness(s)
    if (st === 'raw') {
      this.no(this.slotEl(i))
      this.say('아직 덜 익었어', 'base', 1.2)
      return
    }
    if (st === 'burnt') {
      this.no(this.slotEl(i))
      this.say('탄 건 못 넣어…', 'sad', 1.4)
      return
    }
    if (this.addToWrap(s.food, s)) {
      this.slots[i] = null
      this.renderSlots()
    }
  }

  /**
   * 굽고 있는 재료를 톡: 휙 뒤집어요. 다 익은 재료는 구운 시간이 FLIP_BACK초 줄어서 그만큼 늦게 타요
   * (계속 뒤집어 줘야 해요, 노릇한 것보다 덜 익지는 않아요). 아직 날것이면 뒤집기만 해요
   */
  private flip(i: number) {
    const s = this.slots[i]
    if (!s) return
    if (doneness(s) === 'cooked') s.t = Math.max(COOK_TIME[s.food], s.t - FLIP_BACK)
    this.music.sfx('jump')
    this.onWork?.()
    this.renderSlots()
    const food = this.slotEl(i)?.querySelector<HTMLElement>('.ts-food')
    if (!food) return
    food.classList.remove('is-flip')
    void food.offsetWidth
    food.classList.add('is-flip')
    const pop = document.createElement('span')
    pop.className = 'ts-flip-pop'
    pop.textContent = '휙!'
    this.slotEl(i)?.append(pop)
    setTimeout(() => pop.remove(), 600)
  }

  private discard(i: number) {
    if (!this.slots[i]) return
    this.slots[i] = null
    this.music.sfx('thud')
    this.renderSlots()
  }

  /** 쓰레기통에 넣기: 불판 위 재료는 어떤 상태든, 도마의 채 썬 양배추는 다, 선반에서 잘못 집은 건 그냥 내려놓기 */
  private toTrash(src: Source) {
    if (typeof src === 'number') {
      if (!this.slots[src]) return
      this.slots[src] = null
      this.renderSlots()
    } else if (src === 'board') {
      this.shredCount = 0
      this.renderBoard()
    } else if (src === 'wrap') {
      if (this.selling) return
      this.wrap = emptyWrap()
      this.renderWrap()
    }
    this.music.sfx('thud')
    const bin = this.stage?.querySelector<HTMLElement>('.ts-trash')
    if (!bin) return
    bin.classList.remove('is-gulp')
    void bin.offsetWidth
    bin.classList.add('is-gulp')
  }

  /** 토스트 완성: 종이에 싸서 팔아요 */
  private sell() {
    const w = this.wrap
    const skip = this.order.skip
    const wrong = skip.some((p) => w[p])
    const price = wrong ? PRICE_WRONG : PRICE
    this.selling = true
    if (wrong) {
      // 빼 달란 걸 넣었어요: 손님이 그냥 가 버려요
      this.music.sfx('buzz')
      this.say('주문이랑 달라… 손님이 가 버렸어', 'sad', 1.6)
      this.floatText('주문이랑 달라요!', true)
      this.stage?.querySelector('.ts-order')?.classList.add('is-angry')
    } else {
      this.money += price
      this.toasts++
      // 바스락 싸서 → 짤랑 돈 받기
      this.music.sfx('paper')
      window.setTimeout(() => this.music.sfx('coins'), 280)
      this.onGood?.()
      const reached = this.reachedAt === null && this.money >= GOAL
      if (reached) {
        // 목표 달성! 시간은 랭킹 동점 가르기에 써요. 1분이 끝날 때까지 계속 팔아요
        this.reachedAt = Math.round(this.elapsed * 10) / 10
        window.setTimeout(() => this.music.sfx('ding'), 520)
        this.say(`${won(GOAL)} 달성! 더 모아 보자`, 'joy', 1.8)
      } else this.say('완성! 맛있겠다', 'joy', 1.3)
      this.floatText(`+${won(price)}`)
      this.stage?.querySelector('.ts-order')?.classList.add('is-done')
    }
    this.renderWrap()
    this.renderHud()
    this.sellTimer = window.setTimeout(() => {
      this.selling = false
      this.wrap = emptyWrap()
      this.renderWrap()
      // 다음 손님
      if (this.phase === 'playing') {
        this.order = makeOrder(this.order.no + 1)
        this.renderOrder()
      }
    }, 900)
  }

  /** 도마에서 양배추 톡톡 */
  private chop() {
    this.cut += CHOP_STEP
    if (this.cut > 72) this.cut = CHOP_STEP
    this.shredCount = Math.min(this.shredCount + 1, MAX_SHREDS)
    this.music.sfx('chop')
    this.onWork?.()
    this.renderBoard()
    const knife = this.stage?.querySelector('.ts-knife')
    knife?.classList.remove('is-chop')
    void (knife as HTMLElement | undefined)?.offsetWidth
    knife?.classList.add('is-chop')
    const pop = document.createElement('span')
    pop.className = 'ts-chop-pop'
    pop.textContent = '탁!'
    pop.style.left = `${300 + Math.random() * 60}px`
    pop.style.top = `${40 + Math.random() * 30}px`
    this.stage?.querySelector('.ts-board')?.append(pop)
    setTimeout(() => pop.remove(), 600)
  }

  private setView(view: View) {
    if (this.view === view) return
    this.view = view
    this.music.sfx('jump')
    this.root?.classList.toggle('is-board', view === 'board')
    const label = this.stage?.querySelector('.ts-small-label')
    if (label) label.textContent = view === 'board' ? '불판' : '도마'
  }

  // ---------- 곰돌이 ----------

  private setBear(mood: A.BearMood, sec: number) {
    this.bearMood = mood
    const el = this.stage?.querySelector('.ts-bear')
    if (el) el.innerHTML = A.bear(mood)
    window.clearTimeout(this.bearTimer)
    if (mood !== 'base')
      this.bearTimer = window.setTimeout(() => {
        this.bearMood = 'base'
        const b = this.stage?.querySelector('.ts-bear')
        if (b) b.innerHTML = A.bear('base')
      }, sec * 1000)
  }

  private say(line: string, mood: A.BearMood, sec: number) {
    this.setBear(mood, sec)
    const bubble = this.stage?.querySelector<HTMLElement>('.ts-say')
    if (!bubble) return
    bubble.textContent = line
    bubble.classList.add('is-on')
    window.clearTimeout(this.sayTimer)
    this.sayTimer = window.setTimeout(() => bubble.classList.remove('is-on'), sec * 1000)
  }

  private no(el: Element | null | undefined) {
    if (!el) return
    this.music.sfx('thud')
    el.classList.remove('is-no')
    void (el as HTMLElement).offsetWidth
    el.classList.add('is-no')
  }

  private floatText(text: string, bad = false) {
    const [x, y] = this.layout.wrap
    const el = document.createElement('span')
    el.className = bad ? 'ts-float is-bad' : 'ts-float'
    el.textContent = text
    el.style.left = `${x + WRAP_W / 2}px`
    el.style.top = `${y - 20}px`
    this.stage?.append(el)
    setTimeout(() => el.remove(), 1300)
  }

  // ---------- 화면: 게임 장면 ----------

  private mountScene() {
    this.win.body.innerHTML = '<div class="ts"></div>'
    this.root = this.win.body.querySelector('.ts')!
    this.root.addEventListener('pointerdown', (e) => this.onDown(e))
    this.root.addEventListener('pointermove', (e) => this.onMove(e))
    this.root.addEventListener('pointerup', (e) => this.onUp(e))
    this.root.addEventListener('pointercancel', () => this.cancelPress())
    this.resizeObserver?.disconnect()
    this.resizeObserver = new ResizeObserver(() => this.fit())
    this.resizeObserver.observe(this.root)
    this.renderScene()
  }

  private renderScene() {
    if (!this.root) return
    const portrait = this.root.clientHeight > this.root.clientWidth * 1.05
    const L = (this.layout = portrait ? PORTRAIT : LANDSCAPE)
    const [gx, gy] = L.G
    const [mx, my, k] = L.mini
    const [wx, wy] = L.wrap
    const [tx, ty] = L.trash
    this.root.style.setProperty('--mini', `translate(${mx - gx}px, ${my - gy}px) scale(${k})`)
    this.root.style.setProperty('--small', `translate(${mx - gx}px, ${my + 20 * k - (gy + 20)}px) scale(${k})`)
    this.root.classList.toggle('is-board', this.view === 'board')
    const shelf = (Object.keys(L.shelf) as ShelfKey[])
      .map((key) => {
        const [x, y] = L.shelf[key]
        const w = SHELF_W[key]
        return `<div class="ts-src ts-shelf" data-src="${key}" style="left:${x}px;top:${y}px" role="button" aria-label="${SHELF_NAME[key]}">${SHELF_ART[key]()}</div>
          <div class="ts-lab" style="left:${x - 14}px;width:${w + 28}px;top:${L.labelY}px">${SHELF_NAME[key]}</div>`
      })
      .join('')
    const cells = Array.from({ length: 6 }, (_, i) => {
      const [cx, cy] = this.cellLocal(i)
      return `<div class="ts-cell" data-cell="${i}" style="left:${cx}px;top:${cy}px;width:${CW}px;height:${CH}px"></div>`
    }).join('')
    const slots = Array.from({ length: 6 }, (_, i) => {
      const [cx, cy] = this.cellLocal(i)
      return `<div class="ts-slot" data-slot="${i}" style="left:${cx}px;top:${cy}px;width:${CW}px;height:${CH}px"></div>`
    }).join('')
    const h = L.hud
    this.root.querySelector('.ts-stage')?.remove()
    this.root.insertAdjacentHTML(
      'afterbegin',
      `<div class="ts-stage" style="width:${L.W}px;height:${L.H}px">
        <div class="ts-wall" style="height:${L.wallY}px"></div>
        <div class="ts-counter" style="top:${L.wallY}px"></div>
        <div class="ts-plank" style="top:${L.plank.y}px;width:${L.plank.w}px"></div>
        ${shelf}
        <div class="ts-hud" style="left:${h.x}px;top:${h.y}px;width:${h.w}px">
          <div class="ts-hud__row"><span class="ts-hud__name">남은 시간</span><div class="ts-prog"><i data-ref="time-bar" class="ts-prog__time"></i></div><span data-ref="time" class="ts-hud__val">${clock(TIME_LIMIT)}</span></div>
          <div class="ts-hud__row"><span class="ts-hud__name">모은 돈</span><div class="ts-prog"><i data-ref="money-bar" class="ts-prog__money"></i></div><span data-ref="money" class="ts-hud__val ts-pt"></span></div>
        </div>
        <div class="ts-board ts-src" data-src="board" style="left:${gx}px;top:${gy + 20}px;width:${GW}px;height:${BH}px" role="button" aria-label="도마">
          <i class="ts-board__hole"></i>
          <div class="ts-board__cabbage"></div>
          <div class="ts-board__shreds"></div>
          <div class="ts-knife">${A.knife(170)}</div>
        </div>
        <div class="ts-griddle" data-src="griddle" style="left:${gx}px;top:${gy}px;width:${GW}px;height:${GH}px">
          <i class="ts-griddle__lip"></i><i class="ts-griddle__rim"></i><i class="ts-griddle__plate"></i>
          ${cells}${slots}
        </div>
        <div class="ts-lab ts-small-label" style="left:${mx}px;width:${GW * k}px;top:${my + GH * k + 6}px">${this.view === 'board' ? '불판' : '도마'}</div>
        <div class="ts-wrap" style="left:${wx}px;top:${wy}px;width:${WRAP_W}px;height:${WRAP_H}px"><i class="ts-wrap__paper"></i><i class="ts-wrap__lines"></i><div class="ts-wrap__items"></div></div>
        <div class="ts-lab" style="left:${wx}px;width:${WRAP_W}px;top:${wy + WRAP_H + 6}px">포장지</div>
        <div class="ts-order" style="left:${L.order[0]}px;top:${L.order[1]}px;width:${L.order[2]}px;height:${L.order[3]}px"></div>
        <div class="ts-trash" style="left:${tx}px;top:${ty}px;width:${TRASH_W}px;height:${TRASH_H}px" aria-label="쓰레기통">${A.trashCan(TRASH_W)}</div>
        <div class="ts-lab" style="left:${tx - 10}px;width:${TRASH_W + 20}px;top:${ty + TRASH_H + 2}px">쓰레기통</div>
        <div class="ts-bear" style="left:${L.bear[0]}px;top:${L.bear[1]}px;width:${L.bear[2]}px">${A.bear(this.bearMood)}</div>
        <div class="ts-bubble ts-say" style="left:${L.say[0]}px;top:${L.say[1]}px"></div>
        <div class="ts-ghost"></div>
      </div>`,
    )
    this.stage = this.root.querySelector('.ts-stage')
    this.slotKeys = this.slotKeys.map(() => '')
    this.fit()
    this.renderSlots()
    this.renderBoard()
    this.renderWrap()
    this.renderOrder()
    this.renderHud()
  }

  /** 창 크기에 맞춰 장면을 줄이고 가운데로. 가로 ↔ 세로가 바뀌면 배치도 바꿔요 */
  private fit() {
    if (!this.root || !this.stage) return
    const w = this.root.clientWidth
    const h = this.root.clientHeight
    if (!w || !h) return
    const portrait = h > w * 1.05
    if ((this.layout === PORTRAIT) !== portrait) {
      this.renderScene()
      return
    }
    const L = this.layout
    const s = (this.scale = Math.min(w / L.W, h / L.H))
    const ox = (w - L.W * s) / 2
    const oy = (h - L.H * s) / 2
    this.stage.style.transform = `translate(${ox}px, ${oy}px) scale(${s})`
    this.root.style.setProperty('--wall-h', `${oy + L.wallY * s}px`)
  }

  private cellLocal(i: number): [number, number] {
    return [20 + (i % 3) * CW, 20 + Math.floor(i / 3) * CH]
  }

  private slotEl(i: number) {
    return this.stage?.querySelector<HTMLElement>(`[data-slot="${i}"]`)
  }

  private renderSlots() {
    this.slots.forEach((s, i) => {
      const el = this.slotEl(i)
      if (!el) return
      let key = ''
      let html = ''
      if (s) {
        const st = doneness(s)
        const isSmoky = smoky(s)
        key = [s.food, st, s.sauce, isSmoky].join()
        html = `<div class="ts-food ts-food--${s.food}">${foodArt(s.food, st, FOOD_W[s.food], s.sauce)}</div>${
          st === 'raw' ? `<div class="ts-fx">${A.sizzle()}</div>` : ''
        }${isSmoky ? `<div class="ts-fx">${A.smoke(false)}</div>` : ''}${st === 'burnt' ? `<div class="ts-fx ts-fx--burnt">${A.smoke(true)}</div>` : ''}`
      }
      el.classList.toggle('ts-src', !!s)
      el.classList.toggle('is-burnt', !!s && doneness(s) === 'burnt')
      if (s) el.dataset.src = String(i)
      else delete el.dataset.src
      if (key === this.slotKeys[i]) return
      this.slotKeys[i] = key
      el.innerHTML = html
    })
  }

  private renderBoard() {
    const board = this.stage?.querySelector('.ts-board')
    if (!board) return
    board.querySelector('.ts-board__cabbage')!.innerHTML = A.cabbage(320, this.cut)
    board.querySelector('.ts-board__shreds')!.innerHTML = A.shreds(250, this.shredCount * 6, 5)
    board.classList.toggle('has-shreds', this.shredCount > 0)
  }

  /** 주문서: 넣을 건 그림 + 이름, 빼 달란 건 빨간 ✕ + 줄 긋기 */
  private renderOrder() {
    const el = this.stage?.querySelector<HTMLElement>('.ts-order')
    if (!el) return
    const { no, skip } = this.order
    el.classList.remove('is-done', 'is-angry', 'is-new')
    void el.offsetWidth
    el.classList.add('is-new')
    el.innerHTML = `<i class="ts-order__pin"></i><p class="ts-order__title">주문 <b>#${no}</b></p><ul class="ts-order__list" style="grid-template-columns:repeat(${this.layout.order[4]}, 1fr)">${ORDER_ROWS.map((part) => {
      const out = part !== 'bread' && skip.includes(part)
      return `<li class="${out ? 'is-skip' : ''}"><span class="ts-order__ico">${out ? '✕' : ORDER_ICON[part]()}</span><span class="ts-order__name">${SHELF_NAME[part]}</span></li>`
    }).join('')}</ul>`
    el.setAttribute('aria-label', `주문 ${no}번: ${skip.length ? `${skip.map((p) => SHELF_NAME[p]).join(' · ')} 빼고` : '다 넣어서'}`)
  }

  private renderWrap() {
    const wrapEl = this.stage?.querySelector<HTMLElement>('.ts-wrap')
    const box = wrapEl?.querySelector('.ts-wrap__items')
    if (!wrapEl || !box) return
    const w = this.wrap
    // 뭔가 올라가 있으면 포장지째 끌어서 쓰레기통에 버릴 수 있어요
    const grabbable = !this.selling && Object.values(w).some(Boolean)
    wrapEl.classList.toggle('ts-src', grabbable)
    if (grabbable) wrapEl.dataset.src = 'wrap'
    else delete wrapEl.dataset.src
    if (this.selling) {
      box.innerHTML = `<div class="ts-wrapped">${A.wrappedToast(118)}</div>`
      return
    }
    box.innerHTML =
      (w.bread ? `<div class="ts-at" style="left:26px;top:30px">${A.bread('cooked', 140)}</div>` : '') +
      (w.cabbage ? `<div class="ts-at" style="left:30px;top:40px">${A.shreds(128, 34, 7)}</div>` : '') +
      (w.ham ? `<div class="ts-at" style="left:36px;top:56px;transform:rotate(-8deg)">${A.ham('cooked', 96)}</div>` : '') +
      (w.egg ? `<div class="ts-at" style="left:56px;top:82px">${A.egg('cooked', 90)}</div>` : '') +
      (w.pickle ? `<div class="ts-at" style="left:52px;top:70px">${A.pickle(30)}</div><div class="ts-at" style="left:112px;top:100px">${A.pickle(30)}</div>` : '') +
      // 소스(케첩)는 재료에 가리지 않게 맨 위에
      (w.bread && w.sauce ? `<div class="ts-at ts-at--sauce" style="left:26px;top:30px">${A.sauceZigzag(140)}</div>` : '')
  }

  private renderHud() {
    if (!this.stage) return
    const left = TIME_LIMIT - this.elapsed
    this.stage.querySelector<HTMLElement>('[data-ref="time-bar"]')!.style.width = `${Math.max(0, (left / TIME_LIMIT) * 100)}%`
    this.stage.querySelector<HTMLElement>('[data-ref="money-bar"]')!.style.width = `${Math.min(this.money / GOAL, 1) * 100}%`
    const time = this.stage.querySelector<HTMLElement>('[data-ref="time"]')!
    time.textContent = clock(left)
    time.classList.toggle('ts-pt', left <= 10)
    const money = this.stage.querySelector<HTMLElement>('[data-ref="money"]')!
    money.textContent = this.money >= GOAL ? `${won(this.money)} 달성!` : `${this.money.toLocaleString('ko-KR')} / ${won(GOAL)}`
  }

  // ---------- 포인터 ----------

  private toStage(e: PointerEvent) {
    const r = this.stage!.getBoundingClientRect()
    return { x: (e.clientX - r.left) / this.scale, y: (e.clientY - r.top) / this.scale }
  }

  private inWrap(x: number, y: number) {
    const [wx, wy] = this.layout.wrap
    return x >= wx - 20 && x <= wx + WRAP_W + 20 && y >= wy - 20 && y <= wy + WRAP_H + 20
  }

  private inTrash(x: number, y: number) {
    const [tx, ty] = this.layout.trash
    return x >= tx - 24 && x <= tx + TRASH_W + 24 && y >= ty - 30 && y <= ty + TRASH_H + 20
  }

  /** 큰 불판 근처인지 (재료를 불판 근처로 가져오면 올라가요) */
  private nearGriddle(x: number, y: number) {
    if (this.view !== 'griddle') return false
    const [gx, gy] = this.layout.G
    return x >= gx - 40 && x <= gx + GW + 40 && y >= gy - 50 && y <= gy + GH + 40
  }

  private nearestSlot(x: number, y: number, ok: (s: Slot | null) => boolean) {
    const [gx, gy] = this.layout.G
    let best = -1
    let bestD = Infinity
    this.slots.forEach((s, i) => {
      if (!ok(s)) return
      const [cx, cy] = this.cellLocal(i)
      const d = Math.hypot(gx + cx + CW / 2 - x, gy + cy + CH / 2 - y)
      if (d < bestD) {
        bestD = d
        best = i
      }
    })
    return best
  }

  private sourceOf(el: HTMLElement): Source | null {
    const src = el.dataset.src
    if (!src) return null
    if (/^\d$/.test(src)) return Number(src)
    if (src === 'griddle' || src === 'cabbage') return null
    return src as Source
  }

  private onDown(e: PointerEvent) {
    if (this.phase !== 'playing' || !this.stage || !e.isPrimary) return
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-src]')
    if (!el || !this.stage.contains(el)) return
    e.preventDefault()
    const src = el.dataset.src!
    // 누르기만 하는 것: 작은 불판 · 선반 양배추
    if (src === 'griddle') {
      if (this.view === 'board') this.setView('griddle')
      return
    }
    if (src === 'cabbage') {
      this.setView('board')
      return
    }
    // 불판이 작을 때는 그 위 재료를 집지 않아요 (누르면 불판이 커져요)
    if (/^\d$/.test(src) && this.view === 'board') {
      this.setView('griddle')
      return
    }
    const source = this.sourceOf(el)
    if (source === null) return
    this.press = { src: source, el, x: e.clientX, y: e.clientY, moved: false }
    try {
      this.root!.setPointerCapture(e.pointerId)
    } catch {
      // 이미 끝난 포인터
    }
  }

  private onMove(e: PointerEvent) {
    const p = this.press
    if (!p || !e.isPrimary) return
    if (!p.moved) {
      if (Math.hypot(e.clientX - p.x, e.clientY - p.y) < 7) return
      if (p.src === 'board' && this.shredCount === 0) return
      p.moved = true
      this.showGhost(p.src)
    }
    const pt = this.toStage(e)
    this.moveGhost(pt.x, pt.y)
    this.renderTargets(p.src, pt.x, pt.y)
  }

  private onUp(e: PointerEvent) {
    const p = this.press
    if (!p || !e.isPrimary) return
    this.press = null
    this.hideGhost()
    this.renderTargets(null, 0, 0)
    if (this.phase !== 'playing') return
    if (!p.moved) {
      this.tap(p.src, p.el)
      return
    }
    const { x, y } = this.toStage(e)
    this.drop(p.src, x, y)
  }

  private cancelPress() {
    this.press = null
    this.hideGhost()
    this.renderTargets(null, 0, 0)
  }

  /** 톡 누르기: 도마는 크게 · 썰기, 탄 재료는 버리기. 재료는 끌어야 올라가요 */
  private tap(src: Source, el: HTMLElement) {
    if (src === 'board') {
      if (this.view === 'griddle') this.setView('board')
      else this.chop()
      return
    }
    if (typeof src === 'number') {
      const s = this.slots[src]
      if (!s) return
      if (doneness(s) === 'burnt') this.discard(src)
      else this.flip(src)
      return
    }
    // 선반 재료는 끌어다 놓아야 해요: 살짝 흔들어 알려줘요
    el.classList.remove('is-wiggle')
    void el.offsetWidth
    el.classList.add('is-wiggle')
  }

  private drop(src: Source, x: number, y: number) {
    if (this.inTrash(x, y)) {
      this.toTrash(src)
      return
    }
    if (src === 'wrap') return
    const toWrap = this.inWrap(x, y)
    if (typeof src === 'number') {
      if (toWrap) this.slotToWrap(src)
      return
    }
    switch (src) {
      case 'bread':
      case 'ham':
      case 'egg':
        if (this.nearGriddle(x, y)) this.placeFood(src, x, y)
        break
      case 'sauce':
        if (toWrap) this.addToWrap('sauce')
        else if (this.nearGriddle(x, y)) this.sauceSlot(x, y)
        break
      case 'pickle':
        if (toWrap) this.addToWrap('pickle')
        break
      case 'board':
        if (toWrap) this.addToWrap('cabbage')
        break
    }
  }

  /** 끌고 있는 것을 놓을 곳을 노랗게 반짝 */
  private renderTargets(src: Source | null, x: number, y: number) {
    if (!this.stage) return
    let cell = -1
    let wrap = false
    let trash = false
    if (src !== null) {
      if (this.inTrash(x, y)) trash = true
      else if (this.inWrap(x, y)) wrap = src !== 'wrap'
      else if (this.nearGriddle(x, y)) {
        if (src === 'bread' || src === 'ham' || src === 'egg') cell = this.nearestSlot(x, y, (s) => s === null)
        else if (src === 'sauce') cell = this.nearestSlot(x, y, (s) => !!s && s.food === 'bread' && !s.sauce && doneness(s) !== 'burnt')
      }
    }
    this.stage.querySelectorAll<HTMLElement>('[data-cell]').forEach((c) => c.classList.toggle('is-over', Number(c.dataset.cell) === cell))
    this.stage.querySelector('.ts-wrap')?.classList.toggle('is-over', wrap)
    this.stage.querySelector('.ts-trash')?.classList.toggle('is-over', trash)
  }

  private showGhost(src: Source) {
    const ghost = this.stage?.querySelector<HTMLElement>('.ts-ghost')
    if (!ghost) return
    let art = ''
    if (typeof src === 'number') {
      const s = this.slots[src]!
      art = foodArt(s.food, doneness(s), FOOD_W[s.food], s.sauce)
      this.slotEl(src)?.classList.add('is-lifted')
    } else if (src === 'sauce') art = `<div class="ts-ghost__bottle">${A.bottle(60)}</div>`
    else if (src === 'pickle') art = A.pickle(40)
    else if (src === 'board') art = A.shreds(140, Math.max(10, Math.min(this.shredCount, PORTION) * 8), 7)
    else if (src === 'wrap') {
      art = this.wrap.bread ? A.bread('cooked', 120, this.wrap.sauce) : A.pickle(40)
      this.stage?.querySelector('.ts-wrap')?.classList.add('is-lifted')
    }
    else art = foodArt(src, 'raw', FOOD_W[src])
    ghost.innerHTML = `<div class="ts-ghost__item">${art}</div>`
  }

  private moveGhost(x: number, y: number) {
    const item = this.stage?.querySelector<HTMLElement>('.ts-ghost__item')
    if (item) item.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`
  }

  private hideGhost() {
    const ghost = this.stage?.querySelector('.ts-ghost')
    if (ghost) ghost.innerHTML = ''
    this.stage?.querySelectorAll('.is-lifted').forEach((el) => el.classList.remove('is-lifted'))
  }

  // ---------- 결과 ----------

  private finish(cleared: boolean) {
    this.phase = 'over'
    this.stopTimers()
    this.press = null
    this.music.stop()
    this.music.setSizzle(0)
    this.music.sfx(cleared ? 'clear' : 'miss')
    if (cleared) this.showSuccess()
    else this.showFail()
  }

  private showFail() {
    this.win.body.innerHTML = `
      <div class="ts ts-result ts-fail">
        <div class="ts-result__head">
          <p class="ts-big">오늘 장사는 <em>여기까지…</em></p>
          <p class="ts-sub">${timeText(TIME_LIMIT)} 동안 ${won(GOAL)}을 못 모았어요.</p>
        </div>
        <div class="ts-result__stage" aria-hidden="true">
          <div class="ts-result__bear">${A.bear('sad')}</div>
          <div class="ts-fail__burnt">${A.bread('burnt', 120)}${A.ham('burnt', 96)}</div>
          <div class="ts-bubble ts-fail__say">흐잉… 다음엔 노릇노릇하게!</div>
        </div>
        <div class="ts-result__foot">
          <div class="ts-stats">
            <div class="ts-stat"><span>만든 토스트</span><b>${this.toasts}개</b></div>
            <div class="ts-stat"><span>모은 돈</span><b>${won(this.money)}</b></div>
            <div class="ts-stat"><span>모자란 돈</span><b>${won(Math.max(GOAL - this.money, 0))}</b></div>
          </div>
          ${this.resultButtons()}
        </div>
      </div>`
    this.root = null
    this.stage = null
    this.bindResultButtons()
  }

  private showSuccess() {
    const time = this.reachedAt ?? TIME_LIMIT
    const record: Omit<ToastScore, 'nickname'> = { money: this.money, time_sec: time }
    const best = this.saveBest(record)
    const isBest = best.money === record.money && best.time_sec === record.time_sec
    const hasRank = rankingEnabled()
    this.win.body.innerHTML = `
      <div class="ts ts-result ts-win${hasRank ? '' : ' is-solo'}">
        <div class="ts-win__left">
          <div class="ts-result__head">
            <p class="ts-big">토스트 장사 <em>대성공!</em></p>
            <p class="ts-sub">1분 동안 ${won(this.money)} 모았어요${isBest ? ' · <b>내 최고 기록!</b>' : ` · 내 최고 기록 ${won(best.money)} (${secText(best.time_sec)})`}</p>
          </div>
          <div class="ts-result__stage" aria-hidden="true">
            <div class="ts-win__pile">${A.toastPile('left')}</div>
            <div class="ts-result__bear">${A.bear('joy')}</div>
            <div class="ts-win__pile">${A.toastPile('right')}</div>
          </div>
          <div class="ts-stats">
            <div class="ts-stat"><span>판 토스트</span><b>${this.toasts}개</b></div>
            <div class="ts-stat"><span>모은 돈</span><b>${won(this.money)}</b></div>
            <div class="ts-stat"><span>${won(GOAL)}까지</span><b>${secText(time)}</b></div>
          </div>
          ${this.resultButtons()}
        </div>
        ${hasRank ? rankCard(true) : ''}
      </div>`
    this.root = null
    this.stage = null
    this.bindResultButtons()
    if (hasRank) this.bindRanking(record)
  }

  private resultButtons() {
    return `<div class="ts-buttons"><button type="button" class="tbutton tbutton--main" data-action="again">재도전하기</button><button type="button" class="tbutton" data-action="quit">그만하기</button></div>`
  }

  private bindResultButtons() {
    this.win.body.querySelector('[data-action="again"]')?.addEventListener('click', () => this.showIntro())
    this.win.body.querySelector('[data-action="quit"]')?.addEventListener('click', () => this.close())
    setTimeout(() => this.win.body.querySelector<HTMLButtonElement>('[data-action="again"]')?.focus({ preventScroll: true }), 400)
  }

  // ---------- 랭킹 (Supabase, 다른 게임 랭킹과 같은 방식) ----------

  /** 성공 화면 오른쪽 랭킹: 등록 전에는 이번 판이 몇 등쯤인지 "나 (이번 판)"으로 미리 보여줘요 */
  private bindRanking(record: Omit<ToastScore, 'nickname'>) {
    const el = this.win.body
    const form = el.querySelector<HTMLFormElement>('[data-ref="rankForm"]')!
    const input = form.querySelector<HTMLInputElement>('input')!
    const button = form.querySelector<HTMLButtonElement>('button')!
    const list = el.querySelector<HTMLElement>('[data-ref="rankList"]')!
    const note = el.querySelector<HTMLElement>('[data-ref="rankNote"]')!
    input.value = savedNickname().slice(0, NICKNAME_MAX)
    limitNickname(input)
    void renderRanking(list, { preview: record })

    form.addEventListener('submit', async (e) => {
      e.preventDefault()
      const nickname = input.value.trim().slice(0, NICKNAME_MAX)
      if (!nickname) {
        note.textContent = '이름을 적어 주세요'
        input.focus()
        return
      }
      button.disabled = true
      input.disabled = true
      note.textContent = '올리는 중...'
      try {
        const mine = { ...record, nickname }
        const previous = await championBefore((limit) => fetchToastTop(limit))
        const result = await submitToastScore(mine)
        rememberNickname(nickname)
        note.textContent = submitMessage(result)
        form.classList.add('is-done')
        await renderRanking(list, { mine: nickname })
        celebrateChampion(list, TOAST_BOARD, nickname, previous)
      } catch (error) {
        note.textContent = (error as Error).message
        button.disabled = false
        input.disabled = false
      }
    })
  }

  /** 인트로의 🏆 랭킹 보기: 가운데 팝업 */
  private openRanking() {
    if (!this.root || this.root.querySelector('.ts-rankpop')) return
    const pop = document.createElement('div')
    pop.className = 'ts-rankpop'
    pop.innerHTML = rankCard(false)
    this.root.append(pop)
    const card = pop.querySelector('.ts-rank')!
    card.insertAdjacentHTML('beforeend', '<div class="ts-buttons"><button type="button" class="tbutton" data-action="close-ranking">닫기</button></div>')
    const close = pop.querySelector<HTMLButtonElement>('[data-action="close-ranking"]')!
    close.addEventListener('click', () => {
      pop.remove()
      this.root?.querySelector<HTMLButtonElement>('[data-action="start"]')?.focus({ preventScroll: true })
    })
    close.focus({ preventScroll: true })
    void renderRanking(pop.querySelector<HTMLElement>('[data-ref="rankList"]')!, {})
  }

  // ---------- 최고 기록 (이 브라우저에만 저장, 랭킹과 같은 기준) ----------

  private saveBest(record: Omit<ToastScore, 'nickname'>) {
    let best: Omit<ToastScore, 'nickname'> | null = null
    try {
      const saved = JSON.parse(localStorage.getItem(BEST_KEY) ?? 'null')
      if (saved && typeof saved.money === 'number' && typeof saved.time_sec === 'number') best = saved
      if (!best || toastBetter(record, best)) {
        localStorage.setItem(BEST_KEY, JSON.stringify(record))
        best = record
      }
    } catch {
      // 저장소를 못 쓰면 이번 기록만
      best = record
    }
    return best ?? record
  }
}

/** 랭킹 카드 (withForm: 성공 화면의 이름 등록 칸) */
function rankCard(withForm: boolean) {
  return `<section class="ts-card ts-rank" aria-label="최고의 요리 랭킹">
    <p class="ts-rank__title">👑 최고의 요리 랭킹</p>
    ${
      withForm
        ? `<form class="ts-rank__form" data-ref="rankForm" autocomplete="off">
            <input type="text" maxlength="${NICKNAME_MAX}" placeholder="이름을 적어 주세요" aria-label="닉네임" spellcheck="false" />
            <button type="submit" class="tbutton tbutton--main">랭킹 등록</button>
          </form>
          <p class="ts-rank__note" data-ref="rankNote" aria-live="polite"></p>`
        : ''
    }
    <ol class="trank__list ts-rank__list" data-ref="rankList"><li class="trank__empty">불러오는 중...</li></ol>
    <p class="ts-rank__hint">${won(GOAL)} 넘게 모은 판만, 모은 돈이 많은 순 → 같으면 ${won(GOAL)}까지 빨리 모은 순</p>
  </section>`
}

/** TOP 10 그리기: 순위(1등 👑) · 이름 · 모은 돈 · 목표까지 걸린 시간. preview가 있으면 "나 (이번 판)" 줄을 끼워 넣어요 */
async function renderRanking(list: HTMLElement, opts: { preview?: Omit<ToastScore, 'nickname'>; mine?: string }) {
  try {
    const top = await fetchToastTop()
    if (!list.isConnected) return
    type Row = Pick<ToastScore, 'nickname' | 'money' | 'time_sec'> & { me?: boolean }
    let rows: Row[] = top
    if (opts.preview) {
      const at = top.findIndex((row) => toastBetter(opts.preview!, row))
      const me: Row = { nickname: '나 (이번 판)', money: opts.preview.money, time_sec: opts.preview.time_sec, me: true }
      rows = at < 0 ? [...top, me] : [...top.slice(0, at), me, ...top.slice(at)]
      rows = rows.slice(0, RANK_LIMIT + 1)
    }
    list.innerHTML = rows.length
      ? rows
          .map((row, i) => {
            const isMine = row.me || (!!opts.mine && row.nickname === opts.mine)
            return `<li class="trank__row ts-rank__row${isMine ? ' is-mine' : ''}">
              <span class="trank__no">${i === 0 ? '👑' : i + 1}</span>
              <span class="trank__name">${escapeHtml(row.nickname)}</span>
              <span class="ts-rank__money">${won(Number(row.money))}</span>
              <span class="ts-rank__time">${secText(Number(row.time_sec))}</span>
            </li>`
          })
          .join('')
      : '<li class="trank__empty">아직 기록이 없어요. 첫 번째 주인공이 되어 보세요!</li>'
    // 미리보기 줄이 1등이면 한마디 말풍선은 건너뛰어요 (진짜 1등 줄이 아니라서)
    if (!rows[0]?.me) void showChampionNote(list, TOAST_BOARD)
  } catch (error) {
    if (list.isConnected) list.innerHTML = `<li class="trank__empty">${escapeHtml((error as Error).message)}</li>`
  }
}

function escapeHtml(text: string) {
  return text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
}
