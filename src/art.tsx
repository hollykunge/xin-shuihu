// 美术资源表：哪张图给谁用、多大、要不要翻转或调色。换图只改这里。
import type { CSSProperties } from 'react'
import bgAltar from './assets/bg-altar.webp'
import bgBackhill from './assets/bg-backhill.webp'
import bgValley from './assets/bg-valley.webp'
import camp from './assets/camp/base.webp'
import campLayout from './assets/camp/layers.json'
import outlineLayout from './assets/camp/sel/layers.json'
import icGate from './assets/ic-gate.webp'
import icStele from './assets/ic-stele.webp'
import type { Season } from './core/calendar'
import { BUILDINGS, HEROES } from './core/data'
import type { BuildingGroup, ResId } from './core/types'
import { Icon } from './icons'

export const CAMP_IMAGE = camp
/** 山寨全景的各层图片，以及它们在画面里的位置（左、上、宽，均为百分比） */
export const CAMP_LAYER: Record<string, string> = Object.fromEntries(
  Object.entries(import.meta.glob<string>('./assets/camp/*.webp', { eager: true, import: 'default' })).map(([k, v]) => [k.slice(k.lastIndexOf('/') + 1, -5), v]),
)
export const CAMP_LAYOUT = campLayout as unknown as Record<string, [number, number, number]>
/** 点选建筑时的描边：沿房子本身轮廓的一圈金线（assets/camp/sel，pack.py 生成），位置同样是百分比 */
export const CAMP_OUTLINE: Record<string, string> = Object.fromEntries(
  Object.entries(import.meta.glob<string>('./assets/camp/sel/*.webp', { eager: true, import: 'default' })).map(([k, v]) => [k.slice(k.lastIndexOf('/') + 1, -5), v]),
)
export const CAMP_OUTLINE_LAYOUT = outlineLayout as unknown as Record<string, [number, number, number]>

/** 一个季节的整套全景：底图、各建筑图层、图层位置 */
export interface CampArt { base: string; layer: Record<string, string>; layout: Record<string, [number, number, number]> }
const SUMMER: CampArt = { base: camp, layer: CAMP_LAYER, layout: CAMP_LAYOUT }
/**
 * 夏天白天用 assets/camp；其余每一套在 assets/camp-<名字> 下：spring、autumn、winter 是白天，
 * summer-night、spring-night … 是那一季的夜景。白天没画的季节先用夏天的，夜景没画就没有（画面改用压暗的白天）。
 */
/**
 * 夏天白天那一套已经换成分层的新全景（水泊、梁山、山路、逐座建模的建筑）；其余七套还是旧画法，房子的样子对不上，
 * 先不用：四季都显示夏天那套，夜里把白天压暗。哪一套按新办法重做好了，把名字加进来。
 */
const CAMP_SETS_READY: string[] = []
const campSets = (() => {
  const images = import.meta.glob<string>('./assets/camp-*/*.webp', { eager: true, import: 'default' })
  const layouts = import.meta.glob<Record<string, [number, number, number]>>('./assets/camp-*/layers.json', { eager: true, import: 'default' })
  return (name: string): CampArt | undefined => {
    if (!CAMP_SETS_READY.includes(name)) return undefined
    const dir = `./assets/camp-${name}/`
    const layout = layouts[`${dir}layers.json`]
    const base = images[`${dir}base.webp`]
    if (!layout || !base) return undefined
    const layer = Object.fromEntries(Object.entries(images).filter(([k]) => k.startsWith(dir)).map(([k, v]) => [k.slice(dir.length, -5), v]))
    return { base, layer, layout }
  }
})()
const SEASON_LIST: Season[] = ['spring', 'summer', 'autumn', 'winter']
export const CAMP_ART = Object.fromEntries(SEASON_LIST.map((k) => [k, campSets(k) ?? SUMMER])) as Record<Season, CampArt>
export const CAMP_NIGHT = Object.fromEntries(SEASON_LIST.map((k) => [k, campSets(`${k}-night`)])) as Record<Season, CampArt | undefined>
/** 全景的宽高比（宽 / 高） */
export const CAMP_ASPECT = 3 / 2
export const MAP_IMAGE: Record<string, string> = { backhill: bgBackhill, valley: bgValley, altar: bgAltar }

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
/** 还没画图标的建筑先借同类建筑的图 */
const GROUP_ICON: Record<BuildingGroup, string> = { core: 'hall', pass: 'gate', stockade: 'hall', inn: 'array', command: 'hall', works: 'forge' }
export function buildingImage(id: string): string {
  if (BUILDING_IMAGE[id]) return BUILDING_IMAGE[id]
  if (id === 'naval') return icGate
  const group = BUILDINGS[id as keyof typeof BUILDINGS]?.group
  return BUILDING_IMAGE[group ? GROUP_ICON[group] : 'hall']
}
/** 装备图，key 为装备 id */
export const ITEM_IMAGE: Record<string, string> = named(import.meta.glob<string>('./assets/it-*.webp', { eager: true, import: 'default' }), 'it-')
const LANDMARK: Record<string, string> = named(import.meta.glob<string>('./assets/lm-*.webp', { eager: true, import: 'default' }), 'lm-')
export const LANDMARK_IMAGE: Record<string, string> = { ...LANDMARK, stele: icStele }
/** 好汉全身立绘（透明底，朝右），key 为名册 id */
export const HERO_PORTRAIT: Record<string, string> = named(import.meta.glob<string>('./assets/hr-*.webp', { eager: true, import: 'default' }), 'hr-')
/** 好汉卡片背景（该好汉的成名之地），key 为名册 id */
export const HERO_CARD_BG: Record<string, string> = named(import.meta.glob<string>('./assets/cb-*.webp', { eager: true, import: 'default' }), 'cb-')

