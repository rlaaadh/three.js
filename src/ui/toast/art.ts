/**
 * 길거리 토스트.app 그림 (SVG 문자열). 선 없이 면으로만 그려요.
 * 그라데이션은 ensureToastDefs()가 문서에 한 번만 넣어 두고 url(#ts-…)로 같이 써요.
 */

export type Doneness = 'raw' | 'cooked' | 'burnt'
export type BearMood = 'base' | 'hello' | 'blink' | 'joy' | 'sad'

const DEFS = `
<linearGradient id="ts-fur" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e3b17e"/><stop offset="1" stop-color="#cf975f"/></linearGradient>
<radialGradient id="ts-fur-hi" cx=".35" cy=".3" r=".6"><stop offset="0" stop-color="#f3cf9f" stop-opacity=".85"/><stop offset="1" stop-color="#f3cf9f" stop-opacity="0"/></radialGradient>
<linearGradient id="ts-apron" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3c9"/><stop offset="1" stop-color="#ffe49a"/></linearGradient>
<linearGradient id="ts-wood" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f3d9ad"/><stop offset="1" stop-color="#e6c38c"/></linearGradient>
<linearGradient id="ts-sauce" x1="0" x2="1"><stop offset="0" stop-color="#f08a72"/><stop offset=".45" stop-color="#ffb3a1"/><stop offset="1" stop-color="#ea7b62"/></linearGradient>
`

export function ensureToastDefs() {
  if (document.getElementById('ts-defs')) return
  const holder = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  holder.id = 'ts-defs'
  holder.setAttribute('width', '0')
  holder.setAttribute('height', '0')
  holder.setAttribute('aria-hidden', 'true')
  holder.style.position = 'absolute'
  holder.innerHTML = `<defs>${DEFS}</defs>`
  document.body.append(holder)
}

const HAND = 'style="font-family:var(--font-hand)"'

// ---------- 재료 ----------

/** 식빵 (생 → 노릇 → 탐), sauce: 소스 지그재그 */
export function bread(st: Doneness, w = 120, sauce = false) {
  const c = { raw: ['#fff6dd', '#f3d79b'], cooked: ['#ffd98c', '#e3a356'], burnt: ['#8a6248', '#5e4030'] }[st]
  return `<svg width="${w}" height="${w * 0.92}" viewBox="0 0 120 110"><path d="M14 40C6 16 30 4 60 6s56 10 46 34v58q0 8-8 8H22q-8 0-8-8z" fill="${c[1]}"/><path d="M22 42C16 24 34 14 60 15s46 8 38 27v52q0 5-5 5H27q-5 0-5-5z" fill="${c[0]}"/>${
    st === 'cooked' ? '<path d="M34 60h52M34 76h52" stroke="#eab36a" stroke-width="5" stroke-linecap="round" opacity=".6"/>' : ''
  }${st === 'burnt' ? '<path d="M30 50l8 10M70 40l10 6M50 80l14 6" stroke="#4a3022" stroke-width="5" stroke-linecap="round" opacity=".6"/>' : ''}${
    sauce ? SAUCE_PATH : ''
  }</svg>`
}

const SAUCE_PATH =
  '<path d="M30 36q8 10 16 0t16 0 16 0 14 0M28 58q8 10 16 0t16 0 16 0 16 0M28 76q8 10 16 0t16 0 16 0 16 0" fill="none" stroke="#f2785e" stroke-width="5" stroke-linecap="round"/>'

/** 소스(케첩) 지그재그만: bread()와 같은 크기 · 자리라서 빵 위에 겹쳐 맨 위에 그릴 수 있어요 */
export const sauceZigzag = (w = 120) => `<svg width="${w}" height="${w * 0.92}" viewBox="0 0 120 110">${SAUCE_PATH}</svg>`

