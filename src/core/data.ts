// 全部配置表。调数值只改这个文件，不动引擎代码。
import type {
  BuildingDef,
  BuildingId,
  ClassDef,
  ClassId,
  ItemDef,
  JobDef,
  JobId,
  MapDef,
  MonsterDef,
  Res,
  ResId,
} from './types'

export const RES_NAME: Record<ResId, string> = {
  wood: '木材',
  grain: '粮草',
  iron: '生铁',
  stone: '钱帛',
  ration: '干粮',
  core: '战功',
}
export const RES_ORDER: ResId[] = ['wood', 'grain', 'iron', 'stone', 'ration', 'core']

export const BALANCE = {
  /** 每名流民每秒吃掉的粮草 */
  grainPerPop: 0.04,
  /** 每座草庐容纳的流民 */
  popPerHut: 2,
  /** 有空位时，流民到来的间隔（秒） */
  arrivalSeconds: 12,
  /** 一份干粮消耗的粮草 */
  grainPerRation: 3,
  /** 出征最多携带的干粮 */
  maxRation: 40,
  /** 弟子名额 */
  maxHeroes: 6,
  partySize: 4,
  /** 断粮后每走一步损失的最大生命比例 */
  starveRatio: 0.12,
  /** 灵泉恢复的最大生命比例 */
  springHeal: 0.5,
  /** 离线收益上限（秒） */
  offlineCap: 3600,
  manualWood: 1,
  /** 每个境界可升的层数 */
  levelsPerRealm: 5,
  /** 每高一个境界，基础属性与技能威力的加成 */
  realmStatBonus: 0.15,
  realmSkillBonus: 0.2,
}

export const REALMS = ['都尉', '校尉', '将军']
/** 突破到下一境界的花费，下标为当前境界 */
export const BREAKTHROUGH_COST: Res[] = [
  { core: 6, stone: 40 },
  { core: 14, stone: 100 },
]

export const BUILDINGS: Record<BuildingId, BuildingDef> = {
  hut: { id: 'hut', name: '草屋', desc: '容纳两名流民。', cost: { wood: 8 }, costScale: 1.35, max: 12 },
  field: { id: 'field', name: '屯田', desc: '流民可在此耕种粮草。', cost: { wood: 12 }, costScale: 1, max: 1, requires: 'hut' },
  lumber: { id: 'lumber', name: '伐木场', desc: '流民可在此砍伐木材。', cost: { wood: 15 }, costScale: 1, max: 1, requires: 'hut' },
  mine: { id: 'mine', name: '铁矿', desc: '流民可在此开采生铁。', cost: { wood: 40, grain: 20 }, costScale: 1, max: 1, requires: 'lumber' },
  array: { id: 'array', name: '市集', desc: '流民可在此贩货，换回钱帛。', cost: { wood: 50, iron: 15 }, costScale: 1, max: 1, requires: 'mine' },
  kitchen: { id: 'kitchen', name: '伙房', desc: '把粮草制成出征用的干粮。', cost: { wood: 30, grain: 20 }, costScale: 1, max: 1, requires: 'field' },
  hall: { id: 'hall', name: '聚义厅', desc: '招募部将，组建队伍。', cost: { wood: 60, stone: 10 }, costScale: 1, max: 1, requires: 'array' },
  forge: { id: 'forge', name: '铁匠铺', desc: '打造兵刃与护甲。', cost: { wood: 50, iron: 30 }, costScale: 1, max: 1, requires: 'mine' },
  gate: { id: 'gate', name: '寨门', desc: '修好寨门，方可出寨征战。', cost: { wood: 80, iron: 20, stone: 10 }, costScale: 1, max: 1, requires: 'hall' },
}
export const BUILDING_ORDER: BuildingId[] = ['hut', 'field', 'lumber', 'kitchen', 'mine', 'array', 'forge', 'hall', 'gate']

export const JOBS: Record<JobId, JobDef> = {
  woodcutter: { id: 'woodcutter', name: '樵夫', building: 'lumber', produces: { wood: 0.25 } },
  farmer: { id: 'farmer', name: '农夫', building: 'field', produces: { grain: 0.22 } },
  miner: { id: 'miner', name: '矿工', building: 'mine', produces: { iron: 0.1 } },
  gatherer: { id: 'gatherer', name: '商贩', building: 'array', produces: { stone: 0.06 } },
}
export const JOB_ORDER: JobId[] = ['farmer', 'woodcutter', 'miner', 'gatherer']

