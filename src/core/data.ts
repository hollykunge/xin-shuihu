// 全部配置表。调数值只改这个文件，不动引擎代码。
import type {
  BondDef,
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
  SpecId,
  TraitDef,
} from './types'
import type { Season } from './calendar'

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
  /** 每个境界可升的层数 */
  levelsPerRealm: 5,
  /** 每高一个境界，基础属性与技能威力的加成 */
  realmStatBonus: 0.15,
  realmSkillBonus: 0.2,
  /** 每开一只箱子，有这么大机会翻出一件宝物 */
  chestRelic: 0.06,
  /** 头目的那件宝物已经到手之后，再打赢他，有这么大机会得到这里别的宝物 */
  bossRelic: 0.3,
  /** 留守的好汉听战报也长见识：等级比出战的人低时，分到出战者每人历练的这个比例 */
  benchExpShare: 0.5,
}

/** 名位：聚义厅里的交椅。每个名位有等级上限，积够战功才能升座 */
export const REALMS = ['小头领', '头领', '大头领']
/** 升座到下一名位的花费，下标为当前名位 */
export const BREAKTHROUGH_COST: Res[] = [
  { core: 6, stone: 40 },
  { core: 14, stone: 100 },
]

/** 名望：山寨在江湖上的名气。好汉的声望、关寨、酒店和打下的地方合起来算 */
export const FAME = {
  /** 火并夺寨之后的底子 */
  seized: 5,
  /** 每打通一张图添的名望 */
  map: { altar: 10, valley: 15, backhill: 20 } as Record<string, number>,
  /** 打下一处添的民心：祝家庄每家留了一石米，高唐州放了死牢里的人，青州开了仓 */
  goodwill: { altar: 3, valley: 2, backhill: 2 } as Record<string, number>,
  /** 每位好汉把自己声望的几分之一带给山寨 */
  heroShare: 1 / 8,
  /** 名望每高 100，流民来得快一倍 */
  arrivalPer100: 1,
  /** 好汉闻名来投：头一位在聚义厅建成后这么多秒来，之后每位的间隔（名望越高越快） */
  firstHeroSeconds: 180,
  heroSeconds: 360,
  /** 名望每高 40，来投的间隔缩短一倍 */
  heroPer40: 1,
  /** 每打退一回官兵添的名望，和最多添到多少 */
  repel: 2,
  repelMax: 20,
}

/** 风声与官兵剿寨（规则在 raid.ts） */
export const HEAT = {
  /** 三档：过了就分别招来县里的土兵、州府团练、朝廷大军 */
  steps: [30, 60, 90] as const,
  /** 每秒平息多少：一分钟落 1 */
  decay: 1 / 60,
  /** 风声刚到头一档时，官府点齐兵马要多少秒；风声越紧越快 */
  muster: 480,
  /** 从响箭报信到杀到山门的秒数；东西北三家酒店每家、神行驿再各添一些 */
  warn: 120,
  warnPerInn: 30,
  warnRelay: 60,
  /** 打下州府、庄子时走漏的风声 */
  map: { altar: 10, valley: 30, backhill: 20 } as Record<string, number>,
  /** 出征路上和官军动手 */
  patrol: 8,
  /** 缉捕使臣：给钱压下去多少，不给涨多少 */
  tribute: 15,
  refuse: 5,
  /** 打点前两路官兵的钱帛（再乘打下的地方数加一），和因此落下去的风声 */
  /** 有名有姓的那几路官兵不看风声也会来：点兵的快慢至少照这个风声算 */
  campaign: 40,
  bribe: [20, 50],
  bribeDrop: 10,
  /** 打赢、打输之后落下去的风声 */
  winDrop: 35,
  loseDrop: 30,
  /** 每座关、寨给守寨的人添的攻防 */
  fortBonus: 0.04,
  /** 打输了各样钱粮丢几成；每座关、寨少丢一点，最少丢这么多 */
  loss: [0.2, 0.3, 0.4],
  lossPerFort: 0.02,
  lossMin: 0.1,
  /** 民心：打退官兵，乡里扬眉吐气；官兵上了山，连着山下的村子一起遭殃 */
  repelGoodwill: 2,
  sackedGoodwill: 3,
}

/** 来剿寨的三路官兵 */
export const RAID_TIERS: Record<1 | 2 | 3, { name: string; text: string }> = {
  1: { name: '县里的土兵', text: '县尉点了一队土兵，借了几条渔船，慢慢往水泊里来。领头的不住回头看，像是等着有人叫他回去。' },
  2: { name: '州府团练', text: '济州府动了真格。领兵的骑在马上，后头的队伍拉出半里地，刀枪都是新磨的。沿路的渔户把船藏进了芦苇里。' },
  3: { name: '朝廷大军', text: '东京点了将。旌旗从官道一直排到水边，鼓声隔着水泊都听得见。山上的孩子们不闹了，都抬头看着你。' },
}

/** 剿寨的阵容：先按打下了几处地方（0~3），再按哪一路（土兵、团练、大军） */
export const RAID_FORCE: string[][][] = [
  [['militia', 'militia', 'militia'], ['puppet', 'puppet', 'militia', 'ghost'], ['drill', 'puppet', 'puppet', 'ghost']],
  [['puppet', 'puppet', 'ghost'], ['drill', 'puppet', 'ghost', 'ghost'], ['drill', 'drill', 'puppet', 'ghost', 'ghost']],
  [['garrison', 'garrison', 'archer'], ['garrison', 'garrison', 'archer', 'archer'], ['marshal', 'garrison', 'archer']],
  [['garrison', 'garrison', 'archer', 'archer'], ['garrison', 'garrison', 'garrison', 'garrison', 'archer', 'archer'], ['marshal', 'garrison', 'garrison', 'archer', 'archer']],
]

const B = (id: BuildingId, name: string, group: BuildingDef['group'], desc: string, cost: Res, more: Partial<BuildingDef> = {}): BuildingDef =>
  ({ id, name, group, desc, cost, costScale: 1, max: 1, ...more })

