import { useEffect, useRef, useState } from 'react'
import type { BattleResult } from './core/battle'
import {
  assign, breakthrough, breakthroughCost, build, buildingCost, buildingVisible, canAfford, canBreakthrough, canBuild,
  canEquip, canForge, canRecruit, canRecruitHero, cookRation, fame, grainPerRation, heroAttrs, heroCost, heroesInReach, heroesOutOfReach,
  heroFame, itemCost, itemSpecReady, jobBoost, levelCap, maxHeroes, nextBuildingName, recruitHero, specCount, specNeed, specReady,
  equip, expNeed, forge, formatRes, gatherWood, heroDef, heroStats, idlePop, isStarving, jobUnlocked,
  party, popCap, rates, recruit, recruitCost, SEIZE_COST, seizeCamp, tick, toggleParty,
} from './core/camp'
import {
  BALANCE, BUILDINGS, BUILDING_GROUPS, BUILDING_ORDER, CLASSES, CLASS_ORDER, HEROES, ITEMS, ITEM_ORDER, JOBS, JOB_ORDER,
  MAPS, MAP_ORDER, REALMS, RES_NAME, RES_ORDER, SPECS,
} from './core/data'
import { atStart, canStart, key, mapUnlocked, move, returnHome, startExpedition } from './core/explore'
import { BEATS, canChoose, chooseVisitor, currentVisitor, dismissStory, storyTick } from './core/story'
import type { BuildingId, GameState, Hero, HeroDef, JobId, Res, Slot, SpecId, Stats } from './core/types'
import {
  buildingImage, CAMP_ART, CAMP_ASPECT, CAMP_NIGHT, type CampArt, HERO_CARD_BG, LANDMARK_IMAGE, HERO_PORTRAIT, ITEM_IMAGE, MAP_IMAGE, MAP_TINT, Sprite, spriteOf, storyArt,
  tileTexture,
  CAMP_OUTLINE,
  CAMP_OUTLINE_LAYOUT,
} from './art'
import { campCrew, crewCss, cycleMs, jitter, PORTER_PATH, WORKER_HEIGHT, WORKER_META, WORKER_MOTION, WORKER_SHEET } from './crew'
import { calendar, SEASON_NAME } from './core/calendar'
import { clampView, coverWorld, defaultView, elasticView, FLING_DECAY, labelZoom, scaleAbout, settleView, SPRING_MS, zoomAt, zoomMax, type View, type World } from './panzoom'
import { LANDMARKS, sceneSpots, spotIndex, spotLabeled, SPOTS, spotBuilding, spotName } from './places'
import { act, onResChange, resetGame, save, useGame } from './store'
import { ask, ConfirmHost } from './feel/confirm'
import { haptic } from './feel/haptics'
import { setPref, usePrefs } from './feel/prefs'
import { sfx, unlockAudio } from './feel/sound'
import { installTouchFeel } from './feel/touch'
import { Icon, type IconName, ResIcon, TileMark, type TileKind } from './icons'

type Tab = 'camp' | 'build' | 'heroes' | 'forge' | 'gate'
interface BattleView { result: BattleResult; mapId: string; after?: string }

