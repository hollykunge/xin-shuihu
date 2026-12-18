// 掷骰：三颗骨骰掷进一只青花大碗。先亮出这件事的基数，点一下抓起骰子掷下去；
// 骰子在碗里真的滚、撞碗壁、互相磕，停下来朝天的就是点数；加起来够基数就成，不够就不成。
// 3D 和物理都在这个文件夹里，只有掷骰时才加载。
import { useEffect, useRef, useState } from 'react'
import { haptic } from '../feel/haptics'
import { sfx } from '../feel/sound'
import { pct } from '../core/waylay'
import { planThrow } from './plan'
import type { Throw } from './physics'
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
  /** 要够的基数：难的事大，容易的事小，带队人本事大就往下减 */
  base: number
  /** 最后成没成；有时候不全看点数（比如头一趟下山） */
  ok: boolean
  /** 动手前看得到的把握，0–1 */
  odds?: number
  onDone: () => void
}

type Phase = 'ready' | 'roll' | 'land' | 'sum' | 'verdict'

const reduced = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

export default function DiceRoll({ kicker, who, dice, base, ok, odds, onDone }: DiceRollProps) {
  const [phase, setPhase] = useState<Phase>('ready')
  const canvas = useRef<HTMLCanvasElement>(null)
  const sceneRef = useRef<DiceScene | null>(null)
  // 骰子怎么滚和掷出几点无关，一打开就在后台线程里算，点下去基本不用等
  const planned = useRef<Promise<Throw> | null>(null)
  // 还没开滚就点了跳过：开滚后立刻停到底
  const skipped = useRef(false)

  const sum = dice[0] + dice[1] + dice[2]
  // 点数没够却成了：头一趟下山对面没较真
  const luck = ok && sum < base

  // 搭好碗，三颗骰子随手搁在里头
  useEffect(() => {
    if (!canvas.current) return
    const s = createDiceScene(canvas.current)
    sceneRef.current = s
    s.rest([1, 2, 3].map(() => 1 + Math.floor(Math.random() * 6)))
    planned.current = planThrow(Math.floor(Math.random() * 1e9))
    return () => {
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
    let gone = false
    let last = 0
    planned.current!.then((t) => {
      if (gone || sceneRef.current !== s) return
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
      if (reduced() || skipped.current) s.skip()
    })
    return () => { gone = true }
  }, [phase, dice])

  // 停稳之后：亮点数 → 加起来、叠加值 → 判成败
  useEffect(() => {
    const fast = reduced()
    if (phase === 'land') {
      haptic.thud()
      sceneRef.current?.glow()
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
  }, [phase, ok])

  const tap = () => {
    if (phase === 'ready') roll()
    else if (phase === 'roll') { skipped.current = true; sceneRef.current?.skip() }
    else if (phase === 'land' || phase === 'sum') setPhase('verdict')
  }

  const landed = phase === 'land' || phase === 'sum' || phase === 'verdict'
  const summed = phase === 'sum' || phase === 'verdict'
  const mood = phase === 'verdict' ? (ok ? 'ok' : 'no') : ''

  return (
    <div className={`overlay story dice ${mood}`} onClick={tap}>
      <div className="dice-head">
        <small>{kicker}</small>
        <div className="dice-dc">
          <span>基数</span>
          <b>{base}</b>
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
          {summed && <b className="t">= {sum}</b>}
        </div>

        {phase === 'verdict' ? (
          <>
            <div className={`dice-verdict ${ok ? 'ok' : 'no'}`}>
              <b>{ok ? '成' : '败'}</b>
              <small>{luck ? '点数没够，对面却没较真' : ok ? `够了 ${base}` : `差 ${base - sum} 点`}</small>
            </div>
            <button className="accent big" onClick={onDone}>看下文</button>
          </>
        ) : phase === 'ready' ? (
          <>
            <p className="dice-hint">{who}带队　{odds != null && `${pct(odds)}% 把握`}<br />三颗加起来够 {base} 就成</p>
            <button className="accent big" onClick={(e) => { e.stopPropagation(); roll() }}>掷骰</button>
          </>
        ) : (
          <p className="dice-hint">{phase === 'roll' ? '点一下跳过' : ' '}</p>
        )}
      </div>
    </div>
  )
}
