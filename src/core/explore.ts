// 出征：迷雾格子地图、干粮消耗、遭遇战、战利品。
import { simulateBattle, type BattleOptions, type BattleResult, type UnitInit } from './battle'
import { activeBonds, addExp, addHeat, bondBonus, joinHero, sway, bondText, gain, gearTraits, has, heroAttrs, heroDef, heroSkill, heroStats, heroTrait, ownsRelic, party, restAll, say, formatRes } from './camp'
import { BALANCE, CLASSES, FAME, HEAT, HEROES, ITEMS, LOYALTY, MAPS, MONSTERS, SPECS } from './data'
import { addGoodwill } from './estate'
import { ROAD_EVENTS, type Outcome, type RoadEvent, type RoadOption } from './events'
import { makeRng, type Rng } from './rng'
import { keyMissing, mapOpen, MAP_KEYS } from './saga'
import type { Expedition, GameState, Hero, MapDef, Res, ResId, SkillDef, Stats, TraitKind } from './types'

export const key = (x: number, y: number) => `${x},${y}`

export function tileAt(map: MapDef, x: number, y: number): string {
  return map.grid[y]?.[x] ?? '#'
}

/** 这一趟这一格是什么：先看这趟重排过的，没有就照地图原样 */
export function cellAt(e: Expedition, x: number, y: number): string {
  return e.tiles?.[key(x, y)] ?? tileAt(MAPS[e.mapId], x, y)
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
  return s.buildings.gate > 0 && (!req || !!s.mapsCleared[req]) && mapOpen(s, mapId)
}

const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1]]
/** 离入口几步以内不放东西，留几步喘口气 */
const QUIET = 3

/**
 * 把这一趟的东西重新摆一遍：路和头目不动，敌人、箱子、奇遇、村落的数目不变，换个地方。
 * 越强的敌人摆得越深；箱子爱藏在死胡同里。返回改动过的格子。
 */
export function shuffleTiles(map: MapDef, rng: Rng): Record<string, string> {
  const start = findStart(map)
  const dist = new Map([[key(start.x, start.y), 0]])
  const queue = [start]
  const cells: { k: string; d: number; dead: boolean }[] = []
  const contents: string[] = []
  while (queue.length) {
    const { x, y } = queue.shift()!
    const d = dist.get(key(x, y))!
    const open = STEPS.filter(([dx, dy]) => tileAt(map, x + dx, y + dy) !== '#')
    const tile = tileAt(map, x, y)
    if (tile !== 'S' && tile !== map.boss) {
      if (tile !== '.') contents.push(tile)
      if (d >= QUIET) cells.push({ k: key(x, y), d, dead: open.length === 1 })
    }
    for (const [dx, dy] of open) {
      const k = key(x + dx, y + dy)
      if (dist.has(k)) continue
      dist.set(k, d + 1)
      queue.push({ x: x + dx, y: y + dy })
    }
  }
  const take = (list: typeof cells) => cells.splice(cells.indexOf(rng.pick(list)), 1)[0]
  const out: Record<string, string> = {}
  // 先藏箱子：死胡同优先
  for (const tile of contents.filter((c) => c === 'c')) {
    const dead = cells.filter((c) => c.dead)
    out[take(dead.length ? dead : cells).k] = tile
  }
  // 再摆敌人：随便挑几处，由浅到深、由弱到强排下去，深浅上留一点出入
  const order = Object.keys(map.legend)
  const foes = contents.filter((c) => map.legend[c]).sort((a, b) => order.indexOf(a) - order.indexOf(b))
  const spots = foes.map(() => take(cells)).map((c) => ({ k: c.k, d: c.d + rng.next() * 5 })).sort((a, b) => a.d - b.d)
  foes.forEach((tile, i) => (out[spots[i].k] = tile))
  for (const tile of contents.filter((c) => c === 'h' || c === 'e')) out[take(cells).k] = tile
  // 原来有东西、这回空出来的格子也要记一笔
  map.grid.forEach((row, y) => [...row].forEach((ch, x) => {
    if (!'#.S'.includes(ch) && ch !== map.boss) out[key(x, y)] ??= '.'
  }))
  return out
}

