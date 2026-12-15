import { describe, expect, it } from 'vitest'
import { simulateBattle, type UnitInit } from './battle'
import {
  addExp, assign, breakthrough, build, buildingCost, canBuild, canForge, canRecruitHero, cookRation, equip, expNeed, fame, forge,
  heroesInReach, heroSkill, heroStats, idlePop, joinHero, maxHeroes, newGame, party, popCap, recruit, recruitHero, seizeCamp, swapParty, tick, toggleParty,
} from './camp'
import { BUILDINGS, BUILDING_ORDER, CLASSES, CLASS_ORDER, HEROES, ITEMS, MAPS, MAP_ORDER, MONSTERS, SPECS } from './data'
import { atStart, findStart, move, returnHome, startExpedition, tileAt } from './explore'
import { makeRng } from './rng'
import type { ClassId, GameState, Hero } from './types'

function rich(): GameState {
  const s = newGame(42)
  s.res = { wood: 9999, grain: 9999, iron: 9999, stone: 9999, ration: 0, core: 9999 }
  seizeCamp(s)
  return s
}

function buildAll(s: GameState) {
  // 按前置顺序反复尝试，直到全部建成
  for (let i = 0; i < 5; i++) for (const id of BUILDING_ORDER) build(s, id)
}

/** 不问名望、不花钱，直接请名册好汉上山（测试用） */
function bring(s: GameState, ...ids: string[]) {
  for (const id of ids) {
    const d = HEROES.find((x) => x.id === id)!
    joinHero(s, d, d.cls)
  }
}

function hero(cls: ClassId, level: number, weapon?: string, armor?: string, realm = 0): UnitInit {
  const h: Hero = { id: 0, name: CLASSES[cls].name, cls, level, realm, exp: 0, hp: 0, inParty: true, weapon, armor }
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
  it('夺寨前不产出，火并要花木材', () => {
    const s = newGame()
    expect(seizeCamp(s)).toBe(false)
    s.res.wood = 5
    expect(seizeCamp(s)).toBe(true)
    expect(s.res.wood).toBe(0)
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
    const wood = s.res.wood
    tick(s, 10)
    expect(s.res.wood).toBeCloseTo(wood + 2 * 0.25 * 10, 5)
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
    const h: Hero = { id: 1, name: 'x', cls: 'sword', level: 1, realm: 0, exp: 0, hp: 70, inParty: true }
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
    const plain: Hero = { id: 1, name: '石敢', cls: 'sword', level: 1, realm: 0, exp: 0, hp: 0, inParty: true }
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
    s.mapsCleared.backhill = true
    expect(fame(s)).toBeGreaterThanOrEqual(base + 10)
  })

  it('名望越高，流民来得越快', () => {
    const a = rich()
    const b = rich()
    a.buildings.hut = b.buildings.hut = 12
    b.mapsCleared = { backhill: true, valley: true, altar: true }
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
    expect(winRate(squad(10, 1, 'demonBlade', 'scaleArmor'), MAPS.altar.legend.K)).toBeLessThan(0.2)
    expect(winRate(squad(12, 2, 'demonBlade', 'scaleArmor'), MAPS.altar.legend.K)).toBeGreaterThan(0.8)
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
    expect(startExpedition(s, 'valley', 10)).toBe(false) // 未通关后山
    expect(startExpedition(s, 'backhill', 10)).toBe(true)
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
    startExpedition(s, 'backhill', 20)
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
    startExpedition(s, 'backhill', 5)
    s.expedition!.loot = { iron: 11 }
    move(s, 1, 0)
    const iron = s.res.iron
    returnHome(s)
    expect(s.res.iron).toBe(iron + 5)
  })

  it('断粮掉血直至全灭，战利品清空', () => {
    const s = ready()
    startExpedition(s, 'backhill', 0)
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
    startExpedition(s, 'backhill', 40)
    // 沿固定路线走到首领 G(7,7) 的前一格
    const route: [number, number][] = [
      [1, 0], [1, 0], [1, 0], [0, 1], [0, 1], [1, 0], [1, 0], [1, 0], [0, 1], [0, 1],
      [-1, 0], [-1, 0], [0, 1], [0, 1], [1, 0],
    ]
    for (const [dx, dy] of route) move(s, dx, dy)
    expect(s.expedition && [s.expedition.x, s.expedition.y]).toEqual([6, 7])
    const r = move(s, 1, 0)
    expect(r.bossDown).toBe(true)
    expect(s.mapsCleared.backhill).toBe(true)
    returnHome(s)
    cookRation(s, 20)
    expect(startExpedition(s, 'valley', 20)).toBe(true)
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
