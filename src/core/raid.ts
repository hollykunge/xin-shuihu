// 风声与官兵剿寨。带案的好汉上山、打下州府、和官军动手，都会走漏风声；风声紧了，官兵就来。
// 只在游戏开着的时候走（heatTick 和 storyTick 一样由界面每秒调用），离线时风声不涨，官兵也不来。
import { simulateBattle, type BattleResult, type UnitInit } from './battle'
import { addExp, canAfford, formatRes, gain, has, heroStats, isAway, pay, party, say, sway } from './camp'
import { ESTATE, HEAT, LOYALTY, JOB_ORDER, MONSTERS, RAID_FORCE, RAID_TIERS } from './data'
import { allyUnits, battleOptions, foeUnits, rateOdds } from './explore'
import { makeRng } from './rng'
import { done } from './saga'
import { addGoodwill, deed } from './estate'
import { calendar } from './calendar'
import type { GameState, Hero, Res, ResId } from './types'

/** 风声到了哪一档：0 平静，1~3 对应来的是哪一路官兵 */
export function heatLevel(heat: number): 0 | 1 | 2 | 3 {
  return heat >= HEAT.steps[2] ? 3 : heat >= HEAT.steps[1] ? 2 : heat >= HEAT.steps[0] ? 1 : 0
}

/** 关、寨的座数：守寨时每座都给守方添攻防，打输了也少丢东西 */
export const forts = (s: GameState) => s.buildings.pass + s.buildings.stockade + s.buildings.naval

/** 从得到消息到官兵杀到山门，有多少秒：酒店越多、有神行驿、民心越向着你（村镇有人报信），消息来得越早 */
export function warnSeconds(s: GameState): number {
  const inns = s.buildings.innE + s.buildings.innW + s.buildings.innN
  return Math.round(HEAT.warn + inns * HEAT.warnPerInn + (has(s, 'relay') ? HEAT.warnRelay : 0) + (s.goodwill ?? 0) * ESTATE.goodwill.warn + (deed(s, '柜上') === 'spy' ? 60 : 0))
}

/** 有名有姓的一路官兵：书里谁来打过梁山，就照那个先后来。风声只管来得早晚，不管来的是谁 */
export interface Campaign {
  id: string
  name: string
  tier: 1 | 2 | 3
  force: string[]
  when: (s: GameState) => boolean
  /** 探马报来的话 */
  text: string
  win: string
  lose: string
  /** 不在书里那几路的先后里：到了时令自己来，打退了也不往下翻 */
  side?: true
  /** 这一路的破法：没有它，ids 里的那些兵攻击和生命要乘上去 */
  key?: { ok: (s: GameState) => boolean; ids: string[]; atk: number; hp: number; note: string; okNote: string }
}

export const CAMPAIGNS: Campaign[] = [
  {
    id: 'hetao', name: '济州缉捕使臣何涛', tier: 1, force: ['hetao', 'militia', 'militia', 'militia'],
    when: (s) => done(s, 'qixing'),
    text: '济州府尹限了十日，要拿劫生辰纲的正贼。缉捕使臣何涛点了五百土兵，坐船进了石碣湖。\n\n港汊里芦苇比人高，他们的船走得很慢。',
    win: '阮家兄弟把官船引进了芦苇荡，一把火烧了个干净。何涛叫人割了两只耳朵，放回济州报信去了。',
    lose: '何涛没拿着正贼，抢了些钱粮回去交差。府尹不会就此罢手。',
  },
  {
    id: 'huangan', name: '济州团练使黄安', tier: 2, force: ['huangan', 'puppet', 'militia', 'militia', 'ghost'],
    when: (s) => done(s, 'camp:hetao'),
    text: '何涛回去之后，济州府点了团练使黄安，带一千人马，拘了四五百只船，分两路杀奔梁山泊。',
    win: '黄安叫刘唐一挠钩搭下了船，活捉上山。夺下的船和马，够山寨用上一年。',
    lose: '黄安在金沙滩上放了一把火，得胜回了济州。他还会再来。',
  },
  {
    id: 'huyan', name: '汝宁郡都统制呼延灼', tier: 3, force: ['huyan1', 'chain', 'chain', 'chain'],
    when: (s) => !!s.mapsCleared.valley && done(s, 'chaijin'),
    text: '高廉是高太尉的兄弟。太尉在御前保举了开国名将呼延赞的子孙呼延灼，赐了一匹踢雪乌骓。\n\n三千连环马军，马带马甲，人披铁铠，三十匹一连，拿铁环锁着，一齐冲过来。',
    win: '钩镰枪专钩马脚。前头的马一倒，后头的自己就乱了，三千连环马陷在芦苇泥泽里，一匹也没跑脱。',
    lose: '连环马冲过来，像一堵墙。弟兄们退回了水泊，折了不少人马。\n\n这样的阵，硬冲是冲不动的。',
    key: {
      ok: (s) => done(s, 'xuning'), ids: ['chain'], atk: 2.2, hp: 2.6,
      note: '连环马三十匹一连，铁环锁着，刀枪都近不得身。',
      okNote: '徐宁教出来的钩镰枪手伏在芦苇里，专钩马脚。',
    },
  },
]

