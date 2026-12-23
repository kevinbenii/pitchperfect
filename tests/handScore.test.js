import { describe, expect, it } from 'vitest'
import { compareScores, handScoreProgress, isComplete, needsBlindScore } from '../src/core/handScore.js'

const labels = { discovery: 4, listening: 3, value: 2, objections: 5, close: 1 }

describe('blind hand-scoring', () => {
  it('needs a whole 1-5 score for every skill', () => {
    expect(isComplete(labels)).toBe(true)
    expect(isComplete({ ...labels, close: undefined })).toBe(false)
    expect(isComplete({ ...labels, close: 6 })).toBe(false)
    expect(isComplete({ ...labels, close: '3' })).toBe(false)
    expect(isComplete(null)).toBe(false)
  })
  it('hides scores only for the rep\'s own unscored calls, and only when switched on', () => {
    const call = { id: 'call-1' }
    expect(needsBlindScore(call, true, [])).toBe(true)
    expect(needsBlindScore(call, true, [{ id: 'call-1', labels: { discovery: 4 } }])).toBe(true)
    expect(needsBlindScore(call, true, [{ id: 'call-1', labels }])).toBe(false)
    expect(needsBlindScore(call, false, [])).toBe(false)
    expect(needsBlindScore({ ...call, sample: true }, true, [])).toBe(false)
    expect(needsBlindScore({ ...call, revealed: true }, true, [])).toBe(false)
    expect(needsBlindScore(call, true, null)).toBe(true)
  })
  it('compares your scores with the coach', () => {
    const r = compareScores(labels, { overall: 60, scores: { discovery: 4, listening: 4, value: 5, objections: 4, close: 1 } })
    expect(r.dims.map((d) => d.gap)).toEqual([0, 1, 3, -1, 0])
    expect(r).toMatchObject({ you: 56, coach: 60, withinOne: 4 })
    expect(compareScores({}, { scores: labels })).toBeNull()
    expect(compareScores(labels, undefined)).toBeNull()
  })
  it('counts complete and blind hand scores', () => {
    expect(handScoreProgress([{ labels, blind: true }, { labels }, { labels: {}, blind: true }, null])).toEqual({ done: 2, blind: 1, target: 30 })
    expect(handScoreProgress(undefined).done).toBe(0)
  })
})
