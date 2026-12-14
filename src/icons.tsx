// 游戏自绘图标：全部手写 SVG，不用 emoji、系统符号或第三方图标库。
// 统一画法：24×24 画布，墨线（圆头、1.8 粗）配实心墨块，颜色跟随文字（currentColor），
// 需要时由 CSS 染成杏黄、朱砂、铜色。题材取宋代山寨：柴捆、稻穗、铁锭、方孔钱、包袱、令旗、
// 寨栅、头巾、朴刀、锣鼓、杏黄旗、宝箱、茅屋、石碑、将盔、渔船。
import type { CSSProperties, ReactNode } from 'react'
import { ICON_IMAGE } from './icon-art'
import type { ResId } from './core/types'

const S = { fill: 'currentColor', stroke: 'none' } as const

const ICONS = {
  // ---- 资源 ----
  /** 木材：一捆三根圆木，草绳扎着 */
  wood: (
    <>
      <circle cx="6.8" cy="16.4" r="3.8" />
      <circle cx="17.2" cy="16.4" r="3.8" />
      <circle cx="12" cy="7.4" r="3.8" />
      <circle cx="6.8" cy="16.4" r="1.1" {...S} />
      <circle cx="17.2" cy="16.4" r="1.1" {...S} />
      <circle cx="12" cy="7.4" r="1.1" {...S} />
      <path d="M2 12.2c6.6 2.2 13.4 2.2 20 0" strokeWidth="2.2" />
    </>
  ),
  /** 粮草：一枝低头的稻穗 */
  grain: (
    <>
      <path d="M6 22c1.6-6.5 4.8-12.6 11.5-18" />
      <path d="M7.4 17.2C4.3 16.6 2.8 14.4 2.8 11.6c3 .8 4.6 2.8 4.6 5.6z" {...S} />
      {[[10.2, 12.6], [12.6, 9.6], [15.2, 7], [18.2, 5]].map(([x, y], i) => (
        <g key={i}>
          <ellipse cx={x - 2} cy={y + 1.4} rx="1.25" ry="2.3" transform={`rotate(-62 ${x - 2} ${y + 1.4})`} {...S} />
          <ellipse cx={x + 1} cy={y + 2.6} rx="1.25" ry="2.3" transform={`rotate(28 ${x + 1} ${y + 2.6})`} {...S} />
        </g>
      ))}
    </>
  ),
  /** 生铁：一块梯形铁锭 */
  iron: (
    <>
      <path d="M3 18.5h18l-3.4-8H6.4z" {...S} />
      <path d="M6.4 10.5L8 6.2h8l1.6 4.3" />
      <path d="M9 14.5h6" stroke="var(--icon-cut, #0008)" />
    </>
  ),
  /** 钱帛：一枚方孔铜钱 */
  stone: (
    <>
      <circle cx="12" cy="12" r="8" strokeWidth="3" />
      <rect x="9.6" y="9.6" width="4.8" height="4.8" strokeWidth="1.6" />
      <path d="M12 4.6v2.6M12 16.8v2.6M4.6 12h2.6M16.8 12h2.6" strokeWidth="1.2" />
    </>
  ),
  /** 干粮：系了结的包袱 */
  ration: (
    <>
      <path d="M3.5 14.5c0-3.6 3.8-6.2 8.5-6.2s8.5 2.6 8.5 6.2c0 4-3.8 7-8.5 7s-8.5-3-8.5-7z" {...S} />
      <path d="M12 8.6L8 3.2M12 8.6l4-5.4" strokeWidth="2" />
      <circle cx="12" cy="8.4" r="1.8" {...S} />
      <path d="M7 15.6c3.2 1.4 6.8 1.4 10 0" stroke="var(--icon-cut, #0008)" strokeWidth="1.2" />
    </>
  ),
  /** 战功：一面令旗 */
  core: (
    <>
      <path d="M5.5 2.5v19.5" strokeWidth="2" />
      <path d="M6 3.5l14 4.8L6 13z" {...S} />
      <circle cx="5.5" cy="2.4" r="1.4" {...S} />
    </>
  ),

  // ---- 标签栏 ----
  /** 山寨：两座山峰，山脚一排寨栅，峰顶插旗 */
  camp: (
    <>
      <path d="M1.5 17L8 6.2l3.2 5L15 5.8l7.5 11.2" />
      <path d="M8 6.2V2.4l3.4 1.1L8 4.6" {...S} />
      <path d="M5.5 22v-5.2l1-1.4 1 1.4V22M10 22v-5.2l1-1.4 1 1.4V22M14.5 22v-5.2l1-1.4 1 1.4V22" {...S} strokeWidth="0" />
      <path d="M4 18.6h15" strokeWidth="1.6" />
    </>
  ),
  /** 好汉：扎头巾的半身像，巾角飘在脑后 */
  heroes: (
    <>
      <circle cx="12" cy="9.4" r="4" {...S} />
      <path d="M7.6 8.6c.2-3.4 2.2-5.6 4.4-5.6s4.2 2.2 4.4 5.6z" {...S} />
      <path d="M16.2 6.6l4 1M16 7.6l3 3.2" strokeWidth="1.6" />
      <path d="M3.5 22c.4-4.8 3.8-7.6 8.5-7.6s8.1 2.8 8.5 7.6z" {...S} />
    </>
  ),
  /** 军械：一杆长枪和一口朴刀交叉 */
  forge: (
    <>
      <path d="M4 20.5L18.4 6.1" strokeWidth="2" />
      <path d="M21 3.5l-1.2 5.2-4.1-4.1z" {...S} />
      <path d="M15.5 7.2l1.3 1.3" strokeWidth="2.6" />
      <path d="M20 20.5L10.6 11.1" strokeWidth="2" />
      <path d="M10.9 11.4C7 10.9 4.2 8.4 3 3.5c4 .9 6.9 3.4 8.6 6.3z" {...S} />
      <path d="M8.7 13.2l3.4-3.4" strokeWidth="2" />
    </>
  ),
  /** 出征：一面燕尾战旗 */
  gate: (
    <>
      <path d="M5.5 2v20" strokeWidth="2" />
      <path d="M6 3.2h14l-3.4 4.4L20 12H6z" {...S} />
      <path d="M3.5 22h4" strokeWidth="2" />
    </>
  ),

  /** 建设：一把木槌压着一把锯 */
  build: (
    <>
      <path d="M3 20.5l9.5-9.5" strokeWidth="2.2" />
      <path d="M10.4 6.2l4.6-2.7 5.5 5.5-2.7 4.6z" {...S} />
      <path d="M13 21l8-8M14.6 21l.9-.9M16.6 19l.9-.9M18.6 17l.9-.9" strokeWidth="1.6" />
    </>
  ),
  /** 山寨志：一卷书 */
  chronicle: (
    <>
      <path d="M5 4.5h11.5c1.4 0 2.5 1.1 2.5 2.5v12.5H7.5C6.1 19.5 5 18.4 5 17z" {...S} />
      <path d="M5 17c0-1.4 1.1-2.5 2.5-2.5H19" stroke="var(--icon-cut, #0008)" strokeWidth="1.4" />
      <path d="M9 8h6M9 11h6" stroke="var(--icon-cut, #0008)" strokeWidth="1.4" />
    </>
  ),
  /** 来客：一封拜帖 */
  visitor: (
    <>
      <path d="M3 6.5h18v12H3z" {...S} />
      <path d="M3.5 7l8.5 6.5L20.5 7" stroke="var(--icon-cut, #0008)" strokeWidth="1.6" />
      <circle cx="12" cy="13.4" r="1.9" fill="var(--accent, #b8321f)" stroke="none" />
    </>
  ),

  /** 生命：一颗寿桃 */
  peach: (
    <>
      <path d="M12 7.5C8 4 3.5 7 3.8 11.8 4.1 16.5 8 20.5 12 20.5s7.9-4 8.2-8.7C20.5 7 16 4 12 7.5z" {...S} />
      <path d="M12 7.5c0-2 1.2-3.6 3.2-4.4" strokeWidth="1.8" />
      <path d="M12.2 8.5c-1.2 3-1 7 .3 11" stroke="var(--icon-cut, #0008)" strokeWidth="1.3" />
    </>
  ),
  /** 敏捷：一根翎毛 */
  feather: (
    <>
      <path d="M19.5 3.5C12 4 6.5 9.5 6 17.5l1 1c7.5-.5 13-6 12.5-15z" {...S} />
      <path d="M4 20.5L15 9" stroke="var(--icon-cut, #0008)" strokeWidth="1.5" />
      <path d="M3.5 21l3-3" strokeWidth="2" />
    </>
  ),
  /** 锁：没打通的章节 */
  lock: (
    <>
      <path d="M7.5 10.5V8a4.5 4.5 0 019 0v2.5" strokeWidth="2.2" />
      <path d="M5 10.5h14v10H5z" {...S} />
      <path d="M12 14v3" stroke="var(--icon-cut, #0008)" strokeWidth="2" />
    </>
  ),

  // ---- 按钮与界面 ----
  /** 设置：一只八齿的铜轮 */
  settings: (
    <>
      {[0, 45, 90, 135].map((a) => <path key={a} d="M12 2.4v3.4M12 18.2v3.4" strokeWidth="3.2" transform={`rotate(${a} 12 12)`} />)}
      <circle cx="12" cy="12" r="6.3" strokeWidth="2.2" />
      <circle cx="12" cy="12" r="2.2" {...S} />
    </>
  ),
  /** 返回：一支朝左的箭 */
  back: <path d="M20 12H6.5M11.5 5.5L4.5 12l7 6.5" strokeWidth="2.8" />,
  /** 升级、建造：粗粗一支朝上的箭 */
  raise: <path d="M12 3.2l7.6 8.3h-4.6v9.3H9v-9.3H4.4z" {...S} />,
  plus: <path d="M12 4.5v15M4.5 12h15" strokeWidth="2.6" />,
  minus: <path d="M4.5 12h15" strokeWidth="2.6" />,
  /** 派人加减：毛笔写的加减号（位图 ui4-plus/minus，没有图时退回这两笔） */
  bplus: <path d="M12 4.5v15M4.5 12h15" strokeWidth="3" />,
  bminus: <path d="M4.5 12h15" strokeWidth="3" />,
  chev: <path d="M9 4.5l7.5 7.5L9 19.5" strokeWidth="2.4" />,
  /** 方向键：笔锋三角 */
  up: <path d="M12 4.2l8 13.6H4z" {...S} />,
  /** 音效：一面铜锣和锣槌 */
  sound: (
    <>
      <path d="M10.5 2.5v3.4" />
      <circle cx="10.5" cy="13" r="7" />
      <circle cx="10.5" cy="13" r="2.6" {...S} />
      <path d="M20.5 3.5l-3.6 4.8" strokeWidth="2" />
      <circle cx="21" cy="3" r="1.6" {...S} />
    </>
  ),
  /** 震动：一面战鼓 */
  drum: (
    <>
      <ellipse cx="12" cy="8" rx="8" ry="3" />
      <path d="M4 8v8.2c0 1.7 3.6 3 8 3s8-1.3 8-3V8" />
      <path d="M4 12c2.5 1.4 13.5 1.4 16 0" strokeWidth="1.2" />
      {[6, 9.3, 12, 14.7, 18].map((x, i) => <circle key={i} cx={x} cy={i === 0 || i === 4 ? 10.3 : 11.1} r="0.9" {...S} />)}
      <path d="M3.5 2.5L9 6.2M20.5 2.5L15 6.2" strokeWidth="1.6" />
    </>
  ),
  /** 关掉时盖一道斜墨 */
  off: <path d="M3 3l18 18" strokeWidth="2.4" />,
  /** 空兵刃位：一口朴刀 */
  blade: (
    <>
      <path d="M19.5 19.5L9.8 9.8" strokeWidth="2.2" />
      <path d="M10.2 10.2C5.8 9.6 3.2 7 2.5 2.5c4.3.7 7 3.3 8.8 6.4z" {...S} />
      <path d="M7.8 12.4l4.6-4.6" strokeWidth="2.2" />
    </>
  ),
  /** 空护甲位：一领札甲 */
  armor: (
    <>
      <path d="M7 3.5l5 2 5-2 3.5 4-2.2 3V21H5.7V10.5L3.5 7.5z" />
      <path d="M8 11h8M8 14h8M8 17h8M12 5.5V21" strokeWidth="1.2" />
    </>
  ),

  // ---- 探索地图 ----
  /** 自己：一面杏黄旗，旗边带牙 */
  me: (
    <>
      <path d="M6 2v20" strokeWidth="2.2" />
      <path d="M6.5 3h13v8.4l-1.6 1.6-1.6-1.6-1.6 1.6-1.6-1.6-1.6 1.6-1.6-1.6-1.6 1.6-1.4-1.4z" {...S} />
      <path d="M4 22h4.5" strokeWidth="2.2" />
    </>
  ),
  /** 敌人：两口刀交叉 */
  foe: (
    <>
      <path d="M4 20L14.2 9.8M20 20L9.8 9.8" strokeWidth="2.2" />
      <path d="M14 10c.4-3.8 2.6-6.4 6.8-7.4-.6 4.2-3.2 6.6-7 7.6zM10 10C9.6 6.2 7.4 3.6 3.2 2.6c.6 4.2 3.2 6.6 7 7.6z" {...S} />
      <path d="M5.8 16l2.6 2.6M18.2 16l-2.6 2.6" strokeWidth="2.2" />
    </>
  ),
  /** 头目：一顶带红缨的将盔 */
  boss: (
    <>
      <path d="M4.2 14C4.2 9 7.6 5.6 12 5.6S19.8 9 19.8 14z" {...S} />
      <path d="M2.5 14.6h19" strokeWidth="2.6" />
      <path d="M5.4 16.4v4.8l3.4-1.4v-3.4M18.6 16.4v4.8l-3.4-1.4v-3.4" {...S} />
      <path d="M12 5.6V3.4" strokeWidth="2" />
      <path d="M12 3.6C9.8 3 9.2 1.6 10.4.9c.6.7 1 .8 1.6.4.6.4 1 .3 1.6-.4 1.2.7.6 2.1-1.6 2.7z" fill="var(--icon-plume, currentColor)" stroke="none" />
      <path d="M12 7.2v6.2" stroke="var(--icon-cut, #0008)" strokeWidth="1.4" />
    </>
  ),
  /** 宝箱 */
  chest: (
    <>
      <path d="M3 11h18v9.5H3z" {...S} />
      <path d="M3.4 10.2C3.4 7 5.4 5 8 5h8c2.6 0 4.6 2 4.6 5.2z" />
      <rect x="10.2" y="9.6" width="3.6" height="4.4" fill="var(--icon-cut, #0008)" stroke="none" />
      <path d="M7 11v9.5M17 11v9.5" stroke="var(--icon-cut, #0008)" strokeWidth="1.4" />
    </>
  ),
  /** 村落：一间冒着炊烟的茅屋，进去歇脚回血 */
  spring: (
    <>
      <path d="M1.8 12.4L11 4.6l9.2 7.8c-3-.4-6.2-.6-9.2-.6s-6.2.2-9.2.6z" {...S} />
      <path d="M4.5 12v8.5h13V12" />
      <path d="M9.6 20.5v-5h3.6v5" {...S} />
      <path d="M17.4 7.6V3.6M17.4 3.2c1.6-.8 1.2-1.8 2.6-2.2" strokeWidth="1.4" />
    </>
  ),
  /** 奇遇：一块石碑 */
  event: (
    <>
      <path d="M6.5 19V7.4C6.5 4.5 9 2.5 12 2.5s5.5 2 5.5 4.9V19z" {...S} />
      <path d="M4 21.5h16" strokeWidth="2.4" />
      <path d="M10 8v8M14 8v8" stroke="var(--icon-cut, #0008)" strokeWidth="1.3" />
    </>
  ),
  /** 入口：芦苇边一只插着小旗的渔船，从这里回寨 */
  gatehouse: (
    <>
      <path d="M1.5 15h21c-1.6 3.4-4.6 5.5-9 5.5h-3c-4.4 0-7.4-2.1-9-5.5z" {...S} />
      <path d="M12 15V3" strokeWidth="1.8" />
      <path d="M12.4 3.6l7 2.6-7 2.8z" {...S} />
      <path d="M3 13.5c.4-2.6.4-5.4-.4-8M5.6 13.5c.2-2 .1-3.8-.6-6" strokeWidth="1.4" />
    </>
  ),
} satisfies Record<string, ReactNode>

