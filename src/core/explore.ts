// 出征：迷雾格子地图、干粮消耗、遭遇战、战利品。
import { simulateBattle, type BattleResult } from './battle'
import { addExp, gain, heroSkill, heroStats, party, restAll, say, formatRes } from './camp'
import { BALANCE, CLASSES, EVENT_TEXTS, MAPS, MONSTERS } from './data'
import { makeRng } from './rng'
import type { GameState, MapDef, Res, ResId } from './types'

export const key = (x: number, y: number) => `${x},${y}`

export function tileAt(map: MapDef, x: number, y: number): string {
  return map.grid[y]?.[x] ?? '#'
}

export function findStart(map: MapDef): { x: number; y: number } {
  for (let y = 0; y < map.grid.length; y++) {
    const x = map.grid[y].indexOf('S')
    if (x >= 0) return { x, y }
  }
  throw new Error(`地图 ${map.id} 没有入口`)
}

export function mapUnlocked(s: GameState, mapId: string): boolean {
  const req = MAPS[mapId].requires
  return s.buildings.gate > 0 && (!req || !!s.mapsCleared[req])
}

function reveal(s: GameState) {
  const e = s.expedition!
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) e.seen[key(e.x + dx, e.y + dy)] = true
}

export function canStart(s: GameState, mapId: string, ration: number): boolean {
  return (
    !s.expedition &&
    mapUnlocked(s, mapId) &&
    party(s).length > 0 &&
    ration >= 0 &&
    ration <= BALANCE.maxRation &&
    s.res.ration >= ration
  )
}

export function startExpedition(s: GameState, mapId: string, ration: number): boolean {
  if (!canStart(s, mapId, ration)) return false
  const map = MAPS[mapId]
  s.res.ration -= ration
  restAll(s)
  s.expedition = { mapId, ...findStart(map), seen: {}, cleared: {}, ration, loot: {}, steps: 0 }
  reveal(s)
  say(s, `众好汉带着 ${ration} 份干粮，下山杀奔${map.name}。`)
  return true
}

function addLoot(s: GameState, res: Res) {
  const loot = s.expedition!.loot
  for (const k of Object.keys(res) as ResId[]) loot[k] = (loot[k] ?? 0) + (res[k] ?? 0)
}

export type MoveKind = 'blocked' | 'moved' | 'battle' | 'chest' | 'spring' | 'event' | 'starved'
export interface MoveResult {
  kind: MoveKind
  text?: string
  battle?: BattleResult
  /** 队伍是否全灭（出征已结束） */
  wiped?: boolean
  /** 是否击败了本图首领 */
  bossDown?: boolean
}

function wipe(s: GameState, text: string) {
  s.expedition = null
  restAll(s)
  say(s, text)
}

