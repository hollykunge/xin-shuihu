// 叙事：坞堡志（里程碑剧情）与来客（带选择的小事件）。
// 只读写存档，不依赖界面；机器人和节奏测试不调用这里，所以不影响数值节奏。
import { addExp, canAfford, formatRes, gain, pay, popCap, say } from './camp'
import type { GameState, Res } from './types'

export interface Beat {
  id: string
  title: string
  text: string
  /** 配图标识：camp、地图 id 或建筑 id，由界面决定画什么 */
  art: string
  when: (s: GameState) => boolean
}

export const BEATS: Beat[] = [
  {
    id: 'lamp', title: '灯火', art: 'lamp',
    when: (s) => s.lampLit,
    text: '火苗窜起来的时候，你才看清这是什么地方：一座被烧过的坞堡。墙还在，门没了，井边倒着半截旗杆。\n\n原先住在这里的人不知去了哪。这年头，一夜之间没了的村寨太多。你把灯挂在墙头最高的地方。总得让人知道，这里还有活人。',
  },
  {
    id: 'hut', title: '第一间草屋', art: 'hut',
    when: (s) => s.buildings.hut >= 1,
    text: '四根木头，一捧茅草。算不上屋子，只能算个不漏风的地方。\n\n可在这乱世里，一个不漏风的地方，已经够让人走上三天三夜来投奔了。',
  },
  {
    id: 'villager', title: '循光而来', art: 'camp',
    when: (s) => s.population >= 1,
    text: '第一个进寨的是个瘦得只剩骨架的男人。他不问这是哪，也不问你是谁，只问："还有吃的吗？"\n\n你指了指屋角的粮袋。他蹲下去吃，吃着吃着哭了。后来你才知道，他是从颍川一路逃过来的，全村就剩他一个。',
  },
  {
    id: 'field', title: '屯田', art: 'field',
    when: (s) => s.buildings.field >= 1,
    text: '翻开荒草，底下是整整齐齐的田垄。有人在这里种过地，种了很多年。\n\n老农捏了一把土，说地是好地，只是这几年没人敢种——种出来也是给过路的兵吃。你说，这回种出来的，咱们自己吃。',
  },
  {
    id: 'smoke', title: '烟火气', art: 'kitchen',
    when: (s) => s.population >= 6,
    text: '傍晚有了炊烟。有人在骂孩子，有人在借盐，有人蹲在灯底下修一只破鞋。\n\n你忽然发现，自己已经很久没有听过这么吵的声音了。',
  },
  {
    id: 'mine', title: '旧矿', art: 'mine',
    when: (s) => s.buildings.mine >= 1,
    text: '铁矿是前朝官营的旧矿，洞口的封条早就烂了。往里走三十步，岩壁上还留着编号。\n\n有了铁，就有了锄头。有了锄头，离有刀也就不远了。寨里的人都明白这个道理，只是没人说破。',
  },
  {
    id: 'array', title: '市集', art: 'array',
    when: (s) => s.buildings.array >= 1,
    text: '寨门外支起了几个摊子。起先只是拿粮换盐，后来有了布，有了针线，再后来连洛阳流出来的铜镜都有人摆出来卖。\n\n商贩说，方圆百里，敢开市的就你们一家。你听不出这是夸奖还是提醒。',
  },
  {
    id: 'hall', title: '聚义厅', art: 'hall',
    when: (s) => s.buildings.hall >= 1,
    text: '厅立起来了，梁上那块匾还空着。有人说该写"保境安民"，有人说该写个响亮的堂号，吵了半宿。\n\n最后你说，先空着。等这寨子配得上一个名字的时候，再写。',
  },
  {
    id: 'hero', title: '投效', art: 'hall',
    when: (s) => s.heroes.length >= 1,
    text: '第一个来投的人，把一柄卷了刃的刀放在厅前。\n\n"我给三家卖过命，三家都没了。听说这里不抓丁，不抢粮。"他顿了顿，"我就想找个地方，死的时候有人收尸。"\n\n你让人给他盛了碗饭。',
  },
  {
    id: 'forge', title: '炉火', art: 'forge',
    when: (s) => s.buildings.forge >= 1,
    text: '铁匠铺的炉子点着了。头一炉打的是犁头，第二炉打的是镰刀。\n\n第三炉，铁匠抬头看了你一眼。你点了点头。那天夜里，寨里第一次响起了磨刀的声音。',
  },
  {
    id: 'gate', title: '寨门', art: 'gate',
    when: (s) => s.buildings.gate >= 1,
    text: '寨门重新立了起来。站在门楼上往外看，官道弯进远处的烟尘里。\n\n流民们说，黄巾的余党还占着那条路，过往的商旅十个要死三个。部将们紧了紧腰带，说去看看。',
  },
  {
    id: 'realm', title: '校尉', art: 'hall',
    when: (s) => s.heroes.some((h) => h.realm >= 1),
    text: '印是自己刻的，官是自己封的。按朝廷的规矩，这叫僭越。\n\n可朝廷在哪呢？天子在别人手里，州牧们各打各的。部将接过那方木印的时候，手是抖的。他说，他爹当了一辈子兵，到死都只是个伍长。',
  },
  {
    id: 'thrive', title: '人丁兴旺', art: 'camp',
    when: (s) => s.population >= 16,
    text: '寨里有了第一个在这里出生的孩子。满月那天，大家凑了一桌酒。\n\n席上有人问你，将来天下太平了，这寨子怎么办。你想了很久，说，那就不用寨墙了。满桌的人都笑，笑着笑着，没人说话了。',
  },
  {
    id: 'backhill', title: '黄天', art: 'backhill',
    when: (s) => !!s.mapsCleared.backhill,
    text: '渠帅死的时候，怀里掉出一卷《太平经》，还有一只小孩的虎头鞋。\n\n被俘的黄巾里有一半是庄稼人，手上的茧子和你寨里的人一模一样。他们说，起初也只是想有口饭吃。你把愿意种地的留下了，剩下的，给了三天干粮，让他们往南走。',
  },
  {
    id: 'valley', title: '温酒', art: 'valley',
    when: (s) => !!s.mapsCleared.valley,
    text: '诸侯的大帐里在论功。袁家兄弟争盟主的位子，谁也没提关前死了多少人。\n\n你带着剩下的人往回走。路过一处营地，一个红脸长须的马弓手独自坐着喝酒，旁边立着一柄长刀。他朝你举了举碗。你们谁也不认识谁，但都知道今天是谁在卖命。',
  },
  {
    id: 'altar', title: '乱世坞堡', art: 'altar',
    when: (s) => !!s.mapsCleared.altar,
    text: '曹公的使者说，将军号、食邑、子弟入朝为郎，条件随你开。只要你带着寨里的人，跟大军北上。\n\n你回到坞堡的时候天快黑了。孩子们在寨墙下追着跑，田里的麦子刚抽穗，铁匠铺的炉火映红了半条街。\n\n这天下将来姓曹、姓刘还是姓孙，你说了不算。但这座寨子里的人今晚吃什么、明天种什么，你说了算。\n\n你把印绶收进了箱底，上墙，亲手把灯挑亮了些。',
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
    id: 'refugee', title: '逃荒的母子', art: 'hut',
    when: (s) => s.buildings.hut >= 2,
    text: '一个女人背着孩子站在灯影边上，不敢再往前走。孩子烧得满脸通红。\n\n"听说挂着灯的寨子肯收人……我能干活。"',
    options: [
      {
        label: '收留她们', cost: { grain: 15 }, hint: '流民 +1',
        can: (s) => s.population < popCap(s),
        run: (s) => { s.population++; return '你让人腾了半间草屋。第三天孩子退了烧，在田埂上追蚂蚱。女人一声不吭，把屯田里的草拔得干干净净。' },
      },
      {
        label: '给一袋粮', cost: { grain: 8 }, hint: '送她们上路',
        run: (s) => { gain(s, { stone: 3 }); return '女人接过袋子，磕了个头，从怀里摸出一小串五铢钱放在地上，说是孩子他爹的军饷，人没回来，钱她们也花不出去了。' },
      },
      { label: '关上门', run: () => '你没有开门。夜里风很大，第二天早上灯影边上什么也没有。' },
    ],
  },
  {
    id: 'peddler', title: '行商', art: 'lumber',
    when: (s) => s.buildings.lumber >= 1,
    text: '赶驴车的行商是今年第一个敢走这条道的。他把车一停，眼睛已经在数你们的柴垛。\n\n"北边造攻城车，木头金贵。南边刚打完仗，废铁论车卖。换不换？"',
    options: [
      { label: '木材换生铁', cost: { wood: 30 }, hint: '得生铁 14', run: (s) => { gain(s, { iron: 14 }); return '行商敲了敲木头，听了听声，满意地点头。卸下来的铁里混着半截断矛，没人问是哪一仗留下的。' } },
      { label: '粮草换钱帛', cost: { grain: 30 }, hint: '得钱帛 7', run: (s) => { gain(s, { stone: 7 }); return '"粮食是好东西，"行商说，"比钱好。等着吧，再过两年，一斗谷能换一个人。"' } },
      { label: '不换', run: () => '行商也不恼，坐着喝了碗水，说了些外头的事：哪一州又换了主人，哪一座寨子没了。' },
    ],
  },
  {
    id: 'sapling', title: '背树苗的老妇', art: 'tree', once: true,
    when: (s) => s.population >= 4,
    text: '老妇背篓里只有一棵桃树苗，根上裹着湿布。她说她从涿郡走来，原先的庄子烧了。\n\n"我们那儿有片桃园，听说早年有三个后生在里头结拜。树不能跟着我死在路上。你们这儿，种得活吗？"',
    options: [
      { label: '种在灯下', cost: { wood: 10 }, hint: '坞堡多一棵桃树', run: (s) => { s.landmarks.tree = true; return '树苗栽在灯柱边上，用木头围了一圈篱笆。老妇摸了摸树干，第二天一早就走了，没告诉任何人去哪。' } },
      { label: '寨里不种闲树', run: () => '老妇点点头，把背篓重新背好。她出寨的时候走得很慢，像是在等谁改主意。' },
    ],
  },
  {
    id: 'mason', title: '老石匠', art: 'stele', once: true,
    when: (s) => s.buildings.mine >= 1,
    text: '石匠的手指少了两根。他说他给洛阳的太学刻过石经，董卓一把火，全没了。\n\n"管我几天饭，我给你们立块碑。这年头死的人连个名字都留不下。你们寨里的，我给刻上。"',
    options: [
      { label: '管饭立碑', cost: { grain: 30 }, hint: '坞堡多一块石碑', run: (s) => { s.landmarks.stele = true; return '碑立在路口。石匠把寨里每个人的名字都刻了上去，连吃奶的孩子也没落下。最顶上留了一块空，他说，那是留给寨名的。' } },
      { label: '让他走', run: () => '石匠没说什么。走之前他蹲在矿洞口，用手掌在岩壁上按了很久。' },
    ],
  },
  {
    id: 'taoist', title: '游学的书生', art: 'hall',
    when: (s) => s.heroes.length >= 1,
    text: '书生的袍子洗得发白，背上一捆竹简。他说自己在襄阳水镜先生门下听过几年课，看了你的部将操练，摇头，又点头。\n\n"勇是够了，不知进退。十二贯钱，我讲一夜兵法。"',
    options: [
      {
        label: '请他讲一夜', cost: { stone: 12 }, hint: '全体部将历练 +40',
        run: (s) => { for (const h of s.heroes) addExp(h, 40); return '书生讲了一夜，讲的全是怎么不打、怎么少死人。天亮时他说："隆中有位同窗，比我强十倍，可惜他不肯出山。"然后就走了。' },
      },
      { label: '婉拒', run: () => '书生笑笑，在寨门外坐了一会儿，用树枝在地上画了几道阵图，风一吹就没了。' },
    ],
  },
  {
    id: 'knock', title: '夜里的敲门声', art: 'gate',
    when: (s) => s.population >= 8,
    text: '三更，有人敲寨门。敲三下，停一停，再敲三下。\n\n守夜的人说，门缝里看出去，外面站着好几个人，都低着头，手里没有火把。',
    options: [
      {
        label: '开门', hint: '也许是人',
        run: (s) => {
          const room = Math.min(2, popCap(s) - s.population)
          if (room > 0) { s.population += room; return `是从别的坞堡逃出来的人。他们说那边被一支过路的兵"借"了粮，一夜之间，寨子就空了。你留下了他们（流民 +${room}）。` }
          gain(s, { wood: 25 })
          return '是从别的坞堡逃出来的人。寨里住不下了，他们歇了一夜，留下一车木料当谢礼，天亮就继续赶路（木材 +25）。'
        },
      },
      { label: '不开', run: () => '敲门声持续到天亮。早上开门，门槛外整整齐齐摆着几双草鞋。' },
    ],
  },
  {
    id: 'collector', title: '催粮的督邮', art: 'array',
    when: (s) => s.buildings.array >= 1,
    text: '来人骑着高头大马，身后跟着二十个兵。他看了一眼市集，看了一眼粮仓，最后才看你。\n\n"新立的寨子？不错。州里有令，按户纳钱，头一年十五贯。日后有事，自有官军照应。"',
    options: [
      { label: '纳钱', cost: { stone: 15 }, hint: '买一年太平', run: (s) => { s.tribute++; return '督邮收了钱，在簿册上记了一笔。你瞥见那一页上，这一带的寨子名字划掉了一多半。官军照应过它们没有，你没问。' } },
      { label: '不给', run: () => '督邮并不动怒，只是笑了笑，在簿册上记了点什么。"不急。这州里的主人换得快，总有一位要来收的。"' },
    ],
  },
  {
    id: 'deserter', title: '关前下来的溃兵', art: 'altar',
    when: (s) => s.buildings.gate >= 1,
    text: '那人是从官道上爬过来的，披着一身好甲，鞋却没了。他抓住守门人的衣角，反反复复只说一句话。\n\n"别去。诸侯们在帐里喝酒，死的都是咱们这样的人。"',
    options: [
      { label: '给他干粮', cost: { ration: 3 }, hint: '听他把话说完', run: (s) => { gain(s, { core: 2 }); return '他吃得很急。吃完，他把那身甲解下来，推到你面前："先登的赏。我用不上了，我要回家种地。"当夜他就不见了（战功 +2）。' } },
      { label: '赶他走', run: () => '守门人把他架出了寨。他不挣扎，只是一直回头看墙头那盏灯，眼神像在看很远的地方。' },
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
}

/** 检查有没有新达成的剧情，有就记入山门志并排队展示 */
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

/** 每秒调用：推进剧情与来客 */
export function storyTick(s: GameState, dt: number) {
  checkStory(s)
  if (!s.lampLit || s.visitor) return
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
  say(s, `寨门外来了人：${v.title}。`)
}

export function currentVisitor(s: GameState): Visitor | null {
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