/** 卷一的大仗：冰封水泊。湖面冻实了，水不再挡人，县里的土兵踩着冰过来 */
export const ICE: Campaign = {
  id: 'ice', name: '郓城县的土兵', tier: 1, force: ['militia', 'militia', 'militia', 'militia', 'militia', 'militia'], side: true,
  when: (s) => done(s, 'ice') && !done(s, 'camp:ice') && calendar(s.time).season === 'winter',
  text: '郓城县的县尉点了三百土兵，带着挠钩、长梯，踩着冰朝金沙滩来了。\n\n没有芦苇港汊拦着，冰面上一马平川。',
  win: '土兵在冰上站不住脚，吃了一阵亏，丢下挠钩长梯退回了对岸。县尉的马在冰上摔断了腿。\n\n开春之前，郓城县没有再来。',
  lose: '土兵踩着冰上了金沙滩，放了一把火，抢了些粮食回去请赏。\n\n冰化之前，他们随时还能再来。',
  key: {
    ok: (s) => done(s, 'ice:ready'), ids: ['militia'], atk: 1.6, hp: 1.8,
    note: '冰面冻得结实，土兵排开了阵势，一拥而上。',
    okNote: '冰上早做了手脚，土兵走到湖心，阵脚先乱了。',
  },
}

/** 眼下该来的那一路（前一路打退了才轮到下一路）；冰上那一路到了冬天先来 */
export function pendingCampaign(s: GameState): Campaign | null {
  if (ICE.when(s)) return ICE
  const c = CAMPAIGNS[s.campaign]
  return c && c.when(s) ? c : null
}

/** 正在路上的这一路要是有名有姓，是谁 */
export const raidCampaign = (s: GameState): Campaign | null => [...CAMPAIGNS, ICE].find((c) => c.id === s.raid?.who) ?? null

/** 来的这一路叫什么、探马怎么说 */
export function raidInfo(s: GameState): { name: string; text: string } | null {
  if (!s.raid) return null
  const c = raidCampaign(s)
  return c ? { name: c.name, text: c.text } : RAID_TIERS[s.raid.tier]
}

/** 这一路的破法眼下还缺着：返回开打时会说的那句话；不缺或者没有破法就是 null */
export function raidKeyMissing(s: GameState): string | null {
  const k = raidCampaign(s)?.key
  return k && !k.ok(s) ? k.note : null
}

/** 山上够不够格让官兵来剿：山门立起来、有好汉，才算个山寨；有名有姓的那几路是冲着人来的，不等山门 */
const worthRaiding = (s: GameState) => s.heroes.length > 0 && (has(s, 'gate') || !!pendingCampaign(s))

/** 每秒调用：风声慢慢平息；风声紧时官府点兵，点齐了就发兵 */
export function heatTick(s: GameState, dt: number) {
  if (!s.seized || dt <= 0) return
  if (s.raid) {
    s.raid.eta = Math.max(0, s.raid.eta - dt)
    return
  }
  // 先按眼下的风声点兵，再让风声落一点
  const c = pendingCampaign(s)
  if (worthRaiding(s) && (c || heatLevel(s.heat) > 0)) {
    s.raidTimer -= dt * ((c ? Math.max(s.heat, HEAT.campaign) : s.heat) / HEAT.steps[0])
    if (s.raidTimer <= 0) {
      const tier = c ? c.tier : (heatLevel(s.heat) as 1 | 2 | 3)
      const stage = Math.min(RAID_FORCE.length - 1, Object.keys(s.mapsCleared).length)
      s.raid = { tier, stage, eta: warnSeconds(s), ...(c ? { who: c.id } : {}) }
      s.raidTimer = HEAT.muster
      say(s, `山下酒店来报：${raidInfo(s)!.name}朝梁山泊来了。`)
    }
  }
  s.heat = Math.max(0, s.heat - dt * HEAT.decay)
}

