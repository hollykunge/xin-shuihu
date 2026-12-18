// 骰子和碗的贴图，全在 canvas 上现画：骨骰的面（带凹下去的点子）、青花碗的外壁、里壁、碗心。
// 不带图片文件。
import { CanvasTexture, LinearSRGBColorSpace, RepeatWrapping, SRGBColorSpace, type Texture } from 'three'

const canvas = (w: number, h: number) => {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}

/** 固定种子的随机数：每次打开画出来都一样 */
function rnd(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const tex = (c: HTMLCanvasElement, color = true): Texture => {
  const t = new CanvasTexture(c)
  t.colorSpace = color ? SRGBColorSpace : LinearSRGBColorSpace
  t.anisotropy = 8
  return t
}

// —— 骰子 ——

/** 点子在面上的位置（0–1，y 朝下）和半径。中国骰子的幺点又大又红，四点也是红的 */
function pips(n: number): { x: number; y: number; r: number }[] {
  // 棱角磨圆了，点子往中间收一点，别落到圆角上
  const a = 0.225
  const r = 0.076
  const at = (pts: [number, number][], rr = r) => pts.map(([x, y]) => ({ x: 0.5 + x, y: 0.5 + y, r: rr }))
  switch (n) {
    case 1: return at([[0, 0]], 0.16)
    case 2: return at([[-a, -a], [a, a]])
    case 3: return at([[-a, -a], [0, 0], [a, a]])
    case 4: return at([[-a, -a], [a, -a], [-a, a], [a, a]], 0.082)
    case 5: return at([[-a, -a], [a, -a], [0, 0], [-a, a], [a, a]])
    default: return at([[-0.19, -0.235], [0.19, -0.235], [-0.19, 0], [0.19, 0], [-0.19, 0.235], [0.19, 0.235]])
  }
}

const red = (n: number) => n === 1 || n === 4

export interface FaceArt {
  map: Texture
  normal: Texture
  /** 点子里头不太反光 */
  rough: Texture
  /** 骨面上那层包浆（清漆、绒光）只盖在骨头上，点子里没有，颜色才不发灰 */
  coat: Texture
}

/** 一面骰子：象牙底子、骨头的细纹，点子凹下去，红点用朱漆、黑点用墨 */
export function dieFace(n: number): FaceArt {
  const S = 256
  const c = canvas(S, S)
  const g = c.getContext('2d')!
  const rand = rnd(n * 977)
  // 底子：中间亮，往边上一点点发黄
  const base = g.createRadialGradient(S * 0.45, S * 0.4, S * 0.1, S * 0.5, S * 0.5, S * 0.75)
  // 老骨头的暖象牙色，和碗的冷白瓷分得开
  base.addColorStop(0, '#f2e5c8')
  base.addColorStop(1, '#dbc49b')
  g.fillStyle = base
  g.fillRect(0, 0, S, S)
  // 骨头的纹：一道道很淡的细丝
  for (let i = 0; i < 70; i++) {
    const y = rand() * S
    g.strokeStyle = rand() < 0.5 ? 'rgba(150,115,70,0.1)' : 'rgba(255,248,228,0.14)'
    g.lineWidth = 0.5 + rand() * 1.2
    g.beginPath()
    g.moveTo(-10, y)
    g.bezierCurveTo(S * 0.3, y + (rand() - 0.5) * 14, S * 0.7, y + (rand() - 0.5) * 14, S + 10, y + (rand() - 0.5) * 10)
    g.stroke()
  }
  for (let i = 0; i < 140; i++) {
    g.fillStyle = `rgba(120,95,60,${0.04 + rand() * 0.06})`
    g.fillRect(rand() * S, rand() * S, 1 + rand(), 1 + rand())
  }
  const ps = pips(n)
  for (const p of ps) {
    const x = p.x * S
    const y = p.y * S
    const r = p.r * S
    // 朱砂红、浓墨黑，填得饱满鲜亮
    const [mid, dark, lite] = red(n) ? ['#d4090a', '#8a0304', '#ff2a16'] : ['#050404', '#000000', '#2a2624']
    // 凹坑：光从左上来，坑的左上半边背光略暗，右下半边受光；暗的只留薄薄一圈，不把颜色压脏
    const grd = g.createRadialGradient(x + r * 0.3, y + r * 0.35, r * 0.1, x, y, r)
    grd.addColorStop(0, lite)
    grd.addColorStop(0.7, mid)
    grd.addColorStop(1, dark)
    g.fillStyle = grd
    g.beginPath()
    g.arc(x, y, r, 0, Math.PI * 2)
    g.fill()
    // 坑沿上磨出来的一圈亮边
    g.strokeStyle = 'rgba(255,248,230,0.55)'
    g.lineWidth = 1.2
    g.beginPath()
    g.arc(x, y, r + 0.8, Math.PI * 0.1, Math.PI * 0.9)
    g.stroke()
    g.strokeStyle = 'rgba(90,70,40,0.35)'
    g.beginPath()
    g.arc(x, y, r + 0.8, Math.PI * 1.1, Math.PI * 1.9)
    g.stroke()
  }

  // 法线：点子是一个个球面的坑
  const nc = canvas(S, S)
  const ng = nc.getContext('2d')!
  const img = ng.createImageData(S, S)
  const rc = canvas(S, S)
  const rg = rc.getContext('2d')!
  rg.fillStyle = 'rgb(0,105,0)' // 粗糙度在绿通道：骨头面半哑，亮光交给外面那层包浆
  rg.fillRect(0, 0, S, S)
  for (let py = 0; py < S; py++)
    for (let px = 0; px < S; px++) {
      let dx = 0
      let dy = 0
      for (const p of ps) {
        const ux = (px + 0.5) / S - p.x
        const uy = (py + 0.5) / S - p.y
        const d2 = ux * ux + uy * uy
        if (d2 < p.r * p.r) {
          // 高度 h = −depth·(1 − d²/r²)，求坡度
          const k = (2 * 1.1) / (p.r * p.r) * p.r
          dx += ux * k
          dy += uy * k
        }
      }
      const i = (py * S + px) * 4
      // canvas 的 y 朝下，贴图的 v 朝上
      const nx = -dx
      const ny = dy
      const l = Math.hypot(nx, ny, 1)
      img.data[i] = ((nx / l) * 0.5 + 0.5) * 255
      img.data[i + 1] = ((ny / l) * 0.5 + 0.5) * 255
      img.data[i + 2] = ((1 / l) * 0.5 + 0.5) * 255
      img.data[i + 3] = 255
    }
  ng.putImageData(img, 0, 0)
  // 点子里的漆半哑：太亮会把屋里的白光反进来，黑点发灰、红点发粉
  rg.fillStyle = 'rgb(0,125,0)'
  for (const p of ps) {
    rg.beginPath()
    rg.arc(p.x * S, p.y * S, p.r * S, 0, Math.PI * 2)
    rg.fill()
  }
  const cc = canvas(S, S)
  const cg = cc.getContext('2d')!
  cg.fillStyle = '#fff'
  cg.fillRect(0, 0, S, S)
  cg.fillStyle = '#000'
  for (const p of ps) {
    cg.beginPath()
    cg.arc(p.x * S, p.y * S, p.r * S + 1, 0, Math.PI * 2)
    cg.fill()
  }
  return { map: tex(c), normal: tex(nc, false), rough: tex(rc, false), coat: tex(cc, false) }
}

// —— 青花 ——

const DEEP = '#0d2160'
const COBALT = 'rgba(22,52,140,0.95)'
const WASH = 'rgba(40,78,165,0.78)'
const PORCELAIN = '#f2f5f6' // 白瓷带一点冷青，衬得骨骰更暖

/** 手画的线：一点点抖 */
function handLine(g: CanvasRenderingContext2D, x0: number, x1: number, y: number, w: number, rand: () => number) {
  g.strokeStyle = DEEP
  g.lineWidth = w
  g.beginPath()
  for (let x = x0; x <= x1; x += 24) g.lineTo(x, y + (rand() - 0.5) * 0.8)
  g.stroke()
}

function glaze(g: CanvasRenderingContext2D, w: number, h: number, rand: () => number) {
  g.fillStyle = PORCELAIN
  g.fillRect(0, 0, w, h)
  // 釉面不是死白：带一点点青、一点点灰的斑驳
  for (let i = 0; i < 260; i++) {
    g.fillStyle = rand() < 0.5 ? 'rgba(200,215,225,0.08)' : 'rgba(235,232,220,0.1)'
    g.beginPath()
    g.arc(rand() * w, rand() * h, 6 + rand() * 30, 0, Math.PI * 2)
    g.fill()
  }
}

/** 青料积在一处的黑斑：青花瓷的老味道 */
function specks(g: CanvasRenderingContext2D, x: number, y: number, n: number, spread: number, rand: () => number) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = `rgba(8,18,50,${0.35 + rand() * 0.4})`
    g.beginPath()
    g.arc(x + (rand() - 0.5) * spread, y + (rand() - 0.5) * spread, 0.6 + rand() * 1.6, 0, Math.PI * 2)
    g.fill()
  }
}

