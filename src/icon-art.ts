// 界面图标的位图表（单独成文件：art.tsx 导出组件，放在那里会让热更新失效、lint 报警）。
const named = (files: Record<string, string>) =>
  Object.fromEntries(Object.entries(files).map(([k, v]) => [k.slice(k.lastIndexOf('/') + 1, -5), v]))

/**
 * 界面图标的位图（Codex 画的，art-src/spec.py 里 res-*、tab-*、mk-*、ui-gong、ui-drum）。
 * key 是 icons.tsx 里的图标名；有位图的用位图，没有的（加减号、箭头这类小符号）还用自绘 SVG。
 */
const UI_ART = named(import.meta.glob<string>('./assets/{res,tab,mk,ui,nav,ui4}-*.webp', { eager: true, import: 'default' }))
export const ICON_IMAGE: Record<string, string | undefined> = {
  wood: UI_ART['res-wood'], grain: UI_ART['res-grain'], iron: UI_ART['res-iron'], stone: UI_ART['res-stone'], ration: UI_ART['res-ration'], core: UI_ART['res-core'],
  // 底部圆形导航：有 nav-* 新图（浮世绘版）就用新图，没有就用旧的标签栏图
  camp: UI_ART['nav-camp'] ?? UI_ART['tab-camp'], heroes: UI_ART['nav-heroes'] ?? UI_ART['tab-heroes'], forge: UI_ART['nav-forge'] ?? UI_ART['tab-forge'], gate: UI_ART['nav-gate'] ?? UI_ART['tab-gate'],
  build: UI_ART['nav-build'], chronicle: UI_ART['nav-chronicle'], visitor: UI_ART['nav-visitor'],
  me: UI_ART['mk-me'], foe: UI_ART['mk-foe'], boss: UI_ART['mk-boss'], chest: UI_ART['mk-chest'], spring: UI_ART['mk-spring'], event: UI_ART['mk-event'], gatehouse: UI_ART['mk-gate'],
  back: UI_ART['nav-back'], settings: UI_ART['nav-settings'], bplus: UI_ART['ui4-plus'], bminus: UI_ART['ui4-minus'],
  sound: UI_ART['nav-sound'] ?? UI_ART['ui-gong'], drum: UI_ART['nav-haptics'] ?? UI_ART['ui-drum'],
}
