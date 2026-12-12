/**
 * dsh-peak-block 纯逻辑单测：梁文峰时间判定、官方判定、拦截决策四象限。
 * 运行：pnpm test
 */
import { describe, expect, it } from 'vitest'
import { DEFAULT_PEAK, decide, isOfficial, isPeakBeijing } from '../src/index.ts'

/** 构造北京时刻 UTC+8 对应的 epoch ms，与系统时区无关。 */
function beijing(y: number, m: number, d: number, h = 0, min = 0): number {
  const month = m - 1 // JS 月份 0 起
  return Date.UTC(y, month, d, h - 8, min, 0, 0)
}

describe('isPeakBeijing', () => {
  it('周一 09:00 为峰', () => {
    expect(isPeakBeijing(beijing(2026, 7, 13, 9))).toBe(true)
  })
  it('周一 11:00 为峰', () => {
    expect(isPeakBeijing(beijing(2026, 7, 13, 11))).toBe(true)
  })
  it('周一 12:00 为谷，不含 12', () => {
    expect(isPeakBeijing(beijing(2026, 7, 13, 12))).toBe(false)
  })
  it('周一 07:00 为谷', () => {
    expect(isPeakBeijing(beijing(2026, 7, 13, 7))).toBe(false)
  })
  it('周一 14:00 为峰', () => {
    expect(isPeakBeijing(beijing(2026, 7, 13, 14))).toBe(true)
  })
  it('周一 18:00 为谷，18 整点不在内', () => {
    expect(isPeakBeijing(beijing(2026, 7, 13, 18))).toBe(false)
  })
  it('周六全天谷', () => {
    expect(isPeakBeijing(beijing(2026, 7, 18, 9))).toBe(false)
  })
  it('周日全天谷', () => {
    expect(isPeakBeijing(beijing(2026, 7, 19, 14))).toBe(false)
  })
  it('元旦当天周四全天谷', () => {
    expect(isPeakBeijing(beijing(2026, 1, 1, 10))).toBe(false)
  })
  it('春节假期内周二全天谷', () => {
    expect(isPeakBeijing(beijing(2026, 2, 17, 10))).toBe(false)
  })
  it('国庆假期内周四全天谷', () => {
    expect(isPeakBeijing(beijing(2026, 10, 1, 10))).toBe(false)
  })
  it('春节假期结束后的周二恢复为峰', () => {
    expect(isPeakBeijing(beijing(2026, 2, 24, 10))).toBe(true)
  })
  it('调休补班的周六仍全天谷', () => {
    expect(isPeakBeijing(beijing(2026, 2, 14, 10))).toBe(false)
  })
  it('2027 元旦周五全天谷', () => {
    expect(isPeakBeijing(beijing(2027, 1, 1, 10))).toBe(false)
  })
  it('2027 春节假期内周一全天谷', () => {
    expect(isPeakBeijing(beijing(2027, 2, 8, 10))).toBe(false)
  })
  it('2027 春节补班的周日仍全天谷', () => {
    expect(isPeakBeijing(beijing(2027, 2, 14, 10))).toBe(false)
  })
  it('2027 春节假期结束后的周一恢复为峰', () => {
    expect(isPeakBeijing(beijing(2027, 2, 15, 10))).toBe(true)
  })
  it('2027 劳动节假期内周二全天谷', () => {
    expect(isPeakBeijing(beijing(2027, 5, 4, 10))).toBe(false)
  })
  it('2027 端午与中秋单日均为谷', () => {
    expect(isPeakBeijing(beijing(2027, 6, 9, 10))).toBe(false)
    expect(isPeakBeijing(beijing(2027, 9, 15, 10))).toBe(false)
  })
  it('2027 国庆假期内周二全天谷', () => {
    expect(isPeakBeijing(beijing(2027, 10, 5, 10))).toBe(false)
  })
  it('无效时间戳按谷处理且不抛', () => {
    expect(isPeakBeijing(NaN)).toBe(false)
    expect(isPeakBeijing(Infinity)).toBe(false)
    expect(isPeakBeijing(-Infinity)).toBe(false)
    expect(isPeakBeijing(8.7e15)).toBe(false)
  })

  const alwaysPeak = { days: [0, 1, 2, 3, 4, 5, 6], hourRanges: [[0, 24]] as Array<[number, number]>, weekendOffPeak: false }
  it('覆写窗口后周末也峰', () => {
    expect(isPeakBeijing(beijing(2026, 7, 19, 14), alwaysPeak)).toBe(true)
  })
  it('只关周末谷但 days 仍工作日，周末仍非峰', () => {
    expect(isPeakBeijing(beijing(2026, 7, 19, 14), { ...DEFAULT_PEAK, weekendOffPeak: false })).toBe(false)
  })
})

describe('isOfficial', () => {
  it('deepseek 非官方，不按前缀', () => {
    expect(isOfficial('deepseek')).toBe(false)
  })
  it('deepseek-official 是官方', () => {
    expect(isOfficial('deepseek-official')).toBe(true)
  })
  it('deepseek-account 也是官方，DSH 0.2 实际会话走这条', () => {
    expect(isOfficial('deepseek-account')).toBe(true)
  })
  it('显式名单给了就只认名单里的，不再默认认 account', () => {
    expect(isOfficial('deepseek-account', ['deepseek-official'])).toBe(false)
  })
  it('opencode-go 非官方，默认', () => {
    expect(isOfficial('opencode-go')).toBe(false)
  })
  it('显式名单精确匹配', () => {
    expect(isOfficial('custom-official', ['custom-official'])).toBe(true)
  })
  it('显式名单不匹配', () => {
    expect(isOfficial('opencode-go', ['custom-official'])).toBe(false)
  })
})

describe('decide', () => {
  const seedOfficial = { provider: 'deepseek-official', model: 'deepseek-v4-flash' }
  const seedProxy = { provider: 'opencode-go', model: 'deepseek-v4-flash' }
  const atPeak = { timeMs: beijing(2026, 7, 13, 10), peakWindow: DEFAULT_PEAK }
  const atOff = { timeMs: beijing(2026, 7, 13, 7), peakWindow: DEFAULT_PEAK }

  it('峰时 + 官方 + 无目标 → block', () => {
    expect(decide(seedOfficial, atPeak).action).toBe('block')
  })
  it('峰时 + 官方 + 有目标 → switch', () => {
    expect(decide(seedOfficial, { ...atPeak, targetProvider: 'opencode-go' }).action).toBe('switch')
  })
  it('峰时 + 非官方 → pass', () => {
    expect(decide(seedProxy, atPeak).action).toBe('pass')
  })
  it('谷时 + 官方 → pass', () => {
    expect(decide(seedOfficial, atOff).action).toBe('pass')
  })
  it('法定节假日 + 官方 → pass', () => {
    const atHoliday = { timeMs: beijing(2026, 10, 1, 10), peakWindow: DEFAULT_PEAK }
    expect(decide(seedOfficial, atHoliday).action).toBe('pass')
  })
  it('switch 后 provider 为目标', () => {
    const decision = decide(seedOfficial, { ...atPeak, targetProvider: 'opencode-go' })
    expect(decision.action === 'switch' ? decision.config.provider : undefined).toBe('opencode-go')
  })
  it('switch 保留 model', () => {
    const decision = decide(seedOfficial, { ...atPeak, targetProvider: 'opencode-go' })
    expect(decision.action === 'switch' ? decision.config.model : undefined).toBe('deepseek-v4-flash')
  })
})
