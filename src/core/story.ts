// 叙事：山寨志（里程碑剧情）与来客（带选择的小事件）。
// 只读写存档，不依赖界面；机器人和节奏测试不调用这里，所以不影响数值节奏。
import { addExp, addHeat, canAfford, fame, formatRes, gain, has, heroesInReach, joinHero, maxHeroes, pay, seatsTaken, popCap, say } from './camp'
import { BUILDINGS, CLASSES, FAME, HEAT, HEROES, SPECS, TRAITS, traitDesc, WANTED } from './data'
import { acceptArc, ARCS, declineArc, done, nextArc, sagaTick, type Arc } from './saga'
import { addGoodwill } from './estate'
import type { GameState, HeroDef, Res } from './types'

export interface Beat {
  id: string
  title: string
  text: string
  /** 配图标识：camp、地图 id 或建筑 id，由界面决定画什么 */
  art: string
  when: (s: GameState) => boolean
}

/** 升杏黄旗要有多少位好汉 */
export const FLAG_HEROES = 24

/** 六关八寨立齐、好汉坐满大半交椅，才配得上那四个字（第七十一回：排定座次，山顶立起「替天行道」杏黄旗） */
const flagReady = (s: GameState) =>
  s.buildings.hall > 0 && (['pass', 'stockade', 'naval'] as const).every((id) => s.buildings[id] >= BUILDINGS[id].max) && s.heroes.length >= FLAG_HEROES

/** 山顶的旗升起来了没有：记进山寨志就算升了，往后不会再降 */
export const flagRaised = (s: GameState) => s.chronicle.includes('flag')

