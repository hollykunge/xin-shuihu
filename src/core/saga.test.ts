import { describe, expect, it } from 'vitest'
import { canRecruitHero, heroesInReach, isAway, joinHero, maxHeroes, migrateSave, newGame, party, recruit, seatsTaken, seizeCamp, startLoyalty, tick, toggleParty } from './camp'
import { HEROES, LOYALTY, MAPS, MONSTERS, SAGA_HEROES, WAYLAY } from './data'
import { ROAD_EVENTS } from './events'
import { chooseRoad, mapFoes, mapUnlocked, move, scout, startExpedition } from './explore'
import { CAMPAIGNS, defenders, fightRaid, heatTick, ICE, pendingCampaign, raidInfo, raidKeyMissing, scoutRaid, warnSeconds } from './raid'
import { acceptArc, agenda, alignOldSave, ARCS, done, ERRANDS, errandBlocked, errandCrew, keyMissing, nextArc, openErrands, startErrand } from './saga'
import { canGift, gift, giftCost, loyaltyTick, mood, uneasy, wake } from './loyalty'
import { chooseMatter, chooseVisitor, currentMatter, currentVisitor, storyTick } from './story'
import { baseOf, blocked, canWaylay, currentMark, lead, lootOf, MARKS, meet, odds, resolveWaylay, throwOk } from './waylay'
import { deed } from './estate'
import { calendar, DAY_SECONDS, SEASON_DAYS } from './calendar'
import type { GameState } from './types'

const has = (s: GameState, id: string) => s.heroes.some((h) => h.who === id)
const hero = (s: GameState, id: string) => s.heroes.find((h) => h.who === id)!
const rich = (s: GameState) => { s.res = { wood: 9999, grain: 9999, iron: 9999, stone: 9999, ration: 200, core: 99 } }

/** 卷一那几幕有几条路：演到后头去的时候，挑后果最少的那条（寨规一概留下、开客栈、渔户抽一成） */
const PICK: Record<string, number> = { lizhai: 2, zhugui: 1, fish: 1 }
const settle = (s: GameState) => chooseMatter(s, PICK[s.matter ?? ''] ?? 0)

/** 把眼下到了时候的各幕都应下（走来客那张卡，和界面一样） */
function play(s: GameState) {
  for (let i = 0; i < 20; i++) {
    storyTick(s, 1)
    if (!s.matter) return
    settle(s)
  }
}

/** 点一支像样的队伍：一个扛的、一个治伤的（没有就花钱请）、两个能打的，都升过一回座、练到这一级，穿着高唐州那时候打得出的兵甲 */
function drill(s: GameState, level: number) {
  rich(s)
  if (!s.heroes.some((h) => h.cls === 'pill')) recruit(s, 'pill')
  const home = s.heroes.filter((x) => !isAway(s, x))
  const team = [home.find((h) => h.cls === 'body')!, home.find((h) => h.cls === 'pill')!, ...home.filter((h) => h.cls === 'sword').slice(0, 2)]
  for (const h of s.heroes) { h.inParty = team.includes(h); h.level = level; h.realm = 1; h.weapon = 'darkSword'; h.armor = 'darkArmor' }
}

/** 火并之后的新山寨 */
function start(): GameState {
  const s = newGame(5)
  Object.assign(s.res, { grain: 20, stone: 5 })
  seizeCamp(s)
  rich(s)
  return s
}

/** 一幕一幕演到某一幕刚演过为止：缺什么建什么，官兵来了当他打退，差事当场办成 */
function upTo(arc: string): GameState {
  const s = start()
  for (let i = 0; i < 200; i++) {
    storyTick(s, 1)
    if (s.matter) settle(s)
    if (done(s, arc)) return s
    if (s.matter || nextArc(s)) continue
    tick(s, 100) // 林冲不是当天到的
    if (done(s, 'lizhai')) s.buildings.array = 1
    if (done(s, 'linchong')) s.buildings.hall = 1
    if (done(s, 'qixing')) s.buildings.gate = 1
    if (done(s, 'yangxiong')) s.marches.altar = 1
    if (done(s, 'dengzhou')) s.mapsCleared.altar = true
    if (done(s, 'back')) s.mapsCleared.valley = true
    if (done(s, 'sanshan')) s.mapsCleared.backhill = true
    const c = pendingCampaign(s)
    if (c && (c.id !== 'huyan' || done(s, 'xuning'))) { s.saga[`camp:${c.id}`] = s.time; s.campaign++ }
    if (done(s, 'chaijin') && !has(s, 'tanglong')) s.heroes.push({ ...s.heroes[0], id: s.nextHeroId++, who: 'tanglong', name: '汤隆', inParty: false })
    for (const e of openErrands(s)) if (!errandBlocked(s, e)) { startErrand(s, e.id, errandCrew(s, e)[0].id); tick(s, e.seconds) }
  }
  throw new Error(`没演到 ${arc}`)
}

describe('主线的名单', () => {
  it('各幕里的好汉都在名册上，一个人只上一回山；主线好汉的名单和各幕对得上', () => {
    const all = ARCS.flatMap((a) => a.heroes)
    for (const id of all) expect(HEROES.some((d) => d.id === id), id).toBe(true)
    expect(new Set(all).size).toBe(all.length)
    expect([...SAGA_HEROES].sort()).toEqual([...all, 'tanglong'].sort())
    expect(ROAD_EVENTS.filter((v) => v.hero).map((v) => v.hero)).toEqual(['tanglong'])
    for (const c of CAMPAIGNS) for (const id of c.force) expect(MONSTERS[id], id).toBeTruthy()
    for (const e of ERRANDS) for (const id of [...(e.need ?? []), ...(e.who ? [e.who] : [])]) expect(SAGA_HEROES.has(id), id).toBe(true)
  })

  it('主线好汉不会闻名来投，也花钱请不来，不占交椅', () => {
    const s = upTo('qixing')
    s.buildings.scribe = 1
    for (const d of heroesInReach(s)) expect(SAGA_HEROES.has(d.id), d.id).toBe(false)
    expect(canRecruitHero(s, 'luzhishen')).toBe(false)
    expect(s.heroes.length).toBeGreaterThan(maxHeroes(s))
    expect(seatsTaken(s)).toBe(0)
    expect(recruit(s, 'pill')).toBeTruthy()
    expect(seatsTaken(s)).toBe(1)
  })
})

