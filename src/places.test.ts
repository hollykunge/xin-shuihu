import { describe, expect, it } from 'vitest'
import { CAMP_LAYER, CAMP_LAYOUT, CAMP_OUTLINE, CAMP_OUTLINE_LAYOUT, CAMP_OWNER } from './art'
import { build, joinHero, newGame, seizeCamp } from './core/camp'
import { HEROES } from './core/data'
import { checkStory, FLAG_HEROES, flagRaised } from './core/story'
import { LANDMARKS, sceneSpots, SPOTS, spotBuilding } from './places'

describe('全景里可点的地点', () => {
  it('每个全景图层都有图、归一处有可点范围的地块（或一直都在），每个范围都对应建筑或地标', () => {
    for (const layer of Object.keys(CAMP_LAYOUT)) {
      expect(CAMP_LAYER[layer], layer).toBeDefined()
      const owner = CAMP_OWNER[layer]
      if (owner !== '*') expect(SPOTS[owner], `${layer} 归 ${owner}`).toBeDefined()
    }
    // 每处有图的地块都有自己的正身图层（key 就是地块 id）和点选描边
    for (const owner of new Set(Object.values(CAMP_OWNER))) {
      if (owner === '*') continue
      expect(CAMP_LAYOUT[owner], owner).toBeDefined()
      expect(CAMP_OUTLINE[owner] && CAMP_OUTLINE_LAYOUT[owner], owner).toBeTruthy()
    }
    // 杏黄旗没升起来时换成只有旗杆的图，和整面旗同一个框
    expect(CAMP_LAYER.pole).toBeDefined()
    expect(CAMP_OUTLINE_LAYOUT.pole).toEqual(CAMP_OUTLINE_LAYOUT.flag)
    for (const spot of Object.keys(SPOTS)) expect(!!spotBuilding(spot) || spot in LANDMARKS, spot).toBe(true)
  })

  it('夺寨前什么都不能点；夺寨后只标出能建的地方，建好一座再标下一座', () => {
    const s = newGame(1)
    expect(sceneSpots(s)).toEqual([])
    s.res.wood = 100
    Object.assign(s.res, { grain: 20, stone: 5 })
    seizeCamp(s)
    const plans = () => sceneSpots(s).filter((p) => p.state === 'plan').map((p) => p.spot)
    expect(plans()).toEqual(['hut1'])
    build(s, 'hut')
    expect(plans()).toEqual(expect.arrayContaining(['hut2', 'field1', 'lumber']))
    expect(plans()).not.toContain('hut3')
    expect(sceneSpots(s).find((p) => p.spot === 'hut1')?.state).toBe('built')
  })

  it('六关四旱寨四水寨都在图上，方位和名字对得上（图的下方是南）', () => {
    const cx = (k: string) => (SPOTS[k][0] + SPOTS[k][2]) / 2
    const bottom = (k: string) => SPOTS[k][3]
    const hall = cx('hall')
    // 上山先过第一关，再二关、三关，然后才到寨门；断金亭在第一关之前
    expect(bottom('pavilion')).toBeGreaterThan(bottom('pass1'))
    expect(bottom('pass1')).toBeGreaterThan(bottom('pass2'))
    expect(bottom('pass2')).toBeGreaterThan(bottom('pass3'))
    expect(bottom('pass3')).toBeGreaterThan(bottom('gate'))
    // 名字依次是：东山关、西山关、北山关；正东、正西、正南、正北旱寨；东南、西南、东北、西北水寨
    for (const k of ['pass4', 'stockade1', 'naval1', 'naval3', 'innE']) expect(cx(k), k).toBeGreaterThan(hall)
    for (const k of ['pass5', 'stockade2', 'naval2', 'naval4', 'innW']) expect(cx(k), k).toBeLessThan(hall)
    for (const k of ['pass6', 'stockade4', 'naval3', 'naval4', 'innN']) expect(bottom(k), k).toBeLessThan(bottom('gate'))
    for (const k of ['stockade3', 'naval1', 'naval2', 'array']) expect(bottom(k), k).toBeGreaterThan(bottom('hall'))
  })

  it('旗杆先空着，六关八寨立齐、好汉够数才升杏黄旗，升了不会再降', () => {
    const s = newGame(1)
    s.seized = true
    s.buildings.hall = 1
    const text = () => LANDMARKS.flag.text(s)
    checkStory(s)
    expect(flagRaised(s)).toBe(false)
    expect(text()).toContain('空着')
    s.buildings.pass = 6
    s.buildings.stockade = 4
    s.buildings.naval = 4
    for (let i = 0; i < FLAG_HEROES - 1; i++) joinHero(s, HEROES[i], HEROES[i].cls)
    checkStory(s)
    expect(flagRaised(s)).toBe(false)
    joinHero(s, HEROES[FLAG_HEROES], HEROES[FLAG_HEROES].cls)
    checkStory(s)
    expect(flagRaised(s)).toBe(true)
    expect(text()).toContain('替天行道')
    s.heroes.pop()
    checkStory(s)
    expect(flagRaised(s)).toBe(true)
  })
})