export const BUILDINGS: Record<BuildingId, BuildingDef> = {
  // ---- 山寨 ----
  hut: B('hut', '草房', 'core', '容纳两名流民。', { wood: 8 }, { costScale: 1.35, max: 12 }),
  field: B('field', '山田', 'core', '后山坡上开荒，流民可在此耕种粮草。', { wood: 12 }, { requires: 'hut' }),
  lumber: B('lumber', '伐木场', 'core', '流民可在此砍伐木材。', { wood: 15 }, { requires: 'hut' }),
  mine: B('mine', '铁矿', 'core', '流民可在此开采生铁。', { wood: 40, grain: 20 }, { requires: 'lumber' }),
  kitchen: B('kitchen', '伙房', 'core', '把粮草制成出征用的干粮。', { wood: 30, grain: 20 }, { requires: 'field', fame: 1 }),
  hall: B('hall', '聚义厅', 'core', '招纳好汉，组建队伍。厅立起来，江湖上才知道这里有个山寨。', { wood: 60, stone: 10 }, { requires: 'array', fame: 10 }),
  gate: B('gate', '山门', 'core', '修好山门与渡船，方可下山征战。', { wood: 80, iron: 20, stone: 10 }, { requires: 'hall', fame: 5 }),

  // ---- 六关八寨 ----
  pass: B('pass', '关隘', 'pass', '上山的路上筑一道关，由步军头领把守。每座关：名望 +4，好汉名额 +1。第几座关就要有几位步军头领。',
    { wood: 60, iron: 20, stone: 15 }, { requires: 'gate', spec: 'infantry', max: 6, costScale: 1.25, fame: 4,
      names: ['山前第一关', '山前第二关', '山前第三关', '东山关', '西山关', '北山关'] }),
  stockade: B('stockade', '旱寨', 'stockade', '山上屯驻马步军的大寨，由马军头领统领。每座寨：名望 +4，好汉名额 +3。第几座寨就要有几位马军头领。',
    { wood: 100, iron: 40, stone: 30 }, { requires: 'pass', spec: 'cavalry', max: 4, costScale: 1.3, fame: 4,
      names: ['正东旱寨', '正西旱寨', '正南旱寨', '正北旱寨'] }),
  naval: B('naval', '水寨', 'stockade', '水边扎下的水寨，水军头领带人驾船巡湖、打鱼。每座水寨：名望 +3，好汉名额 +2；可派流民做渔户，水寨越多渔获越多。第几座水寨就要有几位水军头领。',
    { wood: 90, iron: 20, stone: 20 }, { requires: 'shipyard', spec: 'navy', max: 4, costScale: 1.3, fame: 3,
      names: ['东南水寨', '西南水寨', '东北水寨', '西北水寨'] }),

  // ---- 四店：打听声息，邀接来宾 ----
  array: B('array', '山下酒店', 'inn', '南山酒店。开在水泊对岸，流民在此卖酒，换回钱帛；有落难的好汉，响箭一放就派船去接。', { wood: 50, iron: 15 }, { requires: 'mine', fame: 4 }),
  innE: B('innE', '东山酒店', 'inn', '东山路口的酒店，打听声息、邀接来宾。酒保赚的钱帛 +20%，名望 +3。要有一位会开店的好汉。',
    { wood: 50, iron: 10, stone: 15 }, { requires: 'array', spec: 'inn', specCount: 1, fame: 3 }),
  innW: B('innW', '西山酒店', 'inn', '西山岔路上的酒店。酒保赚的钱帛 +20%，名望 +3。要有两位会开店的好汉。',
    { wood: 50, iron: 10, stone: 15 }, { requires: 'array', spec: 'inn', specCount: 2, fame: 3 }),
  innN: B('innN', '北山酒店', 'inn', '北山水边的酒店。酒保赚的钱帛 +20%，名望 +3。要有三位会开店的好汉。',
    { wood: 50, iron: 10, stone: 15 }, { requires: 'array', spec: 'inn', specCount: 3, fame: 3 }),

  // ---- 中军：军机、钱粮、护卫、神行、哨探 ----
  council: B('council', '军机房', 'command', '掌管机密、参赞军务。出征时好汉技能威力 +15%。', { wood: 50, stone: 30 }, { requires: 'hall', spec: 'strategy' }),
  granary: B('granary', '钱粮库', 'command', '掌管钱粮。农夫的粮草产出 +20%。', { wood: 60, grain: 30 }, { requires: 'field', spec: 'treasury' }),
  guardpost: B('guardpost', '中军帐', 'command', '守护中军。出征时后排好汉防御 +40%。', { wood: 60, iron: 20, stone: 20 }, { requires: 'hall', spec: 'guard' }),
  relay: B('relay', '神行驿', 'command', '总探声息。出征时看得更远：迷雾多揭开一圈。', { wood: 40, grain: 30, stone: 20 }, { requires: 'gate', spec: 'runner' }),
  scouts: B('scouts', '探子房', 'command', '走报机密、打探军情。出征时探得出前头的敌人有几成把握打赢；开箱、奇遇的收获 +50%。', { wood: 50, stone: 20 }, { requires: 'gate', spec: 'scout' }),

  // ---- 掌管监造诸事 ----
  scribe: B('scribe', '文书房', 'works', '行文走檄、调兵遣将。檄文传遍江湖，名望 +20%。', { wood: 30, stone: 15 }, { requires: 'hall', spec: 'writ' }),
  court: B('court', '军政司', 'works', '定功赏罚。赏罚分明，好汉历练 +20%。', { wood: 40, stone: 20 }, { requires: 'hall', spec: 'law' }),
  ledger: B('ledger', '账房', 'works', '考算钱粮支出纳入。酒保赚的钱帛 +30%。', { wood: 30, stone: 20 }, { requires: 'array', spec: 'account' }),
  shipyard: B('shipyard', '船坞', 'works', '监造战船。有了船坞才能扎水寨。', { wood: 80, iron: 20 }, { requires: 'lumber', spec: 'ship' }),
  seal: B('seal', '印信房', 'works', '专造兵符印信。路引文书来得方便，请好汉上山的花费 −25%。', { wood: 30, iron: 10, stone: 15 }, { requires: 'hall', spec: 'seal' }),
  tailor: B('tailor', '袍袄坊', 'works', '专造旌旗袍袄。出征时好汉防御 +15%。', { wood: 40, grain: 20, stone: 10 }, { requires: 'hut', spec: 'tailor' }),
  stable: B('stable', '马院', 'works', '专治马匹，养起战马。出征时好汉身手 +10%。', { wood: 60, grain: 40 }, { requires: 'hall', spec: 'horse' }),
  clinic: B('clinic', '药局', 'works', '专治内外科诸病。出征每打赢一仗，活着的好汉各回一成半生命。', { wood: 40, grain: 40, stone: 20 }, { requires: 'hall', spec: 'medic' }),
  forge: B('forge', '铁匠铺', 'works', '打造兵刃与护甲。有专精军器的好汉在寨里，打造用铁少两成，还能打钩镰枪。', { wood: 50, iron: 30 }, { requires: 'mine', fame: 2 }),
  firearm: B('firearm', '火器营', 'works', '专造大小号炮。出征时每场仗开打前先放一轮炮，敌人各掉一成生命（最多 150）。', { wood: 40, iron: 80, stone: 30 }, { requires: 'forge', spec: 'cannon' }),
  works: B('works', '营造司', 'works', '起造修缉房舍。往后建造一切房屋花费 −20%。', { wood: 60 }, { requires: 'lumber', spec: 'build' }),
  butcher: B('butcher', '宰牲房', 'works', '屠宰牛马猪羊。伙房做一份干粮少用 1 份粮草。', { wood: 40, grain: 20 }, { requires: 'kitchen', spec: 'butcher' }),
  feast: B('feast', '筵宴厅', 'works', '排设筵宴、款待来宾。好汉闻名来投快五成，名望 +5。', { wood: 60, grain: 60, stone: 20 }, { requires: 'hall', spec: 'feast', fame: 5 }),
  brewery: B('brewery', '酒坊', 'works', '监造供应一切酒醋。山下的酒出了名，酒保赚的钱帛 +40%。', { wood: 40, grain: 50 }, { requires: 'array', spec: 'brew' }),
  masonry: B('masonry', '石作场', 'works', '监筑一应城垣。筑关、扎寨的花费 −30%。', { wood: 40, iron: 20 }, { requires: 'mine', spec: 'wall' }),
  banner: B('banner', '帅旗台', 'works', '专一把捧帅字旗。帅旗所在，士气高涨：出征时攻击 +8%，名望 +3。', { wood: 50, iron: 10, stone: 20 }, { requires: 'hall', spec: 'banner', fame: 3 }),
}
/**
 * 经营的底子：四季的起落、房屋的养护、好汉的月例、扩建、民心。
 * 粮草养人（冬天多吃），木材修房（冬天还要烧柴），钱帛发月例：每样东西都有去处，攒不成一座死山。
 */
export const ESTATE = {
  /** 四季：各工种的产出乘多少；eat 是人吃粮乘多少，arrival 是流民来得快慢 */
  season: {
    spring: { farmer: 1, fisher: 1, woodcutter: 1, miner: 1, gatherer: 1.1, eat: 1, arrival: 1.2 },
    summer: { farmer: 1.2, fisher: 1.2, woodcutter: 1, miner: 1, gatherer: 1, eat: 1, arrival: 1 },
    autumn: { farmer: 1.3, fisher: 1, woodcutter: 1, miner: 1, gatherer: 1.1, eat: 1, arrival: 1 },
    winter: { farmer: 0.3, fisher: 0.4, woodcutter: 0.8, miner: 1, gatherer: 0.7, eat: 1.2, arrival: 1.5 },
  } satisfies Record<Season, Record<JobId | 'eat' | 'arrival', number>>,
  /** 冬天每口人每秒烧多少柴 */
  firewood: 0.005,
  /** 养护：每座房屋每天要修缮的木材，是它造价（各样加起来）的这么多；扩建过的再乘等级 */
  upkeep: 0.05,
  /** 木材不够修缮，房屋失修，各工种产出打这个折 */
  decay: 0.75,
  /** 月例：每位好汉每月的钱帛 = base + 江湖声望 × perFame，名位每高一级多 perRealm 倍 */
  wage: { base: 10, perFame: 0.5, perRealm: 0.5 },
  /** 欠饷时，山上每位好汉的人心每秒落多少 */
  unpaid: 1 / 120,
  /** 流民挨饿时，民心每秒落多少 */
  hunger: 1 / 120,
  /** 扩建一级比上一级贵多少倍 */
  growth: 1.7,
  /** 民心：开局的数；每一点让流民来得快多少（30 时不快不慢）；每一点让官兵来时多几秒预警（村镇报信） */
  goodwill: { start: 30, arrival: 0.01, warn: 0.6 },
}

