// 自动通关机器人：按一套固定的"普通玩家"策略从零玩到通关，用来验证整体节奏。
// 它只调用和界面相同的核心函数，不作弊改数值（寻路时会无视迷雾）。
import { simulateBattle } from './battle'
import {
  breakthrough, build, canBreakthrough, canBuild, canEquip, canForge, cookRation, equip, forge, heroSkill,
  heroStats, isAway, newGame, party, recruit, seizeCamp, tick,
} from './camp'
import { BALANCE, CLASSES, ITEMS, ITEM_ORDER, JOBS, JOB_ORDER, MAPS, MAP_ORDER, MONSTERS, RELIC_ORDER } from './data'
import { cellAt, chooseRoad, currentRoad, findStart, key, mapFoes, mapUnlocked, move, returnHome, roadBlocked, roadChance, roadVisible, startExpedition, tileAt } from './explore'
import { canGift, gift, loyaltyTick, wake } from './loyalty'
import { fightRaid, heatTick } from './raid'
import { blocked, canWaylay, MARKS, odds, resolveWaylay, meet, type Approach } from './waylay'
import { makeRng } from './rng'
import { acceptArc, errandBlocked, errandCrew, nextArc, openErrands, sagaTick, startErrand } from './saga'
import type { BuildingId, GameState, Hero, JobId, MapDef, Slot } from './types'

export interface BotReport {
  /** 各里程碑达成时的游戏内秒数 */
  milestones: Record<string, number>
  expeditions: number
  wipes: number
  /** 有名有姓的官兵来了几回、各自胜负 */
  raids: string[]
  /** 闹到火并的次数 */
  coups: number
  seconds: number
  finished: boolean
  state: GameState
}

const STEP_SECONDS = 1.5
const BATTLE_SECONDS = 10

const BUILD_PLAN: [BuildingId, number][] = [
  ['hut', 1], ['field', 1], ['lumber', 1], ['hut', 3], ['kitchen', 1], ['mine', 1], ['hut', 4],
  ['array', 1], ['hut', 5], ['hall', 1], ['forge', 1], ['gate', 1], ['hut', 7], ['hut', 9], ['hut', 12],
]
const JOB_WEIGHT: Record<JobId, number> = { farmer: 3, fisher: 2, woodcutter: 2, miner: 2, gatherer: 3 }

/** 用当前队伍满血状态估算对某个编队的胜率 */
export function estimate(s: GameState, group: string[], n = 12, boss?: { mapId: string }): number {
  const allies = party(s).map((h) => ({ name: h.name, row: CLASSES[h.cls].row, stats: heroStats(h), skill: heroSkill(h) }))
  if (!allies.length) return 0
  // 头目那一仗要算上有没有破法
  const foes = boss
    ? mapFoes(s, boss.mapId, group, true)
    : group.map((id) => ({ name: id, row: MONSTERS[id].row ?? ('front' as const), stats: MONSTERS[id].stats, skill: MONSTERS[id].skill }))
  let wins = 0
  for (let i = 0; i < n; i++) if (simulateBattle(allies, foes, makeRng(1000 + i)).win) wins++
  return wins / n
}

function assignWorkers(s: GameState) {
  const jobs = JOB_ORDER.filter((j) => s.buildings[JOBS[j].building] > 0)
  if (!jobs.length) return
  const total = jobs.reduce((n, j) => n + JOB_WEIGHT[j], 0)
  let left = s.population
  for (const j of JOB_ORDER) s.jobs[j] = 0
  for (const j of jobs) {
    s.jobs[j] = Math.floor((s.population * JOB_WEIGHT[j]) / total)
    left -= s.jobs[j]
  }
  for (let i = 0; left > 0; i++, left--) s.jobs[jobs[i % jobs.length]]++
}

