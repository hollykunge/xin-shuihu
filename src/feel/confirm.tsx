// 游戏风格的确认框，替代浏览器自带的 confirm()。
// 用法：if (await ask({ title: '…', text: '…', ok: '确定' })) { … }
import { useEffect, useSyncExternalStore } from 'react'
import { haptic } from './haptics'
import { sfx } from './sound'

export interface AskOptions {
  title: string
  text?: string
  ok?: string
  cancel?: string
  /** 危险操作：确定按钮用朱红，弹出时给一下警示震动 */
  danger?: boolean
}

interface Pending extends AskOptions { resolve: (ok: boolean) => void }

let pending: Pending | null = null
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

export function ask(opts: AskOptions): Promise<boolean> {
  pending?.resolve(false)
  return new Promise((resolve) => {
    pending = { ...opts, resolve }
    sfx.open()
    if (opts.danger) haptic.warn()
    emit()
  })
}

function answer(ok: boolean) {
  const p = pending
  pending = null
  emit()
  p?.resolve(ok)
}

/** 放在界面最外层，有询问时盖在一切之上 */
export function ConfirmHost() {
  const p = useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => pending,
  )
  useEffect(() => {
    if (!p) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') answer(false)
      if (e.key === 'Enter') answer(true)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [p])
  if (!p) return null
  return (
    <div className="dialog-bg" onClick={() => answer(false)}>
      <div className="dialog" role="alertdialog" aria-modal="true" aria-label={p.title} onClick={(e) => e.stopPropagation()}>
        <i className="dialog-seal" aria-hidden>{p.danger ? '慎' : '问'}</i>
        <h3>{p.title}</h3>
        {p.text && <p>{p.text}</p>}
        <div className="row">
          <button onClick={() => answer(false)}>{p.cancel ?? '再想想'}</button>
          <button className={p.danger ? 'accent' : 'on'} onClick={() => answer(true)}>{p.ok ?? '确定'}</button>
        </div>
      </div>
    </div>
  )
}