describe('上山', () => {
  it('立寨时杜迁宋万排座次，朱贵看店；过些日子林冲带着荐书上山', () => {
    const s = start()
    expect(nextArc(s)?.id).toBe('lizhai')
    storyTick(s, 1)
    expect(currentMatter(s)!.options).toHaveLength(3) // 随寨的推不掉，只问寨规怎么立
    chooseMatter(s, 0)
    expect(s.heroes.map((h) => h.who)).toEqual(['duqian', 'songwan'])
    expect(s.heroes[0].loyalty).toBe(90)
    s.buildings.array = 1
    play(s)
    expect(has(s, 'zhugui')).toBe(true)
    // 林冲不是当天到的；先来的是石碣村打鱼的
    play(s)
    expect(s.matter).toBeNull()
    tick(s, 90)
    storyTick(s, 1)
    expect(s.matter).toBe('fish')
    settle(s)
    storyTick(s, 1)
    expect(s.matter).toBe('linchong')
    expect(currentMatter(s)!.options.map((o) => o.label)).toEqual(['留下，坐第四把交椅', '要他纳投名状', '把担心当面说破', '送五十两银子，请他另投别处'])
  })

  it('林冲四条路：痛快留下人心高些；要投名状引出杨志、他心里记着；说破了他信得过；送客全山寒心，他还会再来', () => {
    const at = () => { const s = upTo('fish'); tick(s, 90); storyTick(s, 1); expect(s.matter).toBe('linchong'); return s }
    const a = at()
    expect(chooseMatter(a, 0)).toContain('效死力')
    expect(hero(a, 'linchong').loyalty).toBe(45)
    const b = at()
    expect(chooseMatter(b, 1)).toContain('青记')
    expect(hero(b, 'linchong').loyalty).toBe(25)
    // 那挑担的汉子还在山下：下一趟下山撞见的就是他
    expect(meet(b)?.id).toBe('yangzhi')
    const d = at()
    const [du, song] = [hero(d, 'duqian').loyalty, hero(d, 'songwan').loyalty]
    expect(chooseMatter(d, 2)).toContain('信得过')
    expect(hero(d, 'linchong').loyalty).toBe(55)
    expect([hero(d, 'duqian').loyalty, hero(d, 'songwan').loyalty]).toEqual([du - 5, song - 5])
    expect(deed(d, '林冲')).toBe('frank')
    const c = at()
    const before = c.heroes.map((h) => h.loyalty)
    chooseMatter(c, 3)
    expect(has(c, 'linchong')).toBe(false)
    expect(c.heroes.map((h) => h.loyalty)).toEqual(before.map((n) => n - 5))
    expect(nextArc(c)).toBeNull()
    tick(c, 601)
    expect(nextArc(c)?.id).toBe('linchong')
  })

  it('晁盖七人：留下风声 +35；分钱粮人心高；林冲在山上还要送客，就是书里那个下场', () => {
    const at = () => { const s = upTo('linchong'); s.buildings.hall = 1; storyTick(s, 1); expect(s.matter).toBe('qixing'); return s }
    const a = at()
    chooseMatter(a, 0)
    for (const id of ['chaogai', 'wuyong', 'gongsunsheng', 'liutang', 'ruanxiaoer', 'ruanxiaowu', 'ruanxiaoqi']) expect(has(a, id), id).toBe(true)
    expect(a.heat).toBe(55) // 林冲的案底 20，生辰纲 35
    expect(hero(a, 'chaogai').loyalty).toBe(40)
    expect(hero(a, 'linchong').loyalty).toBe(55)
    expect(party(a)).toHaveLength(4)
    const b = at()
    const stone = b.res.stone
    chooseMatter(b, 1)
    expect(b.res.stone).toBeLessThan(stone * 0.71)
    expect(hero(b, 'chaogai').loyalty).toBe(60)
    const c = at()
    chooseMatter(c, 2)
    expect(c.coup).toBe('林冲')
    expect(has(c, 'chaogai')).toBe(false)
    // 惊醒：回到开口之前，那七个人还在席上等你说话
    expect(wake(c)).toBe(true)
    expect(c.coup).toBeNull()
    expect(c.matter).toBe('qixing')
    expect(done(c, 'qixing')).toBe(false)
  })

  it('大事摆在聚义厅里等着议，不点就一直等，来客照常上门；人已经在山上的不会再来一个', () => {
    const s = upTo('yangxiong')
    s.buildings.gate = 1
    s.heroes.push({ ...s.heroes[0], id: s.nextHeroId++, who: 'xiezhen', name: '解珍', inParty: false })
    expect(startExpedition(s, 'altar', 10)).toBe(true)
    storyTick(s, 5)
    expect(s.matter).toBe('dengzhou')
    s.expedition = null
    // 等多久都还在，来客也照样来
    s.visitorTimer = 1
    storyTick(s, 2)
    tick(s, 3000)
    storyTick(s, 1)
    expect(s.matter).toBe('dengzhou')
    expect(s.visitor).not.toBeNull()
    expect(done(s, 'dengzhou')).toBe(false)
    play(s)
    expect(done(s, 'dengzhou')).toBe(true)
    expect(s.heroes.filter((h) => h.who === 'xiezhen')).toHaveLength(1)
    expect(has(s, 'gudasao')).toBe(true)
  })

  it('走投无路来投的可以不收，过一阵还会再来问', () => {
    const s = upTo('yangxiong')
    s.marches.altar = 1
    storyTick(s, 1)
    expect(s.matter).toBe('dengzhou')
    expect(currentMatter(s)!.options).toHaveLength(2)
    chooseMatter(s, 1)
    expect(has(s, 'xiezhen')).toBe(false)
    expect(nextArc(s)).toBeNull()
    tick(s, 601)
    expect(nextArc(s)?.id).toBe('dengzhou')
  })
})

