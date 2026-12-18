import { describe, expect, it } from 'vitest'
import { simulateBattle, type UnitInit } from './battle'
import {
  addExp, assign, breakthrough, build, buildingCost, canBuild, canForge, canRecruitHero, cookRation, equip, expNeed, fame, forge,
  heroesInReach, heroSkill, heroStats, idlePop, joinHero, maxHeroes, newGame, party, popCap, rates, recruit, recruitHero, seizeCamp, swapParty, tick, toggleParty,
  activeBonds, bondBonus, heroBonds, heroTrait, itemBonus, ownedRelics, ownsRelic,
} from './camp'
import { BONDS, BUILDINGS, BUILDING_ORDER, CLASSES, CLASS_ORDER, HEROES, ITEMS, MAPS, MAP_ORDER, MONSTERS, RELIC_ORDER, SPECS, TRAITS, traitDesc } from './data'
import { ROAD_EVENTS } from './events'
import { woodUse } from './estate'
import {
  atStart, battleStats, cellAt, chooseRoad, currentRoad, findStart, foeUnits, move, relicsLeft, returnHome, roadBlocked, roadChance, roadVisible, scout, shuffleTiles, sight, startExpedition, tileAt,
} from './explore'
import { makeRng } from './rng'
import { ARCS } from './saga'
import type { ClassId, GameState, Hero, TraitDef, TraitKind } from './types'

function rich(): GameState {
  const s = newGame(42)
  s.res = { wood: 9999, grain: 9999, iron: 9999, stone: 9999, ration: 0, core: 9999 }
  seizeCamp(s)
  // 主线的各幕都当作演过了：地图照常开，也不会有人抢在别的来客前头上门（主线自己的测试在 saga.test.ts）
  for (const a of ARCS) s.saga[a.id] = 0
  return s
}

function buildAll(s: GameState) {
  // 按前置顺序反复尝试，直到全部建成
  for (let i = 0; i < 5; i++) for (const id of BUILDING_ORDER) build(s, id)
}

/** 出征，但各处的东西照地图原样摆（平时每趟重排），好走写死的路线 */
function depart(s: GameState, mapId: string, ration: number): boolean {
  const ok = startExpedition(s, mapId, ration)
  if (ok) delete s.expedition!.tiles
  return ok
}

/** 不问名望、不花钱，直接请名册好汉上山（测试用） */
function bring(s: GameState, ...ids: string[]) {
  for (const id of ids) {
    const d = HEROES.find((x) => x.id === id)!
    joinHero(s, d, d.cls)
  }
}

function hero(cls: ClassId, level: number, weapon?: string, armor?: string, realm = 0): UnitInit {
  const h: Hero = { id: 0, name: CLASSES[cls].name, cls, level, realm, exp: 0, hp: 0, inParty: true, loyalty: 65, weapon, armor }
  return { name: h.name, row: CLASSES[cls].row, stats: heroStats(h), skill: heroSkill(h) }
}
const foes = (ids: string[]): UnitInit[] =>
  ids.map((id) => ({ name: MONSTERS[id].name, row: 'front', stats: MONSTERS[id].stats, skill: MONSTERS[id].skill }))

function winRate(allies: UnitInit[], enemies: string[], n = 200): number {
  let wins = 0
  for (let i = 0; i < n; i++) if (simulateBattle(allies, foes(enemies), makeRng(i + 1)).win) wins++
  return wins / n
}

describe('营地', () => {
  it('立寨前不产出，立寨要花钱粮：柴进给的盘缠不够', () => {
    const s = newGame()
    expect(seizeCamp(s)).toBe(false)
    s.res.grain = 20
    s.res.stone = 5
    expect(seizeCamp(s)).toBe(true)
    expect(s.res.stone).toBe(0)
  })

  it('建筑按前置解锁，草庐越建越贵', () => {
    const s = rich()
    expect(canBuild(s, 'field')).toBe(false)
    const before = s.res.wood
    build(s, 'hut')
    const first = before - s.res.wood
    build(s, 'hut')
    expect(before - s.res.wood - first).toBeGreaterThan(first)
    expect(canBuild(s, 'field')).toBe(true)
  })

  it('所有建筑都能沿前置链建成（缺专精的要先请来对应的好汉）', () => {
    const s = rich()
    buildAll(s)
    expect(s.buildings.firearm).toBe(0) // 没有会造炮的人
    for (const id of BUILDING_ORDER) if (!BUILDINGS[id].spec) expect(s.buildings[id], BUILDINGS[id].name).toBeGreaterThan(0)
    bring(s, ...HEROES.map((d) => d.id))
    for (let i = 0; i < 6; i++) buildAll(s)
    for (const id of BUILDING_ORDER) expect(s.buildings[id], BUILDINGS[id].name).toBe(BUILDINGS[id].max)
  })

  it('流民陆续到来，不超过上限，可分配工作并产出', () => {
    const s = rich()
    buildAll(s)
    tick(s, 600)
    expect(s.population).toBe(popCap(s))
    const idle = idlePop(s)
    expect(assign(s, 'woodcutter', idle + 1)).toBe(false)
    expect(assign(s, 'woodcutter', 2)).toBe(true)
    // 砍柴的产出减去修房用掉的木材（开局是秋天，砍柴不多不少）
    const wood = s.res.wood
    const net = rates(s).wood
    expect(net).toBeCloseTo(2 * 0.25 - woodUse(s), 5)
    tick(s, 10)
    expect(s.res.wood).toBeCloseTo(wood + net * 10, 5)
  })

  it('断粮时其他产出大幅下降，资源不会变负', () => {
    const s = rich()
    buildAll(s)
    tick(s, 600)
    s.res.grain = 0
    assign(s, 'woodcutter', 2)
    const wood = s.res.wood
    tick(s, 10)
    expect(s.res.grain).toBe(0)
    expect(s.res.wood - wood).toBeLessThan(2 * 0.25 * 10)
  })

  it('灶房把灵谷做成干粮', () => {
    const s = rich()
    buildAll(s)
    const grain = s.res.grain
    expect(cookRation(s, 10)).toBe(true)
    expect(s.res.ration).toBe(10)
    expect(grain - s.res.grain).toBe(30)
  })
})

