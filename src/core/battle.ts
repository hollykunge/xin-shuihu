// 读条制自动战斗。一次性算完整场，返回事件列表供界面回放。
import type { Rng } from './rng'
import type { Row, SkillDef, Stats } from './types'

export interface UnitInit {
  name: string
  /** 界面用来找立绘的标识（职业或怪物 id），核心逻辑不关心 */
  key?: string
  row: Row
  stats: Stats
  /** 入场时的生命，缺省为满血 */
  hp?: number
  skill?: SkillDef
}

export interface BattleUnit {
  idx: number
  side: 0 | 1
  name: string
  key: string
  row: Row
  maxHp: number
  hp: number
}

export interface Hit {
  target: number
  /** 正数为伤害，负数为治疗 */
  amount: number
  hp: number
  dead: boolean
}

export interface BattleEvent {
  /** 战斗内时间，用于回放节奏 */
  t: number
  /** 出手的单位；开战前的炮击为 -1 */
  actor: number
  skill?: string
  kind: 'attack' | 'strike' | 'aoe' | 'heal' | 'guard'
  hits: Hit[]
  text: string
}

export interface BattleResult {
  units: BattleUnit[]
  events: BattleEvent[]
  win: boolean
  /** 我方各单位战后生命，顺序同传入的 allies */
  allyHp: number[]
}

interface Live extends BattleUnit {
  stats: Stats
  skill?: SkillDef
  gauge: number
  cd: number
  guard: number
}

const MAX_ACTIONS = 400

export interface BattleOptions {
  /** 开战前的炮击：敌人各掉这个比例的生命（火器营） */
  barrage?: number
  /** 炮击每人最多打掉多少 */
  barrageCap?: number
}

export function simulateBattle(allies: UnitInit[], enemies: UnitInit[], rng: Rng, opts: BattleOptions = {}): BattleResult {
  const units: Live[] = []
  const add = (u: UnitInit, side: 0 | 1) =>
    units.push({
      idx: units.length, side, name: u.name, key: u.key ?? '', row: u.row,
      maxHp: u.stats.hp, hp: Math.min(u.hp ?? u.stats.hp, u.stats.hp),
      stats: u.stats, skill: u.skill,
      // 起手读条略微错开，避免所有人同时出手
      gauge: rng.next() * 30, cd: 1, guard: 0,
    })
  allies.forEach((u) => add(u, 0))
  enemies.forEach((u) => add(u, 1))

  const snapshot: BattleUnit[] = units.map(({ idx, side, name, key, row, maxHp, hp }) => ({ idx, side, name, key, row, maxHp, hp }))
  const events: BattleEvent[] = []
  const alive = (side: 0 | 1) => units.filter((u) => u.side === side && u.hp > 0)
  let t = 0

  // 火器营的号炮：开打前先轰一轮，不耗随机数，不影响之后的战斗走向
  if (opts.barrage) {
    const hits = units.filter((u) => u.side === 1).map((u) => {
      const amount = Math.max(1, Math.min(opts.barrageCap ?? Infinity, Math.round(u.maxHp * opts.barrage!)))
      u.hp = Math.max(0, u.hp - amount)
      return { target: u.idx, amount, hp: u.hp, dead: u.hp === 0 }
    })
    const ev: BattleEvent = { t: 0, actor: -1, skill: '轰天炮', kind: 'aoe', hits, text: '火器营的号炮先响了，炮子砸进对面阵里。' }
    for (const h of hits) if (h.dead) ev.text += `${units[h.target].name}倒下了。`
    events.push(ev)
  }

  const pickTarget = (actor: Live): Live => {
    const foes = alive(actor.side === 0 ? 1 : 0)
    const guard = foes.find((f) => f.guard > 0)
    if (guard) return guard
    const front = foes.filter((f) => f.row === 'front')
    return rng.pick(front.length ? front : foes)
  }

  const damage = (actor: Live, target: Live, power: number): Hit => {
    let d = (actor.stats.atk * power - target.stats.def * 0.5) * (0.9 + rng.next() * 0.2)
    if (target.guard > 0) d *= 0.5
    const amount = Math.max(1, Math.round(d))
    target.hp = Math.max(0, target.hp - amount)
    return { target: target.idx, amount, hp: target.hp, dead: target.hp === 0 }
  }

  for (let n = 0; n < MAX_ACTIONS && alive(0).length && alive(1).length; n++) {
    // 找到最先读满条的单位，把时间推进到那一刻
    const living = units.filter((u) => u.hp > 0)
    let actor = living[0]
    let best = Infinity
    for (const u of living) {
      const need = (100 - u.gauge) / u.stats.spd
      if (need < best) {
        best = need
        actor = u
      }
    }
    for (const u of living) u.gauge += u.stats.spd * best
    t += best
    actor.gauge = 0
    if (actor.guard > 0) actor.guard--

    const sk = actor.skill
    let ev: BattleEvent | null = null
    if (sk && actor.cd <= 0) {
      if (sk.kind === 'strike') {
        const foes = alive(actor.side === 0 ? 1 : 0)
        const guard = foes.find((f) => f.guard > 0)
        const target = guard ?? foes.reduce((a, b) => (b.hp < a.hp ? b : a))
        const hit = damage(actor, target, sk.power)
        ev = { t, actor: actor.idx, skill: sk.name, kind: 'strike', hits: [hit], text: `${actor.name}使出「${sk.name}」，${target.name}受到 ${hit.amount} 点伤害。` }
      } else if (sk.kind === 'aoe') {
        const hits = alive(actor.side === 0 ? 1 : 0).map((f) => damage(actor, f, sk.power))
        ev = { t, actor: actor.idx, skill: sk.name, kind: 'aoe', hits, text: `${actor.name}使出「${sk.name}」，波及对面全体。` }
      } else if (sk.kind === 'heal') {
        const hurt = alive(actor.side).filter((u) => u.hp < u.maxHp * 0.9)
        if (hurt.length) {
          const target = hurt.reduce((a, b) => (b.hp / b.maxHp < a.hp / a.maxHp ? b : a))
          const amount = Math.min(target.maxHp - target.hp, Math.round(actor.stats.atk * sk.power))
          target.hp += amount
          ev = { t, actor: actor.idx, skill: sk.name, kind: 'heal', hits: [{ target: target.idx, amount: -amount, hp: target.hp, dead: false }], text: `${actor.name}使出「${sk.name}」，${target.name}恢复 ${amount} 点生命。` }
        }
      } else if (sk.kind === 'guard') {
        actor.guard = 2
        ev = { t, actor: actor.idx, skill: sk.name, kind: 'guard', hits: [], text: `${actor.name}使出「${sk.name}」，把所有攻击引向自己。` }
      }
      if (ev) actor.cd = sk.cooldown
    }
    if (!ev) {
      actor.cd--
      const target = pickTarget(actor)
      const hit = damage(actor, target, 1)
      ev = { t, actor: actor.idx, kind: 'attack', hits: [hit], text: `${actor.name}攻击${target.name}，造成 ${hit.amount} 点伤害。` }
    }
    for (const h of ev.hits) if (h.dead) ev.text += `${units[h.target].name}倒下了。`
    events.push(ev)
  }

  return {
    units: snapshot,
    events,
    win: alive(1).length === 0 && alive(0).length > 0,
    allyHp: units.filter((u) => u.side === 0).map((u) => u.hp),
  }
}