export const BEATS: Beat[] = [
  {
    id: 'seize', title: '立寨', art: 'camp',
    when: (s) => s.seized,
    text: '草厅是你和杜迁两个人搭的，搭了三天，歪的。\n\n你读了十几年书，没考中，倒在这水泊里做了强人。杜迁说，哥哥是读书人，这寨主该你来坐。你没有推。\n\n夜里你睡不着，一个人在厅前站着。八百里水泊，四面都是芦苇。你想，守着这一处，够吃够用，也就是了。\n\n那时候你还不知道，往后要上山来的，都是些什么人。',
  },
  {
    id: 'hut', title: '第一间草房', art: 'hut',
    when: (s) => s.buildings.hut >= 1,
    text: '四根木头，一捧茅草。水泊边上风大，屋子得盖得矮些。\n\n算不上屋子，只能算个不漏风的地方。可在这世道里，一个不漏风的地方，已经够让人划着船来投奔了。',
  },
  {
    id: 'villager', title: '上山', art: 'camp',
    when: (s) => s.population >= 1,
    text: '第一个上山的是个渔户，船舱里还有半舱没卖掉的鱼。他不问这是哪，也不问你是谁，只问："还收人吗？"\n\n后来你才知道，州里新立了名目，打一网鱼要交三网的钱。他交不起，船差点被扣了，连夜划进了水泊。',
  },
  {
    id: 'field', title: '山田', art: 'field',
    when: (s) => s.buildings.field >= 1,
    text: '后山坡上开出了几块田。石头多，土薄，一锄下去火星直冒。\n\n老农捏了一把土，说地是薄地，可种出来的粮，不用给哪家庄子交租，也不用给哪位衙内上供。你说，那就是好地。',
  },
  {
    id: 'smoke', title: '烟火气', art: 'kitchen',
    when: (s) => s.population >= 6,
    text: '傍晚有了炊烟。有人在补网，有人在借盐，有人蹲在火堆边修一只破鞋。\n\n你忽然发现，自己已经很久没有听过这么吵的声音了。',
  },
  {
    id: 'mine', title: '旧矿', art: 'mine',
    when: (s) => s.buildings.mine >= 1,
    text: '后山有座废弃的铁矿，是前朝官营的，洞口的封条早就烂了。往里走三十步，岩壁上还留着编号。\n\n有了铁，就有了锄头。有了锄头，离有刀也就不远了。寨里的人都明白这个道理，只是没人说破。',
  },
  {
    id: 'array', title: '山下酒店', art: 'array',
    when: (s) => s.buildings.array >= 1,
    text: '水泊对岸开了一家小酒店，门前挑着酒旗，芦苇里藏着一只快船。\n\n来喝酒的有贩私盐的，有逃役的，有刺配路过的犯人。酒钱照收，消息也照收。真有落难的好汉，响箭一放，船就从芦苇里划出来接人。',
  },
  {
    id: 'hall', title: '聚义厅', art: 'hall',
    when: (s) => s.buildings.hall >= 1,
    text: '厅立起来了，就在头一座草厅的旧址上。有人说该竖一面大旗，写上几个字，叫天下人都知道梁山泊是做什么的。写什么，吵了半宿。\n\n最后你说，先空着。等这寨子配得上那几个字的时候，再写。',
  },
  {
    id: 'hero', title: '入伙', art: 'hall',
    when: (s) => s.heroes.length >= 1,
    text: '头一回有人上山入伙那天，你按江湖规矩摆了酒。\n\n酒过三巡，你看着他使了一路枪棒，嘴上叫好，心里却在掂量：这人的本事比我大。\n\n杜迁在旁边给你满上酒，低声说了一句："哥哥，山寨要兴旺，总得有比咱们强的人。"\n\n你把酒喝了，没有答话。',
  },
  {
    id: 'forge', title: '炉火', art: 'forge',
    when: (s) => s.buildings.forge >= 1,
    text: '铁匠铺的炉子点着了。头一炉打的是犁头，第二炉打的是鱼叉。\n\n第三炉，铁匠抬头看了你一眼。你点了点头。那天夜里，寨里第一次响起了磨刀的声音。',
  },
  {
    id: 'gate', title: '山门', art: 'gate',
    when: (s) => s.buildings.gate >= 1,
    text: '山门立起来了，金沙滩上泊了一排渡船。站在门楼上往外看，八百里水泊，芦花白了一片。\n\n渔户们说，桃花山的强人又下山了，这回抢的是桃花村刘太公的女儿。好汉们紧了紧腰带，说去看看。',
  },
  {
    id: 'raid', title: '退敌', art: 'gate',
    when: (s) => s.repelled >= 1,
    text: '官兵退下去的时候，金沙滩上丢了一地的草鞋。\n\n寨里的人站在山门上看着，没人出声。大家都明白，头一回是县里，下一回是州里，再往后，就是东京了。\n\n有个小喽啰问你怕不怕。你说怕。可山下那些交不起租的人也怕，他们连个能守的门都没有。',
  },
  {
    id: 'realm', title: '交椅', art: 'hall',
    when: (s) => s.heroes.some((h) => h.realm >= 1),
    text: '聚义厅里添了一把交椅。按官府的说法，这叫啸聚山林，罪加一等。\n\n可坐上交椅的那位好汉，摸着扶手半天没说话。他说他在外头闯了十几年，挨过板子，坐过牢，从没有人给他搬过一把椅子。',
  },
  {
    id: 'thrive', title: '人丁兴旺', art: 'camp',
    when: (s) => s.population >= 16,
    text: '寨里有了第一个在山上出生的孩子。满月那天，大家凑了一桌酒。\n\n席上有人问你，将来世道太平了，这寨子怎么办。你想了很久，说，等天下有了公道，就不用寨墙了。满桌的人都笑，笑着笑着，没人说话了。',
  },
  {
    id: 'altar', title: '盘陀路', art: 'altar',
    when: (s) => !!s.mapsCleared.altar,
    text: '祝家庄的粮米，装了三天的船。\n\n头一回进庄时，给你们指过路的那位老人，你叫人送去一包金帛。他不肯收，只说庄上人家都是种地的，求不要惊动。你传下令去：每家留一石米。\n\n回山的路上石秀说，盘陀路其实不难走，见了白杨树转弯就是。\n\n难的是头两回，没有人告诉你。',
  },
  {
    id: 'valley', title: '枯井', art: 'valley',
    when: (s) => !!s.mapsCleared.valley,
    text: '柴进被吊上来的时候，十个指甲全掀了，怀里还揣着一卷丹书铁券。他家祖上是后周的皇族，那是太祖皇帝亲赐的免死牌。\n\n"这东西救不了我，"他苦笑，"高廉连看都没看。"\n\n你派人送他回沧州养伤。临走他说，往后江湖上有谁走投无路，他就让人往梁山泊指路。',
  },
  {
    id: 'backhill', title: '青州', art: 'backhill',
    when: (s) => !!s.mapsCleared.backhill,
    text: '二龙山的宝珠寺一把火烧了，桃花山、白虎山的寨子也拆了，三山的钱粮人马装了几十辆车，往梁山泊去。\n\n路过桃花村，刘太公还认得鲁智深，远远地作了个揖，没敢过来。\n\n鲁智深走在最前头，扛着禅杖。有人问他，做了半辈子和尚，哪座山住得最久。\n\n"哪座也不久，"他说，"这一座，洒家不走了。"',
  },
  {
    id: 'flag', title: '替天行道', art: 'flag',
    when: flagReady,
    text: '六关八寨都立起来了。那天夜里摆了酒，众好汉按次序坐下，从厅里一直坐到厅外。\n\n有人提起当初那根空旗杆。满寨的人都不吵了，都看着你。你叫人取来一幅杏黄绢，研了墨，只写了四个字。\n\n天亮时，旗升上了山顶。山下打鱼的、种田的、酒店里歇脚的，抬头都看得见。有个不识字的渔户问写的是什么，旁边的人念给他听：替天行道。',
  },
]

