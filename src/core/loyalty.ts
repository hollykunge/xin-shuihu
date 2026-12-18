// 人心：每位好汉对寨主服不服。你是王伦，本事和名头都不如后来上山的人，交椅坐不坐得稳全看这个数。
// 名望大的好汉闲着就往下落；带他们打胜仗、升座、赏赐能涨。落到底有人按刀，再不安抚就是火并。
// 和风声一样只在游戏开着的时候走（loyaltyTick 由界面每秒调用），离线时人心不动。
import { canAfford, formatRes, heroFame, isAway, isUnpaid, pay, say, sway } from './camp'
import { ESTATE, LOYALTY } from './data'
import type { GameState, Hero, Res } from './types'

/** 人心到了哪一档，说成人话 */
export function mood(h: Pick<Hero, 'loyalty'>): string {
  return h.loyalty >= 70 ? '归心' : h.loyalty >= LOYALTY.uneasy ? '安分' : h.loyalty >= LOYALTY.mutiny ? '不服' : '按刀'
}

/** 赏赐一回要多少钱帛：名头越大的人，越不好打发 */
export function giftCost(h: Hero): Res {
  return { stone: LOYALTY.giftCost + Math.round(heroFame(h) / 2) }
}

export function canGift(s: GameState, h: Hero): boolean {
  return !s.coup && h.loyalty < 100 && canAfford(s, giftCost(h))
}

/** 赏赐：花钱帛买人心 */
export function gift(s: GameState, heroId: number): boolean {
  const h = s.heroes.find((x) => x.id === heroId)
  if (!h || !canGift(s, h)) return false
  const cost = giftCost(h)
  pay(s, cost)
  sway([h], LOYALTY.gift)
  say(s, `你叫人给${h.name}送去${formatRes(cost)}，又陪他吃了一回酒。`)
  return true
}

/** 不服的人（人心低于「不服」那条线），最不服的在前 */
export function uneasy(s: GameState): Hero[] {
  return s.heroes.filter((h) => h.loyalty < LOYALTY.uneasy).sort((a, b) => a.loyalty - b.loyalty)
}

/** 眼下这一刻的存档，火并之后从这里醒过来 */
const snapshot = (s: GameState) => JSON.stringify({ ...s, unrest: null, coup: null })

/** 火并：h 动了手。游戏停在这里，等 wake */
export function coup(s: GameState, h: Hero, snap = s.unrest?.snap ?? snapshot(s)) {
  s.unrest = { hero: h.id, left: 0, snap }
  s.coup = h.name
}

/** 每秒调用：心气高的人闲着就坐不住；有人按刀就开始数日子 */
export function loyaltyTick(s: GameState, dt: number) {
  if (!s.seized || s.coup || dt <= 0) return
  for (const h of s.heroes) {
    if (!h.inParty && !isAway(s, h) && heroFame(h) >= LOYALTY.proud) sway([h], -dt / LOYALTY.drift)
  }
  // 发不出月例，人人心里有怨气
  if (isUnpaid(s)) sway(s.heroes.filter((h) => !h.away), -dt * ESTATE.unpaid)
  // 人不在山上的动不了手
  const hot = s.heroes.filter((h) => h.loyalty < LOYALTY.mutiny && !isAway(s, h)).sort((a, b) => a.loyalty - b.loyalty)
  const cur = hot.find((h) => h.id === s.unrest?.hero) ?? hot[0]
  if (!cur) {
    if (s.unrest) say(s, '厅上按刀的人把手放下了。')
    s.unrest = null
    return
  }
  if (s.unrest?.hero !== cur.id) {
    s.unrest = { hero: cur.id, left: LOYALTY.fuse, snap: snapshot(s) }
    say(s, `${cur.name}在厅上按着刀，一句话也不说。再不安抚，怕要出事。`)
    return
  }
  s.unrest.left -= dt
  if (s.unrest.left <= 0) coup(s, cur)
}

/** 惊醒：回到那人开始按刀的那一刻，他的气先消了一点，给你留出安抚的工夫 */
export function wake(s: GameState): boolean {
  if (!s.coup || !s.unrest) return false
  const who = s.unrest.hero
  const snap = JSON.parse(s.unrest.snap) as GameState
  for (const k of Object.keys(s) as (keyof GameState)[]) delete s[k]
  Object.assign(s, snap)
  const h = s.heroes.find((x) => x.id === who)
  if (h) h.loyalty = Math.max(h.loyalty, LOYALTY.uneasy + 5)
  s.unrest = null
  s.coup = null
  say(s, '你一身冷汗坐了起来。窗外还是水泊，交椅还在。')
  return true
}
