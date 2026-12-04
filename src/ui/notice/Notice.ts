import './notice.css'
import { ensureToastDefs } from '../toast/art'
import type { NoticeContent } from './notices'

/** "다시 보지 않기"를 누르고 닫은 공지 id */
const HIDDEN_KEY = 'tiny-room-notice-hidden'
/** 창이 꺼지는 애니메이션 시간(ms) — CSS appwin-off와 맞춰요 */
const CLOSE_MS = 320

/**
 * 첫 로딩 뒤 공지 팝업. 게임 창과 같은 레트로 창을 작게 띄워요.
 * 왼쪽 아래 "다시 보지 않기"를 체크하고 닫으면 그 공지(id)는 다시 안 떠요.
 * 공지 id가 바뀌면 (새 게임 업데이트) 다시 떠요.
 */
export class Notice {
  private root: HTMLElement | null = null
  private closeTimer = 0
  private readonly onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') this.close()
  }

  constructor(private readonly content: NoticeContent | null) {}

  /** 아직 숨기지 않은 공지가 있으면 띄워요 */
  showIfNeeded() {
    if (!this.content || this.root) return
    let hidden = ''
    try {
      hidden = localStorage.getItem(HIDDEN_KEY) ?? ''
    } catch {
      // 저장소를 못 쓰면 매번 보여줘요
    }
    if (hidden === this.content.id) return
    this.open(this.content)
  }

  private open(c: NoticeContent) {
    ensureToastDefs()
    const root = document.createElement('div')
    root.className = 'appwin notice is-open'
    root.innerHTML = `
      <div class="appwin__frame notice__frame">
        <span class="appwin__ear appwin__ear--left" aria-hidden="true"></span>
        <span class="appwin__ear appwin__ear--right" aria-hidden="true"></span>
        <div class="appwin__window notice__window" role="dialog" aria-modal="true" aria-labelledby="notice-title">
          <div class="appwin__titlebar">
            <span class="appwin__dots" aria-hidden="true"><i></i><i></i><i></i></span>
            <span class="appwin__name">${c.window}</span>
            <button class="appwin__icon appwin__icon--close" data-action="close" type="button" aria-label="닫기">✕</button>
          </div>
          <div class="appwin__body notice__body">
            <div class="notice__content">
              <div class="notice__hero" aria-hidden="true">
                <span class="notice__badge">${c.badge}</span>
                ${c.art()}
              </div>
              <p class="notice__kicker">${c.kicker}</p>
              <h2 class="notice__title" id="notice-title">${c.title}</h2>
              <p class="notice__lead">${c.lead}</p>
              <ul class="notice__list">
                ${c.items.map(([name, text]) => `<li><span class="notice__tag">${name}</span><span>${text}</span></li>`).join('')}
              </ul>
              <div class="notice__foot">
                <label class="notice__never"><input type="checkbox" data-ref="never" /><span class="notice__box" aria-hidden="true"></span>다시 보지 않기</label>
                <button type="button" class="tbutton tbutton--main" data-action="close">닫기</button>
              </div>
            </div>
          </div>
        </div>
      </div>`
    document.body.append(root)
    this.root = root
    root.querySelectorAll('[data-action="close"]').forEach((b) => b.addEventListener('click', () => this.close()))
    window.addEventListener('keydown', this.onKey)
    setTimeout(() => root.querySelector<HTMLButtonElement>('.tbutton')?.focus({ preventScroll: true }), 500)
  }

  close() {
    const root = this.root
    if (!root || root.classList.contains('is-closing')) return
    // 체크하고 닫으면 이 공지는 다시 안 떠요
    if (root.querySelector<HTMLInputElement>('[data-ref="never"]')?.checked && this.content) {
      try {
        localStorage.setItem(HIDDEN_KEY, this.content.id)
      } catch {
        // 저장소를 못 쓰면 이번만 닫아요
      }
    }
    window.removeEventListener('keydown', this.onKey)
    root.classList.add('is-closing')
    window.clearTimeout(this.closeTimer)
    this.closeTimer = window.setTimeout(() => {
      root.remove()
      this.root = null
    }, CLOSE_MS)
  }
}