describe('好汉与装备', () => {
  it('招募自动入队，队伍最多四人，招募越来越贵', () => {
    const s = rich()
    buildAll(s)
    const stone = s.res.stone
    recruit(s, 'sword')
    const c1 = stone - s.res.stone
    for (const c of ['body', 'talisman', 'pill', 'sword'] as ClassId[]) recruit(s, c)
    expect(s.heroes.length).toBe(5)
    expect(party(s).length).toBe(4)
    expect(stone - s.res.stone).toBeGreaterThan(c1 * 5)
  })

  it('招募来的是无名好汉，名字不重复，也不和名册好汉重名', () => {
    const s = rich()
    buildAll(s)
    for (const c of CLASS_ORDER) recruit(s, c)
    expect(s.heroes.every((h) => h.who === undefined)).toBe(true)
    expect(s.heroes.some((h) => HEROES.some((d) => d.name === h.name))).toBe(false)
    expect(new Set(s.heroes.map((h) => h.name)).size).toBe(s.heroes.length)
  })

  it('画了立绘的好汉都在名册里', () => {
    const files = Object.keys(import.meta.glob('../assets/hr-*.webp'))
    const ids = files.filter((f) => f.includes('/hr-')).map((f) => f.slice(f.indexOf('/hr-') + 4, -5))
    expect(ids.length).toBeGreaterThan(0)
    for (const id of ids) {
      expect(HEROES.some((d) => d.id === id), id).toBe(true)
    }
  })

  it('名册：id 不重复，属性在 1~100 之内，每种专精都有人会', () => {
    expect(new Set(HEROES.map((d) => d.id)).size).toBe(HEROES.length)
    expect(new Set(HEROES.map((d) => d.star)).size).toBe(HEROES.length)
    for (const d of HEROES) {
      for (const v of [d.attrs.str, d.attrs.agi, d.attrs.int, d.fame]) expect(v, d.name).toBeGreaterThanOrEqual(1)
      for (const v of [d.attrs.str, d.attrs.agi, d.attrs.int, d.fame]) expect(v, d.name).toBeLessThanOrEqual(100)
    }
    for (const spec of Object.keys(SPECS)) expect(HEROES.some((d) => d.spec === spec), spec).toBe(true)
    // 每座需要专精的建筑，名册里会这项专精的人够把它盖满
    for (const id of BUILDING_ORDER) {
      const def = BUILDINGS[id]
      if (def.spec) expect(HEROES.filter((d) => d.spec === def.spec).length, def.name).toBeGreaterThanOrEqual(def.specCount ?? def.max)
    }
  })

  it('升级提升属性，经验按曲线扣除', () => {
    const h: Hero = { id: 1, name: 'x', cls: 'sword', level: 1, realm: 0, exp: 0, hp: 70, inParty: true, loyalty: 65 }
    expect(addExp(h, expNeed(1) + 3)).toBe(1)
    expect(h.level).toBe(2)
    expect(h.exp).toBe(3)
    expect(h.hp).toBe(80)
  })

  it('炼器、换装、卸下后装备回到库存', () => {
    const s = rich()
    buildAll(s)
    const h = recruit(s, 'sword')!
    const atk = heroStats(h).atk
    forge(s, 'ironSword')
    expect(equip(s, h.id, 'armor', 'ironSword')).toBe(false)
    expect(equip(s, h.id, 'weapon', 'ironSword')).toBe(true)
    expect(heroStats(h).atk).toBe(atk + ITEMS.ironSword.bonus.atk!)
    expect(s.items.ironSword).toBe(0)
    equip(s, h.id, 'weapon', null)
    expect(s.items.ironSword).toBe(1)
  })
})

describe('点将', () => {
  it('出战最多四人；满了要换下一位才能顶上，出征途中不能换', () => {
    const s = newGame(1)
    const hs = HEROES.slice(0, 5).map((d) => joinHero(s, d, d.cls))
    expect(party(s).length).toBe(4)
    expect(hs[4].inParty).toBe(false)
    expect(toggleParty(s, hs[4].id)).toBe(false)
    expect(swapParty(s, hs[4].id, hs[0].id)).toBe(true)
    expect(party(s).map((h) => h.id)).toEqual([hs[1], hs[2], hs[3], hs[4]].map((h) => h.id))
    // 已经在出战的不能再顶上，歇着的也不能被换下
    expect(swapParty(s, hs[1].id, hs[2].id)).toBe(false)
    expect(swapParty(s, hs[0].id, hs[0].id)).toBe(false)
    expect(toggleParty(s, hs[1].id)).toBe(true)
    expect(toggleParty(s, hs[0].id)).toBe(true)
    expect(party(s).length).toBe(4)
  })
})

describe('属性、名望与专精', () => {
  it('无名好汉是常人，战斗数值就是职业的底子；名册好汉照属性算', () => {
    const plain: Hero = { id: 1, name: '石敢', cls: 'sword', level: 1, realm: 0, exp: 0, hp: 0, inParty: true, loyalty: 65 }
    expect(heroStats(plain)).toEqual(CLASSES.sword.base)
    const lin: Hero = { ...plain, name: '林冲', who: 'linchong' }
    expect(heroStats(lin).atk).toBeGreaterThan(CLASSES.sword.base.atk) // 力量 90
    expect(heroStats(lin).hp).toBe(HEROES.find((d) => d.id === 'linchong')!.attrs.hp)
    // 军师的攻击看智力：吴用比常人军师强得多
    const wu: Hero = { ...plain, cls: 'talisman', name: '吴用', who: 'wuyong' }
    expect(heroStats(wu).atk).toBeGreaterThan(CLASSES.talisman.base.atk * 1.4)
  })

  it('名望来自建筑、好汉和打下的地方；名望不够请不来大人物', () => {
    const s = rich()
    expect(fame(s)).toBe(5)
    buildAll(s)
    const base = fame(s)
    expect(base).toBeGreaterThan(20)
    expect(canRecruitHero(s, 'chaijin')).toBe(false) // 柴进声望 88
    expect(recruitHero(s, 'chaijin')).toBeNull()
    expect(heroesInReach(s).every((d) => d.fame <= base)).toBe(true)
    const small = heroesInReach(s)[0]
    expect(recruitHero(s, small.id)?.who).toBe(small.id)
    expect(fame(s)).toBeGreaterThanOrEqual(base)
    s.mapsCleared.altar = true
    expect(fame(s)).toBeGreaterThanOrEqual(base + 10)
  })

  it('名望越高，流民来得越快', () => {
    const a = rich()
    const b = rich()
    a.buildings.hut = b.buildings.hut = 12
    b.mapsCleared = { altar: true, valley: true, backhill: true }
    tick(a, 30)
    tick(b, 30)
    expect(b.population).toBeGreaterThan(a.population)
  })

  it('请来凌振才能建火器营；第几座关要几位步军头领；关寨添交椅', () => {
    const s = rich()
    buildAll(s)
    expect(canBuild(s, 'firearm')).toBe(false)
    bring(s, 'lingzhen')
    expect(canBuild(s, 'firearm')).toBe(true)
    expect(canBuild(s, 'pass')).toBe(false)
    bring(s, 'luzhishen')
    const cap = maxHeroes(s)
    expect(build(s, 'pass')).toBe(true)
    expect(maxHeroes(s)).toBe(cap + 1)
    expect(canBuild(s, 'pass')).toBe(false) // 第二座关要两位步军头领
    bring(s, 'wusong')
    expect(canBuild(s, 'pass')).toBe(true)
  })

  it('专精建筑的效果：营造司省料，宰牲房省粮，汤隆会打钩镰枪', () => {
    const s = rich()
    buildAll(s)
    const before = buildingCost(s, 'hut').wood!
    bring(s, 'liyun', 'caozheng')
    build(s, 'works')
    build(s, 'butcher')
    expect(buildingCost(s, 'hut').wood!).toBeLessThan(before)
    const grain = s.res.grain
    cookRation(s, 10)
    expect(grain - s.res.grain).toBe(20)
    expect(canForge(s, 'hookSpear')).toBe(false)
    bring(s, 'tanglong')
    expect(canForge(s, 'hookSpear')).toBe(true)
  })

  it('火器营：开战前先放一轮炮，炮击不耗随机数', () => {
    const plain = simulateBattle([hero('sword', 3)], foes(['wolf', 'wolf']), makeRng(4))
    const boom = simulateBattle([hero('sword', 3)], foes(['wolf', 'wolf']), makeRng(4), { barrage: 0.1, barrageCap: 150 })
    expect(boom.events[0].actor).toBe(-1)
    expect(boom.events[0].hits.map((h) => h.amount)).toEqual([6, 6])
    expect(plain.events[0].actor).not.toBe(-1)
  })
})