/** 能扩建的房屋：扩建一级的本钱（再往上每级乘 ESTATE.growth），和每级多出来的好处 */
export const UPGRADES: Partial<Record<BuildingId, { cost: Res; desc: string }>> = {
  hut: { cost: { wood: 120, stone: 10 }, desc: '每间草房多住一人' },
  field: { cost: { wood: 60, grain: 40 }, desc: '农夫产出 +25%' },
  lumber: { cost: { wood: 80, iron: 10 }, desc: '樵夫产出 +25%' },
  mine: { cost: { wood: 100, grain: 30, iron: 20 }, desc: '矿工产出 +25%' },
  array: { cost: { wood: 100, iron: 20, stone: 20 }, desc: '酒保产出 +25%' },
  naval: { cost: { wood: 150, iron: 30, stone: 30 }, desc: '渔户产出 +25%' },
  hall: { cost: { wood: 200, stone: 60 }, desc: '好汉名额 +2' },
}
/** 扩建一级，产出多几成 */
export const UPGRADE_BOOST = 0.25

export const BUILDING_ORDER: BuildingId[] = [
  'hut', 'field', 'lumber', 'kitchen', 'mine', 'array', 'forge', 'hall', 'gate',
  'pass', 'stockade', 'naval',
  'innE', 'innW', 'innN',
  'council', 'granary', 'guardpost', 'relay', 'scouts',
  'scribe', 'court', 'ledger', 'shipyard', 'seal', 'tailor', 'stable', 'clinic', 'firearm', 'works', 'butcher', 'feast', 'brewery', 'masonry', 'banner',
]

/** 专精：名字取自第七十一回的职司 */
export const SPECS: Record<SpecId, { name: string; post: string }> = {
  cavalry: { name: '马军', post: '马军五虎将、八骠骑' },
  infantry: { name: '步军', post: '步军头领' },
  navy: { name: '水军', post: '四寨水军头领' },
  strategy: { name: '军师', post: '掌管机密军师' },
  treasury: { name: '钱粮', post: '掌管钱粮头领' },
  inn: { name: '开店', post: '四店打听声息、邀接来宾头领' },
  runner: { name: '神行', post: '总探声息头领' },
  scout: { name: '哨探', post: '走报机密、三军内探事头领' },
  guard: { name: '护卫', post: '守护中军骁将' },
  law: { name: '军政', post: '定功赏罚军政司' },
  writ: { name: '文书', post: '行文走檄调兵遣将' },
  account: { name: '算账', post: '考算钱粮支出纳入' },
  ship: { name: '造船', post: '监督打造战船' },
  seal: { name: '刻印', post: '专造一应兵符印信' },
  tailor: { name: '袍袄', post: '专造一应旌旗袍袄' },
  horse: { name: '医马', post: '专治一应马匹' },
  medic: { name: '医术', post: '专治内外科诸病医士' },
  arms: { name: '军器', post: '监督打造一应军器铁甲' },
  cannon: { name: '火炮', post: '专造一应大小号炮' },
  build: { name: '营造', post: '起造修缉房舍' },
  butcher: { name: '屠宰', post: '屠宰牛马猪羊牲口' },
  feast: { name: '筵宴', post: '排设筵宴' },
  brew: { name: '酿酒', post: '监造供应一切酒醋' },
  wall: { name: '城垣', post: '监筑梁山泊一应城垣' },
  banner: { name: '帅旗', post: '专一把捧帅字旗' },
}

export const JOBS: Record<JobId, JobDef> = {
  woodcutter: { id: 'woodcutter', name: '樵夫', building: 'lumber', produces: { wood: 0.25 } },
  farmer: { id: 'farmer', name: '农夫', building: 'field', produces: { grain: 0.22 } },
  miner: { id: 'miner', name: '矿工', building: 'mine', produces: { iron: 0.1 } },
  gatherer: { id: 'gatherer', name: '酒保', building: 'array', produces: { stone: 0.06 } },
  fisher: { id: 'fisher', name: '渔户', building: 'naval', produces: { grain: 0.2 } },
}
export const JOB_ORDER: JobId[] = ['farmer', 'fisher', 'woodcutter', 'miner', 'gatherer']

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
 * 好汉名册。每位好汉有天生属性、江湖声望和专精（第七十一回排座次后分派的职司）。
 * 山寨名望到了好汉的声望，他才会出现在聚义厅的「闻名而来」里，也可能自己上门投奔。
 * id 同时是立绘的文件名（hr-<id>、cb-<id>）；还没画立绘的好汉，界面用职业立绘代替。
 * 宋江、卢俊义（总兵都头领）不在名册里：寨主就是玩家自己。
 */
const H = (
  id: string, name: string, nick: string, star: string, cls: ClassId, spec: SpecId,
  [hp, str, agi, int, fame]: [number, number, number, number, number], bio: string, female?: boolean,
): HeroDef => ({ id, name, nick, star, cls, spec, attrs: { hp, str, agi, int }, fame, bio, ...(female ? { female } : {}) })

