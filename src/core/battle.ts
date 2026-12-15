// 读条制自动战斗。一次性算完整场，返回事件列表供界面回放。
import type { Rng } from './rng'
import type { Row, SkillDef, Stats, TraitDef, TraitKind } from './types'

export interface UnitInit {
  name: string
  /** 界面用来找立绘的标识（职业或怪物 id），核心逻辑不关心 */
  key?: string
  row: Row
  stats: Stats
  /** 入场时的生命，缺省为满血 */
  hp?: number
  skill?: SkillDef
  /** 绝技：名册好汉各有一条 */
  trait?: TraitDef
  /** 身上宝物带的本事，和绝技一同起作用，同类的数值相加 */
  gear?: TraitDef[]
  /** 头目：有些绝技专克头目，有些对头目打折 */
  boss?: boolean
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
  /** 躲开了 */
  dodge?: true
  /** 双倍伤害 */
  crit?: true
  /** 本该倒下，留了一口气 */
  stand?: true
}

export interface BattleEvent {
  /** 战斗内时间，用于回放节奏 */
  t: number
  /** 出手的单位；开战前的炮击和羁绊的通报为 -1 */
  actor: number
  skill?: string
  /** note：只有一句话、不伤人的通报（羁绊、开战时发动的绝技） */
  kind: 'attack' | 'strike' | 'aoe' | 'heal' | 'guard' | 'note'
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
  /** 绝技和宝物带的本事放在一处 */
  traits: TraitDef[]
  boss: boolean
  gauge: number
  cd: number
  guard: number
  /** 每场只能用一次的绝技（留一口气、救人），用过的记在这里 */
  spent: Set<TraitKind>
}

const MAX_ACTIONS = 400
/** 生命低于这个比例算「伤重」，execute 类绝技对这样的敌人加伤 */
const WOUNDED = 0.35

export interface BattleOptions {
  /** 开战前的炮击：敌人各掉这个比例的生命（火器营） */
  barrage?: number
  /** 炮击每人最多打掉多少 */
  barrageCap?: number
  /** 开战时的通报（羁绊），只是回放里的一句话，不影响战斗 */
  notes?: { name: string; text: string }[]
}