export interface VisitorOption {
  label: string
  cost?: Res
  /** 写在按钮下面的小字 */
  hint?: string
  can?: (s: GameState) => boolean
  /** 执行后果，返回结局文字 */
  run: (s: GameState) => string
}

export interface Visitor {
  id: string
  title: string
  text: string
  art: string
  /** 只来一次 */
  once?: boolean
  when: (s: GameState) => boolean
  options: VisitorOption[]
}

/** 来客之间的间隔（秒） */
export const VISITOR_SECONDS = 150

export const VISITORS: Visitor[] = [
  {
    id: 'refugee', title: '逃难的母子', art: 'hut',
    when: (s) => s.buildings.hut >= 2,
    text: '一个女人背着孩子，蹲在金沙滩的芦苇边上，不敢再往前走。孩子烧得满脸通红。\n\n"听说山上的大王肯收人……我能干活。"',
    options: [
      {
        label: '收留她们', cost: { grain: 15 }, hint: '流民 +1',
        can: (s) => s.population < popCap(s),
        run: (s) => { s.population++; addGoodwill(s, 3); return '你让人腾了半间草房。第三天孩子退了烧，在田埂上追蚂蚱。女人一声不吭，把山田里的草拔得干干净净。' },
      },
      {
        label: '给一袋粮', cost: { grain: 8 }, hint: '送她们上路',
        run: (s) => { gain(s, { stone: 3 }); addGoodwill(s, 1); return '女人接过袋子，磕了个头，从怀里摸出一小串铜钱放在地上。她说孩子他爹被抓去运花石纲，人没回来，这是官府给的抚恤，她花不下去。' },
      },
      { label: '不让她们上山', hint: '民心 −2', run: (s) => { addGoodwill(s, -2); return '你没让船过去。夜里风很大，第二天早上，芦苇边上什么也没有。' } },
    ],
  },
  {
    id: 'peddler', title: '行商', art: 'lumber',
    when: (s) => s.buildings.lumber >= 1,
    text: '赶驴车的行商是今年第一个敢走水泊边这条道的。他把车一停，眼睛已经在数你们的柴垛。\n\n"东京大兴土木，木头金贵。我车上的废铁，是从边军那里收的。换不换？"',
    options: [
      { label: '木材换生铁', cost: { wood: 30 }, hint: '得生铁 14', run: (s) => { gain(s, { iron: 14 }); return '行商敲了敲木头，听了听声，满意地点头。卸下来的铁里混着半截断枪，枪杆上还烙着禁军的字号。' } },
      { label: '粮草换钱帛', cost: { grain: 30 }, hint: '得钱帛 7', run: (s) => { gain(s, { stone: 7 }); return '"粮食是好东西，"行商说，"比钱好。江南那边为了花石纲闹得厉害，再过两年，一斗米能换一个人。"' } },
      { label: '不换', run: () => '行商也不恼，坐着喝了碗水，说了些外头的事：哪位大人又升了官，哪座庄子又被抄了。' },
    ],
  },
  {
    id: 'sapling', title: '背树苗的老妇', art: 'tree', once: true,
    when: (s) => s.population >= 4,
    text: '老妇背篓里只有一棵桃树苗，根上裹着湿布。她说家里原有一棵老桃树，长得好，被花石纲看上了，官差拆了半边院墙，连根挖去献给了官家。\n\n"这是从老树根上分出来的。树不能跟着我死在路上。你们这儿，种得活吗？"',
    options: [
      { label: '种在寨中', cost: { wood: 10 }, hint: '山寨多一棵桃树', run: (s) => { s.landmarks.tree = true; addGoodwill(s, 1); return '树苗栽在寨子当中，用木头围了一圈篱笆。老妇摸了摸树干，第二天一早就走了，没告诉任何人去哪。' } },
      { label: '寨里不种闲树', run: () => '老妇点点头，把背篓重新背好。她下山的时候走得很慢，像是在等谁改主意。' },
    ],
  },
  {
    id: 'mason', title: '老石匠', art: 'stele', once: true,
    when: (s) => s.buildings.mine >= 1,
    text: '石匠的手指少了两根。他说当年官府叫他刻元祐党人碑，碑上刻的全是好人的名字，罪名是奸党。他不肯刻，挨了一顿板子。\n\n"管我几天饭，我给你们立块碑。这回我想刻些心里过得去的名字。"',
    options: [
      { label: '管饭立碑', cost: { grain: 30 }, hint: '山寨多一块石碑', run: (s) => { s.landmarks.stele = true; return '碑立在路口。石匠把寨里每个人的名字都刻了上去，连吃奶的孩子也没落下。最顶上留了一大块空，他说，那是留给好汉们的，等你们排了座次再来刻。' } },
      { label: '让他走', run: () => '石匠没说什么。走之前他蹲在矿洞口，用手掌在岩壁上按了很久。' },
    ],
  },
  {
    id: 'taoist', title: '落第的秀才', art: 'hall',
    when: (s) => s.heroes.length >= 1,
    text: '秀才的袍子洗得发白，背上一捆书。他说自己在东京考了三回，回回落第，看了你的好汉们操练，摇头，又点头。\n\n"勇是够了，不知进退。十二贯钱，我讲一夜兵法。"',
    options: [
      {
        label: '请他讲一夜', cost: { stone: 12 }, hint: '全体好汉历练 +40',
        run: (s) => { for (const h of s.heroes) addExp(h, 40); return '秀才讲了一夜，讲的全是怎么不打、怎么少死人。天亮时他说："石碣村有个教书的，比我强十倍，可惜他只肯在村里教娃娃。"然后就走了。' },
      },
      { label: '婉拒', run: () => '秀才笑笑，在山门外坐了一会儿，用树枝在沙滩上画了几道阵图，浪一冲就没了。' },
    ],
  },
  {
    id: 'knock', title: '夜里的响箭', art: 'gate',
    when: (s) => s.population >= 8,
    text: '三更，对岸射过来一支响箭。一支，停一停，又是一支。\n\n守夜的人说，借着月光看过去，芦苇边站着好几个人，都低着头，手里没有火把。',
    options: [
      {
        label: '派船去接', hint: '也许是人',
        run: (s) => {
          const room = Math.min(2, popCap(s) - s.population)
          addGoodwill(s, 2)
          if (room > 0) { s.population += room; return `是从别的庄子逃出来的人。他们说那边被一支过路的官军"借"了粮，一夜之间，庄子就空了。你留下了他们（流民 +${room}）。` }
          gain(s, { wood: 25 })
          return '是从别的庄子逃出来的人。寨里住不下了，他们歇了一夜，留下一船木料当谢礼，天亮就继续赶路（木材 +25）。'
        },
      },
      { label: '不理会', hint: '民心 −1', run: (s) => { addGoodwill(s, -1); return '响箭射到天亮才停。早上派人过去看，沙滩上整整齐齐摆着几双草鞋。' } },
    ],
  },
  {
    id: 'collector', title: '缉捕使臣', art: 'array',
    when: (s) => s.buildings.array >= 1,
    text: '来人在山下酒店里坐了半天，酒喝了三角，才亮出腰牌：济州府的缉捕使臣。他身后跟着二十个做公的，眼睛一直往水泊里瞟。\n\n"新立的山寨？不错。每年孝敬十五贯，府里的公文就晚到几天。"',
    options: [
      { label: '给钱', cost: { stone: 15 }, hint: `风声 −${HEAT.tribute}`, run: (s) => { s.tribute++; addHeat(s, -HEAT.tribute); return '使臣收了钱，在簿子上记了一笔。你瞥见那一页上，这一带的山寨名字划掉了一多半。公文晚到过几天，你没问。' } },
      { label: '不给', hint: `风声 +${HEAT.refuse}`, run: (s) => { addHeat(s, HEAT.refuse); return '使臣并不动怒，只是笑了笑，在簿子上记了点什么。"不急。济州的知府换得快，总有一位要来收的。"' } },
    ],
  },
  {
    id: 'deserter', title: '逃回来的禁军', art: 'altar',
    when: (s) => s.buildings.gate >= 1,
    text: '那人是从官道上爬过来的，披着一身好甲，鞋却没了。他抓住酒保的衣角，反反复复只说一句话。\n\n"别去打。上头的大人在帐里喝酒，死的都是咱们这样的人。"',
    options: [
      { label: '给他干粮', cost: { ration: 3 }, hint: '听他把话说完', run: (s) => { gain(s, { core: 2 }); return '他吃得很急。吃完，他从怀里摸出一块铜牌推到你面前："边上砍了三个人头换来的赏牌。我用不上了，我要回家种地。"当夜他就不见了（战功 +2）。' } },
      { label: '赶他走', run: () => '酒保把他架出了门。他不挣扎，只是一直回头望着水泊里的那座山，眼神像在看很远的地方。' },
    ],
  },
]

