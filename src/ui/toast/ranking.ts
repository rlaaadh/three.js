import { RANK_LIMIT, fetchRanking, submitRanking } from '../typing/ranking'

/**
 * 길거리 토스트 랭킹 (Supabase). 다른 게임 랭킹과 같은 서버 · 같은 방식이에요.
 * 목표 금액을 다 모은 판만 올라가고, 걸린 시간이 짧은 순이에요.
 * 테이블 · 권한은 supabase/toast_scores.sql을 Supabase SQL Editor에서 한 번 실행하면 만들어져요.
 */

const TABLE = 'toast_scores'

/** 1등 한마디(champion.ts)에서 쓰는 랭킹 이름 */
export const TOAST_BOARD = 'toast'

export interface ToastScore {
  nickname: string
  /** 판 토스트 개수 */
  toasts: number
  /** 모은 돈(원) */
  money: number
  /** 목표 금액을 모으기까지 걸린 시간(초, 소수 첫째 자리) */
  time_sec: number
  created_at?: string
}

/** 순위: 걸린 시간 짧은 순 → 토스트 수 적은 순 → 먼저 등록한 사람 */
export function fetchToastTop(limit = RANK_LIMIT) {
  return fetchRanking<ToastScore>(TABLE, 'nickname,toasts,money,time_sec,created_at', 'time_sec.asc,toasts.asc,created_at.asc', limit)
}

/** 같은 닉네임이 이미 있으면 더 좋은 기록일 때만 바뀌어요 */
export function submitToastScore(score: Omit<ToastScore, 'created_at'>) {
  return submitRanking('submit_toast_score', { ...score })
}

/** 순위 비교 (fetchToastTop과 같은 기준, 등록 시각은 빼고) */
export function toastBetter(a: Pick<ToastScore, 'time_sec' | 'toasts'>, b: Pick<ToastScore, 'time_sec' | 'toasts'>) {
  return a.time_sec < b.time_sec || (a.time_sec === b.time_sec && a.toasts < b.toasts)
}
