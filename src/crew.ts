// 山寨全景里干活的小人：站在哪、什么时候出现、怎么动。界面只负责按这里的结果摆出来。
import workerMeta from './assets/workers/workers.json'
import type { GameState, JobId } from './core/types'

/** 每种小人一条横排动画图 */
export const WORKER_SHEET: Record<string, string> = Object.fromEntries(
  Object.entries(import.meta.glob<string>('./assets/workers/*.webp', { eager: true, import: 'default' })).map(([k, v]) => [k.slice(k.lastIndexOf('/') + 1, -5), v]),
)
/** aspect 单帧宽高比；ax 脚底在单帧里的横向位置（0~1）；h 单帧高度与人物身高之比；frames 帧数 */
export const WORKER_META = workerMeta as Record<string, { aspect: number; ax: number; h: number; frames: number }>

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
/**
 * 草房这一类建筑的一套小人：门前扫地的妇人、屋旁晾衣的妇人。六间草房用的是同一套，位置跟着各自的门口走。
 * x、y 是这间草房门口的位置。
 */
const hutCrew = (layer: string, x: number, y: number): CrewDef[] => [
  { layer, type: 'sweeper', spots: [[x - 1.6, y]] },
  { layer, type: 'laundry', spots: [[x + 1.7, y + 0.1, true]] },
]
/** 每一类建筑有自己的一套小人；同一类建筑（六间草房）用同一套 */
export const CAMP_CREW: CrewDef[] = [
  // 山田：农夫；伐木场：樵夫；铁矿：矿工；山下酒店：酒保 —— 按分配到这个活计的人数出现
  { layer: 'field1', type: 'farmer', job: 'farmer', spots: [[29, 50.4], [33.5, 52.4, true], [36, 54.2], [30.5, 54.4, true]] },
  { layer: 'lumber', type: 'woodcutter', job: 'woodcutter', spots: [[19.8, 46.8], [24.8, 46.9, true], [22.3, 47.4]] },
  { layer: 'mine', type: 'miner', job: 'miner', spots: [[68.3, 62], [72.2, 62.3, true], [70.3, 62.8]] },
  { layer: 'array', type: 'vendor', job: 'gatherer', spots: [[86, 37.6], [91.5, 37.2, true], [88.6, 37.9]] },
  { layer: 'array', type: 'drinker', spots: [[90.3, 37.5, true]] }, // 酒店门前喝酒的客人
  // 铁匠铺：铁匠
  { layer: 'forge', type: 'smith', spots: [[60.8, 49.4]] },
  // 伙房：掌勺的伙夫、舂米的汉子
  { layer: 'kitchen', type: 'cook', spots: [[63.8, 29.9]] },
  { layer: 'kitchen', type: 'pounder', spots: [[67.6, 29.9, true]] },
  // 聚义厅：厅前练棍的喽啰
  { layer: 'hall', type: 'trainee', spots: [[50.8, 29.4], [59.8, 29.2, true]] },
  // 山门：把门的守卫、码头渡船上撑篙的船夫
  { layer: 'gate', type: 'guard', spots: [[42.9, 75.4], [47.6, 75.4, true]] },
  { layer: 'gate', type: 'boatman', spots: [[60.5, 84]] },
  // 草房：x、y 是门口
  ...hutCrew('hut1', 28.6, 37.4),
  ...hutCrew('hut2', 34.4, 41.6),
  ...hutCrew('hut3', 37.2, 46.5),
  ...hutCrew('hut4', 42.5, 36.7),
  ...hutCrew('hut5', 44.8, 42.3),
  ...hutCrew('hut6', 48.1, 47),
  // 桃树：浇水的老妇；石碑：刻字的石匠
  { layer: 'tree', type: 'waterer', spots: [[37.2, 33.2]] },
  { layer: 'stele', type: 'mason', spots: [[41.7, 79.9]] },
]
/** 挑夫在金沙滩上来回走：[起点横向 %, 终点横向 %, 脚底纵向 %] */
export const PORTER_PATH = [37.5, 46.5, 84.6] as const
/** 小人身高，占全景高度的百分比 */
export const WORKER_HEIGHT = 2.6

/**
 * 每种小人的动作节奏。beats 是一个动作循环：[第几帧, 停留毫秒]，举起慢、落下快、砸中时停一下；
 * 做 reps 遍后在 rest 那一帧歇一会儿。impact 为砸中的那一帧，到这一帧时身体轻轻一沉。
 * roam：边干活边左右挪动的幅度（以自身宽度计）；turn：站久了偶尔回头。
 */
