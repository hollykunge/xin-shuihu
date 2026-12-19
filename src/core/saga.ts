// 主线：好汉什么时候出现、怎么上山，照原著的回目来。
// 六种上山的路数：随寨（开局就在）、打下一处归附、阵前擒将、路上撞见（见 events.ts 的 join）、派人去请（差事）、走投无路来投。
// 还没写到的那几卷（江州、大名府……）里的好汉不在这里，眼下先不上山，等写到那一卷。
import { addHeat, gain, isAway, joinHero, party, popCap, say, sway } from './camp'
import { calendar } from './calendar'
import { BALANCE, LOYALTY } from './data'
import { coup } from './loyalty'
import { addGoodwill, deed, note } from './estate'
import { HEROES, MAPS, SAGA_HEROES, WANTED } from './data'
import type { GameState, Hero, Res } from './types'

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
  /** 这张卡配什么图（同山寨志的配图标识）；不填就画头一位上山的人 */
  art?: string
  when: (s: GameState) => boolean
  /** 走投无路来投的可以不收；不填就是随寨、归附、擒将这类推不掉的 */
  optional?: true
  /** 应下那个按钮上的字 */
  ok?: string
  /** 走漏多少风声；不填就照各人的案底加起来 */
  heat?: number
  /** 别的后果 */
  run?: (s: GameState) => void
  /** 这一幕不止收与不收：各条路自己写后果（要自己调 acceptArc / declineArc），返回结局的话 */
  choices?: (s: GameState) => ArcChoice[]
}

export interface ArcChoice {
  label: string
  hint?: string
  cost?: Res
  /** 这条路眼下走不走得通；不填就是走得通 */
  can?: () => boolean
  run: () => string
}

const arc = (id: string) => ARCS.find((a) => a.id === id)!

/** 不收的人过多久再来问一回（秒） */
export const ARC_RETRY = 600

