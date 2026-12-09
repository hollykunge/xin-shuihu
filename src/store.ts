// 界面与核心逻辑之间唯一的桥：持有存档、通知界面刷新、读写本地存储。
import { useSyncExternalStore } from 'react'
import { migrateSave, newGame, SAVE_VERSION, say, tick } from './core/camp'
import { BALANCE } from './core/data'
import { checkStory, ensureStory } from './core/story'
import type { GameState } from './core/types'

const SAVE_KEY = 'sanguo-wubao-save'

function load(): GameState {
  try {
    const raw = localStorage.getItem(SAVE_KEY)
    if (raw) {
      const s = JSON.parse(raw) as GameState
      migrateSave(s)
      if (s.version === SAVE_VERSION) {
        for (const h of s.heroes) h.realm ??= 0 // 兼容加入境界之前的存档
        if (!s.chronicle) {
          // 兼容加入叙事之前的存档：已达成的剧情直接记入山寨志，不再一条条弹出
          ensureStory(s)
          checkStory(s)
          s.storyQueue = []
        }
        const away = Math.min(BALANCE.offlineCap, (Date.now() - s.lastSaved) / 1000)
        if (s.seized && away > 60) {
          tick(s, away)
          say(s, `你离开了 ${Math.round(away / 60)} 分钟，寨里的人一直没闲着。`)
        }
        return s
      }
    }
  } catch {
    // 存档损坏就重新开始
  }
  return newGame((Date.now() & 0x7fffffff) || 1)
}

let state = load()
let version = 0
const listeners = new Set<() => void>()

export function save() {
  state.lastSaved = Date.now()
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state))
  } catch {
    // 存储不可用时静默跳过
  }
}

/** 所有对存档的修改都经过这里 */
export function act<T>(fn: (s: GameState) => T): T {
  const r = fn(state)
  version++
  listeners.forEach((l) => l())
  return r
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
