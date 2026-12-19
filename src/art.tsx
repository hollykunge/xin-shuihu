// 美术资源表：哪张图给谁用、多大、要不要翻转或调色。换图只改这里。
import type { CSSProperties } from 'react'
import bgAltar from './assets/bg-altar.webp'
import bgBackhill from './assets/bg-backhill.webp'
import bgValley from './assets/bg-valley.webp'
import camp from './assets/dajuyi/base.webp'
import campScene from './assets/dajuyi/scene.json'
import campOutline from './assets/dajuyi/sel.json'
import routeBanner from './assets/camp5/banner.webp'
import routeHut from './assets/camp5/hut2.webp'
import flagIcon from './assets/camp5/flag.webp'
import icGate from './assets/ic-gate.webp'
import icStele from './assets/ic-stele.webp'
import type { Season } from './core/calendar'
import { BUILDINGS, HEROES } from './core/data'
import type { BuildingGroup } from './core/types'

export const CAMP_IMAGE = camp
/**
 * 山寨全景：第七十一回大聚义后的梁山总图（art-src/liangshan/大聚义），裸山底图 + 从原画上原样切下的图层。
 * 图层分地面（院地台基）、道路、舟船、建筑，每张归一处地块（那处建成才画；* 的一直画）。
 * 全部建成时按 scene.json 的次序叠出来就是原画，一个像素不差（art-src/liangshan/大聚义/tools/game.py 出图时校验）。
 * 图层位置是 [左, 上, 宽] 的百分比。地块的正身建筑图层 key 就是地块 id（hall、pass1…），其余是 <地块>.<g|r|b|x><序号>
 */
type ScenePiece = [key: string, owner: string, left: number, top: number, width: number]
const SCENE = campScene as unknown as { width: number; height: number; pieces: ScenePiece[] }
export const CAMP_LAYER: Record<string, string> = Object.fromEntries(
  Object.entries(import.meta.glob<string>('./assets/dajuyi/p/*.webp', { eager: true, import: 'default' })).map(([k, v]) => [k.slice(k.lastIndexOf('/') + 1, -5), v]),
)
export const CAMP_LAYOUT: Record<string, [number, number, number]> = Object.fromEntries(SCENE.pieces.map(([k, , x, y, w]) => [k, [x, y, w]]))
/** 图层从底到顶的次序：先画的被后画的挡住 */
export const CAMP_ORDER: Record<string, number> = Object.fromEntries(SCENE.pieces.map(([k], i) => [k, i]))
/** 每张图层归哪处地块；'*' 是一直都在的（远岸村舍、湖上的船、上山的主路） */
export const CAMP_OWNER: Record<string, string> = Object.fromEntries(SCENE.pieces.map(([k, owner]) => [k, owner]))
/** 点选建筑时的描边：沿房子本身轮廓的一圈金线（assets/dajuyi/sel），key 是地块 id，位置同样是百分比 */
export const CAMP_OUTLINE: Record<string, string> = Object.fromEntries(
  Object.entries(import.meta.glob<string>('./assets/dajuyi/sel/*.webp', { eager: true, import: 'default' })).map(([k, v]) => [k.slice(k.lastIndexOf('/') + 1, -5), v]),
)
export const CAMP_OUTLINE_LAYOUT = campOutline as unknown as Record<string, [number, number, number]>

/** 全景：底图、各建筑图层、图层位置。四季和夜景都用这一套，夜里盖一层青蓝月色 */
export interface CampArt { base: string; layer: Record<string, string>; layout: Record<string, [number, number, number]> }
const CAMP: CampArt = { base: camp, layer: CAMP_LAYER, layout: CAMP_LAYOUT }
const SEASON_LIST: Season[] = ['spring', 'summer', 'autumn', 'winter']
export const CAMP_ART = Object.fromEntries(SEASON_LIST.map((k) => [k, CAMP])) as Record<Season, CampArt>
export const CAMP_NIGHT = Object.fromEntries(SEASON_LIST.map((k) => [k, undefined])) as Record<Season, CampArt | undefined>
/** 全景原画的像素宽高：1586×992 */
export const CAMP_SIZE: readonly [number, number] = [SCENE.width, SCENE.height]
/** 全景的宽高比（宽 / 高） */
export const CAMP_ASPECT = SCENE.width / SCENE.height
/** 出征各处的背景；raid 是守寨，就在自家山上 */
export const MAP_IMAGE: Record<string, string> = { backhill: bgBackhill, valley: bgValley, altar: bgAltar, raid: camp }

