import { lazy, memo, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { BattleResult, BattleUnit } from './core/battle'
import {
  activeBonds, bondText, gearTraits, heroBonds, heroTrait, isOwner, itemBonus, ownsRelic,
  assign, breakthrough, breakthroughCost, build, buildingCost, buildingVisible, canAfford, canBreakthrough, canBuild, canEquip,
  canForge, cookRation, equip, expNeed, grainPerRation, heroAttrs,
  heroFame, itemCost, itemSpecReady, jobBoost, nextBuildingName, specNeed, specReady,
  forge, formatRes, heroDef, heroStats, idlePop, isStarving, jobUnlocked, levelCap,
  isAway, party, popCap, rates, SEIZE_COST, seizeCamp, swapParty, tick, toggleParty,
  canUpgrade, grainUse, isDecaying, isUnpaid, upgrade, wageUse,
} from './core/camp'
import { deedList, goodwillWord, level, seasonFx, upgradable, upgradeCost, upkeepOf, wage, woodUse } from './core/estate'
import {
  BALANCE, BUILDINGS, ESTATE, HEAT, LOYALTY, UPGRADES, RAID_TIERS, BUILDING_ORDER, CLASSES, HEROES, ITEMS, ITEM_ORDER, itemTraitDesc, JOBS, JOB_ORDER,
  MAPS, MAP_ORDER, MONSTERS, REALMS, RELIC_ORDER, RES_NAME, RES_ORDER, SPECS, traitDesc,
} from './core/data'
import {
  atStart, canStart, cellAt, chooseRoad, currentRoad, key, mapUnlocked, move, returnHome, roadBlocked, roadChance, roadCost, roadFoes, roadHero, roadVisible, scout, startExpedition,
  type RoadResult,
} from './core/explore'
import type { RoadOption } from './core/events'
import { bribe, bribeCost, canBribe, defenders, fightRaid, forts, heatLevel, heatTick, pendingCampaign, raidInfo, raidKeyMissing, raidLoss, scoutRaid, warnSeconds } from './core/raid'
import { canGift, gift, giftCost, loyaltyTick, mood, uneasy, wake } from './core/loyalty'
import { APPROACHES, APPROACH_NAME, baseOf, pct, blocked, canWaylay, currentMark, lead, lootOf, meet, odds, resolveWaylay, tradeRate, type WaylayResult } from './core/waylay'
import { agenda, ERRANDS, errandBlocked, errandCrew, keyMissing, mapLocked, openErrands, startErrand } from './core/saga'
import { BEATS, canChoose, chooseMatter, chooseVisitor, currentMatter, currentVisitor, dismissStory, flagRaised, hallName, storyTick } from './core/story'
import type { BuildingId, GameState, Hero, JobId, Res, Slot, SpecId, Stats } from './core/types'
import {
  buildingImage, CAMP_ART, CAMP_ASPECT, CAMP_NIGHT, CAMP_ORDER, CAMP_OWNER, CAMP_SIZE, type CampArt, LANDMARK_IMAGE, HERO_PORTRAIT, HERO_POSTER, heroLayers, ITEM_IMAGE, JOB_IMAGE, MAP_IMAGE, ROUTE_IMAGE, ROUTE_SPRITE, Sprite, spriteOf, storyArt, wallSprite,
  CAMP_OUTLINE,
  CAMP_OUTLINE_LAYOUT,
} from './art'
import { calendar, DAY_SECONDS, dayName, monthLabel, SEASON_DAYS, SEASON_NAME, SEASONS, type Season } from './core/calendar'
import { clampView, coverWorld, defaultView, elasticView, FLING_DECAY, focusView, labelZoom, scaleAbout, settleView, SPRING_MS, ZOOM_DEFAULT, ZOOM_FOCUS, ZOOM_NEAR, zoomAt, zoomMax, type View, type World } from './panzoom'
import { CampAir, CampWater, LayerImg } from './campfx'
import { LANDMARKS, smallLayer, spotSmall, sceneSpots, spotIndex, spotLabeled, spotBuilding, spotLayer, spotName, spotRect } from './places'
import { act, exportSave, importSave, onResChange, resetGame, save, useGame } from './store'
import { ask, ConfirmHost } from './feel/confirm'
import { haptic } from './feel/haptics'
import { setPref, usePrefs } from './feel/prefs'
import { sfx, unlockAudio } from './feel/sound'
import { useSheetDrag } from './feel/sheet'
import { askTiltPermission, useTilt } from './feel/tilt'
import { installTouchFeel } from './feel/touch'
import { Icon, type IconName, ResIcon, type TileKind } from './icons'

type Tab = 'camp' | 'build' | 'heroes' | 'gate'
/** 跳转目标：forge 是「经营」页里的军械签 */
type Go = Tab | 'forge'
interface BattleView { result: BattleResult; mapId: string; after?: string }

export default function App() {
  const s = useGame()
  const [tab, setTabRaw] = useState<Tab>('camp')
  /** 进「经营」页时先选中哪个签 */
  const [buildStart, setBuildStart] = useState<BuildSection>('build')
  const [settings, setSettings] = useState(false)
  /** 切页方向：往右边的页走就从右边滑进来 */
  const [enter, setEnter] = useState<'enter-r' | 'enter-l' | ''>('')
  const [battle, setBattle] = useState<BattleView | null>(null)
  const [visiting, setVisiting] = useState(false)
  /** 聚义厅里议大事的那张卡开着 */
  const [debating, setDebating] = useState(false)
  const [waylaying, setWaylaying] = useState(false)
  const [chronicle, setChronicle] = useState(false)
  const [heatOpen, setHeatOpen] = useState(false)
  /** 官兵还在路上时点开来看 */
  const [raidOpen, setRaidOpen] = useState(false)
  /** 寨里没人守，没打起来就被抢了：只剩一段话 */
  const [raidTold, setRaidTold] = useState<string | null>(null)
  const beat = BEATS.find((b) => b.id === s.storyQueue[0])
  // 兵临城下就自己弹出来，非应对不可；别的卡片先让它们说完
  const raidUp = !battle && !visiting && !debating && !beat && (raidTold !== null || (!!s.raid && (raidOpen || s.raid.eta <= 0)))
  const defend = () => {
    setRaidOpen(false)
    const r = act(fightRaid)
    if (r?.battle) setBattle({ result: r.battle, mapId: 'raid', after: r.text })
    else if (r) setRaidTold(r.text)
  }

  useEffect(() => {
    installTouchFeel()
    const t = setInterval(() => act((g) => { if (g.coup) return; tick(g, 1); storyTick(g, 1); heatTick(g, 1); loyaltyTick(g, 1) }, true), 1000)
    const sv = setInterval(save, 5000)
    const onHide = () => save()
    document.addEventListener('visibilitychange', onHide)
    return () => {
      clearInterval(t)
      clearInterval(sv)
      document.removeEventListener('visibilitychange', onHide)
    }
  }, [])

  useMilestoneFeel(s)
  const raiding = !!s.raid
  useEffect(() => {
    if (raiding) { sfx.gong(); haptic.warn() }
  }, [raiding])

  const tabs: [Tab, string, boolean][] = [
    ['camp', '山寨', true],
    ['build', '经营', s.seized],
    ['heroes', '好汉', s.buildings.hall > 0 || s.heroes.length > 0],
    ['gate', '出征', s.buildings.gate > 0],
  ]
  const open = tabs.filter((t) => t[2])
  const setTab = (go: Go) => {
    const t: Tab = go === 'forge' ? 'build' : go
    if (t === 'build') setBuildStart(go === 'forge' ? 'forge' : 'build')
    if (t === tab) return
    const order = tabs.map((x) => x[0])
    setEnter(order.indexOf(t) > order.indexOf(tab) ? 'enter-r' : 'enter-l')
    setTabRaw(t)
  }

  return (
    <div className="app">
      {s.expedition ? (
        <ExpeditionView s={s} onBattle={setBattle} locked={!!battle || raidUp} onRaid={() => setRaidOpen(true)} />
      ) : (
        <>
          {/* 资源条在滚动区外面，常驻顶部；主城那一页用墨带样式 */}
          {tab === 'camp' ? (
            <div className="camphead">
              <TitleBar s={s} onSettings={() => setSettings(true)} onHeat={() => setHeatOpen(true)} />
              <ResBar s={s} overlay />
            </div>
          ) : <ResBar s={s} />}
          <main key={tab} className={`scroll ${enter}${tab === 'camp' ? ' camp' : ''}`}>
            {tab === 'camp' && <CampTab s={s} onWaylay={() => setWaylaying(true)} onVisit={() => setVisiting(true)} onDebate={() => setDebating(true)} onChronicle={() => setChronicle(true)} onRaid={() => setRaidOpen(true)} onGo={setTab} />}
            {tab === 'build' && <BuildTab s={s} start={buildStart} />}
            {tab === 'heroes' && <HeroesTab s={s} />}
            {tab === 'gate' && <GateTab s={s} />}
          </main>
          {open.length > 1 && (
            <nav className="tabs">
              {open.map(([id, name]) => (
                <button key={id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>
                  <span className="orb"><Icon name={id as IconName} /></span>
                  <span>{name}</span>
                </button>
              ))}
            </nav>
          )}
        </>
      )}
      {battle && <BattleOverlay {...battle} onClose={() => setBattle(null)} />}
      {settings && <SettingsSheet onClose={() => setSettings(false)} />}
      {chronicle && <ChronicleOverlay s={s} onClose={() => setChronicle(false)} />}
      {visiting && <VisitorOverlay s={s} kind="visitor" onClose={() => setVisiting(false)} />}
      {debating && <VisitorOverlay s={s} kind="matter" onClose={() => setDebating(false)} />}
      {waylaying && <WaylayOverlay s={s} onClose={() => setWaylaying(false)} />}
      {beat && !battle && !visiting && !debating && (
        <StoryCard key={beat.id} art={beat.art} kicker="山寨志" title={beat.title} text={beat.text}>
          <button className="accent big" onClick={() => act(dismissStory)}>继续</button>
        </StoryCard>
      )}
      {s.coup && (
        <StoryCard art="camp" kicker="水浒传 · 第十九回" title="火并" text={`${s.coup}把桌子只一脚，踢在一边，从衣襟底下掣出一把明晃晃的刀来。\n\n"量你是个落第穷儒，胸中又没文学，怎做得山寨之主！"\n\n杜迁、宋万、朱贵都叫人拦住了，没有一个上前。你想叫"我的心腹都在哪里"，声音没有出来。\n\n书里的王伦，就死在这一刀上：容不得人的寨主，交椅是坐不长的。`}>
          <button className="accent big" onClick={() => act(wake)}>惊醒<small>回到出事之前</small></button>
        </StoryCard>
      )}
      {heatOpen && <HeatSheet s={s} onClose={() => setHeatOpen(false)} />}
      {raidUp && (raidTold !== null ? (
        <StoryCard art="raid" kicker="官兵打寨" title="山寨遭劫" text={raidTold}>
          <button className="accent big" onClick={() => setRaidTold(null)}>收拾残局</button>
        </StoryCard>
      ) : <RaidCard s={s} onFight={defend} onBribe={() => { act(bribe); setRaidOpen(false) }} onClose={() => setRaidOpen(false)} />)}
      <ConfirmHost />
    </div>
  )
}

/** 建成、打造、招到好汉、新剧情时配一声和一下震动。只看数目变多，不碰玩法 */
function useMilestoneFeel(s: GameState) {
  const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + (b ?? 0), 0)
  const now = { built: sum(s.buildings), heroes: s.heroes.length, items: sum(s.items as Record<string, number>), story: s.storyQueue.length, seized: s.seized ? 1 : 0 }
  const prev = useRef(now)
  useEffect(() => {
    const p = prev.current
    prev.current = now
    if (now.seized > p.seized || now.story > p.story) { sfx.gong(); haptic.success() }
    else if (now.heroes > p.heroes) { sfx.recruit(); haptic.thud() }
    else if (now.built > p.built) { sfx.build(); haptic.thud() }
    else if (now.items > p.items) { sfx.forge(); haptic.thud() }
  })
}

// ---------- 通用 ----------

const fmt = (n: number) => (n >= 100 ? Math.floor(n).toString() : (Math.floor(n * 10) / 10).toString())

interface Floater { id: number; k: string; v: number }
let floaterId = 0

/** 玩家操作让资源变动时，在对应数字上飘一个 +N / −N，数字本身也跳一下 */
function useFloaters() {
  const [list, setList] = useState<Floater[]>([])
  useEffect(() => onResChange((d) => {
    const add = Object.entries(d).map(([k, v]) => ({ id: ++floaterId, k, v: v! }))
    setList((l) => [...l, ...add].slice(-12))
    const ids = new Set(add.map((f) => f.id))
    setTimeout(() => setList((l) => l.filter((f) => !ids.has(f.id))), 1100)
  }), [])
  return list
}

const fmtDelta = (v: number) => {
  const a = Math.abs(v)
  return `${v > 0 ? '+' : '−'}${a >= 10 ? Math.round(a) : Math.round(a * 10) / 10}`
}

/** 资源数目写短：上万的写成「2.6万」 */
const fmtShort = (n: number) => (n >= 10000 ? `${Math.floor(n / 1000) / 10}万` : fmt(n))

/**
 * 资源栏：一行小图标加数目，照效果图那样紧凑；点一下展开看每秒增减，再点收起。
 * overlay 时浮在山寨全景上（半透明墨底），否则是子页顶上的一条
 */
function ResBar({ s, overlay }: { s: GameState; overlay?: boolean }) {
  const r = rates(s)
  const floaters = useFloaters()
  const [open, setOpen] = useState(false)
  const shown = RES_ORDER.filter((k) => s.res[k] > 0 || r[k] !== 0 || k === 'wood')
  return (
    <header className={`resbar${overlay ? ' over' : ''}${open ? ' open' : ''}`} onClick={() => setOpen((o) => !o)}>
      {shown.map((k) => {
        const mine = floaters.filter((f) => f.k === k)
        const last = mine[mine.length - 1]
        return (
          <div key={k} className="res" aria-label={RES_NAME[k]}>
            <ResIcon id={k} />
            {open && <span className="dim">{RES_NAME[k]}</span>}
            <span className="num">
              <b key={last?.id ?? 0} className={last ? (last.v > 0 ? 'bump up' : 'bump down') : undefined}>{open ? fmt(s.res[k]) : fmtShort(s.res[k])}</b>
              {mine.map((f) => <span key={f.id} className={`floater ${f.v > 0 ? 'good' : 'bad'}`}>{fmtDelta(f.v)}</span>)}
            </span>
            {open && r[k] !== 0 && <i className={r[k] < 0 ? 'bad' : 'good'}>{r[k] > 0 ? '+' : ''}{r[k].toFixed(2)}</i>}
            {!open && r[k] < 0 && <i className="bad down-arrow" aria-label="在减少" />}
          </div>
        )
      })}
    </header>
  )
}

/** 山寨页顶上的标题区：左上角是寨中的年月时辰，右边设置钮 */
function TitleBar({ s, onSettings, onHeat }: { s: GameState; onSettings: () => void; onHeat: () => void }) {
  const cal = calendar(s.time)
  return (
    <div className="titlebar">
      {s.seized && <span className="almanac">{cal.year} · {monthLabel(cal)} · {cal.shichen}</span>}
      {s.buildings.hall > 0 && (
        <button className={`heat h${heatLevel(s.heat)}`} onClick={onHeat} aria-label={`风声 ${Math.round(s.heat)}，${HEAT_WORD[heatLevel(s.heat)]}`}>
          风声<b>{Math.round(s.heat)}</b><i><u style={{ width: `${s.heat}%` }} /></i>
        </button>
      )}
      <button className="gear" onClick={onSettings} aria-label="设置"><Icon name="settings" /></button>
    </div>
  )
}

const HEAT_WORD = ['江湖平静', '县里在查', '州府震怒', '惊动东京']
const clock = (sec: number) => {
  const n = Math.ceil(sec)
  return [n >= 60 && `${Math.floor(n / 60)} 分`, (n < 60 || n % 60 > 0) && `${n % 60} 秒`].filter(Boolean).join(' ')
}

/** 风声：眼下到了哪一档、会招来谁、怎么涨怎么落 */
function HeatSheet({ s, onClose }: { s: GameState; onClose: () => void }) {
  const lv = heatLevel(s.heat)
  const n = forts(s)
  return (
    <div className="sheet-bg" onClick={onClose}>
      <div className="sheet heatsheet" onClick={(e) => e.stopPropagation()}>
        <h4>风声 {Math.round(s.heat)} · {HEAT_WORD[lv]}</h4>
        <div className="heatbar">
          <u style={{ width: `${s.heat}%` }} />
          {HEAT.steps.map((v) => <i key={v} style={{ left: `${v}%` }} />)}
        </div>
        <p>{s.raid ? `${raidInfo(s)!.name}已经在路上了。` : pendingCampaign(s) ? `${pendingCampaign(s)!.name}正在点兵。这一路是冲着人来的，风声再低也会来；风声越紧，来得越快。` : lv === 0
          ? `风声不到 ${HEAT.steps[0]}，官府不会管。`
          : s.buildings.gate > 0 ? `官府正在点兵，点齐了，${RAID_TIERS[lv].name}就要来。风声越紧，点得越快。` : '官府已经听说这里有个山寨，只是山门还没立起来，没把你放在眼里。'}</p>
        <ul>
          {HEAT.steps.map((v, i) => <li key={v} className={lv === i + 1 ? 'on' : ''}><b>{v}</b>{RAID_TIERS[(i + 1) as 1 | 2 | 3].name}</li>)}
        </ul>
        <p className="dim"><b>会涨：</b>请带案的好汉上山，打下州府，路上和官军动手，不给缉捕使臣钱。</p>
        <p className="dim"><b>会落：</b>平时每分钟落 {Math.round(HEAT.decay * 60)}，给使臣塞钱，打退官兵。</p>
        <p className="dim"><b>守寨：</b>眼下有关寨 {n} 座，守方攻防 +{Math.round(n * HEAT.fortBonus * 100)}%；官兵动身后，{clock(warnSeconds(s))}到山门。</p>
        <p className="dim"><b>民心 {Math.round(s.goodwill)}：</b>{goodwillWord(s.goodwill)}。村镇里有人向着你，官兵一动就有人来报信，多出 {Math.round(s.goodwill * ESTATE.goodwill.warn)} 秒预备。</p>
        <button className="wide" onClick={onClose}>知道了</button>
      </div>
    </div>
  )
}

/** 议事：主线眼下卡在哪一步；摆在桌面上的差事可以派人去办，办着的显示还要多久 */
function Council({ s }: { s: GameState }) {
  const [picking, setPicking] = useState<string | null>(null)
  const lines = agenda(s)
  const open = openErrands(s)
  const sore = uneasy(s)
  const hot = s.heroes.find((h) => h.id === s.unrest?.hero)
  const unpaid = isUnpaid(s)
  const decaying = isDecaying(s)
  if (!lines.length && !open.length && !s.errands.length && !sore.length && !unpaid && !decaying) return null
  return (
    <section className="council">
      <h4>议事</h4>
      {unpaid && <p className="bad">钱帛见底，好汉们的月例发不出来，人人心里有怨气。多派人卖酒，或者下山讲数、放行养商路。</p>}
      {decaying && <p className="bad">木材见底，房屋没钱修缮，渐渐失修，各样活计慢了下来。多派几个人砍柴。</p>}
      {hot && s.unrest && <p className="bad">{hot.name}在厅上按着刀（人心 {Math.round(hot.loyalty)}）。{clock(Math.max(1, s.unrest.left))}之内不安抚，就要火并。</p>}
      {sore.filter((h) => h !== hot).length > 0 && <p className="warn">{sore.filter((h) => h !== hot).map((h) => `${h.name}（${Math.round(h.loyalty)}）`).join('、')}心里不服。到好汉里赏赐，或者带着打几场胜仗。</p>}
      {lines.map((t) => <p key={t}>{t}</p>)}
      {s.errands.map((r) => (
        <div key={r.id} className="errand going">
          <b>{ERRANDS.find((e) => e.id === r.id)?.title}</b>
          <small>{s.heroes.find((h) => h.id === r.hero)?.name}在路上，还要 {clock(Math.max(1, r.left))}</small>
        </div>
      ))}
      {open.map((e) => {
        const why = errandBlocked(s, e)
        const crew = errandCrew(s, e)
        return (
          <div key={e.id} className="errand">
            <b>{e.title}</b>
            <small>{e.text}</small>
            {why ? <em>{why}</em> : picking === e.id ? (
              <div className="crew">
                {crew.map((h) => (
                  <button key={h.id} onClick={() => { act((g) => startErrand(g, e.id, h.id)); setPicking(null) }}>
                    {h.name}<small>{h.level} 级{h.inParty ? ' · 出战' : ''}</small>
                  </button>
                ))}
              </div>
            ) : (
              <button onClick={() => (crew.length === 1 ? act((g) => startErrand(g, e.id, crew[0].id)) : setPicking(e.id))}>
                {crew.length === 1 ? `派${crew[0].name}去` : '派人去'}<small>来回 {clock(e.seconds)}</small>
              </button>
            )}
          </div>
        )
      })}
    </section>
  )
}

/** 官兵在路上的告急条：主城和行军时都挂着，点开看来的是谁 */
function RaidAlert({ s, onOpen }: { s: GameState; onOpen: () => void }) {
  if (!s.raid) return null
  return (
    <button className="visitor raidalert" onClick={onOpen}>
      <span>官兵<br />打寨</span>
      <b>{raidInfo(s)!.name}</b>
      <small>{s.raid.eta > 0 ? `${clock(s.raid.eta)}后到` : '到山门了'}<Icon name="chev" /></small>
    </button>
  )
}

/** 官兵打寨：来的是谁、谁来守、打输了丢什么。没到山门之前可以打点、可以先去备战 */
function RaidCard({ s, onFight, onBribe, onClose }: { s: GameState; onFight: () => void; onBribe: () => void; onClose: () => void }) {
  const raid = s.raid!
  const tier = raidInfo(s)!
  const known = s.buildings.scouts > 0
  const team = defenders(s)
  const teamKey = `${team.map((h) => `${h.id}:${h.level}:${h.weapon}:${h.armor}:${h.relic}`).join()}|${forts(s)}`
  // 每秒都会重画，把握只在人马变了的时候重算
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const sc = useMemo(() => scoutRaid(s, known ? 24 : 0), [raid, teamKey, known])!
  const loss = raidLoss(s)
  const cost = bribeCost(s)
  const here = raid.eta <= 0
  return (
    <StoryCard
      art="raid" kicker="官兵打寨" title={here ? `${tier.name}到了山门` : `${tier.name}来了`} text={tier.text}
      extra={
        <div className="scoutbox raidbox">
          <p><b>来的</b><span className="foes">{foeLine(sc.foes)}</span></p>
          <p><b>守的</b><span className="foes">{team.length ? team.map((h) => <span key={h.id}>{h.name}</span>) : '寨里没人'}</span>
            {team.length > 0 && <em className={known ? oddsWord(sc.odds)[1] : 'dim'}>{known ? oddsWord(sc.odds)[0] : '虚实不明'}</em>}</p>
          <small>{[
            raidKeyMissing(s) && `${raidKeyMissing(s)}眼下还没有破法，硬打多半要吃亏。`,
            s.expedition && '队伍在山下，由留守的好汉来守。',
            `守不住：钱粮各丢 ${Math.round(loss.share * 100)}%${loss.people ? `，走 ${loss.people} 个流民` : ''}${loss.huts ? `，烧 ${loss.huts} 间草房` : ''}。`,
            !known && team.length > 0 && '建了探子房，才探得出有几成把握。',
          ].filter(Boolean).join('')}</small>
        </div>
      }
    >
      <button className="accent" onClick={onFight}>
        {team.length ? (here ? '开门应战' : '这就应战') : '躲进芦苇里'}
        {!team.length && <small>寨里没人守，只能任他们抢</small>}
      </button>
      {!here && (
        <button disabled={!canBribe(s)} onClick={onBribe}>
          花钱打点<small>{cost ? `花费 ${formatRes(cost)}　风声 −${HEAT.bribeDrop}` : raid.who ? '这一路是奉命来拿人的，不收钱' : '朝廷的大将不收钱'}</small>
        </button>
      )}
      {!here && <button className="ghost" style={{ margin: '4px auto 0' }} onClick={onClose}>先去备战，还有 {clock(raid.eta)}</button>}
    </StoryCard>
  )
}

/** 设置：声音与手感、存档（导出、导入、重新开始） */
function SettingsSheet({ onClose }: { onClose: () => void }) {
  const [mode, setMode] = useState<'none' | 'export' | 'import'>('none')
  const [code, setCode] = useState('')
  const [note, setNote] = useState('')
  const showExport = async () => {
    const c = exportSave()
    setCode(c)
    setMode('export')
    try {
      await navigator.clipboard.writeText(c)
      setNote('存档码已复制。收好它，换手机或重装后在这里导入。')
    } catch {
      setNote('长按下面这串字全选复制，收好它。')
    }
  }
  const doImport = async () => {
    if (!code.trim()) return setNote('先把存档码粘贴进来。')
    if (!(await ask({ title: '导入存档', text: '眼下的进度会被这份存档盖掉，无法找回。', ok: '导入', cancel: '再想想', danger: true }))) return
    if (importSave(code)) { setNote(''); onClose() } else setNote('这串存档码读不懂，看看是不是没复制全。')
  }
  return (
    <div className="sheet-bg" onClick={onClose}>
      <div className="sheet settings" onClick={(e) => e.stopPropagation()}>
        <h4>设置</h4>
        <h5>声音与手感</h5>
        <FeelToggles />
        <h5>存档</h5>
        <p className="dim">存档只存在这台手机上。换手机、清数据或重装前，先导出存档码留底。</p>
        <div className="row">
          <button onClick={showExport}>导出存档</button>
          <button onClick={() => { setMode('import'); setCode(''); setNote('') }}>导入存档</button>
        </div>
        {mode !== 'none' && (
          <textarea
            className="savecode"
            value={code}
            readOnly={mode === 'export'}
            placeholder="把存档码粘贴到这里"
            onFocus={(e) => mode === 'export' && e.currentTarget.select()}
            onChange={(e) => setCode(e.target.value)}
          />
        )}
        {mode === 'import' && <button className="accent wide" onClick={doImport}>读入这份存档</button>}
        {note && <p className="dim note">{note}</p>}
        <button
          className="ghost wide danger"
          onClick={async () => {
            if (await ask({ title: '重新开始', text: '梁山泊的一砖一瓦、众位好汉都会散去，进度无法找回。', ok: '抹掉重来', cancel: '留下', danger: true })) { resetGame(); onClose() }
          }}
        >
          重新开始
        </button>
        <button className="wide" onClick={onClose}>关闭</button>
      </div>
    </div>
  )
}

/** 音效、震动开关 */
function FeelToggles() {
  const p = usePrefs()
  return (
    <div className="feel">
      <button className={p.sound ? 'on' : ''} onClick={() => { setPref('sound', !p.sound); if (!p.sound) unlockAudio() }}>
        <Icon name="sound" off={!p.sound} />
        <span>音效<small>{p.sound ? '开' : '关'}</small></span>
      </button>
      <button className={p.haptics ? 'on' : ''} onClick={() => { setPref('haptics', !p.haptics); if (!p.haptics) haptic.tap() }}>
        <Icon name="drum" off={!p.haptics} />
        <span>震动<small>{p.haptics ? '开' : '关'}</small></span>
      </button>
    </div>
  )
}

function Log({ s, lines }: { s: GameState; lines: number }) {
  return (
    <div className="log">
      {s.log.slice(0, lines).map((t, i) => (
        <p key={s.log.length - i} style={{ opacity: 1 - i / (lines + 1) }}>{t}</p>
      ))}
    </div>
  )
}

/** 一排分类签：挂在横杆上的小木牌，选中的那块是朱漆的 */
function Chips<T extends string>({ items, value, onChange }: { items: [T, string][]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="chips">
      {items.map(([id, name]) => (
        <button key={id} className={id === value ? 'on' : ''} onClick={() => onChange(id)}>{name}</button>
      ))}
    </div>
  )
}

function Section({ title, right, children }: { title: string; right?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section>
      <h2><span>{title}</span>{right && <small>{right}</small>}</h2>
      {children}
    </section>
  )
}

const statLine = (st: Partial<Stats>) =>
  [st.hp && `生命 ${st.hp}`, st.atk && `攻击 ${st.atk}`, st.def && `防御 ${st.def}`, st.spd && `身手 ${st.spd}`].filter(Boolean).join('　')

/** 一件兵甲加些什么，写给这位好汉看：数值、宝物自带的本事、是不是物归原主 */
function ItemNote({ h, id }: { h: Hero; id: string }) {
  const it = ITEMS[id]
  return (
    <>
      <small>{statLine(itemBonus(h, id))}{isOwner(h, id) && <i className="owner">物归原主</i>}</small>
      {it.trait && <small>{it.trait.name}：{itemTraitDesc(it.trait)}</small>}
    </>
  )
}

/** 精通这项专精的好汉，举几个名字 */
const specMasters = (spec: SpecId) => HEROES.filter((d) => d.spec === spec).slice(0, 3).map((d) => d.name).join('、')

// ---------- 山寨 ----------

function CampTab({ s, onWaylay, onVisit, onDebate, onChronicle, onRaid, onGo }: { s: GameState; onWaylay: () => void; onVisit: () => void; onDebate: () => void; onChronicle: () => void; onRaid: () => void; onGo: (t: Go) => void }) {
  const [place, setPlace] = useState<string | null>(null)
  const camera = useRef<CampCamera | null>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const jobs = JOB_ORDER.filter((j) => jobUnlocked(s, j))
  const per = grainPerRation(s)
  const visitor = currentVisitor(s)
  const matter = currentMatter(s)
  // 点中一处：页面滚回顶上，镜头摇过去拉近；点空地或合上卡片：镜头摇回整座岛
  const pick = (spot: string | null) => {
    if (spot === place) return
    setPlace(spot)
    if (spot) {
      const [x0, y0, x1, y1] = spotRect(s, spot)
      scroller.current?.scrollTo({ top: 0, behavior: 'smooth' })
      camera.current?.focus((x0 + x1) / 200, (y0 + y1) / 200)
    } else camera.current?.home()
  }
  return (
    <>
      {/* 全景和寨中事务一起滚动；地点卡片放在滚动区外面，始终浮在屏幕底部 */}
      <div className="campscroll" ref={scroller}>
        <CampScene s={s} onPick={pick} picked={place} full={s.seized} camera={camera}>
          {/* 全景右侧的圆形悬浮按钮：来客（有人等候时亮红点）、山寨志；拉近之后多一个「全岛」回到整座岛 */}
          <div className="floats">
            {(matter || visitor) && (
              <button className="float" onClick={matter ? onDebate : onVisit} aria-label={matter ? `议大事：${matter.title}` : `来客：${visitor!.title}`}>
                <span className="orb"><Icon name="visitor" /><i className="dot" /></span>
              </button>
            )}
            {s.chronicle.length > 0 && (
              <button className="float" onClick={onChronicle} aria-label="山寨志">
                <span className="orb"><Icon name="chronicle" /></span>
              </button>
            )}
            <button className="float home" onClick={() => pick(null)} aria-label="看整座岛">
              <span className="orb"><b>全岛</b></span>
            </button>
          </div>
        </CampScene>

        {/* 寨中事务：接在地图下面，和地图一起滚动 */}
        <div className="campbody">
          <RaidAlert s={s} onOpen={onRaid} />
          {matter && (
            <button className="visitor matter" onClick={onDebate}>
              <span>{hallName(s)}<br />议大事</span>
              <b>{matter.title}</b>
              <small aria-label="去议"><Icon name="chev" /></small>
            </button>
          )}
          {visitor && (
            <button className="visitor" onClick={onVisit}>
              <span>山门外<br />有人等候</span>
              <b>{visitor.title}</b>
              <small aria-label="去看看"><Icon name="chev" /></small>
            </button>
          )}
          <Council s={s} />
          <Log s={s} lines={3} />
          <div className="row">
            <button className="big" disabled={!s.waylay && !canWaylay(s)} onClick={() => { if (!s.waylay) act(meet); onWaylay() }}>
              {s.waylay ? '山下有人过路' : '下山剪径'}
              {!s.waylay && s.waylayCd > 0 ? <small>路上清静　{clock(s.waylayCd)}</small> : s.trade > 0 ? <small>商路 {Math.round(s.trade)}　买路钱 +{(tradeRate(s) * 60).toFixed(1)}/分</small> : null}
            </button>
            {!s.seized && (
              <button className="big accent" disabled={!canAfford(s, SEIZE_COST)} onClick={() => act(seizeCamp)}>
                插旗立寨<small>{formatRes(SEIZE_COST)}</small>
              </button>
            )}
          </div>

          {s.seized && (
            <>
              <Section title="流民" right={`${s.population} / ${popCap(s)}　闲 ${idlePop(s)}`}>
                {isStarving(s) && <p className="bad note">粮草吃完了，人人有气无力，产出大减。</p>}
                {popCap(s) === 0 && <p className="dim note">没有住处，没人肯留下。</p>}
                {jobs.map((j) => (
                  <div key={j} className="item">
                    <img className="bthumb job" src={JOB_IMAGE[j] ?? buildingImage(JOBS[j].building)} alt="" />
                    <div>
                      <b>{JOBS[j].name}</b>
                      <span className="dim">每人 {jobRate(s, j)}/秒</span>
                    </div>
                    <div className="stepper">
                      <button disabled={s.jobs[j] < 1} onClick={() => act((g) => assign(g, j, -1))} aria-label="减一人"><Icon name="minus" /></button>
                      <b>{s.jobs[j]}</b>
                      <button disabled={idlePop(s) < 1} onClick={() => act((g) => assign(g, j, 1))} aria-label="加一人"><Icon name="plus" /></button>
                    </div>
                  </div>
                ))}
              </Section>

              <Estate s={s} />

              {s.buildings.kitchen > 0 && (
                <Section title="伙房" right={`${per} 粮草 → 1 干粮`}>
                  <div className="row">
                    <img className="bthumb" style={{ flex: 'none' }} src={buildingImage('kitchen')} alt="" />
                    {[1, 10].map((n) => (
                      <button key={n} disabled={s.res.grain < n * per} onClick={() => act((g) => cookRation(g, n))}>
                        做 {n} 份干粮
                      </button>
                    ))}
                  </div>
                </Section>
              )}

              <button className="wide" onClick={() => onGo('build')}>去营造<small>{buildableCount(s)} 处可建</small></button>
            </>
          )}
        </div>
      </div>

      {place && <PlaceSheet key={place} s={s} place={place} onClose={() => pick(null)} onGo={(t) => { setPlace(null); onGo(t) }} />}
    </>
  )
}

/** 营造列表里还能看到的建筑：还没建满的，和建满了还能升级的 */
const buildList = (s: GameState) => BUILDING_ORDER.filter((id) => buildingVisible(s, id) && (s.buildings[id] < BUILDINGS[id].max || upgradable(s, id)))
/** 现在就盖得起、升得起的有几处 */
const buildableCount = (s: GameState) => buildList(s).filter((id) => canBuild(s, id) || canUpgrade(s, id)).length

const CN = ['零', '一', '两', '三', '四', '五', '六', '七', '八', '九']
/** 一季的收成写成人话：1.3 → 多三成，0.8 → 少两成，0.2 → 只有两成 */
const chengs = (x: number) => (x > 1 ? `多${CN[Math.round((x - 1) * 10)]}成` : x <= 0.5 ? `只有${CN[Math.round(x * 10)]}成` : `少${CN[Math.round((1 - x) * 10)]}成`)
const SEASON_TEXT: Record<Season, string> = {
  spring: '春耕。青黄不接，逃荒的人多；路上的客商也多起来。',
  summer: '夏天雨水足，田里、湖里都有出产。',
  autumn: '秋收。田里的粮要趁这时候收足，存够了才好过冬。',
  winter: '湖面结了冰，田里没有收成。人吃得多，还要烧柴取暖；逃荒的人一拨一拨往山上来。',
}
/** 时长写成「3 小时 20 分」 */
const span = (sec: number) => {
  const m = Math.ceil(sec / 60)
  return m >= 60 ? `${Math.floor(m / 60)} 小时${m % 60 ? ` ${m % 60} 分` : ''}` : `${m} 分`
}

/** 四季与用度：这一季收成如何、每天要吃多少粮、修房要多少木材、月例要多少钱帛；秋天算一算够不够过冬 */
function Estate({ s }: { s: GameState }) {
  const cal = calendar(s.time)
  const fx = seasonFx(s)
  const next = SEASONS[(SEASONS.indexOf(cal.season) + 1) % 4]
  const shifts = [
    ...JOB_ORDER.filter((j) => fx[j] !== 1 && jobUnlocked(s, j)).map((j) => `${JOBS[j].name}${chengs(fx[j])}`),
    ...(fx.eat !== 1 ? [`人吃粮${chengs(fx.eat)}`] : []),
  ]
  const day = (n: number) => Math.round(n * DAY_SECONDS)
  // 秋天看冬天，冬天看眼下：照眼下的人手，一冬要倒亏多少粮
  const winter = cal.season === 'autumn' ? { ...s, time: s.time + cal.seasonLeft + 1 } : cal.season === 'winter' ? s : null
  const short = winter ? -rates(winter).grain : 0
  return (
    <Section title="四季与用度" right={`${monthLabel(cal)}${dayName(cal.monthDay)}`}>
      <p className="note">{SEASON_TEXT[cal.season]}{shifts.length > 0 && <span className="dim">　{shifts.join('，')}。</span>}</p>
      <div className="estate">
        <p><ResIcon id="grain" /><span>每天吃粮草 <b>{day(grainUse(s))}</b>（{s.population} 口人）</span></p>
        <p><ResIcon id="wood" /><span>修房每天木材 <b>{day(woodUse(s))}</b>{cal.season === 'winter' && s.population > 0 ? '，连烧柴在内' : ''}</span></p>
        {s.heroes.length > 0 && <p><ResIcon id="stone" /><span>好汉月例每月钱帛 <b>{Math.round(wageUse(s) * DAY_SECONDS * 30)}</b>（{s.heroes.filter((h) => !h.away).length} 位）</span></p>}
      </div>
      {winter && short > 0 && (cal.season === 'autumn'
        ? <p className={`note ${short * SEASON_DAYS * DAY_SECONDS > s.res.grain ? 'warn' : ''}`}>照眼下的人手，一冬要倒亏粮草 {Math.round(short * SEASON_DAYS * DAY_SECONDS)}，眼下存着 {Math.floor(s.res.grain)}。离入冬还有 {span(cal.seasonLeft)}。</p>
        : <p className="note warn">冬天粮草每天倒亏 {day(short)}，存粮{s.res.grain > 0 ? `还撑得 ${span(s.res.grain / short)}` : '已经见底'}。离开春还有 {span(cal.seasonLeft)}。</p>)}
      {(!winter || short <= 0) && <p className="dim note">离{SEASON_NAME[next]}天还有 {span(cal.seasonLeft)}。</p>}
      <p className="dim note">民心 {Math.round(s.goodwill)} · {goodwillWord(s.goodwill)}。收留逃难的、放过穷人就涨；抢穷人、叫人挨饿、官兵上了山就落。民心高，流民来得勤，官兵来时有人报信。</p>
    </Section>
  )
}

// ---------- 建设 ----------

/** 「经营」页顶上的两块签：建筑和军械 */
type BuildSection = 'build' | 'forge'

function BuildTab({ s, start }: { s: GameState; start: BuildSection }) {
  const [section, setSection] = useState<BuildSection>(start)
  const list = buildList(s)
  return (
    <div className="u3-build">
      <Chips<BuildSection> items={[['build', '建筑'], ['forge', '军械']]} value={section} onChange={setSection} />
      {section === 'build' ? (
        <>
          {list.length === 0 && <p className="dim note">眼下没有能营造的地方。</p>}
          {list.map((id) => <BuildRow key={id} s={s} id={id} />)}
        </>
      ) : s.buildings.forge > 0 ? <ForgeList s={s} /> : <p className="dim note">还没有铁匠铺。盖起铁匠铺，才能打造兵甲。</p>}
    </div>
  )
}

/** 每人每秒的产出，算上各处建筑的加成 */
function jobRate(s: GameState, j: JobId): string {
  const p: Res = {}
  for (const [k, v] of Object.entries(JOBS[j].produces)) p[k as keyof Res] = Math.round((v ?? 0) * jobBoost(s, j) * 1000) / 1000
  return formatRes(p)
}

/** 花费：一枚枚资源小图标加数目；不够的那项标红 */
function Cost({ s, cost }: { s: GameState; cost: Res }) {
  return (
    <span className="cost">
      {(Object.keys(cost) as (keyof Res)[]).filter((k) => (cost[k] ?? 0) > 0).map((k) => (
        <i key={k} className={s.res[k] < cost[k]! ? 'bad' : ''} aria-label={RES_NAME[k]}><ResIcon id={k} />{cost[k]}</i>
      ))}
    </span>
  )
}

/** 营造卡（照效果图第二屏）：左边大幅建筑画，名字带「几座」签，两行说明，缺的好汉和花费，右边一块令牌：盖得起是朱漆的，盖不起是没上漆的旧木头 */
function BuildRow({ s, id }: { s: GameState; id: BuildingId }) {
  const def = BUILDINGS[id]
  const built = s.buildings[id]
  // 该盖的都盖齐了：这张卡改成升级
  const up = built >= def.max && upgradable(s, id)
  const lv = level(s, id)
  const need = specNeed(s, id)
  const ready = up || specReady(s, id)
  return (
    <div className={`u3-bcard${ready ? '' : ' locked'}`}>
      <img className={built > 0 ? '' : 'plan'} src={buildingImage(id)} alt="" draggable={false} />
      <div className="body">
        <b>{up ? def.name : nextBuildingName(s, id)}{def.max > 1 && <i className="lv">{built}/{def.max}</i>}{lv > 1 && <i className="lv">{lv} 级</i>}</b>
        <p>{up ? `升到 ${lv + 1} 级：${UPGRADES[id]!.desc}。` : def.desc}</p>
        {!ready && def.spec && (
          <p className="need">需{need > 1 ? ` ${need} 位` : ''}专精「{SPECS[def.spec].name}」的好汉，如{specMasters(def.spec)}</p>
        )}
        <Cost s={s} cost={up ? upgradeCost(s, id)! : buildingCost(s, id)} />
      </div>
      {up ? (
        <button className="u3-raise" disabled={!canUpgrade(s, id)} onClick={() => act((g) => upgrade(g, id))} aria-label={`${def.name}升到 ${lv + 1} 级`}>
          <span>升级</span>
        </button>
      ) : (
        <button className="u3-raise" disabled={!canBuild(s, id)} onClick={() => act((g) => build(g, id))} aria-label={`建造${def.name}`}>
          <span>{built > 0 ? '扩建' : '建造'}</span>
        </button>
      )}
    </div>
  )
}

// ---------- 好汉 ----------

/** 无名好汉按职业用的半身像（Codex 画的 cls-*） */
const CLASS_PORTRAIT: Record<string, string> = Object.fromEntries(
  Object.entries(import.meta.glob<string>('./assets/cls-*.webp', { eager: true, import: 'default' })).map(([k, v]) => [k.slice(k.lastIndexOf('cls-') + 4, -5), v]),
)

/** 好汉页：三列画像卡；点一张，它像翻牌一样从原处翻开、放大成一张浮在全屏上的大卡，点空处翻回去 */
function HeroesTab({ s }: { s: GameState }) {
  const [open, setOpen] = useState<{ id: number; from: DOMRect } | null>(null)
  if (s.heroes.length === 0) return <p className="dim note">聚义厅里还没有好汉。</p>
  const h = open && s.heroes.find((x) => x.id === open.id)
  const bonds = activeBonds(party(s))
  return (
    <>
      {bonds.length > 0 && (
        <p className="bondline">
          <b>羁绊</b>
          {bonds.map((b) => <span key={b.id}>{b.name}<small>{bondText(b)}</small></span>)}
        </p>
      )}
      <div className="herogrid u3-heroes">
        {s.heroes.map((x) => (
          <button
            key={x.id} data-hero={x.id} className={`herotile${x.id === open?.id ? ' lifted' : ''}`}
            onClick={(e) => { askTiltPermission(); setOpen({ id: x.id, from: e.currentTarget.getBoundingClientRect() }) }}
          >
            <HeroTileFace s={s} h={x} />
          </button>
        ))}
      </div>
      {h && open && createPortal(
        <HeroBig key={h.id} s={s} h={h} from={open.from} onClosed={() => setOpen(null)} />,
        document.querySelector('.app') ?? document.body,
      )}
    </>
  )
}

/** 小卡的牌面：画像、名字、外号（大卡翻过来的背面也用它） */
function HeroTileFace({ s, h }: { s: GameState; h: Hero }) {
  const d = heroDef(h)
  return (
    <>
      <Face id={d?.id ?? h.cls} />
      <span className="nm">{h.name}<small>{d?.nick ?? '江湖好汉'}</small></span>
      {h.inParty && <i className="seal">出战</i>}
      {isAway(s, h) && <i className="seal away">下山</i>}
      {h.loyalty < LOYALTY.uneasy && <i className="seal sore">{mood(h)}</i>}
      {canBreakthrough(s, h) && <i className="seal up">可升座</i>}
    </>
  )
}

/** 好汉头像：从全身立绘上截出头肩；没画立绘的用职业立绘 */
function Face({ id }: { id: string }) {
  const src = HERO_PORTRAIT[id] ?? CLASS_PORTRAIT[id] ?? CLASS_PORTRAIT[HEROES.find((d) => d.id === id)?.cls ?? '']
  return <span className={`face${src ? '' : ' blank'}`} style={src ? { backgroundImage: `url(${src})`, ...(HERO_POSTER[id] && { '--art-x': HERO_POSTER[id] }) } as React.CSSProperties : undefined} />
}

/** 从 a 框翻到 b 框要用的变换：以中心为原点平移、缩放，再绕竖轴转半圈 */
const flipFrom = (a: DOMRect, b: DOMRect) =>
  `perspective(1400px) translate(${a.left + a.width / 2 - (b.left + b.width / 2)}px, ${a.top + a.height / 2 - (b.top + b.height / 2)}px) scale(${a.width / b.width}, ${a.height / b.height}) rotateY(180deg)`
const FLIP_DONE = 'perspective(1400px) translate(0px, 0px) scale(1, 1) rotateY(0deg)'

/** 展开的大卡（模态）：画上只有名字、外号。背面是小卡的牌面，翻开时先看到它。
    卡下沿挂着兵甲木牌和出战令牌，再下面一张宣纸条写属性和能力，然后是人心、名位、本事几条木匾 */
function HeroBig({ s, h, from, onClosed }: { s: GameState; h: Hero; from: DOMRect; onClosed: () => void }) {
  const bg = useRef<HTMLDivElement>(null)
  const card = useRef<HTMLDivElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const closing = useRef(false)
  /** 展开的那张单子：挑兵器、挑衣甲，出战满了挑谁换下，或者升座 */
  const [picking, setPicking] = useState<Picking>(null)
  useTilt(stage)
  useLayoutEffect(() => {
    const el = card.current
    if (!el) return
    const opts = { duration: 420, easing: 'cubic-bezier(0.25, 0.85, 0.3, 1)' }
    el.animate([{ transform: flipFrom(from, el.getBoundingClientRect()) }, { transform: FLIP_DONE }], opts)
    bg.current?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300 })
  }, [from])
  const close = () => {
    const el = card.current
    if (!el || closing.current) return
    closing.current = true
    const tile = document.querySelector(`[data-hero="${h.id}"]`)?.getBoundingClientRect() ?? from
    const opts = { duration: 340, easing: 'cubic-bezier(0.5, 0, 0.75, 0.6)', fill: 'forwards' as const }
    bg.current?.animate([{ opacity: 1 }, { opacity: 0 }], opts)
    el.animate([{ transform: FLIP_DONE }, { transform: flipFrom(tile, el.getBoundingClientRect()) }], opts).onfinish = onClosed
  }
  const d = heroDef(h)
  const art = d ? HERO_PORTRAIT[d.id] : CLASS_PORTRAIT[h.cls]
  const poster = !!d && d.id in HERO_POSTER
  const layers = heroLayers(d ? d.id : `cls-${h.cls}`)
  return (
    <div ref={bg} className={`herobig-bg${poster ? ' poster' : ''}`} onClick={() => (picking ? setPicking(null) : close())}>
      <div ref={card} className="hb-card" role="dialog" aria-modal="true" aria-label={h.name}>
        {/* 三层景深：底图（抹掉人物）在最后，文字牌居中，抠出的人物压在最上面挡住字；晃手机时各层错开 */}
        <div ref={stage} className={`herobig${art ? '' : ' blank'}`}>
          {art && <i className="hb-layer hb-plate" style={{ backgroundImage: `url(${layers?.bg ?? art})` }} />}
          <span className="hb-mid">
            {!poster && (
              <span className="hb-tl">
                <span className="hb-nick">{d ? d.nick : '江湖好汉'}</span>
                <b className="hb-name">{h.name}</b>
              </span>
            )}
          </span>
          {layers && <i className="hb-layer hb-fig" style={{ backgroundImage: `url(${layers.fig})` }} />}
        </div>
        <div className="hb-back u3-heroes"><span className="herotile"><HeroTileFace s={s} h={h} /></span></div>
      </div>
      <HeroActs s={s} h={h} picking={picking} setPicking={setPicking} />
    </div>
  )
}

