// 物理在后台线程里算：主线程只管画，打开掷骰画面时不会卡一下
import { simulate } from './physics'

self.onmessage = (e: MessageEvent<number>) => {
  self.postMessage(simulate(e.data))
}