export const ARCS: Arc[] = [
  // ---------- 卷一　立寨（第十一、十二回） ----------
  {
    id: 'lizhai', title: '草厅三把椅子', heroes: ['duqian', 'songwan'], heat: 0,
    when: (s) => s.seized,
    text: '寨子立起来了。跟你一同上山的杜迁坐了第二把交椅；没过几日，又来了个一般高大的汉子宋万，坐了第三把。\n\n两个人的武艺都只平常，你的更不必说。可三个人一条心，守着这八百里水泊，打家劫舍，也够过活了。\n\n座次排定，头一件事是立规矩。山下的路上走的有客商，有官差，也有逃荒的穷人。杜迁、宋万都看着你。',
    after: '',
    choices: (s) => {
      const tail = '\n\n杜迁说："哥哥是读书人，凡事哥哥拿主意。"\n\n那时候，山上还没有一个本事比你大的人。'
      return [
        {
          label: '只取客商财帛，不许动穷苦人', hint: '民心 +5',
          run: () => {
            acceptArc(s, arc('lizhai'))
            addGoodwill(s, 5)
            note(s, '寨规', 'spare', '草厅上立规矩：只取客商财帛，不许动穷苦人。')
            return `"过往客商，取他财帛。挑担的、逃荒的，一个不许动。"${tail}`
          },
        },
        {
          label: '客商留下买路钱，放人过去', hint: '商路 +8',
          run: () => {
            acceptArc(s, arc('lizhai'))
            s.trade = Math.min(100, s.trade + 8)
            note(s, '寨规', 'toll', '草厅上立规矩：客商留下买路钱，放人过去。')
            return `"留下三成买路钱，保他平安过去。路上的人敢走，日日才有进账。"${tail}`
          },
        },
        {
          label: '过路的不论贫富，一概留下', hint: '钱帛 +15　民心 −5',
          run: () => {
            acceptArc(s, arc('lizhai'))
            gain(s, { stone: 15 })
            addGoodwill(s, -5)
            note(s, '寨规', 'all', '草厅上立规矩：过路的不论贫富，一概留下。')
            return `"山寨要养人，顾不得许多。有什么，劫什么。"${tail}`
          },
        },
      ]
    },
  },
  {
    id: 'zhugui', title: '旱地忽律朱贵', heroes: ['zhugui'], heat: 0,
    when: (s) => s.buildings.array > 0,
    text: '山下酒店挑起了酒旗。掌柜是沂州来的朱贵，早年在江湖上做客，折了本钱，流落到这里。\n\n他问你这店怎么开。照江湖上的做法是黑店：有财帛的，报上山来；孤单客人，就在店里用蒙汗药麻翻。也可以正经卖酒，只探听消息，不害人性命。\n\n他把账本和一张鹊画弓摆在柜上。"哪一样开法都使得。山上要接人，我放一枝响箭，船就从芦苇里划出来。"',
    after: '',
    choices: (s) => [
      {
        label: '开黑店', hint: '钱帛 +25　民心 −4　风声 +3',
        run: () => {
          acceptArc(s, arc('zhugui'))
          gain(s, { stone: 25 })
          addGoodwill(s, -4)
          addHeat(s, 3)
          note(s, '酒店', 'black', '山下酒店开的是黑店，孤单客人用蒙汗药麻翻。')
          return '朱贵点了点头，把一包蒙汗药收进了柜里。\n\n他把弓挂在了墙上。往后上山的人，都要先从他店里过。'
        },
      },
      {
        label: '开客栈，只探消息', hint: '商路 +8　民心 +3',
        run: () => {
          acceptArc(s, arc('zhugui'))
          s.trade = Math.min(100, s.trade + 8)
          addGoodwill(s, 3)
          note(s, '酒店', 'inn', '山下酒店开的是客栈，只卖酒、探消息，不害人性命。')
          return '朱贵看了你一眼，有些意外，没说什么。\n\n他把弓挂在了墙上。往后上山的人，都要先从他店里过。'
        },
      },
    ],
  },
  {
    id: 'fish', title: '水泊归谁', heroes: [], heat: 0, art: 'camp',
    when: (s) => done(s, 'zhugui') && s.time - s.saga.zhugui >= 40,
    text: '石碣村来了几个打鱼的，站在金沙滩上不敢近前，托小喽啰带话。\n\n梁山泊这一片水深，鱼也肥。从前他们年年进来下网；自从山寨立起来，没人敢来了，只能在石碣湖里打些小鱼，一家老小吃不饱。\n\n他们问：往后这泊子里，还许不许人打鱼？',
    after: '',
    choices: (s) => [
      {
        label: '不许。这泊子是山寨的', hint: '民心 −8',
        run: () => {
          acceptArc(s, arc('fish'))
          addGoodwill(s, -8)
          note(s, '渔户', 'ban', '石碣村的渔户来问，你不许外人进泊子打鱼。')
          return '打鱼的回去了。\n\n后来有人听见，石碣村的酒店里有个汉子拍着桌子骂：那伙强人占了泊子，绝了我们的衣饭。'
        },
      },
      {
        label: '许，十条里抽一条', hint: '粮草 +30　民心 +2',
        run: () => {
          acceptArc(s, arc('fish'))
          gain(s, { grain: 30 })
          addGoodwill(s, 2)
          note(s, '渔户', 'tithe', '石碣村的渔户来问，你许他们进泊子打鱼，十条里抽一条。')
          return '打鱼的商量了一阵，应下了。头一回交上来的鱼，装了两大筐。\n\n石碣村的人说起梁山泊，口气松了些，也说不上亲近。'
        },
      },
      {
        label: '随便打，山寨不管', hint: '民心 +6',
        run: () => {
          acceptArc(s, arc('fish'))
          addGoodwill(s, 6)
          note(s, '渔户', 'free', '石碣村的渔户来问，你许他们随便进泊子打鱼，分文不取。')
          return '打鱼的没想到是这句话，在滩上作了好几个揖。\n\n往后水面上有什么动静，常有渔船先摇过来报一声。'
        },
      },
    ],
  },
  {
    id: 'linchong', title: '豹子头林冲', heroes: ['linchong'],
    when: (s) => done(s, 'zhugui') && s.time - s.saga.zhugui >= 90,
    text: '朱贵从酒店送上来一个人，带着沧州柴大官人的荐书：东京八十万禁军教头，豹子头林冲。他叫高太尉害得家破人亡，刺配沧州，雪夜里杀了人，走投无路。\n\n你看了书信，又看了看这个人。杜迁、宋万的本事你是知道的，两个加在一起，也敌不过他一条枪。\n\n留下他，往后这山寨是谁说了算？',
    after: '',
    choices: (s) => [
      {
        label: '留下，坐第四把交椅', hint: '林冲上山　人心 45',
        run: () => {
          acceptArc(s, arc('linchong'))
          here(s, 'linchong')!.loyalty = 45
          note(s, '林冲', 'seat', '林冲带着柴进的荐书上山，你请他坐了第四把交椅。')
          return '你叫人收拾了一间房，当晚摆酒。\n\n林冲端着碗，半天说了一句："林冲是个粗人，蒙头领不弃，往后愿效死力。"\n\n话是这么说。你看得出来，他还在看你是个什么样的人。'
        },
      },
      {
        label: '要他纳投名状', hint: '林冲上山　人心 25　引出一个挑担的汉子',
        run: () => {
          acceptArc(s, arc('linchong'))
          here(s, 'linchong')!.loyalty = 25
          mark(s, 'due:yangzhi')
          note(s, '林冲', 'pledge', '林冲带着柴进的荐书上山，你要他纳了投名状。')
          return '"既要入伙，三日内下山杀一个人，把头献上来，这叫投名状。"\n\n头两日没有人过。第三日来了个挑担的大汉，脸上老大一块青记，和林冲在山下斗了四五十合，不分胜败。\n\n你在高处看得清楚，叫住了两人。那汉子还在山下歇着，等你下去说话。\n\n林冲留下了，只是从那天起，他看你的眼神是冷的。'
        },
      },
      {
        label: '把担心当面说破', hint: '林冲上山　人心 55　杜迁、宋万人心 −5',
        run: () => {
          acceptArc(s, arc('linchong'))
          here(s, 'linchong')!.loyalty = 55
          sway(['duqian', 'songwan'].flatMap((id) => here(s, id) ?? []), -5)
          note(s, '林冲', 'frank', '林冲带着柴进的荐书上山，你把怕他的话当面说了，留他坐了第四把交椅。')
          return '"教头的本事，我们三个加在一起也不及。留你，是怕江湖上说我容不得人；不敢留你，是怕这把交椅坐不稳。话说在前头，教头自己掂量。"\n\n厅上静了半晌。杜迁、宋万面面相觑，没料到你把这话说出了口。\n\n林冲起身叉手："头领肯说这一句，林冲便信得过。林冲只求一个安身的去处，别无他想。"'
        },
      },
      {
        label: '送五十两银子，请他另投别处', cost: { stone: 5 }, hint: '全山人心 −5　他过些日子还会再来',
        run: () => {
          declineArc(s, arc('linchong'))
          note(s, '荐书', 'snub', '林冲带着柴进的荐书上山，你送银子请他另投别处，没给柴大官人面子。')
          return '"小寨粮食缺少，屋宇不整，恐日后误了足下。"\n\n林冲没有接银子。朱贵、杜迁、宋万三个都来劝：柴大官人面上须不好看。你只推说再想想。\n\n厅上的人都看着你，没人作声。'
        },
      },
    ],
  },
  {
    id: 'guest', title: '柜上的账', heroes: [], heat: 0, art: 'hero:zhugui',
    when: (s) => deed(s, '酒店') === 'black' && !!here(s, 'zhugui') && s.time - s.saga.zhugui >= 300,
    text: '朱贵上山来，脸色不大好看。\n\n昨夜店里麻翻了一个孤单客人，搜包袱时翻出一角公文：是济州府差往郓城县下文书的公人。人还没醒，捆在后头的剥人凳上。\n\n"哥哥，这一个，怕是不该麻翻的。"',
    after: '',
    choices: (s) => [
      {
        label: '拿解药救醒，赔个不是，送他上路', hint: '风声 +5',
        run: () => {
          acceptArc(s, arc('guest'))
          addHeat(s, 5)
          note(s, '柜上', 'free', '朱贵麻翻了济州府的公人，你叫他救醒，送人上了路。')
          return '公人醒过来，摸了摸包袱，一句话没说，走了。\n\n济州府知道了水泊对岸这家店是谁开的。'
        },
      },
      {
        label: '照店里的老规矩办', hint: '钱帛 +10　民心 −3',
        run: () => {
          acceptArc(s, arc('guest'))
          gain(s, { stone: 10 })
          addGoodwill(s, -3)
          note(s, '柜上', 'kill', '朱贵麻翻了济州府的公人，你叫他照老规矩办了。')
          return '朱贵没再说话，下山去了。\n\n那角公文没有送到郓城。过了些日子，济州府又差了一个人来，这回没在店里歇脚。'
        },
      },
      {
        label: '救醒他，使钱买他做个耳目', cost: { stone: 20 }, hint: '往后官兵来，消息早到一分钟',
        run: () => {
          acceptArc(s, arc('guest'))
          note(s, '柜上', 'spy', '朱贵麻翻了济州府的公人，你使钱买下他，做了府里的耳目。')
          return '公人醒过来，看了看桌上的银子，又看了看朱贵手边的刀，把银子收了。\n\n往后济州府里点兵，头一个知道的是朱贵的店。'
        },
      },
    ],
  },
  {
    id: 'letter', title: '林冲的家眷', heroes: [], heat: 0, art: 'hero:linchong',
    when: (s) => {
      const lin = here(s, 'linchong')
      return !!lin && !lin.away && lin.loyalty >= 50 && s.time - (s.saga.linchong ?? s.time) >= 120 && !done(s, 'qixing')
    },
    text: '林冲来厅上找你，站了一会儿才开口。\n\n"小人自从上山，心里只挂着一件事。娘子还在东京岳丈张教头家里，高太尉的儿子不肯罢休。小人想搬取她上山。"\n\n这话他在心里搁了很久。先前不说，是不知道这山上能不能长住。',
    after: '',
    choices: (s) => [
      {
        label: '即刻派人去东京', cost: { stone: 10 }, hint: '林冲人心 +5　多一件差事：去东京接林娘子',
        run: () => {
          acceptArc(s, arc('letter'))
          sway([here(s, 'linchong')!], 5)
          note(s, '林娘子', 'send', '林冲想接家眷上山，你当即应了，派人去东京。')
          return '"教头早该说。"你叫人取了盘缠。\n\n林冲写了书信，封好，在手里攥了半天才递过来。\n\n议事里多了一件差事：去东京接林娘子。'
        },
      },
      {
        label: '眼下寨子不稳，过些日子再说', hint: '林冲人心 −10',
        run: () => {
          acceptArc(s, arc('letter'))
          sway([here(s, 'linchong')!], -10)
          note(s, '林娘子', 'wait', '林冲想接家眷上山，你说过些日子再说。')
          return '林冲说："头领说得是。"\n\n他再没有提过这件事。'
        },
      },
    ],
  },
  {
    id: 'wife', title: '林娘子上山', heroes: [], heat: 5, ok: '摆酒接风', art: 'hero:linchong',
    when: (s) => done(s, 'errand:wife'),
    text: '去东京的人回来了，带回来两乘轿子：林娘子、使女锦儿，还有岳丈张教头。\n\n高衙内逼亲逼得紧，娘子几回要寻短见，都叫锦儿拦下了。去的人说，再晚几个月，怕是接不着人了。',
    after: '林冲在金沙滩上接着，半天说不出话。\n\n当晚他敬了你一碗酒，什么也没说。',
    run: (s) => {
      const lin = here(s, 'linchong')
      if (lin) sway([lin], 30)
      note(s, '林娘子', 'saved', '林娘子、张教头从东京接上了山。')
    },
  },
  {
    id: 'winter', title: '头一个冬天', heroes: [], heat: 0, art: 'camp',
    when: (s) => calendar(s.time).season === 'winter',
    text: '头一场雪下来，库里的粮比账上少得快。天冷，人吃得多，田里又没有收成。\n\n这天金沙滩上来了一群逃荒的，二三十口，老的小的都有。说是济州一带遭了灾，官府的赈粮没见着一粒。\n\n杜迁来问：收不收？',
    after: '',
    choices: (s) => {
      const room = Math.max(0, popCap(s) - s.population)
      const stay = Math.min(3, room)
      return [
        {
          label: '开仓，都收下', cost: { grain: 40 }, hint: `${stay ? `流民 +${stay}　` : ''}民心 +6`,
          run: () => {
            acceptArc(s, arc('winter'))
            s.population += stay
            addGoodwill(s, 6)
            note(s, '过冬', 'open', '头一个冬天，逃荒的人到了金沙滩，你开仓都收下了。')
            return `粥棚搭在金沙滩上，烧了三天。${stay ? `有几家留了下来（流民 +${stay}）。` : '寨里住不下，'}余下的吃了几顿饱饭，开春前陆续走了。\n\n走的人把梁山泊三个字带到了很远的地方。`
          },
        },
        {
          label: '只留年轻力壮的', cost: { grain: 10 }, hint: `${room ? '流民 +1　' : ''}民心 −2`,
          run: () => {
            acceptArc(s, arc('winter'))
            if (room) s.population++
            addGoodwill(s, -2)
            note(s, '过冬', 'pick', '头一个冬天，逃荒的人到了金沙滩，你只留下了年轻力壮的。')
            return '挑出来的人上了船。余下的站在滩上，看着船划进芦苇里。\n\n有个老人朝山上望了很久，转身领着孩子走了。'
          },
        },
        {
          label: '一人给一升米，请他们往别处去', cost: { grain: 15 }, hint: '民心 +2',
          run: () => {
            acceptArc(s, arc('winter'))
            addGoodwill(s, 2)
            note(s, '过冬', 'alms', '头一个冬天，逃荒的人到了金沙滩，你一人给了一升米，请他们往别处去。')
            return '米是宋万一升一升量出去的。领了米的人磕了头，沿着湖岸往南走了。\n\n库里的粮，还得撑到开春。'
          },
        },
        {
          label: '关了寨门', hint: '民心 −6',
          run: () => {
            acceptArc(s, arc('winter'))
            addGoodwill(s, -6)
            note(s, '过冬', 'shut', '头一个冬天，逃荒的人到了金沙滩，你关了寨门。')
            return '渡船都收回了芦苇里。那群人在对岸等了两天，散了。\n\n雪化以后，有人在滩上拾到一只小孩的鞋。'
          },
        },
      ]
    },
  },
  {
    id: 'ice', title: '湖面冻实了', heroes: [], heat: 0, art: 'camp',
    when: (s) => { const c = calendar(s.time); return c.season === 'winter' && c.month >= 11 && s.heroes.length > 0 },
    text: '冬月里连着冷了十几天，水泊冻实了。喽啰在冰上走了个来回，说过得去车马。\n\n这一泊水是山寨的城墙。往年官府没有船，只能在对岸看着；如今不用船了。朱贵店里传来消息：郓城县的县尉正在点土兵。',
    after: '',
    choices: (s) => [
      {
        label: '连夜凿冰', cost: { wood: 30 }, hint: '湖心凿开一道水沟，上头虚盖一层雪',
        run: () => {
          acceptArc(s, arc('ice'))
          mark(s, 'ice:ready')
          note(s, '冰', 'cut', '湖面冻实了，你叫人连夜在湖心凿开了一道水沟。')
          return '全寨的人拿着镐头斧子上了冰。凿开的水沟有两丈宽，天亮前又结了一层薄冰，撒上雪，看不出来。'
        },
      },
      {
        label: '冰上堆柴草，等他们来了放火', cost: { wood: 15 }, hint: '民心 −3：要烧掉一片芦苇荡',
        run: () => {
          acceptArc(s, arc('ice'))
          mark(s, 'ice:ready')
          addGoodwill(s, -3)
          note(s, '冰', 'fire', '湖面冻实了，你叫人在冰上堆了柴草，预备放火。')
          return '柴草、芦苇捆子沿着金沙滩外的冰面堆了一圈，浇上了鱼油。\n\n那片芦苇荡是渔户冬天打柴的地方。'
        },
      },
      {
        label: '请渔户指路报信', hint: deed(s, '渔户') === 'ban' ? '你不许人家打鱼，没人肯来' : '哪里冰薄，打鱼的最清楚',
        can: () => deed(s, '渔户') !== 'ban',
        run: () => {
          acceptArc(s, arc('ice'))
          mark(s, 'ice:ready')
          note(s, '冰', 'fisher', '湖面冻实了，石碣村的渔户来指了哪里冰薄。')
          return '石碣村来了两个老渔户，在冰上走了半日，拿鱼叉一处一处戳给你看：这里底下有暗流，冻不实；那里是泉眼。\n\n他们说，土兵从对岸一动身，村里就有人来报。'
        },
      },
      {
        label: '使钱叫县尉回去', cost: { stone: 40 }, hint: '这一仗不用打了',
        run: () => {
          acceptArc(s, arc('ice'))
          mark(s, 'camp:ice')
          note(s, '冰', 'bribe', '湖面冻实了，你使钱买退了郓城县的土兵。')
          return '银子是朱贵托人送进县衙后门的。\n\n县尉带着土兵在湖边站了一个时辰，回去报了个"冰薄难行"。这个冬天他没有再来。'
        },
      },
      {
        label: '不必预备，来了再打',
        run: () => {
          acceptArc(s, arc('ice'))
          note(s, '冰', 'none', '湖面冻实了，你没有另作预备。')
          return '你叫人把山门守紧。\n\n冰面上一马平川，没有一处可以藏人。'
        },
      },
    ],
  },
  // ---------- 卷二　生辰纲（第十四至二十回） ----------
  {
    id: 'qixing', title: '晁盖七人来投', heroes: ['chaogai', 'wuyong', 'gongsunsheng', 'liutang', 'ruanxiaoer', 'ruanxiaowu', 'ruanxiaoqi'], heat: 35,
    when: (s) => done(s, 'vol1') && s.buildings.hall > 0,
    // 阮家兄弟是石碣村打鱼的：当初泊子里许不许人下网，他们记着
    run: (s) => {
      const ruan = ['ruanxiaoer', 'ruanxiaowu', 'ruanxiaoqi'].flatMap((id) => here(s, id) ?? [])
      const fish = deed(s, '渔户')
      if (fish === 'ban') { sway(ruan, -15); say(s, '阮家兄弟还记着：当初这泊子里不许他们下网（人心 −15）。') }
      if (fish === 'free') { sway(ruan, 10); say(s, '阮家兄弟还记着：当初这泊子许他们随便下网（人心 +10）。') }
    },
    text: '济州来了七个人，为头的是东溪村的晁保正，后面跟着教书的吴用、会法术的公孙胜、赤发鬼刘唐、石碣村打鱼的阮家三兄弟。\n\n他们在黄泥冈上劫了蔡太师十万贯生辰纲，事发了，济州府正在拿人。\n\n筵席上，七个人说起路上的事，林冲听得眼睛发亮。你越听越心惊：这一伙人的本事和名头，哪一个都在你之上。\n\n酒吃到一半，该你说话了。',
    after: '',
    choices: (s) => {
      const lin = here(s, 'linchong')
      const half = { stone: Math.floor(s.res.stone * 0.3) + 10, grain: Math.floor(s.res.grain * 0.3) }
      const seven = () => arc('qixing').heroes.map((id) => here(s, id)!)
      return [
        {
          label: '留下，重排座次', hint: '七人上山　风声 +35　他们未必服你',
          run: () => {
            acceptArc(s, arc('qixing'))
            if (lin) sway([lin], 10)
            note(s, '交椅', 'keep', '晁盖七人来投，你仍坐头一把交椅，请晁盖坐了第二把。')
            return '你请晁盖坐了第二把交椅，吴用第三，其余依次排下去。\n\n杜迁、宋万往下挪了好几位，都没说什么。林冲看了你一眼，这一回眼神里有些别的东西。\n\n官府已经知道生辰纲的人上了梁山。'
          },
        },
        {
          label: '留下，分钱粮给他们安家', cost: half, hint: '七人上山　风声 +35　人心各 +20',
          run: () => {
            acceptArc(s, arc('qixing'))
            sway(seven(), 20)
            if (lin) sway([lin], 15)
            note(s, '交椅', 'share', '晁盖七人来投，你开库分了一半钱粮给他们安家，交椅仍是你坐。')
            return '你叫人开了库房，钱粮分作两份，一份给新来的弟兄安家。\n\n晁盖起身，端端正正拜了一拜。"王头领如此相待，晁盖这七条性命，从今日起就是山寨的。"\n\n吴用摇着扇子，看了你很久。\n\n官府已经知道生辰纲的人上了梁山。'
          },
        },
        {
          label: '捧出银子，送他们下山', hint: lin ? '书里你就是这么做的' : '全山人心 −5　他们过些日子还会再来',
          run: () => {
            if (lin) {
              coup(s, lin)
              return ''
            }
            declineArc(s, arc('qixing'))
            note(s, '交椅', 'send', '晁盖七人来投，你捧出银子送他们下山。')
            return '"非是敝山不纳众位豪杰，奈缘粮少房稀，恐日后误了足下。"\n\n晁盖没有接银子，说了声打扰，带着人下山去了。他们没有走远，就住在朱贵的店里。'
          },
        },
      ]
    },
  },
  {
    id: 'baisheng', title: '白日鼠白胜', heroes: ['baisheng'], heat: 5, ok: '叫他坐下',
    when: (s) => done(s, 'errand:jail'),
    text: '白胜是叫人背上山的，两条腿在牢里打坏了。他不敢进厅，跪在门外。\n\n"是我供出来的，"他说，"打不过了。"',
    after: '你叫人扶他起来。"换了我，也未必扛得住。"\n\n他哭了一场，后来养好了腿，做了山寨的探子。',
  },
  {
    id: 'late', title: '东京来信', heroes: [], heat: 0, ok: '陪他坐一夜', art: 'hero:linchong',
    when: (s) => done(s, 'qixing') && !!here(s, 'linchong') && deed(s, '林娘子') !== 'send' && deed(s, '林娘子') !== 'saved' && s.time - s.saga.qixing >= 120,
    text: '林冲到底派了人去东京搬取家眷。两个月后，去的人回来了。\n\n娘子被高太尉威逼亲事，半年前已经自缢死了。张教头半月前也染病身故。只剩下使女锦儿，招了女婿在家过活。',
    after: '林冲听完，潸然泪下。从此他心里再没有牵挂。',
    run: (s) => {
      const lin = here(s, 'linchong')
      if (lin && deed(s, '林娘子') === 'wait') { sway([lin], -15); say(s, '林冲没有提你当初说的"过些日子"（人心 −15）。') }
      note(s, '林娘子', 'late', '林冲派人去东京接家眷，娘子半年前已经自缢。')
    },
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
    // 旧存档里先离山等着的人（见 alignOldSave），这一幕演到了就回来
    const back = here(s, id)
    if (back) delete back.away
    // 结过仇的不来；结过善缘的，上山时心里先向着你几分
    if (!d || here(s, id) || s.saga[`foe:${id}`]) continue
    joinHero(s, d, d.cls, false)
    if (s.saga[`friend:${id}`]) sway([here(s, id)!], 15)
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

/** 不收：容不得人，山上的人都看在眼里 */
export function declineArc(s: GameState, a: Arc) {
  mark(s, `no:${a.id}`)
  sway(s.heroes, -LOYALTY.turnedAway)
}

// ---------- 卷的节点 ----------

/** 卷一要办完的几幕（林冲那一幕另算：留下、打发都作数） */
const VOL1 = ['lizhai', 'zhugui', 'fish']

/** 卷一「立寨」过了没有。过了，卷二晁盖那伙人才会来 */
export const volumeOneDone = (s: GameState) => done(s, 'vol1')

// ---------- 旧存档对上主线 ----------

/** 打下了这一处，这几幕就都过去了 */
const PAST: Record<string, string[]> = {
  altar: ['lizhai', 'zhugui', 'fish', 'linchong', 'qixing', 'yangxiong', 'dengzhou'],
  valley: ['zhujia', 'leave', 'back'],
  backhill: ['chaijin', 'xuning', 'lingzhen', 'sanshan'],
}

/** 这几幕演到之前，人还在别处（关着，或者在对面阵上），不能先坐在山上 */
const NOT_YET: Record<string, (s: GameState) => boolean> = {
  zhujia: (s) => !s.mapsCleared.altar,
  chaijin: (s) => !s.mapsCleared.valley,
  sanshan: (s) => !done(s, 'camp:huyan'),
  qingzhou: (s) => !s.mapsCleared.backhill,
}

/** 没到时候的人去了哪里；不在表里的都回了二龙山 */
const WENT: Record<string, string> = {
  shiqian: '时迁叫祝家庄拿了去', husanniang: '扈三娘回了扈家庄', liying: '李应回了李家庄',
  chaijin: '柴进去高唐州探望叔叔，叫高廉下在了牢里', huyanzhuo: '呼延灼奉命回了东京',
}

/**
 * 主线重排之前的存档，好汉是凭名望来的，和回目对不上。读档时对一遍（对过的、新开的存档都不会动）：
 * 已经过去的几幕补记上，一同上山的人补齐，不再从头演；还没到时候的人先离山，等级、兵甲、人心都留着，演到那一幕就回来。
 * 返回有没有改动。
 */
export function alignOldSave(s: GameState): boolean {
  if (!s.seized || s.expedition || s.coup) return false
  const early = ARCS.filter((a) => !done(s, a.id) && a.heroes.some((id) => {
    const h = here(s, id)
    // 杨志在剪径的路上也能结识，不算数
    return h && !h.away && id !== 'yangzhi'
  }))
  // 新主线里，没有杨雄石秀那一幕就去不了祝家庄
  if (!early.length && !(s.mapsCleared.altar && !done(s, 'yangxiong'))) return false

  if (s.mapsCleared.backhill) {
    for (const id of ['hetao', 'huangan', 'huyan']) s.saga[`camp:${id}`] ??= s.time
    s.campaign = Math.max(s.campaign, 3)
    if (s.raid?.who) s.raid = null
  }

  const gone: Hero[] = []
  const settle = new Set(Object.keys(PAST).flatMap((m) => (s.mapsCleared[m] ? PAST[m] : [])))
  for (const a of early) {
    if (NOT_YET[a.id]?.(s)) gone.push(...a.heroes.flatMap((id) => here(s, id) ?? []).filter((h) => !h.away))
    else settle.add(a.id)
  }
  if (settle.size) settle.add('lizhai')
  if (settle.has('linchong') && s.buildings.array > 0) settle.add('zhugui')
  if (settle.has('baisheng')) s.saga['errand:jail'] ??= s.time

  for (const h of gone) { h.away = true; h.inParty = false }
  s.errands = s.errands.filter((e) => !gone.some((h) => h.id === e.hero))

  // 补上山的人不一个个报，也不惊动官府
  const log = [...s.log]
  const came: Hero[] = []
  for (const a of ARCS) {
    if (!settle.has(a.id) || done(s, a.id)) continue
    for (const id of a.heroes) {
      const d = HEROES.find((x) => x.id === id)
      if (!d || here(s, id) || s.saga[`foe:${id}`]) continue
      const h = joinHero(s, d, d.cls, false)
      h.inParty = false
      came.push(h)
    }
    mark(s, a.id)
  }
  s.log = log

  // 离山的人空出来的位置，先让原来就在山上的人顶
  for (const h of s.heroes) if (gone.length && party(s).length < BALANCE.partySize && !isAway(s, h)) h.inParty = true

  // 门外等着的要是主线里的人，请他先回去，到了时候自会再来
  const [kind, who] = (s.visitor ?? '').split(':')
  if (kind === 'arc' || (kind === 'hero' && SAGA_HEROES.has(who))) { s.visitor = null; s.visitorTimer = 60 }

  if (came.length) say(s, `${came.map((h) => h.name).join('、')}早已上了山，各坐一把交椅。`)
  if (gone.length) {
    const hill = gone.filter((h) => !WENT[h.who!]).map((h) => h.name)
    const bits = [...gone.flatMap((h) => WENT[h.who!] ?? []), ...(hill.length ? [`${hill.join('、')}回了二龙山`] : [])]
    say(s, `${bits.join('；')}。日后自会再上山来。`)
  }
  return true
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
    id: 'wife', title: '去东京接林娘子', seconds: 300,
    open: (s) => deed(s, '林娘子') === 'send',
    text: '林娘子还在东京岳丈张教头家里，高衙内不肯罢休。带上林冲的书信，把一家人悄悄接出城。',
  },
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
  // 卷一的节点：寨规立了、店开了、泊子有了说法、林冲的事拿了主意（留下，或者打发过一回）
  if (!done(s, 'vol1') && VOL1.every((id) => done(s, id)) && (done(s, 'linchong') || done(s, 'no:linchong'))) {
    mark(s, 'vol1')
    say(s, '卷一「立寨」到这里。往后来的人，名头一个比一个大。')
  }
  // 卷一加了「水泊归谁」之前的存档：晁盖都上了山，这件事就算过去了
  if (done(s, 'qixing')) { s.saga.fish ??= s.saga.qixing; s.saga.vol1 ??= s.saga.qixing }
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
    [s.buildings.array < 1, '在水泊对岸开一家酒店，山上要有个耳目。'],
    [s.buildings.hall < 1, '把聚义厅立起来，山寨才像个山寨。'],
    [s.buildings.gate < 1, '修起山门和渡船，才下得了山。'],
    [!s.mapsCleared.altar, '祝家庄扣着时迁，扬言要踏平梁山泊。'],
    [!s.mapsCleared.valley, '柴进陷在高唐州的死牢里。'],
    [!done(s, 'camp:huyan'), '高廉是高太尉的兄弟。东京点了呼延灼，连环马正在路上。'],
    [!s.mapsCleared.backhill, '呼延灼投了青州，三山的好汉等着合兵打城。'],
  ]
  const next = steps.find(([todo]) => todo)
  return next ? [next[1]] : ['三山聚义之后的事，还没有写到。']
}
