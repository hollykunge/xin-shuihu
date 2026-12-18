// 骰子在碗里怎么滚：用 cannon-es 真算一遍，把每一帧的位置、转向记下来，界面照着放。
// 点数是事先定好的：物理只管怎么滚，停下来哪一面朝天，再把骰子的「点子」整体转一下对上（见 scene.ts）。
// 坐标：y 朝天，碗底中心在原点；骰子边长 2·DIE。
import { Body, Box, ContactMaterial, Material, NaiveBroadphase, Quaternion, Vec3, World } from 'cannon-es'

/** 碗里面那层面：碗底平的一块，往外是一段圆弧一直到碗口 */
export const BOWL = {
  /** 碗底平的那块的半径、高 */
  floorR: 2.0,
  floorY: 0.3,
  /** 碗壁那段圆弧的半径；圆心在 (floorR, floorY + arcR) */
  arcR: 1.6,
}
/** 骰子半边长：比碗略大一号，在碗里显眼 */
export const DIE = 0.58
export const RIM_R = BOWL.floorR + BOWL.arcR
export const RIM_Y = BOWL.floorY + BOWL.arcR

/** 碗壁上 θ（0 是碗底边上，π/2 是碗口）那一圈的半径和高 */
export const wall = (t: number) => ({ r: BOWL.floorR + BOWL.arcR * Math.sin(t), y: BOWL.floorY + BOWL.arcR * (1 - Math.cos(t)) })

export type P3 = [number, number, number]
/** 四元数 [x, y, z, w]，和 three.js 的顺序一样 */
export type Q4 = [number, number, number, number]

export interface Pose {
  p: P3
  q: Q4
}

export interface Hit {
  /** 第几帧 */
  f: number
  /** 哪颗骰子 */
  die: number
  /** 磕得多重，0–1 */
  k: number
  /** 磕在碗上还是两颗骰子相撞 */
  bowl: boolean
}

export interface Throw {
  /** 每一帧三颗骰子的样子（每秒 60 帧） */
  frames: Pose[][]
  hits: Hit[]
  /** 停下来朝天的是骰子自己的哪一面：0 +x、1 −x、2 +y、3 −y、4 +z、5 −z */
  up: number[]
}

export const FPS = 60
const SUB = 3
const MAX_S = 5
const G = 42

/** 可复现的随机数，测试时能固定 */
export function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** 碗里那层面，拿一圈一圈斜放的薄板拼出来 */
function bowlBody(mat: Material): Body {
  const b = new Body({ mass: 0, material: mat })
  // 碗底
  b.addShape(new Box(new Vec3(2.3, 0.3, 2.3)), new Vec3(0, BOWL.floorY - 0.3, 0))
  const rings = 9
  const around = 18
  for (let i = 0; i < rings; i++) {
    const t = ((i + 0.6) / rings) * (Math.PI / 2) * 1.04
    const { r, y } = wall(t)
    // 朝碗里的法线：(−sinθ 往里, cosθ 朝上)
    const along = (BOWL.arcR * (Math.PI / 2)) / rings
    const width = (2 * Math.PI * r) / around
    const half = new Vec3(width * 0.62, 0.25, along * 0.62)
    for (let j = 0; j < around; j++) {
      const a = (j / around) * Math.PI * 2
      const radial = new Vec3(Math.cos(a), 0, Math.sin(a))
      const n = new Vec3(-Math.sin(t) * radial.x, Math.cos(t), -Math.sin(t) * radial.z)
      const tangent = new Vec3(-Math.sin(a), 0, Math.cos(a))
      const slope = tangent.cross(n)
      // 板子的 y 轴朝法线，x 轴顺着碗口一圈，z 轴顺着碗壁往上
      const q = fromBasis(tangent, n, slope)
      const c = new Vec3(radial.x * r, y, radial.z * r).vsub(n.scale(0.25))
      b.addShape(new Box(half), c, q)
    }
  }
  return b
}

