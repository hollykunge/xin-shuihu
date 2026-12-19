// 剪径：寨主手上的营生，替掉了砍柴。每趟下山撞见一拨过路人，四种做法：硬劫、智取、讲数、放行。
// 成不成往碗里掷三颗骰子：每件事有个基数，难的事基数大、容易的事基数小；
// 带队人本事大，基数就往下减。三颗加起来够得上基数就成，不够就不成。事先看得到几成把握。
// 山上的好汉各有脾气，你怎么做他们都看在眼里（人心）。
// 两条经营的路数从这里分出来：劫得狠，一票一票来得快，风声紧、客商绕道；
// 讲数放行，养出「商路」，客商肯走梁山脚下，日日有买路钱进账。
import { addHeat, fame, formatRes, gain, has, heroDef, isAway, joinHero, popCap, say, sway } from './camp'
import { HEROES, WAYLAY } from './data'
import { addGoodwill, deed, note } from './estate'
import { makeRng } from './rng'
import type { GameState, Hero, Res } from './types'

export type Approach = 'force' | 'trick' | 'toll' | 'pass'
export const APPROACHES: Approach[] = ['force', 'trick', 'toll', 'pass']
export const APPROACH_NAME: Record<Approach, string> = { force: '硬劫', trick: '智取', toll: '讲数', pass: '放行' }

export interface Mark {
  id: string
  name: string
  text: string
  loot: Res
  /** 三样难处：硬劫、智取、讲数各要过的数；不写就是这条路走不通 */
  guard: number
  wit?: number
  talk?: number
  /** 硬劫得手涨多少风声 */
  heat: number
  /** 穷苦人：劫他，有人看不惯 */
  poor?: boolean
  /** 官府的人：劫他风声大，有人叫好 */
  official?: boolean
  /** 名望到了这个数才碰得上 */
  fame?: number
  weight: number
}

export const MARKS: Mark[] = [
  { id: 'raft', name: '放木排的客人', text: '水泊边上漂下来一挂木排，排上两个伙计撑篙，一个客人坐在排头吃酒。', loot: { wood: 12 }, guard: 8, wit: 8, talk: 8, heat: 1, weight: 3 },
  { id: 'grain', name: '贩粮的车队', text: '三辆太平车，装的都是麻袋，车把式背后插着哨棒。', loot: { grain: 16 }, guard: 9, wit: 9, talk: 9, heat: 2, weight: 3 },
  { id: 'peddler', name: '挑担的货郎', text: '一个货郎挑着担子，摇着鼓儿，一路走一路张望。担子里是些针线、胭脂。', loot: { stone: 3 }, guard: 4, talk: 5, heat: 0, poor: true, weight: 2 },
  { id: 'refugees', name: '逃荒的一家人', text: '一个汉子推着独轮车，车上坐着老娘，后头跟着媳妇和两个孩子。车上只有半袋粮。', loot: { grain: 3 }, guard: 2, talk: 3, heat: 0, poor: true, weight: 2 },
  { id: 'iron', name: '贩生铁的客人', text: '两头骡子驮着铁料，走得慢。赶骡的客人腰里别着短刀。', loot: { iron: 8, stone: 2 }, guard: 10, wit: 10, talk: 10, heat: 2, fame: 5, weight: 2 },
  { id: 'silk', name: '贩绸缎的客商', text: '一乘小轿，后面四个脚夫挑着箱笼，两个伴当提着朴刀。', loot: { stone: 14 }, guard: 12, wit: 10, talk: 12, heat: 3, fame: 5, weight: 2 },
  { id: 'escort', name: '镖局的镖队', text: '镖旗在前头开路，七八个镖师护着两辆车。领头的远远就抱了抱拳。', loot: { stone: 28, iron: 6 }, guard: 16, wit: 14, talk: 15, heat: 5, fame: 15, weight: 1.5 },
  { id: 'tax', name: '押税银的官差', text: '济州府的公人，十来个土兵押着一辆银车，车上插着官旗。', loot: { stone: 36 }, guard: 15, wit: 13, heat: 12, official: true, fame: 15, weight: 1.2 },
]