export type IconName = keyof typeof ICONS

export function Icon({ name, className, style, off }: { name: IconName; className?: string; style?: CSSProperties; off?: boolean }) {
  const src = ICON_IMAGE[name]
  if (src) {
    // 有 Codex 画的位图就用位图；关掉时去色，再盖一道斜墨
    return (
      <span className={`icon bm i-${name}${off ? ' off' : ''}${className ? ` ${className}` : ''}`} style={style} aria-hidden>
        <img src={src} alt="" draggable={false} />
        {off && (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">{ICONS.off}</svg>
        )}
      </span>
    )
  }
  return (
    <svg
      className={`icon i-${name}${className ? ` ${className}` : ''}`}
      style={style}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {ICONS[name]}
      {off && ICONS.off}
    </svg>
  )
}

// 资源小图标
export function ResIcon({ id }: { id: ResId }) {
  return <Icon name={id} className={`ricon r-${id}`} />
}

/** 探索地图上的格子标记：有位图时直接立一个物件，没有时是一枚圆印、里面是自绘图标 */
export type TileKind = 'me' | 'foe' | 'boss' | 'chest' | 'spring' | 'event' | 'gate'
const TILE_GLYPH: Record<TileKind, IconName> = { me: 'me', foe: 'foe', boss: 'boss', chest: 'chest', spring: 'spring', event: 'event', gate: 'gatehouse' }
export function TileMark({ kind, className }: { kind: TileKind; className?: string }) {
  return (
    <span className={`ticon t-${kind}${ICON_IMAGE[TILE_GLYPH[kind]] ? ' bm' : ''}${className ? ` ${className}` : ''}`}>
      <Icon name={TILE_GLYPH[kind]} />
    </span>
  )
}
