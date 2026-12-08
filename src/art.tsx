// 美术资源表：哪张图给谁用、多大、要不要翻转或调色。换图只改这里。
import type { CSSProperties } from 'react'
import bgAltar from './assets/bg-altar.webp'
import bgBackhill from './assets/bg-backhill.webp'
import bgValley from './assets/bg-valley.webp'
import camp from './assets/camp/base.webp'
import campLayout from './assets/camp/layers.json'
import icChest from './assets/ic-chest.webp'
import icBoss from './assets/ic-boss.webp'
import icFoe from './assets/ic-foe.webp'
import icMe from './assets/ic-me.webp'
import icGate from './assets/ic-gate.webp'
import icLantern from './assets/ic-lantern.webp'
import icSpring from './assets/ic-spring.webp'
import icStele from './assets/ic-stele.webp'
import spBody from './assets/sp-body.webp'
import pilgrim from './assets/sp-pilgrim.webp'
import workerMeta from './assets/workers/workers.json'
import type { JobId, ResId } from './core/types'

export const CAMP_IMAGE = camp
/** 坞堡全景的各层图片，以及它们在画面里的位置（左、上、宽，均为百分比） */
export const CAMP_LAYER: Record<string, string> = Object.fromEntries(
  Object.entries(import.meta.glob<string>('./assets/camp/*.webp', { eager: true, import: 'default' })).map(([k, v]) => [k.slice(k.lastIndexOf('/') + 1, -5), v]),
)
export const CAMP_LAYOUT = campLayout as unknown as Record<string, [number, number, number]>
export const MAP_IMAGE: Record<string, string> = { backhill: bgBackhill, valley: bgValley, altar: bgAltar }

/** 坞堡里干活的小人：每种一条 4 帧动画图。aspect 为单帧宽高比，ax 为脚底在单帧里的横向位置（0~1），h 为单帧高度与人物身高之比 */
export const WORKER_SHEET: Record<string, string> = Object.fromEntries(
  Object.entries(import.meta.glob<string>('./assets/workers/*.webp', { eager: true, import: 'default' })).map(([k, v]) => [k.slice(k.lastIndexOf('/') + 1, -5), v]),
)
export const WORKER_META = workerMeta as Record<string, { aspect: number; ax: number; h: number }>
/** 小人站的位置：[脚底横向 %, 脚底纵向 %, 是否朝左]，坐标与全景图层相同 */
type Spot = [number, number, boolean?]
export interface CrewDef {
  /** 跟随哪个全景图层出现 */
  layer: string
  type: string
  spots: Spot[]
  /** 有对应职业时，按分配到该职业的人数逐个出现；同职业的多个图层按顺序填满 */
  job?: JobId
}
export const CAMP_CREW: CrewDef[] = [
  { layer: 'field1', type: 'farmer', job: 'farmer', spots: [[3.5, 49], [7, 53.5], [4.5, 57.5]] },
  { layer: 'field2', type: 'farmer', job: 'farmer', spots: [[92.5, 51], [96, 55, true], [93, 59]] },
  { layer: 'field3', type: 'farmer', job: 'farmer', spots: [[3.5, 69], [7, 73], [4.5, 78]] },
  { layer: 'lumber', type: 'woodcutter', job: 'woodcutter', spots: [[4.5, 37.5], [9.5, 37.5, true]] },
  { layer: 'mine', type: 'miner', job: 'miner', spots: [[92, 34.5], [98.5, 35, true]] },
  { layer: 'array', type: 'vendor', job: 'gatherer', spots: [[61.5, 77.5], [69, 78], [75.5, 72.5, true]] },
  { layer: 'forge', type: 'smith', spots: [[24, 78]] },
  { layer: 'kitchen', type: 'cook', spots: [[79.5, 29.5, true]] },
  { layer: 'hall', type: 'guard', spots: [[45.5, 37.5], [55, 37.5, true]] },
  { layer: 'gate', type: 'guard', spots: [[44.5, 73], [55.5, 73, true]] },
  { layer: 'hut1', type: 'sweeper', spots: [[26, 29.5, true]] },
  { layer: 'hut3', type: 'sweeper', spots: [[26, 41.5, true]] },
  { layer: 'hut5', type: 'sweeper', spots: [[26, 53.5, true]] },
  { layer: 'hut2', type: 'sweeper', spots: [[74.5, 41.5]] },
  { layer: 'hut4', type: 'sweeper', spots: [[74.5, 53.5]] },
  { layer: 'hut6', type: 'sweeper', spots: [[74.5, 65.5]] },
]
/** 挑夫在两座民居和广场之间来回走：[起点横向 %, 终点横向 %, 脚底纵向 %] */
export const PORTER_PATH = [28, 42, 59.5] as const
/** 小人身高，占全景高度的百分比 */
export const WORKER_HEIGHT = 4.6

// 墙和地面各有几种变体，按坐标挑一张，避免整片重复
const tiles = import.meta.glob<string>('./assets/tile-*.webp', { eager: true, import: 'default' })
const pick = (kind: string) => Object.keys(tiles).filter((k) => k.includes(`tile-${kind}-`)).sort().map((k) => tiles[k])
const FLOORS = pick('floor')
const WALLS = pick('wall')
export function tileTexture(wall: boolean, x: number, y: number): string {
  const list = wall ? WALLS : FLOORS
  return list[(x * 7 + y * 13 + x * y) % list.length]
}
/** 每张地图给贴图加一层色调 */
export const MAP_TINT: Record<string, string> = {
  backhill: 'hue-rotate(40deg) saturate(1.3)',
  valley: 'hue-rotate(-70deg) saturate(1.5) brightness(0.95)',
  altar: 'sepia(0.5) saturate(1.4) brightness(1.05)',
}