/** 杨志：书里他斗过林冲，不肯落草，回东京谋复职去了。这里留不留得住看你 */
const YANGZHI: Mark = {
  id: 'yangzhi', name: '挑担的青面汉子', text: '一条大汉，头戴范阳毡笠，脸上老大一块青记，挑着一担财帛，手里提着朴刀。\n\n这人叫杨志，三代将门之后，丢了花石纲，正要回东京打点，谋个复职。',
  loot: { stone: 20 }, guard: 19, talk: 15, heat: 2, weight: 0,
}

const markOf = (id: string) => (id === 'yangzhi' ? YANGZHI : MARKS.find((m) => m.id === id)!)

/** 好汉的脾气：看得惯什么、看不惯什么。robPoor 劫穷人，sparePoor 放过穷人，robOfficial 劫官府，soft 有油水却不敢硬来 */
type Deed = 'force' | 'trick' | 'toll' | 'robPoor' | 'sparePoor' | 'robOfficial' | 'soft'
const TASTE: Record<string, { like?: Deed[]; hate?: Deed[] }> = {
  duqian: { like: ['toll'] }, songwan: { like: ['toll'] }, zhugui: { like: ['trick'] },
  linchong: { like: ['robOfficial'], hate: ['robPoor'] },
  chaogai: { like: ['sparePoor'], hate: ['robPoor'] },
  wuyong: { like: ['trick'] }, gongsunsheng: { hate: ['robPoor'] },
  liutang: { like: ['force'], hate: ['soft'] },
  ruanxiaoer: { like: ['force'] }, ruanxiaowu: { like: ['force'], hate: ['soft'] }, ruanxiaoqi: { like: ['force', 'robOfficial'], hate: ['soft'] },
  baisheng: { like: ['trick'] }, shiqian: { like: ['trick'] },
  yangxiong: { hate: ['robPoor'] }, shixiu: { like: ['force'], hate: ['robPoor'] },
  husanniang: { hate: ['robPoor'] }, liying: { like: ['toll'], hate: ['robPoor'] }, chaijin: { like: ['toll', 'sparePoor'] },
  luzhishen: { like: ['robOfficial', 'sparePoor'], hate: ['robPoor'] }, wusong: { like: ['robOfficial'], hate: ['robPoor'] },
  yangzhi: { hate: ['robPoor', 'robOfficial'] },
}
const DEED_WHY: Record<Deed, [string, string]> = {
  force: ['痛快', ''], trick: ['这才是手段', ''], toll: ['稳当', ''],
  robPoor: ['', '看不惯劫穷人'], sparePoor: ['敬你放过穷苦人', ''], robOfficial: ['劫的是官府，痛快', '不愿与官府结死仇'], soft: ['', '嫌你不敢动手'],
}

/** 这一回做下的事，在好汉眼里算哪几样 */
function deeds(m: Mark, how: Approach, got: boolean): Deed[] {
  const d: Deed[] = []
  if (how === 'force' || how === 'trick') {
    d.push(how)
    if (m.poor) d.push('robPoor')
    if (m.official && got) d.push('robOfficial')
  } else {
    if (how === 'toll') d.push('toll')
    if (m.poor && how === 'pass') d.push('sparePoor')
    if (!m.poor && m.guard <= 12) d.push('soft')
  }
  return d
}

/** 山上能派的人（人在山上的） */
const onHill = (s: GameState) => s.heroes.filter((h) => !isAway(s, h))

/** 带队的人和他添的数：硬劫看武艺最高的，智取看心计最高的，讲数是你自己出面 */
export function lead(s: GameState, how: Approach): { name: string; mod: number; hero?: Hero } {
  if (how === 'toll' || how === 'pass') return { name: '王伦', mod: 2 + Math.floor(fame(s) / 15) + Math.floor(s.trade / 20) }
  const key = how === 'force' ? 'str' : 'int'
  let best: Hero | undefined
  let top = -1
  for (const h of onHill(s)) {
    const v = heroDef(h)?.attrs[key] ?? 55
    if (v > top) { top = v; best = h }
  }
  // 还没人上山：硬劫是杜迁跟着你去，智取只有你自己的秀才心计
  if (!best) return how === 'force' ? { name: '杜迁', mod: 2 } : { name: '王伦', mod: 2 }
  return { name: best.name, mod: Math.round((top - 50) / 5) + Math.floor(best.level / 4), hero: best }
}

