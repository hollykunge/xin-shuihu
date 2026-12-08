// 营地：资源、建筑、流民、弟子、炼器。
import { BALANCE, BREAKTHROUGH_COST, BUILDINGS, CLASSES, HERO_NAMES, ITEMS, JOBS, JOB_ORDER, REALMS, RES_NAME } from './data'
import type { BuildingId, ClassId, GameState, Hero, JobId, Res, ResId, SkillDef, Slot, Stats } from './types'

export const SAVE_VERSION = 1

export function newGame(seed = 1): GameState {
  return {
    version: SAVE_VERSION,
    seed,
    time: 0,
    lampLit: false,
    res: { wood: 0, grain: 15, iron: 0, stone: 0, ration: 0, core: 0 },
    buildings: { hut: 0, field: 0, lumber: 0, mine: 0, array: 0, kitchen: 0, hall: 0, forge: 0, gate: 0 },
    population: 0,
    jobs: { woodcutter: 0, farmer: 0, miner: 0, gatherer: 0 },
    arrival: 0,
    heroes: [],
    nextHeroId: 1,
    items: {},
    mapsCleared: {},
    expedition: null,
    log: ['中平年间，天下大乱。你逃进一座废弃的坞堡，四下漆黑，墙角有一盏没油的灯。'],
    lastSaved: 0,
    chronicle: [],
    storyQueue: [],
    visitor: null,
    visitorTimer: 150,
    visitorCount: 0,
    visitorSeen: {},
    landmarks: {},
    tribute: 0,
  }
}

export function say(s: GameState, text: string) {
  s.log.unshift(text)
  if (s.log.length > 80) s.log.length = 80
}

export function canAfford(s: GameState, cost: Res): boolean {
  return (Object.keys(cost) as ResId[]).every((k) => s.res[k] >= (cost[k] ?? 0))
}

export function pay(s: GameState, cost: Res) {
  for (const k of Object.keys(cost) as ResId[]) s.res[k] -= cost[k] ?? 0
}

export function gain(s: GameState, res: Res) {
  for (const k of Object.keys(res) as ResId[]) s.res[k] += res[k] ?? 0
}

export function formatRes(res: Res): string {
  return (Object.keys(res) as ResId[])
    .filter((k) => (res[k] ?? 0) > 0)
    .map((k) => `${RES_NAME[k]} ${res[k]}`)
    .join('、')
}

// ---------- 起步 ----------

export function gatherWood(s: GameState) {
  s.res.wood += BALANCE.manualWood
}

export const LAMP_COST: Res = { wood: 5 }

export function lightLamp(s: GameState): boolean {
  if (s.lampLit || !canAfford(s, LAMP_COST)) return false
  pay(s, LAMP_COST)
  s.lampLit = true
  say(s, '灯亮了。火光照出断壁残垣，也照出寨外游荡的人影。')
  return true
}

// ---------- 建筑 ----------

export function buildingCost(s: GameState, id: BuildingId): Res {
  const def = BUILDINGS[id]
  const scale = Math.pow(def.costScale, s.buildings[id])
  const out: Res = {}
  for (const k of Object.keys(def.cost) as ResId[]) out[k] = Math.ceil((def.cost[k] ?? 0) * scale)
  return out
}

/** 建筑是否已出现在列表里（前置已建成） */
export function buildingVisible(s: GameState, id: BuildingId): boolean {
  const req = BUILDINGS[id].requires
  return s.lampLit && (!req || s.buildings[req] > 0)
}

export function canBuild(s: GameState, id: BuildingId): boolean {
  return buildingVisible(s, id) && s.buildings[id] < BUILDINGS[id].max && canAfford(s, buildingCost(s, id))
}

export function build(s: GameState, id: BuildingId): boolean {
  if (!canBuild(s, id)) return false
  pay(s, buildingCost(s, id))
  s.buildings[id]++
  say(s, `${BUILDINGS[id].name}建成了。`)
  return true
}

// ---------- 流民 ----------

export function popCap(s: GameState): number {
  return s.buildings.hut * BALANCE.popPerHut
}

export function idlePop(s: GameState): number {
  return s.population - JOB_ORDER.reduce((n, j) => n + s.jobs[j], 0)
}