type Picking = Slot | 'swap' | 'rank' | 'lore' | null
const SLOTS: Slot[] = ['weapon', 'armor', 'relic']
const SLOT_NAME: Record<Slot, string> = { weapon: '兵器', armor: '衣甲', relic: '随身' }

/** 大卡下沿：兵器、衣甲、随身三块木牌（点开挑库里的兵甲和宝物），一块令牌（朱漆是出战，旧木是歇着） */
function HeroActs({ s, h, picking, setPicking }: { s: GameState; h: Hero; picking: Picking; setPicking: (p: Picking) => void }) {
  const team = party(s)
  const full = team.length >= BALANCE.partySize
  const inStock = (slot: Slot) => [...RELIC_ORDER, ...ITEM_ORDER].filter((id) => ITEMS[id].slot === slot && (s.items[id] ?? 0) > 0)
  const wear = (slot: Slot, id: string | null) => {
    if (act((g) => equip(g, h.id, slot, id))) { sfx.forge(); haptic.thud() }
    setPicking(null)
  }
  const away = isAway(s, h)
  const duty = () => {
    if (away) return
    if (!h.inParty && full) return setPicking(picking === 'swap' ? null : 'swap')
    act((g) => toggleParty(g, h.id))
    setPicking(null)
  }
  const slot = SLOTS.find((x) => x === picking) ?? null
  const worn = slot ? h[slot] : undefined
  const stock = slot ? inStock(slot).filter((id) => id !== worn) : []
  const capped = h.level >= levelCap(h)
  const trait = heroTrait(h)
  const skill = CLASSES[h.cls].skill
  const bonds = heroBonds(h)
  const bondsOn = activeBonds(team).filter((b) => bonds.includes(b)).length
  const d = heroDef(h)
  const attrs = heroAttrs(h)
  const stats: [IconName, string, number][] = [
    ['blade', '力量', attrs.str], ['feather', '敏捷', attrs.agi], ['chronicle', '智力', attrs.int], ['gate', '声望', heroFame(h)],
  ]
  return (
    <div className="hb-acts" onClick={(e) => e.stopPropagation()}>
      {picking === 'rank' && <RankCard s={s} h={h} onDone={() => setPicking(null)} />}
      {picking === 'lore' && <LoreCard s={s} h={h} />}
      {(slot || picking === 'swap') && (
        <div className="hb-pick">
          <h3>{!slot ? `出战的 ${BALANCE.partySize} 人满了，换下谁？` : `挑一件${SLOT_NAME[slot]}`}</h3>
          <div className="list">
            {!slot ? team.map((x) => (
              <button key={x.id} onClick={() => { act((g) => swapParty(g, h.id, x.id)); setPicking(null) }}>
                <Face id={heroDef(x)?.id ?? x.cls} /><b>{x.name}</b><em>换下</em>
              </button>
            )) : (
              <>
                {worn && (
                  <button onClick={() => wear(slot, null)}>
                    <img src={ITEM_IMAGE[worn]} alt="" draggable={false} /><b>{ITEMS[worn].name}<ItemNote h={h} id={worn} /></b><em>卸下</em>
                  </button>
                )}
                {stock.map((id) => (
                  <button key={id} disabled={!canEquip(h, id)} onClick={() => wear(slot, id)}>
                    <img src={ITEM_IMAGE[id]} alt="" draggable={false} />
                    <b>{ITEMS[id].name}{s.items[id] > 1 && ` ×${s.items[id]}`}<ItemNote h={h} id={id} /></b>
                    <em>{canEquip(h, id) ? (worn ? '换上' : '佩上') : `需${REALMS[ITEMS[id].realm!]}`}</em>
                  </button>
                ))}
                {stock.length === 0 && <p>{slot === 'relic' ? `库里没有${worn ? '别的' : ''}坐骑、符牌。这些东西打造不出来，下山打头目、开箱子、碰奇遇才得得到。` : `库里没有${worn ? '别的' : ''}${SLOT_NAME[slot]}，到「经营」的军械里打造。`}</p>}
              </>
            )}
          </div>
        </div>
      )}
      <div className="row">
        {SLOTS.map((slot) => {
          const id = h[slot]
          return (
            <button key={slot} className={`hb-gear${picking === slot ? ' on' : ''}`} onClick={() => setPicking(picking === slot ? null : slot)} aria-label={`${SLOT_NAME[slot]}：${id ? ITEMS[id].name : '空着'}`}>
              {id ? <img src={ITEM_IMAGE[id]} alt="" draggable={false} /> : <i className="none">{SLOT_NAME[slot]}</i>}
              <b className={id && ITEMS[id].name.length > 4 ? 'long' : ''}>{id ? ITEMS[id].name : '空着'}</b>
              {!id && inStock(slot).some((x) => canEquip(h, x)) && <i className="seal">可佩</i>}
            </button>
          )
        })}
        <button className={`u3-raise${h.inParty ? '' : ' rest'}`} onClick={duty} disabled={away} aria-pressed={h.inParty} aria-label={away ? '人不在山上' : h.inParty ? '正在出战，点一下歇着' : '正歇着，点一下出战'}>
          <span>{away ? '下山' : h.inParty ? '出战' : '歇着'}</span>
        </button>
      </div>
      {/* 宣纸条：四项属性；名册上的好汉再加一行星号、专精和职司（无名好汉的技能在下面本事木匾里） */}
      <div className="hb-info">
        <p className="hb-stats">
          {stats.map(([icon, name, v]) => <span key={name}><Icon name={icon} />{name}<b>{v}</b></span>)}
        </p>
        {d && <p className="hb-post"><i className="hb-star">{d.star}</i><b>{SPECS[d.spec].name}</b><span>{SPECS[d.spec].post}</span></p>}
      </div>
      <button className={`hb-rank hb-heart${h.loyalty < LOYALTY.uneasy ? " low" : ""}`} disabled={!canGift(s, h)} onClick={() => { if (act((g) => gift(g, h.id))) haptic.thud() }} aria-label={`人心 ${Math.round(h.loyalty)}，${mood(h)}。赏赐一回 ${formatRes(giftCost(h))}`}>
        <b>人心</b>
        <span>{Math.round(h.loyalty)} · {mood(h)}</span>
        <i className="bar"><i style={{ width: `${h.loyalty}%` }} /></i>
        <em>{h.loyalty >= 100 ? '死心塌地' : `赏赐 ${formatRes(giftCost(h))}`}</em>
      </button>
      <button className={`hb-rank${picking === 'rank' ? ' on' : ''}`} onClick={() => setPicking(picking === 'rank' ? null : 'rank')}>
        <b>{REALMS[h.realm]}</b>
        <span>{h.level} 级</span>
        <i className="bar exp"><i style={{ width: `${Math.min(100, (h.exp / expNeed(h.level)) * 100)}%` }} /></i>
        <em>{!breakthroughCost(h) ? (capped ? '到顶了' : '') : canBreakthrough(s, h) ? '可升座' : capped ? '待升座' : '升座'}</em>
      </button>
      {/* 本事木匾：绝技（无名好汉是职业技能）和一句说明；点开看技能、绝技、羁绊 */}
      <button className={`hb-rank hb-art${picking === 'lore' ? ' on' : ''}`} onClick={() => setPicking(picking === 'lore' ? null : 'lore')}>
        <b>{trait ? trait.name : skill.name}</b>
        <span className="desc">{trait ? traitDesc(trait) : skill.desc}</span>
        <em>{bonds.length ? `羁绊 ${bondsOn}/${bonds.length}` : '本事'}</em>
      </button>
      <p className="hint">出战 {team.length} / {BALANCE.partySize}　点令牌{h.inParty ? '歇着' : '出战'}　月例每月钱帛 {wage(h)}</p>
    </div>
  )
}