function gearUp(s: GameState) {
  for (const h of party(s)) {
    for (const slot of ['weapon', 'armor'] as Slot[]) {
      if (h[slot] && ITEMS[h[slot]!].named) continue // 身上是宝物就不换打造的
      const tiers = ITEM_ORDER.filter((id) => ITEMS[id].slot === slot)
      const have = h[slot] ? tiers.indexOf(h[slot]!) : -1
      for (let t = tiers.length - 1; t > have; t--) {
        if (canEquip(h, tiers[t]) && canForge(s, tiers[t])) {
          forge(s, tiers[t])
          equip(s, h.id, slot, tiers[t])
          break
        }
      }
    }
  }
}

/** 库里有宝物就给出战的人佩上：比身上的强才换 */
function wearRelics(s: GameState) {
  const worth = (id?: string) => {
    const b = id ? ITEMS[id].bonus : {}
    return (b.atk ?? 0) * 10 + (b.hp ?? 0) + (b.def ?? 0) * 8 + (b.spd ?? 0) * 12 + (id && ITEMS[id].trait ? 30 : 0)
  }
  for (const id of RELIC_ORDER) {
    if (!s.items[id]) continue
    const slot = ITEMS[id].slot
    const h = party(s).filter((x) => worth(x[slot]) < worth(id)).sort((a, b) => worth(a[slot]) - worth(b[slot]))[0]
    if (h) equip(s, h.id, slot, id)
  }
}

/** 奇遇：从上往下挑头一个选得了、不用打、把握过六成的；没有就走最后一条（总能选） */
function settleRoad(s: GameState) {
  const v = currentRoad(s)!
  const i = v.options.findIndex((o) => roadVisible(s, o) && !roadBlocked(s, o) && !o.win.fight && roadChance(s, o) >= 0.6)
  return chooseRoad(s, i < 0 ? v.options.length - 1 : i)
}

function path(map: MapDef, from: { x: number; y: number }, to: { x: number; y: number }, blocked: (x: number, y: number) => boolean): [number, number][] | null {
  const prev = new Map<string, string>()
  const queue = [from]
  const seen = new Set([key(from.x, from.y)])
  while (queue.length) {
    const c = queue.shift()!
    if (c.x === to.x && c.y === to.y) {
      const steps: [number, number][] = []
      let k = key(c.x, c.y)
      while (prev.has(k)) {
        const p = prev.get(k)!
        const [cx, cy] = k.split(',').map(Number)
        const [px, py] = p.split(',').map(Number)
        steps.unshift([cx - px, cy - py])
        k = p
      }
      return steps
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = c.x + dx
      const y = c.y + dy
      const k = key(x, y)
      if (seen.has(k) || tileAt(map, x, y) === '#') continue
      if (blocked(x, y) && !(x === to.x && y === to.y)) continue
      seen.add(k)
      prev.set(k, key(c.x, c.y))
      queue.push({ x, y })
    }
  }
  return null
}