export const CLASSES: Record<ClassId, ClassDef> = {
  sword: {
    id: 'sword', name: '猛将', row: 'front', desc: '马快刀沉，专取一人。',
    base: { hp: 70, atk: 14, def: 4, spd: 12 }, growth: { hp: 10, atk: 3, def: 1, spd: 0.3 },
    skill: { name: '突阵', kind: 'strike', power: 2.2, cooldown: 3, desc: '对一名敌人造成 220% 伤害。' },
    cost: { stone: 15, grain: 30 },
  },
  body: {
    id: 'body', name: '盾将', row: 'front', desc: '披重甲持大盾，替人挨打。',
    base: { hp: 120, atk: 8, def: 8, spd: 8 }, growth: { hp: 18, atk: 1.5, def: 2, spd: 0.2 },
    skill: { name: '铁壁', kind: 'guard', power: 0.5, cooldown: 4, desc: '吸引全部敌人的攻击，自身减伤 50%，持续两次行动。' },
    cost: { stone: 15, grain: 40 },
  },
  talisman: {
    id: 'talisman', name: '谋士', row: 'back', desc: '一把火，烧一片。',
    base: { hp: 55, atk: 12, def: 2, spd: 9 }, growth: { hp: 7, atk: 2.8, def: 0.5, spd: 0.2 },
    skill: { name: '火计', kind: 'aoe', power: 1.1, cooldown: 3, desc: '对全体敌人造成 110% 伤害。' },
    cost: { stone: 25, grain: 30 },
  },
  pill: {
    id: 'pill', name: '医者', row: 'back', desc: '救人的本事比杀人大。',
    base: { hp: 60, atk: 9, def: 3, spd: 10 }, growth: { hp: 8, atk: 2, def: 0.7, spd: 0.2 },
    skill: { name: '金创药', kind: 'heal', power: 2.4, cooldown: 2, desc: '为伤势最重的同伴恢复 240% 攻击力的生命。' },
    cost: { stone: 25, grain: 30 },
  },
}
export const CLASS_ORDER: ClassId[] = ['sword', 'body', 'talisman', 'pill']

export const HERO_NAMES = ['石敢', '陈九', '柳七', '牛二', '半夏', '沈默', '老周', '小满', '裴青', '冯河', '阿福', '闻山']

export const ITEMS: Record<string, ItemDef> = {
  ironSword: { id: 'ironSword', name: '环首刀', slot: 'weapon', bonus: { atk: 5 }, cost: { iron: 20, wood: 10 } },
  darkSword: { id: 'darkSword', name: '百炼刀', slot: 'weapon', bonus: { atk: 11 }, cost: { iron: 50, core: 3 } },
  demonBlade: { id: 'demonBlade', name: '斩马刀', slot: 'weapon', bonus: { atk: 18, spd: 1 }, cost: { iron: 80, core: 10 }, realm: 1 },
  vineArmor: { id: 'vineArmor', name: '皮甲', slot: 'armor', bonus: { hp: 25, def: 2 }, cost: { wood: 40, iron: 10 } },
  darkArmor: { id: 'darkArmor', name: '札甲', slot: 'armor', bonus: { hp: 55, def: 5 }, cost: { iron: 60, core: 3 } },
  scaleArmor: { id: 'scaleArmor', name: '筒袖铠', slot: 'armor', bonus: { hp: 100, def: 9 }, cost: { iron: 90, core: 10 }, realm: 1 },
}
export const ITEM_ORDER = ['ironSword', 'darkSword', 'demonBlade', 'vineArmor', 'darkArmor', 'scaleArmor']

export const MONSTERS: Record<string, MonsterDef> = {
  rat: { id: 'rat', name: '流寇', stats: { hp: 35, atk: 9, def: 1, spd: 11 }, exp: 8, loot: { grain: 4 } },
  wolf: { id: 'wolf', name: '山贼', stats: { hp: 60, atk: 13, def: 3, spd: 12 }, exp: 14, loot: { core: 1 } },
  puppet: { id: 'puppet', name: '西凉铁甲', stats: { hp: 110, atk: 12, def: 8, spd: 6 }, exp: 14, loot: { iron: 8 } },
  ghost: { id: 'ghost', name: '西凉弓手', stats: { hp: 70, atk: 20, def: 2, spd: 13 }, exp: 18, loot: { stone: 4, core: 1 } },
  cultist: {
    id: 'cultist', name: '随军巫祝', stats: { hp: 95, atk: 18, def: 5, spd: 10 }, exp: 24, loot: { stone: 6, core: 1 },
    skill: { name: '祝祷', kind: 'heal', power: 1.5, cooldown: 3, desc: '' },
  },
  guardian: {
    id: 'guardian', name: '黄巾渠帅', stats: { hp: 700, atk: 36, def: 8, spd: 8 }, exp: 60, loot: { core: 4, stone: 15 },
    skill: { name: '妖言惑众', kind: 'aoe', power: 0.8, cooldown: 3, desc: '' },
  },
  envoy: {
    id: 'envoy', name: '华雄', stats: { hp: 1800, atk: 60, def: 12, spd: 11 }, exp: 200, loot: { core: 12, stone: 40 },
    skill: { name: '横扫', kind: 'aoe', power: 0.9, cooldown: 3, desc: '' },
  },
  husk: { id: 'husk', name: '袁军步卒', stats: { hp: 240, atk: 62, def: 8, spd: 13 }, exp: 40, loot: { core: 1, stone: 6 } },
  warden: {
    id: 'warden', name: '大戟士', stats: { hp: 520, atk: 50, def: 20, spd: 7 }, exp: 55, loot: { iron: 15, core: 1 },
    skill: { name: '戟刺', kind: 'strike', power: 1.8, cooldown: 3, desc: '' },
  },
  acolyte: {
    id: 'acolyte', name: '鼓吏', stats: { hp: 200, atk: 40, def: 6, spd: 11 }, exp: 45, loot: { stone: 10 },
    skill: { name: '擂鼓', kind: 'heal', power: 2.5, cooldown: 2, desc: '' },
  },
  keeper: {
    id: 'keeper', name: '颜良', stats: { hp: 4500, atk: 95, def: 22, spd: 12 }, exp: 600, loot: { core: 30, stone: 100 },
    skill: { name: '万军辟易', kind: 'aoe', power: 0.85, cooldown: 3, desc: '' },
  },
}