describe('战斗', () => {
  it('相同种子结果完全一致', () => {
    const a = simulateBattle([hero('sword', 1), hero('pill', 1)], foes(['wolf', 'rat']), makeRng(7))
    const b = simulateBattle([hero('sword', 1), hero('pill', 1)], foes(['wolf', 'rat']), makeRng(7))
    expect(a).toEqual(b)
  })

  it('一定会分出胜负，生命不会为负或溢出', () => {
    const r = simulateBattle([hero('sword', 1), hero('body', 1), hero('pill', 1)], foes(['guardian']), makeRng(3))
    const hp = r.units.map((u) => u.hp)
    for (const ev of r.events) for (const h of ev.hits) {
      hp[h.target] = h.hp
      expect(h.hp).toBeGreaterThanOrEqual(0)
      expect(h.hp).toBeLessThanOrEqual(r.units[h.target].maxHp)
    }
    const allyDead = r.units.filter((u) => u.side === 0).every((u) => hp[u.idx] === 0)
    const foeDead = r.units.filter((u) => u.side === 1).every((u) => hp[u.idx] === 0)
    expect(allyDead || foeDead).toBe(true)
  })

  it('体修开启护体后，敌人只打他', () => {
    const r = simulateBattle([hero('body', 5), hero('sword', 1)], foes(['wolf', 'wolf']), makeRng(5))
    let guardOn = 0
    for (const ev of r.events) {
      if (ev.actor === 0) guardOn = ev.kind === 'guard' ? 2 : Math.max(0, guardOn - 1)
      else if (r.units[ev.actor].side === 1 && guardOn > 0) expect(ev.hits[0].target).toBe(0)
    }
    expect(r.events.some((e) => e.kind === 'guard')).toBe(true)
  })

  it('后排在前排倒下前不会被普通攻击', () => {
    const r = simulateBattle([hero('sword', 1), hero('talisman', 1)], foes(['rat', 'rat']), makeRng(9))
    let frontAlive = true
    for (const ev of r.events) {
      if (r.units[ev.actor].side === 1 && ev.kind === 'attack' && frontAlive) expect(ev.hits[0].target).toBe(0)
      for (const h of ev.hits) if (h.target === 0 && h.dead) frontAlive = false
    }
  })
})

describe('数值平衡（模拟）', () => {
  const squad = (lv: number, realm = 0, w?: string, a?: string) => CLASS_ORDER.map((c) => hero(c, lv, w, a, realm))

  it('一级四人队稳赢后山小怪', () => {
    expect(winRate(squad(1), ['rat', 'rat'])).toBeGreaterThan(0.95)
    expect(winRate(squad(1), ['wolf', 'wolf'])).toBeGreaterThan(0.9)
  })
  it('后山首领：一级裸装打不过，三级铁器能过', () => {
    expect(winRate(squad(1), ['guardian'])).toBeLessThan(0.3)
    expect(winRate(squad(3, 0, 'ironSword', 'vineArmor'), ['guardian'])).toBeGreaterThan(0.8)
  })
  it('汜水关首领：炼气满层打不过，筑基后能过', () => {
    expect(winRate(squad(5, 0, 'darkSword', 'darkArmor'), MAPS.valley.legend.E)).toBeLessThan(0.2)
    expect(winRate(squad(7, 1, 'darkSword', 'darkArmor'), MAPS.valley.legend.E)).toBeGreaterThan(0.8)
  })
  it('白马首领：筑基满层打不过，金丹后能过', () => {
    expect(winRate(squad(10, 1, 'demonBlade', 'scaleArmor'), MAPS.backhill.legend.K)).toBeLessThan(0.2)
    expect(winRate(squad(12, 2, 'demonBlade', 'scaleArmor'), MAPS.backhill.legend.K)).toBeGreaterThan(0.8)
  })
})

describe('名位', () => {
  it('到上限后经验封顶，突破后继续升，属性和技能变强', () => {
    const s = rich()
    buildAll(s)
    const h = recruit(s, 'sword')!
    addExp(h, 99999)
    expect(h.level).toBe(5)
    expect(h.exp).toBe(expNeed(5))
    const atk = heroStats(h).atk
    const power = heroSkill(h).power
    expect(breakthrough(s, h.id)).toBe(true)
    expect(h.realm).toBe(1)
    expect(h.level).toBe(6) // 攒满的经验立刻生效
    expect(heroStats(h).atk).toBeGreaterThan(atk)
    expect(heroSkill(h).power).toBeGreaterThan(power)
  })
  it('没到上限不能突破；高阶装备要求境界', () => {
    const s = rich()
    buildAll(s)
    const h = recruit(s, 'sword')!
    expect(breakthrough(s, h.id)).toBe(false)
    forge(s, 'demonBlade')
    expect(equip(s, h.id, 'weapon', 'demonBlade')).toBe(false)
    addExp(h, 99999)
    breakthrough(s, h.id)
    expect(equip(s, h.id, 'weapon', 'demonBlade')).toBe(true)
  })
})

describe('地图配置', () => {
  it.each(MAP_ORDER)('%s：矩形、有入口、所有格子可达、字符都有定义', (id) => {
    const map = MAPS[id]
    const w = map.grid[0].length
    for (const row of map.grid) expect(row.length).toBe(w)
    const start = findStart(map)
    const seen = new Set<string>()
    const queue = [start]
    while (queue.length) {
      const { x, y } = queue.pop()!
      const k = `${x},${y}`
      if (seen.has(k) || tileAt(map, x, y) === '#') continue
      seen.add(k)
      queue.push({ x: x + 1, y }, { x: x - 1, y }, { x, y: y + 1 }, { x, y: y - 1 })
    }
    let boss = 0
    map.grid.forEach((row, y) => [...row].forEach((ch, x) => {
      if (ch === '#') return
      expect(seen.has(`${x},${y}`), `(${x},${y}) 不可达`).toBe(true)
      if (!'.Sche'.includes(ch)) {
        expect(map.legend[ch], `未定义的字符 ${ch}`).toBeDefined()
        for (const m of map.legend[ch]) expect(MONSTERS[m], m).toBeDefined()
      }
      if (ch === map.boss) boss++
    }))
    expect(boss).toBe(1)
  })
})

