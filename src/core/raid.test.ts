import { describe, expect, it } from 'vitest'
import { fame, idlePop, joinHero, migrateSave, newGame, recruit, tick } from './camp'
import { HEAT, HEROES, MONSTERS, RAID_FORCE, WANTED } from './data'
import { move, startExpedition } from './explore'
import { CAMPAIGNS, bribe, bribeCost, canBribe, defenders, fightRaid, heatLevel, heatTick, raidLoss, scoutRaid, warnSeconds } from './raid'
import { ARCS } from './saga'
import { chooseVisitor, currentVisitor } from './story'
import type { GameState } from './types'

/** 有山门、有四位无名好汉的山寨 */
function camp(): GameState {
  const s = newGame(7)
  s.seized = true
  // 主线演完之后的山寨：地图都开着，有名有姓的几路官兵也都来过了，剩下的只看风声
  for (const a of ARCS) s.saga[a.id] = 0
  s.campaign = CAMPAIGNS.length
  s.res = { wood: 1000, grain: 1000, iron: 1000, stone: 1000, ration: 40, core: 0 }
  Object.assign(s.buildings, { hut: 5, field: 1, lumber: 1, mine: 1, array: 1, hall: 1, gate: 1 })
  s.population = 10
  s.jobs.farmer = 6
  s.jobs.woodcutter = 4
  for (const c of ['sword', 'body', 'talisman', 'pill'] as const) recruit(s, c)
  Object.assign(s.res, { wood: 1000, grain: 1000, iron: 1000, stone: 1000 })
  return s
}
const bring = (s: GameState, id: string) => joinHero(s, HEROES.find((d) => d.id === id)!, 'sword')

describe('风声', () => {
  it('带案的好汉上山涨风声，没案子的和无名好汉不涨，最多到 100', () => {
    const s = camp()
    expect(s.heat).toBe(0)
    bring(s, 'huangfuduan')
    expect(s.heat).toBe(0)
    bring(s, 'linchong')
    expect(s.heat).toBe(WANTED.linchong.heat)
    for (const id of ['guansheng', 'huyanzhuo', 'qinming', 'chaijin']) bring(s, id)
    expect(s.heat).toBe(100)
  })

  it('案底名单里的人都在名册上，阵容里的官兵都有数值', () => {
    for (const id of Object.keys(WANTED)) expect(HEROES.some((d) => d.id === id), id).toBe(true)
    for (const stage of RAID_FORCE) for (const force of stage) for (const id of force) expect(MONSTERS[id], id).toBeTruthy()
  })

  it('来投的好汉身上有案子，卡上会写明白', () => {
    const s = camp()
    s.visitor = 'hero:linchong'
    const v = currentVisitor(s)!
    expect(v.text).toContain(WANTED.linchong.why)
    expect(v.options[0].hint).toContain(`风声 +${WANTED.linchong.heat}`)
    chooseVisitor(s, 1)
    expect(s.heat).toBe(0) // 婉拒就没事
  })

  it('缉捕使臣：给钱压风声，不给就涨', () => {
    const s = camp()
    s.heat = 40
    s.visitor = 'collector'
    chooseVisitor(s, 0)
    expect(s.heat).toBe(40 - HEAT.tribute)
    s.visitor = 'collector'
    chooseVisitor(s, 1)
    expect(s.heat).toBe(40 - HEAT.tribute + HEAT.refuse)
  })

  it('打下高唐州惊动官府，再打一回不重复算', () => {
    const s = camp()
    s.mapsCleared.altar = true
    for (const h of s.heroes) h.level = 60
    for (let i = 0; i < 2; i++) {
      expect(startExpedition(s, 'valley', 0)).toBe(true)
      const e = s.expedition!
      e.x = 10; e.y = 9
      const r = move(s, 1, 0)
      expect(r.bossDown).toBe(true)
      expect(s.heat).toBe(HEAT.map.valley)
      s.expedition = null
    }
  })

  it('平时慢慢平息；离线结算不动风声，也不来官兵', () => {
    const s = camp()
    s.heat = 20
    heatTick(s, 60)
    expect(s.heat).toBeCloseTo(19)
    s.heat = 95
    tick(s, 3600)
    expect(s.heat).toBe(95)
    expect(s.raid).toBeNull()
  })

  it('老存档从平静开始', () => {
    const s = camp() as Partial<GameState> & GameState
    for (const k of ['heat', 'raidTimer', 'raid', 'repelled'] as const) delete (s as Partial<GameState>)[k]
    migrateSave(s)
    expect([s.heat, s.raidTimer, s.raid, s.repelled]).toEqual([0, HEAT.muster, null, 0])
  })
})