/** 老存档补上叙事字段 */
export function ensureStory(s: GameState) {
  s.chronicle ??= []
  s.storyQueue ??= []
  s.visitor ??= null
  s.visitorTimer ??= VISITOR_SECONDS
  s.visitorCount ??= 0
  s.visitorSeen ??= {}
  s.landmarks ??= {}
  s.tribute ??= 0
  s.fameTimer ??= FAME.firstHeroSeconds
}

// ---------- 闻名来投 ----------

const HERO_VISITOR = 'hero:'

/** 会自己找上门的好汉：名望够了、没上山、没被婉拒过，声望高的先来 */
export function famousCandidates(s: GameState): HeroDef[] {
  return heroesInReach(s).filter((d) => !s.visitorSeen[HERO_VISITOR + d.id])
}

/** 好汉闻名来投的来客：请上山不花钱，婉拒了就不会再自己上门（仍可在聚义厅花钱去请） */
function heroVisitor(d: HeroDef): Visitor {
  const ta = d.female ? '她' : '他'
  const spec = SPECS[d.spec]
  const wanted = WANTED[d.id]
  return {
    id: HERO_VISITOR + d.id,
    title: `${d.nick}${d.name}闻名来投`,
    art: HERO_VISITOR + d.id,
    when: () => true,
    text: `${d.star}${d.nick}${d.name}。${d.bio}

${ta}在山下酒店里坐了半日，听人说了不少梁山泊的事，这才放了响箭。"久闻寨主大名，特来入伙。"

${ta}是个${CLASSES[d.cls].name}，精通${spec.name}，原著里做的是${spec.post}。${TRAITS[d.id] ? `\n\n绝技「${TRAITS[d.id].name}」：${traitDesc(TRAITS[d.id])}` : ''}${wanted ? `\n\n只是有一件：${ta}${wanted.why}。收下${ta}，官府早晚听到风声。` : ''}`,
    options: [
      {
        label: '请上山入伙', hint: wanted ? `风声 +${wanted.heat}　要有空着的交椅` : '身上没有案子，要有空着的交椅',
        can: (s) => seatsTaken(s) < maxHeroes(s) && !s.heroes.some((h) => h.who === d.id),
        run: (s) => { joinHero(s, d, d.cls); return `聚义厅里摆了酒。${d.name}向众人唱了个大喏，坐了一把交椅。` },
      },
      { label: '婉拒', run: () => `${d.name}没说什么，拱了拱手，坐船走了。往后要请${ta}，得自己派人去。` },
    ],
  }
}