/** 这条路走不走得通；走不通给一句缘由 */
export function blocked(s: GameState, m: Mark, how: Approach): string | null {
  if (how === 'trick') {
    if (m.wit == null) return '他身上没什么可算计的'
    if (!has(s, 'array')) return '要有山下酒店才下得了蒙汗药'
  }
  if (how === 'toll' && m.talk == null) return '官差不同强人讲数'
  return null
}

const dcOf = (m: Mark, how: Approach) => (how === 'force' ? m.guard : how === 'trick' ? m.wit! : m.talk!)

/** 三颗骰子最少 3 点、最多 18 点；基数落在 4–17 之间，再容易也有掷不够的时候，再难也有指望 */
export const BASE_MIN = 4
export const BASE_MAX = 17

/** 这件事的基数：事情本身的难处，减去带队人的本事 */
export function baseOf(s: GameState, m: Mark, how: Approach): number {
  return Math.min(BASE_MAX, Math.max(BASE_MIN, dcOf(m, how) - lead(s, how).mod))
}

/** 三颗加起来够不够基数 */
export const throwOk = (d: number[], base: number) => d[0] + d[1] + d[2] >= base

/** 二百一十六种掷法，挨个数一遍 */
const ALL_THROWS: number[][] = []
for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) for (let c = 1; c <= 6; c++) ALL_THROWS.push([a, b, c])

/** 把握写成百分数：差一点也是差，没到十成不写 100%，最少也写 1% */
export const pct = (p: number) => (p >= 1 ? 100 : p <= 0 ? 0 : Math.min(99, Math.max(1, Math.round(p * 100))))

/** 几成把握（放行不用掷） */
export function odds(s: GameState, m: Mark, how: Approach): number {
  if (how === 'pass') return 1
  const base = baseOf(s, m, how)
  return ALL_THROWS.filter((d) => throwOk(d, base)).length / ALL_THROWS.length
}

/** 油水：商路旺了，肯走这条路的客商也阔些 */
export function lootOf(s: GameState, m: Mark): Res {
  const k = m.poor || m.id === 'yangzhi' ? 1 : 1 + s.trade / 100 + Math.min(0.6, fame(s) / 100)
  const out: Res = {}
  for (const [r, n] of Object.entries(m.loot)) out[r as keyof Res] = Math.round(n * k)
  return out
}

/** 眼下撞见的是谁 */
export const currentMark = (s: GameState): Mark | null => (s.waylay ? markOf(s.waylay) : null)

export const canWaylay = (s: GameState) => !s.coup && !s.waylay && s.waylayCd <= 0

/** 下山：撞见一拨过路人 */
export function meet(s: GameState): Mark | null {
  if (!canWaylay(s)) return null
  const rng = makeRng(s.seed)
  let m: Mark
  if (yangzhiDue(s)) m = YANGZHI
  else if (!s.waylays) m = markOf('grain') // 头一趟总是好下手的
  else {
    const f = fame(s)
    // 劫得狠了客商绕道，路上只剩穷人；商路旺了，阔客才多
    const pool = MARKS.filter((x) => (x.fame ?? 0) <= f).map((x) => ({
      x, w: x.weight * (x.poor ? 1 : 0.5 + s.trade / 40) * (x.id === 'raft' && !has(s, 'lumber') ? 3 : 1),
    }))
    let roll = rng.next() * pool.reduce((a, p) => a + p.w, 0)
    m = pool[pool.length - 1].x
    for (const p of pool) { roll -= p.w; if (roll <= 0) { m = p.x; break } }
  }
  s.seed = rng.seed()
  s.waylay = m.id
  return m
}

/** 杨志只路过一回：林冲上山之后 */
const yangzhiDue = (s: GameState) =>
  !!s.saga.linchong && !s.saga['met:yangzhi'] && !s.heroes.some((h) => h.who === 'yangzhi') && (s.saga['due:yangzhi'] > 0 || s.waylays % 4 === 3)