describe('祝家庄', () => {
  it('杨雄石秀来报信之前去不得；没有内应，栾廷玉凶得多', () => {
    const s = upTo('qixing')
    s.buildings.gate = 1
    expect(mapUnlocked(s, 'altar')).toBe(false)
    play(s)
    expect(has(s, 'shixiu')).toBe(true)
    expect(mapUnlocked(s, 'altar')).toBe(true)
    const boss = MAPS.altar.legend[MAPS.altar.boss]
    const plain = MONSTERS.keeper.stats
    expect(keyMissing(s, 'altar')).toBeTruthy()
    expect(mapFoes(s, 'altar', boss, true)[0].stats.atk).toBeGreaterThan(plain.atk * 1.5)
    // 小怪不受影响
    expect(mapFoes(s, 'altar', MAPS.altar.legend.a, false)[0].stats).toEqual(MONSTERS.husk.stats)
    // 打过一回，登州那伙人才来；收下他们，庄门就从里头开
    expect(nextArc(s)).toBeNull()
    expect(startExpedition(s, 'altar', 10)).toBe(true)
    s.expedition = null
    expect(agenda(s)[0]).toContain('内应')
    play(s)
    expect(keyMissing(s, 'altar')).toBeNull()
    expect(mapFoes(s, 'altar', boss, true)[0].stats).toEqual(plain)
  })

  it('打下祝家庄：时迁、扈三娘、李应上山，公孙胜告假回乡', () => {
    const s = upTo('zhujia')
    for (const id of ['shiqian', 'husanniang', 'liying']) expect(has(s, id), id).toBe(true)
    play(s)
    const g = hero(s, 'gongsunsheng')
    expect(g.away).toBe(true)
    expect(g.inParty).toBe(false)
    expect(isAway(s, g)).toBe(true)
    expect(toggleParty(s, g.id)).toBe(false)
    expect(defenders(s)).not.toContain(g)
  })
})

describe('高唐州', () => {
  it('公孙胜不在阵上，高廉的妖法破不了；派人去蓟州请回来', () => {
    const s = upTo('leave')
    const boss = MAPS.valley.legend[MAPS.valley.boss]
    expect(mapFoes(s, 'valley', boss, true)[0].stats.atk).toBe(MONSTERS.envoy.stats.atk * 2)
    const e = openErrands(s).find((x) => x.id === 'fetch')!
    expect(e).toBeTruthy()
    const runner = s.heroes.find((h) => !h.inParty && !h.away)!
    expect(startErrand(s, 'fetch', hero(s, 'gongsunsheng').id)).toBe(false) // 他自己就不在
    expect(startErrand(s, 'fetch', runner.id)).toBe(true)
    expect(isAway(s, runner)).toBe(true)
    expect(toggleParty(s, runner.id)).toBe(false)
    expect(openErrands(s).some((x) => x.id === 'fetch')).toBe(false)
    tick(s, e.seconds - 1)
    storyTick(s, 1)
    expect(done(s, 'errand:fetch')).toBe(false)
    tick(s, 1) // 离线的时候差事也在走
    play(s)
    expect(isAway(s, runner)).toBe(false)
    const g = hero(s, 'gongsunsheng')
    expect(g.away).toBeUndefined()
    // 人回来了还得点他出战
    expect(keyMissing(s, 'valley')).toBeTruthy()
    for (const h of party(s)) h.inParty = false
    expect(toggleParty(s, g.id)).toBe(true)
    expect(keyMissing(s, 'valley')).toBeNull()
    expect(mapFoes(s, 'valley', boss, true)[0].stats).toEqual(MONSTERS.envoy.stats)
  })

  it('路上撞见打铁的汤隆：请他上山，他自己先回去，下回就碰不上了', () => {
    const s = upTo('back')
    s.buildings.gate = 1
    delete s.mapsCleared.valley
    expect(startExpedition(s, 'valley', 30)).toBe(true)
    const e = s.expedition!
    // 头一处奇遇一定是他
    const at = Object.entries(e.tiles!).find(([, ch]) => ch === 'e')![0].split(',').map(Number)
    e.x = at[0] - 1
    e.y = at[1]
    e.tiles![`${e.x},${e.y}`] = '.'
    expect(move(s, 1, 0).kind).toBe('event')
    expect(e.event).toBe('smith')
    const n = party(s).length
    const r = chooseRoad(s, 0)!
    expect(r.gains).toContain('汤隆上山入伙')
    expect(has(s, 'tanglong')).toBe(true)
    expect(party(s)).toHaveLength(n)
    expect(hero(s, 'tanglong').inParty).toBe(false)
    s.expedition = null
    for (let i = 0; i < 5; i++) {
      startExpedition(s, 'valley', 30)
      const x = s.expedition!
      for (const [k, ch] of Object.entries(x.tiles!)) {
        if (ch !== 'e') continue
        const [cx, cy] = k.split(',').map(Number)
        x.x = cx - 1; x.y = cy
        if (x.tiles![`${x.x},${x.y}`] === undefined && MAPS.valley.grid[cy][cx - 1] === '#') continue
        x.tiles![`${x.x},${x.y}`] = '.'
        if (move(s, 1, 0).kind === 'event') { expect(x.event).not.toBe('smith'); delete x.event }
      }
      s.expedition = null
    }
  })
})