/** 햄 */
export function ham(st: Doneness, w = 110) {
  const c = { raw: ['#ffb6b0', '#ffd2cd'], cooked: ['#f08f86', '#ffb3a8'], burnt: ['#7a4a40', '#9b6256'] }[st]
  return `<svg width="${w}" height="${w * 0.72}" viewBox="0 0 110 80"><rect x="6" y="8" width="98" height="66" rx="20" fill="${c[0]}"/><path d="M24 26q14-8 30 0M52 50q18-8 32 0" stroke="${c[1]}" stroke-width="6" stroke-linecap="round" fill="none"/>${
    st !== 'raw' ? `<path d="M30 20l-8 40M54 18l-8 44M78 18l-8 44" stroke="${st === 'burnt' ? '#4a2a22' : '#d06b62'}" stroke-width="5" stroke-linecap="round" opacity=".55"/>` : ''
  }</svg>`
}

/** 계란: 생(푼 계란물) → 네모난 지단 → 탐 */
export function egg(st: Doneness, w = 110) {
  if (st === 'raw')
    return `<svg width="${w}" height="${w * 0.8}" viewBox="0 0 110 88"><path d="M12 30C8 12 34 8 56 10s46 0 44 22 6 30-10 42-50 10-66 2S16 48 12 30z" fill="#ffd95e" opacity=".9"/><path d="M26 28q20-10 46-4" stroke="#fff3b0" stroke-width="6" stroke-linecap="round" fill="none" opacity=".9"/><path d="M30 56q14 6 30 0M62 44q12-4 22 2" stroke="#ffc93c" stroke-width="5" stroke-linecap="round" fill="none"/></svg>`
  const c = st === 'burnt' ? ['#a8763c', '#7d5428', '#c99858'] : ['#ffd35a', '#f4b73a', '#ffe48e']
  return `<svg width="${w}" height="${w * 0.8}" viewBox="0 0 110 88"><rect x="8" y="10" width="94" height="68" rx="9" fill="${c[1]}"/><rect x="12" y="13" width="86" height="60" rx="7" fill="${c[0]}"/><path d="M22 28h40M22 44h62M22 60h34" stroke="${c[2]}" stroke-width="5" stroke-linecap="round" opacity=".8"/>${
    st === 'burnt' ? '<path d="M20 24l10 8M70 50l14 6M40 62l12-4" stroke="#5e3c1e" stroke-width="5" stroke-linecap="round" opacity=".6"/>' : ''
  }</svg>`
}

let clipSeq = 0
/** 양배추 한 통 (cut: 오른쪽부터 썰려 나간 폭, 0 ~ 70) */
export function cabbage(w = 104, cut = 0) {
  const id = `ts-cc${clipSeq++}`
  const edge = Math.sqrt(Math.max(0, 1600 - (52 - 104 + cut) ** 2))
  return `<svg width="${w}" height="${w * 0.86}" viewBox="0 0 104 90"><clipPath id="${id}"><rect x="0" y="0" width="${104 - cut}" height="92"/></clipPath><ellipse cx="52" cy="84" rx="40" ry="5" fill="#b9925c" opacity=".18"/><g clip-path="url(#${id})"><circle cx="52" cy="46" r="40" fill="#bfe39b"/><path d="M20 40q14-28 46-22M30 64q-10-20 6-38M76 66q14-22-2-42" fill="none" stroke="#9fd07a" stroke-width="6" stroke-linecap="round"/><circle cx="52" cy="46" r="18" fill="#dff3c4"/></g>${
    cut ? `<path d="M${104 - cut - 3} ${46 - edge + 4}V${46 + edge - 4}" stroke="#eef8e2" stroke-width="7" stroke-linecap="round"/>` : ''
  }</svg>`
}