export default function App() {
  const s = useGame()
  const [tab, setTabRaw] = useState<Tab>('camp')
  /** 切页方向：往右边的页走就从右边滑进来 */
  const [enter, setEnter] = useState<'enter-r' | 'enter-l' | ''>('')
  const [battle, setBattle] = useState<BattleView | null>(null)
  const [visiting, setVisiting] = useState(false)
  const [chronicle, setChronicle] = useState(false)
  const beat = BEATS.find((b) => b.id === s.storyQueue[0])

  useEffect(() => {
    installTouchFeel()
    const t = setInterval(() => act((g) => { tick(g, 1); storyTick(g, 1) }, true), 1000)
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

  const tabs: [Tab, string, boolean][] = [
    ['camp', '山寨', true],
    ['build', '建设', s.seized],
    ['heroes', '好汉', s.buildings.hall > 0],
    ['forge', '军械', s.buildings.forge > 0],
    ['gate', '出征', s.buildings.gate > 0],
  ]
  const open = tabs.filter((t) => t[2])
  const setTab = (t: Tab) => {
    if (t === tab) return
    const order = tabs.map((x) => x[0])
    setEnter(order.indexOf(t) > order.indexOf(tab) ? 'enter-r' : 'enter-l')
    setTabRaw(t)
  }

  return (
    <div className="app">
      {s.expedition ? (
        <ExpeditionView s={s} onBattle={setBattle} locked={!!battle} />
      ) : (
        <>
          {(tab !== 'camp' || !s.seized) && <ResBar s={s} />}
          <main key={tab} className={`scroll ${enter}${tab === 'camp' ? ' camp' : ''}`}>
            {tab !== 'camp' && <PageHead title={tabs.find((t) => t[0] === tab)![1]} onBack={() => setTab('camp')} />}
            {tab === 'camp' && <CampTab s={s} onVisit={() => setVisiting(true)} onChronicle={() => setChronicle(true)} onGo={setTab} />}
            {tab === 'build' && <BuildTab s={s} />}
            {tab === 'heroes' && <HeroesTab s={s} />}
            {tab === 'forge' && <ForgeTab s={s} />}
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
      {chronicle && <ChronicleOverlay s={s} onClose={() => setChronicle(false)} />}
      {visiting && <VisitorOverlay s={s} onClose={() => setVisiting(false)} />}
      {beat && !battle && !visiting && (
        <StoryCard key={beat.id} art={beat.art} kicker="山寨志" title={beat.title} text={beat.text}>
          <button className="accent big" onClick={() => act(dismissStory)}>继续</button>
        </StoryCard>
      )}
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

/** 页头：左边圆形返回钮（回山寨），两侧卷云，中间大字标题 */
function PageHead({ title, onBack }: { title: string; onBack?: () => void }) {
  return (
    <header className="pagehead">
      {onBack && <button className="back" onClick={onBack} aria-label="回山寨"><span className="orb"><Icon name="back" /></span></button>}
      <i className="cloud l" />
      <h1>{title}</h1>
      <i className="cloud r" />
    </header>
  )
}

/** 一排分类签：选中的那张是朱红底 */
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

/** 这项专精能开出哪些建筑（和兵甲） */
function specUnlocks(spec: SpecId): string[] {
  const out = BUILDING_ORDER.filter((id) => BUILDINGS[id].spec === spec).map((id) => BUILDINGS[id].name)
  for (const id of ITEM_ORDER) if (ITEMS[id].spec === spec) out.push(ITEMS[id].name)
  return out
}

/** 精通这项专精的好汉，举几个名字 */
const specMasters = (spec: SpecId) => HEROES.filter((d) => d.spec === spec).slice(0, 3).map((d) => d.name).join('、')

/** 属性一行：生命、力量、敏捷、智力、声望 */
function AttrLine({ hp, str, agi, int, fame }: { hp: number; str: number; agi: number; int: number; fame: number }) {
  return (
    <span className="attrs">
      <i>生命<b>{hp}</b></i><i>力量<b>{str}</b></i><i>敏捷<b>{agi}</b></i><i>智力<b>{int}</b></i><i>声望<b>{fame}</b></i>
    </span>
  )
}

/** 专精一行：专精名、原著职司、能开出的建筑 */
function SpecLine({ spec }: { spec: SpecId }) {
  const unlocks = specUnlocks(spec)
  return (
    <span className="spec">
      专精<b>{SPECS[spec].name}</b>{unlocks.length > 0 && <>　解锁{unlocks.join('、')}</>}
    </span>
  )
}

// ---------- 山寨 ----------

function CampTab({ s, onVisit, onChronicle, onGo }: { s: GameState; onVisit: () => void; onChronicle: () => void; onGo: (t: Tab) => void }) {
  const [place, setPlace] = useState<string | null>(null)
  const jobs = JOB_ORDER.filter((j) => jobUnlocked(s, j))
  const per = grainPerRation(s)
  const visitor = currentVisitor(s)
  return (
    <>
      <CampScene s={s} onPick={setPlace} picked={place} full={s.seized}>
        {/* 全景顶上：寨主信息（寨名、声望）、替天行道旗、一行资源 */}
        {s.seized && <div className="camphead">
          <div className="who">
            <span className="avatar" aria-hidden>梁</span>
            <div>
              <b>梁山泊</b>
              <small>声望 <i>{fame(s)}</i></small>
            </div>
          </div>
          <div className="banner-flag" aria-hidden>替天行道</div>
          <ResBar s={s} overlay />
        </div>}
        {/* 全景右侧的圆形悬浮按钮：来客（有人等候时亮红点）、山寨志 */}
        <div className="floats">
          {visitor && (
            <button className="float" onClick={onVisit} aria-label={`来客：${visitor.title}`}>
              <span className="orb"><Icon name="visitor" /><i className="dot" /></span>
              <span>来客</span>
            </button>
          )}
          {s.chronicle.length > 0 && (
            <button className="float" onClick={onChronicle}>
              <span className="orb"><Icon name="chronicle" /></span>
              <span>山寨志</span>
            </button>
          )}
        </div>
      </CampScene>
      {place && <PlaceSheet s={s} place={place} onClose={() => setPlace(null)} onGo={(t) => { setPlace(null); onGo(t) }} />}
      {visitor && (
        <button className="visitor" onClick={onVisit}>
          <span>山门外有人等候</span>
          <b>{visitor.title}</b>
          <small>去看看<Icon name="chev" /></small>
        </button>
      )}
      <Log s={s} lines={4} />
      <div className="row">
        <button className="big" onClick={() => act(gatherWood)}>砍柴</button>
        {!s.seized && (
          <button className="big accent" disabled={!canAfford(s, SEIZE_COST)} onClick={() => act(seizeCamp)}>
            火并王伦<small>{formatRes(SEIZE_COST)}</small>
          </button>
        )}
      </div>

      {s.seized && (
        <Section title="流民" right={`${s.population} / ${popCap(s)}　闲 ${idlePop(s)}`}>
          {isStarving(s) && <p className="bad note">粮草吃完了，人人有气无力，产出大减。</p>}
          {popCap(s) === 0 && <p className="dim note">没有住处，没人肯留下。</p>}
          {jobs.map((j) => (
            <div key={j} className="item">
              <img className="bthumb" src={buildingImage(JOBS[j].building)} alt="" />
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
      )}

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

      {s.seized && (
        <button className="wide" onClick={() => onGo('build')}>去营造<small>{buildableCount(s)} 处可建</small></button>
      )}
      <FeelToggles />
      <button
        className="ghost"
        onClick={async () => {
          if (await ask({ title: '重新开始', text: '梁山泊的一砖一瓦、众位好汉都会散去，进度无法找回。', ok: '抹掉重来', cancel: '留下', danger: true })) resetGame()
        }}
      >
        重新开始
      </button>
    </>
  )
}

/** 营造列表里还能看到、还没建满的建筑 */
const buildList = (s: GameState) => BUILDING_ORDER.filter((id) => buildingVisible(s, id) && s.buildings[id] < BUILDINGS[id].max)
/** 现在就盖得起的有几处 */
const buildableCount = (s: GameState) => buildList(s).filter((id) => canBuild(s, id)).length

// ---------- 建设 ----------

type GroupFilter = 'all' | (typeof BUILDING_GROUPS)[number]['id']

function BuildTab({ s }: { s: GameState }) {
  const [group, setGroup] = useState<GroupFilter>('all')
  const visible = buildList(s)
  const groups = BUILDING_GROUPS.filter((g) => visible.some((id) => BUILDINGS[id].group === g.id))
  const shown = group === 'all' ? groups : groups.filter((g) => g.id === group)
  return (
    <>
      <Chips<GroupFilter> items={[['all', '全部'], ...groups.map((g) => [g.id, g.name] as [GroupFilter, string])]} value={group} onChange={setGroup} />
      {visible.length === 0 && <p className="dim note">眼下没有能营造的地方。</p>}
      {shown.map((g) => {
        const list = visible.filter((id) => BUILDINGS[id].group === g.id)
        const done = BUILDING_ORDER.filter((id) => BUILDINGS[id].group === g.id && s.buildings[id] > 0)
        return (
          <Section key={g.id} title={g.name} right={`已建 ${done.reduce((n, id) => n + s.buildings[id], 0)}`}>
            {g.note && <p className="dim note">{g.note}</p>}
            {list.map((id) => <BuildRow key={id} s={s} id={id} />)}
          </Section>
        )
      })}
    </>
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

/** 营造卡：左边大幅建筑画，中间名字、已建几座、作用、缺哪位好汉、花费，右边朱红方钮 */
function BuildRow({ s, id }: { s: GameState; id: BuildingId }) {
  const def = BUILDINGS[id]
  const built = s.buildings[id]
  const need = specNeed(s, id)
  const ready = specReady(s, id)
  const names = def.names?.slice(0, built)
  return (
    <div className={`item bcard ${ready ? '' : 'locked'}`}>
      <img className={`bthumb ${built > 0 ? '' : 'plan'}`} src={buildingImage(id)} alt="" />
      <div>
        <b>{nextBuildingName(s, id)}{def.max > 1 && <em className="lv">{built} / {def.max}</em>}</b>
        <span className="desc">{def.desc}</span>
        {names && names.length > 0 && <span className="dim">已建：{names.join('、')}</span>}
        {def.spec && (
          <span className={ready ? 'good' : 'bad'}>
            需{need > 1 ? ` ${need} 位` : ''}专精「{SPECS[def.spec].name}」的好汉（寨里有 {specCount(s, def.spec)} 位）{!ready && `，如${specMasters(def.spec)}`}
          </span>
        )}
        <Cost s={s} cost={buildingCost(s, id)} />
      </div>
      <button className="accent raise" disabled={!canBuild(s, id)} onClick={() => act((g) => build(g, id))} aria-label={`建造${def.name}`}>
        <Icon name="raise" />
        <small>{built > 0 ? '扩建' : '建造'}</small>
      </button>
    </div>
  )
}

// ---------- 好汉 ----------

function HeroesTab({ s }: { s: GameState }) {
  const f = fame(s)
  const reach = heroesInReach(s)
  const far = heroesOutOfReach(s)
  const cap = maxHeroes(s)
  const full = s.heroes.length >= cap
  return (
    <>
      <Section title="众好汉" right={`出战 ${party(s).length} / ${BALANCE.partySize}`}>
        {s.heroes.length === 0 ? <p className="dim note">聚义厅里还没有好汉。</p> : <HeroGrid s={s} />}
      </Section>
      <Section title="江湖名望" right={`${f}`}>
        <p className="dim note">
          好汉的声望、关寨和酒店、打下的地方都会给梁山泊添名望。名望越高，流民来得越勤，名气大的好汉也越肯上山，还会自己找上门来。
        </p>
        {far.length > 0 && (
          <p className="note">
            名望到 <b>{far[0].fame}</b>，{far[0].star}{far[0].nick}{far[0].name}就会听说梁山泊。还有 {far.length} 位好汉嫌这里名声不够响。
          </p>
        )}
      </Section>
      <Section title="闻名而来" right={`交椅 ${s.heroes.length} / ${cap}`}>
        {full && <p className="bad note">交椅坐满了。筑关、扎寨能添交椅。</p>}
        {reach.length === 0 && <p className="dim note">眼下没有肯上山的好汉。</p>}
        {reach.map((d) => <RosterRow key={d.id} s={s} d={d} />)}
      </Section>
      <Section title="招募无名好汉">
        {CLASS_ORDER.map((c) => (
          <div key={c} className="item">
            <Sprite id={c} className="thumb" />
            <div>
              <b>江湖{CLASSES[c].name}<em>{CLASSES[c].row === 'front' ? '前排' : '后排'}</em></b>
              <span className="dim">{CLASSES[c].desc}{CLASSES[c].skill.name}：{CLASSES[c].skill.desc}属性平平，没有专精。</span>
            </div>
            <button disabled={!canRecruit(s, c)} onClick={() => act((g) => recruit(g, c))}>
              招募<small>{formatRes(recruitCost(s, c))}</small>
            </button>
          </div>
        ))}
      </Section>
    </>
  )
}

type HeroFilter = 'all' | 'tg' | 'ds' | 'wm' | 'in'
/** 好汉归哪一类：天罡（天字星）、地煞（地字星）、无名（招来的江湖好汉，不在名册上） */
const heroKind = (h: Hero): Exclude<HeroFilter, 'all' | 'in'> => {
  const d = heroDef(h)
  return !d ? 'wm' : d.star.startsWith('天') ? 'tg' : 'ds'
}
const KIND_NAME = { tg: '天罡', ds: '地煞', wm: '无名' } as const

/** 众好汉：分类签筛选，三列头像卡，点一张在下面展开详情 */
function HeroGrid({ s }: { s: GameState }) {
  const [pick, setPick] = useState<number | null>(null)
  const [kind, setKind] = useState<HeroFilter>('all')
  const kinds = (['tg', 'ds', 'wm'] as const).filter((k) => s.heroes.some((x) => heroKind(x) === k))
  const list = s.heroes.filter((x) => kind === 'all' || (kind === 'in' ? x.inParty : heroKind(x) === kind))
  const h = list.find((x) => x.id === pick) ?? list[0] ?? s.heroes[0]
  const chips: [HeroFilter, string][] = [['all', '全部'], ...kinds.map((k) => [k, KIND_NAME[k]] as [HeroFilter, string]), ['in', '出战']]
  return (
    <>
      {chips.length > 3 && <Chips<HeroFilter> items={chips} value={kind} onChange={setKind} />}
      <div className="herogrid">
        {list.map((x) => {
          const d = heroDef(x)
          return (
            <button key={x.id} className={`herotile${x.id === h.id ? ' sel' : ''}${x.inParty ? ' in' : ''}`} onClick={() => setPick(x.id)}>
              <Face id={d ? d.id : x.cls} />
              <span className="nm">{x.name}<small>{REALMS[x.realm]} · {x.level} 级</small></span>
              {x.inParty && <i className="seal">出战</i>}
            </button>
          )
        })}
      </div>
      <HeroCard key={h.id} s={s} h={h} />
    </>
  )
}

/** 名望够了、可以请上山的一位名册好汉 */
function RosterRow({ s, d }: { s: GameState; d: HeroDef }) {
  return (
    <div className="item">
      <Face id={d.id} />
      <div>
        <b>{d.nick} {d.name}<em>{d.star} · {CLASSES[d.cls].name}</em></b>
        <AttrLine {...d.attrs} fame={d.fame} />
        <SpecLine spec={d.spec} />
        <span className="dim">{d.bio}</span>
      </div>
      <button disabled={!canRecruitHero(s, d.id)} onClick={() => act((g) => recruitHero(g, d.id))}>
        请上山<small>{formatRes(heroCost(s, d))}</small>
      </button>
    </div>
  )
}

/** 好汉头像：从全身立绘上截出头肩；没画立绘的用职业立绘 */
function Face({ id }: { id: string }) {
  const src = HERO_PORTRAIT[id] ?? spriteOf(id)?.src
  return <span className={`face ${HERO_PORTRAIT[id] ? '' : 'stand-in'}`} style={{ backgroundImage: `url(${src})` }} />
}

function HeroCard({ s, h }: { s: GameState; h: Hero }) {
  const st = heroStats(h)
  const d = heroDef(h)
  const atCap = h.level >= levelCap(h)
  const cost = breakthroughCost(h)
  const [picking, setPicking] = useState<Slot | null>(null)
  const none = (slot: Slot) => (slot === 'weapon' ? '无兵刃' : '无护甲')
  const gear = (slot: Slot) => {
    const cur = h[slot]
    return (
      <button className="gearslot" onClick={() => setPicking(slot)}>
        {cur && ITEM_IMAGE[cur] ? <img src={ITEM_IMAGE[cur]} alt="" draggable={false} /> : <i className="empty"><Icon name={slot === 'weapon' ? 'blade' : 'armor'} /></i>}
        <span>{cur ? ITEMS[cur].name : none(slot)}<small>{cur ? statLine(ITEMS[cur].bonus) : '点此更换'}</small></span>
      </button>
    )
  }
  const picker = picking && (() => {
    const slot = picking
    const options = ITEM_ORDER.filter((id) => ITEMS[id].slot === slot && ((s.items[id] ?? 0) > 0 || h[slot] === id))
    const choose = (id: string | null) => { act((g) => equip(g, h.id, slot, id)); setPicking(null) }
    return (
      <div className="sheet-bg" onClick={() => setPicking(null)}>
        <div className="sheet" onClick={(e) => e.stopPropagation()}>
          <h4>{h.name} · {slot === 'weapon' ? '兵刃' : '护甲'}</h4>
          <button className={`pick ${!h[slot] ? 'on' : ''}`} onClick={() => choose(null)}>
            <i className="empty"><Icon name={slot === 'weapon' ? 'blade' : 'armor'} /></i><span>{none(slot)}</span>
          </button>
          {options.length === 0 && <p className="dim note">库里没有可换的{slot === 'weapon' ? '兵刃' : '护甲'}，先去军械打造。</p>}
          {options.map((id) => (
            <button key={id} className={`pick ${h[slot] === id ? 'on' : ''}`} disabled={!canEquip(h, id)} onClick={() => choose(id)}>
              {ITEM_IMAGE[id] ? <img src={ITEM_IMAGE[id]} alt="" draggable={false} /> : <i className="empty" />}
              <span>{ITEMS[id].name}<small>{canEquip(h, id) ? statLine(ITEMS[id].bonus) : `需${REALMS[ITEMS[id].realm!]}`}{(s.items[id] ?? 0) > 0 ? `　库存 ${s.items[id]}` : ''}</small></span>
            </button>
          ))}
          <button className="ghost" style={{ marginTop: 8 }} onClick={() => setPicking(null)}>合上</button>
        </div>
      </div>
    )
  })()
  const attrs = heroAttrs(h)
  const stats: [IconName, string, number][] = [
    ['peach', '生命', st.hp], ['blade', '力量', attrs.str], ['feather', '敏捷', attrs.agi], ['chronicle', '智力', attrs.int],
    ['gate', '声望', heroFame(h)], ['armor', '防御', st.def],
  ]
  const art = d ? (HERO_CARD_BG[d.id] ?? HERO_PORTRAIT[d.id]) : undefined
  return (
    <div className={`card hdetail ${h.inParty ? 'in' : ''}`}>
      <div className="hd-top">
        <div className={`hd-art${art ? '' : ' stand-in'}`} style={{ backgroundImage: `url(${art ?? spriteOf(h.cls)?.src})` }} />
        <div className="hd-info">
          <div className="hd-name">
            <b>{h.name}</b>
            <i className={`kind k-${heroKind(h)}`}>{KIND_NAME[heroKind(h)]}</i>
          </div>
          <small className="dim">{d ? `${d.star} · ${d.nick}` : '江湖好汉'} · {CLASSES[h.cls].name}</small>
          <div className="hd-lv">{REALMS[h.realm]}<b>{h.level}</b>级</div>
          <div className="bar exp"><i style={{ width: `${(h.exp / expNeed(h.level)) * 100}%` }} /></div>
          <div className="hd-stats">
            {stats.map(([icon, name, v]) => (
              <span key={name}><Icon name={icon} />{name}<b>{v}</b></span>
            ))}
          </div>
          <small className="dim">攻击 {st.atk}　身手 {st.spd}</small>
        </div>
      </div>
      {d ? <SpecLine spec={d.spec} /> : <span className="spec">无名好汉，没有专精。</span>}
      <div className="hd-gear">{gear('weapon')}{gear('armor')}</div>
      {picker}
      <div className="row hd-btns">
        <button className={h.inParty ? 'on' : ''} disabled={!h.inParty && party(s).length >= BALANCE.partySize} onClick={() => act((g) => toggleParty(g, h.id))}>
          {h.inParty ? '出战中' : '留守'}<small>{h.inParty ? '点此留守' : '点此出战'}</small>
        </button>
        {atCap && cost && (
          <button className="accent" disabled={!canBreakthrough(s, h)} onClick={() => act((g) => breakthrough(g, h.id))}>
            升座{REALMS[h.realm + 1]}<small>{formatRes(cost)}</small>
          </button>
        )}
      </div>
      {atCap && !cost && <p className="dim note">已坐上{REALMS[h.realm]}的交椅。</p>}
    </div>
  )
}

// ---------- 打造 ----------

function ForgeTab({ s }: { s: GameState }) {
  return (
    <Section title="铁匠铺">
      {ITEM_ORDER.map((id) => (
        <div key={id} className="item">
          {ITEM_IMAGE[id] ? <img className="bthumb" src={ITEM_IMAGE[id]} alt="" /> : <span className="bthumb" />}
          <div>
            <b>{ITEMS[id].name}{(s.items[id] ?? 0) > 0 && <em>库存 {s.items[id]}</em>}</b>
            <span className="dim">{statLine(ITEMS[id].bonus)}{ITEMS[id].realm ? `　需${REALMS[ITEMS[id].realm]}` : ''}</span>
            {ITEMS[id].spec && !itemSpecReady(s, id) && (
              <span className="bad">要有专精「{SPECS[ITEMS[id].spec!].name}」的好汉才会打，如{specMasters(ITEMS[id].spec!)}</span>
            )}
          </div>
          <button disabled={!canForge(s, id)} onClick={() => act((g) => forge(g, id))}>
            打造<small>{formatRes(itemCost(s, id))}</small>
          </button>
        </div>
      ))}
      <p className="dim note">战功只能下山厮杀挣得。打好的兵甲到「好汉」里穿戴。</p>
    </Section>
  )
}

// ---------- 出征准备 ----------

const CN_NUM = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十']

/** 路线图上沿一条 S 形小路摆的几个站点（百分比坐标），从山门出发、到头目为止 */
const ROUTE_STOPS: [number, number][] = [[30, 86], [62, 72], [36, 56], [66, 40], [40, 24], [64, 10]]
const ROUTE_PATH = 'M30 86 C 50 84, 70 80, 62 72 S 28 62, 36 56 S 74 46, 66 40 S 34 30, 40 24 S 66 16, 64 10'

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
  return out.slice(0, ROUTE_STOPS.length)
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
  return (
    <>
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
        <div className={`route ${open ? '' : 'locked'}`} style={{ backgroundImage: `url(${MAP_IMAGE[pick]})` }}>
          <svg className="trail" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden><path d={ROUTE_PATH} /></svg>
          {routeKinds(pick).map((k, i) => {
            const kinds = routeKinds(pick)
            const [x, y] = ROUTE_STOPS[i === kinds.length - 1 ? ROUTE_STOPS.length - 1 : i]
            return <span key={i} className={`stop s-${k}`} style={{ left: `${x}%`, top: `${y}%` }}><TileMark kind={k} /></span>
          })}
        </div>
      </div>
      <div className="brief">
        <h3>第{CN_NUM[n]}章 · {open ? m.name : '？？？'}{s.mapsCleared[pick] && <em>已通</em>}</h3>
        <p>{open ? m.desc : `需先打通${MAPS[m.requires!].name}。`}</p>
        <div className="kv">
          <span>出战</span><b className={party(s).length ? '' : 'bad'}>{party(s).length} 人</b>
          <span>干粮</span><b>携带 {r} / 库存 {Math.floor(s.res.ration)}</b>
        </div>
        <input
          type="range" min={0} max={Math.max(maxRation, 1)} value={r} disabled={maxRation === 0}
          style={{ ['--fill' as string]: `${(r / Math.max(maxRation, 1)) * 100}%` }}
          onChange={(e) => { setRation(+e.target.value); haptic.tap() }}
        />
        <p className="dim note">每走一步吃一份。吃完之后每一步都会掉血。最多带 {BALANCE.maxRation} 份。</p>
        {party(s).length === 0 && <p className="bad note">还没有出战的好汉，先去「好汉」里点将。</p>}
        <button className="accent big wide" disabled={!canStart(s, pick, r)} onClick={() => act((g) => startExpedition(g, pick, r))}>
          出征<small>消耗 干粮 {r}</small>
        </button>
      </div>
    </>
  )
}

// ---------- 出征 ----------

const TILE_KIND: Record<string, TileKind> = { c: 'chest', h: 'spring', e: 'event' }

function ExpeditionView({ s, onBattle, locked }: { s: GameState; onBattle: (b: BattleView) => void; locked: boolean }) {
  const e = s.expedition!
  const map = MAPS[e.mapId]
  const team = party(s)
  const [found, setFound] = useState<{ kind: 'chest' | 'spring' | 'event'; text: string } | null>(null)

  const go = (dx: number, dy: number) => {
    if (locked) return
    const r = act((g) => move(g, dx, dy))
    const hit = r.kind === 'chest' || r.kind === 'spring' || r.kind === 'event'
    setFound(hit ? { kind: r.kind as 'chest' | 'spring' | 'event', text: r.text ?? '' } : null)
    if (r.kind === 'chest') { sfx.forge(); haptic.thud() }
    if (r.battle) onBattle({ result: r.battle, mapId: map.id, after: r.wiped ? '全军覆没。战利品尽失。' : r.text })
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

  const w = map.grid[0].length
  return (
    <>
      <header className="exphead" style={{ backgroundImage: `linear-gradient(#0a0e18b0, #0a0e18f0), url(${MAP_IMAGE[map.id]})` }}>
        <h1><i className="cloud l" />探索 · {map.name}<i className="cloud r" /></h1>
        <div className="expinfo">
          <span><ResIcon id="ration" />干粮 <b className={e.ration === 0 ? 'bad' : ''}>{e.ration}</b></span>
          <span><Icon name="chest" />行囊 <b>{formatRes(e.loot) || '空'}</b></span>
        </div>
      </header>
      <main className="scroll">
        <div className="map" style={{ gridTemplateColumns: `repeat(${w}, 1fr)` }}>
          {map.grid.flatMap((row, y) => [...row].map((ch, x) => {
            const k = key(x, y)
            const here = e.x === x && e.y === y
            const near = Math.abs(e.x - x) + Math.abs(e.y - y) === 1
            if (!e.seen[k]) return <div key={k} className="tile fog" />
            const tex = { backgroundImage: `url(${tileTexture(ch === '#', x, y)})` }
            if (ch === '#') return <div key={k} className="tile wall"><i className="tex" style={{ ...tex, filter: MAP_TINT[map.id] }} /></div>
            const cleared = e.cleared[k]
            const foe = map.legend[ch] && !cleared
            const kind: TileKind | null = foe ? (ch === map.boss ? 'boss' : 'foe') : ch === 'S' ? 'gate' : cleared ? null : TILE_KIND[ch] ?? null
            return (
              <div key={k} className={`tile floor ${near ? 'near' : ''} ${here ? 'here' : ''}`} onClick={near ? () => go(x - e.x, y - e.y) : undefined}>
                <i className="tex" style={{ ...tex, filter: MAP_TINT[map.id] }} />
                {kind && <TileMark kind={kind} />}
                {here && <TileMark kind="me" />}
              </div>
            )
          }))}
        </div>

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
            <TileMark kind={found.kind} />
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
    </>
  )
}

// ---------- 战斗回放 ----------

// 站位：百分比坐标，x 从各自一侧算起，y 从场景底部算起
const ALLY_SLOTS = { front: [[21, 7], [27, 21]], back: [[1, 7], [8, 21]] }
const FOE_SLOTS = [[26, 6], [2, 6], [36, 22], [13, 22]]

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

  const placed = (() => {
    const used = { front: 0, back: 0 }
    let foe = 0
    return result.units.map((u) => {
      if (u.side === 1) return FOE_SLOTS[foe++ % FOE_SLOTS.length]
      const slots = ALLY_SLOTS[u.row]
      return slots[used[u.row]++ % slots.length]
    })
  })()

  return (
    <div className="overlay">
      <div className="scene" style={{ backgroundImage: `url(${MAP_IMAGE[mapId]})` }}>
        {result.units.map((u) => {
          const [x, y] = placed[u.idx]
          const hit = last?.hits.find((h) => h.target === u.idx)
          const acting = last?.actor === u.idx
          const dead = hp[u.idx] <= 0
          const size = spriteOf(u.key)?.size ?? 38
          return (
            <div
              key={u.idx}
              className={`actor ${u.side ? 'foe' : 'ally'} ${dead ? 'dead' : ''}`}
              style={{ [u.side ? 'right' : 'left']: `${x}%`, bottom: `${y}%`, height: `${size}%`, zIndex: 100 - y }}
            >
              <div className="tag">
                <span>{u.name}</span>
                <div className={`bar ${u.side ? 'foehp' : 'hp'}`}><i style={{ width: `${(hp[u.idx] / u.maxHp) * 100}%` }} /></div>
              </div>
              <div key={acting ? `a${step}` : hit ? `h${step}` : 'idle'} className={`body ${acting ? (last?.skill ? 'cast' : 'lunge') : ''} ${hit && hit.amount > 0 ? 'hurt' : ''}`}>
                <Sprite id={u.key} />
              </div>
              {hit && <b key={step} className={`pop ${hit.amount < 0 ? 'good' : 'bad'}`}>{hit.amount < 0 ? `+${-hit.amount}` : `-${hit.amount}`}</b>}
            </div>
          )
        })}
        {last?.skill && <div key={step} className="skillname">{last.skill}</div>}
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

// 每座建筑在全景里的位置：[横向中心 %, 离地 %, 宽度 %]
// 全景里从远到近的叠放顺序；每层何时出现由 show 决定
const JOB_OF: Record<string, JobId> = { field1: 'farmer', lumber: 'woodcutter', mine: 'miner', array: 'gatherer' }
/** 全景里从远到近（从上到下）的叠放顺序；每层何时出现由建造情况决定 */
/** 全景里从远到近（从上到下）的叠放顺序，与 art-src/camp2/plan.py 的 LAYER_ORDER 一致 */
const LAYER_ORDER = [
  'scouts', 'pass6', 'innN', 'guardpost', 'innE', 'council', 'butcher', 'innW', 'stockade3', 'banner', 'clinic', 'hall', 'kitchen', 'feast', 'seal',
  'tree', 'court', 'hut4', 'hut1', 'pass3', 'stockade4', 'works', 'scribe', 'naval2', 'ledger', 'hut2', 'hut5', 'array', 'hut3', 'lumber', 'hut6',
  'firearm', 'forge', 'pass4', 'naval4', 'masonry', 'pass2', 'field1', 'brewery', 'pass5', 'pass1', 'stockade2', 'stable', 'mine', 'stockade1',
  'tailor', 'granary', 'stele', 'relay', 'shipyard', 'gate', 'naval3', 'naval1',
]
/** 已经出现在全景里的图层：建筑按建了几座，桃树和石碑按剧情 */
function sceneLayers(s: GameState): string[] {
  return LAYER_ORDER.filter((id) => {
    if (id === 'tree' || id === 'stele') return !!s.landmarks[id]
    const b = spotBuilding(id)
    return !!b && s.buildings[b] >= spotIndex(id)
  })
}

const CREW_STYLE = crewCss()
/** 走一步大约前进自身身高的 0.4 倍，按这个算挑夫走一趟要多久，免得脚底打滑 */
const PORTER_STRIDE_MS = cycleMs('porter') / 2

/** 一个干活的小人。外层定位到脚底，里面依次是：左右挪动、转身、砸中时一沉、换帧 */
function Worker({ id, type, x, y, flip, walk }: { id: string; type: string; x: number; y: number; flip: boolean; walk?: boolean }) {
  const meta = WORKER_META[type]
  const motion = WORKER_MOTION[type]
  if (!meta || !motion) return null
  const r = jitter(id)
  const speed = walk ? 1 : 0.88 + r * 0.26 // 每人快慢略有不同
  const dur = `${((cycleMs(type) * speed) / 1000).toFixed(2)}s`
  const delay = `${(-r * cycleMs(type) * speed / 1000).toFixed(2)}s`
  const origin = `${meta.ax * 100}% 100%`
  return (
    <i
      className="crew"
      style={{ left: `${x}%`, top: `${y}%`, height: `${WORKER_HEIGHT * meta.h}%`, aspectRatio: meta.aspect, transform: `translate(${-meta.ax * 100}%, -100%)` }}
    >
      <i className={`crew-m${motion.roam ? ' roam' : ''}`} style={motion.roam ? { ['--roam' as string]: motion.roam * (flip ? -1 : 1), animationDuration: `${7 + r * 4}s`, animationDelay: `${-r * 9}s` } : undefined}>
        <i
          className={`crew-t${motion.turn ? ' turn' : ''}`}
          style={{ transformOrigin: origin, transform: flip ? 'scaleX(-1)' : undefined, ...(motion.turn ? { animationDuration: `${14 + r * 10}s`, animationDelay: `${-r * 20}s` } : {}) }}
        >
          <i className="crew-b" style={{ transformOrigin: origin, animation: motion.impact !== undefined ? `crew-s-${type} ${dur} ${delay} infinite` : undefined }}>
            <img
              className="crew-strip"
              src={WORKER_SHEET[type]}
              alt=""
              draggable={false}
              style={{ width: `${meta.frames * 100}%`, animation: `crew-f-${type} ${dur} ${delay} infinite step-end` }}
            />
          </i>
        </i>
      </i>
    </i>
  )
}

/** 一套全景：底图加已经建成的建筑图层 */
function Scenery({ art, layers, s, badges, picked }: { art: CampArt; layers: string[]; s: GameState; badges?: boolean; picked?: string | null }) {
  return (
    <>
      <img className="base" src={art.base} alt="" draggable={false} />
      {layers.map((id) => {
        if (!art.layout[id]) return null // 这一套全景还没画这座建筑
        const [x, y, w] = art.layout[id]
        const job = JOB_OF[id]
        return (
          <div key={id} className={id === picked ? 'bld sel' : 'bld'} style={{ left: `${x}%`, top: `${y}%`, width: `${w}%` }}>
            <img src={art.layer[id]} alt="" draggable={false} />
            {badges && job && s.jobs[job] > 0 && <i>{s.jobs[job]}</i>}
          </div>
        )
      })}
      {picked && layers.includes(picked) && CAMP_OUTLINE[picked] && CAMP_OUTLINE_LAYOUT[picked] && (
        <img
          key={`sel-${picked}`}
          className="selring"
          src={CAMP_OUTLINE[picked]}
          alt=""
          draggable={false}
          style={{ left: `${CAMP_OUTLINE_LAYOUT[picked][0]}%`, top: `${CAMP_OUTLINE_LAYOUT[picked][1]}%`, width: `${CAMP_OUTLINE_LAYOUT[picked][2]}%` }}
        />
      )}
    </>
  )
}

/** 上一次看全景时的倍数和位置：切到别的页再回来，画面还在原处 */
let savedView: View | null = null
/** 全景底图的像素宽度，用来算最大能放大到几倍 */
const CAMP_IMAGE_WIDTH = 1536

/**
 * 全景的缩放与拖动，按手游的手感来：单指拖、双指捏、滚轮缩放、双击平滑回到默认。
 * 拖出边界会越拉越沉，松手弹回；甩一下会带惯性滑一段；惯性滑动中点一下只是停住，不会误开地点。
 * 直接改画面的 transform，不触发重画
 */
function usePanZoom() {
  const frame = useRef<HTMLDivElement>(null)
  const world = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const f = frame.current, w = world.current
    if (!f || !w) return
    // 画框铺满整屏（竖的），全景按宽高比盖满它，左右多出来的部分拖着看
    const size = () => [f.clientWidth, f.clientHeight] as const
    let wd: World = [1, 1]
    const max = () => zoomMax(wd[0], CAMP_IMAGE_WIDTH)
    /** 手指拖出来的原始画面，可以越界；屏幕上显示的是它经过橡皮筋压缩后的样子 */
    let raw: View = savedView ?? { k: 0, x: 0, y: 0 }
    /** 双指捏合的中心，越界的倍数绕着它压缩和回弹 */
    let anchor = { x: 0, y: 0 }
    const show = () => {
      const [fw, fh] = size()
      const v = elasticView(raw, fw, fh, max(), anchor.x, anchor.y, wd)
      savedView = settleView(raw, fw, fh, max(), anchor.x, anchor.y, wd)
      w.style.transform = `translate(${v.x.toFixed(2)}px, ${v.y.toFixed(2)}px) scale(${v.k.toFixed(4)})`
      w.style.setProperty('--lbl', labelZoom(v.k).toFixed(4))
    }
    const fit = () => {
      const [fw, fh] = size()
      if (!fw || !fh) return
      const next = coverWorld(fw, fh, CAMP_ASPECT)
      // 画框大小变了（转屏、改窗口）就重新对准正中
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
    const stop = () => { cancelAnimationFrame(anim); anim = 0 }
    const step = (last: number) => (now: number) => {
      const dt = Math.min(32, now - last)
      const [fw, fh] = size()
      const m = max()
      const ease = 1 - Math.exp(-dt / SPRING_MS)
      if (target) {
        raw = { k: raw.k + (target.k - raw.k) * ease, x: raw.x + (target.x - raw.x) * ease, y: raw.y + (target.y - raw.y) * ease }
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
    const flyTo = (v: View) => { target = v; vel = { x: 0, y: 0 }; animate() }

    const pts = new Map<number, { x: number; y: number }>()
    let dragging = false
    let moved = 0
    /** 最近几帧手指的位置，用来算松手时的甩动速度 */
    let trail: { t: number; x: number; y: number }[] = []
    const local = (e: { clientX: number; clientY: number }) => {
      const r = f.getBoundingClientRect()
      return { x: e.clientX - r.left, y: e.clientY - r.top }
    }
    const down = (e: PointerEvent) => {
      if (pts.size === 0) {
        // 惯性还在滑时按下去：只是把画面停住，这一下不算点击
        const flinging = anim !== 0 && Math.hypot(vel.x, vel.y) > 0.15
        stop()
        target = null
        vel = { x: 0, y: 0 }
        dragging = flinging
        moved = 0
        trail = []
      }
      pts.set(e.pointerId, local(e))
    }
    const move = (e: PointerEvent) => {
      const prev = pts.get(e.pointerId)
      if (!prev) return
      const p = local(e)
      if (pts.size === 1) {
        moved += Math.abs(p.x - prev.x) + Math.abs(p.y - prev.y)
        // 挪动超过几个点才算拖，否则当成点地点
        if (!dragging && moved > 8) { dragging = true; f.setPointerCapture(e.pointerId) }
        if (dragging) {
          raw = { k: raw.k, x: raw.x + p.x - prev.x, y: raw.y + p.y - prev.y }
          trail.push({ t: e.timeStamp, x: p.x, y: p.y })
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
    // 拖完松手时浏览器还会补一个点击，吃掉它，免得误开地点面板
    const click = (e: MouseEvent) => {
      if (dragging) { e.stopPropagation(); e.preventDefault(); dragging = false }
    }
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      stop()
      const p = local(e)
      const [fw, fh] = size()
      raw = zoomAt(settleView(raw, fw, fh, max(), fw / 2, fh / 2, wd), raw.k * Math.exp(-e.deltaY * 0.002), p.x, p.y, fw, fh, max(), wd)
      show()
    }
    const dbl = () => { const [fw, fh] = size(); anchor = { x: fw / 2, y: fh / 2 }; flyTo(defaultView(fw, fh, max(), wd)) }
    f.addEventListener('pointerdown', down)
    f.addEventListener('pointermove', move)
    f.addEventListener('pointerup', up)
    f.addEventListener('pointercancel', up)
    f.addEventListener('click', click, true)
    f.addEventListener('wheel', wheel, { passive: false })
    f.addEventListener('dblclick', dbl)
    return () => {
      stop()
      ro.disconnect()
      f.removeEventListener('pointerdown', down)
      f.removeEventListener('pointermove', move)
      f.removeEventListener('pointerup', up)
      f.removeEventListener('pointercancel', up)
      f.removeEventListener('click', click, true)
      f.removeEventListener('wheel', wheel)
      f.removeEventListener('dblclick', dbl)
    }
  }, [])
  return { frame, world }
}

function CampScene({ s, onPick, picked, full, children }: { s: GameState; onPick: (spot: string) => void; picked?: string | null; full?: boolean; children?: React.ReactNode }) {
  const total = Object.values(s.buildings).reduce((a, b) => a + b, 0)
  const layers = sceneLayers(s)
  const crew = s.seized ? campCrew(s, layers) : []
  const [px0, px1, py] = PORTER_PATH
  // 走一趟需要的步数 × 每步时长，来回各一趟
  const porterMeta = WORKER_META.porter
  const stepWidth = ((WORKER_HEIGHT / porterMeta.h) * 0.4) / CAMP_ASPECT // 一步的长度，占全景宽度的百分比
  const walkMs = ((px1 - px0) / stepWidth) * PORTER_STRIDE_MS
  const cal = calendar(s.time)
  const art = CAMP_ART[cal.season]
  const night = CAMP_NIGHT[cal.season]
  const { frame, world } = usePanZoom()
  return (
    <div className={`campscene ${s.seized ? 'lit' : ''}${full ? ' full' : ''}`}>
      <div className="campframe" ref={frame}>
      <div className="campworld" ref={world}>
      <Scenery art={art} layers={layers} s={s} badges picked={picked} />
      {/* 夜景是另画的一整套，按天色淡入盖在白天上面；没画夜景的季节退回到把白天压暗 */}
      {night
        ? cal.dark > 0 && <div className="nightart" style={{ opacity: cal.dark }}><Scenery art={night} layers={layers} s={s} badges /></div>
        : <div className="night" style={{ opacity: cal.dark }} />}
      <style>{CREW_STYLE}</style>
      <div className="crewlayer" style={{ filter: `brightness(${(1 - 0.62 * cal.dark).toFixed(2)}) saturate(${(1 - 0.45 * cal.dark).toFixed(2)})` }}>
      {crew.map(({ key, ...w }) => <Worker key={key} id={key} {...w} />)}
      {s.seized && s.population > 0 && (
        <div className="porter" style={{ ['--dx' as string]: px1 - px0, animationDuration: `${(walkMs * 2) / 1000}s` }}>
          <div className="porter-turn" style={{ left: `${px0}%`, top: `${py}%`, animationDuration: `${(walkMs * 2) / 1000}s` }}>
            <Worker id="porter" type="porter" x={0} y={0} flip={false} walk />
          </div>
        </div>
      )}
      </div>
      {sceneSpots(s).map(({ spot, state }) => {
        const [x0, y0, x1, y1] = SPOTS[spot]
        return (
          <button
            key={spot}
            className={`spot ${state} s-${spot}${spot === picked ? ' sel' : ''}${layers.includes(spot) ? '' : ' bare'}`}
            style={{ left: `${x0}%`, top: `${y0}%`, width: `${x1 - x0}%`, height: `${y1 - y0}%` }}
            onClick={() => onPick(spot)}
            aria-label={spotName(spot)}
          >
            {state === 'plan' ? <span><Icon name="plus" />{spotName(spot)}</span> : spotLabeled(spot) && <em>{spotName(spot)}</em>}
          </button>
        )
      })}
      </div>
      </div>
      {children}
      {s.seized && (
        <div className="caption">
          <span className="almanac">{cal.year} · {SEASON_NAME[cal.season]} · {cal.shichen}</span>
          <span>{total === 0 ? '火并之后，一片焦土。点标记开始营造。' : `屋舍 ${total} 座　流民 ${s.population} 人${s.heroes.length ? `　好汉 ${s.heroes.length} 人` : ''}`}</span>
          {full && <span className="more"><Icon name="chev" />下滑看寨中事务</span>}
        </div>
      )}
    </div>
  )
}

/** 点了全景里的某个地点后弹出的面板：看介绍、建造、派人、去对应的页面 */
function PlaceSheet({ s, place, onClose, onGo }: { s: GameState; place: string; onClose: () => void; onGo: (t: Tab) => void }) {
  const b = spotBuilding(place)
  const lm = LANDMARKS[place]
  const def = b ? BUILDINGS[b] : null
  const job = b ? JOB_ORDER.find((j) => JOBS[j].building === b) : undefined
  const icon = b ? buildingImage(b) : lm?.icon ? LANDMARK_IMAGE[lm.icon] : undefined
  const built = b ? s.buildings[b] : 0
  const go: Partial<Record<BuildingId, [Tab, string]>> = { hall: ['heroes', '招纳好汉'], forge: ['forge', '打造兵甲'], gate: ['gate', '下山出征'] }
  return (
    <div className="sheet-bg" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="item plain">
          {icon && <img className="bthumb" src={icon} alt="" />}
          <div>
            <b>{spotName(place)}{b && def!.max > 1 && built > 0 && <em>{built} 座</em>}</b>
            <span className="dim">{lm ? lm.text(s) : def!.desc}</span>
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
              <button disabled={s.jobs[job] < 1} onClick={() => act((g) => assign(g, job, -1))} aria-label="减一人"><Icon name="minus" /></button>
              <b>{s.jobs[job]}</b>
              <button disabled={idlePop(s) < 1} onClick={() => act((g) => assign(g, job, 1))} aria-label="加一人"><Icon name="plus" /></button>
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
        <button className="ghost" style={{ marginTop: 8 }} onClick={onClose}>合上</button>
      </div>
    </div>
  )
}

// ---------- 剧情与来客 ----------

function StoryCard({ art, kicker, title, text, children }: { art: string; kicker: string; title: string; text: string; children: React.ReactNode }) {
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
      </div>
      <footer className="pad">{children}</footer>
    </div>
  )
}

function VisitorOverlay({ s, onClose }: { s: GameState; onClose: () => void }) {
  const v = currentVisitor(s)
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
      <StoryCard art={shown.art} kicker="来客" title={shown.title} text={result}>
        <button className="accent big" onClick={onClose}>继续</button>
      </StoryCard>
    )
  }
  return (
    <StoryCard art={shown.art} kicker="来客" title={shown.title} text={shown.text}>
      {shown.options.map((o, i) => (
        <button key={i} className={i === 0 ? 'accent' : ''} disabled={!canChoose(s, o)} onClick={() => setResult(act((g) => chooseVisitor(g, i)) ?? '')}>
          {o.label}
          {(o.cost || o.hint) && <small>{[o.cost && `花费 ${formatRes(o.cost)}`, o.hint].filter(Boolean).join('　')}</small>}
        </button>
      ))}
      <button className="ghost" style={{ margin: '4px auto 0' }} onClick={onClose}>让他们再等等</button>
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
      </div>
      <footer className="pad"><button className="big" onClick={onClose}>合上</button></footer>
    </div>
  )
}