describe('有名有姓的官兵', () => {
  it('何涛不等山门、不看风声也会来；打退了才轮到黄安', () => {
    const s = upTo('qixing')
    s.heat = 0
    expect(s.buildings.gate).toBe(0)
    expect(pendingCampaign(s)?.id).toBe('hetao')
    heatTick(s, 400)
    expect(s.raid?.who).toBe('hetao')
    expect(raidInfo(s)!.name).toContain('何涛')
    expect(scoutRaid(s)!.foes[0]).toMatchObject({ name: '何涛', boss: true })
    // 打输了他还来
    for (const h of s.heroes) h.inParty = false
    s.heroes.length = 0
    expect(fightRaid(s)!.win).toBe(false)
    expect(s.campaign).toBe(0)
    const t = upTo('qixing')
    heatTick(t, 400)
    const r = fightRaid(t)!
    expect(r.win).toBe(true)
    expect(r.text).toContain('芦苇荡')
    expect(done(t, 'camp:hetao')).toBe(true)
    expect(pendingCampaign(t)?.id).toBe('huangan')
    // 白胜还在济州大牢里：打退何涛之后可以派人去救
    expect(openErrands(t).map((e) => e.id)).toContain('jail')
  })

  it('连环马：没有钩镰枪冲不动；汤隆献计、时迁盗甲、徐宁上山之后才破得了', () => {
    const s = upTo('chaijin')
    expect(pendingCampaign(s)?.id).toBe('huyan')
    const armor = ERRANDS.find((e) => e.id === 'armor')!
    s.heroes = s.heroes.filter((h) => h.who !== 'tanglong')
    expect(openErrands(s)).not.toContain(armor) // 没有汤隆献计，想不到这一步
    expect(agenda(s).join()).toContain('钩镰枪')
    drill(s, 7)
    s.raid = { tier: 3, who: 'huyan', stage: 2, eta: 0 }
    const before = scoutRaid(s, 12)!.odds
    s.saga.xuning = s.time
    const after = scoutRaid(s, 12)!.odds
    expect(before).toBeLessThan(0.2)
    expect(after).toBeGreaterThan(0.8)
    // 盗甲非时迁去不可
    delete s.saga.xuning
    s.raid = null
    const t = upTo('chaijin')
    const crew = errandCrew(t, armor)
    expect(crew.map((h) => h.who)).toEqual(['shiqian'])
    expect(startErrand(t, 'armor', t.heroes.find((h) => h.who === 'linchong')!.id)).toBe(false)
  })

  it('破了连环马：凌振被擒，三山来请，青州才去得；打下青州呼延灼归降', () => {
    const s = upTo('xuning')
    s.buildings.gate = 1
    expect(mapUnlocked(s, 'backhill')).toBe(false)
    s.raid = { tier: 3, who: 'huyan', stage: 2, eta: 0 }
    drill(s, 9)
    expect(fightRaid(s)!.win).toBe(true)
    play(s)
    for (const id of ['lingzhen', 'luzhishen', 'yangzhi', 'wusong']) expect(has(s, id), id).toBe(true)
    expect(mapUnlocked(s, 'backhill')).toBe(true)
    expect(has(s, 'huyanzhuo')).toBe(false)
    s.mapsCleared.backhill = true
    play(s)
    for (const id of ['huyanzhuo', 'sunerniang', 'zhangqing', 'caozheng']) expect(has(s, id), id).toBe(true)
    expect(nextArc(s)).toBeNull()
  })
})