/** 好汉身上管用的全部本事：自己的绝技，加上宝物带的 */
const allTraits = (h: Hero) => [heroTrait(h), ...gearTraits(h)]

/** 出战的人里（还站着的）带着这种路上用的本事的，数值加起来 */
export function partyTrait(s: GameState, kind: TraitKind): number {
  return party(s).reduce((n, h) => n + (h.hp > 0 ? allTraits(h).reduce((m, t) => m + (t?.kind === kind ? t.value : 0), 0) : 0), 0)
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
    stats: battleStats(s, h, fighters), hp: h.hp, skill: battleSkill(s, h), trait: heroTrait(h) ?? undefined, gear: gearTraits(h),
  }))
}

/** 一格里的敌人编队；boss 为真时，领头的那个是头目 */
export function foeUnits(group: string[], boss = false): UnitInit[] {
  return group.map((id, i) => ({
    name: MONSTERS[id].name, key: id, row: MONSTERS[id].row ?? 'front',
    stats: MONSTERS[id].stats, skill: MONSTERS[id].skill, boss: boss && i === 0,
  }))
}

/** 地图上一格里的敌人。头目那一仗少了破法（见 saga.ts 的 MAP_KEYS），头目就凶得多 */
export function mapFoes(s: GameState, mapId: string, group: string[], boss: boolean): UnitInit[] {
  const units = foeUnits(group, boss)
  const k = boss && keyMissing(s, mapId)
  if (k) units[0] = { ...units[0], stats: { ...units[0].stats, atk: Math.round(units[0].stats.atk * k.atk), hp: Math.round(units[0].stats.hp * k.hp) } }
  return units
}

/** 打仗时山寨给的照应：火器营的号炮，和凑齐了的羁绊（开战时报一声） */
export function battleOptions(s: GameState, fighters: Hero[]): BattleOptions {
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
  const tile = cellAt(e, x, y)
  const group = map.legend[tile]
  if (!group || e.cleared[key(x, y)]) return null
  return sizeUp(s, group, tile === map.boss, n, map.id)
}

/** 同一仗拿固定的种子试打 n 遍，赢了几成 */
export function rateOdds(allies: UnitInit[], enemies: UnitInit[], opts: BattleOptions, n: number): number {
  let wins = 0
  if (allies.length) for (let i = 0; i < n; i++) if (simulateBattle(allies, enemies, makeRng(7000 + i * 131), opts).win) wins++
  return n ? wins / n : 0
}

