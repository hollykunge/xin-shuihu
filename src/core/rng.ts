/** 可复现的随机数（mulberry32）。种子存在存档里，测试时可固定。 */
export interface Rng {
  next(): number
  int(n: number): number
  pick<T>(arr: T[]): T
  seed(): number
}

export function makeRng(seed: number): Rng {
  let s = seed >>> 0
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  return {
    next,
    int: (n) => Math.floor(next() * n),
    pick: (arr) => arr[Math.floor(next() * arr.length)],
    seed: () => s,
  }
}
