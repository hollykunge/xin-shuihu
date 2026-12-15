// 出征：迷雾格子地图、干粮消耗、遭遇战、战利品。
import { simulateBattle, type BattleOptions, type BattleResult, type UnitInit } from './battle'
import { activeBonds, addExp, bondBonus, bondText, gain, has, heroSkill, heroStats, heroTrait, party, restAll, say, formatRes } from './camp'
import { BALANCE, CLASSES, EVENT_TEXTS, MAPS, MONSTERS } from './data'
import { makeRng } from './rng'
import type { GameState, Hero, MapDef, Res, ResId, SkillDef, Stats, TraitKind } from './types'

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

/** 出战的人里（还站着的）带着这种路上用的绝技的，数值加起来 */
export function partyTrait(s: GameState, kind: TraitKind): number {
  return party(s).reduce((n, h) => {
    const t = heroTrait(h)
    return n + (h.hp > 0 && t?.kind === kind ? t.value : 0)
  }, 0)
}

/** 看得见几格：有神行驿多看一圈，队里有眼尖的再多看 */
export function sight(s: GameState): number {
  return (has(s, 'relay') ? 2 : 1) + partyTrait(s, 'sight')
}

function reveal(s: GameState) {
  const e = s.expedition!
  const r = sight(s)
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) e.seen[key(e.x + dx, e.y + dy)] = true
}

/**
 * 出征时的战斗数值：山寨里各处建筑的加成（帅旗台、袍袄坊、中军帐、马院）只在打仗时算；
 * team 是一同上阵的人，凑齐了羁绊的再添一截。
 */
export function battleStats(s: GameState, h: Hero, team: Hero[] = party(s)): Stats {
  const st = { ...heroStats(h) }
  const bond = bondBonus(h, team)
  st.atk = Math.round(st.atk * (has(s, 'banner') ? 1.08 : 1) * (1 + bond.atk))
  let def = 1 + bond.def
  if (has(s, 'tailor')) def *= 1.15
  if (has(s, 'guardpost') && CLASSES[h.cls].row === 'back') def *= 1.4
  st.def = Math.round(st.def * def)
  st.spd = Math.round(st.spd * (has(s, 'stable') ? 1.1 : 1) * (1 + bond.spd) * 10) / 10
  return st
}

/** 出征时的技能：有军机房威力加一成半 */
export function battleSkill(s: GameState, h: Hero): SkillDef {
  const sk = heroSkill(h)
  return has(s, 'council') && sk.kind !== 'guard' ? { ...sk, power: sk.power * 1.15 } : sk
}

/** 开箱、奇遇的收获倍率：有探子房多五成，队里有手脚快的再多 */
const findMul = (s: GameState) => (has(s, 'scouts') ? 1.5 : 1) * (1 + partyTrait(s, 'loot'))

/** 上阵的好汉：数值算上建筑和羁绊，带着各自的技能、绝技和眼下的生命 */
export function allyUnits(s: GameState, fighters: Hero[]): UnitInit[] {
  return fighters.map((h) => ({
    name: h.name, key: h.who ?? h.cls, row: CLASSES[h.cls].row,
    stats: battleStats(s, h, fighters), hp: h.hp, skill: battleSkill(s, h), trait: heroTrait(h) ?? undefined,
  }))
}

/** 一格里的敌人编队；boss 为真时，领头的那个是头目 */
export function foeUnits(group: string[], boss = false): UnitInit[] {
  return group.map((id, i) => ({
    name: MONSTERS[id].name, key: id, row: MONSTERS[id].row ?? 'front',
    stats: MONSTERS[id].stats, skill: MONSTERS[id].skill, boss: boss && i === 0,
  }))
}

/** 打仗时山寨给的照应：火器营的号炮，和凑齐了的羁绊（开战时报一声） */
function battleOptions(s: GameState, fighters: Hero[]): BattleOptions {
  const notes = activeBonds(fighters).map((b) => {
    const names = fighters.filter((h) => h.who && b.heroes.includes(h.who)).map((h) => h.name).join('、')
    return { name: b.name, text: `「${b.name}」${names}同阵，${bondText(b)}。` }
  })
  return { ...(has(s, 'firearm') ? { barrage: 0.1, barrageCap: 150 } : {}), ...(notes.length ? { notes } : {}) }
}