/** 照眼下站着的人，掂量打这一伙的把握 */
function sizeUp(s: GameState, group: string[], boss: boolean, n: number, mapId = s.expedition!.mapId): Scouting {
  const fighters = party(s).filter((h) => h.hp > 0)
  const enemies = mapFoes(s, mapId, group, boss)
  return {
    foes: enemies.map((u, i) => ({ id: group[i], name: u.name, back: u.row === 'back', boss: !!u.boss })),
    odds: rateOdds(allyUnits(s, fighters), enemies, battleOptions(s, fighters), n),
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
  const rng = makeRng(s.seed)
  s.marches[mapId] = (s.marches[mapId] ?? 0) + 1
  s.expedition = { mapId, ...findStart(map), seen: {}, cleared: {}, ration, loot: {}, steps: 0, tiles: shuffleTiles(map, rng) }
  s.seed = rng.seed()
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
  /** 得到的宝物 id */
  relic?: string
}

function wipe(s: GameState, text: string) {
  s.expedition = null
  // 跟着你吃了败仗，出战的人心里都有话
  sway(party(s), -LOYALTY.wipe)
  restAll(s)
  say(s, text)
}

/** 这里还没到手的宝物（已经在库里、身上，或者这一趟刚得的都不算） */
export function relicsLeft(s: GameState, mapId: string): string[] {
  return MAPS[mapId].treasure.filter((id) => !ownsRelic(s, id) && !s.expedition?.relics?.includes(id))
}

/** 把一件宝物放进行囊 */
function bagRelic(s: GameState, id: string): string {
  const e = s.expedition!
  e.relics = [...(e.relics ?? []), id]
  say(s, `得了一件宝物：${ITEMS[id].name}。`)
  return id
}

/** 头目的宝物要打赢他才有，开箱和奇遇里翻不出来 */
const looseRelics = (s: GameState, mapId: string) => relicsLeft(s, mapId).filter((id) => id !== MAPS[mapId].treasure[0])

/** 打一仗。输了就全灭；赢了结算战利品和历练。intro 是奇遇里打起来的由头，回放时先说一句 */
function fight(s: GameState, rng: Rng, group: string[], boss: boolean, intro?: { name: string; text: string }): MoveResult {
  const e = s.expedition!
  const map = MAPS[e.mapId]
  // 只有还站着的人上场
  const fighters = party(s).filter((h) => h.hp > 0)
  // 路上用的绝技按开打前还站着的人算，打完倒下了也算他出过力
  const lootMul = 1 + partyTrait(s, 'loot')
  const mul = expMul(s)
  const opts = battleOptions(s, fighters)
  if (intro) opts.notes = [intro, ...(opts.notes ?? [])]
  // 头目那一仗：有没有破法，开打时先说一句
  const k = boss ? MAP_KEYS[map.id] : undefined
  if (k) opts.notes = [{ name: map.name, text: k.ok(s) ? k.okNote : k.note }, ...(opts.notes ?? [])]
  const battle = simulateBattle(allyUnits(s, fighters), mapFoes(s, map.id, group, boss), rng, opts)
  fighters.forEach((h, i) => (h.hp = battle.allyHp[i]))

  if (!battle.win) {
    wipe(s, `队伍在${map.name}全军覆没。渔户们把人用船载了回来，东西一件没剩。`)
    return { kind: 'battle', battle, wiped: true }
  }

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
  const share = Math.ceil((exp * mul) / survivors.length)
  const ups = shareExp(s, survivors, share)
  let text = `战胜。得到${formatRes(loot)}，每人历练 +${share}。`
  if (ups.length) text += `${ups.join('、')}升级了。`
  say(s, text)
  return { kind: 'battle', battle, text }
}

/** 历练的倍数。军政司：赏罚分明，多两成；队里有人会带兵的再多 */
const expMul = (s: GameState) => (has(s, 'court') ? 1.2 : 1) * (1 + partyTrait(s, 'exp'))

/** 上阵的人每人长 share 历练，留守的跟着长见识。返回升了级的人 */
function shareExp(s: GameState, team: Hero[], share: number): string[] {
  if (!team.length) return []
  const ups = team.filter((h) => addExp(h, share) > 0).map((h) => h.name)
  // 留守的好汉听战报也长见识：等级比上阵的人低的，分一半历练，免得后来的人永远跟不上
  const level = team.reduce((n, h) => n + h.level, 0) / team.length
  const benchShare = Math.ceil(share * BALANCE.benchExpShare)
  for (const h of s.heroes) if (!h.inParty && h.level < level && addExp(h, benchShare) > 0) ups.push(h.name)
  return ups
}

export function move(s: GameState, dx: number, dy: number): MoveResult {
  const e = s.expedition
  // 奇遇还没拿主意，先走不动
  if (!e || e.event || Math.abs(dx) + Math.abs(dy) !== 1) return { kind: 'blocked' }
  const map = MAPS[e.mapId]
  const nx = e.x + dx
  const ny = e.y + dy
  const tile = cellAt(e, nx, ny)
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
    const pool = looseRelics(s, map.id)
    if (pool.length && rng.next() < BALANCE.chestRelic) return done({ kind: 'chest', text, relic: bagRelic(s, rng.pick(pool)) })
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
    // 停下来等玩家拿主意（chooseRoad）。一趟里不重样
    // 路上撞见的好汉：人还没上山，这件事头一个碰上；上了山就不再有
    const up = (id: string) => s.heroes.some((h) => h.who === id)
    const fresh = ROAD_EVENTS.filter((v) => (!v.maps || v.maps.includes(map.id)) && !e.met?.includes(v.id) && !(v.hero && up(v.hero)))
    const fated = fresh.filter((v) => v.hero)
    const plain = ROAD_EVENTS.filter((v) => !v.hero)
    const v = fated[0] ?? rng.pick(fresh.length ? fresh : plain)
    e.cleared[k] = true
    e.event = v.id
    e.met = [...(e.met ?? []), v.id]
    return done({ kind: 'event', text: v.title })
  }

  const group = map.legend[tile]
  if (!group) return done({ kind: 'moved' })

  // 遭遇战
  const boss = tile === map.boss
  const r = fight(s, rng, group, boss)
  if (r.wiped) return done(r)
  e.cleared[k] = true
  if (boss) {
    r.bossDown = true
    // 头目的那件宝物：没到手就必得；到手了，再打他就碰碰运气
    const own = map.treasure[0]
    const pool = looseRelics(s, map.id)
    if (relicsLeft(s, map.id).includes(own)) r.relic = bagRelic(s, own)
    else if (pool.length && rng.next() < BALANCE.bossRelic) r.relic = bagRelic(s, rng.pick(pool))
    if (!s.mapsCleared[map.id]) {
      s.mapsCleared[map.id] = true
      say(s, map.clearText)
      sway(s.heroes, LOYALTY.conquest)
      addGoodwill(s, FAME.goodwill[map.id] ?? 0)
      const heat = HEAT.map[map.id] ?? 0
      if (heat) {
        addHeat(s, heat)
        say(s, `${map.name}的事惊动了官府（风声 +${heat}）。`)
      }
    }
  }
  return done(r)
}

