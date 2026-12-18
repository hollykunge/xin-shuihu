// 掷骰：三颗骨骰掷进一只青花大碗。先亮出难处和加值，点一下抓起骰子掷下去；
// 骰子在碗里真的滚、撞碗壁、互相磕，停下来朝天的就是点数；再加起来、叠上加值，最后亮成败。
// 3D 和物理都在这个文件夹里，只有掷骰时才加载。
import { useEffect, useRef, useState } from 'react'
import { haptic } from '../feel/haptics'
import { sfx } from '../feel/sound'
import { simulate, type Throw } from './physics'
import { createDiceScene, type DiceScene } from './scene'
import './dice.css'

export type Three = [number, number, number]

export interface DiceRollProps {
  /** 上方的小字，比如「剪径 · 硬劫」 */
  kicker: string
  /** 谁出手 */
  who: string
  /** 三颗骰子掷出的点（已经算好的） */
  dice: Three
  mod: number
  dc: number
  /** 最后成没成；有时候不全看点数（比如头一趟下山） */
  ok: boolean
  /** 动手前看得到的把握，0–1 */
  odds?: number
  onDone: () => void
}

type Phase = 'ready' | 'roll' | 'land' | 'sum' | 'verdict'

const reduced = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

export default function DiceRoll({ kicker, who, dice, mod, dc, ok, odds, onDone }: DiceRollProps) {
  const [phase, setPhase] = useState<Phase>('ready')
  const canvas = useRef<HTMLCanvasElement>(null)
  const sceneRef = useRef<DiceScene | null>(null)
  // 骰子怎么滚和掷出几点无关，趁玩家还在看难处的时候先算好，点下去不用等
  const planned = useRef<Throw | null>(null)

  const sum = dice[0] + dice[1] + dice[2]
  const total = sum + mod
  const leopard = dice[0] === dice[1] && dice[1] === dice[2]
  const worst = [...dice].sort().join('') === '123'
  const crit = leopard ? 'hi' : worst ? 'lo' : null
  // 点数没过却成了：运气，不是本事
  const luck = ok && !crit && total < dc

  // 搭好碗，三颗骰子随手搁在里头
  useEffect(() => {
    if (!canvas.current) return
    const s = createDiceScene(canvas.current)
    sceneRef.current = s
    s.rest([1, 2, 3].map(() => 1 + Math.floor(Math.random() * 6)))
    const id = setTimeout(() => {
      planned.current ??= simulate(Math.floor(Math.random() * 1e9))
    }, 120)
    return () => {
      clearTimeout(id)
      s.dispose()
      sceneRef.current = null
    }
  }, [])

  const roll = () => {
    if (phase !== 'ready') return
    sfx.tap()
    haptic.tap()
    setPhase('roll')
  }

  useEffect(() => {
    const s = sceneRef.current
    if (phase !== 'roll' || !s) return
    const t = planned.current ?? simulate(Math.floor(Math.random() * 1e9))
    planned.current = t
    let last = 0
    s.play(t, dice, {
      hit: (h) => {
        // 同一刻磕好几下只出一声，免得糊成一片
        const now = performance.now()
        if (now - last < 28) return
        last = now
        if (h.bowl) {
          sfx.ting(0.3 + h.k * 0.7)
          sfx.clack(h.k * 0.6)
        } else sfx.clack(0.4 + h.k * 0.6)
        if (h.k > 0.45) haptic.tap()
      },
      done: () => setPhase('land'),
    })
    if (reduced()) s.skip()
  }, [phase, dice])

  // 停稳之后：亮点数 → 加起来、叠加值 → 判成败
  useEffect(() => {
    const fast = reduced()
    if (phase === 'land') {
      haptic.thud()
      sceneRef.current?.glow()
      if (crit === 'hi') sfx.chime()
      const id = setTimeout(() => setPhase('sum'), fast ? 150 : 520)
      return () => clearTimeout(id)
    }
    if (phase === 'sum') {
      const id = setTimeout(() => setPhase('verdict'), fast ? 150 : 820)
      return () => clearTimeout(id)
    }
    if (phase === 'verdict') {
      if (ok) { sfx.win(); haptic.success() } else { sfx.lose(); haptic.warn() }
    }
  }, [phase, ok, crit])

  const tap = () => {
    if (phase === 'ready') roll()
    else if (phase === 'roll') sceneRef.current?.skip()
    else if (phase === 'land' || phase === 'sum') setPhase('verdict')
  }

  const landed = phase === 'land' || phase === 'sum' || phase === 'verdict'
  const summed = phase === 'sum' || phase === 'verdict'
  const mood = phase === 'verdict' ? (ok ? 'ok' : 'no') : landed && crit ? crit : ''

  return (
    <div className={`overlay story dice ${mood}`} onClick={tap}>
      <div className="dice-head">
        <small>{kicker}</small>
        <div className="dice-dc">
          <span>难处</span>
          <b>{dc}</b>
        </div>
      </div>

      <div className="dice-stage">
        <i className="dice-glow" />
        <canvas ref={canvas} role="img" aria-label={landed ? `掷出 ${dice.join('、')}` : '青花碗里三颗骰子'} />
      </div>

      <div className="dice-foot" onClick={(e) => phase === 'verdict' && e.stopPropagation()}>
        <div className={`dice-sum ${summed ? 'on' : ''}`}>
          {dice.map((n, i) => (
            <span key={i} className="one">{i > 0 && <em>+</em>}<b className={landed ? 'on' : ''}>{landed ? n : '?'}</b></span>
          ))}
          <span className={`m ${mod < 0 ? 'neg' : ''}`}>{mod < 0 ? '−' : '+'} {Math.abs(mod)}<small>{who}</small></span>
          {summed && <b className="t">= {total}</b>}
        </div>

        {phase === 'verdict' ? (
          <>
            <div className={`dice-verdict ${ok ? 'ok' : 'no'}`}>
              <b>{crit === 'hi' ? '豹子' : crit === 'lo' && !ok ? '幺二三' : ok ? '成' : '败'}</b>
              <small>
                {crit === 'hi' ? '三颗一样，怎么都成' : crit === 'lo' && !ok ? '最臭的一把，怎么都不成' : luck ? '点数没过，对面却没较真' : ok ? `过了 ${dc}` : `差 ${dc - total} 点`}
              </small>
            </div>
            <button className="accent big" onClick={onDone}>看下文</button>
          </>
        ) : phase === 'ready' ? (
          <>
            <p className="dice-hint">{odds != null && `${Math.round(odds * 100)}% 把握　`}三颗加起来 + 本事 ≥ {dc} 就成<br />掷出豹子必成，幺二三必败</p>
            <button className="accent big" onClick={(e) => { e.stopPropagation(); roll() }}>掷骰</button>
          </>
        ) : (
          <p className="dice-hint">{phase === 'roll' ? '点一下跳过' : ' '}</p>
        )}
      </div>
    </div>
  )
}
