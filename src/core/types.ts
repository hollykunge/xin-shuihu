// 核心类型定义。core 目录下的代码不依赖任何 UI，可单独测试。

export type ResId = 'wood' | 'grain' | 'iron' | 'stone' | 'ration' | 'core'
export type Res = Partial<Record<ResId, number>>

export type JobId = 'woodcutter' | 'farmer' | 'miner' | 'gatherer' | 'fisher'
export type BuildingId =
  // 山寨
  | 'hut' | 'field' | 'lumber' | 'mine' | 'kitchen' | 'hall' | 'gate'
  // 六关八寨（第七十一回：山前三关、东西北三关；四旱寨、四水寨）
  | 'pass' | 'stockade' | 'naval'
  // 四店：南山酒店即山下酒店（array），另有东山、西山、北山三家
  | 'array' | 'innE' | 'innW' | 'innN'
  // 掌管监造诸事的十六处
  | 'forge' | 'firearm' | 'clinic' | 'stable' | 'shipyard' | 'scribe' | 'seal' | 'court'
  | 'ledger' | 'tailor' | 'works' | 'butcher' | 'feast' | 'brewery' | 'masonry' | 'banner'
  // 中军：军机、钱粮、护卫、神行、哨探
  | 'council' | 'granary' | 'guardpost' | 'relay' | 'scouts'

/** 建筑的分组：没有专门画像的建筑按组取图标 */
export type BuildingGroup = 'core' | 'pass' | 'stockade' | 'inn' | 'command' | 'works'

/** 好汉的专精，对应第七十一回的职司。有这项专精的好汉在寨里，才能盖对应的建筑 */
export type SpecId =
  | 'cavalry' | 'infantry' | 'navy' | 'strategy' | 'treasury' | 'inn' | 'runner' | 'scout' | 'guard'
  | 'law' | 'writ' | 'account' | 'ship' | 'seal' | 'tailor' | 'horse' | 'medic' | 'arms' | 'cannon'
  | 'build' | 'butcher' | 'feast' | 'brew' | 'wall' | 'banner'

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

/**
 * 绝技的种类。战斗里用的：开战时发动（ambush 乱敌、snare 制住一人、cannon 先打一轮、first 抢先），
 * 挑人（snipe 不分前后排），加伤（slayer 克头目、berserk 越伤越狠、execute 打伤重的、pierce 破防、crit 重手、
 * stun 打懵、cleave 顺带一个、rampage 杀人再动），保命（dodge 闪避、tough 减伤、laststand 留一口气），
 * 帮人（revive 救人、dispel 破法、inspire 全队攻击、haste 全队身手、bulwark 全队防御）。
 * 出征路上用的：loot 多拿战利品、exp 多长历练、forage 省干粮、sight 看得远。
 */
export type TraitKind =
  | 'ambush' | 'snare' | 'cannon' | 'first' | 'snipe'
  | 'slayer' | 'berserk' | 'execute' | 'pierce' | 'crit' | 'stun' | 'cleave' | 'rampage'
  | 'dodge' | 'tough' | 'laststand' | 'revive' | 'dispel' | 'inspire' | 'haste' | 'bulwark'
  | 'loot' | 'exp' | 'forage' | 'sight'

/** 绝技：名册好汉每人一条。value 的意思随种类而定（多半是比例），不用数值的种类填 1 */
export interface TraitDef {
  name: string
  kind: TraitKind
  value: number
}