describe('官兵剿寨', () => {
  const summon = (s: GameState, heat: number) => {
    s.heat = heat
    for (let i = 0; i < 2000 && !s.raid; i++) { s.heat = heat; heatTick(s, 1) }
  }

  it('风声不紧不来；紧了才点兵，越紧来的越硬', () => {
    const s = camp()
    summon(s, HEAT.steps[0] - 1)
    expect(s.raid).toBeNull()
    for (const [i, heat] of HEAT.steps.entries()) {
      const c = camp()
      summon(c, heat)
      expect(c.raid?.tier).toBe(i + 1)
      expect(heatLevel(heat)).toBe(i + 1)
    }
  })

  it('没有山门或没有好汉，官兵看不上', () => {
    const s = camp()
    s.buildings.gate = 0
    summon(s, 100)
    expect(s.raid).toBeNull()
  })

  it('先报信再到，酒店和神行驿让消息来得早；到了就等着，不会自己打', () => {
    const s = camp()
    const base = warnSeconds(s)
    s.buildings.innE = 1
    s.buildings.relay = 1
    expect(warnSeconds(s)).toBe(base + HEAT.warnPerInn + HEAT.warnRelay)
    summon(s, 40)
    expect(s.raid!.eta).toBe(warnSeconds(s))
    heatTick(s, 9999)
    expect(s.raid!.eta).toBe(0)
  })

  it('打赢：有缴获、长历练、名望涨、风声落，队伍不带伤', () => {
    const s = camp()
    for (const h of s.heroes) h.level = 10
    summon(s, 40)
    const before = { heat: s.heat, fame: fame(s), stone: s.res.stone }
    expect(scoutRaid(s)!.odds).toBe(1)
    const r = fightRaid(s)!
    expect(r.win).toBe(true)
    expect(s.raid).toBeNull()
    expect(s.repelled).toBe(1)
    expect(fame(s)).toBeGreaterThan(before.fame)
    expect(s.heat).toBeLessThan(before.heat)
    expect(s.res.stone).toBeGreaterThan(before.stone)
    expect(s.heroes.every((h) => h.hp > 0)).toBe(true)
  })

  it('打输：丢钱粮、烧草房、走流民，好汉一个不少；活计的人数不会超过剩下的流民', () => {
    const s = camp()
    s.raid = { tier: 3, stage: 3, eta: 0 }
    const loss = raidLoss(s)
    const n = s.heroes.length
    const r = fightRaid(s)!
    expect(r.win).toBe(false)
    expect(s.res.wood).toBe(1000 - Math.floor(1000 * loss.share))
    expect(s.buildings.hut).toBe(5 - loss.huts)
    expect(s.population).toBe(10 - loss.people)
    expect(idlePop(s)).toBeGreaterThanOrEqual(0)
    expect(s.heroes.length).toBe(n)
  })

  it('一穷二白时打输也不会扣成负数，最后一间草房烧不掉', () => {
    const s = camp()
    s.res = { wood: 0, grain: 0, iron: 0, stone: 0, ration: 0, core: 0 }
    s.buildings.hut = 1
    s.population = 0
    s.jobs.farmer = s.jobs.woodcutter = 0
    s.raid = { tier: 3, stage: 3, eta: 0 }
    fightRaid(s)
    expect(Object.values(s.res).every((v) => v === 0)).toBe(true)
    expect(s.buildings.hut).toBe(1)
    expect(s.population).toBe(0)
  })

  it('关寨帮着守：把握更大，输了也少丢', () => {
    const s = camp()
    s.raid = { tier: 3, stage: 0, eta: 0 }
    for (const h of s.heroes) h.level = 2
    const [odds, loss] = [scoutRaid(s)!.odds, raidLoss(s).share]
    s.buildings.pass = 6
    s.buildings.stockade = 4
    expect(scoutRaid(s)!.odds).toBeGreaterThan(odds)
    expect(raidLoss(s).share).toBeLessThan(loss)
    s.buildings.naval = 4
    expect(raidLoss(s).share).toBeGreaterThanOrEqual(HEAT.lossMin)
  })

  it('队伍下了山由留守的守；出征的人不掺和，没人留守就只能挨抢', () => {
    const s = camp()
    const home = bring(s, 'huangfuduan')
    home.inParty = false
    expect(startExpedition(s, 'altar', 10)).toBe(true)
    expect(defenders(s)).toEqual([home])
    const away = s.heroes.filter((h) => h.inParty)
    away[0].hp = 5
    home.level = 40
    s.raid = { tier: 1, stage: 0, eta: 0 }
    expect(fightRaid(s)!.win).toBe(true)
    expect(away[0].hp).toBe(5)
    expect(s.expedition).not.toBeNull()
    s.heroes = away
    s.raid = { tier: 1, stage: 0, eta: 0 }
    const r = fightRaid(s)!
    expect(r.win).toBe(false)
    expect(r.battle).toBeUndefined()
  })

  it('打点：没到山门之前花钱能叫他们回去，到了就晚了，朝廷大军不收', () => {
    const s = camp()
    s.heat = 40
    s.raid = { tier: 1, stage: 1, eta: 30 }
    const cost = bribeCost(s)!.stone!
    expect(bribe(s)).toBe(true)
    expect(s.res.stone).toBe(1000 - cost)
    expect(s.raid).toBeNull()
    expect(s.heat).toBe(40 - HEAT.bribeDrop)
    s.raid = { tier: 1, stage: 1, eta: 0 }
    expect(canBribe(s)).toBe(false)
    s.raid = { tier: 3, stage: 1, eta: 30 }
    expect(canBribe(s)).toBe(false)
  })
})