export const HEROES: HeroDef[] = [
  // ---- 马军：五虎将、八骠骑 ----
  H('linchong', '林冲', '豹子头', '天雄星', 'sword', 'cavalry', [80, 90, 82, 66, 80], '东京八十万禁军教头，被高太尉陷害，刺配沧州。一杆丈八蛇矛，枪法天下少有。'),
  H('guansheng', '关胜', '大刀', '天勇星', 'sword', 'cavalry', [86, 92, 70, 72, 85], '汉末关云长的后人，蒲东巡检，一口青龙偃月刀，熟读兵书。'),
  H('qinming', '秦明', '霹雳火', '天猛星', 'body', 'cavalry', [130, 88, 58, 40, 65], '青州兵马统制，性如烈火，使一条狼牙棒。'),
  H('huyanzhuo', '呼延灼', '双鞭', '天威星', 'body', 'cavalry', [135, 85, 58, 55, 75], '开国名将呼延赞之后，汝宁郡都统制，惯使两条水磨八棱钢鞭，摆得好连环马。'),
  H('dongping', '董平', '双枪将', '天立星', 'sword', 'cavalry', [75, 82, 88, 50, 60], '东平府兵马都监，两杆枪使得出神入化，人称"风流双枪将"。'),
  H('huarong', '花荣', '小李广', '天英星', 'sword', 'cavalry', [70, 75, 95, 65, 72], '清风寨武知寨，百步穿杨，箭无虚发。'),
  H('xuning', '徐宁', '金枪手', '天佑星', 'sword', 'cavalry', [72, 78, 80, 60, 55], '东京金枪班教师，家传一副雁翎锁子甲，钩镰枪法独步天下。'),
  H('yangzhi', '杨志', '青面兽', '天暗星', 'sword', 'cavalry', [78, 84, 72, 60, 58], '三代将门之后，押送花石纲翻了船，又丢了生辰纲，一身本事无处使。'),
  H('husanniang', '扈三娘', '一丈青', '地慧星', 'sword', 'scout', [70, 72, 90, 58, 50], '扈家庄的千金，马上一对日月双刀，红锦套索拿人。', true),
  // ---- 步军 ----
  H('luzhishen', '鲁智深', '花和尚', '天孤星', 'body', 'infantry', [150, 95, 55, 40, 72], '倒拔过垂杨柳的胖大和尚，一条水磨禅杖六十二斤。'),
  H('wusong', '武松', '行者', '天伤星', 'sword', 'infantry', [82, 94, 80, 55, 78], '景阳冈上打死过老虎，如今扮作行者避祸。'),
  H('likui', '李逵', '黑旋风', '天杀星', 'body', 'infantry', [140, 92, 65, 20, 60], '江州牢城的小牢子，一对板斧，杀起人来不问是谁。'),
  H('liutang', '刘唐', '赤发鬼', '天异星', 'sword', 'infantry', [78, 80, 70, 40, 40], '鬓边一搭朱砂记，最早给晁天王报信，说有一套富贵可取。'),
  H('yanqing', '燕青', '浪子', '天巧星', 'sword', 'infantry', [66, 68, 96, 82, 62], '卢员外家的小乙哥，相扑天下第一，吹弹唱舞、百般乐艺无有不会。'),
  H('shixiu', '石秀', '拼命三郎', '天慧星', 'sword', 'infantry', [70, 78, 82, 62, 45], '金陵人氏，路见不平便要拼命，在蓟州卖柴为生。'),
  H('yangxiong', '杨雄', '病关索', '天牢星', 'body', 'infantry', [118, 76, 60, 45, 40], '蓟州两院押狱兼行刑刽子，面色微黄，一身好武艺。'),
  H('xiezhen', '解珍', '两头蛇', '天暴星', 'sword', 'infantry', [70, 74, 80, 40, 30], '登州猎户，使一柄浑铁点钢叉，被毛太公赖了一只大虫，下在牢里。'),
  H('xiebao', '解宝', '双尾蝎', '天哭星', 'sword', 'infantry', [72, 76, 78, 38, 30], '解珍的兄弟，也是登州猎户，一身虎皮，腿上刺着飞天夜叉。'),
  H('leiheng', '雷横', '插翅虎', '天退星', 'body', 'infantry', [115, 78, 70, 45, 42], '郓城县步兵都头，膂力过人，跳得两三丈阔的涧。'),
  // ---- 水军 ----
  H('lijun', '李俊', '混江龙', '天寿星', 'sword', 'navy', [75, 80, 78, 70, 55], '庐州人，扬子江上的艄公头领，贩私盐为生，水性极好。'),
  H('zhangshun', '张顺', '浪里白条', '天损星', 'sword', 'navy', [68, 70, 92, 55, 50], '江州卖鱼的牙子，在水底伏得七日七夜，一身白肉。'),
  H('zhangheng', '张横', '船火儿', '天平星', 'body', 'navy', [118, 78, 62, 40, 38], '张顺的哥哥，浔阳江上摆渡，"板刀面"还是"馄饨"，问得客人发抖。'),
  H('ruanxiaoer', '阮小二', '立地太岁', '天剑星', 'body', 'navy', [112, 74, 66, 40, 35], '石碣村打鱼的阮家老大，跟着晁盖劫了生辰纲。'),
  H('ruanxiaowu', '阮小五', '短命二郎', '天罪星', 'sword', 'navy', [70, 74, 76, 38, 35], '阮家老二，鬓边插朵石榴花，胸前刺着青郁郁一个豹子。'),
  H('ruanxiaoqi', '阮小七', '活阎罗', '天败星', 'sword', 'navy', [70, 78, 80, 35, 38], '阮家老三，最爱说"这腔热血，只要卖与识货的"。'),
  // ---- 军师、钱粮 ----
  H('wuyong', '吴用', '智多星', '天机星', 'talisman', 'strategy', [55, 25, 45, 96, 70], '石碣村的教书先生，满腹韬略，智取生辰纲就是他的主意。'),
  H('gongsunsheng', '公孙胜', '入云龙', '天闲星', 'talisman', 'strategy', [58, 35, 60, 94, 75], '蓟州罗真人的弟子，会呼风唤雨、驾雾腾云。'),
  H('zhuwu', '朱武', '神机军师', '地魁星', 'talisman', 'strategy', [56, 30, 55, 88, 35], '少华山的头领，精通阵法，广有谋略。'),
  H('chaijin', '柴进', '小旋风', '天贵星', 'talisman', 'treasury', [62, 50, 55, 70, 88], '后周柴世宗的嫡派子孙，仗义疏财，江湖上落难的好汉都投他庄上。'),
  H('liying', '李应', '扑天雕', '天富星', 'sword', 'treasury', [72, 72, 70, 65, 50], '李家庄庄主，善使一条浑铁点钢枪，背藏飞刀五口。'),
  // ---- 四店 ----
  H('zhugui', '朱贵', '旱地忽律', '地囚星', 'sword', 'inn', [66, 60, 62, 65, 25], '梁山泊立寨时就在山下开酒店，专一探听往来客商，接引好汉上山。'),
  H('duqian', '杜迁', '摸着天', '地妖星', 'body', 'infantry', [120, 62, 45, 40, 22], '身材长大，最早跟着王伦上梁山落草的弟兄。本事平常，胜在跟得久。'),
  H('songwan', '宋万', '云里金刚', '地魔星', 'body', 'infantry', [125, 64, 42, 38, 22], '和杜迁一般高大，梁山泊的第三把交椅。武艺也只平常。'),
  H('chaogai', '晁盖', '托塔天王', '东溪村保正', 'sword', 'infantry', [110, 88, 62, 60, 85], '郓城县东溪村的保正，独自把青石宝塔从西溪村托过溪来。仗义疏财，专爱结识天下好汉。'),
  H('gudasao', '顾大嫂', '母大虫', '地阴星', 'body', 'inn', [115, 70, 55, 45, 35], '登州城外开酒店，三五十人近她不得。', true),
  H('sunxin', '孙新', '小尉迟', '地数星', 'sword', 'inn', [70, 72, 68, 45, 25], '顾大嫂的丈夫，学得哥哥孙立的鞭枪，和浑家一起开酒店。'),
  H('sunerniang', '孙二娘', '母夜叉', '地壮星', 'sword', 'inn', [68, 62, 70, 55, 40], '十字坡开酒店的老板娘，来历最好别问。', true),
  H('zhangqing', '张青', '菜园子', '地刑星', 'body', 'inn', [108, 66, 55, 50, 25], '孙二娘的丈夫，原在光明寺种菜，后来在十字坡开了酒店。'),
  H('lili', '李立', '催命判官', '地奴星', 'sword', 'inn', [64, 60, 60, 50, 15], '揭阳岭上开酒店，专一做些没本钱的买卖。'),
  // ---- 神行、哨探 ----
  H('daizong', '戴宗', '神行太保', '天速星', 'sword', 'runner', [66, 55, 99, 60, 55], '江州两院押牢节级，腿上拴两个甲马，一日能行八百里。'),
  H('shiqian', '时迁', '鼓上蚤', '地贼星', 'sword', 'scout', [58, 45, 98, 60, 20], '飞檐走壁、偷鸡摸狗的好手，盗得徐宁的雁翎甲。'),
  H('yuehe', '乐和', '铁叫子', '地乐星', 'talisman', 'scout', [56, 35, 70, 75, 25], '登州小牢子，唱得一口好曲，机灵过人。'),
  H('duanjingzhu', '段景住', '金毛犬', '地狗星', 'sword', 'scout', [60, 48, 85, 45, 15], '涿州人，在北地盗马为生，偷过金国王子的照夜玉狮子马。'),
  H('baisheng', '白胜', '白日鼠', '地耗星', 'body', 'scout', [95, 45, 60, 40, 10], '安乐村的闲汉，挑着两桶酒上黄泥冈，蒙汗药就下在酒里。'),
  // ---- 守护中军 ----
  H('lvfang', '吕方', '小温侯', '地佐星', 'sword', 'guard', [70, 74, 74, 50, 25], '潭州人，爱学吕布，使一枝方天画戟，在对影山落草。'),
  H('guosheng', '郭盛', '赛仁贵', '地佑星', 'sword', 'guard', [70, 74, 72, 48, 25], '嘉陵人，也使方天画戟，要来对影山夺吕方的山寨，两人戟上的绒绦缠作一团。'),
  // ---- 掌管监造诸事 ----
  H('xiaorang', '萧让', '圣手书生', '地文星', 'talisman', 'writ', [54, 20, 45, 85, 30], '济州的秀才，会写苏、黄、米、蔡四家字体，模仿谁的笔迹都像。'),
  H('peixuan', '裴宣', '铁面孔目', '地正星', 'talisman', 'law', [58, 45, 45, 82, 35], '京兆府的六案孔目，为人刚直，不肯徇私，被贪官寻事刺配。'),
  H('caifu', '蔡福', '铁臂膊', '地平星', 'body', 'law', [110, 74, 45, 50, 20], '大名府两院押狱兼行刑刽子，一身好力气。'),
  H('jiangjing', '蒋敬', '神算子', '地会星', 'talisman', 'account', [54, 25, 45, 90, 25], '潭州落第举子，精通书算，积万累千，纤毫不差。'),
  H('mengkang', '孟康', '玉幡竿', '地满星', 'body', 'ship', [105, 65, 55, 60, 20], '真定州人，善造大小船只，因不肯给提调官造花石纲的船，杀了官出逃。'),
  H('jindajian', '金大坚', '玉臂匠', '地巧星', 'talisman', 'seal', [54, 25, 50, 80, 25], '济州的刻字匠人，雕得一手好图书玉石印信。'),
  H('houjian', '侯健', '通臂猿', '地遂星', 'talisman', 'tailor', [54, 30, 70, 70, 15], '洪都人，做得第一手裁缝，端的是飞针走线。'),
  H('huangfuduan', '皇甫端', '紫髯伯', '地兽星', 'pill', 'horse', [58, 30, 50, 80, 30], '幽州人，善能相马，知得头口寒暑病症，下药用针，无不痊可。'),
  H('andaoquan', '安道全', '神医', '地灵星', 'pill', 'medic', [58, 20, 40, 85, 55], '建康府的名医，内外科都精，治好过的人数不清。'),
  H('tanglong', '汤隆', '金钱豹子', '地孤星', 'body', 'arms', [115, 75, 50, 60, 25], '延安府知寨之子，打铁出身，祖传会打钩镰枪。'),
  H('lingzhen', '凌振', '轰天雷', '地轴星', 'talisman', 'cannon', [60, 50, 45, 85, 40], '东京甲仗库副使炮手，宋朝天下第一个炮手，能放十四五里远的炮。'),
  H('liyun', '李云', '青眼虎', '地察星', 'body', 'build', [110, 72, 55, 55, 22], '沂水县都头，碧眼黄须，会起造修缉房舍。'),
  H('caozheng', '曹正', '操刀鬼', '地羁星', 'sword', 'butcher', [68, 70, 65, 45, 18], '开封府屠户出身，杀得好牲口，林冲的徒弟。'),
  H('songqing', '宋清', '铁扇子', '地俊星', 'talisman', 'feast', [56, 30, 45, 60, 30], '郓城宋家村人，宋公明的兄弟，在家侍奉老父，最会排设筵席。'),
  H('zhufu', '朱富', '笑面虎', '地藏星', 'body', 'brew', [105, 62, 50, 60, 20], '朱贵的兄弟，沂水县开酒店，会造好酒，脸上常带笑。'),
  H('taozongwang', '陶宗旺', '九尾龟', '地理星', 'body', 'wall', [120, 74, 40, 45, 15], '光州庄户出身，使一把铁锹，修筑城垣是一把好手。'),
  H('yubaosi', '郁保四', '险道神', '地健星', 'body', 'banner', [140, 85, 40, 30, 15], '身长一丈，腰阔数围，凌州人，惯在曾头市一带劫马。'),
]

