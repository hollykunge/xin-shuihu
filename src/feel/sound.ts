// 轻量音效：全部用 Web Audio 现场合成，不带任何音频文件，没有版权问题，也不增加包体。
// 浏览器要求第一次用户手势之后才能出声，所以 AudioContext 在第一次点按时才建。
import { getPrefs } from './prefs'

let ctx: AudioContext | null = null
let master: GainNode | null = null
let noiseBuf: AudioBuffer | null = null

function audio(): AudioContext | null {
  if (!getPrefs().sound) return null
  try {
    if (!ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AC) return null
      ctx = new AC()
      master = ctx.createGain()
      master.gain.value = 0.55
      master.connect(ctx.destination)
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {})
    return ctx
  } catch {
    return null
  }
}

function noise(c: AudioContext): AudioBuffer {
  if (!noiseBuf) {
    noiseBuf = c.createBuffer(1, c.sampleRate * 0.5, c.sampleRate)
    const d = noiseBuf.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  }
  return noiseBuf
}

/** 一个音：从 at 秒后开始，音量 vol，按指数衰减 len 秒 */
function tone(c: AudioContext, freq: number, at: number, len: number, vol: number, type: OscillatorType = 'sine', glide?: number) {
  const t = c.currentTime + at
  const o = c.createOscillator()
  const g = c.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, t)
  if (glide) o.frequency.exponentialRampToValueAtTime(glide, t + len)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(vol, t + 0.006)
  g.gain.exponentialRampToValueAtTime(0.0001, t + len)
  o.connect(g).connect(master!)
  o.start(t)
  o.stop(t + len + 0.02)
}

/** 一段滤过的噪声：木头、脚步、刀风 */
function hiss(c: AudioContext, at: number, len: number, vol: number, freq: number, q = 1.2, type: BiquadFilterType = 'bandpass') {
  const t = c.currentTime + at
  const s = c.createBufferSource()
  s.buffer = noise(c)
  const f = c.createBiquadFilter()
  f.type = type
  f.frequency.value = freq
  f.Q.value = q
  const g = c.createGain()
  g.gain.setValueAtTime(vol, t)
  g.gain.exponentialRampToValueAtTime(0.0001, t + len)
  s.connect(f).connect(g).connect(master!)
  s.start(t)
  s.stop(t + len + 0.02)
}

function play(fn: (c: AudioContext) => void) {
  const c = audio()
  if (!c || !master) return
  try {
    fn(c)
  } catch {
    // 出不了声不影响游戏
  }
}

export const sfx = {
  /** 点按钮：一声短促的木头轻响 */
  tap: () => play((c) => {
    hiss(c, 0, 0.035, 0.22, 2200, 2)
    tone(c, 820, 0, 0.05, 0.08, 'triangle', 600)
  }),
  /** 建成：两记木槌 + 一声闷响 */
  build: () => play((c) => {
    for (const at of [0, 0.13]) {
      hiss(c, at, 0.07, 0.4, 700, 1.5)
      tone(c, 180, at, 0.12, 0.25, 'sine', 120)
    }
    tone(c, 90, 0.26, 0.35, 0.3, 'sine', 60)
  }),
  /** 打造：铁砧上一声当 */
  forge: () => play((c) => {
    hiss(c, 0, 0.03, 0.3, 4000, 1)
    for (const [f, v, l] of [[523, 0.14, 0.9], [1347, 0.08, 0.6], [2211, 0.05, 0.45], [3120, 0.03, 0.3]] as const) tone(c, f, 0, l, v)
  }),
  /** 好汉上山、剧情：一声低沉的锣 */
  gong: () => play((c) => {
    tone(c, 98, 0, 2.2, 0.22, 'sine', 92)
    tone(c, 196, 0.01, 1.6, 0.1, 'sine', 188)
    tone(c, 293, 0.02, 1.1, 0.06, 'triangle', 286)
    hiss(c, 0, 0.12, 0.12, 300, 0.8, 'lowpass')
  }),
  /** 招募：一声鼓 + 一记拨弦 */
  recruit: () => play((c) => {
    tone(c, 110, 0, 0.3, 0.32, 'sine', 70)
    hiss(c, 0, 0.08, 0.2, 200, 0.7, 'lowpass')
    tone(c, 392, 0.12, 0.5, 0.1, 'triangle')
    tone(c, 587, 0.2, 0.6, 0.08, 'triangle')
  }),
  /** 战斗中的一击 */
  hit: () => play((c) => {
    hiss(c, 0, 0.09, 0.28, 900, 0.9)
    tone(c, 140, 0, 0.1, 0.18, 'sine', 70)
  }),
  /** 得胜：三声鼓 + 上行的五声音阶 */
  win: () => play((c) => {
    for (const at of [0, 0.16, 0.32]) tone(c, 100, at, 0.25, 0.3, 'sine', 65)
    ;[392, 440, 587, 784].forEach((f, i) => tone(c, f, 0.45 + i * 0.11, 0.7, 0.1, 'triangle'))
  }),
  /** 败退：低沉下行 */
  lose: () => play((c) => {
    tone(c, 196, 0, 0.9, 0.14, 'triangle', 147)
    tone(c, 147, 0.35, 1.2, 0.14, 'triangle', 98)
    hiss(c, 0, 0.3, 0.1, 250, 0.7, 'lowpass')
  }),
  /** 骰子磕在桌上：k 是这一下的轻重，0–1 */
  clack: (k = 1) => play((c) => {
    hiss(c, 0, 0.035, 0.32 * k, 3000 + Math.random() * 900, 2.4)
    tone(c, 1100 + Math.random() * 500, 0, 0.05, 0.07 * k, 'triangle', 700)
    tone(c, 240, 0, 0.06, 0.12 * k, 'sine', 140)
  }),
  /** 骰子磕在瓷碗上：一声清脆的叮 */
  ting: (k = 1) => play((c) => {
    tone(c, 2637, 0, 0.5, 0.05 * k, 'sine')
    tone(c, 3951, 0, 0.3, 0.025 * k, 'sine')
  }),
  /** 掷出豹子：一串清亮的磬声 */
  chime: () => play((c) => {
    ;[784, 988, 1175, 1568].forEach((f, i) => tone(c, f, i * 0.07, 1.1, 0.07, 'sine'))
  }),
  /** 弹出确认框 */
  open: () => play((c) => {
    hiss(c, 0, 0.12, 0.12, 1400, 0.6)
    tone(c, 330, 0, 0.25, 0.06, 'triangle')
  }),
}

/** 在打开声音开关时调用：先建好 AudioContext，顺便试一声 */
export function unlockAudio() {
  sfx.tap()
}
