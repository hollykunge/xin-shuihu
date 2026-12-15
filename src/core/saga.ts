// 主线：好汉什么时候出现、怎么上山，照原著的回目来。
// 六种上山的路数：随寨（开局就在）、打下一处归附、阵前擒将、路上撞见（见 events.ts 的 join）、派人去请（差事）、走投无路来投。
// 还没做出地图的那些回目（清风寨、江州、大名府……）里的好汉不在这里，暂时仍旧「闻名来投」。
import { addHeat, isAway, joinHero, party, say } from './camp'
import { HEROES, MAPS, SAGA_HEROES, WANTED } from './data'
import type { GameState, Hero } from './types'

/** 这件事办过了没有（上山的一幕、差事、打退的官兵都记在 saga 里） */
export const done = (s: GameState, id: string) => s.saga[id] !== undefined
const mark = (s: GameState, id: string) => { s.saga[id] = s.time }
const here = (s: GameState, who: string) => s.heroes.find((h) => h.who === who)

export interface Arc {
  id: string
  title: string
  text: string
  /** 应下之后的一段话 */
  after: string
  heroes: string[]
  when: (s: GameState) => boolean
  /** 走投无路来投的可以不收；不填就是随寨、归附、擒将这类推不掉的 */
  optional?: true
  /** 应下那个按钮上的字 */
  ok?: string
  /** 走漏多少风声；不填就照各人的案底加起来 */
  heat?: number
  /** 别的后果 */
  run?: (s: GameState) => void
}

/** 不收的人过多久再来问一回（秒） */
export const ARC_RETRY = 600

