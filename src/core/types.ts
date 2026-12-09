// 核心类型定义。core 目录下的代码不依赖任何 UI，可单独测试。

export type ResId = 'wood' | 'grain' | 'iron' | 'stone' | 'ration' | 'core'
export type Res = Partial<Record<ResId, number>>

export type JobId = 'woodcutter' | 'farmer' | 'miner' | 'gatherer'
export type BuildingId =
  | 'hut'
  | 'field'
  | 'lumber'
  | 'mine'
  | 'array'
  | 'kitchen'
  | 'hall'
  | 'forge'
  | 'gate'

export type ClassId = 'sword' | 'body' | 'talisman' | 'pill'
export type Row = 'front' | 'back'

export type SkillKind = 'strike' | 'aoe' | 'heal' | 'guard'
export interface SkillDef {
  name: string
  kind: SkillKind
  /** 伤害或治疗倍率（基于攻击力） */
  power: number
  /** 冷却：每隔多少次行动可用一次 */
  cooldown: number
  desc: string
}

export interface ClassDef {
  id: ClassId
  name: string
  row: Row
  desc: string
  base: Stats
  growth: Stats
  skill: SkillDef
  cost: Res
}

export interface Stats {
  hp: number
  atk: number
  def: number
  spd: number
}

export type Slot = 'weapon' | 'armor'
export interface ItemDef {
  id: string
  name: string
  slot: Slot
  bonus: Partial<Stats>
  cost: Res
  /** 穿戴所需的最低名位 */
  realm?: number
}

export interface MonsterDef {
  id: string
  name: string
  stats: Stats
  skill?: SkillDef
  exp: number
  loot: Res
}

export interface BuildingDef {
  id: BuildingId
  name: string
  desc: string
  cost: Res
  /** 每多建一座，造价乘以该系数 */
  costScale: number
  max: number
  requires?: BuildingId
}

export interface JobDef {
  id: JobId
  name: string
  building: BuildingId
  /** 每名流民每秒产出 */
  produces: Res
}

export interface MapDef {
  id: string
  name: string
  desc: string
  /** 字符地图：# 墙 . 路 S 入口 c 宝箱 h 村落 e 奇遇，其余字符见 legend */
  grid: string[]
  /** 字符 -> 怪物编队 */
  legend: Record<string, string[]>
  /** 首领所在字符 */
  boss: string
  chest: Res
  requires?: string
  /** 首次击败首领时的剧情文字 */
  clearText: string
}

export interface HeroDef {
  id: string
  name: string
  /** 诨号 */
  nick: string
  /** 星宿 */
  star: string
  cls: ClassId
  bio: string
}

export interface Hero {
  id: number
  name: string
  /** 名册里的好汉 id（见 HEROES）；无名好汉没有 */
  who?: string
  cls: ClassId
  level: number
  /** 名位（见 REALMS）。每个名位有等级上限，需升座才能继续升级 */
  realm: number
  exp: number
  hp: number
  weapon?: string
  armor?: string
  inParty: boolean
}

export interface Expedition {
  mapId: string
  x: number
  y: number
  /** 已探明的格子，key 为 "x,y" */
  seen: Record<string, true>
  /** 已清空的格子（怪物已杀、宝箱已开） */
  cleared: Record<string, true>
  ration: number
  loot: Res
  steps: number
}

export interface GameState {
  version: number
  seed: number
  time: number
  /** 是否已火并夺寨。夺寨之前，山寨不运转 */
  seized: boolean
  res: Record<ResId, number>
  buildings: Record<BuildingId, number>
  population: number
  jobs: Record<JobId, number>
  /** 下一位流民到来的进度 0..1 */
  arrival: number
  heroes: Hero[]
  nextHeroId: number
  items: Record<string, number>
  mapsCleared: Record<string, true>
  expedition: Expedition | null
  log: string[]
  lastSaved: number
  /** 已达成的剧情 id，按达成顺序（山寨志） */
  chronicle: string[]
  /** 等待展示的剧情 id */
  storyQueue: string[]
  /** 正在门外等候的来客 id */
  visitor: string | null
  visitorTimer: number
  visitorCount: number
  visitorSeen: Record<string, true>
  /** 来客留下的景物 */
  landmarks: { tree?: true; stele?: true }
  tribute: number
}
