/**
 * 타자 연습 · 설거지 게임 배경음악 · 효과음.
 * 음악 파일 없이 Web Audio로 직접 만드는 짧은 칩튠이에요 (통통 튀는 C장조 4마디 반복).
 * 브라우저 정책상 소리는 사용자가 버튼을 누른 뒤에만 켤 수 있어서, OK 버튼에서 start()를 불러요.
 */

/** [멜로디(MIDI 번호, null은 쉼표)] 8분음표 32칸 = 4마디 */
const MELODY: (number | null)[] = [
  76, 79, 84, 79, 81, 79, 76, null,
  74, 76, 79, 76, 74, 72, 74, null,
  76, 79, 84, 86, 88, 86, 84, 79,
  81, 79, 76, 74, 72, null, 72, null,
]
/** 베이스: 4분음표 16칸 */
const BASS: (number | null)[] = [48, 55, 48, 55, 43, 50, 43, 50, 45, 52, 45, 52, 43, 50, 48, null]

/** 배경음악 한 곡: 멜로디(8분음표) · 베이스(4분음표) · 멜로디 음색 · 하이햇 */
interface Song {
  melody: (number | null)[]
  bass: (number | null)[]
  lead: OscillatorType
  leadVolume: number
  /** 하이햇을 8분음표 뒷박마다 칠지 */
  hat: boolean
}

/**
 * 곡 목록
 * - play: 통통 튀는 C장조 4마디 (타자 · 설거지 · 얼초 · 잠 게임)
 * - book: 책장 넘기듯 잔잔한 F장조 8마디, 오르골 같은 세모파 (꼬맨틀: 천천히 생각하는 게임)
 * - jelly: 말랑말랑 통통 튀는 G장조 8마디 (말랑젤리 쌓기: 레벨이 오를수록 빨라져요)
 * - toast: 장터처럼 신나는 D장조 8마디 (길거리 토스트: 묻고 답하듯 올라갔다 내려와요)
 */
const SONGS = {
  play: { melody: MELODY, bass: BASS, lead: 'square', leadVolume: 0.045, hat: true },
  book: {
    melody: [
      72, null, 69, 72, 77, null, 76, 74,
      72, null, null, 69, 70, 69, 67, null,
      65, null, 67, 69, 72, null, 70, 69,
      67, null, null, null, 64, null, 67, null,
      72, null, 69, 72, 77, null, 79, 77,
      76, null, 74, 72, 74, null, 76, null,
      77, 76, 74, 72, 70, 69, 67, 69,
      65, null, null, null, 72, null, 77, null,
    ],
    bass: [
      41, 48, 45, 48, 46, 53, 50, 53, 41, 48, 45, 48, 36, 43, 40, 43,
      41, 48, 45, 48, 36, 43, 40, 43, 46, 53, 50, 53, 36, 43, 41, null,
    ],
    lead: 'triangle',
    leadVolume: 0.09,
    hat: false,
  },
  jelly: {
    melody: [
      67, 71, 74, 71, 72, 71, 69, null,
      67, null, 64, 67, 69, 67, 66, null,
      67, 71, 74, 79, 78, 76, 74, null,
      76, 74, 72, 71, 69, null, 71, null,
      72, 72, 76, 72, 74, 72, 71, 69,
      71, null, 67, 71, 74, null, 72, 71,
      69, 71, 72, 74, 76, 74, 72, 69,
      67, null, 74, null, 67, null, null, null,
    ],
    bass: [
      43, 50, 43, 50, 40, 47, 40, 47, 43, 50, 47, 50, 45, 52, 50, 47,
      48, 55, 48, 55, 43, 50, 43, 50, 45, 52, 50, 54, 43, 50, 43, null,
    ],
    lead: 'square',
    leadVolume: 0.04,
    hat: true,
  },
  toast: {
    melody: [
      69, 74, 74, 76, 78, null, 76, 74,
      76, null, 71, 69, 71, null, null, null,
      69, 74, 74, 76, 78, 81, 78, 76,
      74, null, 76, null, 78, null, null, null,
      79, null, 78, 76, 74, null, 71, 74,
      76, 74, 71, 69, 66, null, 69, null,
      71, 74, 76, 78, 81, 78, 76, 78,
      74, null, 69, null, 74, null, null, null,
    ],
    bass: [
      50, 57, 50, 57, 45, 52, 45, 52, 50, 57, 50, 57, 50, 54, 57, 54,
      43, 50, 43, 50, 47, 54, 47, 54, 43, 50, 45, 52, 50, 57, 50, null,
    ],
    lead: 'square',
    leadVolume: 0.04,
    hat: true,
  },
} satisfies Record<string, Song>