function leaf(g: CanvasRenderingContext2D, x: number, y: number, ang: number, len: number, curl: number) {
  g.save()
  g.translate(x, y)
  g.rotate(ang)
  g.beginPath()
  g.moveTo(0, 0)
  g.bezierCurveTo(len * 0.3, -len * 0.38, len * 0.75, -len * 0.3 * curl, len, 0)
  g.bezierCurveTo(len * 0.7, len * 0.22, len * 0.3, len * 0.28, 0, 0)
  g.fillStyle = WASH
  g.fill()
  g.strokeStyle = DEEP
  g.lineWidth = 2
  g.stroke()
  g.beginPath()
  g.moveTo(len * 0.08, 0)
  g.quadraticCurveTo(len * 0.5, -len * 0.06, len * 0.92, 0)
  g.lineWidth = 1.2
  g.stroke()
  g.restore()
}

function tendril(g: CanvasRenderingContext2D, x: number, y: number, dir: number, size: number) {
  g.strokeStyle = DEEP
  g.lineWidth = 2
  g.beginPath()
  for (let i = 0; i <= 40; i++) {
    const t = i / 40
    const a = t * Math.PI * 3.2
    const r = size * (1 - t * 0.85)
    g.lineTo(x + Math.cos(a) * r * dir + t * size * 1.6 * dir, y - Math.sin(a) * r - t * size * 0.4)
  }
  g.stroke()
}