describe('出征', () => {
  function ready(): GameState {
    const s = rich()
    buildAll(s)
    for (const c of CLASS_ORDER) recruit(s, c)
    cookRation(s, 40)
    return s
  }

  it('出征扣干粮，走路吃干粮，撞墙不动', () => {
    const s = ready()
    expect(depart(s, 'valley', 10)).toBe(false) // 未通关后山
    expect(depart(s, 'altar', 10)).toBe(true)
    expect(s.res.ration).toBe(30)
    expect(move(s, 0, -1).kind).toBe('blocked')
    expect(move(s, 1, 0).kind).toBe('moved')
    expect(s.expedition!.ration).toBe(9)
    expect(s.expedition!.seen['3,1']).toBe(true)
    expect(s.expedition!.seen['4,1']).toBeUndefined()
  })

  it('打赢得战利品和经验，回入口带回全部', () => {
    const s = ready()
    for (const h of s.heroes) h.level = 5
    depart(s, 'altar', 20)
    move(s, 1, 0)
    move(s, 1, 0)
    const r = move(s, 1, 0)
    expect(r.kind).toBe('battle')
    expect(r.battle!.win).toBe(true)
    expect(s.expedition!.loot.grain).toBe(8)
    expect(s.heroes[0].exp).toBeGreaterThan(0)
    expect(move(s, -1, 0).kind).toBe('moved')
    expect(move(s, 1, 0).kind).toBe('moved') // 已清空的格子不再触发
    const grain = s.res.grain
    move(s, -1, 0); move(s, -1, 0)
    expect(atStart(s)).toBe(false)
    move(s, -1, 0)
    expect(atStart(s)).toBe(true)
    returnHome(s)
    expect(s.expedition).toBeNull()
    expect(s.res.grain).toBeCloseTo(grain + 8, 5)
    expect(s.res.ration).toBe(20 + 20 - 8)
  })

  it('半路回山只带回一半', () => {
    const s = ready()
    depart(s, 'altar', 5)
    s.expedition!.loot = { iron: 11 }
    move(s, 1, 0)
    const iron = s.res.iron
    returnHome(s)
    expect(s.res.iron).toBe(iron + 5)
  })

  it('断粮掉血直至全灭，战利品清空', () => {
    const s = ready()
    depart(s, 'altar', 0)
    s.expedition!.loot = { iron: 50 }
    const iron = s.res.iron
    let wiped = false
    for (let i = 0; i < 20 && !wiped; i++) wiped = !!move(s, i % 2 ? -1 : 1, 0).wiped
    expect(wiped).toBe(true)
    expect(s.expedition).toBeNull()
    expect(s.res.iron).toBe(iron)
    expect(s.heroes.every((h) => h.hp === heroStats(h).hp)).toBe(true)
  })

  it('强队能打通后山并解锁汜水关', () => {
    const s = ready()
    for (const h of s.heroes) h.level = 8
    depart(s, 'altar', 40)
    // 沿固定路线走到首领 G(7,7) 的前一格
    const route: [number, number][] = [
      [1, 0], [1, 0], [1, 0], [0, 1], [0, 1], [1, 0], [1, 0], [1, 0], [0, 1], [0, 1],
      [-1, 0], [-1, 0], [0, 1], [0, 1], [1, 0],
    ]
    for (const [dx, dy] of route) move(s, dx, dy)
    expect(s.expedition && [s.expedition.x, s.expedition.y]).toEqual([6, 7])
    const r = move(s, 1, 0)
    expect(r.bossDown).toBe(true)
    expect(s.mapsCleared.altar).toBe(true)
    returnHome(s)
    cookRation(s, 20)
    expect(depart(s, 'valley', 20)).toBe(true)
  })
})

describe('叙事', () => {
  it('达成里程碑时记入山寨志并排队展示，且只记一次', async () => {
    const { checkStory, dismissStory } = await import('./story')
    const s = newGame(1)
    checkStory(s)
    expect(s.chronicle).toEqual([])
    s.seized = true
    s.buildings.hut = 1
    checkStory(s)
    checkStory(s)
    expect(s.chronicle).toEqual(['seize', 'hut'])
    expect(s.storyQueue).toEqual(['seize', 'hut'])
    dismissStory(s)
    expect(s.storyQueue).toEqual(['hut'])
  })

  it('来客按时上门，选择会扣花费并产生后果', async () => {
    const { storyTick, chooseVisitor, currentVisitor, VISITOR_SECONDS } = await import('./story')
    const s = newGame(1)
    s.seized = true
    for (const a of ARCS) s.saga[a.id] = 0
    s.buildings.hut = 2
    s.res.grain = 50
    storyTick(s, VISITOR_SECONDS - 1)
    expect(s.visitor).toBeNull()
    storyTick(s, 1)
    expect(currentVisitor(s)?.id).toBe('refugee')
    // 有人等着的时候不会再来第二拨
    storyTick(s, VISITOR_SECONDS * 3)
    expect(s.visitor).toBe('refugee')
    const text = chooseVisitor(s, 0)
    expect(text).toBeTruthy()
    expect(s.population).toBe(1)
    expect(s.res.grain).toBe(35)
    expect(s.visitor).toBeNull()
    expect(s.visitorTimer).toBe(VISITOR_SECONDS)
  })

  it('付不起或条件不满足的选项不能选，只来一次的来客不会再来', async () => {
    const { chooseVisitor, storyTick, VISITORS, VISITOR_SECONDS } = await import('./story')
    const s = newGame(1)
    s.seized = true
    for (const a of ARCS) s.saga[a.id] = 0
    s.population = 4
    s.visitor = 'sapling'
    expect(chooseVisitor(s, 0)).toBeNull() // 没有木材
    s.res.wood = 10
    expect(chooseVisitor(s, 0)).toBeTruthy()
    expect(s.landmarks.tree).toBe(true)
    for (let i = 0; i < VISITORS.length * 2; i++) {
      storyTick(s, VISITOR_SECONDS)
      expect(s.visitor).not.toBe('sapling')
      if (s.visitor) chooseVisitor(s, VISITORS.find((v) => v.id === s.visitor)!.options.length - 1)
    }
  })

  it('名望够了，好汉会自己上门；请上山不花钱，婉拒了就不再自己来', async () => {
    const { storyTick, chooseVisitor, currentVisitor, famousCandidates } = await import('./story')
    const s = rich()
    buildAll(s)
    s.visitorTimer = 1e9 // 只看好汉来投
    const first = famousCandidates(s)[0]
    storyTick(s, 3600)
    expect(s.visitor).toBe(`hero:${first.id}`)
    const stone = s.res.stone
    expect(currentVisitor(s)!.title).toContain(first.name)
    chooseVisitor(s, 0)
    expect(s.heroes.some((h) => h.who === first.id)).toBe(true)
    expect(s.res.stone).toBe(stone)
    const second = famousCandidates(s)[0]
    storyTick(s, 3600)
    expect(s.visitor).toBe(`hero:${second.id}`)
    chooseVisitor(s, 1)
    expect(s.heroes.some((h) => h.who === second.id)).toBe(false)
    expect(famousCandidates(s).some((d) => d.id === second.id)).toBe(false)
  })

  it('每位来客的最后一个选项永远可选，不会把玩家卡住', async () => {
    const { VISITORS, canChoose } = await import('./story')
    const s = newGame(1)
    for (const v of VISITORS) expect(canChoose(s, v.options[v.options.length - 1])).toBe(true)
  })
})