const named = (files: Record<string, string>, prefix: string) =>
  Object.fromEntries(Object.entries(files).map(([k, v]) => [k.slice(k.lastIndexOf(prefix) + prefix.length, -5), v]))
/** 建筑图，key 为建筑 id */
export const BUILDING_IMAGE: Record<string, string> = named(import.meta.glob<string>('./assets/bd-*.webp', { eager: true, import: 'default' }), 'bd-')
/** 装备图，key 为装备 id */
export const ITEM_IMAGE: Record<string, string> = named(import.meta.glob<string>('./assets/it-*.webp', { eager: true, import: 'default' }), 'it-')
const LANDMARK: Record<string, string> = named(import.meta.glob<string>('./assets/lm-*.webp', { eager: true, import: 'default' }), 'lm-')
export const LANDMARK_IMAGE: Record<string, string> = { ...LANDMARK, stele: icStele, lamp: icLantern }

/** 剧情配图：返回背景大图和（可选的）前景物件 */
export function storyArt(key: string): { bg: string; icon?: string } {
  if (MAP_IMAGE[key]) return { bg: MAP_IMAGE[key] }
  return { bg: camp, icon: BUILDING_IMAGE[key] ?? LANDMARK_IMAGE[key] }
}

/** 探索地图上的格子图标 */
export const TILE_ICON = { me: icMe, foe: icFoe, boss: icBoss, chest: icChest, spring: icSpring, event: icStele, gate: icGate }
export type TileKind = keyof typeof TILE_ICON

interface SpriteDef {
  src: string
  /** 战斗场景里的高度，占场景高度的百分比 */
  size: number
  /** 原图朝左，我方单位需要翻转成朝右 */
  flip?: boolean
  /** 同一张图调色后当另一种怪用（临时方案，等专属立绘） */
  filter?: string
  opacity?: number
}

const SG: Record<string, string> = named(import.meta.glob<string>('./assets/sg-*.webp', { eager: true, import: 'default' }), 'sg-')

export const SPRITES: Record<string, SpriteDef> = {
  // 部将（立绘朝右）
  sword: { src: SG.sword, size: 38 },
  talisman: { src: SG.talisman, size: 36 },
  pill: { src: SG.pill, size: 34 },
  body: { src: SG.body, size: 40 },
  // 敌军（立绘朝左）
  rat: { src: SG.rat, size: 32 },
  wolf: { src: SG.wolf, size: 38 },
  puppet: { src: SG.puppet, size: 38 },
  ghost: { src: SG.ghost, size: 36 },
  cultist: { src: SG.cultist ?? pilgrim, size: 35 },
  guardian: { src: SG.guardian, size: 46 },
  envoy: { src: SG.envoy, size: 50 },
  husk: { src: SG.husk, size: 37 },
  warden: { src: SG.warden, size: 41 },
  acolyte: { src: SG.acolyte, size: 34 },
  keeper: SG.keeper ? { src: SG.keeper, size: 56 } : { src: spBody, size: 56, flip: true },
}

export function Sprite({ id, className, style }: { id: string; className?: string; style?: CSSProperties }) {
  const sp = SPRITES[id]
  if (!sp) return null
  return (
    <img
      src={sp.src}
      className={className}
      draggable={false}
      alt=""
      style={{ filter: sp.filter, opacity: sp.opacity, transform: sp.flip ? 'scaleX(-1)' : undefined, ...style }}
    />
  )
}

// 资源小图标：手绘的简单线稿，随文字颜色变化
const ICON: Record<ResId, React.ReactNode> = {
  wood: <><rect x="2" y="6" width="12" height="5" rx="2.5" /><circle cx="11.5" cy="8.5" r="1" /><path d="M5 6l1-2.5" /></>,
  grain: <><path d="M8 14V5" /><path d="M8 5c-2 0-3-1.5-3-3 2 0 3 1.5 3 3zM8 5c2 0 3-1.5 3-3-2 0-3 1.5-3 3zM8 9c-2 0-3-1.5-3-3 2 0 3 1.5 3 3zM8 9c2 0 3-1.5 3-3-2 0-3 1.5-3 3z" /></>,
  iron: <><path d="M4.5 6h7l2.5 5H2z" /><path d="M4.5 6l1.5 5M11.5 6L10 11" /></>,
  stone: <><path d="M8 1.5l4.5 5L8 14.5 3.5 6.5z" /><path d="M3.5 6.5h9M8 1.5v13" /></>,
  ration: <><path d="M3 10a5 5 0 0110 0z" /><path d="M2 12.5h12M6 7.5l.5-1M9.5 7.5l.5-1" /></>,
  core: <><circle cx="8" cy="8" r="5.5" /><path d="M8 5a3 3 0 103 3 1.5 1.5 0 10-1.5 1.5" /></>,
}

export function ResIcon({ id }: { id: ResId }) {
  return (
    <svg className={`ricon r-${id}`} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">
      {ICON[id]}
    </svg>
  )
}
