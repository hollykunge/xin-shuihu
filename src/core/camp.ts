// 山寨：资源、建筑、流民、好汉、打造兵甲。
import { BALANCE, BONDS, ESTATE, LOYALTY, UPGRADES, UPGRADE_BOOST, WAYLAY, BREAKTHROUGH_COST, BUILDINGS, CLASSES, FAME, HEAT, HEROES, HERO_NAMES, ITEMS, JOBS, JOB_ORDER, OWNER_MUL, REALMS, RELIC_ORDER, RES_NAME, SAGA_HEROES, TRAITS, WANTED } from './data'
import { addGoodwill, goodwillArrival, level, MONTH_SECONDS, seasonFx, upgradable, upgradeCost, wagesPerMonth, woodUse } from './estate'
import type { Attrs, BondDef, BuildingId, ClassId, GameState, Hero, HeroDef, JobId, Res, ResId, SkillDef, Slot, SpecId, Stats, TraitDef } from './types'

export const SAVE_VERSION = 4

const zeros = <K extends string>(keys: K[]) => Object.fromEntries(keys.map((k) => [k, 0])) as Record<K, number>

export function newGame(seed = 1): GameState {
  return {
    version: SAVE_VERSION,
    seed,
    time: 0,
    seized: false,
    res: { wood: 0, grain: 15, iron: 0, stone: 3, ration: 0, core: 0 },
    buildings: zeros(Object.keys(BUILDINGS) as BuildingId[]),
    population: 0,
    jobs: zeros(JOB_ORDER),
    arrival: 0,
    heroes: [],
    nextHeroId: 1,
    items: {},
    mapsCleared: {},
    expedition: null,
    log: ['政和年间，奸臣当道。你叫王伦，是个落第的秀才，人称白衣秀士。考不中，又吃了官司，同杜迁两个投奔沧州柴大官人。柴进留你们住了几日，送了盘缠。你们一路来到梁山泊，眼下只有一间草棚，两口朴刀。'],
    lastSaved: 0,
    chronicle: [],
    storyQueue: [],
    visitor: null,
    visitorTimer: 150,
    visitorCount: 0,
    visitorSeen: {},
    landmarks: {},
    tribute: 0,
    heat: 0,
    raidTimer: HEAT.muster,
    raid: null,
    repelled: 0,
    saga: {},
    errands: [],
    marches: {},
    campaign: 0,
    unrest: null,
    coup: null,
    waylay: null,
    waylayCd: 0,
    waylays: 0,
    trade: 0,
    fameTimer: FAME.firstHeroSeconds,
    levels: {},
    goodwill: ESTATE.goodwill.start,
    deeds: {},
    matter: null,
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

/** 立寨的本钱：柴进送的盘缠不够，要下山做一两票，才置办得起旗号、搭得起草厅 */
export const SEIZE_COST: Res = { grain: 20, stone: 5 }

export function seizeCamp(s: GameState): boolean {
  if (s.seized || !canAfford(s, SEIZE_COST)) return false
  pay(s, SEIZE_COST)
  s.seized = true
  say(s, '草厅搭起来了，门前插了一面旗。水泊里的渔户远远看着，不知道这伙人能撑几天。')
  return true
}

/** 读取旧存档时调用：第 1 版是汉末坞堡题材，点灯即开局；第 2 版还没有六关八寨和各处监造 */
export function migrateSave(s: GameState & { lampLit?: boolean }) {
  if (s.version === 1) {
    s.seized = !!s.lampLit
    delete s.lampLit
    s.chronicle = s.chronicle?.map((id) => (id === 'lamp' ? 'seize' : id))
    s.version = 2
  }
  if (s.version === 2) {
    for (const id of Object.keys(BUILDINGS) as BuildingId[]) s.buildings[id] ??= 0
    for (const j of JOB_ORDER) s.jobs[j] ??= 0
    s.fameTimer ??= FAME.firstHeroSeconds
    s.version = 3
  }
  // 加入风声之前的存档：从平静开始，已经在山上的好汉不追究
  s.heat ??= 0
  s.raidTimer ??= HEAT.muster
  s.raid ??= null
  s.repelled ??= 0
  // 主线照原著重排之前的存档：头一张图和第三张图对调了（桃花山那张成了青州，祝家庄排到最前）
  s.saga ??= {}
  s.errands ??= []
  s.marches ??= {}
  s.campaign ??= 0
  s.unrest ??= null
  s.waylay ??= null
  s.waylayCd ??= 0
  s.waylays ??= 0
  s.trade ??= 0
  s.coup ??= null
  for (const h of s.heroes) h.loyalty ??= LOYALTY.plain
  // 加入经营底子之前的存档：房屋都是 1 级，民心从开局的数算起，没有记事
  s.levels ??= {}
  s.goodwill ??= ESTATE.goodwill.start
  s.deeds ??= {}
  s.matter ??= null
  // 主线的一幕原先占着来客的位置，现在挪到聚义厅里等着议
  if (s.visitor?.startsWith('arc:')) {
    s.matter = s.visitor.slice(4)
    s.visitor = null
  }
  if (s.version === 3) {
    const swap = (id: string) => (id === 'backhill' ? 'altar' : id === 'altar' ? 'backhill' : id)
    s.mapsCleared = Object.fromEntries(Object.entries(s.mapsCleared).map(([k, v]) => [swap(k), v]))
    s.chronicle = s.chronicle?.map(swap)
    s.storyQueue = s.storyQueue?.map(swap)
    if (s.expedition) {
      // 路上的队伍叫回来，带的干粮还给伙房
      s.res.ration += s.expedition.ration
      s.expedition = null
      for (const h of s.heroes) h.hp = heroStats(h).hp
    }
    s.version = 4
  }
}

// ---------- 风声 ----------

/** 走漏风声（n 为负就是压下去），封在 0~100 */
export function addHeat(s: GameState, n: number) {
  s.heat = Math.min(100, Math.max(0, s.heat + n))
}

// ---------- 名望与专精 ----------

/** 这座建筑是否已建成 */
export const has = (s: GameState, id: BuildingId) => s.buildings[id] > 0

/** 寨里有几位好汉精通这一项 */
export function specCount(s: GameState, spec: SpecId): number {
  return s.heroes.filter((h) => heroDef(h)?.spec === spec).length
}

/** 盖下一座这种建筑，需要几位有对应专精的好汉（不要专精时为 0） */
export function specNeed(s: GameState, id: BuildingId): number {
  const def = BUILDINGS[id]
  if (!def.spec) return 0
  return def.specCount ?? (def.max > 1 ? s.buildings[id] + 1 : 1)
}

export function specReady(s: GameState, id: BuildingId): boolean {
  const def = BUILDINGS[id]
  return !def.spec || specCount(s, def.spec) >= specNeed(s, id)
}

/** 山寨的江湖名望：好汉的声望、关寨酒店等建筑、打下的地方，有文书房再加两成 */
export function fame(s: GameState): number {
  if (!s.seized) return 0
  let f = FAME.seized
  for (const id of Object.keys(s.buildings) as BuildingId[]) f += (BUILDINGS[id]?.fame ?? 0) * s.buildings[id]
  for (const id of Object.keys(s.mapsCleared)) f += FAME.map[id] ?? 0
  for (const h of s.heroes) f += heroFame(h) * FAME.heroShare
  f += Math.min(FAME.repelMax, s.repelled * FAME.repel)
  if (has(s, 'scribe')) f *= 1.2
  return Math.floor(f)
}

/** 好汉名额：聚义厅里的交椅，每座关、寨再添几把；聚义厅扩建一级多两把 */
export function maxHeroes(s: GameState): number {
  return BALANCE.maxHeroes + s.buildings.pass + s.buildings.stockade * 3 + s.buildings.naval * 2 + (level(s, 'hall') - 1) * 2
}

/** 占了几把交椅：照回目上山的好汉（见 saga.ts）是自家弟兄，不占请人的名额 */
export function seatsTaken(s: GameState): number {
  return s.heroes.filter((h) => !h.who || !SAGA_HEROES.has(h.who)).length
}

// ---------- 建筑 ----------

export function buildingCost(s: GameState, id: BuildingId): Res {
  const def = BUILDINGS[id]
  let scale = Math.pow(def.costScale, s.buildings[id])
  if (has(s, 'works')) scale *= 0.8
  if (has(s, 'masonry') && (id === 'pass' || id === 'stockade' || id === 'naval')) scale *= 0.7
  const out: Res = {}
  for (const k of Object.keys(def.cost) as ResId[]) out[k] = Math.ceil((def.cost[k] ?? 0) * scale)
  return out
}

/** 建筑是否已出现在列表里（前置已建成） */
export function buildingVisible(s: GameState, id: BuildingId): boolean {
  const req = BUILDINGS[id].requires
  return s.seized && (!req || s.buildings[req] > 0)
}

export function canBuild(s: GameState, id: BuildingId): boolean {
  return buildingVisible(s, id) && s.buildings[id] < BUILDINGS[id].max && specReady(s, id) && canAfford(s, buildingCost(s, id))
}

/** 下一座这种建筑叫什么（六关、八寨每一座有自己的名字） */
export function nextBuildingName(s: GameState, id: BuildingId): string {
  const def = BUILDINGS[id]
  return def.names?.[s.buildings[id]] ?? def.name
}

/** 扩建：该盖的几座盖齐了，就往上加一级 */
export function canUpgrade(s: GameState, id: BuildingId): boolean {
  const cost = upgradeCost(s, id)
  return !!cost && s.seized && upgradable(s, id) && canAfford(s, cost)
}

export function upgrade(s: GameState, id: BuildingId): boolean {
  if (!canUpgrade(s, id)) return false
  pay(s, upgradeCost(s, id)!)
  s.levels[id] = level(s, id) + 1
  say(s, `${BUILDINGS[id].name}升到了 ${s.levels[id]} 级：${UPGRADES[id]!.desc}。`)
  return true
}

export function build(s: GameState, id: BuildingId): boolean {
  if (!canBuild(s, id)) return false
  const name = nextBuildingName(s, id)
  pay(s, buildingCost(s, id))
  s.buildings[id]++
  say(s, `${name}建成了。`)
  return true
}

// ---------- 流民 ----------

/** 草房住得下几口人：每间两口，扩建一级每间多住一口 */
export function popCap(s: GameState): number {
  return s.buildings.hut * (BALANCE.popPerHut + level(s, 'hut') - 1)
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

/** 各工种的产出倍率：四店、酒坊、账房、钱粮库、水寨，扩建的等级，再乘这一季的收成 */
export function jobBoost(s: GameState, job: JobId): number {
  return buildingBoost(s, job) * (1 + UPGRADE_BOOST * (level(s, JOBS[job].building) - 1)) * seasonFx(s)[job]
}

function buildingBoost(s: GameState, job: JobId): number {
  if (job === 'farmer') return has(s, 'granary') ? 1.2 : 1
  if (job === 'fisher') return 1 + 0.25 * Math.max(0, s.buildings.naval - 1)
  if (job === 'gatherer') {
    const inns = s.buildings.innE + s.buildings.innW + s.buildings.innN
    return (1 + 0.2 * inns) * (has(s, 'brewery') ? 1.4 : 1) * (has(s, 'ledger') ? 1.3 : 1)
  }
  return 1
}

/** 每秒吃掉的粮草：冬天冷，吃得多 */
export const grainUse = (s: GameState) => s.population * BALANCE.grainPerPop * seasonFx(s).eat

/** 每秒发出去的月例（钱帛） */
export const wageUse = (s: GameState) => wagesPerMonth(s) / MONTH_SECONDS

/**
 * 每秒净产出（界面显示和 tick 用同一套）。
 * 粮草：种田、打鱼减去人吃的；木材：砍柴减去修房、烧柴的；钱帛：卖酒、买路钱减去好汉的月例。
 * 断了粮，除了种田打鱼，别的活计饿着肚子干不动；木材见底修不了房，房屋失修，活计也慢下来。
 */
export function rates(s: GameState): Record<ResId, number> {
  const r: Record<ResId, number> = { wood: 0, grain: 0, iron: 0, stone: 0, ration: 0, core: 0 }
  const eat = grainUse(s)
  const food = (['farmer', 'fisher'] as JobId[]).reduce((n, j) => n + s.jobs[j] * (JOBS[j].produces.grain ?? 0) * jobBoost(s, j), 0)
  const starving = s.res.grain <= 0 && food < eat
  for (const j of JOB_ORDER) {
    if (j === 'farmer' || j === 'fisher') continue
    const p = JOBS[j].produces
    for (const k of Object.keys(p) as ResId[]) r[k] += s.jobs[j] * (p[k] ?? 0) * (starving ? 0.3 : 1) * jobBoost(s, j)
  }
  const wood = woodUse(s)
  if (s.res.wood <= 0 && r.wood < wood) for (const k of Object.keys(r) as ResId[]) r[k] *= ESTATE.decay
  r.grain = food - eat
  r.wood -= wood
  r.stone += s.trade * WAYLAY.tradeIncome - wageUse(s)
  return r
}

export function isStarving(s: GameState): boolean {
  return s.population > 0 && s.res.grain <= 0 && rates(s).grain < 0
}

/** 木材见底，修不了房：房屋失修，各样活计都慢下来 */
export function isDecaying(s: GameState): boolean {
  return s.res.wood <= 0 && rates(s).wood < 0
}

/** 钱帛见底，发不出月例：好汉们的人心一天天往下落 */
export function isUnpaid(s: GameState): boolean {
  return s.heroes.length > 0 && s.res.stone <= 0 && rates(s).stone < 0
}

export function tick(s: GameState, dt: number) {
  if (!s.seized || dt <= 0) return
  // 大段时间（离线收益）拆成 1 秒一步，保证结果与在线一致
  let left = dt
  while (left > 0) {
    const step = Math.min(1, left)
    left -= step
    s.time += step
    const r = rates(s)
    for (const k of Object.keys(r) as ResId[]) s.res[k] = Math.max(0, s.res[k] + r[k] * step)
    // 山上的人饿着肚子，山下都传开了
    if (s.population > 0 && s.res.grain <= 0 && r.grain < 0) addGoodwill(s, -step * ESTATE.hunger)
    if (s.population < popCap(s)) {
      // 名望越高、民心越向着你，来投的流民越多；冬天逃荒的人多，春天青黄不接也多
      s.arrival += (step / BALANCE.arrivalSeconds) * (1 + (fame(s) / 100) * FAME.arrivalPer100) * seasonFx(s).arrival * goodwillArrival(s)
      if (s.arrival >= 1) {
        s.arrival = 0
        s.population++
        say(s, '一个流民划着小船过了水泊，上山留了下来。')
      }
    } else {
      s.arrival = 0
    }
    // 下山办差事的人在路上（办成了由 saga.ts 的 sagaTick 记一笔）
    for (const e of s.errands) e.left -= step
    // 剪径之后路上要清静一阵（商路的买路钱算在 rates 里）
    if (s.waylayCd > 0) s.waylayCd = Math.max(0, s.waylayCd - step)
  }
}

// ---------- 伙房 ----------

/** 一份干粮要几份粮草：有宰牲房少用一份 */
export function grainPerRation(s: GameState): number {
  return BALANCE.grainPerRation - (has(s, 'butcher') ? 1 : 0)
}

export function cookRation(s: GameState, n: number): boolean {
  const cost = { grain: n * grainPerRation(s) }
  if (s.buildings.kitchen < 1 || n <= 0 || !canAfford(s, cost)) return false
  pay(s, cost)
  s.res.ration += n
  return true
}

// ---------- 好汉 ----------

export function expNeed(level: number): number {
  return Math.round(20 * Math.pow(level, 1.6))
}

/** 无名好汉是常人：生命按职业，力量、敏捷、智力都是 50，声望 10 */
const COMMON = { str: 50, agi: 50, int: 50, fame: 10 }

/** 好汉的天生属性：名册里的好汉照名册，无名好汉是常人 */
export function heroAttrs(h: Pick<Hero, 'who' | 'cls'>): Attrs {
  const d = HEROES.find((x) => x.id === h.who)
  return d ? d.attrs : { hp: CLASSES[h.cls].base.hp, str: COMMON.str, agi: COMMON.agi, int: COMMON.int }
}

export function heroFame(h: Pick<Hero, 'who'>): number {
  return HEROES.find((x) => x.id === h.who)?.fame ?? COMMON.fame
}

/** 身上佩的、穿的、带的 */
export function worn(h: Pick<Hero, 'weapon' | 'armor' | 'relic'>): string[] {
  return [h.weapon, h.armor, h.relic].filter((id): id is string => !!id)
}

/** 这件东西是不是回到了书里的原主手上 */
export const isOwner = (h: Pick<Hero, 'who'>, itemId: string): boolean => !!h.who && ITEMS[itemId].owner === h.who

/** 这件东西给这位好汉加多少：宝物归了原主多五成 */
export function itemBonus(h: Pick<Hero, 'who'>, itemId: string): Partial<Stats> {
  const b = ITEMS[itemId].bonus
  if (!isOwner(h, itemId)) return b
  const out: Partial<Stats> = {}
  for (const k of Object.keys(b) as (keyof Stats)[]) out[k] = k === 'spd' ? Math.round((b[k] ?? 0) * OWNER_MUL * 10) / 10 : Math.round((b[k] ?? 0) * OWNER_MUL)
  return out
}

/** 属性对战斗数值的倍率：50 为 1 倍，每高 10 点多一成 */
const attrMul = (v: number) => 0.5 + v / 100

/**
 * 战斗数值 = 职业的底子 × 天生属性 + 升级的成长，再乘名位加成。
 * 好汉、力士的攻击看力量，军师、神医的攻击（计策、医术）看智力；防御看力量，身手看敏捷。
 */
export function heroStats(h: Hero): Stats {
  const c = CLASSES[h.cls]
  const a = heroAttrs(h)
  const lv = h.level - 1
  const m = 1 + BALANCE.realmStatBonus * h.realm
  const mind = h.cls === 'talisman' || h.cls === 'pill'
  const st: Stats = {
    hp: (a.hp + c.growth.hp * lv) * m,
    atk: (c.base.atk * attrMul(mind ? a.int : a.str) + c.growth.atk * lv) * m,
    def: (c.base.def * attrMul(a.str) + c.growth.def * lv) * m,
    spd: c.base.spd * (0.75 + a.agi / 200) + c.growth.spd * lv,
  }
  for (const id of worn(h)) {
    const b = itemBonus(h, id)
    st.hp += b.hp ?? 0
    st.atk += b.atk ?? 0
    st.def += b.def ?? 0
    st.spd += b.spd ?? 0
  }
  return { hp: Math.round(st.hp), atk: Math.round(st.atk), def: Math.round(st.def), spd: Math.round(st.spd * 10) / 10 }
}

/** 技能威力随名位提升 */
export function heroSkill(h: Hero): SkillDef {
  const sk = CLASSES[h.cls].skill
  if (sk.kind === 'guard') return sk
  return { ...sk, power: sk.power * (1 + BALANCE.realmSkillBonus * h.realm) }
}

/** 好汉的绝技：名册好汉各有一条，无名好汉没有 */
export function heroTrait(h: Pick<Hero, 'who'>): TraitDef | null {
  return (h.who && TRAITS[h.who]) || null
}

/** 身上宝物带的本事 */
export function gearTraits(h: Pick<Hero, 'weapon' | 'armor' | 'relic'>): TraitDef[] {
  return worn(h).flatMap((id) => ITEMS[id].trait ?? [])
}

/** 这件宝物到手了没有：在库里，或者在谁身上（这一趟路上刚得的不算，回了寨才算） */
export function ownsRelic(s: GameState, id: string): boolean {
  return (s.items[id] ?? 0) > 0 || s.heroes.some((h) => worn(h).includes(id))
}

/** 到手了的宝物，按地图先后 */
export function ownedRelics(s: GameState): string[] {
  return RELIC_ORDER.filter((id) => ownsRelic(s, id))
}

/** 羁绊加的是什么，写成一句话：攻击 +15%，身手 +10% */
export function bondText(b: BondDef): string {
  const part = (name: string, v?: number) => (v ? [`${name} +${Math.round(v * 100)}%`] : [])
  return [...part('攻击', b.bonus.atk), ...part('防御', b.bonus.def), ...part('身手', b.bonus.spd)].join('，')
}

/** 这位好汉名下的羁绊（不管眼下凑没凑齐） */
export function heroBonds(h: Pick<Hero, 'who'>): BondDef[] {
  return h.who ? BONDS.filter((b) => b.heroes.includes(h.who!)) : []
}

/** 这几个人一同出战，凑齐了哪些羁绊 */
export function activeBonds(team: Pick<Hero, 'who'>[]): BondDef[] {
  const here = new Set(team.map((h) => h.who))
  return BONDS.filter((b) => b.heroes.filter((id) => here.has(id)).length >= b.need)
}

/** 和这几个人一同出战时，这位好汉靠羁绊多出来的攻击、防御、身手（比例，几条羁绊相加） */
export function bondBonus(h: Pick<Hero, 'who'>, team: Pick<Hero, 'who'>[]): { atk: number; def: number; spd: number } {
  const out = { atk: 0, def: 0, spd: 0 }
  for (const b of activeBonds(team)) {
    if (!h.who || !b.heroes.includes(h.who)) continue
    out.atk += b.bonus.atk ?? 0
    out.def += b.bonus.def ?? 0
    out.spd += b.bonus.spd ?? 0
  }
  return out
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
  sway([h], LOYALTY.rank)
  addExp(h, 0)
  h.hp = heroStats(h).hp
  say(s, `${h.name}积下战功，在聚义厅坐上了${REALMS[h.realm]}的交椅。`)
  return true
}

const scaled = (base: Res, k: number): Res => {
  const out: Res = {}
  for (const r of Object.keys(base) as ResId[]) out[r] = Math.ceil((base[r] ?? 0) * k)
  return out
}
/** 请人上山的花费：寨里人越多越贵；有印信房少两成半 */
const recruitScale = (s: GameState) => Math.pow(1.3, seatsTaken(s)) * (has(s, 'seal') ? 0.75 : 1)

/** 招一位无名好汉的花费 */
export function recruitCost(s: GameState, cls: ClassId): Res {
  return scaled(CLASSES[cls].cost, recruitScale(s))
}

/** 请一位名册好汉的花费：声望越大，排场越大 */
export function heroCost(s: GameState, d: HeroDef): Res {
  return scaled(CLASSES[d.cls].cost, recruitScale(s) * (0.6 + d.fame / 100))
}

export function canRecruit(s: GameState, cls: ClassId): boolean {
  return s.buildings.hall > 0 && seatsTaken(s) < maxHeroes(s) && canAfford(s, recruitCost(s, cls))
}

/** 名望够了、还没上山的名册好汉，声望高的在前 */
export function heroesInReach(s: GameState): HeroDef[] {
  const here = new Set(s.heroes.map((h) => h.who))
  const f = fame(s)
  return HEROES.filter((d) => !here.has(d.id) && !SAGA_HEROES.has(d.id) && d.fame <= f).sort((a, b) => b.fame - a.fame)
}

/** 名望还不够、请不来的名册好汉，按声望从低到高 */
export function heroesOutOfReach(s: GameState): HeroDef[] {
  const here = new Set(s.heroes.map((h) => h.who))
  const f = fame(s)
  return HEROES.filter((d) => !here.has(d.id) && !SAGA_HEROES.has(d.id) && d.fame > f).sort((a, b) => a.fame - b.fame)
}

export function canRecruitHero(s: GameState, id: string): boolean {
  const d = HEROES.find((x) => x.id === id)
  return !!d && s.buildings.hall > 0 && seatsTaken(s) < maxHeroes(s) && heroesInReach(s).includes(d) && canAfford(s, heroCost(s, d))
}

/** 上山时的人心：点了名的照表；别的名册好汉名望越大越不服；无名好汉是冲着寨子来的 */
export function startLoyalty(d: HeroDef | null): number {
  if (!d) return LOYALTY.plain
  return LOYALTY.start[d.id] ?? Math.round(Math.min(70, Math.max(35, 78 - d.fame * 0.5)))
}

/** 人心涨落（n 为负就是落），封在 0~100 */
export function sway(heroes: Hero[], n: number) {
  for (const h of heroes) h.loyalty = Math.min(100, Math.max(0, h.loyalty + n))
}

/** 好汉上山入伙（不管花费），返回新好汉。身上带案的会走漏风声；wanted 为假时不算（主线里的一幕自己算风声） */
export function joinHero(s: GameState, d: HeroDef | null, cls: ClassId, wanted = true): Hero {
  const used = new Set(s.heroes.map((h) => h.name))
  const name = d?.name ?? HERO_NAMES.find((n) => !used.has(n)) ?? `好汉${s.nextHeroId}`
  const hero: Hero = { id: s.nextHeroId++, name, who: d?.id, cls: d?.cls ?? cls, level: 1, realm: 0, exp: 0, hp: 0, inParty: false, loyalty: startLoyalty(d) }
  hero.hp = heroStats(hero).hp
  hero.inParty = party(s).length < BALANCE.partySize
  s.heroes.push(hero)
  say(s, d ? `${d.star}${d.nick}${d.name}上山入伙。` : `${name}上山入伙，是个${CLASSES[hero.cls].name}。`)
  const w = wanted && d && WANTED[d.id]
  if (w) {
    addHeat(s, w.heat)
    say(s, `${d.name}${w.why}。官府听到了风声（风声 +${w.heat}）。`)
  }
  return hero
}

/** 花钱请一位名册好汉上山 */
export function recruitHero(s: GameState, id: string): Hero | null {
  if (!canRecruitHero(s, id)) return null
  const d = HEROES.find((x) => x.id === id)!
  pay(s, heroCost(s, d))
  return joinHero(s, d, d.cls)
}

/** 招一位无名好汉 */
export function recruit(s: GameState, cls: ClassId): Hero | null {
  if (!canRecruit(s, cls)) return null
  pay(s, recruitCost(s, cls))
  return joinHero(s, null, cls)
}

export function heroDef(h: Hero): HeroDef | null {
  return HEROES.find((d) => d.id === h.who) ?? null
}

export function party(s: GameState): Hero[] {
  return s.heroes.filter((h) => h.inParty)
}

/** 人不在山上：回乡未归，或者下山办差事去了。不能出战，也不能守寨 */
export function isAway(s: GameState, h: Hero): boolean {
  return !!h.away || s.errands.some((e) => e.hero === h.id)
}

export function toggleParty(s: GameState, heroId: number): boolean {
  const h = s.heroes.find((x) => x.id === heroId)
  if (!h || s.expedition || (!h.inParty && isAway(s, h))) return false
  if (!h.inParty && party(s).length >= BALANCE.partySize) return false
  h.inParty = !h.inParty
  return true
}

/** 出战的人满了时换将：让 outId 歇着，inId 顶上 */
export function swapParty(s: GameState, inId: number, outId: number): boolean {
  const a = s.heroes.find((x) => x.id === inId)
  const b = s.heroes.find((x) => x.id === outId)
  if (!a || !b || s.expedition || a.inParty || !b.inParty || isAway(s, a)) return false
  b.inParty = false
  a.inParty = true
  return true
}

/** 加经验并处理升级，返回升了几级。到达名位上限后经验攒满即止，等待升座。 */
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

// ---------- 打造 ----------

/** 打造花费：有专精军器的好汉在寨里，用铁少两成 */
export function itemCost(s: GameState, itemId: string): Res {
  const cost = { ...ITEMS[itemId].cost }
  if (cost.iron && specCount(s, 'arms') > 0) cost.iron = Math.ceil(cost.iron * 0.8)
  return cost
}

/** 这件兵甲要的专精，寨里有没有人会 */
export function itemSpecReady(s: GameState, itemId: string): boolean {
  const spec = ITEMS[itemId].spec
  return !spec || specCount(s, spec) > 0
}

export function canForge(s: GameState, itemId: string): boolean {
  return !ITEMS[itemId].named && s.buildings.forge > 0 && itemSpecReady(s, itemId) && canAfford(s, itemCost(s, itemId))
}

export function forge(s: GameState, itemId: string): boolean {
  if (!canForge(s, itemId)) return false
  pay(s, itemCost(s, itemId))
  s.items[itemId] = (s.items[itemId] ?? 0) + 1
  say(s, `打成了一件${ITEMS[itemId].name}。`)
  return true
}

export function canEquip(h: Hero, itemId: string): boolean {
  return h.realm >= (ITEMS[itemId].realm ?? 0)
}

/** 给好汉换装。itemId 传 null 表示卸下。换下的装备回到库存。 */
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

// ---------- 旗字 ----------

/** 旗字最多几个字 */
export const FLAG_TEXT_MAX = 2

/** 把玩家输入的旗字收拾干净：去掉空白和标点，最多留两个字；什么都不剩就当没题 */
export function cleanFlagText(text: string): string {
  return [...text.replace(/[\s\p{P}\p{S}]/gu, '')].slice(0, FLAG_TEXT_MAX).join('')
}

export function setFlagText(g: GameState, text: string): void {
  const t = cleanFlagText(text)
  if (t) g.flagText = t
  else delete g.flagText
}
