// 手感相关的开关：音效、震动。存在本地，和存档分开，重新开始也不会丢。
import { useSyncExternalStore } from 'react'

export interface FeelPrefs { sound: boolean; haptics: boolean }

const KEY = 'sanguo-feel-prefs'

function load(): FeelPrefs {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return { sound: true, haptics: true, ...JSON.parse(raw) }
  } catch {
    // 读不到就用默认
  }
  return { sound: true, haptics: true }
}

let prefs = load()
const listeners = new Set<() => void>()

export const getPrefs = () => prefs

export function setPref<K extends keyof FeelPrefs>(k: K, v: FeelPrefs[K]) {
  prefs = { ...prefs, [k]: v }
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs))
  } catch {
    // 存不了就只在本次生效
  }
  listeners.forEach((l) => l())
}

export function usePrefs(): FeelPrefs {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => prefs,
  )
}