export interface Motion {
  beats: [number, number][]
  reps?: number
  rest?: [number, number]
  impact?: number
  roam?: number
  turn?: boolean
}
/** 4 帧动画图用的节奏 */
const MOTION_4: Record<string, Motion> = {
  farmer: { beats: [[0, 420], [1, 90], [2, 320], [3, 230]], reps: 3, rest: [3, 1500], impact: 2 },
  woodcutter: { beats: [[0, 460], [1, 80], [2, 300], [3, 260]], reps: 2, rest: [3, 1700], impact: 2 },
  miner: { beats: [[0, 400], [1, 90], [2, 300], [3, 240]], reps: 3, rest: [3, 1300], impact: 2 },
  smith: { beats: [[0, 260], [1, 70], [2, 190], [3, 160]], reps: 4, rest: [3, 1000], impact: 2 },
  cook: { beats: [[0, 320], [1, 300], [2, 320], [3, 300]], reps: 3, rest: [0, 900] },
  vendor: { beats: [[0, 520], [1, 480], [0, 420], [1, 460], [2, 1300], [3, 900]], rest: [3, 2200], turn: true },
  guard: { beats: [[0, 2600], [1, 1400], [2, 2200], [3, 1500]], turn: true },
  sweeper: { beats: [[0, 270], [1, 250], [2, 250], [3, 300]], reps: 4, rest: [0, 1600], roam: 1.2 },
  porter: { beats: [[0, 190], [1, 190], [2, 190], [3, 190]] },
}
/** 8 帧动画图用的节奏：第 1 帧是准备姿势，第 4 帧举到最高，第 7 帧砸中 */
const swing = (ready: number, up: number, top: number, down: number, hit: number, back: number): [number, number][] =>
  [[0, ready], [1, up], [2, up], [3, top], [4, down], [5, down], [6, hit], [7, back]]
const MOTION_8: Record<string, Motion> = {
  farmer: { beats: swing(140, 110, 260, 60, 300, 160), reps: 3, rest: [0, 1500], impact: 6 },
  woodcutter: { beats: swing(160, 115, 300, 55, 320, 200), reps: 2, rest: [0, 1700], impact: 6 },
  miner: { beats: swing(140, 110, 260, 60, 300, 180), reps: 3, rest: [0, 1300], impact: 6 },
  smith: { beats: swing(90, 80, 170, 45, 190, 110), reps: 4, rest: [0, 1000], impact: 6 },
  cook: { beats: [0, 1, 2, 3, 4, 5, 6, 7].map((f) => [f, 160] as [number, number]), reps: 3, rest: [0, 800] },
  vendor: { beats: [[0, 500], [1, 200], [2, 600], [3, 500], [4, 300], [5, 700], [6, 800], [7, 400]], rest: [0, 1800], turn: true },
  guard: { beats: [[0, 1800], [1, 500], [2, 1500], [3, 500], [4, 1800], [5, 500], [6, 1200], [7, 600]], turn: true },
  sweeper: { beats: [[0, 140], [1, 120], [2, 110], [3, 120], [4, 140], [5, 120], [6, 110], [7, 130]], reps: 3, rest: [0, 1500], roam: 1.2 },
  porter: { beats: [0, 1, 2, 3, 4, 5, 6, 7].map((f) => [f, 100] as [number, number]) },
}
/**
 * 16 帧动画图用的节奏：第 1-6 帧举起，第 7-8 帧在最高处，第 9-11 帧落下，第 12 帧砸中，第 13-16 帧收回。
 * 每帧停留很短，动作连起来是顺的；只在最高处和砸中时略停。
 */
