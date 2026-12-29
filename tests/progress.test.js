import { describe, it, expect } from 'vitest'
import { progressSummary, sparkPoints, historyToCsv, csvCell, scorecardPrintTitle, parseWeeklyGoal, weekStart, weeklyGoal, buyerStats, scorecardSummaryText, changeSinceLast } from '../src/core/progress.js'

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
  it('compares the first and latest calls for each skill', () => {
    const scores = [1, 2, 3, 3, 4, 5, 5]
    const p = progressSummary(scores.map((v, i) => call(i + 1, 50, { discovery: v, close: 3, ...(i === 6 && { value: 2 }) })))
    expect(p.dims.find((d) => d.id === 'discovery')).toMatchObject({ first: 2, latest: 4.7, change: 2.7, compared: 3 })
    expect(p.dims.find((d) => d.id === 'close')).toMatchObject({ first: 3, latest: 3, change: 0 })
    expect(p.dims.find((d) => d.id === 'value')).toMatchObject({ avg: 2, first: null, latest: null, change: null, compared: 0 })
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

describe('historyToCsv', () => {
  it('writes one row per scored call, oldest first, with rubric columns', () => {
    const h = [
      { ...call(3, 80, { discovery: 4, close: 5 }), outcome: 'won', personaName: 'Dana, CFO' },
      { ...call(1, 40, { discovery: 2 }), outcome: 'lost', personaName: 'Sam' },
      { id: 'x', createdAt: '2026-12-02T10:00:00Z', score: {} },
    ]
    const lines = historyToCsv(h).trim().split('\r\n')
    expect(lines[0]).toBe('date,buyer,outcome,overall_0_100,discovery_1_5,listening_1_5,value_1_5,objections_1_5,close_1_5')
    expect(lines).toHaveLength(3)
    expect(lines[1]).toBe('2026-12-01T10:00:00.000Z,Sam,Hung up,40,2,,,,')
    expect(lines[2]).toBe('2026-12-03T10:00:00.000Z,"Dana, CFO",Next step,80,4,,,,5')
  })
  it('neutralises spreadsheet formulas and quotes', () => {
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`)
    expect(csvCell('@SUM(A1)')).toBe("'@SUM(A1)")
    expect(csvCell(-3)).toBe('-3')
    expect(csvCell(NaN)).toBe('')
    expect(historyToCsv(null)).toBe('date,buyer,outcome,overall_0_100,discovery_1_5,listening_1_5,value_1_5,objections_1_5,close_1_5\r\n')
  })
})

describe('focusDrill', () => {
  it('returns the drill for the weakest skill with a built-in buyer', async () => {
    const { focusDrill, DRILLS } = await import('../src/core/progress.js')
    const { RUBRIC } = await import('../src/core/rubric.js')
    const { PERSONAS } = await import('../src/core/personas.js')
    for (const d of RUBRIC) {
      expect(DRILLS[d.id].steps.length).toBe(3)
      expect(PERSONAS.some((p) => p.id === DRILLS[d.id].buyerId)).toBe(true)
    }
    const d = focusDrill({ weakest: { id: 'objections', label: 'Objection handling', avg: 2.1 } })
    expect(d).toMatchObject({ skill: 'objections', buyerId: 'cfo', avg: 2.1 })
  })
  it('returns null for no summary, no weakest skill or an unknown id', async () => {
    const { focusDrill } = await import('../src/core/progress.js')
    expect(focusDrill(null)).toBeNull()
    expect(focusDrill({ weakest: null })).toBeNull()
    expect(focusDrill({ weakest: { id: 'constructor' } })).toBeNull()
  })
})

describe('scorecardPrintTitle', () => {
  it('builds a file-name-safe title from the buyer and date', () => {
    expect(scorecardPrintTitle({ createdAt: '2026-12-18T14:05:00.000Z' }, 'Dana Cole')).toBe('PitchPerfect scorecard - Dana Cole - 2026-12-18')
  })
  it('strips path and markup characters and caps the length', () => {
    const t = scorecardPrintTitle({ createdAt: '2026-12-18T00:00:00Z' }, '../<script>alert(1)</script>/x'.repeat(5))
    expect(t).not.toMatch(/[<>/\\()]/)
    expect(t.length).toBeLessThanOrEqual('PitchPerfect scorecard - '.length + 40 + ' - 2026-12-18'.length)
  })
  it('drops a missing name or bad date', () => {
    expect(scorecardPrintTitle({ createdAt: 'nope' }, '')).toBe('PitchPerfect scorecard')
    expect(scorecardPrintTitle(null, 'Kofi Mensah')).toBe('PitchPerfect scorecard - Kofi Mensah')
  })
})

describe('weekly practice goal', () => {
  // Wednesday 17 Dec 2025, local time; that week starts Monday 15 Dec.
  const now = new Date(2025, 11, 17, 12, 0)
  const at = (y, m, d, h = 10) => ({ createdAt: new Date(y, m, d, h).toISOString() })
  it('parses goals into 1-14 whole calls', () => {
    expect(parseWeeklyGoal('5')).toBe(5)
    expect(parseWeeklyGoal(0)).toBe(1)
    expect(parseWeeklyGoal(99)).toBe(14)
    expect(parseWeeklyGoal('abc')).toBe(3)
    expect(parseWeeklyGoal(null)).toBe(1)
  })
  it('weeks start on Monday', () => {
    expect(weekStart(new Date(2025, 11, 21, 23)).getDate()).toBe(15)
    expect(weekStart(new Date(2025, 11, 15, 0, 5)).getDate()).toBe(15)
  })
  it('counts this week and keeps the streak while the week is still open', () => {
    const h = [at(2025, 11, 16), at(2025, 11, 9), at(2025, 11, 10), at(2025, 11, 2), at(2025, 11, 3)]
    expect(weeklyGoal(h, 2, now)).toEqual({ goal: 2, done: 1, left: 1, met: false, streak: 2 })
    expect(weeklyGoal([...h, at(2025, 11, 17, 9)], 2, now)).toMatchObject({ done: 2, met: true, streak: 3 })
  })
  it('a missed week breaks the streak; bad or future dates are ignored', () => {
    const h = [at(2025, 11, 9), at(2025, 10, 25), { createdAt: 'nope' }, at(2025, 11, 19)]
    expect(weeklyGoal(h, 1, now)).toMatchObject({ done: 0, streak: 1 })
    expect(weeklyGoal(undefined, 3, now)).toEqual({ goal: 3, done: 0, left: 3, met: false, streak: 0 })
  })
})

describe('buyerStats', () => {
  const call = (personaId, overall, createdAt, outcome = 'open', personaName) => ({ personaId, personaName, outcome, createdAt, score: { overall } })
  const history = [
    call('cfo', 80, '2026-12-03T10:00:00Z', 'won'),
    call('owner', 50, '2026-12-01T10:00:00Z'),
    call('cfo', 60, '2026-12-02T10:00:00Z', 'lost'),
    call('owner', 70, '2026-12-04T10:00:00Z', 'won'),
    call('cfo', 120, '2026-12-05T10:00:00Z', 'won'),
    { personaId: 'it', createdAt: '2026-12-06T10:00:00Z', score: {} },
  ]
  it('groups by buyer with average, best, latest and next-step rate', () => {
    const rows = buyerStats(history)
    expect(rows.map((r) => r.key)).toEqual(['cfo', 'owner'])
    expect(rows[0]).toMatchObject({ calls: 3, average: 80, best: 100, latest: 100, nextSteps: 2, nextStepRate: 67 })
    expect(rows[1]).toMatchObject({ calls: 2, average: 60, best: 70, latest: 70, nextSteps: 1, nextStepRate: 50 })
  })
  it('uses the given names and keeps custom buyers apart', () => {
    const rows = buyerStats([call('custom-a', 40, '2026-12-01T00:00:00Z', 'open', 'Dana'), call('custom-b', 90, '2026-12-02T00:00:00Z', 'won', 'Dana')], (c) => c.personaName)
    expect(rows).toHaveLength(2)
    expect(rows.every((r) => r.name === 'Dana')).toBe(true)
  })
  it('is empty for missing or junk history', () => {
    expect(buyerStats(undefined)).toEqual([])
    expect(buyerStats([null, { score: { overall: 'x' } }])).toEqual([])
  })
})

describe('scorecardSummaryText', () => {
  const rubric = [{ id: 'discovery', label: 'Discovery' }, { id: 'close', label: 'Close' }]
  const c = { createdAt: '2026-12-21T09:00:00Z', outcome: 'won', score: { overall: 82.4, scores: { discovery: 4, close: 9 } }, turns: [{ speaker: 'rep', text: 'SECRET PRICING' }] }
  it('lists overall, outcome, each skill and up to three tips', () => {
    const t = scorecardSummaryText(c, 'Dana Cole', rubric, [{ label: 'Close', tip: 'Ask for a date.' }, { label: 'a', tip: 'b' }, { label: 'c', tip: 'd' }, { label: 'e', tip: 'f' }])
    expect(t).toContain('PitchPerfect practice call with Dana Cole (2026-12-21)')
    expect(t).toContain('Overall: 82/100 · next step booked')
    expect(t).toContain('- Discovery: 4/5')
    expect(t).toContain('- Close: n/a')
    expect(t).toContain('1. Close: Ask for a date.')
    expect(t).not.toContain('e: f')
  })
  it('never includes the transcript and strips control characters', () => {
    const t = scorecardSummaryText(c, 'Bad\u0007Name\nInjected', rubric, [])
    expect(t).not.toContain('SECRET')
    expect(t).not.toContain('\u0007')
    expect(t.split('\n')[0]).toBe('PitchPerfect practice call with Bad Name Injected (2026-12-21)')
  })
  it('copes with a missing score', () => {
    expect(scorecardSummaryText({}, '', rubric)).toContain('Overall: n/a · no next step yet')
  })
})

describe('changeSinceLast', () => {
  const mk = (id, day, overall, extra = {}) => ({ id, personaId: 'cfo', createdAt: `2026-12-${day}T10:00:00Z`, score: { overall, scores: { discovery: 3, close: 2 } }, ...extra })
  const now = mk('now', '20', 71, { score: { overall: 71, scores: { discovery: 5, close: 1 } } })
  it('uses the latest earlier call with the same buyer', () => {
    const r = changeSinceLast(now, [now, mk('later', '21', 99), mk('other', '19', 10, { personaId: 'it' }), mk('old', '10', 40), mk('prev', '18', 60)])
    expect(r).toMatchObject({ before: 60, after: 71, change: 11, date: '2026-12-18T10:00:00Z' })
    expect(r.dims.map((d) => [d.id, d.change])).toEqual([['discovery', 2], ['close', -1]])
  })
  it('returns null for samples, first calls and broken history', () => {
    expect(changeSinceLast({ ...now, sample: true }, [mk('prev', '18', 60)])).toBeNull()
    expect(changeSinceLast(now, [now])).toBeNull()
    expect(changeSinceLast(now, [null, { personaId: 'cfo' }, mk('x', '18', 'high'), mk('s', '18', 60, { sample: true })])).toBeNull()
    expect(changeSinceLast(null, null)).toBeNull()
  })
})