// ---------- 奇遇 ----------

export function currentRoad(s: GameState): RoadEvent | null {
  return ROAD_EVENTS.find((v) => v.id === s.expedition?.event) ?? null
}

const standing = (s: GameState) => party(s).filter((h) => h.hp > 0)

/** 这一条由谁出面：点了名的、有专精的、那项属性最高的；都不用就是走在最前头的 */
export function roadHero(s: GameState, o: RoadOption): Hero | null {
  const team = standing(s)
  if (o.who) return team.find((h) => h.who === o.who) ?? null
  if (o.spec) return team.find((h) => heroDef(h)?.spec === o.spec) ?? null
  const t = o.test
  if (t) return team.length ? team.reduce((a, b) => (heroAttrs(b)[t.attr] > heroAttrs(a)[t.attr] ? b : a)) : null
  return team[0] ?? null
}

/** 试得成的把握：属性正好够是五五开，每多 8 点添一成；再高也有失手的时候，再低也能碰碰运气 */
export function roadChance(s: GameState, o: RoadOption): number {
  if (!o.test) return 1
  const h = roadHero(s, o)
  return h ? Math.min(0.95, Math.max(0.2, 0.5 + (heroAttrs(h)[o.test.attr] - o.test.need) / 80)) : 0
}

/** 选了就要打的：对手是谁、有几成把握（n 为 0 时只报是谁）。不用打的返回 null */
export function roadFoes(s: GameState, o: RoadOption, n = 24): Scouting | null {
  return o.win.fight ? sizeUp(s, MAPS[s.expedition!.mapId].patrol[o.win.fight], false, n) : null
}

/** 这一条要出的东西，钱帛已经乘了地图倍数 */
export function roadCost(s: GameState, o: RoadOption): { ration: number; stone: number } {
  return { ration: o.cost?.ration ?? 0, stone: (o.cost?.stone ?? 0) * MAPS[s.expedition!.mapId].tier }
}

/** 点了名的好汉不在队里，这一条就不露面 */
export const roadVisible = (s: GameState, o: RoadOption): boolean => !o.who || !!roadHero(s, o)

/** 眼下为什么选不了；能选就是 null */
export function roadBlocked(s: GameState, o: RoadOption): string | null {
  const e = s.expedition!
  const c = roadCost(s, o)
  if (o.spec && !roadHero(s, o)) return `队里要有专精「${SPECS[o.spec].name}」的好汉`
  if (e.ration < c.ration) return `干粮不够，要 ${c.ration} 份`
  if ((e.loot.stone ?? 0) < c.stone) return `行囊里钱帛不够，要 ${c.stone}`
  return null
}

export interface RoadResult {
  title: string
  text: string
  /** 得失写成一行，没有得失就是空串 */
  gains: string
  battle?: BattleResult
  /** 打起来的话，打赢之后的那句结算 */
  after?: string
  wiped?: boolean
  relic?: string
}