export interface WaylayResult {
  how: Approach
  ok: boolean
  /** 三颗骰子各掷出几点、加起来几点、要够的基数、谁带的队；放行没有 */
  roll?: { dice: [number, number, number]; die: number; base: number; who: string }
  text: string
  loot: Res
  heat: number
  trade: number
  /** 谁的人心动了 */
  sways: { name: string; n: number; why: string }[]
}

/** 拿主意 */
export function resolveWaylay(s: GameState, how: Approach): WaylayResult | null {
  const m = currentMark(s)
  if (!m || blocked(s, m, how)) return null
  const rng = makeRng(s.seed)
  const who = lead(s, how)
  const res: WaylayResult = { how, ok: true, text: '', loot: {}, heat: 0, trade: 0, sways: [] }
  if (how !== 'pass') {
    const dice: [number, number, number] = [1 + rng.int(6), 1 + rng.int(6), 1 + rng.int(6)]
    const base = baseOf(s, m, how)
    res.roll = { dice, die: dice[0] + dice[1] + dice[2], base, who: who.name }
    // 头一趟下山不叫人空手回去
    res.ok = !s.waylays || throwOk(dice, base)
  }
  s.seed = rng.seed()
  const full = lootOf(s, m)
  const cut = (k: number): Res => Object.fromEntries(Object.entries(full).map(([r, n]) => [r, Math.max(1, Math.round(n * k))]))

  if (m.id === 'yangzhi') yangzhi(s, how, res, full)
  else if (how === 'force') {
    if (res.ok) {
      res.loot = full; res.heat = m.heat; res.trade = m.poor ? 0 : WAYLAY.tradeForce
      res.text = m.poor ? `${who.name}一声喊，那人丢下东西就跑了。东西不多。` : `${who.name}带人从林子里杀出来。对面抵挡了几下，丢下货物四散走了。`
    } else {
      res.heat = Math.ceil(m.heat / 2)
      res.text = `对面是硬手。${who.name}斗了一阵讨不到便宜，只得唿哨一声，退回山上。`
      if (who.hero) pushSway(res, s, [who.hero], -2, '吃了亏，面上无光')
    }
  } else if (how === 'trick') {
    if (res.ok) {
      res.loot = full; res.heat = 1; res.trade = m.poor ? 0 : WAYLAY.tradeTrick
      res.text = `朱贵的店里筛了酒。不到一盏茶工夫，一行人都麻翻在桌边。醒来时货已经不见了，也说不清是谁干的。`
    } else {
      res.heat = Math.ceil(m.heat / 2)
      res.text = `那人行走江湖多年，闻了闻酒就放下了碗，带着人连夜绕路走了。`
    }
  } else if (how === 'toll') {
    if (res.ok) {
      res.loot = cut(WAYLAY.tollCut); res.trade = WAYLAY.tradeToll
      res.text = `你一身白衣，独自站在路中间，拱手道："此山是我开。留下买路钱，保你一路到济州平安无事。"\n\n那人掂量了一下，叫伙计卸了几样下来。`
    } else {
      res.text = `你把话说完了。那人笑了笑："秀才，你这寨子有几个人？"扬鞭就走。你没有拦。`
    }
  } else {
    res.trade = m.official ? 0 : WAYLAY.tradePass
    res.text = m.poor ? '你叫喽啰让开路。那人千恩万谢，走远了还回头作揖。' : '你看着他们从山脚下过去，没有动。'
    // 放过逃荒的人，山上有空房就可能留下来
    if (m.id === 'refugees' && s.seized && s.population < popCap(s)) {
      s.population++
      res.text += '\n\n走出半里地，那汉子又推着车回来了："好汉，山上还缺不缺种地的？"'
    }
  }

  gain(s, res.loot)
  if (res.heat) addHeat(s, res.heat)
  s.trade = Math.min(WAYLAY.tradeMax, Math.max(0, s.trade + res.trade))
  // 抢了穷人，乡里都知道；放过穷人，也都知道
  if (m.poor && how === 'pass') addGoodwill(s, WAYLAY.sparePoor)
  else if (m.poor && res.ok && (how === 'force' || how === 'trick')) addGoodwill(s, -WAYLAY.robPoor)
  // 草厅上立过的规矩，自己坏了，山上的人都看着
  const rule = deed(s, '寨规')
  const broke = res.ok && m.id !== 'yangzhi' && (
    (rule === 'spare' && !!m.poor && (how === 'force' || how === 'trick')) ||
    (rule === 'toll' && !m.poor && !m.official && how === 'force'))
  if (broke) pushSway(res, s, onHill(s), -2, '你自己立的规矩，自己坏了')
  // 好汉看在眼里
  if (m.id !== 'yangzhi') {
    const did = deeds(m, how, res.ok)
    for (const h of onHill(s)) {
      const t = TASTE[h.who ?? '']
      if (!t) continue
      const liked = t.like?.find((d) => did.includes(d) && (d === 'sparePoor' || d === 'toll' || res.ok))
      const hated = t.hate?.find((d) => did.includes(d))
      if (hated) pushSway(res, s, [h], -WAYLAY.taste, DEED_WHY[hated][1])
      else if (liked && h.loyalty < WAYLAY.likeCap) pushSway(res, s, [h], WAYLAY.like, DEED_WHY[liked][0])
    }
  }
  s.waylay = null
  s.waylays++
  if (s.seized) s.waylayCd = WAYLAY.rest
  const got = formatRes(res.loot)
  say(s, `剪径 · ${m.name}：${APPROACH_NAME[how]}${how === 'pass' ? '' : res.ok ? '，得手' : '，没成'}${got ? `（${got}）` : ''}。`)
  return res
}