/** 来的是哪些人，照发兵时的阵势 */
export const raidForce = (s: GameState): string[] => (s.raid ? raidCampaign(s)?.force ?? RAID_FORCE[s.raid.stage][s.raid.tier - 1] : [])

/** 来的人上阵时的数值：有名有姓的一路少了破法，那几样兵就凶得多 */
function raidUnits(s: GameState): UnitInit[] {
  const ids = raidForce(s)
  const c = raidCampaign(s)
  const k = c?.key && !c.key.ok(s) ? c.key : null
  return foeUnits(ids, !!c || s.raid?.tier === 3).map((u, i) =>
    k && k.ids.includes(ids[i]) ? { ...u, stats: { ...u.stats, atk: Math.round(u.stats.atk * k.atk), hp: Math.round(u.stats.hp * k.hp) } } : u)
}

/** 守寨的人：在山上就是出战的那几位；队伍下了山，由留守的好汉里本事最大的几位顶上 */
export function defenders(s: GameState): Hero[] {
  if (!s.expedition) {
    const team = party(s)
    if (team.length) return team
  }
  const worth = (h: Hero) => { const st = heroStats(h); return st.atk * 8 + st.hp + st.def * 6 }
  return s.heroes.filter((h) => !h.inParty && !isAway(s, h)).sort((a, b) => worth(b) - worth(a)).slice(0, 4)
}

/** 守寨的人上阵时的数值：养足了精神，再凭关寨添几分攻防 */
function wallUnits(s: GameState, team: Hero[]): UnitInit[] {
  const k = 1 + forts(s) * HEAT.fortBonus
  return allyUnits(s, team).map((u) => ({
    ...u, hp: u.stats.hp, stats: { ...u.stats, atk: Math.round(u.stats.atk * k), def: Math.round(u.stats.def * k) },
  }))
}

/** 掂量这一仗：来的是谁，有几成把握。不动存档 */
export function scoutRaid(s: GameState, n = 24): { foes: { id: string; name: string; back: boolean; boss: boolean }[]; odds: number } | null {
  if (!s.raid) return null
  const ids = raidForce(s)
  const foes = raidUnits(s)
  const team = defenders(s)
  return {
    foes: foes.map((u, i) => ({ id: ids[i], name: u.name, back: u.row === 'back', boss: !!u.boss })),
    odds: rateOdds(wallUnits(s, team), foes, battleOptions(s, team), n),
  }
}

/** 打点官府、叫他们半路折回去的花费；朝廷点的大将不收钱 */
export function bribeCost(s: GameState): Res | null {
  if (!s.raid || s.raid.tier === 3 || s.raid.who) return null
  return { stone: HEAT.bribe[s.raid.tier - 1] * (s.raid.stage + 1) }
}

export function canBribe(s: GameState): boolean {
  const c = bribeCost(s)
  return !!c && !!s.raid && s.raid.eta > 0 && canAfford(s, c)
}

export function bribe(s: GameState): boolean {
  if (!canBribe(s)) return false
  const c = bribeCost(s)!
  const name = RAID_TIERS[s.raid!.tier].name
  pay(s, c)
  s.raid = null
  s.heat = Math.max(0, s.heat - HEAT.bribeDrop)
  say(s, `${formatRes(c)}送进了军营。${name}在水泊边上转了一圈，回去报了个"贼人已经远走"。`)
  return true
}

/** 打输了要丢的东西：每样钱粮丢几成、走几个流民、烧几间草房。先算给界面看，也用来结算 */
export function raidLoss(s: GameState): { share: number; people: number; huts: number } {
  const tier = s.raid?.tier ?? 1
  const share = Math.max(HEAT.lossMin, HEAT.loss[tier - 1] - forts(s) * HEAT.lossPerFort)
  return {
    share,
    people: Math.min(s.population, Math.ceil(s.population * share * 0.6)),
    huts: Math.min(Math.max(0, s.buildings.hut - 1), tier === 3 ? 2 : 1),
  }
}

