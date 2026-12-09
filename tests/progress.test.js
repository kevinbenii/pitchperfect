import { describe, it, expect } from 'vitest'
import { progressSummary, sparkPoints } from '../src/core/progress.js'

const call = (day, overall, scores = {}) => ({ id: `c${day}`, createdAt: `2026-12-0${day}T10:00:00Z`, score: { overall, scores } })

describe('progressSummary', () => {
  it('returns null with no scored calls', () => {
    expect(progressSummary([])).toBeNull()
    expect(progressSummary(null)).toBeNull()
    expect(progressSummary([{ score: { overall: 'x' } }])).toBeNull()
  })
  it('orders by date, so newest-first storage still gives the right trend', () => {
    const h = [call(4, 80, { discovery: 4, close: 5 }), call(3, 70, { discovery: 3, close: 4 }), call(2, 40, { discovery: 2, close: 3 }), call(1, 30, { discovery: 1, close: 3 })]
    const p = progressSummary(h)
    expect(p.calls).toBe(4)
    expect(p.average).toBe(55)
    expect(p.best).toBe(80)
    expect(p.latest).toBe(80)
    expect(p.trend).toBe(40)
    expect(p.series).toEqual([30, 40, 70, 80])
    expect(p.weakest.id).toBe('discovery')
    expect(p.dims.find((d) => d.id === 'close').avg).toBe(3.8)
  })
  it('has no trend with a single call and clamps bad scores', () => {
    const p = progressSummary([call(1, 150)])
    expect(p.trend).toBeNull()
    expect(p.best).toBe(100)
    expect(p.weakest).toBeNull()
  })
})

describe('sparkPoints', () => {
  it('maps 0 to the bottom and 100 to the top', () => {
    expect(sparkPoints([0, 100], 100, 40, 0)).toBe('0.0,40.0 100.0,0.0')
    expect(sparkPoints([])).toBe('')
  })
})