const named = (files: Record<string, string>, prefix: string) =>
  Object.fromEntries(Object.entries(files).map(([k, v]) => [k.slice(k.lastIndexOf(prefix) + prefix.length, -5), v]))
/** 出征页的竖版路线底图（route-*，水墨空山水，art-src/route5），key 为地图 id */
export const ROUTE_IMAGE: Record<string, string> = named(import.meta.glob<string>('./assets/route-*.webp', { eager: true, import: 'default' }), 'route-')
/** 路线图上一处处去处的小图：营地、箱子、小庙，头目的地方每章一张（boss-<地图>）；起程的旗台、村落借山寨全景的 */
export const ROUTE_SPRITE: Record<string, string> = {
  ...named(import.meta.glob<string>('./assets/rt-*.webp', { eager: true, import: 'default' }), 'rt-'),
  gate: routeBanner, spring: routeHut,
}
/** 走地图时挡路的山石树木（mk-*），每章几种，按坐标挑一张，同一处永远是同一张 */
const WALL_SPRITE: Record<string, string> = named(import.meta.glob<string>('./assets/mk-*.webp', { eager: true, import: 'default' }), 'mk-')
const WALL_KINDS: Record<string, string[]> = {
  backhill: ['hill1', 'peach', 'hill2', 'peach', 'rock'],
  valley: ['reed', 'willow', 'rock', 'reed', 'hill1'],
  altar: ['poplar', 'pine', 'poplar', 'hill2', 'rock'],
}
export function wallSprite(mapId: string, x: number, y: number): string {
  const list = WALL_KINDS[mapId]
  return WALL_SPRITE[list[(x * 7 + y * 13 + x * y) % list.length]]
}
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
export const LANDMARK_IMAGE: Record<string, string> = { ...LANDMARK, stele: icStele, flag: flagIcon }
/** 好汉全身立绘（透明底，朝右），key 为名册 id */
/** 流民各工种的人物小像（art-src/qwen_spec.py 的 jb-*），key 为工种 id */
export const JOB_IMAGE: Record<string, string> = named(import.meta.glob<string>('./assets/jb-*.webp', { eager: true, import: 'default' }), 'jb-')
export const HERO_PORTRAIT: Record<string, string> = named(import.meta.glob<string>('./assets/hr-*.webp', { eager: true, import: 'default' }), 'hr-')
/** 海报式的成图（自带题字）：大卡按原图 3:4 整张放，不裁、不分层、不叠名牌。
 *  值是脸的横向位置（background-position 的 x），裁小头像时用 */
export const HERO_POSTER: Record<string, string> = { husanniang: '80%', sunerniang: '52%' }
/** 大卡的景深分层（art-src/cutout.py 从 hr-* / cls-* 拆出）：bg 是抹掉人物的底，fig 是抠出的人物（透明底），
 *  两张与原图同尺寸、像素对齐。key 为名册 id，无名好汉为 cls-<职业>。
 *  没有分层的（扈三娘、孙二娘）大卡直接用整张 hr-* */
const HERO_PLATE = named(import.meta.glob<string>('./assets/hrb-*.webp', { eager: true, import: 'default' }), 'hrb-')
const HERO_FIGURE = named(import.meta.glob<string>('./assets/hrf-*.webp', { eager: true, import: 'default' }), 'hrf-')
export const heroLayers = (key: string): { bg: string; fig: string } | null =>
  HERO_PLATE[key] && HERO_FIGURE[key] ? { bg: HERO_PLATE[key], fig: HERO_FIGURE[key] } : null
/** 好汉卡片背景（该好汉的成名之地），key 为名册 id */
export const HERO_CARD_BG: Record<string, string> = named(import.meta.glob<string>('./assets/cb-*.webp', { eager: true, import: 'default' }), 'cb-')