/**
 * 身上带着案子的好汉：请他上山，官府就听到风声。朝廷的军官反上山来，闹得最大。
 * 不在这里的人没有案底（或者案子没人认真追），上山不走漏风声。why 接在名字后面念得通。
 */
export const WANTED: Record<string, { heat: number; why: string }> = {
  // 朝廷军官
  guansheng: { heat: 35, why: '是蔡太师亲点的将，领着兵来，人却留在了山上' },
  huyanzhuo: { heat: 35, why: '折了官家的连环马，不敢回京' },
  qinming: { heat: 28, why: '是青州统制，官军的将领反上山来' },
  dongping: { heat: 28, why: '杀了东平太守，开城投了梁山' },
  huarong: { heat: 25, why: '反了清风寨，半路劫了囚车' },
  xuning: { heat: 22, why: '是御前的金枪班教师，人不见了，东京满城在找' },
  lingzhen: { heat: 18, why: '是东京甲仗库的炮手，连人带炮都不见了' },
  // 身上有命案、劫案
  linchong: { heat: 20, why: '在草料场杀了高太尉的心腹，太尉府指名要他的人头' },
  wusong: { heat: 20, why: '在孟州杀了张都监满门，官府出三千贯赏钱拿他' },
  wuyong: { heat: 18, why: '是智取生辰纲的主谋，蔡太师限期要人' },
  likui: { heat: 18, why: '板斧底下人命不少，江州城里人人认得他' },
  luzhishen: { heat: 15, why: '打死了镇关西，又坏了高太尉的事' },
  yangzhi: { heat: 15, why: '丢了生辰纲，大名府行文各处拿他' },
  liutang: { heat: 15, why: '劫了生辰纲，鬓边那搭朱砂记写在海捕文书上' },
  gongsunsheng: { heat: 15, why: '劫了生辰纲，画影图形贴到了蓟州' },
  ruanxiaoer: { heat: 10, why: '劫了生辰纲，又在石碣村打翻了官船' },
  ruanxiaowu: { heat: 10, why: '劫了生辰纲，又在石碣村打翻了官船' },
  ruanxiaoqi: { heat: 10, why: '劫了生辰纲，又在石碣村打翻了官船' },
  baisheng: { heat: 8, why: '是黄泥冈上卖酒的那个，刚从济州大牢里跑出来' },
  yangxiong: { heat: 10, why: '在翠屏山犯了人命' },
  shixiu: { heat: 10, why: '在翠屏山犯了人命' },
  leiheng: { heat: 10, why: '一枷打死了知县相好的白秀英' },
  xiezhen: { heat: 10, why: '是从登州大牢里劫出来的' },
  xiebao: { heat: 10, why: '是从登州大牢里劫出来的' },
  gudasao: { heat: 12, why: '领头劫了登州的牢' },
  sunxin: { heat: 10, why: '跟着劫了登州的牢' },
  yuehe: { heat: 6, why: '给劫牢的人开了登州的牢门' },
  chaijin: { heat: 25, why: '是前朝皇族，这样的人上了梁山，官家睡不着觉' },
  daizong: { heat: 10, why: '替梁山送过假书信' },
  xiaorang: { heat: 6, why: '仿过蔡太师的笔迹' },
  jindajian: { heat: 6, why: '刻过蔡太师的假印' },
  yanqing: { heat: 8, why: '一箭一个，射死了两个防送公人' },
  mengkang: { heat: 8, why: '杀了监造花石纲船的提调官' },
  lijun: { heat: 8, why: '贩私盐，盐官追了他好些年' },
  zhangheng: { heat: 6, why: '在浔阳江上做没本钱的买卖' },
  zhuwu: { heat: 8, why: '是少华山的旧头领，华阴县悬着赏' },
  lvfang: { heat: 5, why: '占过对影山' },
  guosheng: { heat: 5, why: '占过对影山' },
  peixuan: { heat: 6, why: '刺配的路上叫人劫了下来' },
  liyun: { heat: 8, why: '是沂水县都头，丢了要犯，索性也反了' },
  zhufu: { heat: 6, why: '用药酒麻翻了沂水县的都头和土兵' },
}

const T = (name: string, kind: TraitDef['kind'], value = 1): TraitDef => ({ name, kind, value })

/**
 * 绝技：名册好汉每人一条，键是好汉 id。无名好汉没有绝技。
 * 数值的意思随种类而定，见 traitDesc；调强弱只改这里的数。
 */
export const TRAITS: Record<string, TraitDef> = {
  // ---- 马军 ----
  linchong: T('蛇矛', 'slayer', 0.3),
  guansheng: T('青龙偃月刀', 'cleave', 0.6),
  qinming: T('狼牙棒', 'stun', 0.3),
  huyanzhuo: T('连环甲', 'tough', 0.25),
  dongping: T('双枪', 'crit', 0.3),
  huarong: T('神射', 'snipe'),
  xuning: T('钩镰枪法', 'pierce', 0.7),
  yangzhi: T('杨家刀法', 'execute', 0.5),
  husanniang: T('红锦套索', 'snare', 130),
  // ---- 步军 ----
  luzhishen: T('水磨禅杖', 'stun', 0.35),
  wusong: T('醉打', 'berserk', 0.8),
  likui: T('杀得性起', 'rampage'),
  liutang: T('朴刀', 'crit', 0.2),
  yanqing: T('相扑', 'dodge', 0.3),
  shixiu: T('舍命', 'laststand'),
  yangxiong: T('行刑刀', 'execute', 0.4),
  xiezhen: T('浑铁钢叉', 'pierce', 0.4),
  xiebao: T('药箭', 'crit', 0.2),
  leiheng: T('跳涧', 'dodge', 0.2),
  // ---- 水军 ----
  lijun: T('水军都统', 'inspire', 0.1),
  zhangshun: T('伏水', 'dodge', 0.3),
  zhangheng: T('板刀面', 'execute', 0.6),
  ruanxiaoer: T('铁骨', 'tough', 0.2),
  ruanxiaowu: T('搏命', 'crit', 0.25),
  ruanxiaoqi: T('一腔热血', 'laststand'),
  // ---- 军师、钱粮 ----
  wuyong: T('智取', 'ambush', 60),
  gongsunsheng: T('五雷正法', 'dispel', 0.5),
  zhuwu: T('阵法', 'bulwark', 0.15),
  chaijin: T('仗义疏财', 'loot', 0.3),
  liying: T('飞刀', 'first'),
  // ---- 四店 ----
  zhugui: T('响箭', 'sight', 1),
  gudasao: T('泼辣', 'tough', 0.2),
  sunxin: T('鞭枪', 'crit', 0.2),
  sunerniang: T('蒙汗药', 'snare', 150),
  zhangqing: T('种菜', 'forage', 0.2),
  lili: T('麻药', 'snare', 120),
  // ---- 神行、哨探 ----
  daizong: T('神行法', 'forage', 0.3),
  shiqian: T('顺手牵羊', 'loot', 0.5),
  yuehe: T('一口好曲', 'inspire', 0.08),
  duanjingzhu: T('盗马', 'haste', 0.08),
  baisheng: T('蒙汗酒', 'snare', 100),
  // ---- 守护中军 ----
  lvfang: T('方天画戟', 'cleave', 0.4),
  guosheng: T('寒戟', 'pierce', 0.35),
  // ---- 掌管监造诸事 ----
  xiaorang: T('假书信', 'ambush', 35),
  peixuan: T('赏罚分明', 'exp', 0.2),
  caifu: T('一刀了账', 'execute', 0.35),
  jiangjing: T('神算', 'loot', 0.25),
  mengkang: T('身长力大', 'tough', 0.15),
  jindajian: T('关防文书', 'loot', 0.15),
  houjian: T('飞针走线', 'bulwark', 0.12),
  huangfuduan: T('相马', 'haste', 0.1),
  andaoquan: T('起死回生', 'revive', 0.4),
  tanglong: T('打甲', 'bulwark', 0.12),
  duqian: T('摸着天', 'tough', 0.08),
  songwan: T('云里金刚', 'bulwark', 0.06),
  chaogai: T('托塔', 'crit', 0.15),
  lingzhen: T('子母炮', 'cannon', 0.8),
  liyun: T('硬功', 'tough', 0.15),
  caozheng: T('宰牲', 'forage', 0.2),
  songqing: T('排筵', 'forage', 0.25),
  zhufu: T('笑里藏药', 'snare', 110),
  taozongwang: T('铁锹', 'tough', 0.2),
  yubaosi: T('帅字旗', 'inspire', 0.1),
}

