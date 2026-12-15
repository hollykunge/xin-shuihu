import { describe, expect, it } from 'vitest'
import { canRecruitHero, heroesInReach, isAway, maxHeroes, migrateSave, newGame, party, recruit, seatsTaken, seizeCamp, tick, toggleParty } from './camp'
import { HEROES, LOYALTY, MAPS, MONSTERS, SAGA_HEROES } from './data'
import { ROAD_EVENTS } from './events'
import { chooseRoad, mapFoes, mapUnlocked, move, scout, startExpedition } from './explore'
import { CAMPAIGNS, defenders, fightRaid, heatTick, pendingCampaign, raidInfo, scoutRaid } from './raid'
import { agenda, ARCS, done, ERRANDS, errandBlocked, errandCrew, keyMissing, nextArc, openErrands, startErrand } from './saga'
import { canGift, gift, giftCost, loyaltyTick, mood, uneasy, wake } from './loyalty'
import { chooseVisitor, currentVisitor, storyTick } from './story'
import type { GameState } from './types'

const has = (s: GameState, id: string) => s.heroes.some((h) => h.who === id)
const hero = (s: GameState, id: string) => s.heroes.find((h) => h.who === id)!
const rich = (s: GameState) => { s.res = { wood: 9999, grain: 9999, iron: 9999, stone: 9999, ration: 200, core: 99 } }

/** 把眼下到了时候的各幕都应下（走来客那张卡，和界面一样） */
function play(s: GameState) {
  for (let i = 0; i < 20; i++) {
    storyTick(s, 1)
    if (!s.visitor?.startsWith('arc:')) return
    chooseVisitor(s, 0)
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
  s.res.wood = 5
  seizeCamp(s)
  rich(s)
  return s
}

/** 一幕一幕演到某一幕刚演过为止：缺什么建什么，官兵来了当他打退，差事当场办成 */
function upTo(arc: string): GameState {
  const s = start()
  for (let i = 0; i < 200; i++) {
    storyTick(s, 1)
    if (s.visitor?.startsWith('arc:')) chooseVisitor(s, 0)
    if (done(s, arc)) return s
    if (s.visitor || nextArc(s)) continue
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
    expect(currentVisitor(s)!.options).toHaveLength(1) // 随寨的推不掉
    chooseVisitor(s, 0)
    expect(s.heroes.map((h) => h.who)).toEqual(['duqian', 'songwan'])
    expect(s.heroes[0].loyalty).toBe(90)
    s.buildings.array = 1
    play(s)
    expect(has(s, 'zhugui')).toBe(true)
    // 林冲不是当天到的
    play(s)
    expect(s.visitor).toBeNull()
    tick(s, 90)
    storyTick(s, 1)
    expect(s.visitor).toBe('arc:linchong')
    expect(currentVisitor(s)!.options.map((o) => o.label)).toEqual(['留下，坐第四把交椅', '要他纳投名状', '送五十两银子，请他另投别处'])
  })

  it('林冲三条路：痛快留下人心高些；要投名状得一担财物、他心里记着；送客全山寒心，他还会再来', () => {
    const at = () => { const s = upTo('zhugui'); tick(s, 90); storyTick(s, 1); return s }
    const a = at()
    expect(chooseVisitor(a, 0)).toContain('效死力')
    expect(hero(a, 'linchong').loyalty).toBe(45)
    const b = at()
    const stone = b.res.stone
    expect(chooseVisitor(b, 1)).toContain('杨志')
    expect(hero(b, 'linchong').loyalty).toBe(25)
    expect(b.res.stone).toBe(stone + 20)
    const c = at()
    const before = c.heroes.map((h) => h.loyalty)
    chooseVisitor(c, 2)
    expect(has(c, 'linchong')).toBe(false)
    expect(c.heroes.map((h) => h.loyalty)).toEqual(before.map((n) => n - 5))
    expect(nextArc(c)).toBeNull()
    tick(c, 601)
    expect(nextArc(c)?.id).toBe('linchong')
  })

  it('晁盖七人：留下风声 +35；分钱粮人心高；林冲在山上还要送客，就是书里那个下场', () => {
    const at = () => { const s = upTo('linchong'); s.buildings.hall = 1; storyTick(s, 1); expect(s.visitor).toBe('arc:qixing'); return s }
    const a = at()
    chooseVisitor(a, 0)
    for (const id of ['chaogai', 'wuyong', 'gongsunsheng', 'liutang', 'ruanxiaoer', 'ruanxiaowu', 'ruanxiaoqi']) expect(has(a, id), id).toBe(true)
    expect(a.heat).toBe(55) // 林冲的案底 20，生辰纲 35
    expect(hero(a, 'chaogai').loyalty).toBe(40)
    expect(hero(a, 'linchong').loyalty).toBe(55)
    expect(party(a)).toHaveLength(4)
    const b = at()
    const stone = b.res.stone
    chooseVisitor(b, 1)
    expect(b.res.stone).toBeLessThan(stone * 0.71)
    expect(hero(b, 'chaogai').loyalty).toBe(60)
    const c = at()
    chooseVisitor(c, 2)
    expect(c.coup).toBe('林冲')
    expect(has(c, 'chaogai')).toBe(false)
    // 惊醒：回到开口之前，那七个人还在席上等你说话
    expect(wake(c)).toBe(true)
    expect(c.coup).toBeNull()
    expect(c.visitor).toBe('arc:qixing')
    expect(done(c, 'qixing')).toBe(false)
  })

  it('队伍在山下时不上演；人已经在山上的不会再来一个', () => {
    const s = upTo('yangxiong')
    s.buildings.gate = 1
    s.heroes.push({ ...s.heroes[0], id: s.nextHeroId++, who: 'xiezhen', name: '解珍', inParty: false })
    expect(startExpedition(s, 'altar', 10)).toBe(true)
    storyTick(s, 5)
    expect(s.visitor).toBeNull()
    s.expedition = null
    play(s)
    expect(done(s, 'dengzhou')).toBe(true)
    expect(s.heroes.filter((h) => h.who === 'xiezhen')).toHaveLength(1)
    expect(has(s, 'gudasao')).toBe(true)
  })

  it('走投无路来投的可以不收，过一阵还会再来问', () => {
    const s = upTo('yangxiong')
    s.marches.altar = 1
    storyTick(s, 1)
    expect(s.visitor).toBe('arc:dengzhou')
    expect(currentVisitor(s)!.options).toHaveLength(2)
    chooseVisitor(s, 1)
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

describe('议事和老存档', () => {
  it('议事只说眼下最要紧的一步', () => {
    const s = start()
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

describe('和别的来客', () => {
  it('山门外有人等着，主线的一幕也照样排到前头；那人过一会儿再来', () => {
    const s = start()
    s.visitor = 'refugee'
    storyTick(s, 1)
    expect(s.visitor).toBe('arc:lizhai')
    expect(s.visitorSeen.refugee).toBeUndefined()
    // 正演着的一幕不会被下一幕顶掉
    s.buildings.array = 1
    storyTick(s, 1)
    expect(s.visitor).toBe('arc:lizhai')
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