/** 跑一趟出征，返回耗时（秒）和是否全灭 */
function runExpedition(s: GameState, mapId: string, ration: number): { seconds: number; wiped: boolean } {
  const map = MAPS[mapId]
  const start = findStart(map)
  startExpedition(s, mapId, ration)
  let seconds = 0
  const odds = new Map<string, number>()
  const oddsOf = (ch: string) => {
    if (!odds.has(ch)) odds.set(ch, estimate(s, map.legend[ch], 12, ch === map.boss ? { mapId } : undefined))
    return odds.get(ch)!
  }
  const walk = (steps: [number, number][]): boolean => {
    for (const [dx, dy] of steps) {
      const r = move(s, dx, dy)
      seconds += STEP_SECONDS + (r.battle ? BATTLE_SECONDS : 0)
      if (r.wiped) return false
      if (s.expedition?.event) {
        seconds += 8
        if (settleRoad(s)?.wiped) return false
      }
    }
    return true
  }

  for (;;) {
    const e = s.expedition!
    const team = party(s)
    const hpRatio = team.reduce((n, h) => n + h.hp, 0) / team.reduce((n, h) => n + heroStats(h).hp, 0)
    const uncleared = (x: number, y: number) => !e.cleared[key(x, y)]
    // 打不过的怪和首领当作墙绕开
    const blocked = (x: number, y: number) => {
      const ch = cellAt(e, x, y)
      return uncleared(x, y) && !!map.legend[ch] && (ch === map.boss || oddsOf(ch) < 0.85)
    }
    let best: [number, number][] | null = null
    let bossPath: [number, number][] | null = null
    map.grid.forEach((row, y) => [...row].forEach((_, x) => {
      const ch = cellAt(e, x, y)
      if (ch === '#' || ch === '.' || ch === 'S' || !uncleared(x, y)) return
      if (ch === 'h' && hpRatio > 0.6) return
      if (map.legend[ch] && hpRatio < 0.5) return
      const p = path(map, e, { x, y }, blocked)
      if (!p) return
      if (ch === map.boss) {
        if (oddsOf(ch) >= 0.8 && hpRatio > 0.75) bossPath = p
        return
      }
      if (blocked(x, y)) return
      if (!best || p.length < best.length) best = p
    }))
    // 首领没打过且有把握时，趁状态好直奔首领；否则先清小怪
    const target: [number, number][] | null = (!s.mapsCleared[mapId] && bossPath) || best || bossPath
    if (!target) break
    const steps: [number, number][] = target
    const end = steps.reduce((c, [dx, dy]) => ({ x: c.x + dx, y: c.y + dy }), { x: e.x, y: e.y })
    const back = path(map, end, start, blocked)
    if (!back || steps.length + back.length > e.ration) break
    if (!walk(steps)) return { seconds, wiped: true }
  }

  const e = s.expedition!
  const home = path(map, e, start, (x, y) => !e.cleared[key(x, y)] && !!map.legend[cellAt(e, x, y)])
  if (home && !walk(home)) return { seconds, wiped: true }
  returnHome(s)
  return { seconds, wiped: false }
}

/** 点将：一个扛得住的、一个会治伤的，其余挑本事大的；打高唐州一定带上公孙胜。人不在山上的不点 */
function pickParty(s: GameState, mapId?: string) {
  const worth = (h: Hero) => { const st = heroStats(h); return st.atk * 8 + st.hp + st.def * 6 }
  const pool = s.heroes.filter((h) => !isAway(s, h)).sort((a, b) => worth(b) - worth(a))
  const team: Hero[] = []
  const add = (h?: Hero) => { if (h && !team.includes(h) && team.length < BALANCE.partySize) team.push(h) }
  if (mapId === 'valley') add(pool.find((h) => h.who === 'gongsunsheng'))
  add(pool.find((h) => h.cls === 'body'))
  add(pool.find((h) => h.cls === 'pill'))
  for (const h of pool) add(h)
  for (const h of s.heroes) h.inParty = team.includes(h)
}

/** 主线：到了时候的一幕都应下，摆在桌面上的差事都派人去（挑不在出战里、本事最小的） */
function followSaga(s: GameState) {
  sagaTick(s)
  for (let a = nextArc(s); a; a = nextArc(s)) acceptArc(s, a)
  for (const e of openErrands(s)) {
    if (errandBlocked(s, e)) continue
    const crew = errandCrew(s, e)
    const h = crew.filter((x) => !x.inParty).sort((a, b) => a.level - b.level)[0] ?? crew[0]
    startErrand(s, e.id, h.id)
  }
}