export const ARCS: Arc[] = [
  {
    id: 'linchong', title: '豹子头林冲', heroes: ['linchong'], heat: 0, ok: '请林教头坐下',
    when: (s) => s.seized,
    text: '火并那一夜，头一个拔刀的不是你，是林冲。\n\n他原是东京八十万禁军教头，叫高太尉害得家破人亡，刺配沧州，雪夜里上的梁山。王伦嫌他本事大，一直不肯容他。\n\n天亮时，他把王伦那把交椅扶正了，自己却不坐，回头看着你。',
    after: '"今日林冲不为自己，"他说，"只要山寨有个肯容人的主。"\n\n你坐了那把交椅。林冲在下首坐了。',
  },
  {
    id: 'zhugui', title: '旱地忽律朱贵', heroes: ['zhugui'], heat: 0, ok: '留他照旧看店',
    when: (s) => s.buildings.array > 0,
    text: '山下酒店重新挑起了酒旗。掌柜的还是朱贵，王伦在的时候他就在这里，专一探听往来客商。\n\n他把账本和一张鹊画弓摆在柜上。"寨主换了，店还是这家店。要我走，我这就走。"',
    after: '朱贵把弓挂回了墙上。往后有好汉来投，还是他那一枝响箭，船就从芦苇里划出来。',
  },
  {
    id: 'qixing', title: '七星聚义', heroes: ['wuyong', 'gongsunsheng', 'liutang', 'ruanxiaoer', 'ruanxiaowu', 'ruanxiaoqi'], heat: 35, ok: '排定座次',
    when: (s) => s.buildings.hall > 0,
    text: '聚义厅立起来那天，跟你一起在黄泥冈上取了生辰纲的弟兄们都到齐了：教书的吴用，会法术的公孙胜，赤发鬼刘唐，石碣村打鱼的阮家三兄弟。\n\n十万贯金珠宝贝是蔡太师的寿礼。事发了，白胜叫官府拿进了济州大牢，供出了你们，这才一路逃上梁山。\n\n吴用说："济州府不会善罢甘休。"',
    after: '众人按次序坐下。厅上一共八把交椅，还空着许多。\n\n官府已经知道生辰纲的人上了梁山。',
  },
  {
    id: 'baisheng', title: '白日鼠白胜', heroes: ['baisheng'], heat: 5, ok: '叫他坐下',
    when: (s) => done(s, 'errand:jail'),
    text: '白胜是叫人背上山的，两条腿在牢里打坏了。他不敢进厅，跪在门外。\n\n"是我供出来的，"他说，"打不过了。"',
    after: '你叫人扶他起来。"换了我，也未必扛得住。"\n\n他哭了一场，后来养好了腿，做了山寨的探子。',
  },
  {
    id: 'yangxiong', title: '杨雄石秀来投', heroes: ['yangxiong', 'shixiu'], heat: 10, ok: '收下，发兵祝家庄',
    when: (s) => s.buildings.gate > 0,
    text: '两条汉子从山下酒店上来，一个面色微黄，一个眉眼精细：蓟州的病关索杨雄、拼命三郎石秀。\n\n他们本是三个人来投梁山。路过祝家店，同行的时迁偷吃了店里一只报晓的鸡，叫庄上拿了去。祝家庄放出话来：正要捉梁山泊的贼，解上州里请赏。',
    after: '你留下了两人。吴用说，祝家庄早晚要打，不如就趁这个由头。\n\n出征里多了一处去处：祝家庄。',
  },
  {
    id: 'dengzhou', title: '登州来的一伙人', heroes: ['xiezhen', 'xiebao', 'sunxin', 'gudasao', 'yuehe'], optional: true, heat: 20, ok: '收下，叫他们去做内应',
    when: (s) => (s.marches.altar ?? 0) > 0 || !!s.mapsCleared.altar,
    text: '登州的猎户解珍、解宝，叫毛太公赖了一只大虫，下在死牢里。开酒店的顾大嫂是他们表姐，同丈夫孙新、牢子乐和，劫了牢，连夜投梁山来。\n\n顾大嫂说，祝家庄的教师栾廷玉和她家伯伯是同门师兄弟。"我们扮作登州来的官军，进庄去做内应。"',
    after: '几个人换了衣甲，打着登州的旗号进了祝家庄。栾廷玉亲自开的庄门。\n\n再打祝家庄，里头有自己人了。',
  },
  {
    id: 'zhujia', title: '祝家庄之后', heroes: ['shiqian', 'husanniang', 'liying'], heat: 0, ok: '都留下',
    when: (s) => !!s.mapsCleared.altar,
    text: '庄子破了。时迁从后院的柴房里放了出来，瘦了一圈，头一句话是问那只鸡。\n\n扈家庄的一丈青扈三娘在阵前叫林冲活捉了，押在山上。李家庄的扑天雕李应两不相帮，庄子却叫人一把火烧了，一家老小已经接上了山。\n\n三个人都在厅前等你发话。',
    after: '时迁坐了末位。李应长叹一声，也坐下了。扈三娘一言不发，接了你递过去的双刀。',
  },
  {
    id: 'leave', title: '公孙胜告假', heroes: [], ok: '送他下山',
    when: (s) => done(s, 'zhujia') && !!here(s, 'gongsunsheng'),
    text: '庆功酒吃到一半，公孙胜起身告假。"贫道离家日久，老母在蓟州无人侍奉。回乡看一看，百日便回。"',
    after: '他背着松文古定剑下了山。\n\n百日过去，人没有回来。',
    run: (s) => {
      const h = here(s, 'gongsunsheng')
      if (h) { h.away = true; h.inParty = false }
    },
  },
  {
    id: 'back', title: '公孙胜回山', heroes: [], ok: '接他上山',
    when: (s) => done(s, 'errand:fetch'),
    text: '去蓟州的人在二仙山下找着了公孙胜。他师父罗真人起先不肯放人，磨了三日才点头，临行传了他五雷天心正法。',
    after: '公孙胜回到山上，剑还是那口剑，人比去时沉静了些。',
    run: (s) => {
      const h = here(s, 'gongsunsheng')
      if (h) delete h.away
    },
  },
  {
    id: 'chaijin', title: '小旋风柴进', heroes: ['chaijin'], ok: '请柴大官人上山',
    when: (s) => !!s.mapsCleared.valley,
    text: '柴进是从枯井里吊上来的，只剩一口气。他是后周柴世宗的子孙，家里供着太祖皇帝赐的丹书铁券，江湖上落难的好汉都投过他的庄子。\n\n庄子没了，叔叔叫高廉的妻舅活活气死了。他哪里也去不得了。',
    after: '柴进养了一个月的伤，从此管山寨的钱粮。\n\n前朝的皇族上了梁山，东京坐不住了。',
  },
  {
    id: 'xuning', title: '金枪手徐宁', heroes: ['xuning'], heat: 10, ok: '请徐教师上山',
    when: (s) => done(s, 'errand:armor'),
    text: '时迁从东京回来了，背上一只红羊皮匣子，里头是徐宁家祖传四代的雁翎锁子甲。\n\n徐宁一路追着这副甲，追到了梁山泊。等他明白过来，一家老小已经先接上了山。汤隆上前赔罪："哥哥，连环马只有你的钩镰枪破得。"',
    after: '徐宁骂了汤隆半日，到底留下了。他挑了五百个身强力壮的，日夜教钩镰枪法。\n\n连环马再来，有破法了。',
  },
  {
    id: 'lingzhen', title: '轰天雷凌振', heroes: ['lingzhen'], heat: 0, ok: '留下他的炮',
    when: (s) => done(s, 'camp:huyan'),
    text: '连环马破了，呼延灼一个人骑着踢雪乌骓，往青州去了。\n\n他带来的炮手凌振叫水军从船上拖下水，活捉上山。此人是东京甲仗库的副使，天下第一个炮手。',
    after: '你亲手给他解了绑。凌振说："但凭寨主差遣。"',
  },
  {
    id: 'sanshan', title: '三山聚义', heroes: ['luzhishen', 'yangzhi', 'wusong'], heat: 0, ok: '合兵打青州',
    when: (s) => done(s, 'camp:huyan'),
    text: '呼延灼投了青州慕容知府，借了兵来打桃花山。桃花山去求二龙山，二龙山上下来三个人：花和尚鲁智深、青面兽杨志、行者武松。\n\n三个人打不下青州，鲁智深说："洒家只服梁山泊。请他们来，一同打城。"',
    after: '三山的人马同梁山合在了一处。\n\n出征里多了一处去处：青州。',
  },
  {
    id: 'qingzhou', title: '双鞭呼延灼', heroes: ['huyanzhuo', 'sunerniang', 'zhangqing', 'caozheng'], heat: 30, ok: '请呼延将军坐下',
    when: (s) => !!s.mapsCleared.backhill,
    text: '呼延灼连人带马陷在坑里，叫挠钩搭了上来。你喝退左右，亲手给他解了绑。\n\n"将军折了官家的连环马，回京也是一个死。"\n\n二龙山的张青、孙二娘两口子，还有杀牲口的曹正，也跟着鲁智深他们一起到了。',
    after: '呼延灼想了很久。"不是呼延灼不忠于国，实在是没有路了。"\n\n三山的头领都上了梁山。',
  },
]

