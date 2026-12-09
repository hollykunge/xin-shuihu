// 全部配置表。调数值只改这个文件，不动引擎代码。
import type {
  BuildingDef,
  BuildingId,
  ClassDef,
  ClassId,
  HeroDef,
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
  /** 好汉名额 */
  maxHeroes: 6,
  partySize: 4,
  /** 断粮后每走一步损失的最大生命比例 */
  starveRatio: 0.12,
  /** 村落（地图上的 h 格）恢复的最大生命比例 */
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

/** 名位：聚义厅里的交椅。每个名位有等级上限，积够战功才能升座 */
export const REALMS = ['小头领', '头领', '大头领']
/** 升座到下一名位的花费，下标为当前名位 */
export const BREAKTHROUGH_COST: Res[] = [
  { core: 6, stone: 40 },
  { core: 14, stone: 100 },
]

export const BUILDINGS: Record<BuildingId, BuildingDef> = {
  hut: { id: 'hut', name: '草房', desc: '容纳两名流民。', cost: { wood: 8 }, costScale: 1.35, max: 12 },
  field: { id: 'field', name: '山田', desc: '后山坡上开荒，流民可在此耕种粮草。', cost: { wood: 12 }, costScale: 1, max: 1, requires: 'hut' },
  lumber: { id: 'lumber', name: '伐木场', desc: '流民可在此砍伐木材。', cost: { wood: 15 }, costScale: 1, max: 1, requires: 'hut' },
  mine: { id: 'mine', name: '铁矿', desc: '流民可在此开采生铁。', cost: { wood: 40, grain: 20 }, costScale: 1, max: 1, requires: 'lumber' },
  array: { id: 'array', name: '山下酒店', desc: '开在水泊对岸，流民在此卖酒，换回钱帛。', cost: { wood: 50, iron: 15 }, costScale: 1, max: 1, requires: 'mine' },
  kitchen: { id: 'kitchen', name: '伙房', desc: '把粮草制成出征用的干粮。', cost: { wood: 30, grain: 20 }, costScale: 1, max: 1, requires: 'field' },
  hall: { id: 'hall', name: '聚义厅', desc: '招纳好汉，组建队伍。', cost: { wood: 60, stone: 10 }, costScale: 1, max: 1, requires: 'array' },
  forge: { id: 'forge', name: '铁匠铺', desc: '打造兵刃与护甲。', cost: { wood: 50, iron: 30 }, costScale: 1, max: 1, requires: 'mine' },
  gate: { id: 'gate', name: '山门', desc: '修好山门与渡船，方可下山征战。', cost: { wood: 80, iron: 20, stone: 10 }, costScale: 1, max: 1, requires: 'hall' },
}
export const BUILDING_ORDER: BuildingId[] = ['hut', 'field', 'lumber', 'kitchen', 'mine', 'array', 'forge', 'hall', 'gate']

export const JOBS: Record<JobId, JobDef> = {
  woodcutter: { id: 'woodcutter', name: '樵夫', building: 'lumber', produces: { wood: 0.25 } },
  farmer: { id: 'farmer', name: '农夫', building: 'field', produces: { grain: 0.22 } },
  miner: { id: 'miner', name: '矿工', building: 'mine', produces: { iron: 0.1 } },
  gatherer: { id: 'gatherer', name: '酒保', building: 'array', produces: { stone: 0.06 } },
}
export const JOB_ORDER: JobId[] = ['farmer', 'woodcutter', 'miner', 'gatherer']

export const CLASSES: Record<ClassId, ClassDef> = {
  sword: {
    id: 'sword', name: '好汉', row: 'front', desc: '一身好武艺，专挑硬的打。',
    base: { hp: 70, atk: 14, def: 4, spd: 12 }, growth: { hp: 10, atk: 3, def: 1, spd: 0.3 },
    skill: { name: '拼命', kind: 'strike', power: 2.2, cooldown: 3, desc: '对一名敌人造成 220% 伤害。' },
    cost: { stone: 15, grain: 30 },
  },
  body: {
    id: 'body', name: '力士', row: 'front', desc: '膀大腰圆，替兄弟挡刀。',
    base: { hp: 120, atk: 8, def: 8, spd: 8 }, growth: { hp: 18, atk: 1.5, def: 2, spd: 0.2 },
    skill: { name: '铁壁', kind: 'guard', power: 0.5, cooldown: 4, desc: '吸引全部敌人的攻击，自身减伤 50%，持续两次行动。' },
    cost: { stone: 15, grain: 40 },
  },
  talisman: {
    id: 'talisman', name: '军师', row: 'back', desc: '一条计策，乱敌一片。',
    base: { hp: 55, atk: 12, def: 2, spd: 9 }, growth: { hp: 7, atk: 2.8, def: 0.5, spd: 0.2 },
    skill: { name: '火计', kind: 'aoe', power: 1.1, cooldown: 3, desc: '对全体敌人造成 110% 伤害。' },
    cost: { stone: 25, grain: 30 },
  },
  pill: {
    id: 'pill', name: '神医', row: 'back', desc: '救人的本事比杀人大。',
    base: { hp: 60, atk: 9, def: 3, spd: 10 }, growth: { hp: 8, atk: 2, def: 0.7, spd: 0.2 },
    skill: { name: '金创药', kind: 'heal', power: 2.4, cooldown: 2, desc: '为伤势最重的同伴恢复 240% 攻击力的生命。' },
    cost: { stone: 25, grain: 30 },
  },
}
export const CLASS_ORDER: ClassId[] = ['sword', 'body', 'talisman', 'pill']

/**
 * 好汉名册。招纳某个职业时，按顺序请来该职业里还没上山的第一位；
 * 名册里没人了，就从 HERO_NAMES 里取一个无名好汉。id 同时是立绘的文件名（hr-<id>、cb-<id>）。
 * 这是过渡做法：路线图第 3 步会换成四种上山方式。
 */
export const HEROES: HeroDef[] = [
  { id: 'linchong', name: '林冲', nick: '豹子头', star: '天雄星', cls: 'sword', bio: '东京八十万禁军教头，被高太尉陷害，刺配沧州。' },
  { id: 'luzhishen', name: '鲁智深', nick: '花和尚', star: '天孤星', cls: 'body', bio: '倒拔过垂杨柳的胖大和尚，一条水磨禅杖六十二斤。' },
  { id: 'andaoquan', name: '安道全', nick: '神医', star: '地灵星', cls: 'pill', bio: '建康府的名医，内外科都精，治好过的人数不清。' },
  { id: 'wuyong', name: '吴用', nick: '智多星', star: '天机星', cls: 'talisman', bio: '石碣村的教书先生，满腹韬略。' },
  { id: 'wusong', name: '武松', nick: '行者', star: '天伤星', cls: 'sword', bio: '景阳冈上打死过老虎，如今扮作行者避祸。' },
  { id: 'gudasao', name: '顾大嫂', nick: '母大虫', star: '地阴星', cls: 'body', bio: '登州城外开酒店，三五十人近她不得。' },
  { id: 'husanniang', name: '扈三娘', nick: '一丈青', star: '地慧星', cls: 'sword', bio: '扈家庄的千金，马上一对日月双刀。' },
  { id: 'sunerniang', name: '孙二娘', nick: '母夜叉', star: '地壮星', cls: 'sword', bio: '十字坡开酒店的老板娘，来历最好别问。' },
]

/** 名册之外的无名好汉 */
export const HERO_NAMES = ['石敢', '陈九', '柳七', '牛二', '半夏', '沈默', '老周', '小满', '裴青', '冯河', '阿福', '闻山']

export const ITEMS: Record<string, ItemDef> = {
  ironSword: { id: 'ironSword', name: '腰刀', slot: 'weapon', bonus: { atk: 5 }, cost: { iron: 20, wood: 10 } },
  darkSword: { id: 'darkSword', name: '镔铁刀', slot: 'weapon', bonus: { atk: 11 }, cost: { iron: 50, core: 3 } },
  demonBlade: { id: 'demonBlade', name: '斩马刀', slot: 'weapon', bonus: { atk: 18, spd: 1 }, cost: { iron: 80, core: 10 }, realm: 1 },
  vineArmor: { id: 'vineArmor', name: '皮甲', slot: 'armor', bonus: { hp: 25, def: 2 }, cost: { wood: 40, iron: 10 } },
  darkArmor: { id: 'darkArmor', name: '札甲', slot: 'armor', bonus: { hp: 55, def: 5 }, cost: { iron: 60, core: 3 } },
  scaleArmor: { id: 'scaleArmor', name: '步人甲', slot: 'armor', bonus: { hp: 100, def: 9 }, cost: { iron: 90, core: 10 }, realm: 1 },
}
export const ITEM_ORDER = ['ironSword', 'darkSword', 'demonBlade', 'vineArmor', 'darkArmor', 'scaleArmor']

export const MONSTERS: Record<string, MonsterDef> = {
  rat: { id: 'rat', name: '喽啰', stats: { hp: 35, atk: 9, def: 1, spd: 11 }, exp: 8, loot: { grain: 4 } },
  wolf: { id: 'wolf', name: '强人', stats: { hp: 60, atk: 13, def: 3, spd: 12 }, exp: 14, loot: { core: 1 } },
  puppet: { id: 'puppet', name: '官军甲士', stats: { hp: 110, atk: 12, def: 8, spd: 6 }, exp: 14, loot: { iron: 8 } },
  ghost: { id: 'ghost', name: '官军弓手', stats: { hp: 70, atk: 20, def: 2, spd: 13 }, exp: 18, loot: { stone: 4, core: 1 } },
  cultist: {
    id: 'cultist', name: '神兵', stats: { hp: 95, atk: 18, def: 5, spd: 10 }, exp: 24, loot: { stone: 6, core: 1 },
    skill: { name: '符水', kind: 'heal', power: 1.5, cooldown: 3, desc: '' },
  },
  guardian: {
    id: 'guardian', name: '小霸王周通', stats: { hp: 700, atk: 36, def: 8, spd: 8 }, exp: 60, loot: { core: 4, stone: 15 },
    skill: { name: '呼哨', kind: 'aoe', power: 0.8, cooldown: 3, desc: '' },
  },
  envoy: {
    id: 'envoy', name: '高廉', stats: { hp: 1800, atk: 60, def: 12, spd: 11 }, exp: 200, loot: { core: 12, stone: 40 },
    skill: { name: '妖风', kind: 'aoe', power: 0.9, cooldown: 3, desc: '' },
  },
  husk: { id: 'husk', name: '庄客', stats: { hp: 240, atk: 62, def: 8, spd: 13 }, exp: 40, loot: { core: 1, stone: 6 } },
  warden: {
    id: 'warden', name: '挠钩手', stats: { hp: 520, atk: 50, def: 20, spd: 7 }, exp: 55, loot: { iron: 15, core: 1 },
    skill: { name: '挠钩', kind: 'strike', power: 1.8, cooldown: 3, desc: '' },
  },
  acolyte: {
    id: 'acolyte', name: '鼓手', stats: { hp: 200, atk: 40, def: 6, spd: 11 }, exp: 45, loot: { stone: 10 },
    skill: { name: '擂鼓', kind: 'heal', power: 2.5, cooldown: 2, desc: '' },
  },
  keeper: {
    id: 'keeper', name: '栾廷玉', stats: { hp: 4500, atk: 95, def: 22, spd: 12 }, exp: 600, loot: { core: 30, stone: 100 },
    skill: { name: '铁棒横扫', kind: 'aoe', power: 0.85, cooldown: 3, desc: '' },
  },
}

export const MAPS: Record<string, MapDef> = {
  backhill: {
    id: 'backhill', name: '桃花山',
    desc: '桃花山上一伙强人，三天两头下山抢粮，前几日又去桃花村抢亲。',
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
    clearText: '小霸王周通被打下马来，跪地讨饶。你没要他的命，只让他把抢来的粮食一车车送回桃花村。这事传了出去，水泊梁山的名字也跟着传了出去。',
  },
  valley: {
    id: 'valley', name: '高唐州',
    desc: '知府高廉是高太尉的叔伯兄弟，会些妖法。仗义疏财的柴大官人被他关进了死牢。',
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
    clearText: '妖风散了，高廉从城头上摔了下来。牢城后院的枯井里吊上来一个人，奄奄一息，正是柴大官人。',
  },
  altar: {
    id: 'altar', name: '祝家庄',
    desc: '祝家庄扬言要踏平梁山泊，活捉寨主解官请赏。庄前一条盘陀路，进去容易出来难。',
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
    clearText: '栾廷玉的铁棒落了地。吊桥放了下来，庄客们扔了枪，跪了一地。',
  },
}
export const MAP_ORDER = ['backhill', 'valley', 'altar']

/** 奇遇事件的文案池（纯氛围，随机抽取） */
export const EVENT_TEXTS = [
  '路边一具尸首，脸上刺着金印，怀里揣着半封家书：“儿在牢城一切安好，勿念。”',
  '破庙墙上，有人用炭写着：花石纲过处，鸡犬不留。',
  '树上贴着海捕文书，画影图形，赏钱一千贯。画得不太像，你看了好一会儿才认出画的是自己。',
  '一片好田长满了野草。乡民说，这地被高太尉家的庄子圈了去，原主人告到州里，再没回来。',
]