describe('卷一　立寨', () => {
  /** 演到某一幕摆上厅来，停在还没拿主意的时候 */
  const before = (arc: string, prep?: (s: GameState) => void) => {
    const s = start()
    for (let i = 0; i < 60; i++) {
      storyTick(s, 1)
      if (s.matter === arc) return s
      if (s.matter) { settle(s); continue }
      tick(s, 100)
      if (done(s, 'lizhai')) s.buildings.array = 1
      prep?.(s)
    }
    throw new Error(`没等到 ${arc}`)
  }
  /** 拨到头一个冬天的某个月（十月、冬月、腊月） */
  const toWinter = (s: GameState, month: 10 | 11 | 12) => { s.time = (SEASON_DAYS + (month - 10) * 30 + 1) * DAY_SECONDS }

  it('寨规三条路都记下；立了规矩自己坏了，山上的人看在眼里', () => {
    const a = before('lizhai'); const gw = a.goodwill
    chooseMatter(a, 0)
    expect([deed(a, '寨规'), a.goodwill]).toEqual(['spare', gw + 5])
    const b = before('lizhai')
    chooseMatter(b, 1)
    expect([deed(b, '寨规'), b.trade]).toEqual(['toll', 8])
    const c = before('lizhai'); const stone = c.res.stone
    chooseMatter(c, 2)
    expect([deed(c, '寨规'), c.res.stone, c.goodwill]).toEqual(['all', stone + 15, gw - 5])
    // 说了不动穷苦人，又去劫逃荒的
    a.waylays = 1
    a.waylay = 'refugees'
    const loyal = a.heroes.map((h) => h.loyalty)
    for (let i = 0; i < 40 && a.waylay; i++) { const r = resolveWaylay(a, 'force'); if (r && !r.ok) a.waylay = 'refugees' }
    expect(a.heroes.map((h) => h.loyalty)).toEqual(loyal.map((n) => n - 2))
  })

  it('酒店：黑店来钱、招风声；客栈养商路。开了黑店，日后柜上有一笔不该有的账', () => {
    const a = before('zhugui'); const stone = a.res.stone
    chooseMatter(a, 0)
    expect([deed(a, '酒店'), a.res.stone, a.heat]).toEqual(['black', stone + 25, 3])
    tick(a, 300)
    for (let i = 0; i < 10 && !done(a, 'guest'); i++) { storyTick(a, 1); if (a.matter === 'guest') { const warn = warnSeconds(a); chooseMatter(a, 2); expect(warnSeconds(a)).toBe(warn + 60) } else if (a.matter) settle(a) }
    expect(deed(a, '柜上')).toBe('spy')
    const b = before('zhugui')
    chooseMatter(b, 1)
    expect([deed(b, '酒店'), b.trade, b.heat]).toEqual(['inn', 8, 0])
    tick(b, 400)
    expect(ARCS.find((x) => x.id === 'guest')!.when(b)).toBe(false)
  })

  it('水泊归谁：不许打鱼，阮家兄弟上山时还记着；随便打，他们心里向着你', () => {
    const ruan = (pick: number) => {
      const s = before('fish')
      chooseMatter(s, pick)
      for (let i = 0; i < 30 && !done(s, 'qixing'); i++) { storyTick(s, 1); if (s.matter) settle(s); else { tick(s, 100); s.buildings.hall = 1 } }
      return hero(s, 'ruanxiaoer').loyalty
    }
    const base = ruan(1)
    expect(ruan(0)).toBe(base - 15)
    expect(ruan(2)).toBe(base + 10)
  })

  it('卷一的节点：寨规、酒店、渔户、林冲四件事都拿了主意才算过；没过，晁盖不来', () => {
    const s = before('linchong')
    s.buildings.hall = 1
    expect(done(s, 'vol1')).toBe(false)
    expect(ARCS.find((x) => x.id === 'qixing')!.when(s)).toBe(false)
    chooseMatter(s, 0)
    storyTick(s, 1)
    expect(done(s, 'vol1')).toBe(true)
    expect(s.chronicle).toContain('vol1')
    expect(s.matter).toBe('qixing')
    // 打发林冲走也算拿了主意
    const t = before('linchong')
    chooseMatter(t, 3)
    storyTick(t, 1)
    expect(done(t, 'vol1')).toBe(true)
  })

  it('林冲的家眷：他信得过你才开口；派了人，娘子接得上山；拖着不办，等来的是一封迟了的信', () => {
    const asked = () => { const s = before('linchong'); chooseMatter(s, 2); tick(s, 130); storyTick(s, 1); expect(s.matter).toBe('letter'); return s }
    const a = asked()
    chooseMatter(a, 0)
    expect(openErrands(a).map((e) => e.id)).toEqual(['wife'])
    startErrand(a, 'wife', errandCrew(a, ERRANDS.find((e) => e.id === 'wife')!)[0].id)
    tick(a, 300)
    const lin = hero(a, 'linchong').loyalty
    play(a)
    expect([deed(a, '林娘子'), hero(a, 'linchong').loyalty]).toEqual(['saved', lin + 30])
    // 接上来了，往后不会再有那封信
    a.buildings.hall = 1
    play(a); tick(a, 200); play(a)
    expect(done(a, 'qixing') && !done(a, 'late')).toBe(true)
    const b = asked()
    chooseMatter(b, 1)
    expect(deed(b, '林娘子')).toBe('wait')
    b.buildings.hall = 1
    play(b); tick(b, 200)
    const cold = hero(b, 'linchong').loyalty
    play(b)
    expect([deed(b, '林娘子'), hero(b, 'linchong').loyalty]).toEqual(['late', cold - 15])
    // 要投名状的，林冲信不过你，这话他不会开口
    const c = before('linchong')
    chooseMatter(c, 1)
    tick(c, 500)
    expect(ARCS.find((x) => x.id === 'letter')!.when(c)).toBe(false)
  })

  it('头一个冬天：逃荒的人到了金沙滩，四条路', () => {
    const s = upTo('linchong')
    expect(ARCS.find((x) => x.id === 'winter')!.when(s)).toBe(false)
    toWinter(s, 10)
    storyTick(s, 1)
    expect(s.matter).toBe('winter')
    expect(currentMatter(s)!.options).toHaveLength(4)
    const [pop, gw] = [s.population, s.goodwill]
    s.buildings.hut = 10
    chooseMatter(s, 0)
    expect([s.population, s.goodwill, deed(s, '过冬')]).toEqual([pop + 3, gw + 6, 'open'])
  })

  it('冰封水泊：冬月湖面冻实，预备了的好打；不许渔户打鱼的请不动人；使了钱就没有这一仗', () => {
    const frozen = (fish: number) => {
      const s = before('fish'); chooseMatter(s, fish); play(s); tick(s, 100); play(s)
      toWinter(s, 10); play(s)
      expect(pendingCampaign(s)).toBeNull()
      toWinter(s, 11); storyTick(s, 1)
      expect(s.matter).toBe('ice')
      return s
    }
    // 林冲一条枪就够打发这些土兵，比的是他没上山、只有杜迁宋万朱贵守寨的时候
    const march = (s: GameState) => { s.heroes = s.heroes.filter((h) => h.who !== 'linchong'); for (let i = 0; i < 3000 && !s.raid; i++) heatTick(s, 1); return s.raid }
    // 不预备：土兵凶得多
    const a = frozen(1)
    chooseMatter(a, 4)
    expect(pendingCampaign(a)).toBe(ICE)
    expect(march(a)?.who).toBe('ice')
    expect(raidKeyMissing(a)).toContain('冰面')
    const bare = scoutRaid(a, 40)!.odds
    // 凿了冰
    const b = frozen(1)
    chooseMatter(b, 0)
    march(b)
    expect(raidKeyMissing(b)).toBeNull()
    expect(scoutRaid(b, 40)!.odds).toBeGreaterThan(bare)
    const campaign = b.campaign
    b.heroes.forEach((h) => { h.level = 12 })
    expect(fightRaid(b)!.win).toBe(true)
    expect([done(b, 'camp:ice'), b.campaign]).toEqual([true, campaign])
    expect(pendingCampaign(b)).toBeNull()
    // 渔户：许他们打鱼的肯来指路，不许的请不动
    expect(currentMatter(frozen(2))!.options[2].can!(a)).toBe(true)
    const banned = frozen(0)
    expect(chooseMatter(banned, 2)).toBeNull()
    // 使钱
    chooseMatter(banned, 3)
    expect(deed(banned, '冰')).toBe('bribe')
    expect(march(banned)).toBeNull()
    // 开了春冰就化了
    const c = frozen(1)
    chooseMatter(c, 4)
    c.time = SEASON_DAYS * 2 * DAY_SECONDS + 10
    expect(calendar(c.time).season).toBe('spring')
    expect(pendingCampaign(c)).toBeNull()
  })
})