/** 채 썬 양배추 더미 (n: 가닥 수) */
export function shreds(w = 120, n = 26, seed = 3) {
  let s = seed
  const r = () => ((s = Math.sin(s * 91.7 + 13) * 7919), s - Math.floor(s))
  const strands = Array.from({ length: n }, () => {
    const x = 14 + r() * 92
    const y = 22 + r() * 34
    const a = r() * 80 - 40
    return `<path transform="translate(${x.toFixed(0)} ${y.toFixed(0)}) rotate(${a.toFixed(0)})" d="M-14 0q14-6 28 0" stroke="${r() > 0.5 ? '#b5dd8f' : '#d9f0bd'}" stroke-width="4" stroke-linecap="round" fill="none"/>`
  }).join('')
  return `<svg width="${w}" height="${w * 0.6}" viewBox="0 0 120 72">${n ? '<ellipse cx="60" cy="58" rx="54" ry="10" fill="#b9925c" opacity=".15"/>' : ''}${strands}</svg>`
}

export const pickle = (w = 34) =>
  `<svg width="${w}" height="${w}" viewBox="0 0 34 34"><circle cx="17" cy="17" r="15" fill="#9fcf6f"/><circle cx="17" cy="17" r="10" fill="#c9e8a3"/><circle cx="13" cy="14" r="1.8" fill="#8cbf5b"/><circle cx="21" cy="15" r="1.8" fill="#8cbf5b"/><circle cx="17" cy="21" r="1.8" fill="#8cbf5b"/></svg>`

export const knife = (w = 150) =>
  `<svg width="${w}" height="${w * 0.3}" viewBox="0 0 150 44"><path d="M6 22L96 10q14 0 14 12v8H6q-6-4 0-8z" fill="#eef1f3"/><path d="M8 26h100" stroke="#cfd6da" stroke-width="3"/><rect x="104" y="12" width="44" height="18" rx="8" fill="#e8b98a"/></svg>`

/** 소스 통 (기울이면 짜는 모습) */
export const bottle = (w = 56) =>
  `<svg width="${w}" height="${w * 1.8}" viewBox="0 0 56 100"><path d="M24 0h8l3 14H21z" fill="#ffd9c8"/><rect x="14" y="12" width="28" height="12" rx="4" fill="#fff6ee"/><path d="M10 26q0-6 8-6h20q8 0 8 6v64q0 8-8 8H18q-8 0-8-8z" fill="url(#ts-sauce)"/><rect x="16" y="46" width="24" height="26" rx="6" fill="#fff6ee" opacity=".85"/><text x="28" y="64" text-anchor="middle" ${HAND} font-size="11" fill="#e06a50">소스</text></svg>`

// ---------- 선반 ----------

export const breadBag = () =>
  `<svg width="104" height="92" viewBox="0 0 104 92"><path d="M10 30Q10 6 52 6t42 24v54q0 6-6 6H16q-6 0-6-6z" fill="#fff1cf"/><path d="M20 34Q22 16 52 16t32 18v48H20z" fill="#ffe2a2"/><rect x="38" y="0" width="28" height="12" rx="6" fill="#f2a6a0"/><text x="52" y="66" text-anchor="middle" ${HAND} font-size="16" fill="#b98a4a">식빵</text></svg>`

export const hamPack = () =>
  `<svg width="92" height="70" viewBox="0 0 92 70"><rect x="4" y="8" width="84" height="58" rx="12" fill="#fff4f2"/><rect x="12" y="16" width="68" height="42" rx="12" fill="#ffb6b0"/><rect x="20" y="22" width="52" height="30" rx="10" fill="#ffc9c4"/></svg>`