/** 走掉几个流民：先走闲着的，不够再从各样活计里抽 */
function losePeople(s: GameState, n: number) {
  s.population = Math.max(0, s.population - n)
  for (;;) {
    const busy = JOB_ORDER.reduce((m, j) => m + s.jobs[j], 0)
    if (busy <= s.population) return
    const j = JOB_ORDER.reduce((a, b) => (s.jobs[b] > s.jobs[a] ? b : a))
    s.jobs[j]--
  }
}

export interface RaidResult {
  win: boolean
  /** 寨里没人守，就没有这一仗 */
  battle?: BattleResult
  text: string
}

/** 迎敌。官兵没到也可以提前打；寨里没人守就算输。打完风声都会落下去：赢了官府不敢报，输了他们回去报了功 */
export function fightRaid(s: GameState): RaidResult | null {
  if (!s.raid) return null
  const c = raidCampaign(s)
  const name = raidInfo(s)!.name
  const team = defenders(s)
  let battle: BattleResult | undefined
  if (team.length) {
    const rng = makeRng(s.seed)
    const opts = battleOptions(s, team)
    if (c?.key) opts.notes = [{ name: c.name, text: c.key.ok(s) ? c.key.okNote : c.key.note }, ...(opts.notes ?? [])]
    battle = simulateBattle(wallUnits(s, team), raidUnits(s), rng, opts)
    s.seed = rng.seed()
  }
  let text: string
  if (battle?.win) {
    const loot: Res = {}
    let exp = 0
    for (const id of raidForce(s)) {
      exp += MONSTERS[id].exp
      for (const r of Object.keys(MONSTERS[id].loot) as ResId[]) loot[r] = (loot[r] ?? 0) + (MONSTERS[id].loot[r] ?? 0)
    }
    gain(s, loot)
    const share = Math.ceil((exp * (has(s, 'court') ? 1.2 : 1)) / team.length)
    const ups = team.filter((h) => addExp(h, share) > 0).map((h) => h.name)
    s.repelled++
    sway(s.heroes, LOYALTY.repel)
    addGoodwill(s, HEAT.repelGoodwill)
    s.heat = Math.max(0, s.heat - HEAT.winDrop)
    text = `打退了${name}。得到${formatRes(loot)}，守寨的每人历练 +${share}。${ups.length ? `${ups.join('、')}升级了。` : ''}`
    if (c) {
      // 这一路打退了，书才往下翻
      s.saga[`camp:${c.id}`] = s.time
      if (!c.side) s.campaign++
      text = `${c.win}\n\n${text}`
    }
  } else {
    const loss = raidLoss(s)
    const gone: Res = {}
    for (const r of ['wood', 'grain', 'iron', 'stone'] as ResId[]) gone[r] = Math.floor(s.res[r] * loss.share)
    pay(s, gone)
    s.buildings.hut -= loss.huts
    losePeople(s, loss.people)
    sway(s.heroes, -LOYALTY.sacked)
    addGoodwill(s, -HEAT.sackedGoodwill)
    s.heat = Math.max(0, s.heat - HEAT.loseDrop)
    const bits = [formatRes(gone) && `抢走${formatRes(gone)}`, loss.huts && `烧了 ${loss.huts} 间草房`, loss.people && `走了 ${loss.people} 个流民`].filter(Boolean)
    text = `${team.length ? `没守住，${name}上了山` : `寨里没人守，${name}上了山`}。${bits.length ? `${bits.join('，')}。` : ''}`
    if (c) text = `${c.lose}\n\n${text}`
  }
  // 守寨的人打完就歇下了，不带伤；下了山的队伍不受影响
  for (const h of team) h.hp = heroStats(h).hp
  s.raid = null
  // 有名有姓的一路吃了胜仗，回去休整得久一些，给山上留出找破法的工夫
  s.raidTimer = HEAT.muster * (c && !battle?.win ? 2 : 1)
  say(s, text)
  return { win: !!battle?.win, battle, text }
}