describe('议事和老存档', () => {
  it('议事只说眼下最要紧的一步', () => {
    const s = start()
    expect(agenda(s)[0]).toContain('酒店')
    s.buildings.array = 1
    expect(agenda(s)[0]).toContain('聚义厅')
    s.buildings.hall = 1
    expect(agenda(s)[0]).toContain('山门')
    s.buildings.gate = 1
    expect(agenda(s)[0]).toContain('祝家庄')
    expect(agenda(upTo('leave')).join()).toContain('公孙胜')
  })

  it('重排之前的存档：第一、第三张图对调，路上的队伍叫回来，没演过的几幕照常补上', () => {
    const s = upTo('yangxiong') as GameState & Record<string, unknown>
    s.version = 3
    s.mapsCleared = { backhill: true }
    s.chronicle = ['seize', 'backhill']
    for (const k of ['saga', 'errands', 'marches', 'campaign']) delete s[k]
    s.buildings.gate = 1
    s.heroes[0].inParty = true
    s.expedition = { mapId: 'valley', x: 1, y: 1, seen: {}, cleared: {}, ration: 7, loot: {}, steps: 3 }
    const ration = s.res.ration
    migrateSave(s)
    expect(s.version).toBe(4)
    expect(s.mapsCleared).toEqual({ altar: true })
    expect(s.chronicle).toEqual(['seize', 'altar'])
    expect(s.expedition).toBeNull()
    expect(s.res.ration).toBe(ration + 7)
    const n = s.heroes.length
    play(s)
    // 林冲他们已经在山上，不会重复；祝家庄打过了，登州那伙人和时迁他们照样补上
    expect(s.heroes.filter((h) => h.who === 'linchong')).toHaveLength(1)
    expect(s.heroes.length).toBeGreaterThan(n)
    expect(has(s, 'shiqian')).toBe(true)
    expect(scout).toBeTypeOf('function')
  })
})

describe('旧存档对上主线', () => {
  /** 主线重排之前的存档：好汉凭名望上山，主线一幕都没记 */
  function old(ids: string[], cleared: string[]) {
    const s = newGame(5)
    s.seized = true
    rich(s)
    Object.assign(s.buildings, { hut: 9, array: 1, hall: 1, gate: 1 })
    for (const id of ids) { const d = HEROES.find((x) => x.id === id)!; joinHero(s, d, d.cls, false) }
    for (const m of cleared) s.mapsCleared[m] = true
    return s
  }
  const ids = ['chaijin', 'guansheng', 'linchong', 'wusong', 'huyanzhuo', 'gongsunsheng', 'huarong']

  it('过去的几幕不再演，同伙补齐；没到时候的人离山，留着等级兵甲', () => {
    const s = old(ids, ['altar'])
    hero(s, 'chaijin').level = 3
    s.visitor = 'arc:lizhai'
    expect(alignOldSave(s)).toBe(true)
    for (const id of ['lizhai', 'zhugui', 'linchong', 'qixing', 'yangxiong', 'dengzhou']) expect(done(s, id)).toBe(true)
    for (const id of ['duqian', 'zhugui', 'chaogai', 'shixiu', 'gudasao']) expect(has(s, id)).toBe(true)
    expect(s.heroes.filter((h) => h.away).map((h) => h.who)).toEqual(['chaijin', 'wusong', 'huyanzhuo'])
    expect(party(s).map((h) => h.who)).toEqual(['guansheng', 'linchong', 'gongsunsheng', 'huarong'])
    expect([s.heat, s.visitor]).toEqual([0, null])
    expect(new Set(s.heroes.map((h) => h.who)).size).toBe(s.heroes.length)
    storyTick(s, 1)
    expect(s.matter).toBe('zhujia')
    // 打下高唐州，柴进带着原来的等级回来
    s.saga.zhujia = s.saga.leave = 0
    s.mapsCleared.valley = true
    acceptArc(s, ARCS.find((a) => a.id === 'chaijin')!)
    expect(isAway(s, hero(s, 'chaijin'))).toBe(false)
    expect(hero(s, 'chaijin').level).toBe(3)
  })

  it('对过一回就不再动；三处都打下的，主线走得到头', () => {
    for (const cleared of [[], ['altar'], ['altar', 'valley'], ['altar', 'valley', 'backhill']]) {
      const s = old(ids, cleared)
      expect(alignOldSave(s)).toBe(true)
      const before = JSON.stringify(s)
      expect(alignOldSave(s)).toBe(false)
      expect(JSON.stringify(s)).toBe(before)
      if (cleared.length < 3) continue
      expect(s.heroes.some((h) => h.away)).toBe(false)
      play(s)
      expect(nextArc(s)).toBeNull()
      expect(agenda(s)[0]).toContain('还没有写到')
    }
  })

  it('照新主线玩的存档一点不动', () => {
    // 柜上的账、林冲的家眷、过冬和冰上那几幕看的是当初怎么选、到没到时令，另有各自的测试
    for (const a of ARCS.filter((x) => !['guest', 'letter', 'wife', 'winter', 'ice'].includes(x.id))) {
      const s = upTo(a.id)
      const before = JSON.stringify(s)
      expect(alignOldSave(s), a.id).toBe(false)
      expect(JSON.stringify(s)).toBe(before)
    }
  })
})