describe('存档', () => {
  it('第 2 版存档补上新建筑、渔户和来投倒计时', async () => {
    const { migrateSave, SAVE_VERSION } = await import('./camp')
    const old = newGame(1) as GameState
    old.version = 2
    old.buildings = { hut: 3, field: 1 } as GameState['buildings']
    old.jobs = { farmer: 2, woodcutter: 1, miner: 0, gatherer: 0 } as GameState['jobs']
    delete (old as Partial<GameState>).fameTimer
    migrateSave(old)
    expect(old.version).toBe(SAVE_VERSION)
    expect(old.buildings.hut).toBe(3)
    expect(old.buildings.firearm).toBe(0)
    expect(old.buildings.pass).toBe(0)
    expect(old.jobs.fisher).toBe(0)
    expect(old.fameTimer).toBeGreaterThan(0)
  })

  it('第 1 版存档（点灯开局）迁移为夺寨', async () => {
    const { migrateSave, SAVE_VERSION } = await import('./camp')
    const old = { ...newGame(1), version: 1, lampLit: true, chronicle: ['lamp', 'hut'] } as GameState & { lampLit?: boolean }
    delete (old as Partial<GameState>).seized
    migrateSave(old)
    expect(old.version).toBe(SAVE_VERSION)
    expect(old.seized).toBe(true)
    expect(old.lampLit).toBeUndefined()
    expect(old.chronicle).toEqual(['seize', 'hut'])
  })
})