export interface Scouting {
  /** 这一格里的敌人，按上场顺序 */
  foes: { id: string; name: string; back: boolean; boss: boolean }[]
  /** 照眼下的队伍和伤势，打赢的把握 0~1 */
  odds: number
}

/** 打之前先掂量：这一格里是谁，照眼下的人手和伤势有几成把握。不动存档，不耗随机数种子 */
export function scout(s: GameState, x: number, y: number, n = 24): Scouting | null {
  const e = s.expedition
  if (!e) return null
  const map = MAPS[e.mapId]
  const tile = tileAt(map, x, y)
  const group = map.legend[tile]
  if (!group || e.cleared[key(x, y)]) return null
  const boss = tile === map.boss
  const fighters = party(s).filter((h) => h.hp > 0)
  const allies = allyUnits(s, fighters)
  const enemies = foeUnits(group, boss)
  const opts = battleOptions(s, fighters)
  let wins = 0
  if (allies.length) for (let i = 0; i < n; i++) if (simulateBattle(allies, enemies, makeRng(7000 + i * 131), opts).win) wins++
  return {
    foes: enemies.map((u, i) => ({ id: group[i], name: u.name, back: u.row === 'back', boss: !!u.boss })),
    odds: wins / n,
  }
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

  // 干粮：有就吃，没有就掉血。队里有会省粮的，这一步可能不用吃（没有这样的人就不抽随机数）
  const team = party(s)
  if (e.ration > 0) {
    const forage = partyTrait(s, 'forage')
    if (!forage || rng.next() >= forage) e.ration--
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
    for (const r of Object.keys(map.chest) as ResId[]) loot[r] = Math.round((map.chest[r] ?? 0) * (0.8 + rng.next() * 0.4) * findMul(s))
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
    const got = Math.round(5 * findMul(s))
    addLoot(s, { stone: got })
    say(s, `${text}（拾得钱帛 ${got}）`)
    return done({ kind: 'event', text })
  }

  const group = map.legend[tile]
  if (!group) return done({ kind: 'moved' })

  // 遭遇战：只有还站着的人上场
  const fighters = team.filter((h) => h.hp > 0)
  // 路上用的绝技按开打前还站着的人算，打完倒下了也算他出过力
  const lootMul = 1 + partyTrait(s, 'loot')
  const expMul = (has(s, 'court') ? 1.2 : 1) * (1 + partyTrait(s, 'exp'))
  const battle = simulateBattle(allyUnits(s, fighters), foeUnits(group, tile === map.boss), rng, battleOptions(s, fighters))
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
  // 手脚快的多拿一些；战功是一刀一枪挣的，多拿不了
  if (lootMul > 1) for (const r of Object.keys(loot) as ResId[]) if (r !== 'core') loot[r] = Math.round((loot[r] ?? 0) * lootMul)
  addLoot(s, loot)
  const survivors = fighters.filter((h) => h.hp > 0)
  // 药局：打完一仗，活着的人裹伤回一成半生命
  if (has(s, 'clinic')) for (const h of survivors) h.hp = Math.min(heroStats(h).hp, h.hp + Math.ceil(heroStats(h).hp * 0.15))
  // 军政司：赏罚分明，历练多两成
  const share = Math.ceil((exp * expMul) / survivors.length)
  const ups = survivors.filter((h) => addExp(h, share) > 0).map((h) => h.name)
  // 留守的好汉听战报也长见识：等级比上阵的人低的，分一半历练，免得后来的人永远跟不上
  const level = survivors.reduce((n, h) => n + h.level, 0) / survivors.length
  const benchShare = Math.ceil(share * BALANCE.benchExpShare)
  for (const h of s.heroes) if (!h.inParty && h.level < level && addExp(h, benchShare) > 0) ups.push(h.name)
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