const pct = (v: number) => `${Math.round(v * 100)}%`

/** 绝技的说明，照种类和数值写出来，改了数值说明跟着变 */
export function traitDesc(t: TraitDef): string {
  const v = t.value
  switch (t.kind) {
    case 'ambush': return `开战时打敌人一个措手不及，敌人全体头一次出手推迟 ${v}%。`
    case 'snare': return `开战时制住一名敌人（头目除外），叫他错过 ${Math.round(v / 10) / 10} 次出手。`
    case 'cannon': return `开战时先打敌人全体一轮，伤害为攻击的 ${pct(v)}。`
    case 'first': return '开战时抢先出手。'
    case 'snipe': return '出手不分前后排，专打伤得最重的敌人。'
    case 'slayer': return `对头目的伤害 +${pct(v)}。`
    case 'berserk': return `自己伤得越重下手越狠，伤害最多 +${pct(v)}。`
    case 'execute': return `对生命不足三成半的敌人，伤害 +${pct(v)}。`
    case 'pierce': return `出手无视敌人 ${pct(v)} 的防御。`
    case 'crit': return `有 ${pct(v)} 的机会打出双倍伤害。`
    case 'stun': return `单打一名敌人时有 ${pct(v)} 的机会把他打懵，让他重新蓄势（对头目机会减半）。`
    case 'cleave': return `普通攻击顺势再砍一名敌人，伤害为攻击的 ${pct(v)}。`
    case 'rampage': return '每杀一个敌人，立刻再出手一次。'
    case 'dodge': return `有 ${pct(v)} 的机会躲开单打自己的攻击。`
    case 'tough': return `受到的伤害 −${pct(v)}。`
    case 'laststand': return '每场仗头一回挨到致命一击，留一口气不倒。'
    case 'revive': return `每场仗救回头一位倒下的同伴，恢复 ${pct(v)} 生命。`
    case 'dispel': return `有他在场，敌人技能的威力 −${pct(v)}。`
    case 'inspire': return `同队好汉攻击 +${pct(v)}。`
    case 'haste': return `同队好汉身手 +${pct(v)}。`
    case 'bulwark': return `同队好汉防御 +${pct(v)}。`
    case 'loot': return `带他出征，战利品和开箱所得 +${pct(v)}（战功除外）。`
    case 'exp': return `带他出征，全队历练 +${pct(v)}。`
    case 'forage': return `带他出征，每走一步有 ${pct(v)} 的机会不吃干粮。`
    case 'sight': return `带他出征，迷雾多揭开 ${v} 圈。`
  }
}

/**
 * 羁绊：书里本来就在一处的好汉，一同出战时各添几分本事。
 * 名单里有 need 位在出战的队伍里就生效，加成只给名单里的人。
 */
export const BONDS: BondDef[] = [
  { id: 'ruan', name: '阮氏三雄', heroes: ['ruanxiaoer', 'ruanxiaowu', 'ruanxiaoqi'], need: 2, bonus: { atk: 0.15, spd: 0.1 }, desc: '石碣村打鱼的三兄弟，一条船上长大。' },
  { id: 'xie', name: '解氏兄弟', heroes: ['xiezhen', 'xiebao'], need: 2, bonus: { atk: 0.15 }, desc: '登州山下的猎户，一同下的牢，一同反的狱。' },
  { id: 'zhang', name: '浔阳江上', heroes: ['zhangheng', 'zhangshun'], need: 2, bonus: { spd: 0.15 }, desc: '张家兄弟，一个摆渡，一个卖鱼，都在水上讨生活。' },
  { id: 'cross', name: '十字坡', heroes: ['sunerniang', 'zhangqing'], need: 2, bonus: { atk: 0.1, def: 0.1 }, desc: '十字坡酒店的两口子，一个下药，一个剥人。' },
  { id: 'dengzhou', name: '登州酒店', heroes: ['gudasao', 'sunxin'], need: 2, bonus: { atk: 0.1, def: 0.1 }, desc: '登州东门外开店的两口子，为救解家兄弟劫了牢。' },
  { id: 'shadow', name: '对影山', heroes: ['lvfang', 'guosheng'], need: 2, bonus: { atk: 0.1, def: 0.15 }, desc: '两枝画戟在对影山斗了十几日，戟上的绒绦缠作一团。' },
  { id: 'erlong', name: '二龙山', heroes: ['luzhishen', 'wusong', 'yangzhi'], need: 2, bonus: { atk: 0.12, def: 0.1 }, desc: '和尚、行者、青面兽，一同在二龙山宝珠寺落草。' },
  { id: 'boar', name: '野猪林', heroes: ['linchong', 'luzhishen'], need: 2, bonus: { def: 0.2 }, desc: '野猪林里一条禅杖飞来，隔开了落向林冲头上的水火棍。' },
  { id: 'birthday', name: '智取生辰纲', heroes: ['wuyong', 'gongsunsheng', 'liutang', 'ruanxiaoer', 'ruanxiaowu', 'ruanxiaoqi', 'baisheng'], need: 3, bonus: { atk: 0.1, spd: 0.1 }, desc: '黄泥冈上七个贩枣子的客人，和一个挑酒的汉子。' },
  { id: 'cuiping', name: '翠屏山', heroes: ['yangxiong', 'shixiu'], need: 2, bonus: { atk: 0.15 }, desc: '蓟州街头结拜的兄弟，翠屏山上一同了断了家事。' },
  { id: 'zhu', name: '朱家兄弟', heroes: ['zhugui', 'zhufu'], need: 2, bonus: { def: 0.15, spd: 0.1 }, desc: '沂水县朱家两兄弟，都是开酒店的。' },
  { id: 'jiangzhou', name: '江州牢城', heroes: ['daizong', 'likui'], need: 2, bonus: { atk: 0.1, spd: 0.1 }, desc: '戴院长手下的小牢子，天不怕地不怕，只听院长的。' },
  { id: 'forgery', name: '圣手玉臂', heroes: ['xiaorang', 'jindajian'], need: 2, bonus: { atk: 0.15 }, desc: '一个写字，一个刻印，合起来能造出蔡太师的家书。' },
  { id: 'cousin', name: '表兄弟', heroes: ['xuning', 'tanglong'], need: 2, bonus: { atk: 0.12, def: 0.1 }, desc: '汤隆是徐宁的姑舅兄弟，知道那副雁翎甲藏在哪根梁上。' },
  { id: 'tigers', name: '五虎将', heroes: ['guansheng', 'linchong', 'qinming', 'huyanzhuo', 'dongping'], need: 3, bonus: { atk: 0.15, spd: 0.05 }, desc: '马军五虎将：大刀、豹子头、霹雳火、双鞭、双枪将。' },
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
  hookSpear: { id: 'hookSpear', name: '钩镰枪', slot: 'weapon', bonus: { atk: 24, spd: 1.5 }, cost: { iron: 110, core: 14 }, realm: 2, spec: 'arms' },
}
export const ITEM_ORDER = ['ironSword', 'darkSword', 'demonBlade', 'hookSpear', 'vineArmor', 'darkArmor', 'scaleArmor']

/** 宝物归了书里的原主，数值加成乘这个倍数 */
export const OWNER_MUL = 1.5

