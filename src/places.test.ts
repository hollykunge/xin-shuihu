import { describe, expect, it } from 'vitest'
import { CAMP_LAYOUT } from './art'
import { build, newGame, seizeCamp } from './core/camp'
import { LANDMARKS, sceneSpots, SPOTS, spotBuilding } from './places'

describe('全景里可点的地点', () => {
  it('每个全景图层都有可点的范围，每个范围都对应建筑或地标', () => {
    for (const layer of Object.keys(CAMP_LAYOUT)) expect(SPOTS[layer], layer).toBeDefined()
    for (const spot of Object.keys(SPOTS)) expect(!!spotBuilding(spot) || spot in LANDMARKS, spot).toBe(true)
  })

  it('夺寨前什么都不能点；夺寨后只标出能建的地方，建好一座再标下一座', () => {
    const s = newGame(1)
    expect(sceneSpots(s)).toEqual([])
    s.res.wood = 100
    seizeCamp(s)
    const plans = () => sceneSpots(s).filter((p) => p.state === 'plan').map((p) => p.spot)
    expect(plans()).toEqual(['hut1'])
    build(s, 'hut')
    expect(plans()).toEqual(expect.arrayContaining(['hut2', 'field1', 'lumber']))
    expect(plans()).not.toContain('hut3')
    expect(sceneSpots(s).find((p) => p.spot === 'hut1')?.state).toBe('built')
  })
})