export const MAPS: Record<string, MapDef> = {
  backhill: {
    id: 'backhill', name: '颍川道',
    desc: '黄巾虽败，余党还盘踞在寨外的官道上。',
    grid: [
      '#########',
      '#S..a#c.#',
      '#.##.#.##',
      '#.#..b..#',
      '#a#.###.#',
      '#.h.#c.b#',
      '###.#.###',
      '#c.b..dG#',
      '#########',
    ],
    legend: {
      a: ['rat', 'rat'],
      b: ['wolf', 'rat'],
      d: ['wolf', 'wolf'],
      G: ['guardian'],
    },
    boss: 'G',
    chest: { stone: 8, iron: 10 },
    clearText: '渠帅倒了，黄巾余党一哄而散。官道通了，商旅重新敢走这条路，也把你这座坞堡的名字带了出去。',
  },
  valley: {
    id: 'valley', name: '汜水关',
    desc: '十八路诸侯讨董，关前缺的是肯卖命的人。',
    requires: 'backhill',
    grid: [
      '#############',
      '#S.a..#c..b.#',
      '#.###.#.###.#',
      '#.#c..a...#.#',
      '#.#.#####.#h#',
      '#b..#c.e#...#',
      '###.#.#.#.###',
      '#h..b.#.d..c#',
      '#.#####.###.#',
      '#..d..e..f.E#',
      '#############',
    ],
    legend: {
      a: ['wolf', 'wolf', 'rat'],
      b: ['puppet', 'ghost'],
      d: ['ghost', 'ghost', 'puppet'],
      f: ['cultist', 'cultist', 'puppet'],
      E: ['envoy', 'cultist'],
    },
    boss: 'E',
    chest: { stone: 15, iron: 20, core: 1 },
    clearText: '华雄的大旗倒在关前。诸侯们在帐里争功，没人记得是哪一支杂兵先登的关墙。只有一个红脸的马弓手，过来敬了你一碗酒。',
  },
  altar: {
    id: 'altar', name: '白马',
    desc: '河北大军南下。曹公的檄文送到了寨里。',
    requires: 'valley',
    grid: [
      '###############',
      '#S..a.#..c#..h#',
      '#.###.#.###.#.#',
      '#...#.b...a.#.#',
      '###.#####.###.#',
      '#c..d..e#..b..#',
      '#.#####.#.###.#',
      '#h#c..f...#c.d#',
      '#.#.#########.#',
      '#.b.#e.g..f..K#',
      '###############',
    ],
    legend: {
      a: ['husk', 'husk', 'acolyte'],
      b: ['warden', 'husk', 'acolyte'],
      d: ['warden', 'warden', 'husk'],
      f: ['husk', 'husk', 'husk', 'acolyte'],
      g: ['warden', 'warden', 'acolyte', 'acolyte'],
      K: ['keeper', 'warden', 'acolyte'],
    },
    boss: 'K',
    chest: { stone: 30, iron: 30, core: 2 },
    clearText: '河北军退了。曹公的使者带来印绶，许你一个将军号。你把印绶放在案上，看了一夜。',
  },
}
export const MAP_ORDER = ['backhill', 'valley', 'altar']

/** 奇遇事件的文案池（纯氛围，随机抽取） */
export const EVENT_TEXTS = [
  '路边一具尸首，怀里揣着半封家书：“儿在军中一切安好，勿念。”',
  '烧塌的驿站墙上，有人用炭写着：苍天已死。下面另一种笔迹添了一句：黄天也没来。',
  '一面倒在泥里的旗，认不出是哪一家的。这几年换过的旗太多了。',
  '田埂上插着一把生锈的锄头，地里长的全是野草。',
]