export const eggBasket = () =>
  `<svg width="112" height="72" viewBox="0 0 112 72">${[
    [28, 28],
    [56, 20],
    [84, 28],
    [42, 36],
    [70, 36],
  ]
    .map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="17" ry="21" fill="#fff4e4"/><ellipse cx="${x - 5}" cy="${y - 7}" rx="5" ry="7" fill="#fff" opacity=".8"/>`)
    .join('')}<path d="M5 34H107L96 67Q56 74 16 67z" fill="url(#ts-wood)"/>${[0, 1, 2, 3]
    .map((i) => `<path d="M${12 + i * 2} ${42 + i * 7}H${100 - i * 2}" stroke="#d6ac74" stroke-width="2" opacity=".6"/>`)
    .join('')}</svg>`

export const pickleJar = () =>
  `<svg width="78" height="92" viewBox="0 0 78 92"><rect x="14" y="2" width="50" height="14" rx="5" fill="#f2a6a0"/><path d="M8 24q0-8 10-8h42q10 0 10 8v58q0 8-10 8H18q-8 0-10-8z" fill="#e6f4d2" opacity=".95"/>${[
    [26, 44],
    [50, 40],
    [38, 62],
    [24, 72],
    [54, 70],
  ]
    .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="10" fill="#9fcf6f"/><circle cx="${x}" cy="${y}" r="6" fill="#c9e8a3"/>`)
    .join('')}</svg>`

/** 쓰레기통: 뚜껑(.ts-trash__lid)은 재료를 가져오면 열려요 */
export const trashCan = (w = 96) =>
  `<svg width="${w}" height="${(w * 100) / 96}" viewBox="0 0 96 100"><ellipse cx="48" cy="96" rx="34" ry="4" fill="#b98a55" opacity=".18"/><path d="M14 30h68l-7 60q-1 6-7 6H28q-6 0-7-6z" fill="#9fc9b8"/><path d="M20 30h56l-1 8H21z" fill="#86b5a3"/>${[34, 48, 62]
    .map((x) => `<path d="M${x} 46v38" stroke="#bfe0d2" stroke-width="6" stroke-linecap="round"/>`)
    .join('')}<g class="ts-trash__lid"><rect x="8" y="18" width="80" height="13" rx="6.5" fill="#b4dccb"/><rect x="36" y="9" width="24" height="12" rx="5" fill="none" stroke="#b4dccb" stroke-width="5"/><rect x="14" y="20" width="40" height="4" rx="2" fill="#fff" opacity=".55"/></g></svg>`

// ---------- 김 · 연기 ----------

export const sizzle = () =>
  `<svg class="ts-sizzle" width="60" height="40" viewBox="0 0 60 40"><g fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".85"><path d="M10 34q-6-10 0-18t0-16"/><path d="M30 30q-6-10 0-18"/><path d="M50 34q-6-10 0-18t0-16"/></g></svg>`

export const smoke = (dark = true) =>
  `<svg class="ts-smoke" width="70" height="60" viewBox="0 0 70 60"><g fill="none" stroke="${dark ? '#8a7d72' : '#cfc6bc'}" stroke-width="9" stroke-linecap="round" opacity="${dark ? 0.55 : 0.5}"><path d="M16 56q-10-14 0-26t0-26"/><path d="M46 56q10-14 0-26t0-26"/></g></svg>`

/** 종이에 싼 토스트 (124 × 150 그림) */
const WRAPPED = `<path d="M10 40l52-34 52 34v100q0 6-6 6H16q-6 0-6-6z" fill="#ffe2a2"/><path d="M14 56q48-20 96 0" stroke="#e3a356" stroke-width="10" fill="none"/><path d="M14 64q48-14 96 0" stroke="#b5dd8f" stroke-width="8" fill="none"/><path d="M14 72q48-10 96 0" stroke="#f08f86" stroke-width="8" fill="none"/><path d="M14 80q48-8 96 0" stroke="#ffd56a" stroke-width="8" fill="none"/><path d="M4 84h116v58q0 6-6 6H10q-6 0-6-6z" fill="#f6e7c8"/><text x="62" y="124" text-anchor="middle" ${HAND} font-size="18" fill="#b98a4a">토스트</text>`

export const wrappedToast = (w = 124) => `<svg width="${w}" height="${(w * 150) / 124}" viewBox="0 0 124 150">${WRAPPED}</svg>`

/**
 * 성공 화면: 나무 쟁반 위에 쌓아 올린 포장 토스트 (몇 개를 팔았든 같은 그림)
 * side: 왼쪽 더미는 3층 피라미드, 오른쪽 더미는 조금 낮고 하나가 비스듬히 기대 있어요
 */
export function toastPile(side: 'left' | 'right') {
  const t = (x: number, y: number, r = 0) => `<g transform="translate(${x} ${y}) rotate(${r} 43 52) scale(.7)">${WRAPPED}</g>`
  const stack =
    side === 'left'
      ? t(8, 108, -2) + t(100, 108, 2) + t(54, 24, -1) + t(54, -58, 3)
      : t(12, 108, 1) + t(104, 108, -1) + t(58, 26, -6)
  const sparkle = (x: number, y: number, r: number) =>
    `<path d="M${x} ${y - r}q${r * 0.18} ${r * 0.82} ${r} ${r}q${-r * 0.82} ${r * 0.18} ${-r} ${r}q${-r * 0.18} ${-r * 0.82} ${-r} ${-r}q${r * 0.82} ${-r * 0.18} ${r} ${-r}z" fill="#ffd36e"/>`
  return `<svg viewBox="0 -80 200 320" width="100%" aria-hidden="true"><ellipse cx="100" cy="236" rx="96" ry="9" fill="#b98a55" opacity=".18"/><path d="M4 222h192l-10 14H14z" fill="#d6ac74"/><rect x="0" y="212" width="200" height="14" rx="7" fill="url(#ts-wood)"/>${stack}${
    side === 'left' ? sparkle(176, -10, 11) + sparkle(16, 50, 7) : sparkle(26, 20, 10) + sparkle(178, 70, 7)
  }</svg>`
}

// ---------- 곰돌이 요리사 ----------

export function bear(mood: BearMood = 'base') {
  const F = '#4a3226'
  const open = `<ellipse cx="96" cy="136" rx="7.5" ry="9" fill="${F}"/><ellipse cx="144" cy="136" rx="7.5" ry="9" fill="${F}"/><circle cx="98.5" cy="132.5" r="2.8" fill="#fff"/><circle cx="146.5" cy="132.5" r="2.8" fill="#fff"/>`
  const eyes = {
    base: open,
    hello: open,
    blink: `<path d="M88 138q8 6 16 0M136 138q8 6 16 0" fill="none" stroke="${F}" stroke-width="4" stroke-linecap="round"/>`,
    joy: `<path d="M87 139q9-11 18 0M135 139q9-11 18 0" fill="none" stroke="${F}" stroke-width="4.5" stroke-linecap="round"/>`,
    sad: `<ellipse cx="96" cy="139" rx="7" ry="8" fill="${F}"/><ellipse cx="144" cy="139" rx="7" ry="8" fill="${F}"/><circle cx="98" cy="136" r="2.6" fill="#fff"/><circle cx="146" cy="136" r="2.6" fill="#fff"/><path d="M85 129l17-6M155 129l-17-6" stroke="#9c6a44" stroke-width="3.5" stroke-linecap="round"/><path d="M92 152q4 9 0 12q-4-3 0-12zM148 152q4 9 0 12q-4-3 0-12z" fill="#a9daf2"/>`,
  }[mood]
  const mouth = {
    base: `<path d="M112 168q8 7 16 0" fill="none" stroke="${F}" stroke-width="3.4" stroke-linecap="round"/>`,
    hello: `<path d="M110 166q10 10 20 0" fill="none" stroke="${F}" stroke-width="3.4" stroke-linecap="round"/>`,
    blink: `<path d="M113 168q7 6 14 0" fill="none" stroke="${F}" stroke-width="3.2" stroke-linecap="round"/>`,
    joy: `<path d="M108 164q12 3 24 0q-2 15-12 15t-12-15z" fill="#d9555f"/><path d="M114 173q6-4 12 0q-3 6-6 6t-6-6z" fill="#ff9aa6"/>`,
    sad: `<path d="M112 174q8-7 16 0" fill="none" stroke="${F}" stroke-width="3.4" stroke-linecap="round"/>`,
  }[mood]
  const paw = (x: number, y: number, r = 15) =>
    `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#ts-fur)"/><ellipse cx="${x}" cy="${y + 3}" rx="${r * 0.45}" ry="${r * 0.38}" fill="#f6dcc0"/>`
  const arms = {
    base: paw(64, 250) + paw(176, 250),
    blink: paw(64, 250) + paw(176, 250),
    hello: paw(64, 250) + `<path d="M168 226q22-10 30-36" stroke="url(#ts-fur)" stroke-width="28" stroke-linecap="round" fill="none"/>` + paw(200, 186, 16),
    joy: `<path d="M72 226q-22-10-28-36M168 226q22-10 28-36" stroke="url(#ts-fur)" stroke-width="28" stroke-linecap="round" fill="none"/>` + paw(42, 186, 16) + paw(198, 186, 16),
    sad: paw(104, 262, 14) + paw(136, 262, 14),
  }[mood]
  return `<svg viewBox="0 0 240 340" width="100%" aria-hidden="true"><ellipse cx="120" cy="330" rx="70" ry="8" fill="#b98a55" opacity=".18"/>
 <ellipse cx="94" cy="312" rx="24" ry="16" fill="url(#ts-fur)"/><ellipse cx="146" cy="312" rx="24" ry="16" fill="url(#ts-fur)"/><ellipse cx="94" cy="316" rx="11" ry="7" fill="#f6dcc0"/><ellipse cx="146" cy="316" rx="11" ry="7" fill="#f6dcc0"/>
 <path d="M64 236q-8 70 56 72t56-72q-8-34-56-34t-56 34z" fill="url(#ts-fur)"/>
 <path d="M84 222h72l8 72q-44 14-88 0z" fill="url(#ts-apron)"/><path d="M84 222q36 10 72 0" stroke="#f3c96e" stroke-width="4" fill="none"/><rect x="104" y="252" width="32" height="20" rx="6" fill="#ffd98a"/><path d="M84 222l-12-14M156 222l12-14" stroke="#ffe49a" stroke-width="7" stroke-linecap="round"/>
 ${arms}
 <circle cx="56" cy="70" r="30" fill="url(#ts-fur)"/><circle cx="184" cy="70" r="30" fill="url(#ts-fur)"/><circle cx="57" cy="72" r="16" fill="#f7b8ae"/><circle cx="183" cy="72" r="16" fill="#f7b8ae"/>
 <ellipse cx="120" cy="138" rx="86" ry="78" fill="url(#ts-fur)"/><ellipse cx="96" cy="100" rx="44" ry="26" fill="url(#ts-fur-hi)"/>
 <g transform="translate(0 15)"><ellipse cx="120" cy="70" rx="50" ry="8" fill="#b98a55" opacity=".18"/><circle cx="88" cy="30" r="25" fill="#fffdf8"/><circle cx="152" cy="30" r="25" fill="#fffdf8"/><circle cx="120" cy="16" r="30" fill="#fffdf8"/><rect x="78" y="28" width="84" height="34" rx="6" fill="#fffdf8"/><path d="M98 34v24M120 30v28M142 34v24" stroke="#f1e8d8" stroke-width="4" stroke-linecap="round"/><rect x="74" y="54" width="92" height="17" rx="8.5" fill="#f4ecdd"/><circle cx="108" cy="6" r="9" fill="#fff" opacity=".9"/></g><ellipse cx="120" cy="164" rx="34" ry="26" fill="#f6dcc0"/>
 <ellipse cx="78" cy="160" rx="14" ry="8.5" fill="#ffab9f" opacity=".75"/><ellipse cx="162" cy="160" rx="14" ry="8.5" fill="#ffab9f" opacity=".75"/>
 ${eyes}<ellipse cx="120" cy="154" rx="9" ry="6.5" fill="${F}"/><ellipse cx="117" cy="152" rx="3" ry="1.8" fill="#fff" opacity=".6"/>${mouth}</svg>`
}