export function jobUnlocked(s: GameState, job: JobId): boolean {
  return s.buildings[JOBS[job].building] > 0
}

export function assign(s: GameState, job: JobId, delta: number): boolean {
  if (!jobUnlocked(s, job)) return false
  if (delta > 0 && idlePop(s) < delta) return false
  if (delta < 0 && s.jobs[job] < -delta) return false
  s.jobs[job] += delta
  return true
}

/** 每秒净产出（用于界面显示），与 tick 使用同一套计算 */
export function rates(s: GameState): Record<ResId, number> {
  const r: Record<ResId, number> = { wood: 0, grain: 0, iron: 0, stone: 0, ration: 0, core: 0 }
  const eat = s.population * BALANCE.grainPerPop
  const farm = s.jobs.farmer * (JOBS.farmer.produces.grain ?? 0)
  const starving = s.res.grain <= 0 && farm < eat
  const factor = starving ? 0.3 : 1
  for (const j of JOB_ORDER) {
    if (j === 'farmer') continue
    const p = JOBS[j].produces
    for (const k of Object.keys(p) as ResId[]) r[k] += s.jobs[j] * (p[k] ?? 0) * factor
  }
  r.grain = farm - eat
  return r
}

export function isStarving(s: GameState): boolean {
  return s.population > 0 && s.res.grain <= 0 && rates(s).grain < 0
}

export function tick(s: GameState, dt: number) {
  if (!s.lampLit || dt <= 0) return
  // 大段时间（离线收益）拆成 1 秒一步，保证结果与在线一致
  let left = dt
  while (left > 0) {
    const step = Math.min(1, left)
    left -= step
    s.time += step
    const r = rates(s)
    for (const k of Object.keys(r) as ResId[]) s.res[k] = Math.max(0, s.res[k] + r[k] * step)
    if (s.population < popCap(s)) {
      s.arrival += step / BALANCE.arrivalSeconds
      if (s.arrival >= 1) {
        s.arrival = 0
        s.population++
        say(s, '一个流民循着灯光进了寨，留了下来。')
      }
    } else {
      s.arrival = 0
    }
  }
}

// ---------- 灶房 ----------

export function cookRation(s: GameState, n: number): boolean {
  const cost = { grain: n * BALANCE.grainPerRation }
  if (s.buildings.kitchen < 1 || n <= 0 || !canAfford(s, cost)) return false
  pay(s, cost)
  s.res.ration += n
  return true
}

// ---------- 弟子 ----------

export function expNeed(level: number): number {
  return Math.round(20 * Math.pow(level, 1.6))
}

export function heroStats(h: Hero): Stats {
  const c = CLASSES[h.cls]
  const lv = h.level - 1
  const m = 1 + BALANCE.realmStatBonus * h.realm
  const st: Stats = {
    hp: (c.base.hp + c.growth.hp * lv) * m,
    atk: (c.base.atk + c.growth.atk * lv) * m,
    def: (c.base.def + c.growth.def * lv) * m,
    spd: c.base.spd + c.growth.spd * lv,
  }
  for (const id of [h.weapon, h.armor]) {
    if (!id) continue
    const b = ITEMS[id].bonus
    st.hp += b.hp ?? 0
    st.atk += b.atk ?? 0
    st.def += b.def ?? 0
    st.spd += b.spd ?? 0
  }
  return { hp: Math.round(st.hp), atk: Math.round(st.atk), def: Math.round(st.def), spd: Math.round(st.spd * 10) / 10 }
}

/** 技能威力随境界提升 */
export function heroSkill(h: Hero): SkillDef {
  const sk = CLASSES[h.cls].skill
  if (sk.kind === 'guard') return sk
  return { ...sk, power: sk.power * (1 + BALANCE.realmSkillBonus * h.realm) }
}

export function levelCap(h: Hero): number {
  return (h.realm + 1) * BALANCE.levelsPerRealm
}

export function breakthroughCost(h: Hero): Res | null {
  return BREAKTHROUGH_COST[h.realm] ?? null
}

export function canBreakthrough(s: GameState, h: Hero): boolean {
  const cost = breakthroughCost(h)
  return !!cost && !s.expedition && h.level >= levelCap(h) && canAfford(s, cost)
}

