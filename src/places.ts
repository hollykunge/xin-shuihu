// 山寨全景里可以点的地点：每处在画面里的范围、对应哪座建筑、没有建筑的地标说什么。
import { buildingVisible, specReady } from './core/camp'
import { BUILDINGS } from './core/data'
import { FLAG_HEROES, flagRaised } from './core/story'
import type { BuildingId, GameState } from './core/types'
import spotsJson from './assets/dajuyi/spots.json'
import altJson from './assets/dajuyi/alt.json'
import { level } from './core/estate'

/** [左, 上, 右, 下]，全景的百分比坐标，由 art-src/liangshan/大聚义/tools/game.py 生成 */
export type Rect = [number, number, number, number]
export const SPOTS = spotsJson as unknown as Record<string, Rect>
/** 有的地块早期是另一副样子（聚义厅一级是草厅），可点范围和图层都换成这一套 */
const ALT = altJson as unknown as Record<string, { layer: string; rect: Rect }>

/** 这处还没扩建：全景里是一级的简陋样子（聚义厅是草厅、草房是单间草棚……），扩建到二级才换成原画里的样子 */
export function spotSmall(s: GameState, spot: string): boolean {
  const b = spotBuilding(spot)
  return !!b && !!ALT[spot] && s.buildings[b] > 0 && level(s, b) < 2
}
/** 一级样子用的图层（没有就是 null） */
export const smallLayer = (spot: string): string | null => ALT[spot]?.layer ?? null

/** 这处眼下用哪张图层当正身（点选描边跟着它） */
export function spotLayer(s: GameState, spot: string): string {
  return spotSmall(s, spot) ? ALT[spot].layer : spot
}

/** 这处眼下的可点范围 */
export function spotRect(s: GameState, spot: string): Rect {
  return spotSmall(s, spot) ? ALT[spot].rect : SPOTS[spot]
}

/** 一种建筑能盖好几座的，全景里每座各占一块地：hut1…hut6、pass1…pass6、stockade1…4、naval1…4 */
const MULTI = /^(hut|pass|stockade|naval)(\d)$/

/** 全景地块 id -> 建筑 id（山田只有一块） */
export function spotBuilding(spot: string): BuildingId | null {
  const m = MULTI.exec(spot)
  if (m) return m[1] as BuildingId
  if (spot === 'field1') return 'field'
  return spot in BUILDINGS ? (spot as BuildingId) : null
}

/** 这块地是这种建筑的第几座（只能盖一座的都是 1） */
export function spotIndex(spot: string): number {
  const m = MULTI.exec(spot)
  return m ? Number(m[2]) : 1
}

interface Landmark {
  name: string
  /** 地标图标在 LANDMARK_IMAGE 里的 key */
  icon?: string
  shown: (s: GameState) => boolean
  text: (s: GameState) => string
}

/** 不靠建造出现的地点 */
export const LANDMARKS: Record<string, Landmark> = {
  pavilion: {
    name: '断金亭', shown: () => true,
    text: () => '半山路旁一座灰瓦小亭，取"二人同心，其利断金"的意思。坐在亭里往下看，八百里水泊尽收眼底。',
  },
  flag: {
    name: '旗杆', shown: (s) => s.buildings.hall > 0,
    text: (s) => (flagRaised(s)
      ? '忠义堂前一面杏黄大旗，上写"替天行道"四个字。晴天里，隔着水泊都望得见。'
      : `忠义堂前一根高高的旗杆，杆上还空着。等六关八寨立齐、${FLAG_HEROES} 位好汉聚了义，再挂旗。`),
  },
  beach: {
    name: '金沙滩', shown: () => true,
    text: (s) => (s.buildings.gate > 0
      ? '上山下山都在这里上船。渡船泊了一排，好汉们随时可以下山。'
      : '梁山南麓水边的一片沙滩，上山下山都得从这里过。眼下连条像样的渡船都没有。'),
  },
  tree: {
    name: '桃树', icon: 'tree', shown: (s) => !!s.landmarks.tree,
    text: () => '老妇留下的桃树苗，从被花石纲挖走的那棵老树根上分出来的。栽在聚义厅下面的坡上，长得不快，但活了。',
  },
  stele: {
    name: '石碑', icon: 'stele', shown: (s) => !!s.landmarks.stele,
    text: () => '老石匠立的碑，寨里每个人的名字都刻在上面，连吃奶的孩子也没落下。最顶上留着一大块空，等好汉们排了座次再刻。',
  },
}

export interface SceneSpot {
  spot: string
  /** built：已建成或地标，点开看详情；plan：可以建但还没建（要专精好汉的，得人已经在寨里），画一个标记 */
  state: 'built' | 'plan'
}

/** 当前全景里有哪些可点的地点 */
export function sceneSpots(s: GameState): SceneSpot[] {
  if (!s.seized) return []
  const out: SceneSpot[] = []
  for (const spot of Object.keys(SPOTS)) {
    if (spot in LANDMARKS) {
      if (LANDMARKS[spot].shown(s)) out.push({ spot, state: 'built' })
      continue
    }
    const b = spotBuilding(spot)
    if (!b) continue
    const n = spotIndex(spot)
    if (s.buildings[b] >= n) out.push({ spot, state: 'built' })
    else if (n === s.buildings[b] + 1 && s.buildings[b] < BUILDINGS[b].max && buildingVisible(s, b) && specReady(s, b)) out.push({ spot, state: 'plan' })
  }
  return out
}

export function spotName(spot: string): string {
  const b = spotBuilding(spot)
  return b ? BUILDINGS[b].names?.[spotIndex(spot) - 1] ?? BUILDINGS[b].name : LANDMARKS[spot]?.name ?? spot
}

/** 全景里这处要不要写上地名：能盖好几座的只在第一座写，免得满山都是同一个名字 */
const OLD_SPOTS = Object.fromEntries(['hall', 'council', 'granary', 'forge', 'shipyard', 'gate', 'kitchen', 'mine', 'lumber', 'stable', 'field1', 'pavilion', 'array'].map((k) => [k, true]))

export function spotLabeled(spot: string): boolean {
  // 整张全景缩在屏幕宽度里，挤在一起的小东西不写名字（仍然能点）
  if (['tree', 'flag', 'stele', 'beach'].includes(spot)) return false
  // 关隘、旱寨、水寨、酒店、草房、各处作坊个头小又多，都不写名字，点开才看到
  if (!(spot in OLD_SPOTS)) return false
  return spotIndex(spot) === 1
}