// ---------- 主线里的一幕 ----------

const ARC_VISITOR = 'arc:'

/** 主线的一幕也画成来客那样一张卡：随寨、归附、擒将的只有一个按钮；走投无路来投的可以不收 */
function arcVisitor(a: Arc, s: GameState): Visitor {
  const names = a.heroes.map((id) => HEROES.find((d) => d.id === id)?.name ?? id)
  const heat = a.heat ?? a.heroes.reduce((n, id) => n + (WANTED[id]?.heat ?? 0), 0)
  const hint = [names.length ? `${names.join('、')}上山` : '', heat ? `风声 +${heat}` : ''].filter(Boolean).join('　')
  return {
    id: ARC_VISITOR + a.id,
    title: a.title,
    art: a.heroes[0] ? HERO_VISITOR + a.heroes[0] : 'hero:gongsunsheng',
    when: () => true,
    text: a.text,
    options: a.choices ? a.choices(s).map((c) => ({ label: c.label, hint: c.hint, cost: c.cost, run: c.run })) : [
      { label: a.ok ?? '收下', ...(hint ? { hint } : {}), run: (s) => { acceptArc(s, a); return a.after } },
      ...(a.optional ? [{ label: '眼下不收', run: (s: GameState) => { declineArc(s, a); return '你叫人送了些盘缠，请他们在山下酒店先住下。过些日子，他们还会再来问。' } }] : []),
    ],
  }
}