/** 本事的单子：职业技能、绝技，和这位好汉名下的羁绊（凑齐了没有、名单里谁在出战、谁还没上山） */
function LoreCard({ s, h }: { s: GameState; h: Hero }) {
  const skill = CLASSES[h.cls].skill
  const trait = heroTrait(h)
  const on = activeBonds(party(s))
  const bonds = heroBonds(h)
  return (
    <div className="hb-pick hb-lore">
      <h3>本事</h3>
      <dl>
        <dt>技能<b>{skill.name}</b></dt>
        <dd>{skill.desc}每 {skill.cooldown} 次出手用一回。</dd>
        <dt>绝技{trait && <b>{trait.name}</b>}</dt>
        <dd>{trait ? traitDesc(trait) : '无名好汉没有绝技。名册上的好汉各有一手。'}</dd>
        {gearTraits(h).length > 0 && <dt>宝物</dt>}
        {gearTraits(h).map((t) => <dd key={t.name}><b>{t.name}</b>{itemTraitDesc(t)}</dd>)}
      </dl>
      {bonds.map((b) => (
        <div key={b.id} className={`bond${on.includes(b) ? ' on' : ''}`}>
          <h4>{b.name}<em>{on.includes(b) ? '已凑齐' : `要 ${b.need} 位一同出战`}</em></h4>
          <p className="who">
            {b.heroes.map((id) => {
              const mate = s.heroes.find((x) => x.who === id)
              return <span key={id} className={mate ? (mate.inParty ? 'in' : '') : 'away'}>{HEROES.find((d) => d.id === id)?.name}</span>
            })}
          </p>
          <p>{bondText(b)}。{b.desc}</p>
        </div>
      ))}
      {bonds.length > 0 && <p className="legend">红字正在出战，淡字还没上山。</p>}
    </div>
  )
}