export { SAGA_HEROES }

/** 眼下该上演的一幕；不收的人过一阵再来 */
export function nextArc(s: GameState): Arc | null {
  return ARCS.find((a) => !done(s, a.id) && a.when(s) && !(s.saga[`no:${a.id}`] !== undefined && s.time - s.saga[`no:${a.id}`] < ARC_RETRY)) ?? null
}

/** 应下这一幕：人上山，风声照算 */
export function acceptArc(s: GameState, a: Arc) {
  let heat = 0
  for (const id of a.heroes) {
    const d = HEROES.find((x) => x.id === id)
    if (!d || here(s, id)) continue
    joinHero(s, d, d.cls, false)
    heat += WANTED[id]?.heat ?? 0
  }
  heat = a.heat ?? heat
  if (heat) {
    addHeat(s, heat)
    say(s, `${a.title}：官府听到了风声（风声 +${heat}）。`)
  }
  a.run?.(s)
  mark(s, a.id)
}

export function declineArc(s: GameState, a: Arc) {
  mark(s, `no:${a.id}`)
}

// ---------- 地图的由头和破法 ----------

/** 要先有这一幕，这处才去得 */
const MAP_GATE: Record<string, string> = { altar: 'yangxiong', backhill: 'sanshan' }
export const mapOpen = (s: GameState, mapId: string) => !MAP_GATE[mapId] || done(s, MAP_GATE[mapId])