describe('和别的来客', () => {
  it('主线的一幕和山门外的来客各走各的：谁也不挡谁', () => {
    const s = start()
    s.visitor = 'refugee'
    storyTick(s, 1)
    expect([s.matter, s.visitor]).toEqual(['lizhai', 'refugee'])
    expect(currentMatter(s)!.title).toBe('草厅三把椅子')
    expect(currentVisitor(s)!.id).toBe('refugee')
    // 正等着议的一幕不会被下一幕顶掉；打发了来客，那一幕还在
    s.buildings.array = 1
    storyTick(s, 1)
    chooseVisitor(s, 2)
    expect([s.matter, s.visitor]).toEqual(['lizhai', null])
    // 议过了，下一幕才摆上来
    chooseMatter(s, 0)
    storyTick(s, 1)
    expect(s.matter).toBe('zhugui')
  })

  it('老存档里占着来客位置的一幕，挪到聚义厅里等着议', () => {
    const s = start()
    s.visitor = 'arc:lizhai'
    migrateSave(s)
    expect([s.matter, s.visitor]).toEqual(['lizhai', null])
  })
})

describe('人心', () => {
  it('心气高的好汉闲着就往下落，出战的和名望低的不落；赏赐花钱帛，名头越大越贵', () => {
    const s = upTo('linchong')
    const lin = hero(s, 'linchong')
    const du = hero(s, 'duqian')
    lin.inParty = false
    loyaltyTick(s, LOYALTY.drift * 5)
    expect(Math.round(lin.loyalty)).toBe(40)
    expect(du.loyalty).toBe(90)
    lin.inParty = true
    loyaltyTick(s, LOYALTY.drift * 5)
    expect(Math.round(lin.loyalty)).toBe(40)
    expect(giftCost(lin).stone!).toBeGreaterThan(giftCost(du).stone!)
    const stone = s.res.stone
    expect(gift(s, lin.id)).toBe(true)
    expect(Math.round(lin.loyalty)).toBe(55)
    expect(s.res.stone).toBe(stone - giftCost(lin).stone!)
    s.res.stone = 0
    expect(canGift(s, lin)).toBe(false)
    expect(mood(lin)).toBe('安分')
  })

  it('人心落到底有人按刀：数完日子就火并；中间安抚住了就没事', () => {
    const s = upTo('linchong')
    const lin = hero(s, 'linchong')
    lin.loyalty = 19
    loyaltyTick(s, 1)
    expect(s.unrest).toMatchObject({ hero: lin.id, left: LOYALTY.fuse })
    expect(uneasy(s)).toEqual([lin])
    expect(mood(lin)).toBe('按刀')
    gift(s, lin.id)
    loyaltyTick(s, 1)
    expect(s.unrest).toBeNull()
    lin.loyalty = 10
    loyaltyTick(s, 1)
    s.res.wood = 4321 // 按刀之后做的事，火并了都不算数
    loyaltyTick(s, LOYALTY.fuse)
    expect(s.coup).toBe('林冲')
    // 火并了就停在这里
    loyaltyTick(s, 999)
    expect(wake(s)).toBe(true)
    expect(s.coup).toBeNull()
    expect(s.unrest).toBeNull()
    expect(s.res.wood).not.toBe(4321)
    expect(hero(s, 'linchong').loyalty).toBe(LOYALTY.uneasy + 5)
    expect(wake(s)).toBe(false)
  })

  it('跟着打胜仗涨，吃败仗、守不住山寨落；人不在山上的动不了手；老存档里的人从中间算起', () => {
    const s = upTo('leave')
    const g = hero(s, 'gongsunsheng')
    g.loyalty = 5
    loyaltyTick(s, 10)
    expect(s.unrest).toBeNull()
    const old = upTo('linchong') as GameState & Record<string, unknown>
    for (const h of old.heroes) delete (h as unknown as Record<string, unknown>).loyalty
    for (const k of ['unrest', 'coup']) delete old[k]
    migrateSave(old)
    expect(old.heroes.every((h) => h.loyalty === LOYALTY.plain)).toBe(true)
    expect(old.coup).toBeNull()
    const t = upTo('qixing')
    const before = hero(t, 'chaogai').loyalty
    heatTick(t, 400)
    expect(fightRaid(t)!.win).toBe(true)
    expect(hero(t, 'chaogai').loyalty).toBe(before + LOYALTY.repel)
  })
})