describe('绝技与羁绊', () => {
  const trait = (kind: TraitKind, value = 1): TraitDef => ({ name: '试', kind, value })
  const unit = (name: string, hp: number, atk: number, more: Partial<UnitInit> = {}): UnitInit =>
    ({ name, row: 'front', stats: { hp, atk, def: 0, spd: 10 }, ...more })
  /** 回放里单打一人的出手（普通攻击、单体技能），按先后 */
  const singles = (r: ReturnType<typeof simulateBattle>) => r.events.filter((e) => e.kind === 'attack' || e.kind === 'strike')

  it('名册好汉每人一条绝技，说明都写得出来；无名好汉没有', () => {
    for (const d of HEROES) {
      expect(TRAITS[d.id], d.name).toBeTruthy()
      expect(traitDesc(TRAITS[d.id]).length, d.name).toBeGreaterThan(4)
    }
    expect(Object.keys(TRAITS).filter((id) => !HEROES.some((d) => d.id === id))).toEqual([])
    expect(heroTrait({ who: 'linchong' })?.name).toBe('蛇矛')
    expect(heroTrait({})).toBeNull()
  })

  it('羁绊名单里都是名册上的人，凑得齐', () => {
    for (const b of BONDS) {
      expect(b.heroes.every((id) => HEROES.some((d) => d.id === id)), b.name).toBe(true)
      expect(b.need, b.name).toBeGreaterThanOrEqual(2)
      expect(b.need, b.name).toBeLessThanOrEqual(Math.min(b.heroes.length, 4))
    }
    expect(new Set(BONDS.map((b) => b.id)).size).toBe(BONDS.length)
  })

  it('后排的敌人要等前排倒了才打得着；神射不管这个', () => {
    const foe = [unit('甲士', 200, 1), unit('弓手', 60, 1, { row: 'back' })]
    const plain = simulateBattle([unit('好汉', 500, 30, { skill: CLASSES.sword.skill })], foe, makeRng(3))
    let frontDown = false
    for (const e of singles(plain).filter((e) => e.actor === 0)) {
      if (!frontDown) expect(e.hits[0].target).toBe(1)
      if (e.hits.some((h) => h.target === 1 && h.dead)) frontDown = true
    }
    expect(frontDown).toBe(true)
    const archer = simulateBattle([unit('花荣', 500, 30, { trait: trait('snipe') })], foe, makeRng(3))
    expect(singles(archer).find((e) => e.actor === 0)!.hits[0].target).toBe(2)
  })

  it('闪避只躲单打，群攻躲不开', () => {
    const nimble = unit('张顺', 300, 10, { trait: trait('dodge', 1) })
    const poke = simulateBattle([nimble], [unit('喽啰', 100, 20)], makeRng(2))
    expect(poke.win).toBe(true)
    expect(poke.allyHp[0]).toBe(300)
    expect(poke.events.some((e) => e.hits.some((h) => h.dodge))).toBe(true)
    const storm = simulateBattle([nimble], [unit('妖人', 100, 20, { skill: { name: '妖风', kind: 'aoe', power: 1, cooldown: 1, desc: '' } })], makeRng(2))
    expect(storm.allyHp[0]).toBeLessThan(300)
  })

  it('留一口气：每场只撑一回', () => {
    const r = simulateBattle([unit('石秀', 50, 1, { trait: trait('laststand') })], [unit('强人', 9999, 80)], makeRng(1))
    const taken = r.events.flatMap((e) => e.hits).filter((h) => h.target === 0)
    expect(taken[0]).toMatchObject({ hp: 1, dead: false, stand: true })
    expect(taken[1]).toMatchObject({ hp: 0, dead: true })
    expect(r.win).toBe(false)
  })

  it('起死回生：每场救回头一位倒下的同伴', () => {
    const r = simulateBattle(
      [unit('喽啰兵', 10, 1), unit('安道全', 5000, 1, { row: 'back', trait: trait('revive', 0.4) })],
      [unit('强人', 9999, 50)], makeRng(1),
    )
    const onFirst = r.events.flatMap((e) => e.hits).filter((h) => h.target === 0)
    expect(onFirst[0].dead).toBe(true)
    expect(onFirst[1]).toMatchObject({ amount: -4, hp: 4, dead: false })
    expect(onFirst.filter((h) => h.amount < 0).length).toBe(1)
  })

  it('克头目、破防、越伤越狠、打伤重的：同一颗种子下伤害照比例变', () => {
    const first = (ally: UnitInit, foe: UnitInit) => singles(simulateBattle([ally], [foe], makeRng(5))).find((e) => e.actor === 0)!.hits[0].amount
    const base = first(unit('甲', 999, 100), unit('头目', 9999, 1, { boss: true }))
    expect(first(unit('甲', 999, 100, { trait: trait('slayer', 0.3) }), unit('头目', 9999, 1, { boss: true })) / base).toBeCloseTo(1.3, 1)
    expect(first(unit('甲', 999, 100, { trait: trait('slayer', 0.3) }), unit('小卒', 9999, 1)) / base).toBeCloseTo(1, 1)
    const armored = { ...unit('铁甲', 9999, 1), stats: { hp: 9999, atk: 1, def: 100, spd: 10 } }
    expect(first(unit('甲', 999, 100), armored) / base).toBeCloseTo(0.5, 1)
    expect(first(unit('甲', 999, 100, { trait: trait('pierce', 1) }), armored) / base).toBeCloseTo(1, 1)
    // 只剩一成血：加伤约为 0.8 × 九成
    expect(first(unit('甲', 999, 100, { hp: 100, trait: trait('berserk', 0.8) }), unit('小卒', 9999, 1)) / base).toBeCloseTo(1.72, 1)
    expect(first(unit('甲', 999, 100, { trait: trait('execute', 0.5) }), unit('伤兵', 9999, 1, { hp: 3000 })) / base).toBeCloseTo(1.5, 1)
    expect(first(unit('甲', 999, 100), unit('硬汉', 9999, 1, { trait: trait('tough', 0.25) })) / base).toBeCloseTo(0.75, 1)
  })

  it('杀得性起：杀了人立刻再出手；顺势一带：普通攻击多打一个', () => {
    const mob = [unit('喽啰甲', 5, 1), unit('喽啰乙', 5, 1), unit('喽啰丙', 5, 1)]
    const r = simulateBattle([unit('李逵', 999, 50, { trait: trait('rampage') })], mob, makeRng(8))
    const mine = r.events.map((e, i) => (e.actor === 0 ? i : -1)).filter((i) => i >= 0)
    expect(mine.length).toBe(3)
    expect(mine[2] - mine[0]).toBe(2) // 三刀连着砍，中间没人插得进来
    const sweep = simulateBattle([unit('关胜', 999, 50, { trait: trait('cleave', 0.6) })], mob, makeRng(8))
    expect(singles(sweep).find((e) => e.actor === 0)!.hits.length).toBe(2)
  })

  it('开战时发动的：乱敌、制人、抢先、先打一轮', () => {
    const foe = () => [unit('强人', 9999, 1), unit('头目', 9999, 1, { boss: true })]
    const acts = (r: ReturnType<typeof simulateBattle>) => r.events.filter((e) => e.kind !== 'note').slice(0, 2).map((e) => e.actor)
    // 敌人全体推迟两个回合：头两次出手都是自己人
    const slowed = simulateBattle([unit('吴用', 999, 1, { trait: trait('ambush', 200) })], foe(), makeRng(6))
    expect(acts(slowed)).toEqual([0, 0])
    expect(slowed.events[0]).toMatchObject({ kind: 'note', actor: 0 })
    // 制人不动头目
    const drugged = simulateBattle([unit('孙二娘', 999, 1, { trait: trait('snare', 150) })], foe(), makeRng(6))
    expect(drugged.events[0].text).toContain('强人')
    expect(simulateBattle([unit('孙二娘', 999, 1, { trait: trait('snare', 150) })], [unit('头目', 99, 1, { boss: true })], makeRng(6)).events[0].kind).not.toBe('note')
    // 抢先
    const quick = simulateBattle([{ ...unit('李应', 999, 1, { trait: trait('first') }), stats: { hp: 999, atk: 1, def: 0, spd: 1 } }], foe(), makeRng(6))
    expect(acts(quick)[0]).toBe(0)
    // 先打一轮：两个敌人各挨一下
    const boom = simulateBattle([unit('凌振', 999, 100, { trait: trait('cannon', 0.8) })], foe(), makeRng(6))
    expect(boom.events[0]).toMatchObject({ kind: 'aoe', actor: 0 })
    expect(boom.events[0].hits.map((h) => h.target)).toEqual([1, 2])
  })

  it('破法、鼓舞：对面的技能打折，同队的攻击上涨', () => {
    const witch = () => [unit('妖人', 9999, 100, { skill: { name: '妖风', kind: 'aoe', power: 1, cooldown: 1, desc: '' } })]
    const gust = (allies: UnitInit[]) => simulateBattle(allies, witch(), makeRng(4)).events.find((e) => e.kind === 'aoe')!.hits[0].amount
    expect(gust([unit('甲', 9999, 1), unit('公孙胜', 9999, 1, { trait: trait('dispel', 0.5) })]) / gust([unit('甲', 9999, 1), unit('乙', 9999, 1)])).toBeCloseTo(0.5, 1)
    const poke = (allies: UnitInit[]) => singles(simulateBattle(allies, [unit('桩子', 99999, 1)], makeRng(4))).find((e) => e.actor === 0)!.hits[0].amount
    expect(poke([unit('甲', 999, 100), unit('郁保四', 999, 1, { trait: trait('inspire', 0.1) })]) / poke([unit('甲', 999, 100), unit('乙', 999, 1)])).toBeCloseTo(1.1, 1)
  })

  it('羁绊：凑够人数才生效，只加名单里的人，出征时算进战斗数值', () => {
    const s = rich()
    buildAll(s)
    bring(s, 'linchong', 'luzhishen', 'wusong', 'huarong')
    const [lin, lu, wu, hua] = s.heroes
    expect(activeBonds([lin]).length).toBe(0)
    expect(activeBonds([lin, lu]).map((b) => b.id)).toEqual(['boar'])
    expect(activeBonds(s.heroes).map((b) => b.id).sort()).toEqual(['boar', 'erlong'])
    expect(bondBonus(lin, s.heroes)).toEqual({ atk: 0, def: 0.2, spd: 0 })
    expect(bondBonus(lu, s.heroes).atk).toBeCloseTo(0.12)
    expect(bondBonus(lu, s.heroes).def).toBeCloseTo(0.3)
    expect(bondBonus(hua, s.heroes)).toEqual({ atk: 0, def: 0, spd: 0 })
    expect(heroBonds(wu).map((b) => b.id)).toEqual(['erlong'])
    expect(battleStats(s, lin, s.heroes).def).toBeGreaterThan(battleStats(s, lin, [lin]).def)
    expect(battleStats(s, hua, s.heroes)).toEqual(battleStats(s, hua, [hua]))
  })

  it('路上用的绝技：时迁多拿战利品，朱贵看得远，戴宗省干粮', () => {
    const run = (...ids: string[]) => {
      const s = rich()
      buildAll(s)
      for (const c of CLASS_ORDER) recruit(s, c)
      for (const h of s.heroes) h.level = 5
      bring(s, ...ids)
      ids.forEach((_, i) => swapParty(s, s.heroes[4 + i].id, s.heroes[3 - i].id))
      cookRation(s, 40)
      depart(s, 'altar', 30)
      return s
    }
    const walk = (s: GameState) => { move(s, 1, 0); move(s, 1, 0); return move(s, 1, 0) }
    const plain = run()
    expect(walk(plain).battle!.win).toBe(true)
    expect(plain.expedition!.loot.grain).toBe(8)
    expect(sight(plain)).toBe(1)
    const thief = run('shiqian')
    expect(walk(thief).battle!.win).toBe(true)
    expect(thief.expedition!.loot.grain).toBe(12)
    expect(sight(run('zhugui'))).toBe(2)
    const runner = run('daizong')
    for (let i = 0; i < 20; i++) move(runner, i % 2 ? -1 : 1, 0)
    expect(runner.expedition!.ration).toBeGreaterThan(10)
    expect(runner.expedition!.ration).toBeLessThan(30)
  })

  it('留守的好汉等级低就跟着长历练，不低就不长', () => {
    const s = rich()
    buildAll(s)
    for (const c of CLASS_ORDER) recruit(s, c)
    for (const h of s.heroes) h.level = 5
    bring(s, 'baisheng', 'zhugui')
    const [low, high] = s.heroes.slice(4)
    high.level = 5
    expect(low.inParty || high.inParty).toBe(false)
    cookRation(s, 20)
    depart(s, 'altar', 20)
    move(s, 1, 0); move(s, 1, 0)
    expect(move(s, 1, 0).battle!.win).toBe(true)
    expect(low.exp + low.level).toBeGreaterThan(1)
    expect(high.exp).toBe(0)
  })

  it('探敌情：报出编队、前后排和头目，给一个把握，不动存档', () => {
    const s = rich()
    buildAll(s)
    for (const c of CLASS_ORDER) recruit(s, c)
    s.mapsCleared.altar = true
    cookRation(s, 20)
    depart(s, 'valley', 20)
    const e = s.expedition!
    // 高唐州第一行的 b（10,1）：官军甲士在前，官军弓手在后
    Object.assign(e, { x: 9, y: 1 })
    const before = JSON.stringify(s)
    const sc = scout(s, 10, 1)!
    expect(sc.foes.map((f) => [f.name, f.back])).toEqual([['官军甲士', false], ['官军弓手', true]])
    expect(sc.odds).toBeGreaterThanOrEqual(0)
    expect(sc.odds).toBeLessThanOrEqual(1)
    expect(JSON.stringify(s)).toBe(before)
    expect(scout(s, 8, 1)).toBeNull()
    expect(foeUnits(MAPS.valley.legend.E, true).map((u) => !!u.boss)).toEqual([true, false])
  })
})