/** 升座的单子：坐上下一把交椅有什么好处、要花什么、还差什么 */
function RankCard({ s, h, onDone }: { s: GameState; h: Hero; onDone: () => void }) {
  const cost = breakthroughCost(h)
  if (!cost) return <div className="hb-pick"><h3>{REALMS[h.realm]}</h3><p>已经是聚义厅里最高的交椅，最多升到 {levelCap(h)} 级。</p></div>
  const next: Hero = { ...h, realm: h.realm + 1 }
  const [a, b] = [heroStats(h), heroStats(next)]
  const gear = ITEM_ORDER.filter((id) => ITEMS[id].realm === next.realm).map((id) => ITEMS[id].name)
  const rows: [string, number, number][] = [['等级上限', levelCap(h), levelCap(next)], ['生命', a.hp, b.hp], ['攻击', a.atk, b.atk], ['防御', a.def, b.def]]
  return (
    <div className="hb-pick">
      <h3>升座：{REALMS[h.realm]} → {REALMS[next.realm]}</h3>
      <div className="gain">
        {rows.map(([name, x, y]) => <span key={name}>{name}<b>{x} → {y}</b></span>)}
      </div>
      {gear.length > 0 && <p>坐上{REALMS[next.realm]}的交椅，就能用{gear.join('、')}。</p>}
      {h.level < levelCap(h) && <p className="bad">要先升到 {levelCap(h)} 级，现在 {h.level} 级。下山厮杀长经验。</p>}
      <Cost s={s} cost={cost} />
      <button className="u3-go" disabled={!canBreakthrough(s, h)} onClick={() => { if (act((g) => breakthrough(g, h.id))) { sfx.gong(); haptic.thud(); onDone() } }}>升座</button>
    </div>
  )
}

// ---------- 打造 ----------