const swing16 = (up: number, top: number, down: number, hit: number, back: number): [number, number][] => [
  ...[0, 1, 2, 3, 4, 5].map((f) => [f, up] as [number, number]), [6, top], [7, top],
  ...[8, 9, 10].map((f) => [f, down] as [number, number]), [11, hit],
  ...[12, 13, 14, 15].map((f) => [f, back] as [number, number]),
]
const even16 = (ms: number): [number, number][] => Array.from({ length: 16 }, (_, f) => [f, ms] as [number, number])
const MOTION_16: Record<string, Motion> = {
  farmer: { beats: swing16(75, 110, 45, 240, 85), reps: 3, rest: [0, 1200], impact: 11 },
  woodcutter: { beats: swing16(80, 130, 40, 260, 95), reps: 2, rest: [0, 1400], impact: 11 },
  miner: { beats: swing16(75, 110, 45, 240, 90), reps: 3, rest: [0, 1100], impact: 11 },
  smith: { beats: swing16(50, 80, 35, 160, 60), reps: 4, rest: [0, 900], impact: 11 },
  cook: { beats: even16(90), reps: 3, rest: [0, 600] },
  vendor: { beats: even16(170), rest: [0, 1600], turn: true },
  guard: { beats: even16(380), turn: true },
  sweeper: { beats: even16(85), reps: 3, rest: [0, 1200], roam: 1.2 },
  porter: { beats: even16(60) },
  mason: { beats: swing16(45, 70, 30, 150, 55), reps: 4, rest: [0, 800], impact: 11 },
  pounder: { beats: swing16(70, 100, 45, 220, 80), reps: 3, rest: [0, 900], impact: 11 },
  waterer: { beats: even16(150), rest: [0, 1500] },
  boatman: { beats: even16(130), rest: [0, 900] },
  drinker: { beats: even16(170), rest: [0, 2200] },
  laundry: { beats: even16(150), rest: [0, 1200] },
  trainee: { beats: even16(95), rest: [0, 900] },
}
/** 按每种小人动画图的帧数选节奏 */
export const WORKER_MOTION: Record<string, Motion> = Object.fromEntries(
  Object.keys(WORKER_META).flatMap((t) => {
    const frames = WORKER_META[t].frames
    const m = (frames === 16 ? MOTION_16 : frames === 8 ? MOTION_8 : MOTION_4)[t]
    return m ? [[t, m]] : []
  }),
)

/** 一个动作循环的总时长（毫秒） */
export function cycleMs(type: string): number {
  const m = WORKER_MOTION[type]
  return m.beats.reduce((t, [, ms]) => t + ms, 0) * (m.reps ?? 1) + (m.rest?.[1] ?? 0)
}

const pct = (t: number, total: number) => `${Math.min(100, Math.max(0, (t / total) * 100)).toFixed(3)}%`

/** 按节奏生成每种小人的 CSS 关键帧：crew-f-* 换帧，crew-s-* 砸中时一沉 */
export function crewCss(meta = WORKER_META): string {
  let css = ''
  for (const [type, m] of Object.entries(WORKER_MOTION)) {
    const frames = meta[type]?.frames ?? 4
    const total = cycleMs(type)
    const steps: [number, number][] = []
    let t = 0
    for (let r = 0; r < (m.reps ?? 1); r++) for (const [f, ms] of m.beats) { steps.push([t, f]); t += ms }
    if (m.rest) steps.push([t, m.rest[0]])
    const x = (f: number) => `translateX(${((-f / frames) * 100).toFixed(4)}%)`
    css += `@keyframes crew-f-${type}{${steps.map(([at, f]) => `${pct(at, total)}{transform:${x(f)}}`).join('')}100%{transform:${x(steps[steps.length - 1][1])}}}`
    if (m.impact !== undefined) {
      const hits = steps.filter(([, f]) => f === m.impact).map(([at]) => at)
      css += `@keyframes crew-s-${type}{0%,100%{scale:1}${hits.map((at) => `${pct(at - 1, total)}{scale:1}${pct(at, total)}{scale:1.05 .94}${pct(at + 150, total)}{scale:1}`).join('')}}`
    }
  }
  return css
}

/** 同一个人每次都得到同样的随机数，免得刷新时动作忽快忽慢 */
export function jitter(key: string): number {
  let h = 2166136261
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619)
  return ((h >>> 0) % 1000) / 1000
}

export interface CrewMember { key: string; type: string; x: number; y: number; flip: boolean }

/** 已建成的建筑里该出现哪些小人：有职业的按分配人数逐个出现，其余建成即有 */
export function campCrew(s: Pick<GameState, 'jobs'>, layers: string[]): CrewMember[] {
  const shown = new Set(layers)
  const left: Partial<Record<JobId, number>> = { ...s.jobs }
  const crew: CrewMember[] = []
  for (const c of CAMP_CREW) {
    if (!shown.has(c.layer)) continue
    let n = c.spots.length
    if (c.job) {
      n = Math.min(n, left[c.job] ?? 0)
      left[c.job] = (left[c.job] ?? 0) - n
    }
    c.spots.slice(0, n).forEach(([x, y, flip], i) => crew.push({ key: `${c.layer}-${c.type}-${i}`, type: c.type, x, y, flip: !!flip }))
  }
  return crew
}