/** 拿定主意：付代价、试运气、结算后果。选不了就什么都不动，返回 null */
export function chooseRoad(s: GameState, index: number): RoadResult | null {
  const v = currentRoad(s)
  const o = v?.options[index]
  if (!v || !o || !roadVisible(s, o) || roadBlocked(s, o)) return null
  const e = s.expedition!
  const map = MAPS[e.mapId]
  const rng = makeRng(s.seed)
  const who = roadHero(s, o)?.name ?? '有人'
  const c = roadCost(s, o)
  const out: Outcome = !o.test || rng.next() < roadChance(s, o) || !o.lose ? o.win : o.lose
  e.ration -= c.ration
  if (c.stone) e.loot.stone = (e.loot.stone ?? 0) - c.stone
  delete e.event

  const res: RoadResult = { title: v.title, text: out.text.replaceAll('{who}', who), gains: '' }
  say(s, `${v.title}：${o.label}。`)
  if (out.fight) {
    const r = fight(s, rng, map.patrol[out.fight], false, { name: v.title, text: res.text })
    res.battle = r.battle
    res.after = r.text
    if (r.wiped) {
      s.seed = rng.seed()
      return { ...res, wiped: true }
    }
  }
  const notes: string[] = []
  if (out.join) {
    const d = HEROES.find((x) => x.id === out.join)
    if (d && !s.heroes.some((h) => h.who === d.id)) {
      // 人自己先回山，不跟着这一趟
      joinHero(s, d, d.cls).inParty = false
      notes.push(`${d.name}上山入伙`)
    }
  }
  if (out.fight) {
    addHeat(s, HEAT.patrol)
    notes.push(`风声 +${HEAT.patrol}`)
  }
  if (c.ration) notes.push(`干粮 −${c.ration}`)
  if (c.stone) notes.push(`钱帛 −${c.stone}`)
  const loot: Res = {}
  for (const k of Object.keys(out.loot ?? {}) as ResId[]) loot[k] = Math.round((out.loot![k] ?? 0) * map.tier * (k === 'core' ? 1 : findMul(s)))
  if (out.relic) {
    const pool = looseRelics(s, map.id)
    if (pool.length) res.relic = bagRelic(s, rng.pick(pool))
    else loot.stone = (loot.stone ?? 0) + Math.round(20 * map.tier * findMul(s))
  }
  if (Object.keys(loot).length) {
    addLoot(s, loot)
    notes.push(`得${formatRes(loot)}`)
  }
  if (out.ration) {
    const d = Math.max(-e.ration, out.ration)
    e.ration += d
    if (d) notes.push(`干粮 ${d > 0 ? '+' : '−'}${Math.abs(d)}`)
  }
  if (out.hurt) {
    for (const h of standing(s)) h.hp = Math.max(1, h.hp - Math.ceil(heroStats(h).hp * out.hurt))
    notes.push(`每人受伤 ${Math.round(out.hurt * 100)}%`)
  }
  if (out.heal) {
    for (const h of party(s)) h.hp = Math.min(heroStats(h).hp, h.hp + Math.ceil(heroStats(h).hp * out.heal))
    notes.push(`每人恢复 ${Math.round(out.heal * 100)}%`)
  }
  if (out.exp) {
    const share = Math.ceil(out.exp * map.tier * expMul(s))
    const ups = shareExp(s, standing(s), share)
    notes.push(`每人历练 +${share}${ups.length ? `（${ups.join('、')}升级）` : ''}`)
  }
  if (out.map) {
    map.grid.forEach((row, y) => [...row].forEach((_, x) => (e.seen[key(x, y)] = true)))
    notes.push('前面的路都清楚了')
  }
  res.gains = notes.join('，')
  if (res.gains) say(s, `${res.gains}。`)
  s.seed = rng.seed()
  return res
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
  // 宝物贴身带着，半路撤退也丢不了
  for (const id of e.relics ?? []) s.items[id] = 1
  s.expedition = null
  sway(party(s), LOYALTY.trip)
  restAll(s)
  const got = [formatRes(loot), ...(e.relics ?? []).map((id) => ITEMS[id].name)].filter(Boolean).join('、')
  say(s, full
    ? `众好汉平安回寨。${got ? `带回${got}。` : '两手空空。'}`
    : `队伍鸣金撤退，一半辎重丢在了路上。${got ? `带回${got}。` : ''}`)
  return loot
}