export type SongName = keyof typeof SONGS

const SOUND_KEY = 'tiny-room-sound'
const LOOKAHEAD = 0.12

const freq = (midi: number) => 440 * 2 ** ((midi - 69) / 12)

export class Chiptune {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private timer = 0
  private step = 0
  private nextTime = 0
  private tempo = 132
  private song: Song = SONGS.play
  private noise: AudioBuffer | null = null
  /** 지글지글 굽는 소리 (setSizzle) */
  private sizzle: { src: AudioBufferSourceNode; gain: GainNode } | null = null
  /** 효과음용 0.6초 잡음 */
  private longNoise: AudioBuffer | null = null
  /** 배경음악으로 예약해 둔 음들 (멈출 때 바로 끊어요) */
  private readonly voices = new Set<AudioScheduledSourceNode>()
  private _muted = false

  constructor() {
    try {
      this._muted = localStorage.getItem(SOUND_KEY) === 'off'
    } catch {
      // 저장소를 못 쓰면 기본값(소리 켜짐)
    }
    // 탭이 가려지면 잠깐 멈췄다가, 다시 보이면 이어서 재생해요
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return
      if (document.hidden) void this.ctx.suspend()
      else if (this.timer) void this.ctx.resume()
    })
  }

  get muted() {
    return this._muted
  }

  toggleMute() {
    this._muted = !this._muted
    if (this.master) this.master.gain.value = this._muted ? 0 : 1
    try {
      localStorage.setItem(SOUND_KEY, this._muted ? 'off' : 'on')
    } catch {
      // 이번 판에만 적용
    }
    return this._muted
  }

  /** 배경음악 시작 (사용자 클릭 안에서 불러야 소리가 나요). 게임은 조금 빠르게 */
  start(tempo = 132, song: SongName = 'play') {
    const ctx = this.ensure()
    if (!ctx) return
    void ctx.resume()
    this.stopLoop()
    this.step = 0
    this.tempo = tempo
    this.song = SONGS[song]
    this.nextTime = ctx.currentTime + 0.05
    this.timer = window.setInterval(() => this.schedule(), 25)
  }

  /** 배경음악 빠르기만 바꿔요 (다음 음부터 바로 적용돼서 자연스럽게 빨라져요) */
  setTempo(tempo: number) {
    this.tempo = tempo
  }

  stop() {
    this.stopLoop()
  }

  sfx(kind: 'hit' | 'miss' | 'clear' | 'open' | 'click' | 'scrub' | 'drip' | 'freeze' | 'jump' | 'ring' | 'buzz' | 'ding' | 'tick' | 'spin' | 'thud' | 'squish' | 'sear' | 'squirt' | 'chop' | 'paper' | 'coins' | 'smoke' | 'burn') {
    const ctx = this.ensure()
    if (!ctx) return
    void ctx.resume()
    const t = ctx.currentTime
    switch (kind) {
      case 'hit':
        this.tone(t, 880, 0.09, 'sine', 0.16, 1320)
        this.tone(t + 0.06, 1320, 0.08, 'sine', 0.1)
        break
      case 'miss':
        this.tone(t, 260, 0.22, 'triangle', 0.18, 120)
        break
      case 'clear':
        ;[72, 76, 79, 84].forEach((n, i) => this.tone(t + i * 0.07, freq(n), 0.1, 'square', 0.06))
        break
      case 'open':
        this.tone(t, 523, 0.08, 'sine', 0.1, 784)
        break
      case 'scrub': {
        // 박박 문지르는 소리: 음높이를 조금씩 바꿔서 뽀득뽀득
        const f = 900 + Math.random() * 500
        this.tone(t, f, 0.05, 'sine', 0.07, f * 1.35)
        break
      }
      case 'drip': {
        // 초코가 퐁퐁 떨어지는 소리: 낮게 뚝뚝
        const f = 320 + Math.random() * 90
        this.tone(t, f, 0.07, 'sine', 0.08, f * 0.55)
        break
      }
      case 'freeze':
        // 꽁꽁 얼면 반짝반짝
        ;[88, 91, 95, 100].forEach((n, i) => this.tone(t + i * 0.06, freq(n), 0.12, 'triangle', 0.05))
        break
      case 'ring':
        // 따르릉: 높은 종소리 두 개를 아주 빠르게 번갈아 (알람시계)
        for (let i = 0; i < 18; i++) this.tone(t + i * 0.032, i % 2 ? 1568 : 1319, 0.03, 'square', 0.035)
        break
      case 'buzz':
        this.buzz(t)
        break
      case 'ding':
        // 띠링: 휴대폰 알림
        this.tone(t, 1175, 0.12, 'sine', 0.12)
        this.tone(t + 0.11, 1568, 0.2, 'sine', 0.1)
        break
      case 'jump':
        // 꿈속 점프: 퐁 하고 올라가는 소리
        this.tone(t, 380, 0.12, 'sine', 0.1, 820)
        break
      case 'tick':
        // 젤리가 옆으로 한 칸: 아주 짧게 톡
        this.tone(t, 760, 0.035, 'sine', 0.05, 860)
        break
      case 'spin':
        // 젤리를 돌리면 뾰롱
        this.tone(t, 640, 0.07, 'triangle', 0.07, 1080)
        break
      case 'thud':
        // 젤리가 바닥에 닿으면 말랑하게 퐁
        this.tone(t, 240, 0.09, 'sine', 0.12, 150)
        break
      case 'squish':
        // 쿵 내리기: 쭉 미끄러졌다가 말랑
        this.tone(t, 980, 0.08, 'sine', 0.06, 320)
        this.tone(t + 0.07, 210, 0.1, 'sine', 0.13, 130)
        break
      case 'sear':
        // 치익: 불판에 재료를 올리면 (밝은 잡음이 확 일었다 잦아들어요)
        this.noiseBurst(t, 0.45, 'bandpass', 4200, 0.18, 3000, 0.8)
        this.noiseBurst(t, 0.12, 'highpass', 6000, 0.08)
        break
      case 'squirt': {
        // 쭈욱 뿌직: 소스 통을 짜면 (눅눅한 잡음이 미끄러지고 뽁뽁 거품)
        this.noiseBurst(t, 0.32, 'bandpass', 700, 0.22, 1500, 3)
        ;[0.05, 0.14, 0.24].forEach((d, i) => this.tone(t + d, 210 - i * 30, 0.06, 'sine', 0.1, 120))
        break
      }
      case 'chop':
        // 탁: 칼이 도마에 닿는 나무 소리
        this.tone(t, 190 + Math.random() * 30, 0.07, 'sine', 0.16, 110)
        this.noiseBurst(t, 0.04, 'highpass', 2500, 0.09)
        break
      case 'paper':
        // 바스락: 종이로 싸는 소리
        for (let i = 0; i < 5; i++) this.noiseBurst(t + i * 0.055 + Math.random() * 0.02, 0.05, 'highpass', 3000 + Math.random() * 2000, 0.06)
        break
      case 'coins':
        // 짤랑: 돈 받는 소리
        ;[2093, 2637, 3136].forEach((f, i) => this.tone(t + 0.05 + i * 0.06, f, 0.16, 'triangle', 0.06))
        this.noiseBurst(t + 0.05, 0.08, 'highpass', 8000, 0.04)
        break
      case 'smoke':
        // 치지직: 너무 오래 구우면 타기 직전 (낮게 지글거려요)
        for (let i = 0; i < 6; i++) this.noiseBurst(t + i * 0.07, 0.06, 'bandpass', 1800 + Math.random() * 800, 0.08)
        break
      case 'burn':
        // 푸시시: 까맣게 타 버렸을 때
        this.noiseBurst(t, 0.6, 'lowpass', 1800, 0.12, 300)
        this.tone(t, 300, 0.3, 'triangle', 0.1, 140)
        break
      case 'click':
        // 버튼을 누르면 톡: 짧게 튀어 오르는 소리
        this.tone(t, 620, 0.06, 'sine', 0.12, 980)
        this.tone(t, 1240, 0.04, 'triangle', 0.03)
        break
    }
  }

  /**
   * 지글지글: 불판 위에서 계속 나는 굽는 소리. amount(0 ~ 1)만큼 크게, 0이면 꺼져요
   * (배경음악과 따로 돌고, 소리 끄기 버튼은 같이 따라요)
   */
  setSizzle(amount: number) {
    const ctx = amount > 0 ? this.ensure() : this.ctx
    if (!ctx) return
    if (amount > 0 && !this.sizzle) {
      void ctx.resume()
      const len = ctx.sampleRate * 2
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate)
      const data = buffer.getChannelData(0)
      // 잔잔한 잡음 + 가끔 톡톡 튀는 기름 방울
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * 0.5 + (Math.random() < 0.0009 ? (Math.random() * 2 - 1) * 4 : 0)
      const src = ctx.createBufferSource()
      src.buffer = buffer
      src.loop = true
      const filter = ctx.createBiquadFilter()
      filter.type = 'bandpass'
      filter.frequency.value = 5200
      filter.Q.value = 0.6
      const gain = ctx.createGain()
      gain.gain.value = 0
      src.connect(filter).connect(gain).connect(this.master!)
      src.start()
      this.sizzle = { src, gain }
    }
    if (!this.sizzle) return
    const target = Math.min(Math.max(amount, 0), 1) * 0.11
    this.sizzle.gain.gain.setTargetAtTime(target, ctx.currentTime, 0.12)
    if (amount <= 0) {
      const { src } = this.sizzle
      this.sizzle = null
      try {
        src.stop(ctx.currentTime + 0.6)
      } catch {
        // 이미 멈춤
      }
    }
  }

  /**
   * 양 · 별을 연달아 먹을 때: 먹을수록 음이 한 칸씩 올라가요 (도레미솔라 → 한 옥타브 위 ...)
   * @param combo 연속으로 먹은 수 (1부터)
   */
  coin(combo: number) {
    const ctx = this.ensure()
    if (!ctx) return
    void ctx.resume()
    const t = ctx.currentTime
    const scale = [0, 2, 4, 7, 9]
    const step = Math.min(combo - 1, 14)
    const note = 76 + Math.floor(step / scale.length) * 12 + scale[step % scale.length]
    this.tone(t, freq(note), 0.07, 'square', 0.05)
    this.tone(t + 0.05, freq(note + 7), 0.09, 'sine', 0.07)
  }

  // ---------- 내부 ----------

  private ensure() {
    if (this.ctx) return this.ctx
    const AudioCtor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AudioCtor) return null
    this.ctx = new AudioCtor()
    this.master = this.ctx.createGain()
    this.master.gain.value = this._muted ? 0 : 1
    this.master.connect(this.ctx.destination)
    // 하이햇용 짧은 잡음
    this.noise = this.ctx.createBuffer(1, this.ctx.sampleRate * 0.05, this.ctx.sampleRate)
    const data = this.noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    return this.ctx
  }

  private stopLoop() {
    if (this.timer) window.clearInterval(this.timer)
    this.timer = 0
    // 미리 예약해 둔 음까지 끊어서, 끄는 순간 바로 조용해져요
    for (const voice of this.voices) {
      try {
        voice.stop()
      } catch {
        // 이미 끝난 음
      }
    }
    this.voices.clear()
  }

  /** 배경음악 음으로 등록해 두고, 끝나면 목록에서 빼요 */
  private track(source: AudioScheduledSourceNode) {
    this.voices.add(source)
    source.addEventListener('ended', () => this.voices.delete(source))
  }

  private schedule() {
    const ctx = this.ctx
    if (!ctx) return
    const eighth = 60 / this.tempo / 2
    // 타이머가 늦게 돌아 밀린 음은 한꺼번에 치지 않고 건너뛰어요 (겹쳐 들리지 않게)
    if (this.nextTime < ctx.currentTime) this.nextTime = ctx.currentTime + 0.02
    while (this.nextTime < ctx.currentTime + LOOKAHEAD) {
      const { melody, bass, lead, leadVolume, hat } = this.song
      const i = this.step % melody.length
      const note = melody[i]
      if (note !== null) this.track(this.tone(this.nextTime, freq(note), eighth * (lead === 'square' ? 0.9 : 1.6), lead, leadVolume))
      if (i % 2 === 0) {
        const low = bass[i / 2]
        if (low !== null) this.track(this.tone(this.nextTime, freq(low), eighth * 1.6, 'triangle', 0.11))
      } else if (hat) {
        this.track(this.hat(this.nextTime))
      }
      this.nextTime += eighth
      this.step += 1
    }
  }

  /** 짧게 톡 튀는 음 하나 (endFreq를 주면 음높이가 미끄러져요) */
  private tone(at: number, f: number, length: number, type: OscillatorType, volume: number, endFreq?: number) {
    const ctx = this.ctx!
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    const filter = ctx.createBiquadFilter()
    osc.type = type
    osc.frequency.setValueAtTime(f, at)
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, at + length)
    filter.type = 'lowpass'
    filter.frequency.value = 2600 // 네모파를 둥글둥글하게
    gain.gain.setValueAtTime(0.0001, at)
    gain.gain.exponentialRampToValueAtTime(volume, at + 0.008)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length)
    osc.connect(filter).connect(gain).connect(this.master!)
    osc.start(at)
    osc.stop(at + length + 0.02)
    return osc
  }

  /** 위잉~: 모기 날갯소리 (톱니파에 빠른 떨림, 가까이 왔다 멀어지듯) */
  private buzz(at: number) {
    const ctx = this.ctx!
    const osc = ctx.createOscillator()
    const lfo = ctx.createOscillator()
    const lfoGain = ctx.createGain()
    const filter = ctx.createBiquadFilter()
    const gain = ctx.createGain()
    osc.type = 'sawtooth'
    osc.frequency.setValueAtTime(560, at)
    osc.frequency.linearRampToValueAtTime(640, at + 0.3)
    osc.frequency.linearRampToValueAtTime(520, at + 0.65)
    lfo.frequency.value = 38
    lfoGain.gain.value = 30
    lfo.connect(lfoGain).connect(osc.frequency)
    filter.type = 'bandpass'
    filter.frequency.value = 1200
    filter.Q.value = 1.2
    gain.gain.setValueAtTime(0.0001, at)
    gain.gain.exponentialRampToValueAtTime(0.09, at + 0.12)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.65)
    osc.connect(filter).connect(gain).connect(this.master!)
    osc.start(at)
    lfo.start(at)
    osc.stop(at + 0.7)
    lfo.stop(at + 0.7)
  }

  /** 잡음 한 번 (치익 · 바스락 · 탁): 필터 주파수를 endFreq로 미끄러뜨릴 수 있어요 */
  private noiseBurst(at: number, length: number, type: BiquadFilterType, f: number, volume: number, endFreq?: number, q = 1) {
    const ctx = this.ctx!
    if (!this.longNoise) {
      this.longNoise = ctx.createBuffer(1, ctx.sampleRate * 0.7, ctx.sampleRate)
      const data = this.longNoise.getChannelData(0)
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    }
    const src = ctx.createBufferSource()
    src.buffer = this.longNoise
    const filter = ctx.createBiquadFilter()
    filter.type = type
    filter.frequency.setValueAtTime(f, at)
    if (endFreq) filter.frequency.exponentialRampToValueAtTime(endFreq, at + length)
    filter.Q.value = q
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0.0001, at)
    gain.gain.exponentialRampToValueAtTime(volume, at + 0.01)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length)
    src.connect(filter).connect(gain).connect(this.master!)
    src.start(at)
    src.stop(at + length + 0.02)
  }

  private hat(at: number) {
    const ctx = this.ctx!
    const src = ctx.createBufferSource()
    src.buffer = this.noise
    const filter = ctx.createBiquadFilter()
    filter.type = 'highpass'
    filter.frequency.value = 7000
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0.025, at)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.04)
    src.connect(filter).connect(gain).connect(this.master!)
    src.start(at)
    return src
  }
}
