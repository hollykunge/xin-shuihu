import { describe, expect, it } from 'vitest'
import { cleanFlagText, newGame, setFlagText } from './camp'

describe('旗字', () => {
  it('最多两个字，去掉空白和标点', () => {
    expect(cleanFlagText(' 宋 ')).toBe('宋')
    expect(cleanFlagText('替天行道')).toBe('替天')
    expect(cleanFlagText('「晁」！')).toBe('晁')
  })
  it('题了就记进存档，清空就去掉', () => {
    const g = newGame()
    setFlagText(g, '晁')
    expect(g.flagText).toBe('晁')
    setFlagText(g, '  ')
    expect(g.flagText).toBeUndefined()
  })
})