describe('每趟重排', () => {
  it.each(MAP_ORDER)('%s：路和头目不动，东西的数目不变，入口附近不放东西，弱的在浅处', (id) => {
    const map = MAPS[id]
    const count = (at: (x: number, y: number) => string) => {
      const n: Record<string, number> = {}
      map.grid.forEach((row, y) => [...row].forEach((_, x) => { const c = at(x, y); n[c] = (n[c] ?? 0) + 1 }))
      return n
    }
    const order = Object.keys(map.legend).filter((c) => c !== map.boss)
    const start = findStart(map)
    const layouts = new Set<string>()
    const depth: number[][] = order.map(() => [])
    for (let seed = 1; seed <= 200; seed++) {
      const tiles = shuffleTiles(map, makeRng(seed))
      layouts.add(JSON.stringify(Object.entries(tiles).sort()))
      const at = (x: number, y: number) => tiles[`${x},${y}`] ?? tileAt(map, x, y)
      expect(count(at)).toEqual(count((x, y) => tileAt(map, x, y)))
      map.grid.forEach((row, y) => [...row].forEach((ch, x) => {
        if ('#S'.includes(ch) || ch === map.boss) expect(at(x, y)).toBe(ch)
        const far = Math.abs(x - start.x) + Math.abs(y - start.y)
        if (far > 0 && far < 2 && ch !== '#') expect(at(x, y)).toBe('.')
        const i = order.indexOf(at(x, y))
        if (i >= 0) depth[i].push(far)
      }))
    }
    expect(layouts.size).toBeGreaterThan(190)
    const mean = (a: number[]) => a.reduce((n, v) => n + v, 0) / a.length
    expect(mean(depth[0])).toBeLessThan(mean(depth[depth.length - 1]))
  })
})

describe('奇遇', () => {
  /** 站在奇遇跟前，指定碰上哪一件 */
  function meet(id: string, mapId = 'altar', ...ids: string[]): GameState {
    const s = rich()
    buildAll(s)
    if (ids.length) bring(s, ...ids)
    else for (const c of CLASS_ORDER) recruit(s, c)
    s.mapsCleared = { altar: true, valley: true }
    cookRation(s, 40)
    startExpedition(s, mapId, 30)
    s.expedition!.event = id
    s.expedition!.loot = { stone: 100 }
    return s
  }
  const pick = (id: string, label: string) => ROAD_EVENTS.find((v) => v.id === id)!.options.findIndex((o) => o.label === label)
  /** 换着种子试，直到试成（或试砸） */
  function until(make: () => GameState, index: number, ok: (s: GameState, text: string) => boolean) {
    for (let seed = 1; seed < 200; seed++) {
      const s = make()
      s.seed = seed
      const r = chooseRoad(s, index)!
      if (ok(s, r.text)) return { s, r }
    }
    throw new Error('试了两百回都没碰上')
  }

  it('每件都配齐：最后一条总能选，要试的都写了试砸的后果，点名的好汉在名册上', () => {
    expect(new Set(ROAD_EVENTS.map((v) => v.id)).size).toBe(ROAD_EVENTS.length)
    for (const v of ROAD_EVENTS) {
      expect(v.options.length, v.id).toBeGreaterThanOrEqual(2)
      const last = v.options[v.options.length - 1]
      expect([last.cost, last.spec, last.who, last.test, last.win.fight], v.id).toEqual([undefined, undefined, undefined, undefined, undefined])
      for (const o of v.options) {
        if (o.test) expect(o.lose, `${v.id}/${o.label}`).toBeDefined()
        if (o.who) expect(HEROES.some((d) => d.id === o.who), o.who).toBe(true)
      }
    }
    for (const id of MAP_ORDER) {
      const spots = MAPS[id].grid.join('').split('e').length - 1
      expect(spots, id).toBeGreaterThanOrEqual(2)
      expect(ROAD_EVENTS.filter((v) => !v.maps || v.maps.includes(id)).length, id).toBeGreaterThan(spots)
    }
  })

  it('踩上奇遇就停下来，没拿主意之前走不动；一趟里不重样', () => {
    const s = meet('tiger')
    const e = s.expedition!
    expect(move(s, 1, 0).kind).toBe('blocked')
    const r = chooseRoad(s, pick('tiger', '等到日中再过冈'))!
    expect(r.gains).toBe('')
    expect(currentRoad(s)).toBeNull()
    // 四面都放上奇遇，挨个踩
    const seen = new Set<string>()
    e.tiles = { '2,1': 'e', '3,1': 'e', '1,2': 'e' }
    for (const [dx, dy] of [[1, 0], [1, 0], [-1, 0], [-1, 0], [0, 1]]) {
      const m = move(s, dx, dy)
      if (m.kind !== 'event') continue
      seen.add(currentRoad(s)!.id)
      chooseRoad(s, currentRoad(s)!.options.length - 1)
    }
    expect(seen.size).toBe(3)
  })

  it('点名的好汉在队里才露面，要专精的没人就选不了，东西不够也选不了', () => {
    const tiger = ROAD_EVENTS.find((v) => v.id === 'tiger')!
    expect(roadVisible(meet('tiger'), tiger.options[0])).toBe(false)
    const s = meet('tiger', 'altar', 'wusong')
    expect(roadVisible(s, tiger.options[0])).toBe(true)
    expect(chooseRoad(s, 0)!.gains).toContain('战功 1')
    const sunken = ROAD_EVENTS.find((v) => v.id === 'sunken')!
    const dry = meet('sunken')
    expect(roadBlocked(dry, sunken.options[0])).toContain('水军')
    expect(chooseRoad(dry, 0)).toBeNull()
    expect(currentRoad(dry)).not.toBeNull()
    const wet = meet('sunken', 'altar', 'zhangshun')
    expect(chooseRoad(wet, 0)!.text).toContain('张顺')
    const poor = meet('inn')
    poor.expedition!.loot = {}
    expect(roadBlocked(poor, ROAD_EVENTS.find((v) => v.id === 'inn')!.options[1])).toContain('钱帛')
  })

  it('挑那项属性最高的人去试，属性越高把握越大', () => {
    const climb = ROAD_EVENTS.find((v) => v.id === 'tiger')!.options.find((o) => o.test)!
    const common = roadChance(meet('tiger'), climb)
    const strong = roadChance(meet('tiger', 'altar', 'luzhishen', 'wuyong'), climb)
    expect(common).toBe(0.2)
    expect(strong).toBeCloseTo(0.5 + 19 / 80)
    const { r } = until(() => meet('tiger', 'altar', 'luzhishen', 'wuyong'), pick('tiger', '上冈打虎'), (_, t) => t.includes('一扑'))
    expect(r.text).toContain('鲁智深')
    expect(r.text).not.toContain('{who}')
  })

  it('后果照算：花钱按地图倍数，受伤不会倒下，指路看清全图，钱粮按倍数给', () => {
    const s = meet('fakeLikui', 'backhill')
    const r = chooseRoad(s, pick('fakeLikui', '给他几个钱'))!
    expect(s.expedition!.loot.stone).toBe(100 - 5 * MAPS.backhill.tier)
    expect(r.gains).toContain('前面的路都清楚了')
    const map = MAPS.backhill
    expect(Object.keys(s.expedition!.seen).length).toBeGreaterThanOrEqual(map.grid.length * map.grid[0].length)
    const hurt = until(() => { const x = meet('tiger'); for (const h of x.heroes) h.hp = 1; return x }, pick('tiger', '上冈打虎'), (_, t) => t.includes('枯树'))
    expect(hurt.s.heroes.every((h) => h.hp === 1)).toBe(true)
    const letter = meet('letter')
    chooseRoad(letter, pick('letter', '搜搜身上'))
    expect(letter.expedition!.loot.stone).toBeGreaterThan(100)
  })

  it('打起来的奇遇：赢了才有好处，输了全军覆没', () => {
    const win = meet('convoy')
    for (const h of win.heroes) h.level = 5
    const r = chooseRoad(win, 0)!
    expect(r.battle!.win).toBe(true)
    expect(r.battle!.events[0]).toMatchObject({ kind: 'note', skill: '插着黄旗的车队' })
    expect(r.battle!.units.filter((u) => u.side === 1).map((u) => u.name)).toEqual(['官军甲士', '官军弓手'])
    expect(r.gains).toContain('钱帛')
    const lose = meet('convoy', 'backhill')
    const iron = lose.res.iron
    const bad = chooseRoad(lose, 0)!
    expect(bad.wiped).toBe(true)
    expect(lose.expedition).toBeNull()
    expect(lose.res.iron).toBe(iron)
  })
})