/** 剧情配图：返回背景大图和（可选的）前景物件。hero:<id> 是闻名来投的好汉 */
export function storyArt(key: string): { bg: string; icon?: string } {
  if (MAP_IMAGE[key]) return { bg: MAP_IMAGE[key] }
  if (key.startsWith('hero:')) {
    const id = key.slice(5)
    return { bg: HERO_CARD_BG[id] ?? camp, icon: spriteOf(id)?.src }
  }
  return { bg: camp, icon: BUILDING_IMAGE[key] ?? LANDMARK_IMAGE[key] }
}


interface SpriteDef {
  src: string
  /** 战斗场景里的高度，占场景高度的百分比 */
  size: number
  /** 左右翻转（画反了朝向的立绘） */
  flip?: boolean
  /** 同一张图调色后当另一种怪用（临时方案，等专属立绘） */
  filter?: string
  opacity?: number
}

const SG: Record<string, string> = named(import.meta.glob<string>('./assets/sg-*.webp', { eager: true, import: 'default' }), 'sg-')

export const SPRITES: Record<string, SpriteDef> = {
  // 好汉（立绘朝右）：名册里的好汉用自己的立绘，无名好汉用职业立绘
  ...Object.fromEntries(Object.entries(HERO_PORTRAIT).map(([id, src]) => [id, { src, size: id === 'luzhishen' ? 42 : 40 }])),
  sword: { src: SG.sword, size: 38 },
  talisman: { src: SG.talisman, size: 36 },
  pill: { src: SG.pill, size: 34 },
  body: { src: SG.body, size: 40 },
  // 敌人：立绘朝左；画成朝右的几张用 flip 翻过来
  rat: { src: SG.rat, size: 34 },
  wolf: { src: SG.wolf, size: 38 },
  puppet: { src: SG.puppet, size: 39, flip: true },
  ghost: { src: SG.ghost, size: 37 },
  cultist: { src: SG.cultist, size: 38, flip: true },
  guardian: { src: SG.guardian, size: 46, flip: true },
  envoy: { src: SG.envoy, size: 48 },
  husk: { src: SG.husk, size: 37, flip: true },
  warden: { src: SG.warden, size: 41, flip: true },
  acolyte: { src: SG.acolyte, size: 35, flip: true },
  keeper: { src: SG.keeper, size: 54 },
}

/** 立绘：名册里还没画立绘的好汉，先用他职业的立绘 */
export function spriteOf(id: string): SpriteDef | undefined {
  return SPRITES[id] ?? SPRITES[HEROES.find((d) => d.id === id)?.cls ?? '']
}

export function Sprite({ id, className, style }: { id: string; className?: string; style?: CSSProperties }) {
  const sp = spriteOf(id)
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

// 资源小图标：用 icons.tsx 里自绘的那一套，随文字颜色变化
export function ResIcon({ id }: { id: ResId }) {
  return <Icon name={id} className={`ricon r-${id}`} />
}