export interface MapKey {
  ok: (s: GameState) => boolean
  /** 没有破法时，头目的攻击和生命乘多少 */
  atk: number
  hp: number
  /** 开打时的一句话 */
  note: string
  /** 有了破法，开打时的一句话 */
  okNote: string
  /** 给玩家的指点 */
  hint: string
}

/** 每场大仗的破法，书里怎么破的就怎么破。没有破法也不是打不得，只是头目凶得多 */
export const MAP_KEYS: Record<string, MapKey> = {
  altar: {
    ok: (s) => done(s, 'dengzhou'), atk: 1.7, hp: 1.6,
    note: '盘陀路绕来绕去，栾廷玉以逸待劳，庄门关得铁桶一般。',
    okNote: '庄里火起，登州来的那伙人从里头砍开了庄门。',
    hint: '祝家庄：庄门从外头打不开，要有人进庄做内应。',
  },
  valley: {
    ok: (s) => party(s).some((h) => h.who === 'gongsunsheng' && h.hp > 0), atk: 2, hp: 1.3,
    note: '高廉拿剑一指，平地起了黑风，飞沙走石，对面不见人。',
    okNote: '公孙胜仗剑作法，一道金光，高廉的黑风散了。',
    hint: '高唐州：高廉会妖法，要公孙胜在阵上才破得了。',
  },
}

/** 这一处眼下为什么去不得；去得就是 null */
export function mapLocked(s: GameState, mapId: string): string | null {
  const req = MAPS[mapId].requires
  if (s.buildings.gate < 1) return '山门和渡船还没修起来。'
  if (req && !s.mapsCleared[req]) return `需先打通${MAPS[req].name}。`
  if (!mapOpen(s, mapId)) return mapId === 'altar' ? '眼下和那边还没有过节。山下酒店有人来报信，再作打算。' : '那边还没有动静。先把找上门来的官兵打退。'
  return null
}

/** 这一处的破法眼下缺不缺 */
export const keyMissing = (s: GameState, mapId: string) => (MAP_KEYS[mapId] && !MAP_KEYS[mapId].ok(s) ? MAP_KEYS[mapId] : null)

// ---------- 差事：派人下山去请 ----------

export interface Errand {
  id: string
  title: string
  text: string
  seconds: number
  open: (s: GameState) => boolean
  /** 非得这位好汉去；不填就是谁闲着谁去 */
  who?: string
  /** 山上要有这几位才办得成 */
  need?: string[]
}

export const ERRANDS: Errand[] = [
  {
    id: 'jail', title: '去济州大牢救白胜', seconds: 180,
    open: (s) => done(s, 'camp:hetao'),
    text: '白胜还押在济州大牢里。使些钱买通牢子，趁夜把人背出来。',
  },
  {
    id: 'fetch', title: '去蓟州请公孙胜', seconds: 300,
    open: (s) => !!here(s, 'gongsunsheng')?.away,
    text: '公孙胜回乡探母，一去不回。高廉的妖法只有他破得。',
  },
  {
    id: 'armor', title: '盗甲，赚徐宁上山', seconds: 240, who: 'shiqian', need: ['tanglong'],
    open: (s) => !!s.mapsCleared.valley && !!here(s, 'tanglong') && !here(s, 'xuning'),
    text: '汤隆献计：连环马要钩镰枪破，会使钩镰枪的只有他表哥徐宁。徐宁最爱一副祖传的雁翎甲，偷了甲，人就跟着来了。',
  },
]