describe('宝物', () => {
  function strong(): GameState {
    const s = rich()
    buildAll(s)
    for (const c of CLASS_ORDER) recruit(s, c)
    for (const h of s.heroes) Object.assign(h, { level: 15, realm: 2 })
    cookRation(s, 40)
    return s
  }
  /** 站到桃花山头目跟前打他 */
  function beatBoss(s: GameState) {
    if (s.res.ration < 20) cookRation(s, 20)
    depart(s, 'altar', 10)
    Object.assign(s.expedition!, { x: 6, y: 7 })
    return move(s, 1, 0)
  }

  it('每件都在一张地图上，且只在一张；有图；原主在名册上；打造不出来', () => {
    const all = MAP_ORDER.flatMap((id) => MAPS[id].treasure)
    expect([...all].sort()).toEqual([...RELIC_ORDER].sort())
    for (const id of MAP_ORDER) for (const m of [...MAPS[id].patrol.easy, ...MAPS[id].patrol.hard]) expect(MONSTERS[m], m).toBeDefined()
    const s = strong()
    for (const id of RELIC_ORDER) {
      const it = ITEMS[id]
      expect(it.named && !!it.lore, id).toBe(true)
      if (it.owner) expect(HEROES.some((d) => d.id === it.owner), it.owner).toBe(true)
      expect(canForge(s, id), id).toBe(false)
    }
  })

  it('头一回打赢头目必得他那件，回寨入库，之后不会再得同一件', () => {
    const s = strong()
    const r = beatBoss(s)
    expect(r.bossDown).toBe(true)
    expect(r.relic).toBe('tiebang')
    expect(ownsRelic(s, 'tiebang')).toBe(false) // 还在路上
    returnHome(s) // 半路撤退，宝物也丢不了
    expect(s.items.tiebang).toBe(1)
    const got = ['tiebang']
    for (let i = 0; i < 80; i++) {
      const x = beatBoss(s)
      if (x.relic) got.push(x.relic)
      returnHome(s)
    }
    expect(new Set(got).size).toBe(got.length)
    expect([...got].sort()).toEqual([...MAPS.altar.treasure].sort())
    expect(relicsLeft(s, 'altar')).toEqual([])
    expect(ownedRelics(s).length).toBe(5)
  })

  it('全军覆没，路上得的宝物就没了，下回还能再得', () => {
    const s = strong()
    beatBoss(s)
    const e = s.expedition!
    e.ration = 0
    for (const h of s.heroes) h.hp = 1
    expect(move(s, -1, 0).wiped).toBe(true)
    expect(ownsRelic(s, 'tiebang')).toBe(false)
    expect(beatBoss(s).relic).toBe('tiebang')
  })

  it('开箱偶尔翻出宝物，但翻不出头目那件', () => {
    const got = new Set<string>()
    for (let seed = 1; seed <= 400; seed++) {
      const s = strong()
      depart(s, 'altar', 10)
      s.expedition!.tiles = { '2,1': 'c' }
      s.seed = seed * 7919
      const r = move(s, 1, 0)
      expect(r.kind).toBe('chest')
      if (r.relic) got.add(r.relic)
    }
    expect(got.size).toBeGreaterThan(1)
    expect(got.has('tiebang')).toBe(false)
  })

  it('随身一格能佩能卸；物归原主加成多五成；自带的本事上阵管用', () => {
    const s = rich()
    buildAll(s)
    bring(s, 'linchong', 'huyanzhuo')
    const [lin, hu] = s.heroes
    Object.assign(s.items, { baohu: 1, tixue: 1, danshu: 1 })
    const atk = heroStats(lin).atk
    expect(equip(s, lin.id, 'weapon', 'baohu')).toBe(true)
    expect(heroStats(lin).atk).toBe(atk + 12)
    expect(itemBonus(hu, 'baohu').atk).toBe(8)
    expect(equip(s, hu.id, 'weapon', 'tixue')).toBe(false)
    const hp = heroStats(hu).hp
    expect(equip(s, hu.id, 'relic', 'tixue')).toBe(true)
    expect(heroStats(hu).hp).toBe(hp + 90)
    expect(equip(s, hu.id, 'relic', 'danshu')).toBe(true)
    expect(s.items.tixue).toBe(1)
    expect(equip(s, hu.id, 'relic', null)).toBe(true)
    expect(hu.relic).toBeUndefined()
    // 免死：和绝技各算各的
    const r = simulateBattle(
      [{ name: '柴进', row: 'front', stats: { hp: 50, atk: 1, def: 0, spd: 10 }, gear: [ITEMS.danshu.trait!] }],
      [{ name: '强人', row: 'front', stats: { hp: 9999, atk: 80, def: 0, spd: 10 } }], makeRng(1),
    )
    expect(r.events.flatMap((e) => e.hits).find((h) => h.target === 0)).toMatchObject({ hp: 1, stand: true })
    expect(r.events.some((e) => e.text.includes('「免死」'))).toBe(true)
  })

  it('路上的本事宝物也管用：报晓鸡省干粮', () => {
    const s = strong()
    s.items.jixiao = 1
    equip(s, s.heroes[0].id, 'relic', 'jixiao')
    depart(s, 'altar', 40)
    for (let i = 0; i < 36; i++) move(s, i % 2 ? -1 : 1, 0)
    expect(s.expedition!.ration).toBeGreaterThan(4)
  })

  it('这一趟的重排跟着存档走，读档后还是原来那张图', () => {
    const s = strong()
    startExpedition(s, 'altar', 10)
    const copy = JSON.parse(JSON.stringify(s)) as GameState
    MAPS.altar.grid.forEach((row, y) => [...row].forEach((_, x) => expect(cellAt(copy.expedition!, x, y)).toBe(cellAt(s.expedition!, x, y))))
  })
})