/** 三根正交的轴拼出转向 */
function fromBasis(x: Vec3, y: Vec3, z: Vec3): Quaternion {
  const m = [x.x, y.x, z.x, x.y, y.y, z.y, x.z, y.z, z.z]
  const tr = m[0] + m[4] + m[8]
  let q: Quaternion
  if (tr > 0) {
    const s = Math.sqrt(tr + 1) * 2
    q = new Quaternion((m[7] - m[5]) / s, (m[2] - m[6]) / s, (m[3] - m[1]) / s, 0.25 * s)
  } else if (m[0] > m[4] && m[0] > m[8]) {
    const s = Math.sqrt(1 + m[0] - m[4] - m[8]) * 2
    q = new Quaternion(0.25 * s, (m[1] + m[3]) / s, (m[2] + m[6]) / s, (m[7] - m[5]) / s)
  } else if (m[4] > m[8]) {
    const s = Math.sqrt(1 + m[4] - m[0] - m[8]) * 2
    q = new Quaternion((m[1] + m[3]) / s, 0.25 * s, (m[5] + m[7]) / s, (m[2] - m[6]) / s)
  } else {
    const s = Math.sqrt(1 + m[8] - m[0] - m[4]) * 2
    q = new Quaternion((m[2] + m[6]) / s, (m[5] + m[7]) / s, 0.25 * s, (m[3] - m[1]) / s)
  }
  return q.normalize()
}

const AXES: P3[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]

/** 骰子自己的哪一面朝天，朝得正不正（1 是端端正正） */
export function upFace(q: Q4): { face: number; flat: number } {
  const quat = new Quaternion(q[0], q[1], q[2], q[3])
  let best = 0
  let flat = -2
  AXES.forEach((a, i) => {
    const w = quat.vmult(new Vec3(a[0], a[1], a[2]))
    if (w.y > flat) { flat = w.y; best = i }
  })
  return { face: best, flat }
}

/** 从碗上方把三颗骰子掷下去，算一遍。歪着停在碗壁上、蹦出碗外的不算，换个手法重掷 */
export function simulate(seed: number, tries = 40): Throw {
  const rand = rng(seed)
  let last: Throw | null = null
  for (let k = 0; k < tries; k++) {
    const t = once(rand)
    last = t
    const end = t.frames[t.frames.length - 1]
    const good = end.every((d) => {
      const r = Math.hypot(d.p[0], d.p[2])
      // 停在碗底平处：靠在碗壁斜坡上的、叠在别的骰子上的都不算
      return upFace(d.q).flat > 0.985 && r < BOWL.floorR + 0.5 && d.p[1] < BOWL.floorY + DIE + 0.06
    })
    if (good) return settle(t)
  }
  return settle(last!)
}