/** 检查有没有新达成的剧情，有就记入山寨志并排队展示 */
export function checkStory(s: GameState) {
  for (const b of BEATS) {
    if (!s.chronicle.includes(b.id) && b.when(s)) {
      s.chronicle.push(b.id)
      s.storyQueue.push(b.id)
    }
  }
}

export function dismissStory(s: GameState) {
  s.storyQueue.shift()
}

const eligible = (s: GameState) => VISITORS.filter((v) => v.when(s) && !(v.once && s.visitorSeen[v.id]))

/** 议事的地方：聚义厅立起来之前，是开局那间草厅 */
export const hallName = (s: GameState) => (s.buildings.hall > 0 ? '聚义厅' : '草厅')

/** 每秒调用：推进剧情与来客 */
export function storyTick(s: GameState, dt: number) {
  checkStory(s)
  sagaTick(s)
  if (!s.seized) return
  // 主线的一幕到了时候，摆到聚义厅里等着议；什么时候议由你定，不点就一直等着，来客照常上门
  if (s.matter && done(s, s.matter)) s.matter = null
  if (!s.matter) {
    const a = nextArc(s)
    if (a) {
      s.matter = a.id
      say(s, `${hallName(s)}上有大事要议：${a.title}。`)
    }
  }
  if (s.visitor) return
  // 好汉闻名来投：名望越高、有筵宴厅，来得越勤；没空的交椅就先不来
  if (has(s, 'hall')) {
    s.fameTimer -= dt * (1 + fame(s) / 40 * FAME.heroPer40) * (has(s, 'feast') ? 1.5 : 1)
    if (s.fameTimer <= 0) {
      const d = famousCandidates(s)[0]
      if (d && seatsTaken(s) < maxHeroes(s)) {
        s.fameTimer = FAME.heroSeconds
        s.visitor = HERO_VISITOR + d.id
        say(s, `山下酒店来报：${d.nick}${d.name}闻名来投。`)
        return
      }
      s.fameTimer = 60
    }
  }
  s.visitorTimer -= dt
  if (s.visitorTimer > 0) return
  const pool = eligible(s)
  if (!pool.length) {
    s.visitorTimer = 30
    return
  }
  // 优先没来过的，其次按次数轮转；不消耗随机数种子
  const fresh = pool.filter((v) => !s.visitorSeen[v.id])
  const v = fresh[0] ?? pool[s.visitorCount % pool.length]
  s.visitor = v.id
  say(s, `山下酒店来报：${v.title}求见。`)
}

/** 聚义厅里等着议的那件大事，画成一张卡；没有就是 null */
export function currentMatter(s: GameState): Visitor | null {
  const a = s.matter ? ARCS.find((x) => x.id === s.matter) : null
  return a && !done(s, a.id) ? arcVisitor(a, s) : null
}

/** 议大事：拿了主意，返回结局文字；空话是没有下文（比如这一句话招来了火并） */
export function chooseMatter(s: GameState, index: number): string | null {
  const v = currentMatter(s)
  const o = v?.options[index]
  if (!v || !o || !canChoose(s, o)) return null
  if (o.cost) pay(s, o.cost)
  const text = o.run(s)
  if (!s.coup) {
    s.matter = null
    say(s, `议定${v.title}：${o.label}${o.cost ? `（${formatRes(o.cost)}）` : ''}。`)
  }
  return text
}

export function currentVisitor(s: GameState): Visitor | null {
  if (s.visitor?.startsWith(HERO_VISITOR)) {
    const d = HEROES.find((x) => HERO_VISITOR + x.id === s.visitor)
    return d ? heroVisitor(d) : null
  }
  return VISITORS.find((v) => v.id === s.visitor) ?? null
}

export function canChoose(s: GameState, o: VisitorOption): boolean {
  return (!o.cost || canAfford(s, o.cost)) && (!o.can || o.can(s))
}

/** 做出选择，返回结局文字 */
export function chooseVisitor(s: GameState, index: number): string | null {
  const v = currentVisitor(s)
  const o = v?.options[index]
  if (!v || !o || !canChoose(s, o)) return null
  if (o.cost) pay(s, o.cost)
  const text = o.run(s)
  s.visitorSeen[v.id] = true
  s.visitorCount++
  s.visitor = null
  s.visitorTimer = VISITOR_SECONDS
  say(s, `${v.title}：${o.label}${o.cost ? `（${formatRes(o.cost)}）` : ''}。`)
  return text
}