/** 军械：铁匠铺能打的兵甲（「经营」页的军械签） */
function ForgeList({ s }: { s: GameState }) {
  return (
    <>
      {ITEM_ORDER.map((id) => {
        const it = ITEMS[id]
        const stock = s.items[id] ?? 0
        const lack = it.spec && !itemSpecReady(s, id)
        return (
          <div key={id} className={`u3-bcard item-card${lack ? ' locked' : ''}`}>
            {ITEM_IMAGE[id] ? <img src={ITEM_IMAGE[id]} alt="" draggable={false} /> : <span className="noimg" />}
            <div className="body">
              <b>{it.name}{stock > 0 && <i className="lv">库存 {stock}</i>}</b>
              <p>{statLine(it.bonus)}{it.realm ? `　需${REALMS[it.realm]}` : ''}</p>
              {lack && <p className="need">要有专精「{SPECS[it.spec!].name}」的好汉才会打，如{specMasters(it.spec!)}</p>}
              <Cost s={s} cost={itemCost(s, id)} />
            </div>
            <button className="u3-raise" disabled={!canForge(s, id)} onClick={() => act((g) => forge(g, id))} aria-label={`打造${it.name}`}>
              <span>打造</span>
            </button>
          </div>
        )
      })}
      <p className="dim note">战功只能下山厮杀挣得。打好的兵甲到「好汉」里穿戴。</p>
    </>
  )
}

// ---------- 出征准备 ----------

const CN_NUM = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十']

/** 路线站点圆钮里放哪个图标（都是这一轮新画的）；奇遇写一个问号 */
/** 路线图上六处去处的位置：横向中心、底边、宽度，都是占画面的百分比。照每张画里那条小路摆在路边，从起程到头目 */
const ROUTE_STOPS: Record<string, [number, number, number][]> = {
  backhill: [[33, 92, 19], [46, 79, 20], [36, 64, 14], [62, 62, 20], [58, 47, 17], [48, 37, 44]],
  valley: [[53, 95, 19], [27, 82, 20], [33, 60, 18], [18, 71, 14], [47, 49, 19], [60, 38, 46]],
  altar: [[49, 95, 19], [26, 81, 20], [62, 58, 18], [36, 46, 14], [62, 39, 19], [58, 22, 46]],
}

/** 这一章地图里实际有什么：一路上的敌人、宝箱、奇遇、村落，最后是头目。只摆地图里真有的 */
function routeKinds(id: string): TileKind[] {
  const m = MAPS[id]
  const cells = m.grid.join('')
  const has = (ch: string) => cells.includes(ch)
  const foes = Object.keys(m.legend).some((ch) => ch !== m.boss && has(ch))
  const out: TileKind[] = ['gate']
  if (foes) out.push('foe')
  if (has('e')) out.push('event')
  if (has('c')) out.push('chest')
  if (has('h')) out.push('spring')
  if (foes && out.length < 5) out.push('foe')
  out.push('boss')
  return out.slice(0, 6)
}

/** 去处挂的小木匾：敌人和头目写这一章里真有的名字 */
function stopName(id: string, kind: TileKind, nth: number): string {
  const m = MAPS[id]
  if (kind === 'boss') return MONSTERS[m.legend[m.boss][0]].name
  if (kind === 'foe') {
    const foes = Object.keys(m.legend).filter((ch) => ch !== m.boss)
    return MONSTERS[m.legend[foes[nth % foes.length]][0]].name
  }
  return ({ gate: '起程', chest: '财物', spring: '村落', event: '奇遇' } as Partial<Record<TileKind, string>>)[kind] ?? ''
}

function GateTab({ s }: { s: GameState }) {
  const maxRation = Math.min(BALANCE.maxRation, Math.floor(s.res.ration))
  const [ration, setRation] = useState(maxRation)
  const r = Math.min(ration, maxRation)
  // 默认停在最后一个已解锁的去处
  const [pick, setPick] = useState(() => [...MAP_ORDER].reverse().find((id) => mapUnlocked(s, id)) ?? MAP_ORDER[0])
  const m = MAPS[pick]
  const open = mapUnlocked(s, pick)
  const n = MAP_ORDER.indexOf(pick)
  const kinds = routeKinds(pick)
  /** 点开看的那件宝物 */
  const [gem, setGem] = useState<string | null>(null)
  return (
    <div className="u3-gate">
      <div className="chapters">
        <div className="chlist">
          {MAP_ORDER.map((id, i) => {
            const ok = mapUnlocked(s, id)
            return (
              <button key={id} className={`ch${id === pick ? ' on' : ''}${ok ? '' : ' locked'}`} onClick={() => setPick(id)}>
                <small>第{CN_NUM[i]}章</small>
                <b>{ok ? MAPS[id].name : '？？？'}</b>
                {!ok && <Icon name="lock" className="lk" />}
                {s.mapsCleared[id] && <i className="seal">已通</i>}
              </button>
            )
          })}
        </div>
        {/* 一幅挂轴：水墨山水里一条小路，路边摆着一处处去处 */}
        <div className={`route${open ? '' : ' locked'}`}>
          <div className="paint">
            <div className="land" style={{ backgroundImage: `url(${ROUTE_IMAGE[pick]})` }}>
              {open && kinds.map((k, i) => {
                const [x, y, w] = ROUTE_STOPS[pick][i === kinds.length - 1 ? 5 : i]
                return (
                  <span key={i} className={`stop s-${k}`} style={{ left: `${x}%`, bottom: `${100 - y}%`, width: `${w}%` }}>
                    <img src={ROUTE_SPRITE[k === 'boss' ? `boss-${pick}` : k]} alt="" draggable={false} />
                    <em>{stopName(pick, k, kinds.slice(0, i).filter((x) => x === 'foe').length)}</em>
                  </span>
                )
              })}
            </div>
          </div>
          {!open && <b className="fog">前路未明</b>}
        </div>
      </div>
      <div className="brief">
        <h3>第{CN_NUM[n]}章 · {open ? m.name : '？？？'}{s.mapsCleared[pick] && <em>已通</em>}</h3>
        <p>{open ? m.desc : mapLocked(s, pick)}</p>
        {open && !s.mapsCleared[pick] && (s.marches[pick] ?? 0) > 0 && keyMissing(s, pick) && <p className="bad note">{keyMissing(s, pick)!.hint}</p>}
        <div className="kv">
          <span>出战</span><b className={party(s).length ? '' : 'bad'}>{party(s).length} 人</b>
          {activeBonds(party(s)).length > 0 && <><span>羁绊</span><b>{activeBonds(party(s)).map((b) => b.name).join('、')}</b></>}
          <span>干粮</span><b>携带 {r} / 库存 {Math.floor(s.res.ration)}</b>
        </div>
        {open && (
          <div className="gems">
            <span>宝物<small>{m.treasure.filter((id) => ownsRelic(s, id)).length} / {m.treasure.length}</small></span>
            {m.treasure.map((id) => {
              const got = ownsRelic(s, id)
              return (
                <button key={id} className={got ? '' : 'unknown'} disabled={!got} onClick={() => setGem(id)} aria-label={got ? ITEMS[id].name : '还没得到的宝物'}>
                  <img src={ITEM_IMAGE[id]} alt="" draggable={false} />
                </button>
              )
            })}
          </div>
        )}
        {gem && createPortal(<RelicCard id={gem} mapId={pick} onClose={() => setGem(null)} />, document.querySelector('.app') ?? document.body)}
        <input
          type="range" min={0} max={Math.max(maxRation, 1)} value={r} disabled={maxRation === 0}
          style={{ ['--fill' as string]: `${(r / Math.max(maxRation, 1)) * 100}%` }}
          onChange={(e) => { setRation(+e.target.value); haptic.tap() }}
        />
        <p className="dim note">每走一步吃一份，吃完了每一步都掉血。</p>
        {party(s).length === 0 && <p className="bad note">还没有出战的好汉，先去「好汉」里点将。</p>}
        <button className="u3-go" disabled={!canStart(s, pick, r)} onClick={() => act((g) => startExpedition(g, pick, r))}>
          出征<small>消耗 干粮 {r}</small>
        </button>
      </div>
    </div>
  )
}

// ---------- 出征 ----------

const TILE_KIND: Record<string, TileKind> = { c: 'chest', h: 'spring', e: 'event' }
const AHEAD: [number, number, string][] = [[0, -1, '北'], [1, 0, '东'], [0, 1, '南'], [-1, 0, '西']]

/** 有几成把握，说成人话 */
function oddsWord(p: number): [string, string] {
  if (p >= 0.95) return ['十拿九稳', 'good']
  if (p >= 0.7) return ['七八成把握', 'good']
  if (p >= 0.45) return ['五五开', 'warn']
  if (p >= 0.2) return ['凶多吉少', 'bad']
  return ['有去无回', 'bad']
}

/** 一格里的敌人写成一行：同名的并在一起，后排、头目各标一笔 */
function foeLine(foes: { name: string; back: boolean; boss: boolean }[]) {
  const groups: { name: string; back: boolean; boss: boolean; n: number }[] = []
  for (const f of foes) {
    const g = groups.find((x) => x.name === f.name && x.back === f.back)
    if (g) g.n++
    else groups.push({ ...f, n: 1 })
  }
  return groups.map((g) => (
    <span key={`${g.name}${g.back}`} className={g.boss ? 'boss' : ''}>
      {g.name}{g.n > 1 && ` ×${g.n}`}{g.back && <small>后排</small>}
    </span>
  ))
}