function pushSway(res: WaylayResult, _s: GameState, hs: Hero[], n: number, why: string) {
  sway(hs, n)
  for (const h of hs) res.sways.push({ name: h.name, n, why })
}

/** 杨志这一局：硬劫是抢他的担子，讲数是留他入伙，放行是结个善缘 */
function yangzhi(s: GameState, how: Approach, res: WaylayResult, full: Res) {
  s.saga['met:yangzhi'] = s.time || 1
  delete s.saga['due:yangzhi']
  const lin = s.heroes.find((h) => h.who === 'linchong')
  if (how === 'force') {
    if (res.ok) {
      res.loot = full; res.heat = 2
      res.text = '斗到五十合上，杨志脚下一滑，朴刀脱了手。他看了看那副担子，又看了看你，一句话没说，空着手往东京去了。\n\n这个人，往后不会再上梁山的门。'
      s.saga['foe:yangzhi'] = 1
      note(s, '杨志', 'foe', '杨志挑担路过，你劫了他的担子，结下了仇。')
    } else {
      res.text = '斗了四五十合，不分胜败。杨志跳出圈子："洒家不与你们纠缠。"挑起担子，头也不回地走了。'
    }
  } else if (how === 'toll') {
    if (res.ok) {
      const d = HEROES.find((x) => x.id === 'yangzhi')!
      joinHero(s, d, d.cls, false)
      const y = s.heroes.find((h) => h.who === 'yangzhi')!
      y.loyalty = 40
      note(s, '杨志', 'stay', '杨志挑担路过，你劝他留下，他坐了一把交椅。')
      res.text = '你请他上山吃酒，把话说透了："高太尉那里，制使使了钱也未必肯容。不如在小寨歇马，大秤分金银，大碗吃酒肉。"\n\n杨志低头想了半晌，把担子放下了。\n\n书里他没有留下。这一回，梁山上多了一个青面兽。'
      if (lin) pushSway(res, s, [lin], -4, '同杨志刚斗过，两个互相看不顺眼')
    } else {
      res.text = '你请他上山吃酒，劝他落草。杨志道："洒家清白姓字，不肯将父母遗体来点污了。"吃了酒，谢了你，挑起担子下山去了。'
    }
  } else {
    res.text = '你叫人让开路，又送了他一程。杨志抱拳道："王头领这份情，洒家记下了。"'
    s.saga['friend:yangzhi'] = 1
    note(s, '杨志', 'friend', '杨志挑担路过，你送了他一程，结了个善缘。')
  }
}

/** 商路每秒进账多少钱帛 */
export const tradeRate = (s: GameState) => s.trade * WAYLAY.tradeIncome