/** 羁绊：名单里的好汉有 need 位一同出战，这几位的战斗数值各加一截 */
export interface BondDef {
  id: string
  name: string
  heroes: string[]
  need: number
  /** 加成比例，0.15 即 +15% */
  bonus: Partial<Record<'atk' | 'def' | 'spd', number>>
  /** 出处：这几个人在书里是怎么凑到一起的 */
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

/** relic 是随身带的：坐骑、符牌一类，只有出征掉的宝物才有 */
export type Slot = 'weapon' | 'armor' | 'relic'
export interface ItemDef {
  id: string
  name: string
  slot: Slot
  bonus: Partial<Stats>
  cost: Res
  /** 穿戴所需的最低名位 */
  realm?: number
  /** 寨里要有这项专精的好汉才能打造 */
  spec?: SpecId
  /** 有名字的宝物：天下只此一件，打造不出来，只能出征时得到。以下几项只有宝物才有 */
  named?: true
  /** 宝物自带的本事，和好汉的绝技是同一套，带着的人两样都有 */
  trait?: TraitDef
  /** 书里的原主（好汉 id）。物归原主，数值加成多五成 */
  owner?: string
  lore?: string
}

export interface MonsterDef {
  id: string
  name: string
  stats: Stats
  /** 站位，不填是前排。后排的敌人要等前排倒了才打得着 */
  row?: Row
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
  group: BuildingGroup
  /** 要有这项专精的好汉在寨里才能建 */
  spec?: SpecId
  /** 需要几位该专精的好汉；不填时，可建多座的建筑第 n 座要 n 位，其余要 1 位 */
  specCount?: number
  /** 可建多座的建筑，每一座的名字（山前第一关、东山关……） */
  names?: string[]
  /** 每座给山寨添的名望 */
  fame?: number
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
  /** 奇遇里的钱粮、历练按这个倍数给，越难走的地方越多 */
  tier: number
  /** 这里能得到的宝物。第一件是头目的，打赢他必得；其余靠开箱、奇遇和再打头目碰运气 */
  treasure: string[]
  /** 奇遇里惹上官府时来的官军：easy 是寻常一队，hard 是硬仗 */
  patrol: { easy: string[]; hard: string[] }
  requires?: string
  /** 首次击败首领时的剧情文字 */
  clearText: string
}

/** 好汉的天生属性。生命是一级时的生命上限；力量、敏捷、智力 1~100，50 为常人 */
export interface Attrs {
  hp: number
  str: number
  agi: number
  int: number
}

export interface HeroDef {
  id: string
  name: string
  /** 诨号 */
  nick: string
  /** 星宿 */
  star: string
  cls: ClassId
  /** 专精：第七十一回排座次后分派的职司 */
  spec: SpecId
  attrs: Attrs
  /** 江湖声望 1~100：山寨名望到了这个数，他才肯来；来了之后也给山寨添名望 */
  fame: number
  bio: string
  female?: boolean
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
  relic?: string
  inParty: boolean
  /** 人心：对寨主服不服，0~100（见 loyalty.ts） */
  loyalty: number
  /** 人不在山上（公孙胜回乡探母）：不能出战、不能守寨，等人去请 */
  away?: boolean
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
  /** 这一趟各处换成了什么（key 为 "x,y"）。老存档没有，就照地图原样 */
  tiles?: Record<string, string>
  /** 正等着拿主意的奇遇 id；没拿主意之前走不动 */
  event?: string
  /** 这一趟碰见过的奇遇，一趟里不重样 */
  met?: string[]
  /** 这一趟得到的宝物，回了寨才算数。鸣金撤退丢不了，全军覆没就没了 */
  relics?: string[]
}

/** 一路来剿寨的官兵 */
export interface Raid {
  /** 哪一路：1 县里的土兵，2 州府团练，3 朝廷大军 */
  tier: 1 | 2 | 3
  /** 有名有姓的一路（见 raid.ts 的 CAMPAIGNS）；不填就是寻常的官兵 */
  who?: string
  /** 发兵时山寨打下了几处地方，越多来的人越硬 */
  stage: number
  eta: number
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
  /** 风声 0~100：带案的好汉上山、打下州府、和官军动手都会涨，平时慢慢平息。紧了官兵就来（见 raid.ts） */
  heat: number
  /** 风声紧时官府点兵的倒计时（秒，风声越紧走得越快） */
  raidTimer: number
  /** 正在路上的官兵；eta 是还有几秒到山门，到 0 就兵临城下，等玩家应对 */
  raid: Raid | null
  /** 打退过几回官兵 */
  repelled: number
  /** 主线记事：上山的一幕、办成的差事、打退的哪一路官兵，值是办成时的游戏秒数（见 saga.ts） */
  saga: Record<string, number>
  /** 正在办的差事：谁去的、还要多少秒 */
  errands: { id: string; hero: number; left: number }[]
  /** 各处出征过几趟 */
  marches: Record<string, number>
  /** 下一路有名有姓的官兵是第几路 */
  campaign: number
  /** 剪径：眼下撞见的是谁（MARKS 的 id）；路上还要清静多少秒；一共下山几趟 */
  waylay: string | null
  waylayCd: number
  waylays: number
  /** 商路 0~100：讲数、放行养出来的信誉，客商肯走梁山脚下，日日有买路钱 */
  trade: number
  /** 有人坐不住了：是谁、还有多少秒就动手；snap 是他开始坐不住那一刻的存档，火并之后从这里醒过来 */
  unrest: { hero: number; left: number; snap: string } | null
  /** 火并了：动手的人的名字。此时游戏停在这里，只能「惊醒」 */
  coup: string | null
  /** 下一位好汉闻名来投的倒计时（秒，名望越高走得越快） */
  fameTimer: number
  /** 玩家自己题的旗字（一到两个字），写在主城左上角的圆旗上；没题过就是空 */
  flagText?: string
  /** 扩建过的房屋到了几级；没写的是 1 级 */
  levels: Partial<Record<BuildingId, number>>
  /** 民心 0~100：山下的村镇和渔户向不向着你。向着你，逃难的人来得勤，官兵来了也有人报信 */
  goodwill: number
  /** 记事：要紧的决定，往后要应验的。key 是哪件事，v 是当时怎么办的，text 写进山寨志 */
  deeds: Record<string, Deed>
  /** 聚义厅里等着议的大事（主线的一幕 id）。不点「议大事」就一直等着，不挡来客 */
  matter: string | null
}

/** 一件记下来的事 */
export interface Deed {
  /** 当时选的哪条路 */
  v: string
  /** 记下的时候（游戏秒数） */
  t: number
  /** 写进山寨志的一句话 */
  text: string
}