export const errandDone = (s: GameState, id: string) => done(s, `errand:${id}`)
export const errandRunning = (s: GameState, id: string) => s.errands.find((e) => e.id === id)
/** 眼下摆在桌面上的差事：还没办、也没人在办的 */
export const openErrands = (s: GameState) => ERRANDS.filter((e) => !errandDone(s, e.id) && !errandRunning(s, e.id) && e.open(s))

/** 这件差事为什么还派不出去；派得出去返回 null */
export function errandBlocked(s: GameState, e: Errand): string | null {
  const name = (id: string) => HEROES.find((d) => d.id === id)?.name ?? id
  for (const id of [...(e.need ?? []), ...(e.who ? [e.who] : [])]) if (!here(s, id)) return `山上要有${name(id)}`
  if (!errandCrew(s, e).length) return s.expedition ? '人都在山下，等队伍回来' : '没有闲着的人'
  return null
}

/** 能去办这件差事的人：在山上、没别的差事；出征在外的不算 */
export function errandCrew(s: GameState, e: Errand): Hero[] {
  return s.heroes.filter((h) => !isAway(s, h) && !(s.expedition && h.inParty) && (!e.who || h.who === e.who))
}

export function startErrand(s: GameState, id: string, heroId: number): boolean {
  const e = openErrands(s).find((x) => x.id === id)
  const h = e && errandCrew(s, e).find((x) => x.id === heroId)
  if (!e || !h || errandBlocked(s, e)) return false
  h.inParty = false
  s.errands.push({ id, hero: h.id, left: e.seconds })
  say(s, `${h.name}下山去了：${e.title}。`)
  return true
}

/** 每秒调用：差事办完了就记一笔（倒计时在 camp.tick 里走，离线也算） */
export function sagaTick(s: GameState) {
  for (const r of s.errands.filter((x) => x.left <= 0)) {
    const h = s.heroes.find((x) => x.id === r.hero)
    mark(s, `errand:${r.id}`)
    say(s, `${h?.name ?? '下山的人'}回来了：${ERRANDS.find((e) => e.id === r.id)?.title ?? ''}，办成了。`)
  }
  s.errands = s.errands.filter((x) => x.left > 0)
}

// ---------- 议事：眼下该做什么 ----------

/** 主线眼下卡在哪一步，一句话说给玩家听 */
export function agenda(s: GameState): string[] {
  if (!s.seized) return []
  const out: string[] = []
  for (const id of ['altar', 'valley']) {
    const k = keyMissing(s, id)
    if (k && !s.mapsCleared[id] && (s.marches[id] ?? 0) > 0) out.push(k.hint)
  }
  if (here(s, 'gongsunsheng')?.away && !errandRunning(s, 'fetch')) out.push('公孙胜回乡未归，可以派人去请。')
  if (s.mapsCleared.valley && !here(s, 'xuning') && !done(s, 'camp:huyan')) {
    out.push(here(s, 'tanglong')
      ? '连环马要钩镰枪来破：汤隆说，他表哥徐宁会使。'
      : '连环马要钩镰枪来破。听说高唐州路上有个打铁的汉子，懂这门兵器。')
  }
  if (out.length) return out
  const steps: [boolean, string][] = [
    [s.buildings.hall < 1, '把聚义厅立起来，弟兄们才有地方坐。'],
    [s.buildings.gate < 1, '修起山门和渡船，才下得了山。'],
    [!s.mapsCleared.altar, '祝家庄扣着时迁，扬言要踏平梁山泊。'],
    [!s.mapsCleared.valley, '柴进陷在高唐州的死牢里。'],
    [!done(s, 'camp:huyan'), '高廉是高太尉的兄弟。东京点了呼延灼，连环马正在路上。'],
    [!s.mapsCleared.backhill, '呼延灼投了青州，三山的好汉等着合兵打城。'],
  ]
  const next = steps.find(([todo]) => todo)
  return next ? [next[1]] : ['三山聚义之后的事，还没有写到。']
}
