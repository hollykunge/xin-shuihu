// 碗和骰子的 3D 场景：three.js 画，physics.ts 算出来的轨迹照着放。
import {
  CircleGeometry,
  Color,
  DirectionalLight,
  DoubleSide,
  Group,
  HemisphereLight,
  LatheGeometry,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  NeutralToneMapping,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Quaternion,
  Scene,
  ShadowMaterial,
  SpotLight,
  SRGBColorSpace,
  Texture,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { bowlFloor, bowlInner, bowlOuter, dieFace, softShadow } from './art'
import { BOWL, DIE, FPS, RIM_R, RIM_Y, wall, type Hit, type Pose, type Throw } from './physics'

/** 骰子六个面（three.js 方块的顺序 +x −x +y −y +z −z）各是几点；对面加起来是七 */
const FACE_NUM = [3, 4, 1, 6, 2, 5]
const AXES = [new Vector3(1, 0, 0), new Vector3(-1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, -1, 0), new Vector3(0, 0, 1), new Vector3(0, 0, -1)]

/** 正方体转来转去还是正方体的二十四种转法 */
const CUBE_TURNS: Quaternion[] = (() => {
  const out: Quaternion[] = []
  const perms = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]
  for (const p of perms)
    for (const sx of [1, -1]) for (const sy of [1, -1]) for (const sz of [1, -1]) {
      const cols = [new Vector3(), new Vector3(), new Vector3()]
      const sign = [sx, sy, sz]
      p.forEach((axis, i) => cols[i].setComponent(axis, sign[i]))
      const m = new Matrix4().makeBasis(cols[0], cols[1], cols[2])
      if (m.determinant() > 0) out.push(new Quaternion().setFromRotationMatrix(m))
    }
  return out
})()

/** 骰子物理上 up 那面朝天，要让写着 num 的面朝天：点子整体该怎么转 */
export function relabel(up: number, num: number, pick = 0): Quaternion {
  const from = AXES[FACE_NUM.indexOf(num)]
  const to = AXES[up]
  const ok = CUBE_TURNS.filter((q) => from.clone().applyQuaternion(q).distanceTo(to) < 1e-6)
  return ok[pick % ok.length].clone()
}

/** num 朝天、绕竖轴转 yaw 的样子 */
function restQ(num: number, yaw: number): Quaternion {
  const from = AXES[FACE_NUM.indexOf(num)]
  const q = new Quaternion().setFromUnitVectors(from, new Vector3(0, 1, 0))
  return new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), yaw).multiply(q)
}

export interface DiceScene {
  /** 三颗骰子随手搁在碗里，朝天的是 nums */
  rest(nums: number[]): void
  /** 抓起来掷下去，按 t 滚一遍，最后朝天的是 nums */
  play(t: Throw, nums: number[], on: { hit: (h: Hit) => void; done: () => void }): void
  /** 直接跳到停稳 */
  skip(): void
  /** 停稳后朝天那面亮一下 */
  glow(): void
  dispose(): void
}

const SCOOP_MS = 320

