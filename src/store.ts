// 界面与核心逻辑之间唯一的桥：持有存档、通知界面刷新、读写本地存储。
import { useSyncExternalStore } from 'react'
import { joinHero, migrateSave, newGame, SAVE_VERSION, say, tick } from './core/camp'
import { BALANCE, HEROES } from './core/data'
import { alignOldSave } from './core/saga'
import { checkStory, ensureStory } from './core/story'
import type { GameState } from './core/types'

const SAVE_KEY = 'sanguo-wubao-save'

/** 把存档 JSON 读成当前版本的存档；读不懂（版本不对、内容坏了）返回 null */
function parseSave(raw: string): GameState | null {
  const s = JSON.parse(raw) as GameState
  if (!s || typeof s !== 'object' || !Array.isArray(s.heroes)) return null
  migrateSave(s)
  if (s.version !== SAVE_VERSION) return null
  for (const h of s.heroes) h.realm ??= 0 // 兼容加入境界之前的存档
  if (!s.chronicle) {
    // 兼容加入叙事之前的存档：已达成的剧情直接记入山寨志，不再一条条弹出
    ensureStory(s)
    checkStory(s)
    s.storyQueue = []
  }
  ensureStory(s)
  alignOldSave(s)
  return s
}

function load(): GameState {
  try {
    const raw = localStorage.getItem(SAVE_KEY)
    const s = raw ? parseSave(raw) : null
    if (s) {
      const away = Math.min(BALANCE.offlineCap, (Date.now() - s.lastSaved) / 1000)
      if (s.seized && away > 60) {
        tick(s, away)
        say(s, `你离开了 ${Math.round(away / 60)} 分钟，寨里的人一直没闲着。`)
      }
      return s
    }
  } catch {
    // 存档损坏就重新开始
  }
  return newGame((Date.now() & 0x7fffffff) || 1)
}

/** 试玩包用：打包时设 VITE_TRIAL_HERO=<好汉 id>，打开游戏就让这位好汉在「好汉」里（已在山上就不动）。平常打包不设，照剧情上山 */
function withTrialHero(s: GameState): GameState {
  const d = HEROES.find((x) => x.id === import.meta.env.VITE_TRIAL_HERO)
  if (!d || s.heroes.some((h) => h.who === d.id)) return s
  const h = joinHero(s, d, d.cls, false)
  h.inParty = false // 不动现有的出战队伍
  s.heroes = [h, ...s.heroes.filter((x) => x !== h)]
  return s
}

let state = withTrialHero(load())
let version = 0
const listeners = new Set<() => void>()
/** 玩家操作引起的资源变化（不含每秒自然增长），给界面飘字用 */
type ResDelta = Partial<Record<keyof GameState['res'], number>>
const resListeners = new Set<(d: ResDelta) => void>()
export function onResChange(fn: (d: ResDelta) => void) {
  resListeners.add(fn)
  return () => { resListeners.delete(fn) }
}

export function save() {
  state.lastSaved = Date.now()
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state))
  } catch {
    // 存储不可用时静默跳过
  }
}

/** 所有对存档的修改都经过这里。tick 为 true 表示是每秒的自然结算 */
export function act<T>(fn: (s: GameState) => T, tick = false): T {
  const before = tick || resListeners.size === 0 ? null : { ...state.res }
  const r = fn(state)
  if (before) {
    const d: ResDelta = {}
    let any = false
    for (const k of Object.keys(state.res) as (keyof GameState['res'])[]) {
      const v = (state.res[k] ?? 0) - (before[k] ?? 0)
      if (Math.abs(v) >= 0.05) { d[k] = v; any = true }
    }
    if (any) resListeners.forEach((l) => l(d))
  }
  version++
  listeners.forEach((l) => l())
  return r
}

// ---- 存档码：把整个存档抄成一串字，换手机、重装前留底，或者从别处读回来 ----
const CODE_HEAD = 'LSWB1:'

/** 当前存档的存档码（先存一下，保证是最新的） */
export function exportSave(): string {
  save()
  const bytes = new TextEncoder().encode(JSON.stringify(state))
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return CODE_HEAD + btoa(bin)
}

/** 读入存档码，覆盖当前存档。读不懂就什么都不动，返回 false */
export function importSave(code: string): boolean {
  try {
    const body = code.trim().replace(/\s+/g, '')
    if (!body.startsWith(CODE_HEAD)) return false
    const bin = atob(body.slice(CODE_HEAD.length))
    const json = new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)))
    const s = parseSave(json)
    if (!s) return false
    state = s
    save()
    act(() => undefined)
    return true
  } catch {
    return false
  }
}

export function resetGame() {
  state = newGame((Date.now() & 0x7fffffff) || 1)
  save()
  act(() => undefined)
}

export function useGame(): GameState {
  useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => version,
  )
  return state
}

// 开发时在控制台用 __game.act(s => { s.res.wood = 999 }) 直接改存档，方便调试
if (import.meta.env.DEV) {
  ;(window as unknown as Record<string, unknown>).__game = { act, save, get state() { return state } }
}
