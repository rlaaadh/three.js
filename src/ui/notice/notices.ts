import * as A from '../toast/art'
import { GOAL, TIME_LIMIT } from '../toast/ToastGame'

/**
 * 첫 로딩 뒤에 띄우는 공지 (새 게임 · 바뀐 게임 알림).
 *
 * 새 공지를 올릴 때는 이 파일만 고치면 돼요.
 * - id를 새로 바꾸면 "다시 보지 않기"를 눌렀던 사람에게도 다시 떠요 (예: '2027-01-새게임-오픈')
 * - 공지를 잠깐 끄려면 CURRENT_NOTICE = null
 */
export interface NoticeContent {
  /** 공지마다 다른 이름: "다시 보지 않기"는 이 id를 기억해요 */
  id: string
  /** 제목줄에 쓰는 창 이름 */
  window: string
  /** 그림 위 스티커 (NEW · UPDATE 같은 짧은 말) */
  badge: string
  /** 큰 제목 위 작은 말 */
  kicker: string
  title: string
  lead: string
  /** 그림 (SVG 문자열) */
  art: () => string
  /** 항목: [이름, 내용(HTML)] */
  items: [string, string][]
}

const won = (n: number) => `${n.toLocaleString('ko-KR')}원`
const minutes = (sec: number) => (sec % 60 === 0 ? `${sec / 60}분` : `${sec}초`)

export const CURRENT_NOTICE: NoticeContent | null = {
  id: '2026-12-toast-open',
  window: '공지사항',
  badge: 'NEW',
  kicker: '새 게임 오픈',
  title: '길거리 토스트',
  lead: '곰돌이 요리사와 토스트 가게를 열었어요!',
  art: () => `<div class="notice__bear">${A.bear('hello')}</div><div class="notice__toast">${A.wrappedToast(84)}</div>`,
  items: [
    ['어디서', '집 <b>가스레인지</b>를 눌러 보세요'],
    ['어떻게', '손님 <b>주문서</b>대로 토스트를 만들어요'],
    ['목표', `<b>${minutes(TIME_LIMIT)}</b> 동안 <b>${won(GOAL)}</b> 넘게 모으면 성공`],
    ['랭킹', '<b>최고의 요리 랭킹</b>에 도전해 보세요'],
  ],
}