export function move(s: GameState, dx: number, dy: number): MoveResult {
  const e = s.expedition
  if (!e || Math.abs(dx) + Math.abs(dy) !== 1) return { kind: 'blocked' }
  const map = MAPS[e.mapId]
  const nx = e.x + dx
  const ny = e.y + dy
  const tile = tileAt(map, nx, ny)
  if (tile === '#') return { kind: 'blocked' }

  const rng = makeRng(s.seed)
  const done = <T extends MoveResult>(r: T): T => {
    s.seed = rng.seed()
    return r
  }

  e.x = nx
  e.y = ny
  e.steps++
  reveal(s)

  // 干粮：有就吃，没有就掉血
  const team = party(s)
  if (e.ration > 0) {
    e.ration--
  } else {
    for (const h of team) if (h.hp > 0) h.hp = Math.max(0, h.hp - Math.ceil(heroStats(h).hp * BALANCE.starveRatio))
    if (team.every((h) => h.hp <= 0)) {
      wipe(s, '干粮吃尽，队伍倒在了半路上。渔户们把人用船载了回来，东西一件没剩。')
      return done({ kind: 'starved', wiped: true, text: '队伍饿倒了。' })
    }
  }

  const k = key(nx, ny)
  if (e.cleared[k] || tile === '.' || tile === 'S') return done({ kind: 'moved' })

  if (tile === 'c') {
    e.cleared[k] = true
    const loot: Res = {}
    for (const r of Object.keys(map.chest) as ResId[]) loot[r] = Math.round((map.chest[r] ?? 0) * (0.8 + rng.next() * 0.4))
    addLoot(s, loot)
    const text = `撬开一只旧木箱：${formatRes(loot)}。`
    say(s, text)
    return done({ kind: 'chest', text })
  }

  if (tile === 'h') {
    e.cleared[k] = true
    for (const h of team) {
      const max = heroStats(h).hp
      h.hp = Math.min(max, h.hp + Math.ceil(max * BALANCE.springHeal))
    }
    const text = '一处小村子。乡亲们听说是梁山泊上的人，端出热汤，裹了伤，倒下的也缓了过来。天亮时，他们把你们送出了村口。'
    say(s, text)
    return done({ kind: 'spring', text })
  }

  if (tile === 'e') {
    e.cleared[k] = true
    const text = rng.pick(EVENT_TEXTS)
    addLoot(s, { stone: 5 })
    say(s, `${text}（拾得钱帛 5）`)
    return done({ kind: 'event', text })
  }

  const group = map.legend[tile]
  if (!group) return done({ kind: 'moved' })

  // 遭遇战：只有还站着的人上场
  const fighters = team.filter((h) => h.hp > 0)
  const battle = simulateBattle(
    fighters.map((h) => ({ name: h.name, key: h.who ?? h.cls, row: CLASSES[h.cls].row, stats: heroStats(h), hp: h.hp, skill: heroSkill(h) })),
    group.map((id) => ({ name: MONSTERS[id].name, key: id, row: 'front' as const, stats: MONSTERS[id].stats, skill: MONSTERS[id].skill })),
    rng,
  )
  fighters.forEach((h, i) => (h.hp = battle.allyHp[i]))

  if (!battle.win) {
    wipe(s, `队伍在${map.name}全军覆没。渔户们把人用船载了回来，东西一件没剩。`)
    return done({ kind: 'battle', battle, wiped: true })
  }

  e.cleared[k] = true
  const loot: Res = {}
  let exp = 0
  for (const id of group) {
    exp += MONSTERS[id].exp
    for (const r of Object.keys(MONSTERS[id].loot) as ResId[]) loot[r] = (loot[r] ?? 0) + (MONSTERS[id].loot[r] ?? 0)
  }
  addLoot(s, loot)
  const survivors = fighters.filter((h) => h.hp > 0)
  const share = Math.ceil(exp / survivors.length)
  const ups = survivors.filter((h) => addExp(h, share) > 0).map((h) => h.name)
  let text = `战胜。得到${formatRes(loot)}，每人历练 +${share}。`
  if (ups.length) text += `${ups.join('、')}升级了。`
  say(s, text)

  const bossDown = tile === map.boss
  if (bossDown && !s.mapsCleared[map.id]) {
    s.mapsCleared[map.id] = true
    say(s, map.clearText)
  }
  return done({ kind: 'battle', battle, text, bossDown })
}

/** 是否站在入口。在入口回寨带回全部战利品，否则只能带回一半。 */
export function atStart(s: GameState): boolean {
  const e = s.expedition
  return !!e && tileAt(MAPS[e.mapId], e.x, e.y) === 'S'
}

export function returnHome(s: GameState): Res | null {
  const e = s.expedition
  if (!e) return null
  const full = atStart(s)
  const loot: Res = {}
  for (const k of Object.keys(e.loot) as ResId[]) loot[k] = full ? e.loot[k] : Math.floor((e.loot[k] ?? 0) / 2)
  gain(s, loot)
  s.res.ration += e.ration
  s.expedition = null
  restAll(s)
  const got = formatRes(loot)
  say(s, full
    ? `众好汉平安回寨。${got ? `带回${got}。` : '两手空空。'}`
    : `队伍鸣金撤退，一半辎重丢在了路上。${got ? `带回${got}。` : ''}`)
  return loot
}