function once(rand: () => number): Throw {
  const world = new World({ gravity: new Vec3(0, -G, 0) })
  world.broadphase = new NaiveBroadphase()
  world.allowSleep = true
  const bowlMat = new Material('bowl')
  const dieMat = new Material('die')
  world.addContactMaterial(new ContactMaterial(bowlMat, dieMat, { friction: 0.22, restitution: 0.38 }))
  world.addContactMaterial(new ContactMaterial(dieMat, dieMat, { friction: 0.18, restitution: 0.45 }))
  const bowl = bowlBody(bowlMat)
  world.addBody(bowl)

  // 一把抓着三颗，从前上方往碗里撒
  const throwA = rand() * Math.PI * 2
  const dir = new Vec3(Math.cos(throwA), 0, Math.sin(throwA))
  const dies: Body[] = []
  for (let i = 0; i < 3; i++) {
    const d = new Body({
      mass: 1,
      material: dieMat,
      shape: new Box(new Vec3(DIE, DIE, DIE)),
      linearDamping: 0.08,
      angularDamping: 0.12,
      sleepSpeedLimit: 0.15,
      sleepTimeLimit: 0.25,
    })
    const side = new Vec3(-dir.z, 0, dir.x)
    // 三颗之间隔开一颗多，起手别叠在一起（叠着会被物理弹飞）
    const spread = (i - 1) * 1.75
    d.position.set(
      -dir.x * 0.7 + side.x * spread + (rand() - 0.5) * 0.2,
      4.4 + rand() * 0.5 + i * 0.3,
      -dir.z * 0.7 + side.z * spread + (rand() - 0.5) * 0.2,
    )
    d.quaternion.setFromEuler(rand() * 6.28, rand() * 6.28, rand() * 6.28)
    const sp = 1.8 + rand() * 1.4
    d.velocity.set(dir.x * sp + (rand() - 0.5) * 1.2, -2 - rand() * 3, dir.z * sp + (rand() - 0.5) * 1.2)
    d.angularVelocity.set((rand() - 0.5) * 30, (rand() - 0.5) * 30, (rand() - 0.5) * 30)
    world.addBody(d)
    dies.push(d)
  }

  const hits: Hit[] = []
  let frame = 0
  const lastHit = [-9, -9, -9]
  dies.forEach((d, i) => {
    d.addEventListener('collide', (e: { body: Body; contact: { getImpactVelocityAlongNormal(): number } }) => {
      const v = Math.abs(e.contact.getImpactVelocityAlongNormal())
      if (v < 1.2 || frame - lastHit[i] < 4) return
      lastHit[i] = frame
      hits.push({ f: frame, die: i, k: Math.min(1, v / 12), bowl: e.body === bowl })
    })
  })

  const frames: Pose[][] = []
  const snap = () => frames.push(dies.map((d) => ({ p: [d.position.x, d.position.y, d.position.z], q: [d.quaternion.x, d.quaternion.y, d.quaternion.z, d.quaternion.w] })))
  snap()
  let still = 0
  while (frame < MAX_S * FPS) {
    for (let s = 0; s < SUB; s++) world.step(1 / (FPS * SUB))
    frame++
    snap()
    const quiet = dies.every((d) => d.sleepState === Body.SLEEPING || (d.velocity.length() < 0.08 && d.angularVelocity.length() < 0.15))
    still = quiet ? still + 1 : 0
    if (still > 12) break
  }
  return { frames, hits, up: dies.map((d) => upFace([d.quaternion.x, d.quaternion.y, d.quaternion.z, d.quaternion.w]).face) }
}

/** 最后半秒把骰子慢慢摆正：物理停下时难免差那么一点点歪 */
function settle(t: Throw): Throw {
  const n = t.frames.length
  const end = t.frames[n - 1]
  const fixed = end.map((d) => {
    const { face } = upFace(d.q)
    const q = new Quaternion(d.q[0], d.q[1], d.q[2], d.q[3])
    const a = AXES[face]
    const w = q.vmult(new Vec3(a[0], a[1], a[2]))
    // 把这根轴转到正朝天
    const fix = new Quaternion().setFromVectors(w, new Vec3(0, 1, 0))
    const out = fix.mult(q).normalize()
    return { p: [d.p[0], BOWL.floorY + DIE, d.p[2]] as P3, q: [out.x, out.y, out.z, out.w] as Q4 }
  })
  const span = Math.min(24, n - 1)
  const frames = t.frames.map((f, i) => {
    const u = i - (n - 1 - span)
    if (u <= 0) return f
    const k = u / span
    return f.map((d, j) => {
      const a = new Quaternion(d.q[0], d.q[1], d.q[2], d.q[3])
      const b = new Quaternion(...fixed[j].q)
      const out = new Quaternion()
      a.slerp(b, k, out)
      const p: P3 = [d.p[0], d.p[1] + (fixed[j].p[1] - d.p[1]) * k * k, d.p[2]]
      return { p, q: [out.x, out.y, out.z, out.w] as Q4 }
    })
  })
  return { ...t, frames, up: fixed.map((d) => upFace(d.q).face) }
}
