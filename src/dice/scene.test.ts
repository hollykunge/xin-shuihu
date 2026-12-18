import { Quaternion, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { relabel } from './scene'

// 和 scene.ts 里一样：方块六面 +x −x +y −y +z −z 各是几点
const FACE_NUM = [3, 4, 1, 6, 2, 5]
const AXES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map(([x, y, z]) => new Vector3(x, y, z))

describe('点子对位', () => {
  it('物理上哪面朝天都行：点子整体一转，朝天的就是要的点数', () => {
    for (let up = 0; up < 6; up++)
      for (let num = 1; num <= 6; num++)
        for (let pick = 0; pick < 4; pick++) {
          const label = relabel(up, num, pick)
          // 骰子自己的转向随便取一个，让 up 那面朝天
          const body = new Quaternion().setFromUnitVectors(AXES[up], new Vector3(0, 1, 0))
          const shown = body.clone().multiply(label)
          const top = AXES[FACE_NUM.indexOf(num)].clone().applyQuaternion(shown)
          expect(top.y).toBeCloseTo(1, 6)
        }
  })
})