export function createDiceScene(canvas: HTMLCanvasElement): DiceScene {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true })
  // 手机屏的像素密度是 3：照实画太费，1.5 倍看着一样细，算的像素少四分之三
  const touch = window.matchMedia?.('(pointer: coarse)').matches
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, touch ? 1.5 : 2))
  renderer.outputColorSpace = SRGBColorSpace
  // 中性的色调映射：青花的蓝、朱红的点不会被冲淡
  renderer.toneMapping = NeutralToneMapping
  renderer.toneMappingExposure = 0.95
  renderer.shadowMap.enabled = true
  // 影子不用太软：骰子底下另有一团软影子垫着
  renderer.shadowMap.type = PCFShadowMap

  const scene = new Scene()
  const pmrem = new PMREMGenerator(renderer)
  const room = new RoomEnvironment()
  scene.environment = pmrem.fromScene(room, 0.04).texture
  scene.environmentIntensity = 0.42

  const camera = new PerspectiveCamera(30, 1, 0.1, 100)
  const target = new Vector3(0, 0.75, 0.1)

  // 灯：左前上方一盏暖光投影子，天光补一点
  const sun = new DirectionalLight(0xfff0d8, 3)
  sun.position.set(-4.5, 12, 6)
  sun.castShadow = true
  sun.shadow.mapSize.set(touch ? 512 : 1024, touch ? 512 : 1024)
  const sc = sun.shadow.camera
  sc.left = -6; sc.right = 6; sc.top = 6; sc.bottom = -6; sc.near = 2; sc.far = 30
  sun.shadow.bias = -0.0004
  sun.shadow.normalBias = 0.02
  scene.add(sun)
  scene.add(new HemisphereLight(0xfff6e6, 0x2a1d12, 0.25))
  // 碗底打一盏暖色的顶光：骰子比碗壁亮一截，一眼就看得到
  const spot = new SpotLight(0xffeccf, 1.4, 0, 0.32, 0.85, 0)
  spot.position.set(0.6, 10, 2.2)
  spot.target.position.set(0, BOWL.floorY, 0)
  scene.add(spot, spot.target)
  // 背后一道冷光，勾出骰子圆润的轮廓
  const rim = new DirectionalLight(0xcfe0ff, 0.9)
  rim.position.set(1.5, 4, -9)
  scene.add(rim)

  // 桌面只收影子，底下还是界面的深色
  const table = new Mesh(new PlaneGeometry(30, 30), new ShadowMaterial({ opacity: 0.5 }))
  table.rotation.x = -Math.PI / 2
  table.receiveShadow = true
  scene.add(table)

  // —— 碗 ——
  const glazeOf = (map: ReturnType<typeof bowlOuter>) =>
    // 碗占了大半个画面，用便宜些的材质；釉面的亮光靠环境反光出来
    new MeshStandardMaterial({ map, roughness: 0.1, envMapIntensity: 1.3, side: DoubleSide })
  const bowl = new Group()
  // 里壁：碗底边上一路弯到口沿
  const inner: Vector2[] = []
  for (let i = 0; i <= 32; i++) {
    const w = wall((i / 32) * (Math.PI / 2))
    inner.push(new Vector2(w.r, w.y))
  }
  inner.push(new Vector2(RIM_R + 0.03, RIM_Y + 0.06))
  const innerMesh = new Mesh(new LatheGeometry(inner, 96), glazeOf(bowlInner()))
  // 外壁：圈足往上鼓出去，到口沿翻一道圆唇
  // 外壁：和里壁同一个圆心、半径大一点（瓷胎的厚度），往下收到圈足
  const thick = 0.13
  const cy = BOWL.floorY + BOWL.arcR
  const footY = 0.22
  const t0 = Math.acos((cy - footY) / (BOWL.arcR + thick))
  const footR = BOWL.floorR + (BOWL.arcR + thick) * Math.sin(t0)
  const outer: Vector2[] = [new Vector2(footR - 0.22, 0), new Vector2(footR - 0.1, 0.03), new Vector2(footR - 0.05, footY * 0.7), new Vector2(footR, footY)]
  for (let i = 1; i <= 32; i++) {
    const t = t0 + ((Math.PI / 2 - t0) * i) / 32
    outer.push(new Vector2(BOWL.floorR + (BOWL.arcR + thick) * Math.sin(t), cy - (BOWL.arcR + thick) * Math.cos(t)))
  }
  outer.push(new Vector2(RIM_R + thick + 0.01, RIM_Y + 0.05), new Vector2(RIM_R + thick - 0.02, RIM_Y + 0.1), new Vector2(RIM_R + 0.05, RIM_Y + 0.09))
  const outerMesh = new Mesh(new LatheGeometry(outer, 96), glazeOf(bowlOuter()))
  // 碗心
  const floorMesh = new Mesh(new CircleGeometry(BOWL.floorR + 0.01, 64), glazeOf(bowlFloor()))
  floorMesh.rotation.x = -Math.PI / 2
  floorMesh.position.y = BOWL.floorY + 0.002
  for (const m of [innerMesh, outerMesh, floorMesh]) {
    m.castShadow = true
    m.receiveShadow = true
    bowl.add(m)
  }
  // 碗口朝人这边稍稍偏一点，花纹不是正对着
  bowl.rotation.y = 0.4
  scene.add(bowl)

  // —— 骰子 ——
  const faces = [1, 2, 3, 4, 5, 6].map((n) => dieFace(n))
  const shadowTex = softShadow()
  // 棱角磨得很圆：圆角占半边长的四成多
  const geo = new RoundedBoxGeometry(DIE * 2, DIE * 2, DIE * 2, 10, DIE * 0.44)
  const dies = [0, 1, 2].map(() => {
    const mats = FACE_NUM.map((n) => {
      const a = faces[n - 1]
      return new MeshPhysicalMaterial({
        map: a.map,
        normalMap: a.normal,
        normalScale: new Vector2(1.3, 1.3),
        roughnessMap: a.rough,
        roughness: 1,
        // 盘玩出来的包浆：一层薄亮光，底下是骨头温润的哑光
        clearcoat: 0.6,
        clearcoatMap: a.coat,
        clearcoatRoughness: 0.22,
        specularIntensity: 0.7,
        envMapIntensity: 1.25,
        emissive: new Color(0xffb640),
        emissiveIntensity: 0,
      })
    })
    const m = new Mesh(geo, mats)
    m.castShadow = true
    m.receiveShadow = true
    scene.add(m)
    // 骰子贴着碗底的地方压一团软影子，坐得稳
    const blob = new Mesh(new PlaneGeometry(DIE * 3.4, DIE * 3.4), new MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.75 }))
    blob.rotation.x = -Math.PI / 2
    blob.renderOrder = 1
    scene.add(blob)
    return { mesh: m, mats, blob, label: new Quaternion(), num: 1 }
  })

  // —— 镜头：从前上方斜看下去，碗整个装得下 ——
  const fit = () => {
    const w = canvas.clientWidth || 300
    const h = canvas.clientHeight || 300
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    const half = (camera.fov * Math.PI) / 360
    const needW = (RIM_R + 0.45) / (Math.tan(half) * camera.aspect)
    const needH = (RIM_R - 0.1) / Math.tan(half)
    const d = Math.max(needW, needH)
    const dir = new Vector3(0, 0.8, 1).normalize()
    camera.position.copy(target).addScaledVector(dir, d)
    camera.lookAt(target)
    camera.updateProjectionMatrix()
    draw()
  }
  const draw = () => renderer.render(scene, camera)
  const ro = new ResizeObserver(fit)
  ro.observe(canvas)

  const place = (i: number, p: Vector3, q: Quaternion) => {
    const d = dies[i]
    d.mesh.position.copy(p)
    d.mesh.quaternion.copy(q).multiply(d.label)
    // 影子只铺在碗底平处；骰子离地越高越淡
    const lift = Math.max(0, p.y - BOWL.floorY - DIE)
    const r = Math.hypot(p.x, p.z)
    d.blob.position.set(p.x, BOWL.floorY + 0.004, p.z)
    d.blob.visible = r < BOWL.floorR
    const k = Math.max(0, 1 - lift / 1.2) * Math.min(1, (BOWL.floorR - r) / 0.4)
    d.blob.scale.setScalar(1 + lift * 0.4)
    ;(d.blob.material as MeshBasicMaterial).opacity = 0.75 * k
  }

  let raf = 0
  let finishNow: (() => void) | null = null
  const restSpots = (yaw: number) =>
    [0, 1, 2].map((i) => {
      const a = yaw + (i * Math.PI * 2) / 3
      return new Vector3(Math.cos(a) * 1.05, BOWL.floorY + DIE, Math.sin(a) * 1.05 + 0.1)
    })

  const api: DiceScene = {
    rest(nums) {
      const spots = restSpots(Math.random() * 6)
      nums.forEach((n, i) => {
        dies[i].label.identity()
        dies[i].num = n
        place(i, spots[i], restQ(n, Math.random() * 6))
      })
      fit()
    },
    play(t, nums, on) {
      cancelAnimationFrame(raf)
      // 先算好每颗骰子的点子该怎么转，停下来朝天的才是 nums
      const labels = nums.map((n, i) => relabel(t.up[i], n, Math.floor(Math.random() * 4)))
      const from = dies.map((d) => ({ p: d.mesh.position.clone(), q: d.mesh.quaternion.clone() }))
      const first = t.frames[0]
      const start = performance.now()
      let hit = 0
      const last = t.frames.length - 1
      const pose = (f: Pose[], g: Pose[], k: number, i: number) => {
        const p = new Vector3(...f[i].p).lerp(new Vector3(...g[i].p), k)
        const q = new Quaternion(...f[i].q).slerp(new Quaternion(...g[i].q), k)
        return { p, q }
      }
      const end = () => {
        cancelAnimationFrame(raf)
        finishNow = null
        dies.forEach((_, i) => place(i, new Vector3(...t.frames[last][i].p), new Quaternion(...t.frames[last][i].q)))
        draw()
        on.done()
      }
      finishNow = end
      const tick = (now: number) => {
        const ms = now - start
        if (ms < SCOOP_MS) {
          // 抓起来：从碗里一路翻到出手的样子，中途往上一扬
          const k = ms / SCOOP_MS
          const e = k * k * (3 - 2 * k)
          dies.forEach((d, i) => {
            d.label.identity()
            const to = new Quaternion(...first[i].q).multiply(labels[i])
            const p = from[i].p.clone().lerp(new Vector3(...first[i].p), e)
            p.y += Math.sin(Math.PI * k) * 1.2
            d.mesh.position.copy(p)
            d.mesh.quaternion.copy(from[i].q).slerp(to, e)
          })
        } else {
          const f = ((ms - SCOOP_MS) / 1000) * FPS
          const n = Math.min(last, Math.floor(f))
          const k = Math.min(1, f - n)
          dies.forEach((d, i) => {
            d.label.copy(labels[i])
            const { p, q } = pose(t.frames[n], t.frames[Math.min(last, n + 1)], k, i)
            place(i, p, q)
          })
          while (hit < t.hits.length && t.hits[hit].f <= n) on.hit(t.hits[hit++])
          if (n >= last) return end()
        }
        draw()
        raf = requestAnimationFrame(tick)
      }
      raf = requestAnimationFrame(tick)
    },
    skip() {
      finishNow?.()
    },
    glow() {
      // 朝天那一面泛一下金光，再退成一点余晖
      const tops = dies.map((d) => {
        let best = 0
        let y = -2
        AXES.forEach((a, i) => {
          const w = a.clone().applyQuaternion(d.mesh.quaternion).y
          if (w > y) { y = w; best = i }
        })
        return d.mats[best]
      })
      const start = performance.now()
      const tick = (now: number) => {
        const k = (now - start) / 1100
        const v = k < 0.25 ? k / 0.25 : 1 - (Math.min(1, k) - 0.25) / 0.75
        for (const m of tops) m.emissiveIntensity = 0.06 + v * 0.32
        draw()
        if (k < 1) raf = requestAnimationFrame(tick)
      }
      raf = requestAnimationFrame(tick)
    },
    dispose() {
      cancelAnimationFrame(raf)
      ro.disconnect()
      scene.traverse((o) => {
        if (o instanceof Mesh) {
          o.geometry.dispose()
          const ms = Array.isArray(o.material) ? o.material : [o.material]
          for (const m of ms) {
            for (const v of Object.values(m)) if (v instanceof Texture) v.dispose()
            m.dispose()
          }
        }
      })
      scene.environment?.dispose()
      pmrem.dispose()
      renderer.dispose()
    },
  }
  return api
}