describe('剪径', () => {
  /** 掷到想要的结果为止：换种子重来 */
  const until = (make: () => GameState, how: 'force' | 'trick' | 'toll' | 'pass', ok: boolean) => {
    for (let seed = 1; seed < 400; seed++) {
      const s = make()
      s.seed = seed
      const r = resolveWaylay(s, how)!
      if (r.ok === ok) return { s, r }
    }
    throw new Error('掷不出来')
  }
  // 头一趟下山必成，所以这里都当作不是头一趟
  const facing = (s: GameState, id: string) => { s.waylay = id; s.waylayCd = 0; s.waylays ||= 1; return s }

  it('开场：盘缠不够立寨，头一趟下山是好下手的粮车；立寨前不用等，立寨后路上要清静一阵', () => {
    const s = newGame(5)
    expect(seizeCamp(s)).toBe(false)
    expect(meet(s)?.id).toBe('grain')
    expect(lead(s, 'force').name).toBe('杜迁')
    expect(blocked(s, currentMark(s)!, 'trick')).toContain('酒店')
    // 粮车难处 9，杜迁本事 2：基数 7，三颗骰子加起来够 7 点就成（216 种里 196 种）
    expect(baseOf(s, currentMark(s)!, 'force')).toBe(7)
    expect(odds(s, currentMark(s)!, 'force')).toBeCloseTo(196 / 216)
    expect(throwOk([3, 2, 2], 7)).toBe(true)
    expect(throwOk([3, 2, 1], 7)).toBe(false)
    const { s: won, r } = until(() => facing(newGame(5), 'grain'), 'force', true)
    expect(r.roll!.dice.reduce((a, b) => a + b)).toBe(r.roll!.die)
    expect(r.roll!.die).toBeGreaterThanOrEqual(r.roll!.base)
    expect(won.res.grain).toBe(15 + 16)
    // 头一趟不叫人空手回去：哪颗种子都成
    for (let seed = 1; seed < 40; seed++) { const n = newGame(seed); meet(n); expect(resolveWaylay(n, 'force')!.ok).toBe(true) }
    expect(won.waylay).toBeNull()
    expect(canWaylay(won)).toBe(true)
    const t = facing(start(), 'grain')
    resolveWaylay(t, 'pass')
    expect(canWaylay(t)).toBe(false)
    tick(t, WAYLAY.rest)
    expect(canWaylay(t)).toBe(true)
  })

  it('四种做法：硬劫全拿、涨风声、伤商路；讲数只收四成、养商路；放行什么也不拿；没成就空手', () => {
    const base = () => facing(start(), 'silk')
    const f = until(base, 'force', true)
    expect(f.r.loot).toEqual(lootOf(base(), MARKS.find((m) => m.id === 'silk')!))
    expect(f.s.heat).toBe(3)
    const lose = until(base, 'force', false)
    expect(lose.r.loot).toEqual({})
    const withTrade = () => { const s = base(); s.trade = 10; return s }
    expect(until(withTrade, 'force', true).s.trade).toBe(10 + WAYLAY.tradeForce)
    const toll = until(withTrade, 'toll', true)
    expect(toll.r.loot.stone).toBe(Math.round(lootOf(withTrade(), MARKS.find((m) => m.id === 'silk')!).stone! * WAYLAY.tollCut))
    expect(toll.s.trade).toBe(10 + WAYLAY.tradeToll)
    expect(toll.s.heat).toBe(0)
    const p = base()
    const r = resolveWaylay(p, 'pass')!
    expect(r.roll).toBeUndefined()
    expect(p.trade).toBe(WAYLAY.tradePass)
    // 官差不同强人讲数
    expect(blocked(facing(start(), 'tax'), MARKS.find((m) => m.id === 'tax')!, 'toll')).toBeTruthy()
  })

  it('带队的人本事越大把握越大；商路日日有买路钱，商路旺了阔客多、油水厚', () => {
    const s = upTo('linchong')
    expect(lead(s, 'force').name).toBe('林冲')
    expect(lead(upTo('qixing'), 'trick').name).toBe('吴用')
    const silk = MARKS.find((m) => m.id === 'silk')!
    expect(odds(s, silk, 'force')).toBeGreaterThan(odds(start(), silk, 'force'))
    // 买路钱：同样的山寨，有商路的比没商路的多进账（月例两边一样发）
    const quiet = JSON.parse(JSON.stringify(s)) as GameState
    quiet.trade = 0
    s.trade = 50
    tick(s, 100)
    tick(quiet, 100)
    expect(s.res.stone - quiet.res.stone).toBeCloseTo(50 * WAYLAY.tradeIncome * 100, 3)
    const poor = start()
    expect(lootOf(s, silk).stone!).toBeGreaterThan(lootOf(poor, silk).stone!)
  })

  it('好汉各有脾气：劫穷人林冲看不惯，放过去晁盖敬你；有油水不敢动刘唐嫌你；劫官差阮小七叫好', () => {
    const s = upTo('qixing')
    const lv = (id: string) => hero(s, id).loyalty
    let lin = lv('linchong'); let chao = lv('chaogai')
    facing(s, 'refugees')
    const robbed = until(() => JSON.parse(JSON.stringify(s)) as GameState, 'force', true)
    expect(hero(robbed.s, 'linchong').loyalty).toBe(lin - WAYLAY.taste)
    expect(robbed.r.sways.find((w) => w.name === '林冲')?.why).toContain('穷人')
    resolveWaylay(s, 'pass')
    expect(lv('chaogai')).toBe(chao + WAYLAY.like)
    expect(lv('linchong')).toBe(lin)
    facing(s, 'silk')
    const liu = lv('liutang')
    resolveWaylay(s, 'pass')
    expect(lv('liutang')).toBe(liu - WAYLAY.taste)
    facing(s, 'tax')
    const q = until(() => JSON.parse(JSON.stringify(s)) as GameState, 'force', true)
    expect(hero(q.s, 'ruanxiaoqi').loyalty).toBe(lv('ruanxiaoqi') + WAYLAY.like)
    // 小恩小惠买不来归心：人心过了这条线，看得惯也不再涨
    hero(s, 'ruanxiaoqi').loyalty = WAYLAY.likeCap
    expect(until(() => JSON.parse(JSON.stringify(s)) as GameState, 'force', true).r.sways.some((w) => w.name === '阮小七')).toBe(false)
    expect(q.s.heat).toBe(Math.min(100, s.heat + 12))
    void lin; void chao; lin = 0; chao = 0
  })

  it('杨志只路过一回：劝得住就留下（林冲不乐意）；夺了担子结仇，三山聚义他不来；放他走，日后上山先向着你', () => {
    const at = () => facing(upTo('linchong'), 'yangzhi')
    const stay = until(at, 'toll', true)
    expect(hero(stay.s, 'yangzhi').loyalty).toBe(40)
    expect(stay.r.sways[0]).toMatchObject({ name: '林冲', n: -4 })
    const gone = until(at, 'toll', false)
    expect(gone.s.heroes.some((h) => h.who === 'yangzhi')).toBe(false)
    expect(gone.s.saga['met:yangzhi']).toBeTruthy()
    const foe = until(at, 'force', true).s
    expect(foe.saga['foe:yangzhi']).toBe(1)
    const friend = at()
    resolveWaylay(friend, 'pass')
    for (const [s, there, loyal] of [[foe, false, 0], [friend, true, 15]] as const) {
      const a = ARCS.find((x) => x.id === 'sanshan')!
      const before = HEROES.find((d) => d.id === 'yangzhi')!
      acceptArc(s, a)
      expect(s.heroes.some((h) => h.who === 'yangzhi')).toBe(there)
      if (there) expect(hero(s, 'yangzhi').loyalty).toBe(startLoyalty(before) + loyal)
    }
  })
})