const R = (id: string, name: string, slot: ItemDef['slot'], bonus: ItemDef['bonus'], trait: TraitDef | null, owner: string | null, lore: string): ItemDef =>
  ({ id, name, slot, bonus, cost: {}, named: true, lore, ...(trait ? { trait } : {}), ...(owner ? { owner } : {}) })

/** 有名字的宝物：天下只此一件。在哪里能得到，见各张地图的 treasure */
const RELICS: ItemDef[] = [
  // ---- 祝家庄 ----
  R('tiebang', '栾廷玉铁棒', 'weapon', { atk: 9 }, T('打闷棍', 'stun', 0.1), null, '祝家庄教师的兵器。庄子破了，人不知去向，棒子倒在吊桥边上。'),
  R('baohu', '白虎堂宝刀', 'weapon', { atk: 8 }, T('旧恨', 'slayer', 0.1), 'linchong', '林冲花一千贯买下的刀。高太尉说想看看，他捧着刀，走进了白虎节堂。'),
  R('yushizi', '照夜玉狮子', 'relic', { spd: 1.5 }, null, 'duanjingzhu', '金国王子的坐骑，浑身雪白，没一根杂毛，日行千里。段景住从枪竿岭下偷了它来，半路又叫人夺了去。'),
  R('quehua', '泥金鹊画弓', 'weapon', { atk: 7 }, T('穿云', 'snipe'), 'huarong', '弓身涂金，画着喜鹊。拉开了，后排站的是谁都一样。'),
  R('jixiao', '报晓鸡', 'relic', { spd: 0.5 }, T('早起赶路', 'forage', 0.1), 'shiqian', '祝家庄恨上梁山，是从时迁偷吃了祝家店里一只鸡开始的。这是另一只。没人敢再吃它。'),
  // ---- 高唐州 ----
  R('taie', '太阿宝剑', 'weapon', { atk: 16 }, T('断铁', 'pierce', 0.3), null, '高廉背上那口剑。他作法时往前一指，平地便起黑风。剑本身倒没有什么邪气。'),
  R('tongpai', '聚兽铜牌', 'relic', {}, T('聚兽', 'ambush', 25), null, '高廉拿剑敲三下，阵前就卷出一群怪兽来。后来才知道，那些怪兽都是白纸剪的。'),
  R('danshu', '丹书铁券', 'relic', { hp: 30 }, T('免死', 'laststand'), 'chaijin', '太祖皇帝赐给柴家的免死牌。在高唐州没能救下柴进，在你们这儿，兴许还管一回用。'),
  R('songwen', '松文古定剑', 'weapon', { atk: 13 }, T('镇邪', 'dispel', 0.2), 'gongsunsheng', '剑鞘上的纹路像老松的皮。公孙胜下山云游时，背上背的就是它。'),
  R('yanling', '雁翎锁子甲', 'armor', { hp: 80, def: 8 }, T('赛唐猊', 'tough', 0.1), 'xuning', '徐宁祖传四代的宝贝，又轻又稳，刀箭急不能透。花儿王太尉出三万贯，他没卖。'),
  R('yangdao', '杨家宝刀', 'weapon', { atk: 15 }, T('杀人不见血', 'execute', 0.3), 'yangzhi', '砍铜剁铁，刀口不卷；吹毛得过；杀人刀上没血。杨志落魄时，在天汉州桥插着草标卖过它。'),
  // ---- 青州 ----
  R('tixue', '踢雪乌骓', 'relic', { spd: 2, hp: 60 }, null, 'huyanzhuo', '通体墨黑，四蹄雪白。官家赐给呼延灼，叫他骑着来打梁山。'),
  R('wuyou', '乌油对嵌甲', 'armor', { hp: 130, def: 12 }, null, 'huyanzhuo', '连环马军将领的铠甲，甲片涂着黑漆，一片嵌着一片。'),
  R('lvchen', '走水绿沉枪', 'weapon', { atk: 25 }, T('透甲', 'pierce', 0.2), null, '桃花山小霸王周通使的枪。枪杆漆成墨绿，漆里像有水在走。他人不怎么样，枪是好枪。'),
  R('luopao', '金绣绿罗袍', 'armor', { hp: 110, def: 9 }, null, null, '周通抢亲那晚穿的新郎袍，金线绣得密不透风。桃花村的人看见它，还是要往后退一步。'),
  R('baima', '卷毛大白马', 'relic', { spd: 2.5 }, null, null, '周通的坐骑，高大，毛是卷的。驮过聘礼，没驮回过新娘。'),
  R('jiedao', '雪花戒刀', 'weapon', { atk: 26 }, T('夜鸣', 'crit', 0.15), 'wusong', '一个过路头陀留下的两口戒刀，雪花镔铁打的，半夜里会自己响。都说这刀杀的人多了。'),
  R('jiama', '神行甲马', 'relic', { spd: 1 }, T('赶路', 'forage', 0.15), 'daizong', '拴在腿上的两张纸马。旁人用了脚下发轻，到了戴宗腿上，一日能行八百里。'),
]
for (const r of RELICS) ITEMS[r.id] = r
export const RELIC_ORDER = RELICS.map((r) => r.id)

/** 宝物自带本事的说明：和绝技同一套话，人换成物 */
export function itemTraitDesc(t: TraitDef): string {
  return traitDesc(t).replace('带他出征', '带着它出征').replace('有他在场', '带着它上阵')
}

export const MONSTERS: Record<string, MonsterDef> = {
  rat: { id: 'rat', name: '喽啰', stats: { hp: 35, atk: 9, def: 1, spd: 11 }, exp: 8, loot: { grain: 4 } },
  wolf: { id: 'wolf', name: '强人', stats: { hp: 60, atk: 13, def: 3, spd: 12 }, exp: 14, loot: { core: 1 } },
  puppet: { id: 'puppet', name: '官军甲士', stats: { hp: 110, atk: 12, def: 8, spd: 6 }, exp: 14, loot: { iron: 8 } },
  ghost: { id: 'ghost', name: '官军弓手', row: 'back', stats: { hp: 70, atk: 20, def: 2, spd: 13 }, exp: 18, loot: { stone: 4, core: 1 } },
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
  // 剿寨的官兵：县里的土兵、州里的团练使、朝廷点的大将（规则见 raid.ts）
  militia: { id: 'militia', name: '土兵', stats: { hp: 45, atk: 10, def: 2, spd: 9 }, exp: 10, loot: { grain: 6, stone: 1 } },
  drill: {
    id: 'drill', name: '团练使', stats: { hp: 420, atk: 26, def: 10, spd: 9 }, exp: 60, loot: { core: 3, stone: 15, iron: 10 },
    skill: { name: '督战', kind: 'aoe', power: 0.7, cooldown: 3, desc: '' },
  },
  marshal: {
    id: 'marshal', name: '御前大将', stats: { hp: 1900, atk: 68, def: 20, spd: 11 }, exp: 260, loot: { core: 12, stone: 60, iron: 30 },
    skill: { name: '号令三军', kind: 'aoe', power: 0.8, cooldown: 3, desc: '' },
  },
  // 祝家庄：头一处去处，庄客和挠钩手都不算硬
  husk: { id: 'husk', name: '庄客', stats: { hp: 35, atk: 9, def: 1, spd: 11 }, exp: 8, loot: { grain: 4 } },
  warden: { id: 'warden', name: '挠钩手', stats: { hp: 60, atk: 13, def: 3, spd: 12 }, exp: 14, loot: { core: 1 } },
  keeper: {
    id: 'keeper', name: '栾廷玉', stats: { hp: 700, atk: 36, def: 8, spd: 8 }, exp: 60, loot: { core: 4, stone: 15 },
    skill: { name: '铁棒横扫', kind: 'aoe', power: 0.8, cooldown: 3, desc: '' },
  },
  // 青州：呼延灼借来的兵马，路上碰到的也是禁军
  garrison: { id: 'garrison', name: '禁军甲士', stats: { hp: 460, atk: 50, def: 20, spd: 7 }, exp: 50, loot: { iron: 15, core: 1 } },
  archer: { id: 'archer', name: '禁军弓手', row: 'back', stats: { hp: 220, atk: 60, def: 7, spd: 13 }, exp: 42, loot: { stone: 8, core: 1 } },
  rider: { id: 'rider', name: '青州马军', stats: { hp: 240, atk: 62, def: 8, spd: 13 }, exp: 40, loot: { core: 1, stone: 6 } },
  pikeman: {
    id: 'pikeman', name: '青州步军', stats: { hp: 520, atk: 50, def: 20, spd: 7 }, exp: 55, loot: { iron: 15, core: 1 },
    skill: { name: '长枪', kind: 'strike', power: 1.8, cooldown: 3, desc: '' },
  },
  acolyte: {
    id: 'acolyte', name: '鼓手', row: 'back', stats: { hp: 200, atk: 40, def: 6, spd: 11 }, exp: 45, loot: { stone: 10 },
    skill: { name: '擂鼓', kind: 'heal', power: 2.5, cooldown: 2, desc: '' },
  },
  huyan: {
    id: 'huyan', name: '呼延灼', stats: { hp: 4500, atk: 95, def: 22, spd: 12 }, exp: 600, loot: { core: 30, stone: 100 },
    skill: { name: '双鞭', kind: 'aoe', power: 0.85, cooldown: 3, desc: '' },
  },
  // 有名有姓的几路官兵（见 raid.ts 的 CAMPAIGNS）
  hetao: { id: 'hetao', name: '何涛', stats: { hp: 170, atk: 15, def: 3, spd: 9 }, exp: 30, loot: { stone: 12, grain: 20 } },
  huangan: {
    id: 'huangan', name: '黄安', stats: { hp: 420, atk: 24, def: 8, spd: 9 }, exp: 60, loot: { core: 3, stone: 20, iron: 10 },
    skill: { name: '督战', kind: 'aoe', power: 0.7, cooldown: 3, desc: '' },
  },
  chain: { id: 'chain', name: '连环马军', stats: { hp: 300, atk: 32, def: 12, spd: 9 }, exp: 40, loot: { iron: 15, core: 1 } },
  huyan1: {
    id: 'huyan1', name: '呼延灼', stats: { hp: 1700, atk: 52, def: 15, spd: 11 }, exp: 200, loot: { core: 10, stone: 50, iron: 20 },
    skill: { name: '双鞭', kind: 'aoe', power: 0.8, cooldown: 3, desc: '' },
  },
}

