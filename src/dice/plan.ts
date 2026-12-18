// 算一把骰子怎么滚：优先丢给后台线程，起不来就退回主线程
import { simulate, type Throw } from './physics'

export function planThrow(seed: number): Promise<Throw> {
  try {
    const w = new Worker(new URL('./physics.worker.ts', import.meta.url), { type: 'module' })
    return new Promise((ok) => {
      const fallback = () => { w.terminate(); ok(simulate(seed)) }
      w.onmessage = (e: MessageEvent<Throw>) => { w.terminate(); ok(e.data) }
      w.onerror = fallback
      w.postMessage(seed)
    })
  } catch {
    return Promise.resolve(simulate(seed))
  }
}