export function simulateBattle(allies: UnitInit[], enemies: UnitInit[], rng: Rng, opts: BattleOptions = {}): BattleResult {
  const units: Live[] = []
  const add = (u: UnitInit, side: 0 | 1) =>
    units.push({
      idx: units.length, side, name: u.name, key: u.key ?? '', row: u.row,
      maxHp: u.stats.hp, hp: Math.min(u.hp ?? u.stats.hp, u.stats.hp),
      stats: { ...u.stats }, skill: u.skill, traits: [...(u.trait ? [u.trait] : []), ...(u.gear ?? [])], boss: !!u.boss,
      // 起手读条略微错开，避免所有人同时出手
      gauge: rng.next() * 30, cd: 1, guard: 0, spent: new Set(),
    })
  allies.forEach((u) => add(u, 0))
  enemies.forEach((u) => add(u, 1))

  const snapshot: BattleUnit[] = units.map(({ idx, side, name, key, row, maxHp, hp }) => ({ idx, side, name, key, row, maxHp, hp }))
  const events: BattleEvent[] = []
  const alive = (side: 0 | 1) => units.filter((u) => u.side === side && u.hp > 0)
  const foesOf = (u: Live) => alive(u.side === 0 ? 1 : 0)
  /** 够得着的敌人：前排还有人站着就只能打前排 */
  const reach = (foes: Live[]) => {
    const front = foes.filter((f) => f.row === 'front')
    return front.length ? front : foes
  }
  const weakest = (list: Live[]) => list.reduce((a, b) => (b.hp < a.hp ? b : a))
  /** 这个单位有没有这种绝技：有就返回它的数值，没有返回 0 */
  const has = (u: Live, kind: TraitKind) => u.traits.reduce((n, x) => n + (x.kind === kind ? x.value : 0), 0)
  const tag = (u: Live, kind: TraitKind) => `${u.name}「${u.traits.find((x) => x.kind === kind)!.name}」`
  let t = 0

  // 鼓舞、神速、固守：同队所有人的数值一起加，整场有效
  for (const side of [0, 1] as const) {
    const mine = units.filter((u) => u.side === side)
    const sum = (kind: TraitKind) => mine.reduce((n, u) => n + has(u, kind), 0)
    const [atk, spd, def] = [sum('inspire'), sum('haste'), sum('bulwark')]
    if (!atk && !spd && !def) continue
    for (const u of mine) {
      u.stats.atk = Math.round(u.stats.atk * (1 + atk))
      u.stats.def = Math.round(u.stats.def * (1 + def))
      u.stats.spd = Math.round(u.stats.spd * (1 + spd) * 10) / 10
    }
  }

  for (const n of opts.notes ?? []) events.push({ t: 0, actor: -1, skill: n.name, kind: 'note', hits: [], text: n.text })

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

  /**
   * 打一下。single 为真表示单打一人（普通攻击、单体技能），能被躲开；群攻躲不开。
   * 只有带着对应绝技的时候才多抽随机数，所以没有绝技的仗，走向和从前一模一样。
   */
  const damage = (actor: Live, target: Live, power: number, single: boolean): Hit => {
    const def = target.stats.def * (1 - Math.min(1, has(actor, 'pierce')))
    let d = (actor.stats.atk * power - def * 0.5) * (0.9 + rng.next() * 0.2)
    if (target.guard > 0) d *= 0.5
    const dodge = has(target, 'dodge')
    if (single && dodge && rng.next() < dodge) return { target: target.idx, amount: 0, hp: target.hp, dead: false, dodge: true }
    if (target.boss) d *= 1 + has(actor, 'slayer')
    d *= 1 + has(actor, 'berserk') * (1 - actor.hp / actor.maxHp)
    if (target.hp < target.maxHp * WOUNDED) d *= 1 + has(actor, 'execute')
    d *= 1 - Math.min(0.6, has(target, 'tough'))
    const hit: Hit = { target: target.idx, amount: 0, hp: 0, dead: false }
    const crit = has(actor, 'crit')
    if (crit && rng.next() < crit) {
      d *= 2
      hit.crit = true
    }
    hit.amount = Math.max(1, Math.round(d))
    // 留一口气：每场头一回挨到致命一击，剩 1 点生命
    if (hit.amount >= target.hp && has(target, 'laststand') && !target.spent.has('laststand')) {
      target.spent.add('laststand')
      hit.amount = target.hp - 1
      hit.stand = true
    }
    target.hp = Math.max(0, target.hp - hit.amount)
    hit.hp = target.hp
    hit.dead = target.hp === 0
    return hit
  }

  /** 一下打完之后的话：伤了多少、躲没躲开、撑没撑住。named 为真时带上挨打的人的名字 */
  const tell = (hit: Hit, named = true): string => {
    const target = units[hit.target]
    if (hit.dodge) return `被${tag(target, 'dodge')}躲开了。`
    let s = named ? `${target.name}受到 ${hit.amount} 点伤害。` : `造成 ${hit.amount} 点伤害。`
    if (hit.crit) s = `下手极重，${s}`
    if (hit.stand) s += `${tag(target, 'laststand')}，咬牙撑住没倒。`
    return s
  }

  /** 单打得手之后，看能不能把人打懵（读条清零）；头目只有一半机会 */
  const daze = (actor: Live, hit: Hit): string => {
    const stun = has(actor, 'stun')
    const target = units[hit.target]
    if (!stun || hit.dodge || hit.dead || rng.next() >= stun * (target.boss ? 0.5 : 1)) return ''
    target.gauge = 0
    return `${target.name}被打懵了。`
  }

  /** 一次出手收尾：报倒下的人；有人倒下时，同队会救人的把他救回来；杀了人的看要不要接着打 */
  const settle = (actor: Live | null, ev: BattleEvent) => {
    let killed = false
    for (const h of [...ev.hits]) {
      if (!h.dead) continue
      const fallen = units[h.target]
      if (fallen.hp > 0) continue // 同一次出手里已经被救起来了
      ev.text += `${fallen.name}倒下了。`
      if (actor && fallen.side !== actor.side) killed = true
      const medic = alive(fallen.side).find((u) => !u.spent.has('revive') && has(u, 'revive'))
      if (!medic) continue
      medic.spent.add('revive')
      fallen.hp = Math.max(1, Math.round(fallen.maxHp * has(medic, 'revive')))
      fallen.gauge = 0
      ev.hits.push({ target: fallen.idx, amount: -fallen.hp, hp: fallen.hp, dead: false })
      ev.text += `${tag(medic, 'revive')}，把${fallen.name}救了回来。`
    }
    if (actor && killed && actor.hp > 0 && has(actor, 'rampage') && foesOf(actor).length) {
      actor.gauge = 100
      ev.text += `${tag(actor, 'rampage')}，又扑了上去。`
    }
    events.push(ev)
  }

  // 开战时发动的绝技，按上场顺序；宝物带的排在自己的绝技后面
  for (const u of units) for (const tr of u.traits) {
    const foes = foesOf(u)
    if (u.hp <= 0 || !foes.length) break
    const name = `${u.name}「${tr.name}」`
    const note = (text: string) => events.push({ t: 0, actor: u.idx, skill: tr.name, kind: 'note', hits: [], text })
    if (tr.kind === 'first') {
      u.gauge = 100
      note(`${name}，抢在了前头。`)
    } else if (tr.kind === 'ambush') {
      for (const f of foes) f.gauge -= tr.value
      note(`${name}，对面阵脚大乱，一时出不了手。`)
    } else if (tr.kind === 'snare') {
      const pool = foes.filter((f) => !f.boss)
      if (!pool.length) continue
      const target = rng.pick(pool)
      target.gauge -= tr.value
      note(`${name}，${target.name}一时动弹不得。`)
    } else if (tr.kind === 'cannon') {
      const hits = foes.map((f) => damage(u, f, tr.value, false))
      settle(u, { t: 0, actor: u.idx, skill: tr.name, kind: 'aoe', hits, text: `${name}，还没接阵，对面已经挨了一轮。` })
    }
  }

  const pickTarget = (actor: Live): Live => {
    const foes = foesOf(actor)
    const guard = foes.find((f) => f.guard > 0)
    if (guard) return guard
    if (has(actor, 'snipe')) return weakest(foes)
    return rng.pick(reach(foes))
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
      // 对面有会破法的人站着，技能威力打折
      const power = sk.power * (1 - Math.max(0, ...foesOf(actor).map((f) => has(f, 'dispel'))))
      if (sk.kind === 'strike') {
        const foes = foesOf(actor)
        const target = foes.find((f) => f.guard > 0) ?? weakest(has(actor, 'snipe') ? foes : reach(foes))
        const hit = damage(actor, target, power, true)
        ev = { t, actor: actor.idx, skill: sk.name, kind: 'strike', hits: [hit], text: `${actor.name}使出「${sk.name}」，${tell(hit)}${daze(actor, hit)}` }
      } else if (sk.kind === 'aoe') {
        const hits = foesOf(actor).map((f) => damage(actor, f, power, false))
        ev = { t, actor: actor.idx, skill: sk.name, kind: 'aoe', hits, text: `${actor.name}使出「${sk.name}」，波及对面全体。` }
      } else if (sk.kind === 'heal') {
        const hurt = alive(actor.side).filter((u) => u.hp < u.maxHp * 0.9)
        if (hurt.length) {
          const target = hurt.reduce((a, b) => (b.hp / b.maxHp < a.hp / a.maxHp ? b : a))
          const amount = Math.min(target.maxHp - target.hp, Math.round(actor.stats.atk * power))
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
      const hit = damage(actor, target, 1, true)
      ev = { t, actor: actor.idx, kind: 'attack', hits: [hit], text: `${actor.name}攻击${target.name}，${tell(hit, false)}${daze(actor, hit)}` }
      // 顺势再砍一个够得着的
      const cleave = has(actor, 'cleave')
      const others = cleave ? reach(foesOf(actor)).filter((f) => f !== target) : []
      if (others.length) {
        const extra = damage(actor, rng.pick(others), cleave, false)
        ev.hits.push(extra)
        ev.text += `${tag(actor, 'cleave')}顺势一带，${tell(extra)}`
      }
    }
    settle(actor, ev)
  }

  return {
    units: snapshot,
    events,
    win: alive(1).length === 0 && alive(0).length > 0,
    allyHp: units.filter((u) => u.side === 0).map((u) => u.hp),
  }
}