/** 一朵莲花：一圈圈花瓣，外深里浅，中间莲蓬 */
function lotus(g: CanvasRenderingContext2D, x: number, y: number, s: number, rand: () => number) {
  const petal = (ang: number, len: number, wid: number, fill: string) => {
    g.save()
    g.translate(x, y)
    g.rotate(ang)
    g.beginPath()
    g.moveTo(-wid * 0.4, 0)
    g.bezierCurveTo(-wid, -len * 0.45, -wid * 0.35, -len * 0.95, 0, -len)
    g.bezierCurveTo(wid * 0.35, -len * 0.95, wid, -len * 0.45, wid * 0.4, 0)
    g.closePath()
    g.fillStyle = fill
    g.fill()
    g.strokeStyle = DEEP
    g.lineWidth = 2.2
    g.stroke()
    // 花瓣里勾一道筋
    g.beginPath()
    g.moveTo(0, -len * 0.15)
    g.lineTo(0, -len * 0.75)
    g.lineWidth = 1
    g.stroke()
    g.restore()
  }
  for (const a of [-1.25, 1.25]) petal(a, s * 1.05, s * 0.45, COBALT)
  for (const a of [-0.7, 0.7]) petal(a, s * 1.2, s * 0.5, WASH)
  petal(0, s * 1.35, s * 0.55, 'rgba(70,110,190,0.45)')
  // 花托
  g.beginPath()
  g.ellipse(x, y + s * 0.05, s * 0.55, s * 0.22, 0, 0, Math.PI * 2)
  g.fillStyle = COBALT
  g.fill()
  g.strokeStyle = DEEP
  g.lineWidth = 2
  g.stroke()
  specks(g, x, y - s * 0.6, 8, s * 0.8, rand)
}