export function runBot(seed: number, maxSeconds: number): BotReport {
  const s = newGame(seed)
  const milestones: Record<string, number> = {}
  const mark = (name: string) => (milestones[name] ??= Math.round(s.time))
  let elapsed = 0
  let expeditions = 0
  let wipes = 0
  const raids: string[] = []
  let coups = 0
  const lastMap = MAP_ORDER[MAP_ORDER.length - 1]

  while (elapsed < maxSeconds && !s.mapsCleared[lastMap]) {
    elapsed++
    tick(s, 1)
    if (!s.seized) {
      waylay(s)
      if (seizeCamp(s)) mark('夺寨')
      // 夺寨前游戏时间不走，这里手动计时
      if (!s.seized) s.time++
      continue
    }
    waylay(s)
    followSaga(s)
    heatTick(s, 1)
    // 人心：不服的人有钱就赏；真闹到火并，醒过来接着玩，记一笔
    loyaltyTick(s, 1)
    if (s.coup) { coups++; wake(s) }
    for (const h of s.heroes) if (h.loyalty < 40 && canGift(s, h)) gift(s, h.id)
    if (s.raid && s.raid.eta <= 0) {
      pickParty(s)
      const who = s.raid.who
      const r = fightRaid(s)
      if (who) raids.push(`${who}${r?.win ? '胜' : '负'}@${Math.round(s.time / 60)}`)
      if (who && r?.win) mark(`打退${who}`)
    }

    const next = BUILD_PLAN.find(([id, n]) => s.buildings[id] < n)
    if (next && canBuild(s, next[0]) && build(s, next[0])) {
      if (next[0] === 'hall') mark('聚义厅')
      if (next[0] === 'gate') mark('山门')
    }
    assignWorkers(s)

    // 开局的弟兄里没有会治伤的，花钱请一位
    if (s.buildings.hall > 0 && !s.heroes.some((h) => h.cls === 'pill')) recruit(s, 'pill')
    if (s.buildings.gate < 1 || s.heroes.length < BALANCE.partySize) continue

    for (const h of s.heroes) if (canBreakthrough(s, h) && breakthrough(s, h.id)) mark(`首次升座至名位${h.realm}`)
    wearRelics(s)
    gearUp(s)
    if (s.res.ration < BALANCE.maxRation && s.res.grain > 100) {
      cookRation(s, Math.min(BALANCE.maxRation - Math.floor(s.res.ration), Math.floor((s.res.grain - 60) / BALANCE.grainPerRation)))
    }
    if (s.res.ration < 30) continue

    // 选最深的、至少能稳赢其中一组小怪的地图
    const mapId = [...MAP_ORDER].reverse().find((id) => {
      const m = MAPS[id]
      pickParty(s, id)
      return mapUnlocked(s, id) && Object.keys(m.legend).some((ch) => ch !== m.boss && estimate(s, m.legend[ch]) >= 0.85)
    })
    if (!mapId) continue
    pickParty(s, mapId)
    wearRelics(s)
    gearUp(s)
    const r = runExpedition(s, mapId, Math.min(BALANCE.maxRation, Math.floor(s.res.ration)))
    expeditions++
    if (r.wiped) wipes++
    tick(s, r.seconds)
    heatTick(s, r.seconds)
    loyaltyTick(s, r.seconds)
    elapsed += r.seconds
    for (const id of MAP_ORDER) if (s.mapsCleared[id]) mark(`打通${MAPS[id].name}`)
  }

  return { milestones, expeditions, wipes, raids, coups, seconds: Math.round(s.time), finished: !!s.mapsCleared[lastMap], state: s }
}

/** 剪径：有路就下山。把握过半就硬劫（穷人不劫），不然讲数，再不然放行 */
function waylay(s: GameState) {
  if (!s.waylay && canWaylay(s)) meet(s)
  if (!s.waylay) return
  const tryHow = (how: Approach, min: number) => {
    const cur = MARKS.find((x) => x.id === s.waylay) ?? null
    if (!cur) return how === 'toll' || how === 'pass' ? !!resolveWaylay(s, how) : false
    if (blocked(s, cur, how) || odds(s, cur, how) < min) return false
    if (cur.poor && how !== 'toll' && how !== 'pass') return false
    return !!resolveWaylay(s, how)
  }
  if (!tryHow('trick', 0.6) && !tryHow('force', 0.5) && !tryHow('toll', 0.3)) resolveWaylay(s, 'pass')
}
