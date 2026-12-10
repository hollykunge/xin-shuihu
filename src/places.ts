// 山寨全景里可以点的地点：每处在画面里的范围、对应哪座建筑、没有建筑的地标说什么。
import { buildingVisible } from './core/camp'
import { BUILDINGS } from './core/data'
import type { BuildingId, GameState } from './core/types'
import spotsJson from './assets/camp/spots.json'

/** [左, 上, 右, 下]，全景的百分比坐标，由 art-src/camp/plan.py 生成 */
export type Rect = [number, number, number, number]
export const SPOTS = spotsJson as unknown as Record<string, Rect>

/** 全景地块 id -> 建筑 id（六处营房都是草房，山田只有一块） */
export function spotBuilding(spot: string): BuildingId | null {
  if (spot.startsWith('hut')) return 'hut'
  if (spot === 'field1') return 'field'
  return spot in BUILDINGS ? (spot as BuildingId) : null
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
    text: () => '山脚路旁一座灰瓦小亭，取"二人同心，其利断金"的意思。坐在亭里往下看，八百里水泊尽收眼底。',
  },
  flag: {
    name: '旗杆', shown: (s) => s.buildings.hall > 0,
    text: () => '聚义厅前一根高高的旗杆，杆上还空着。等这寨子配得上那几个字的时候，再挂旗。',
  },
  beach: {
    name: '金沙滩', shown: () => true,
    text: (s) => (s.buildings.gate > 0
      ? '上山下山都在这里上船。渡船泊了一排，好汉们随时可以下山。'
      : '梁山南麓水边的一片沙滩，上山下山都得从这里过。眼下连条像样的渡船都没有。'),
  },
  fort: {
    name: '水寨', shown: () => true,
    text: () => '山脚东面的水里打了一圈木栅，留一道水门，里面泊着几只战船。八百里水泊就是梁山的城墙，官军的船进了芦苇荡，十个有九个出不来。',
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
  /** built：已建成或地标，点开看详情；plan：可以建但还没建，画一个标记 */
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
    const n = spot.startsWith('hut') ? Number(spot.slice(3)) : 1
    if (s.buildings[b] >= n) out.push({ spot, state: 'built' })
    else if (n === s.buildings[b] + 1 && s.buildings[b] < BUILDINGS[b].max && buildingVisible(s, b)) out.push({ spot, state: 'plan' })
  }
  return out
}

export function spotName(spot: string): string {
  const b = spotBuilding(spot)
  return b ? BUILDINGS[b].name : LANDMARKS[spot]?.name ?? spot
}

/** 全景里这处要不要写上地名：六处草房只在第一处写，免得满山都是同一个名字 */
export function spotLabeled(spot: string): boolean {
  // 整张全景缩在屏幕宽度里，挤在一起的小东西不写名字（仍然能点）
  if (['tree', 'flag', 'stele', 'beach'].includes(spot)) return false
  return !spot.startsWith('hut') || spot === 'hut1'
}