/** 行军图：一张宣纸，探到的地方画出山石树木，走得通的格子连成黄土小道，没探到的地方是雾 */
function MarchMap({ s, onStep }: { s: GameState; onStep: (dx: number, dy: number) => void }) {
  const e = s.expedition!
  const map = MAPS[e.mapId]
  const [w, h] = [map.grid[0].length, map.grid.length]
  const cells = map.grid.flatMap((row, y) => [...row].map((_, x) => ({ ch: cellAt(e, x, y), x, y, k: key(x, y) })))
  const seen = cells.filter((c) => e.seen[c.k])
  const open = new Set(seen.filter((c) => c.ch !== '#').map((c) => c.k))
  // 相邻两个走得通的格子之间连一笔；孤零零的一格点一个点
  const road = seen.filter((c) => c.ch !== '#').map(({ x, y }) =>
    `M${x + 0.5} ${y + 0.5}h0.001` + (open.has(key(x + 1, y)) ? `M${x + 0.5} ${y + 0.5}h1` : '') + (open.has(key(x, y + 1)) ? `M${x + 0.5} ${y + 0.5}v1` : '')).join('')
  const fog = cells.filter((c) => !e.seen[c.k]).map(({ x, y }) => `<rect x='${x - 0.05}' y='${y - 0.05}' width='1.1' height='1.1'/>`).join('')
  const mask = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${w} ${h}' preserveAspectRatio='none'><filter id='b' x='-10%' y='-10%' width='120%' height='120%'><feGaussianBlur stdDeviation='0.16'/></filter><g filter='url(#b)'>${fog}</g></svg>`)}")`
  const lead = party(s).find((x) => x.hp > 0) ?? party(s)[0]
  const at = (x: number, y: number) => ({ left: `${((x + 0.5) / w) * 100}%`, top: `${((y + 1) / h) * 100}%`, width: `${100 / w}%`, zIndex: 2 + y })
  return (
    <div className="march">
      <div className="map" style={{ aspectRatio: `${w} / ${h}` }}>
        <svg className="road" viewBox={`0 0 ${w} ${h}`} aria-hidden>
          <filter id="road-rough" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="2" seed="4" /><feDisplacementMap in="SourceGraphic" scale="0.16" /></filter>
          <g filter="url(#road-rough)"><path className="edge" d={road} /><path d={road} /></g>
        </svg>
        {seen.map(({ ch, x, y, k }) => {
          if (ch === '#') return <img key={k} className="wall" src={wallSprite(map.id, x, y)} style={at(x, y)} alt="" draggable={false} />
          const cleared = e.cleared[k]
          const foe = map.legend[ch] && !cleared
          const kind: TileKind | null = foe ? (ch === map.boss ? 'boss' : 'foe') : ch === 'S' ? 'gate' : cleared ? null : TILE_KIND[ch] ?? null
          return kind && <img key={k} className={`mark m-${kind}`} src={ROUTE_SPRITE[kind === 'boss' ? `boss-${map.id}` : kind]} style={at(x, y)} alt="" draggable={false} />
        })}
        <i className="haze" style={{ backgroundImage: `linear-gradient(#c9b68ecc, #b9a57acc), url(${MAP_IMAGE[map.id]})`, maskImage: mask, WebkitMaskImage: mask }} />
        {([[0, -1], [1, 0], [0, 1], [-1, 0]] as const).filter(([dx, dy]) => (map.grid[e.y + dy]?.[e.x + dx] ?? '#') !== '#').map(([dx, dy]) => (
          <i key={`${dx},${dy}`} className="step" style={at(e.x + dx, e.y + dy)} onClick={() => onStep(dx, dy)} />
        ))}
        <span className="me" style={at(e.x, e.y)}><Face id={heroDef(lead)?.id ?? lead.cls} /></span>
      </div>
    </div>
  )
}

function ExpeditionView({ s, onBattle, locked, onRaid }: { s: GameState; onBattle: (b: BattleView) => void; locked: boolean; onRaid: () => void }) {
  const e = s.expedition!
  const map = MAPS[e.mapId]
  const team = party(s)
  const [found, setFound] = useState<{ kind: 'chest' | 'spring'; text: string } | null>(null)
  const road = currentRoad(s)
  /** 奇遇拿定主意之后的结局 */
  const [told, setTold] = useState<(RoadResult & { art: string }) | null>(null)
  /** 刚得的宝物，等仗打完、话说完再亮出来 */
  const [gem, setGem] = useState<string | null>(null)

  const go = (dx: number, dy: number) => {
    if (locked || road || told || gem) return
    const r = act((g) => move(g, dx, dy))
    setFound(r.kind === 'chest' || r.kind === 'spring' ? { kind: r.kind, text: r.text ?? '' } : null)
    if (r.kind === 'chest') { sfx.forge(); haptic.thud() }
    if (r.kind === 'event') haptic.tap()
    if (r.relic) setGem(r.relic)
    if (r.battle) onBattle({ result: r.battle, mapId: map.id, after: r.wiped ? '全军覆没。战利品尽失。' : r.text })
  }

  const decide = (i: number) => {
    const art = `road:${road!.id}`
    const r = act((g) => chooseRoad(g, i))
    if (!r) return
    if (r.relic) setGem(r.relic)
    // 打起来了：由头在回放里说，得失写在打完的那一句里
    if (r.battle) onBattle({ result: r.battle, mapId: map.id, after: r.wiped ? '全军覆没。战利品尽失。' : `${r.after ?? ''}${r.gains ? `另外，${r.gains}。` : ''}` })
    else setTold({ ...r, art })
  }

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      const d: Record<string, [number, number]> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }
      if (d[ev.key]) {
        ev.preventDefault()
        go(...d[ev.key])
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  // 紧挨着的敌人先掂量一下：是谁、站前排还是后排；有探子房再报几成把握
  const hpKey = team.map((h) => h.hp).join(',')
  const known = s.buildings.scouts > 0
  const ahead = useMemo(
    () => AHEAD.flatMap(([dx, dy, dir]) => {
      const sc = scout(s, e.x + dx, e.y + dy, known ? 24 : 0)
      return sc ? [{ dir, sc }] : []
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [e.mapId, e.x, e.y, e.steps, hpKey, known],
  )

  return (
    <>
      <header className="exphead" style={{ backgroundImage: `linear-gradient(#0a0e18b0, #0a0e18f0), url(${MAP_IMAGE[map.id]})` }}>
        <h1><i className="cloud l" />探索 · {map.name}<i className="cloud r" /></h1>
        <div className="expinfo">
          <span><ResIcon id="ration" />干粮 <b className={e.ration === 0 ? 'bad' : ''}>{e.ration}</b></span>
          <span><Icon name="chest" />行囊 <b>{[formatRes(e.loot), ...(e.relics ?? []).map((id) => ITEMS[id].name)].filter(Boolean).join('、') || '空'}</b></span>
        </div>
      </header>
      <main className="scroll">
        <RaidAlert s={s} onOpen={onRaid} />
        <MarchMap s={s} onStep={go} />

        {ahead.length > 0 && (
          <div className="scoutbox">
            {ahead.map(({ dir, sc }) => {
              const [word, cls] = oddsWord(sc.odds)
              return (
                <p key={dir}>
                  <b>{dir}面</b>
                  <span className="foes">{foeLine(sc.foes)}</span>
                  <em className={known ? cls : 'dim'}>{known ? word : '虚实不明'}</em>
                </p>
              )
            })}
            {!known && <small>建了探子房，才探得出有几成把握。</small>}
          </div>
        )}
        <div className="team">
          {team.map((h) => {
            const max = heroStats(h).hp
            const d = heroDef(h)
            return (
              <div key={h.id} className={h.hp <= 0 ? 'down' : ''}>
                <Face id={d ? d.id : h.cls} />
                <span>{h.name}</span>
                <div className="bar hp"><i style={{ width: `${(h.hp / max) * 100}%` }} /></div>
                <small className="dim">{h.hp} / {max}</small>
              </div>
            )
          })}
        </div>
        {found && (
          <div key={e.steps} className="found">
            <img src={ROUTE_SPRITE[found.kind]} alt="" draggable={false} />
            <p>{found.text}</p>
          </div>
        )}
        <div className="logbox"><Log s={s} lines={3} /></div>
      </main>
      <footer className="pad">
        <button
          className={atStart(s) ? 'accent' : ''}
          onClick={async () => {
            if (atStart(s) || (await ask({ title: '鸣金撤退', text: '此处不是入口，强行撤退会丢掉一半战利品。', ok: '撤退', cancel: '接着打', danger: true }))) act(returnHome)
          }}
        >
          {atStart(s) ? '回寨' : '鸣金撤退'}
        </button>
        <div className="dpad">
          <button className="u" aria-label="向北" onClick={() => go(0, -1)}><Icon name="up" /></button>
          <button className="l" aria-label="向西" onClick={() => go(-1, 0)}><Icon name="up" style={{ rotate: '-90deg' }} /></button>
          <button className="r" aria-label="向东" onClick={() => go(1, 0)}><Icon name="up" style={{ rotate: '90deg' }} /></button>
          <button className="d" aria-label="向南" onClick={() => go(0, 1)}><Icon name="up" style={{ rotate: '180deg' }} /></button>
        </div>
      </footer>
      {!locked && road && (
        <StoryCard key={road.id} art={`road:${road.id}`} kicker="奇遇" title={road.title} text={road.text}>
          {road.options.map((o, i) => roadVisible(s, o) && (
            <button key={i} className={i === 0 ? 'accent' : ''} disabled={!!roadBlocked(s, o)} onClick={() => decide(i)}>
              {o.label}
              {roadNote(s, o) && <small>{roadNote(s, o)}</small>}
            </button>
          ))}
        </StoryCard>
      )}
      {!locked && told && (
        <StoryCard art={told.art} kicker="奇遇" title={told.title} text={told.text} note={told.gains}>
          <button className="accent big" onClick={() => setTold(null)}>继续</button>
        </StoryCard>
      )}
      {!locked && !told && gem && <RelicCard id={gem} mapId={map.id} onClose={() => setGem(null)} />}
    </>
  )
}

const ATTR_NAME = { str: '力量', agi: '敏捷', int: '智力' }

/** 奇遇里一个选择下面的小字：选不了的原因；能选就写谁出面、几成把握、要出什么 */
function roadNote(s: GameState, o: RoadOption): string {
  const why = roadBlocked(s, o)
  if (why) return why
  const h = roadHero(s, o)
  const c = roadCost(s, o)
  const known = s.buildings.scouts > 0
  const foes = roadFoes(s, o, known ? 24 : 0)
  return [
    c.ration && `干粮 −${c.ration}`,
    c.stone && `钱帛 −${c.stone}`,
    o.spec && h && `${h.name}出面`,
    o.test && h && `看${ATTR_NAME[o.test.attr]}：${h.name}去，${oddsWord(roadChance(s, o))[0]}`,
    foes && `要打一仗：${foes.foes.map((f) => f.name).join('、')}，${known ? oddsWord(foes.odds)[0] : '虚实不明'}，风声 +${HEAT.patrol}`,
    o.hint,
  ].filter(Boolean).join('　')
}

/** 亮出一件宝物：来历、加成、本事、原主 */
function RelicCard({ id, mapId, onClose }: { id: string; mapId: string; onClose: () => void }) {
  const it = ITEMS[id]
  const owner = HEROES.find((d) => d.id === it.owner)
  const lines = [
    statLine(it.bonus),
    it.trait && `${it.trait.name}：${itemTraitDesc(it.trait)}`,
    owner && `原主${owner.nick}${owner.name}，到了${owner.female ? '她' : '他'}手里加成多五成。`,
  ].filter(Boolean)
  return (
    <StoryCard art={`item:${id}@${mapId}`} kicker={`宝物 · ${SLOT_NAME[it.slot]}`} title={it.name} text={it.lore ?? ''} note={lines.join('\n')}>
      <button className="accent big" onClick={onClose}>收好</button>
    </StoryCard>
  )
}

// ---------- 战斗回放 ----------

/**
 * 敌人站位：[横向中心 %, 离场景底部 %, 缩放]。前排放前一半（向上取整），后排在后面、小一点，和前排错开半格
 */
function foeSlots(foes: BattleUnit[]): [number, number, number][] {
  const n = foes.length
  const row = (k: number, y: number, s: number, shift: number) =>
    Array.from({ length: k }, (_, i) => [((i + 1) / (k + 1)) * 100 + shift, y, s] as [number, number, number])
  const back = foes.filter((u) => u.row === 'back').length
  // 真有后排的敌人：前排的站前面，后排的站后面
  if (back) {
    const front = n - back
    const [f, b] = [row(front, 3, 1, 0), row(back, 36, 0.78, back < front ? 0 : 16)]
    let [fi, bi] = [0, 0]
    return foes.map((u) => (u.row === 'back' ? b[bi++] : f[fi++]))
  }
  // 全是前排：人多了就摆成两排，只为不挤
  if (n <= 3) return row(n, 4, 1, 0)
  const front = Math.ceil(n / 2)
  return [...row(front, 3, 1, 0), ...row(n - front, 36, 0.78, n - front < front ? 0 : 16)]
}

function BattleOverlay({ result, mapId, after, onClose }: BattleView & { onClose: () => void }) {
  const [step, setStep] = useState(0)
  const [speed, setSpeed] = useState(1)
  const done = step >= result.events.length

  useEffect(() => {
    if (done) return
    const t = setTimeout(() => setStep((n) => n + 1), 700 / speed)
    return () => clearTimeout(t)
  }, [step, speed, done])

  // 每一击一声；打完按胜负收尾
  useEffect(() => {
    if (step > 0 && !done && result.events[step - 1]?.hits.some((h) => h.amount > 0)) sfx.hit()
  }, [step, done, result])
  useEffect(() => {
    if (!done) return
    if (result.win) { sfx.win(); haptic.success() } else { sfx.lose(); haptic.warn() }
  }, [done, result])

  const hp = result.units.map((u) => u.hp)
  for (const ev of result.events.slice(0, step)) for (const h of ev.hits) hp[h.target] = h.hp
  const last = step > 0 ? result.events[step - 1] : null

  const foes = result.units.filter((u) => u.side === 1)
  const allies = result.units.filter((u) => u.side === 0)
  const slots = foeSlots(foes)

  /** 这一步里这个单位的状态：出手 / 挨打 / 飘字 */
  const beat = (idx: number) => {
    const hit = last?.hits.find((h) => h.target === idx)
    const acting = !done && last?.actor === idx
    const anim = `${acting ? (last?.skill ? 'cast' : 'lunge') : ''} ${hit && hit.amount > 0 ? 'hurt' : ''}`
    const pop = hit && (
      <b key={step} className={`pop ${hit.dodge ? 'miss' : hit.amount < 0 ? 'good' : 'bad'}${hit.crit ? ' crit' : ''}`}>
        {hit.dodge ? '闪' : hit.amount < 0 ? `+${-hit.amount}` : `-${hit.amount}`}
      </b>
    )
    return { anim, pop, k: acting ? `a${step}` : hit ? `h${step}` : 'idle', acting }
  }
  const hpBar = (u: (typeof result.units)[number]) => (
    <div className={`bar ${u.side ? 'foehp' : 'hp'}`}><i style={{ width: `${(Math.max(0, hp[u.idx]) / u.maxHp) * 100}%` }} /></div>
  )

  // 上面是战场和敌人，下面一排是出战好汉的卡片
  return (
    <div className="overlay bt">
      <div className="scene" style={{ backgroundImage: `url(${MAP_IMAGE[mapId]})` }}>
        {foes.map((u, i) => {
          const [x, y, sc] = slots[i]
          const b = beat(u.idx)
          const size = (spriteOf(u.key)?.size ?? 38) * 1.15 * sc
          return (
            <div
              key={u.idx}
              className={`actor foe ${hp[u.idx] <= 0 ? 'dead' : ''}`}
              style={{ left: `${x}%`, bottom: `${y}%`, height: `${size}%`, zIndex: 100 - y }}
            >
              <div className="tag"><span>{u.name}</span>{hpBar(u)}</div>
              <div key={b.k} className={`body ${b.anim}`}><Sprite id={u.key} /></div>
              {b.pop}
            </div>
          )
        })}
        {last?.skill && <div key={step} className="skillname">{last.skill}</div>}
      </div>
      <div className="bcards">
        {allies.map((u) => {
          const b = beat(u.idx)
          const art = HERO_PORTRAIT[u.key] ?? CLASS_PORTRAIT[u.key]
          return (
            <div key={u.idx} className={`bcard ${hp[u.idx] <= 0 ? 'dead' : ''} ${b.acting ? 'up' : ''}`}>
              <div key={b.k} className={`bface ${b.anim}`} style={art ? { backgroundImage: `url(${art})` } : undefined} />
              <div className="bname"><span>{u.name}</span>{hpBar(u)}</div>
              {b.pop}
            </div>
          )
        })}
      </div>
      <div className="blog">
        {result.events.slice(Math.max(0, step - 6), step).reverse().map((ev, i) => (
          <p key={step - i} style={{ opacity: 1 - i * 0.16 }} className={ev.skill ? 'skill' : ''}>{ev.text}</p>
        ))}
        {step === 0 && <p>狭路相逢。</p>}
      </div>
      <footer className="pad">
        {done ? (
          <>
            <p className={result.win ? 'good' : 'bad'}>{after ?? (result.win ? '战胜。' : '战败。')}</p>
            <button className="accent big" onClick={onClose}>继续</button>
          </>
        ) : (
          <div className="row">
            <button onClick={() => setSpeed(speed === 1 ? 3 : 1)}>{speed === 1 ? '加速' : '常速'}</button>
            <button onClick={() => setStep(result.events.length)}>跳过</button>
          </div>
        )}
      </footer>
    </div>
  )
}

// ---------- 山寨全景 ----------

const JOB_OF: Record<string, JobId> = { field1: 'farmer', lumber: 'woodcutter', mine: 'miner', array: 'gatherer' }
/** 全景图层从底到顶的次序（art-src/liangshan/大聚义 导出的 scene.json）；每层何时出现看它归哪处地块 */
const LAYER_ORDER = Object.keys(CAMP_ORDER).sort((a, b) => CAMP_ORDER[a] - CAMP_ORDER[b])
/** 这处地块眼下在不在图上：建筑按建了几座；地标按各自的条件（杏黄旗跟着忠义堂，没聚齐好汉时只有旗杆；桃树、石碑按剧情；断金亭一直在） */
function ownerShown(s: GameState, owner: string): boolean {
  if (owner === '*') return true
  if (owner in LANDMARKS) return LANDMARKS[owner].shown(s)
  const b = spotBuilding(owner)
  return !!b && s.buildings[b] >= spotIndex(owner)
}
/** 已经出现在全景里的图层 */
function sceneLayers(s: GameState): string[] {
  // 能扩建的几处一级时是简陋样子（聚义厅是草厅……）：只露那一张，原画的正身连同院地、校场等扩建以后；路照旧
  return LAYER_ORDER.filter((id) => {
    const owner = CAMP_OWNER[id]
    if (!ownerShown(s, owner)) return false
    const alt = smallLayer(owner)
    if (!alt) return true
    if (id === alt) return spotSmall(s, owner)
    return !spotSmall(s, owner) || /\.r\d+$/.test(id)
  })
}

/** 全景里已经露过面的图层：切到别的页再回来，这些不再重放「盖起来」的动画（否则整片房子会先消失再冒出来） */
const seenLayers = new Set<string>()
/** 头一次打开全景时已经在的那些也不放动画，只有之后新盖的才放 */
let sceneOpened = false

type SceneryProps = { art: CampArt; layers: string[]; s: GameState; badges?: boolean; picked?: string | null; pressed?: string | null; life?: boolean }

/** 全景这一帧要画的东西有没有变：图层、点中的、按下的、旗升没升、各处的人数角标。游戏时钟走一下不用把两百多张图层重比一遍 */
function sameScene(a: SceneryProps, b: SceneryProps): boolean {
  if (a.art !== b.art || a.badges !== b.badges || a.picked !== b.picked || a.pressed !== b.pressed || a.life !== b.life) return false
  if (a.layers.length !== b.layers.length || a.layers.some((id, i) => id !== b.layers[i])) return false
  if (flagRaised(a.s) !== flagRaised(b.s)) return false
  if (a.badges && Object.values(JOB_OF).some((j) => a.s.jobs[j] !== b.s.jobs[j])) return false
  return true
}

const Scenery = memo(SceneryView, sameScene)

function SceneryView({ art, layers, s, badges, picked, pressed, life }: SceneryProps) {
  // 每张图层第一次挂到这个画面上时就定下要不要放动画，之后重画不再改，免得动画放到一半被掐掉
  const [fresh] = useState(() => new Map<string, boolean>())
  for (const id of layers) if (!fresh.has(id)) fresh.set(id, sceneOpened && !seenLayers.has(id))
  useEffect(() => {
    for (const id of layers) seenLayers.add(id)
    sceneOpened = true
  }, [layers])
  const still = (id: string) => (fresh.get(id) ? '' : ' still')
  return (
    <>
      <img className="base" src={art.base} alt="" draggable={false} decoding="sync" />
      {life && <CampWater />}
      {layers.map((id) => {
        if (!art.layout[id]) return null // 这一套全景还没画这座建筑
        const [x, y, w] = art.layout[id]
        // 院地、道路、船和附属的小建筑：不能点。盖起一处时先铺地面和路（淡入），再立起建筑；附属建筑和船跟正身一起弹起来
        if (id.includes('.')) {
          const up = /\.[xbkcl]\d+$/.test(id)
          return (
            <div key={id} className={(up ? 'gnd up' : 'gnd') + still(id)} style={{ left: `${x}%`, top: `${y}%`, width: `${w}%` }}>
              <LayerImg id={id} src={art.layer[id]} />
            </div>
          )
        }
        const job = JOB_OF[id]
        return (
          <div key={id} className={`bld b-${id}${still(id)}${id === picked ? ' sel' : ''}${id === pressed ? ' press' : ''}`} style={{ left: `${x}%`, top: `${y}%`, width: `${w}%` }}>
            {/* 堂前的旗：聚齐好汉之前只有一根空杆 */}
            <LayerImg id={id} src={art.layer[id === 'flag' && !flagRaised(s) ? 'pole' : id]} still={id === 'flag' && !flagRaised(s)} />
            {badges && job && s.jobs[job] > 0 && <i>{s.jobs[job]}</i>}
          </div>
        )
      })}
      {life && <CampAir layers={layers} />}
      {(() => {
        // 点中的那处描个边；聚义厅一级时描的是草厅
        const ring = picked ? (picked === 'flag' && !flagRaised(s) ? 'pole' : spotLayer(s, picked)) : null
        const box = ring && CAMP_OUTLINE_LAYOUT[ring]
        return ring && layers.includes(spotLayer(s, picked!)) && CAMP_OUTLINE[ring] && box && (
          <img key={`sel-${ring}`} className="selring" src={CAMP_OUTLINE[ring]} alt="" draggable={false} decoding="sync" style={{ left: `${box[0]}%`, top: `${box[1]}%`, width: `${box[2]}%` }} />
        )
      })()}
    </>
  )
}

/** 上一次看全景时的倍数和位置：切到别的页再回来，画面还在原处 */
let savedView: View | null = null
/** 全景底图的像素宽度，用来算最大能放大到几倍 */
const CAMP_IMAGE_WIDTH = CAMP_SIZE[0]
/** 全景每边藏起来的出血占画框宽/高的几成：拖过头最多只能拉开这么多，拉到图边为止 */
const CAMP_BLEED = 0.02

/** 全景镜头的遥控：摇过去对准某处、回到全岛 */
interface CampCamera {
  /** 平滑摇到图上的 (fx, fy)（0~1）并拉近 */
  focus: (fx: number, fy: number) => void
  /** 平滑回到整座岛 */
  home: () => void
}

/**
 * 全景的缩放与拖动，按手机地图的手感来：单指拖、双指捏、双击拉近（电脑上按住 Ctrl 滚滚轮也能缩放）。
 * 全岛视角下，手指竖着划是滚动页面，横着划才是拖地图；拉近之后各个方向都是拖地图。
 * 拖出边界会越拉越沉，松手弹回；甩一下会带惯性滑一段；惯性滑动中点一下只是停住，不会误开地点。
 * 直接改画面的 transform，不触发重画
 */
function usePanZoom(camera: React.MutableRefObject<CampCamera | null>) {
  const frame = useRef<HTMLDivElement>(null)
  const world = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const f = frame.current, w = world.current
    if (!f || !w) return
    const scene = f.parentElement
    const size = () => [f.clientWidth, f.clientHeight] as const
    let wd: World = [1, 1]
    const max = () => zoomMax(wd[0], CAMP_IMAGE_WIDTH)
    /** 手指拖出来的原始画面，可以越界；屏幕上显示的是它经过橡皮筋压缩后的样子 */
    let raw: View = savedView ?? { k: 0, x: 0, y: 0 }
    /** 双指捏合的中心，越界的倍数绕着它压缩和回弹 */
    let anchor = { x: 0, y: 0 }
    let near = false, zoomed = false
    const show = () => {
      const [fw, fh] = size()
      const v = elasticView(raw, fw, fh, max(), anchor.x, anchor.y, wd)
      savedView = settleView(raw, fw, fh, max(), anchor.x, anchor.y, wd)
      w.style.transform = `translate3d(${v.x.toFixed(2)}px, ${v.y.toFixed(2)}px, 0) scale(${v.k.toFixed(4)})`
      w.style.setProperty('--lbl', labelZoom(v.k).toFixed(4))
      // 拉近了才写出小地点的名字；离开全岛视角时亮出「全岛」钮
      if ((v.k >= ZOOM_NEAR) !== near) { near = !near; w.classList.toggle('near', near) }
      if ((v.k > ZOOM_DEFAULT * 1.15) !== zoomed) { zoomed = !zoomed; scene?.classList.toggle('zoomed', zoomed) }
    }
    const fit = () => {
      const [fw, fh] = size()
      if (!fw || !fh) return
      // 图按宽高比盖满画框，再每边多出一圈出血（CAMP_BLEED）：平时藏在框外，拖过头回弹时才露出来，永远露不出底色
      const [cw, ch] = coverWorld(fw * (1 + 2 * CAMP_BLEED), fh * (1 + 2 * CAMP_BLEED), CAMP_ASPECT)
      const next: World = [cw, ch, CAMP_BLEED]
      if (Math.abs(next[0] - wd[0]) > 1 || Math.abs(next[1] - wd[1]) > 1) { if (wd[0] > 1) raw = { k: 0, x: 0, y: 0 }; wd = next }
      w.style.width = `${wd[0]}px`
      w.style.height = `${wd[1]}px`
      anchor = { x: fw / 2, y: fh / 2 }
      raw = raw.k ? clampView(raw, fw, fh, max(), wd) : defaultView(fw, fh, max(), wd)
      show()
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(f)

    // ---- 松手后的动画：先按惯性滑，越界就弹回；或者平滑飞到指定的画面 ----
    let anim = 0
    let vel = { x: 0, y: 0 } // 像素 / 毫秒
    let target: View | null = null
    /** 飞向目标时用慢一点的弹簧，像镜头摇过去，而不是一下跳到 */
    let spring = SPRING_MS
    const stop = () => { cancelAnimationFrame(anim); anim = 0 }
    const step = (last: number) => (now: number) => {
      const dt = Math.min(32, now - last)
      const [fw, fh] = size()
      const m = max()
      const ease = 1 - Math.exp(-dt / (target ? spring : SPRING_MS))
      if (target) {
        // 倍数在对数尺度上插值，缩放的快慢看起来才均匀
        const k = Math.exp(Math.log(raw.k) + (Math.log(target.k) - Math.log(raw.k)) * ease)
        raw = { k, x: raw.x + (target.x - raw.x) * ease, y: raw.y + (target.y - raw.y) * ease }
        if (Math.abs(raw.x - target.x) + Math.abs(raw.y - target.y) < 0.4 && Math.abs(raw.k - target.k) < 0.001) {
          raw = target
          target = null
          show()
          anim = 0
          return
        }
      } else {
        raw = { k: raw.k, x: raw.x + vel.x * dt, y: raw.y + vel.y * dt }
        const home = settleView(raw, fw, fh, m, anchor.x, anchor.y, wd)
        const outX = raw.x !== home.x, outY = raw.y !== home.y
        // 边界内慢慢减速；越界后速度很快被吃掉，再被弹簧拉回来
        const keep = Math.pow(FLING_DECAY, dt)
        vel = { x: vel.x * (outX ? Math.pow(0.86, dt) : keep), y: vel.y * (outY ? Math.pow(0.86, dt) : keep) }
        raw = {
          k: raw.k + (home.k - raw.k) * ease,
          x: Math.abs(vel.x) < 0.05 ? raw.x + (home.x - raw.x) * ease : raw.x,
          y: Math.abs(vel.y) < 0.05 ? raw.y + (home.y - raw.y) * ease : raw.y,
        }
        if (Math.hypot(vel.x, vel.y) < 0.01 && Math.abs(raw.x - home.x) + Math.abs(raw.y - home.y) < 0.4 && Math.abs(raw.k - home.k) < 0.001) {
          raw = home
          show()
          anim = 0
          return
        }
      }
      show()
      anim = requestAnimationFrame(step(now))
    }
    const animate = () => { stop(); anim = requestAnimationFrame((t) => { anim = requestAnimationFrame(step(t)) }) }
    const flyTo = (v: View, ms = 120) => { target = v; spring = ms; vel = { x: 0, y: 0 }; animate() }
    /** 先把画面收回边界内，再按现在的取景范围算 */
    const settled = () => { const [fw, fh] = size(); return settleView(raw, fw, fh, max(), anchor.x, anchor.y, wd) }

    camera.current = {
      focus: (fx, fy) => {
        const [fw, fh] = size()
        anchor = { x: fw / 2, y: fh / 2 }
        flyTo(focusView(settled(), fx, fy, ZOOM_FOCUS, fw, fh, max(), wd))
      },
      home: () => {
        const [fw, fh] = size()
        anchor = { x: fw / 2, y: fh / 2 }
        flyTo(defaultView(fw, fh, max(), wd), 150)
      },
    }

    const pts = new Map<number, { x: number; y: number }>()
    let dragging = false
    let moved = 0
    /** 手指按下的位置，用来分辨是竖着划（滚页面）还是横着划（拖地图） */
    let start = { x: 0, y: 0 }
    /** 最近几帧手指的位置，用来算松手时的甩动速度 */
    let trail: { t: number; x: number; y: number }[] = []
    const local = (e: { clientX: number; clientY: number }) => {
      const r = f.getBoundingClientRect()
      return { x: e.clientX - r.left, y: e.clientY - r.top }
    }
    const down = (e: PointerEvent) => {
      if (pts.size === 0) {
        // 惯性还在滑、镜头还在飞时按下去：只是把画面停住，这一下不算点击
        const flinging = anim !== 0 && (target !== null || Math.hypot(vel.x, vel.y) > 0.15)
        if (anim) raw = settled()
        stop()
        target = null
        vel = { x: 0, y: 0 }
        dragging = flinging
        moved = 0
        start = local(e)
        trail = []
        show()
      }
      pts.set(e.pointerId, local(e))
    }
    const move = (e: PointerEvent) => {
      const prev = pts.get(e.pointerId)
      if (!prev) return
      const p = local(e)
      if (pts.size === 1) {
        moved += Math.abs(p.x - prev.x) + Math.abs(p.y - prev.y)
        // 挪动超过几个点才算拖，否则当成点地点；一旦算拖，先前挪的那几个点也补上，画面不会“顿一下”才跟手
        // 全岛视角下手指竖着划交给浏览器滚页面，地图只认横着拖，上下不动
        const sideways = e.pointerType === 'touch' && !zoomed
        if (!dragging && moved > 6 && !(sideways && Math.abs(p.x - start.x) <= Math.abs(p.y - start.y))) { dragging = true; f.setPointerCapture(e.pointerId) }
        if (dragging) {
          raw = { k: raw.k, x: raw.x + p.x - prev.x, y: raw.y + (sideways ? 0 : p.y - prev.y) }
          trail.push({ t: e.timeStamp, x: p.x, y: sideways ? start.y : p.y })
          if (trail.length > 6) trail.shift()
          show()
        }
      } else if (pts.size === 2) {
        dragging = true
        trail = []
        const other = [...pts.entries()].find(([id]) => id !== e.pointerId)![1]
        const d0 = Math.hypot(prev.x - other.x, prev.y - other.y)
        const d1 = Math.hypot(p.x - other.x, p.y - other.y)
        const c0 = { x: (prev.x + other.x) / 2, y: (prev.y + other.y) / 2 }
        const c1 = { x: (p.x + other.x) / 2, y: (p.y + other.y) / 2 }
        const z = scaleAbout(raw, d0 > 0 ? raw.k * (d1 / d0) : raw.k, c0.x, c0.y)
        raw = { k: z.k, x: z.x + c1.x - c0.x, y: z.y + c1.y - c0.y }
        anchor = c1
        show()
      }
      pts.set(e.pointerId, p)
    }
    const up = (e: PointerEvent) => {
      if (!pts.delete(e.pointerId)) return
      if (pts.size === 1) { trail = []; return } // 双指松开一只，剩下那只接着拖
      if (pts.size > 0) return
      // 按松手前约 80 毫秒内的移动算甩动速度
      const recent = trail.filter((s) => e.timeStamp - s.t < 80)
      if (dragging && recent.length >= 2) {
        const a = recent[0], b = recent[recent.length - 1]
        const dt = Math.max(8, b.t - a.t)
        vel = { x: (b.x - a.x) / dt, y: (b.y - a.y) / dt }
        const sp = Math.hypot(vel.x, vel.y)
        if (sp > 3) vel = { x: (vel.x / sp) * 3, y: (vel.y / sp) * 3 }
      }
      animate()
    }
    // 浏览器接手去滚页面了：地图不带惯性，直接归位
    const cancel = (e: PointerEvent) => { trail = []; up(e) }
    // 两根手指落在地图上一定是捏合，别让浏览器当成滚动页面抢走
    const pinch = (e: TouchEvent) => { if (e.touches.length > 1 && e.cancelable) e.preventDefault() }
    // 拖完松手时浏览器还会补一个点击，吃掉它，免得误开地点面板
    const click = (e: MouseEvent) => {
      if (dragging) { e.stopPropagation(); e.preventDefault(); dragging = false }
    }
    // 滚轮默认滚动页面；按住 Ctrl（触控板捏合也是发这个）才缩放地图
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return
      e.preventDefault()
      stop()
      target = null
      const p = local(e)
      const [fw, fh] = size()
      anchor = p
      raw = zoomAt(settled(), raw.k * Math.exp(-e.deltaY * 0.01), p.x, p.y, fw, fh, max(), wd)
      show()
    }
    // 双击：以手指底下为中心拉近一档；已经拉到头了就回到全岛
    const dbl = (e: MouseEvent) => {
      const [fw, fh] = size()
      const p = local(e)
      anchor = p
      const cur = settled()
      if (cur.k >= max() * 0.92) flyTo(defaultView(fw, fh, max(), wd), 150)
      else flyTo(zoomAt(cur, cur.k * 2, p.x, p.y, fw, fh, max(), wd), 110)
    }
    f.addEventListener('pointerdown', down)
    f.addEventListener('pointermove', move)
    f.addEventListener('pointerup', up)
    f.addEventListener('pointercancel', cancel)
    f.addEventListener('touchstart', pinch, { passive: false })
    f.addEventListener('touchmove', pinch, { passive: false })
    f.addEventListener('click', click, true)
    f.addEventListener('wheel', wheel, { passive: false })
    f.addEventListener('dblclick', dbl)
    return () => {
      stop()
      ro.disconnect()
      camera.current = null
      f.removeEventListener('pointerdown', down)
      f.removeEventListener('pointermove', move)
      f.removeEventListener('pointerup', up)
      f.removeEventListener('pointercancel', cancel)
      f.removeEventListener('touchstart', pinch)
      f.removeEventListener('touchmove', pinch)
      f.removeEventListener('click', click, true)
      f.removeEventListener('wheel', wheel)
      f.removeEventListener('dblclick', dbl)
    }
  }, [camera])
  return { frame, world }
}

function CampScene({ s, onPick, picked, full, camera, children }: { s: GameState; onPick: (spot: string | null) => void; picked?: string | null; full?: boolean; camera: React.MutableRefObject<CampCamera | null>; children?: React.ReactNode }) {
  const layers = sceneLayers(s)
  const cal = calendar(s.time)
  const art = CAMP_ART[cal.season]
  const night = CAMP_NIGHT[cal.season]
  const { frame, world } = usePanZoom(camera)
  // 手指按在某处还没松开：那座房子微微压下去、提亮一点；一挪动（开始拖地图）就松开
  const [pressed, setPressed] = useState<string | null>(null)
  useEffect(() => {
    if (!pressed) return
    const off = () => setPressed(null)
    const f = frame.current
    let start: { x: number; y: number } | null = null
    const move = (e: PointerEvent) => {
      start ??= { x: e.clientX, y: e.clientY }
      if (Math.abs(e.clientX - start.x) + Math.abs(e.clientY - start.y) > 8) off()
    }
    window.addEventListener('pointerup', off)
    window.addEventListener('pointercancel', off)
    f?.addEventListener('pointermove', move)
    return () => { window.removeEventListener('pointerup', off); window.removeEventListener('pointercancel', off); f?.removeEventListener('pointermove', move) }
  }, [pressed, frame])
  return (
    <div className={`campscene ${s.seized ? 'lit' : ''}${full ? ' full' : ''}`} style={{ '--dark': cal.dark } as React.CSSProperties}>
      {/* 点到空地上：收起地点卡片（和地图里点空白处一样） */}
      <div className="campframe" ref={frame} onClick={(e) => { if (!(e.target as Element).closest('.spot')) onPick(null) }}>
      <div className="campworld" ref={world}>
      <Scenery art={art} layers={layers} s={s} badges picked={picked} pressed={pressed} life />
      {/* 夜景是另画的一整套，按天色淡入盖在白天上面；没画夜景的季节退回到把白天压暗 */}
      {night
        ? cal.dark > 0 && <div className="nightart" style={{ opacity: cal.dark }}><Scenery art={night} layers={layers} s={s} badges /></div>
        : <div className="night" style={{ opacity: cal.dark }} />}
      {sceneSpots(s).map(({ spot, state }) => {
        const [x0, y0, x1, y1] = spotRect(s, spot)
        return (
          <button
            key={spot}
            className={`spot ${state} s-${spot}${spot === picked ? ' sel' : ''}${layers.includes(spotLayer(s, spot)) ? '' : ' bare'}`}
            style={{ left: `${x0}%`, top: `${y0}%`, width: `${x1 - x0}%`, height: `${y1 - y0}%` }}
            onClick={() => onPick(spot)}
            onPointerDown={() => setPressed(spot)}
            aria-label={spotName(spot)}
          >
            {/* 大地方一直写着名字；小地方拉近了才写（.near） */}
            {state === 'plan' ? <span><Icon name="plus" />{spotName(spot)}</span> : <em className={spotLabeled(spot) ? undefined : 'minor'}>{spotName(spot)}</em>}
          </button>
        )
      })}
      </div>
      </div>
      {children}
    </div>
  )
}

/** 点了全景里的某个地点后弹出的面板：看介绍、建造、派人、去对应的页面 */
function PlaceSheet({ s, place, onClose, onGo }: { s: GameState; place: string; onClose: () => void; onGo: (t: Go) => void }) {
  const card = useRef<HTMLDivElement>(null)
  const [gone, setGone] = useState(false)
  // 往下一甩就收起：先让卡片滑出去，再真正关掉
  useSheetDrag(card, '.grab', () => [0, (card.current?.offsetHeight ?? 400) + 20], gone ? 1 : 0, (i) => { if (i === 1) { setGone(true); window.setTimeout(onClose, 260) } })
  const b = spotBuilding(place)
  const lm = LANDMARKS[place]
  const def = b ? BUILDINGS[b] : null
  const job = b ? JOB_ORDER.find((j) => JOBS[j].building === b) : undefined
  const icon = b ? buildingImage(b) : lm?.icon ? LANDMARK_IMAGE[lm.icon] : undefined
  const built = b ? s.buildings[b] : 0
  const go: Partial<Record<BuildingId, [Go, string]>> = { hall: ['heroes', '招纳好汉'], forge: ['forge', '打造兵甲'], gate: ['gate', '下山出征'] }
  return (
    // 不压暗、不挡地图：卡片浮在底下，地图照样能拖，点空地就收起
    <div className="sheet-bg pass">
      <div className="sheet placecard" ref={card}>
        {/* 右上角一方朱印似的「合上」；往下一甩也照样能收起 */}
        <button className="sheetclose" onClick={() => { setGone(true); window.setTimeout(onClose, 260) }} aria-label="合上">合上</button>
        <div className="item plain grab">
          {icon && <img className="bthumb" src={icon} alt="" />}
          <div>
            <b>{spotName(place)}{b && def!.max > 1 && built > 0 && <em>{built} 座</em>}{b && level(s, b) > 1 && <em>{level(s, b)} 级</em>}</b>
            <span className="dim">{lm ? lm.text(s) : b === 'hut' && level(s, b) > 1 ? `每间住 ${BALANCE.popPerHut + level(s, b) - 1} 名流民。` : def!.desc}</span>
          </div>
        </div>
        {b === 'hut' && built > 0 && <p className="dim note">流民 {s.population} / {popCap(s)}，闲着的 {idlePop(s)} 人。</p>}
        {job && built > 0 && (
          <div className="item">
            <div>
              <b>{JOBS[job].name}</b>
              <span className="dim">每人 {jobRate(s, job)}/秒　闲着的 {idlePop(s)} 人</span>
            </div>
            <div className="stepper">
              <button disabled={s.jobs[job] < 1} onClick={() => act((g) => assign(g, job, -1))} aria-label="减一人"><Icon name="bminus" /></button>
              <b>{s.jobs[job]}</b>
              <button disabled={idlePop(s) < 1} onClick={() => act((g) => assign(g, job, 1))} aria-label="加一人"><Icon name="bplus" /></button>
            </div>
          </div>
        )}
        {b === 'kitchen' && built > 0 && (
          <div className="row">
            {[1, 10].map((n) => (
              <button key={n} disabled={s.res.grain < n * grainPerRation(s)} onClick={() => act((g) => cookRation(g, n))}>
                做 {n} 份干粮<small>{formatRes({ grain: n * grainPerRation(s) })}</small>
              </button>
            ))}
          </div>
        )}
        {b && built > 0 && go[b] && (
          <button className="accent wide" onClick={() => onGo(go[b]![0])}>{go[b]![1]}</button>
        )}
        {b && built < def!.max && (
          buildingVisible(s, b) ? (
            <button className={`wide ${built === 0 ? 'accent' : ''}`} disabled={!canBuild(s, b)} onClick={() => act((g) => build(g, b))}>
              {built === 0 ? '建造' : '再建一座'}<small>{formatRes(buildingCost(s, b))}</small>
            </button>
          ) : (
            <p className="dim note">要先建成{BUILDINGS[def!.requires!].name}。</p>
          )
        )}
        {b && upgradable(s, b) && (
          <button className="wide" disabled={!canUpgrade(s, b)} onClick={() => act((g) => upgrade(g, b))}>
            升到 {level(s, b) + 1} 级：{UPGRADES[b]!.desc}<small>{formatRes(upgradeCost(s, b)!)}</small>
          </button>
        )}
        {b && built > 0 && <p className="dim note">每天修缮木材 {Math.round(upkeepOf(s, b) * built * 10) / 10}。</p>}
      </div>
    </div>
  )
}

// ---------- 剧情与来客 ----------

function StoryCard({ art, kicker, title, text, note, extra, children }: { art: string; kicker: string; title: string; text: string; note?: string; extra?: React.ReactNode; children: React.ReactNode }) {
  const a = storyArt(art)
  return (
    <div className="overlay story">
      <div className="storyart" style={{ backgroundImage: `url(${a.bg})` }}>
        {a.icon && <img src={a.icon} alt="" />}
      </div>
      <div className="storytext">
        <small className="dim">{kicker}</small>
        <h3>{title}</h3>
        {text.split('\n\n').map((p, i) => <p key={i} style={{ animationDelay: `${0.25 + i * 0.35}s` }}>{p}</p>)}
        {note && <p className="gains" style={{ animationDelay: `${0.4 + text.split('\n\n').length * 0.35}s` }}>{note}</p>}
        {extra}
      </div>
      <footer className="pad">{children}</footer>
    </div>
  )
}

/** 掷骰用的 3D 碗和骰子：带着 three.js 和物理引擎，只在要掷的时候才加载 */
const DiceRoll = lazy(() => import('./dice/DiceRoll'))

/** 剪径：撞见一拨过路人，四种做法各看得到几成把握；选完掷骰，看结果和山上人的脸色 */
function WaylayOverlay({ s, onClose }: { s: GameState; onClose: () => void }) {
  const m = currentMark(s)
  const [shown] = useState(m)
  const [res, setRes] = useState<WaylayResult | null>(null)
  // 选完做法先掷骰，骰子落定、看过成败再翻到下文
  const [rolled, setRolled] = useState(false)
  const [chance, setChance] = useState<number | undefined>()
  useEffect(() => {
    if (!shown) onClose()
  }, [shown, onClose])
  if (!shown) return null
  if (res?.roll && !rolled) {
    const r = res.roll
    return (
      <Suspense fallback={<div className="overlay story dice" />}>
        <DiceRoll kicker={`剪径 · ${APPROACH_NAME[res.how]}`} who={r.who} dice={r.dice} base={r.base} ok={res.ok} odds={chance} onDone={() => setRolled(true)} />
      </Suspense>
    )
  }
  if (res) {
    const r = res.roll
    const got = formatRes(res.loot)
    const note = [
      r && `${r.who}　掷出 ${r.dice.join('·')} = ${r.die}，基数 ${r.base}　${res.ok ? '成了' : '没成'}`,
      got && `得 ${got}`,
      res.heat > 0 && `风声 +${res.heat}`,
      res.trade !== 0 && `商路 ${res.trade > 0 ? '+' : '−'}${Math.abs(res.trade)}`,
    ].filter(Boolean).join('　')
    return (
      <StoryCard art="camp" kicker={`剪径 · ${APPROACH_NAME[res.how]}`} title={shown.name} text={res.text} note={note}
        extra={res.sways.length > 0 && (
          <ul className="sways">
            {res.sways.map((w, i) => <li key={i} className={w.n > 0 ? 'plus' : 'minus'}><b>{w.name}</b>人心 {w.n > 0 ? '+' : '−'}{Math.abs(w.n)}<span>{w.why}</span></li>)}
          </ul>
        )}>
        <button className="accent big" onClick={onClose}>回山</button>
      </StoryCard>
    )
  }
  const loot = formatRes(lootOf(s, shown))
  return (
    <StoryCard art="camp" kicker="剪径" title={shown.name} text={shown.text} note={`油水　${loot}`}>
      {APPROACHES.map((how, i) => {
        const no = blocked(s, shown, how)
        const who = lead(s, how)
        const yz = shown.id === 'yangzhi'
        const label = yz ? { force: '夺他的担子', trick: '智取', toll: '请上山吃酒，劝他入伙', pass: '让开路，送他一程' }[how] : APPROACH_NAME[how]
        const hint = no ?? (how === 'pass' ? (yz ? '结个善缘' : '不动手，不结仇') : `${who.name}${how === 'toll' ? '出面' : '带队'}　基数 ${baseOf(s, shown, how)}　${pct(odds(s, shown, how))}% 把握${how === 'toll' && !yz ? '　只收四成' : ''}`)
        return (
          <button key={how} className={i === 0 ? 'accent' : ''} disabled={!!no} onClick={() => {
            const p = odds(s, shown, how)
            const r = act((g) => resolveWaylay(g, how))
            if (!r) onClose()
            else { setChance(p); setRes(r) }
          }}>
            {label}<small>{hint}</small>
          </button>
        )
      })}
      <button className="ghost" style={{ margin: '4px auto 0' }} onClick={onClose}>先回山上看看</button>
    </StoryCard>
  )
}

function VisitorOverlay({ s, kind, onClose }: { s: GameState; kind: 'visitor' | 'matter'; onClose: () => void }) {
  const current = kind === 'matter' ? currentMatter : currentVisitor
  const choose = kind === 'matter' ? chooseMatter : chooseVisitor
  const kicker = kind === 'matter' ? `${hallName(s)} · 议大事` : '来客'
  const v = current(s)
  // 选完之后来客就从存档里清掉了，所以把当时的来客和结局留在本地
  const [shown] = useState(v)
  const [result, setResult] = useState<string | null>(null)
  // 没有来客却被打开（比如来客已被处理），直接关掉，免得挡住后面的剧情
  useEffect(() => {
    if (!shown) onClose()
  }, [shown, onClose])
  if (!shown) return null
  if (result !== null) {
    return (
      <StoryCard art={shown.art} kicker={kicker} title={shown.title} text={result}>
        <button className="accent big" onClick={onClose}>继续</button>
      </StoryCard>
    )
  }
  return (
    <StoryCard art={shown.art} kicker={kicker} title={shown.title} text={shown.text}>
      {shown.options.map((o, i) => (
        <button key={i} className={i === 0 ? 'accent' : ''} disabled={!canChoose(s, o)} onClick={() => {
          // 开着这张卡的时候，等着的人可能已经换了：那就先合上
          const r = act((g) => (current(g)?.id === shown.id ? choose(g, i) : null))
          // 空话就是没有下文（比如这一句话招来了火并）
          if (!r) onClose()
          else setResult(r)
        }}>
          {o.label}
          {(o.cost || o.hint) && <small>{[o.cost && `花费 ${formatRes(o.cost)}`, o.hint].filter(Boolean).join('　')}</small>}
        </button>
      ))}
      <button className="ghost" style={{ margin: '4px auto 0' }} onClick={onClose}>{kind === 'matter' ? '回头再议' : '让他们再等等'}</button>
    </StoryCard>
  )
}

function ChronicleOverlay({ s, onClose }: { s: GameState; onClose: () => void }) {
  const [open, setOpen] = useState<string | null>(null)
  const beat = BEATS.find((b) => b.id === open)
  if (beat) {
    return (
      <StoryCard art={beat.art} kicker="山寨志" title={beat.title} text={beat.text}>
        <button className="big" onClick={() => setOpen(null)}>合上</button>
      </StoryCard>
    )
  }
  return (
    <div className="overlay story">
      <div className="storytext">
        <small className="dim">已记 {s.chronicle.length} / {BEATS.length} 篇</small>
        <h3>山寨志</h3>
        {s.chronicle.map((id, i) => {
          const b = BEATS.find((x) => x.id === id)
          if (!b) return null
          const a = storyArt(b.art)
          return (
            <button key={id} className="chapter" onClick={() => setOpen(id)}>
              <span className="chthumb" style={{ backgroundImage: `url(${a.bg})` }}>{a.icon && <img src={a.icon} alt="" />}</span>
              <span>第 {i + 1} 篇<b>{b.title}</b></span>
            </button>
          )
        })}
        {s.chronicle.length < BEATS.length && <p className="dim note" style={{ opacity: 1, animation: 'none' }}>后面的还没有发生。</p>}
        {deedList(s).length > 0 && (
          <div className="deeds">
            <h4>要紧的决定</h4>
            {deedList(s).map(([k, d]) => {
              const c = calendar(d.t)
              return <p key={k}><small>{c.year}{monthLabel(c)}</small>{d.text}</p>
            })}
            <p className="dim">这些事，往后都会有人记着。</p>
          </div>
        )}
      </div>
      <footer className="pad"><button className="big" onClick={onClose}>合上</button></footer>
    </div>
  )
}