/** 奇遇卡上面的横幅（art-src/relics 的 ev-*），key 为奇遇 id */
const ROAD_IMAGE: Record<string, string> = named(import.meta.glob<string>('./assets/ev-*.webp', { eager: true, import: 'default' }), 'ev-')

/** 剧情配图：返回背景大图和（可选的）前景物件。hero:<id> 是好汉的立绘，road:<id> 是奇遇，item:<id>@<地图> 是在那里得的宝物 */
export function storyArt(key: string): { bg: string; icon?: string } {
  if (key.startsWith('road:')) return { bg: ROAD_IMAGE[key.slice(5)] ?? camp }
  if (key.startsWith('item:')) {
    const [id, map] = key.slice(5).split('@')
    return { bg: MAP_IMAGE[map] ?? camp, icon: ITEM_IMAGE[id] }
  }
  if (MAP_IMAGE[key]) return { bg: MAP_IMAGE[key] }
  if (key.startsWith('hero:')) {
    const id = key.slice(5)
    return { bg: HERO_CARD_BG[id] ?? camp, icon: HERO_FIGURE[id] ?? spriteOf(id)?.src }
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
/** 好汉战斗全身像（透明底，朝右；art-src/qwen_gen.py 出图），key 为名册 id，无名好汉是 cls-<职业> */
export const HERO_BODY: Record<string, string> = named(import.meta.glob<string>('./assets/fb-*.webp', { eager: true, import: 'default' }), 'fb-')

export const SPRITES: Record<string, SpriteDef> = {
  // 好汉（全身像朝右）：名册里的好汉用自己的全身像，没有的退回职业全身像（spriteOf）
  ...Object.fromEntries(Object.entries(HERO_BODY).filter(([id]) => !id.startsWith('cls-')).map(([id, src]) => [id, { src, size: id === 'luzhishen' || id === 'likui' ? 42 : 40 }])),
  sword: { src: HERO_BODY['cls-sword'] ?? SG.sword, size: 38 },
  talisman: { src: HERO_BODY['cls-talisman'] ?? SG.talisman, size: 36 },
  pill: { src: HERO_BODY['cls-pill'] ?? SG.pill, size: 34 },
  body: { src: HERO_BODY['cls-body'] ?? SG.body, size: 40 },
  // 敌人：立绘一律朝左（导出时已按朝向翻好）
  rat: { src: SG.rat, size: 34 },
  wolf: { src: SG.wolf, size: 38 },
  puppet: { src: SG.puppet, size: 39 },
  ghost: { src: SG.ghost, size: 37 },
  // 禁军和州里的官军同一身打扮，先用同一张立绘
  garrison: { src: SG.puppet, size: 40 },
  archer: { src: SG.ghost, size: 38 },
  // 来剿寨的官兵还没有自己的立绘，先用官军、禁军的；领头的画大一些
  militia: { src: SG.ghost, size: 33 },
  drill: { src: SG.puppet, size: 44 },
  marshal: { src: SG.puppet, size: 48 },
  cultist: { src: SG.cultist, size: 38 },
  guardian: { src: SG.guardian, size: 45 },
  envoy: { src: SG.envoy, size: 45 },
  husk: { src: SG.husk, size: 37 },
  warden: { src: SG.warden, size: 37 },
  acolyte: { src: SG.acolyte, size: 35 },
  keeper: { src: SG.keeper, size: 46 },
  // 青州的兵马和几路有名有姓的官兵，先借现成的官军画
  rider: { src: SG.ghost, size: 38 },
  pikeman: { src: SG.puppet, size: 40 },
  huyan: { src: HERO_BODY.huyanzhuo ?? SG.puppet, size: 48, flip: !!HERO_BODY.huyanzhuo },
  huyan1: { src: HERO_BODY.huyanzhuo ?? SG.puppet, size: 46, flip: !!HERO_BODY.huyanzhuo },
  chain: { src: SG.puppet, size: 42 },
  hetao: { src: SG.puppet, size: 40 },
  huangan: { src: SG.puppet, size: 44 },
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