export function breakthrough(s: GameState, heroId: number): boolean {
  const h = s.heroes.find((x) => x.id === heroId)
  if (!h || !canBreakthrough(s, h)) return false
  pay(s, breakthroughCost(h)!)
  h.realm++
  addExp(h, 0)
  h.hp = heroStats(h).hp
  say(s, `${h.name}积功晋升，受${REALMS[h.realm]}印。`)
  return true
}

export function recruitCost(s: GameState, cls: ClassId): Res {
  const scale = Math.pow(1.3, s.heroes.length)
  const base = CLASSES[cls].cost
  const out: Res = {}
  for (const k of Object.keys(base) as ResId[]) out[k] = Math.ceil((base[k] ?? 0) * scale)
  return out
}

export function canRecruit(s: GameState, cls: ClassId): boolean {
  return s.buildings.hall > 0 && s.heroes.length < BALANCE.maxHeroes && canAfford(s, recruitCost(s, cls))
}

export function recruit(s: GameState, cls: ClassId): Hero | null {
  if (!canRecruit(s, cls)) return null
  pay(s, recruitCost(s, cls))
  const used = new Set(s.heroes.map((h) => h.name))
  const name = HERO_NAMES.find((n) => !used.has(n)) ?? `部将${s.nextHeroId}`
  const hero: Hero = { id: s.nextHeroId++, name, cls, level: 1, realm: 0, exp: 0, hp: 0, inParty: false }
  hero.hp = heroStats(hero).hp
  hero.inParty = party(s).length < BALANCE.partySize
  s.heroes.push(hero)
  say(s, `${name}前来投效，是个${CLASSES[cls].name}。`)
  return hero
}

export function party(s: GameState): Hero[] {
  return s.heroes.filter((h) => h.inParty)
}

export function toggleParty(s: GameState, heroId: number): boolean {
  const h = s.heroes.find((x) => x.id === heroId)
  if (!h || s.expedition) return false
  if (!h.inParty && party(s).length >= BALANCE.partySize) return false
  h.inParty = !h.inParty
  return true
}

/** 加经验并处理升级，返回升了几级。到达境界上限后经验攒满即止，等待突破。 */
export function addExp(h: Hero, exp: number): number {
  h.exp += exp
  let ups = 0
  const cap = levelCap(h)
  while (h.level < cap && h.exp >= expNeed(h.level)) {
    h.exp -= expNeed(h.level)
    const before = heroStats(h).hp
    h.level++
    ups++
    if (h.hp > 0) h.hp += heroStats(h).hp - before
  }
  if (h.level >= cap) h.exp = Math.min(h.exp, expNeed(h.level))
  return ups
}

export function restAll(s: GameState) {
  for (const h of s.heroes) h.hp = heroStats(h).hp
}

// ---------- 炼器 ----------

export function canForge(s: GameState, itemId: string): boolean {
  return s.buildings.forge > 0 && canAfford(s, ITEMS[itemId].cost)
}

export function forge(s: GameState, itemId: string): boolean {
  if (!canForge(s, itemId)) return false
  pay(s, ITEMS[itemId].cost)
  s.items[itemId] = (s.items[itemId] ?? 0) + 1
  say(s, `打成了一件${ITEMS[itemId].name}。`)
  return true
}

export function canEquip(h: Hero, itemId: string): boolean {
  return h.realm >= (ITEMS[itemId].realm ?? 0)
}

/** 给弟子换装。itemId 传 null 表示卸下。换下的装备回到库存。 */
export function equip(s: GameState, heroId: number, slot: Slot, itemId: string | null): boolean {
  const h = s.heroes.find((x) => x.id === heroId)
  if (!h) return false
  if (itemId) {
    if (ITEMS[itemId].slot !== slot || (s.items[itemId] ?? 0) < 1 || !canEquip(h, itemId)) return false
    s.items[itemId]--
  }
  const old = h[slot]
  if (old) s.items[old] = (s.items[old] ?? 0) + 1
  h[slot] = itemId ?? undefined
  const max = heroStats(h).hp
  h.hp = s.expedition ? Math.min(h.hp, max) : max
  return true
}