/** 外壁：上下两道弦纹，中间一圈缠枝莲，靠近圈足一圈莲瓣 */
export function bowlOuter(): Texture {
  const W = 2048
  const H = 512
  const c = canvas(W, H)
  const g = c.getContext('2d')!
  const rand = rnd(31)
  glaze(g, W, H, rand)
  g.lineCap = 'round'
  g.lineJoin = 'round'
  // 弦纹
  handLine(g, 0, W, 30, 3, rand)
  handLine(g, 0, W, 40, 1.4, rand)
  handLine(g, 0, W, 318, 2.6, rand)
  handLine(g, 0, W, 328, 1.2, rand)
  handLine(g, 0, W, 468, 2.4, rand)
  // 缠枝莲：一根藤蔓上下起伏绕一圈，波峰波谷各开一朵莲
  const k = 5
  const mid = 180
  const amp = 70
  const yAt = (x: number) => mid + amp * Math.sin((x / W) * Math.PI * 2 * k)
  for (const off of [-W, 0, W]) {
    g.save()
    g.translate(off, 0)
    g.strokeStyle = DEEP
    g.lineWidth = 5
    g.beginPath()
    for (let x = 0; x <= W; x += 6) g.lineTo(x, yAt(x))
    g.stroke()
    for (let i = 0; i < k * 2; i++) {
      const x = ((i + 0.25) / (k * 2)) * W
      const y = yAt(x)
      const up = i % 2 === 0
      // 叶子和卷须从藤上长出去
      const dx = 1
      const slope = Math.atan2(yAt(x + dx) - y, dx)
      leaf(g, x - 70, yAt(x - 70), slope + (up ? 0.9 : -0.9), 70, up ? 1 : -1)
      leaf(g, x + 80, yAt(x + 80), slope + Math.PI + (up ? -0.8 : 0.8), 62, up ? -1 : 1)
      tendril(g, x + 130, yAt(x + 130) + (up ? 18 : -18), up ? 1 : -1, 14)
      tendril(g, x - 140, yAt(x - 140) + (up ? -14 : 14), -1, 11)
      // 莲花开在藤的外侧
      g.save()
      if (!up) {
        g.translate(x, y)
        g.scale(1, -1)
        g.translate(-x, -y)
      }
      lotus(g, x, y - 6, 46, rand)
      g.restore()
    }
    g.restore()
  }
  // 莲瓣：二十四瓣一圈
  const n = 24
  for (let i = 0; i < n; i++) {
    const x0 = (i / n) * W
    const x1 = ((i + 1) / n) * W
    const xm = (x0 + x1) / 2
    const top = 352
    const bot = 460
    for (const [inset, w] of [[4, 2.6], [14, 1.3]] as const) {
      g.strokeStyle = DEEP
      g.lineWidth = w
      g.beginPath()
      g.moveTo(x0 + inset, bot)
      g.bezierCurveTo(x0 + inset, top + 20 + inset, xm - 10, top + inset, xm, top + inset)
      g.bezierCurveTo(xm + 10, top + inset, x1 - inset, top + 20 + inset, x1 - inset, bot)
      g.stroke()
    }
    g.fillStyle = WASH
    g.beginPath()
    g.ellipse(xm, bot - 32, 9, 16, 0, 0, Math.PI * 2)
    g.fill()
    g.strokeStyle = DEEP
    g.lineWidth = 1.4
    g.stroke()
  }
  const t = tex(c)
  t.wrapS = RepeatWrapping
  return t
}

/** 里壁：口沿下两道弦纹，近碗底一道 */
export function bowlInner(): Texture {
  const W = 1024
  const H = 256
  const c = canvas(W, H)
  const g = c.getContext('2d')!
  const rand = rnd(57)
  glaze(g, W, H, rand)
  handLine(g, 0, W, 14, 3, rand)
  handLine(g, 0, W, 24, 1.3, rand)
  handLine(g, 0, W, 246, 1.6, rand)
  const t = tex(c)
  t.wrapS = RepeatWrapping
  return t
}

/** 碗心：双圈里一个福字 */
export function bowlFloor(): Texture {
  const S = 512
  const c = canvas(S, S)
  const g = c.getContext('2d')!
  const rand = rnd(83)
  glaze(g, S, S, rand)
  g.strokeStyle = DEEP
  for (const [r, w] of [[236, 3], [226, 1.4], [150, 2.4], [142, 1.1]] as const) {
    g.lineWidth = w
    g.beginPath()
    g.arc(S / 2, S / 2, r, 0, Math.PI * 2)
    g.stroke()
  }
  g.font = `bold 130px GameKai, "Kaiti SC", STKaiti, KaiTi, serif`
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillStyle = COBALT
  g.fillText('福', S / 2, S / 2 + 6)
  g.lineWidth = 1.5
  g.strokeStyle = DEEP
  g.strokeText('福', S / 2, S / 2 + 6)
  return tex(c)
}

/** 骰子底下那团软影子：中间深，往外化开 */
export function softShadow(): Texture {
  const S = 128
  const c = canvas(S, S)
  const g = c.getContext('2d')!
  const grd = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2)
  grd.addColorStop(0, 'rgba(40,28,14,0.75)')
  grd.addColorStop(0.35, 'rgba(40,28,14,0.45)')
  grd.addColorStop(1, 'rgba(40,28,14,0)')
  g.fillStyle = grd
  g.fillRect(0, 0, S, S)
  return tex(c)
}