export const MAPS: Record<string, MapDef> = {
  altar: {
    id: 'altar', name: '祝家庄',
    desc: '祝家庄扣下了时迁，扬言要踏平梁山泊，活捉寨主解官请赏。庄前一条盘陀路，进去容易出来难。',
    grid: [
      '#########',
      '#S..a#c.#',
      '#.##.#.##',
      '#.#..b..#',
      '#a#e###.#',
      '#.h.#c.b#',
      '###.#.###',
      '#ceb..dK#',
      '#########',
    ],
    legend: {
      a: ['husk', 'husk'],
      b: ['warden', 'husk'],
      d: ['warden', 'warden'],
      K: ['keeper'],
    },
    boss: 'K',
    chest: { stone: 8, iron: 10 },
    tier: 1,
    treasure: ['tiebang', 'baohu', 'yushizi', 'quehua', 'jixiao'],
    patrol: { easy: ['puppet'], hard: ['puppet', 'ghost'] },
    clearText: '栾廷玉的铁棒落了地。吊桥放了下来，庄客们扔了枪，跪了一地。时迁从后院柴房里放了出来。',
  },
  valley: {
    id: 'valley', name: '高唐州',
    desc: '知府高廉是高太尉的叔伯兄弟，会些妖法。仗义疏财的柴大官人被他关进了死牢。',
    requires: 'altar',
    grid: [
      '#############',
      '#S.a..#c..b.#',
      '#.###.#.###.#',
      '#.#c..a.e.#.#',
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
    tier: 2,
    treasure: ['taie', 'tongpai', 'danshu', 'songwen', 'yanling', 'yangdao'],
    patrol: { easy: ['puppet', 'ghost'], hard: ['puppet', 'ghost', 'ghost'] },
    clearText: '妖风散了，高廉从城头上摔了下来。牢城后院的枯井里吊上来一个人，奄奄一息，正是柴大官人。',
  },
  backhill: {
    id: 'backhill', name: '青州',
    desc: '呼延灼折了连环马，投了青州慕容知府，借兵来打桃花山。桃花山、二龙山、白虎山三处的好汉，等着梁山合兵打城。',
    requires: 'valley',
    grid: [
      '###############',
      '#S..a.#..c#..h#',
      '#.###.#.###.#.#',
      '#.e.#.b...a.#.#',
      '###.#####.###.#',
      '#c..d..e#..b..#',
      '#.#####.#.###.#',
      '#h#c..f...#c.d#',
      '#.#.#########.#',
      '#.b.#e.g..f..K#',
      '###############',
    ],
    legend: {
      a: ['rider', 'rider', 'acolyte'],
      b: ['pikeman', 'rider', 'acolyte'],
      d: ['pikeman', 'pikeman', 'rider'],
      f: ['rider', 'rider', 'rider', 'acolyte'],
      g: ['pikeman', 'pikeman', 'acolyte', 'acolyte'],
      K: ['huyan', 'pikeman', 'acolyte'],
    },
    boss: 'K',
    chest: { stone: 30, iron: 30, core: 2 },
    tier: 4,
    treasure: ['tixue', 'wuyou', 'lvchen', 'luopao', 'baima', 'jiedao', 'jiama'],
    patrol: { easy: ['garrison', 'archer'], hard: ['garrison', 'garrison', 'archer', 'archer'] },
    clearText: '呼延灼连人带马跌进了陷坑。青州城门开了，慕容知府死在城头。三山的人马烧了山寨，都跟着上了梁山。',
  },
}
/** 出征的去处，照原著的先后：三打祝家庄、高唐州、三山聚义打青州 */
export const MAP_ORDER = ['altar', 'valley', 'backhill']

/** 剪径和商路（规则见 waylay.ts） */
export const WAYLAY = {
  /** 劫完一趟，路上要清静这么多秒才有下一拨 */
  rest: 15,
  /** 讲数只收这么多成 */
  tollCut: 0.4,
  /** 商路：讲数成了、放了行涨；劫了客商落 */
  tradeToll: 2,
  tradePass: 1,
  tradeForce: -3,
  tradeTrick: -1,
  tradeMax: 100,
  /** 商路每一点，每秒进账这么多钱帛（买路钱） */
  tradeIncome: 0.002,
  /** 好汉看不惯，一回落这么多人心；看得惯只涨 like，而且涨不过 likeCap：小恩小惠买不来归心 */
  taste: 2,
  like: 1,
  likeCap: 60,
  /** 民心：放过穷人涨多少，抢了穷人落多少 */
  sparePoor: 2,
  robPoor: 3,
}

/** 人心：每位好汉对寨主服不服（0~100），规则见 loyalty.ts */
export const LOYALTY = {
  /** 无名好汉、老存档里的人 */
  plain: 65,
  /** 低于这个数就是「不服」，议事里会提醒 */
  uneasy: 30,
  /** 低于这个数就坐不住了：再不安抚，过 fuse 秒就火并 */
  mutiny: 20,
  fuse: 300,
  /** 名望到了这个数的好汉心气高，闲着就往下落：每 drift 秒落 1 */
  proud: 60,
  drift: 120,
  /** 赏赐一回涨多少、要多少钱帛（再加他名望的一半） */
  gift: 15,
  giftCost: 10,
  /** 一趟出征平安回来，出战的人涨；头一回打下一处、打退官兵，全山都涨 */
  trip: 3,
  conquest: 5,
  repel: 4,
  rank: 10,
  /** 全军覆没出战的人落；没守住山寨、把来投的人送走，全山都落 */
  wipe: 6,
  sacked: 6,
  turnedAway: 5,
  /** 上山时各人的人心；没写的照名望算，名望越大越不服 */
  start: {
    duqian: 90, songwan: 90, zhugui: 85, linchong: 30, chaogai: 40,
    wuyong: 45, gongsunsheng: 45, liutang: 45, ruanxiaoer: 50, ruanxiaowu: 50, ruanxiaoqi: 50, baisheng: 70,
    husanniang: 35, liying: 35, xuning: 30, lingzhen: 45, huyanzhuo: 40, chaijin: 65,
  } as Record<string, number>,
}

/** 主线里有份的好汉：这些人不会「闻名来投」，也花钱请不来，只照回目上山（见 saga.ts） */
export const SAGA_HEROES = new Set([
  'duqian', 'songwan', 'chaogai', 'linchong', 'zhugui', 'wuyong', 'gongsunsheng', 'liutang', 'ruanxiaoer', 'ruanxiaowu', 'ruanxiaoqi', 'baisheng',
  'yangxiong', 'shixiu', 'xiezhen', 'xiebao', 'sunxin', 'gudasao', 'yuehe', 'shiqian', 'husanniang', 'liying',
  'chaijin', 'tanglong', 'xuning', 'lingzhen', 'luzhishen', 'yangzhi', 'wusong', 'huyanzhuo', 'sunerniang', 'zhangqing', 'caozheng',
])
