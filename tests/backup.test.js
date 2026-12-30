import { describe, expect, it } from 'vitest'
import { BACKUP, makeBackup, mergeBackup, readBackup, restoreMessage } from '../src/core/backup.js'
import { scoreHeuristic } from '../src/core/rubric.js'
import { buildPersona } from '../src/core/customPersona.js'

const turns = [
  { speaker: 'buyer', text: 'Marcus Reed. What is this about?', startMs: 0, endMs: 0 },
  { speaker: 'rep', text: 'How do you plan routes today?', startMs: 0, endMs: 2500, typed: true },
]
const call = (id, day = 1, extra = {}) => ({ id, personaId: 'cfo', personaName: 'Marcus Reed', createdAt: `2026-12-${String(day).padStart(2, '0')}T10:00:00.000Z`, provider: 'offline', outcome: 'won', turns, score: scoreHeuristic({ turns }), ...extra })
const labels = { discovery: 4, listening: 3, value: 2, objections: 5, close: 1 }
const hand = (id) => ({ id, personaId: 'cfo', source: 'hand', blind: true, labels, turns })
const { persona } = buildPersona({ name: 'Ana', title: 'COO', company: 'Acme', productName: 'X', productPitch: 'Y', pains: [{ text: 'Slow', keywords: 'slow' }], objections: [{ text: 'Cost?', resolvers: 'free' }] }, { id: 'custom-ana' })
const file = (over = {}) => JSON.stringify({ ...makeBackup({ history: [call('call-1')], handScores: [hand('call-1')], personas: [persona], weeklyGoal: 5 }), ...over })
const empty = { history: [], handScores: [], personas: [], weeklyGoal: null }

describe('practice backup', () => {
  it('brings everything back unchanged in an empty browser', () => {
    const { data, error } = readBackup(file())
    expect(error).toBeNull()
    const r = mergeBackup(empty, data)
    const { tips, ...score } = r.history[0].score
    expect({ ...r.history[0], score }).toEqual(JSON.parse(JSON.stringify(call('call-1'))))
    expect(Object.values(tips).join('')).toBe('')
    expect(r).toMatchObject({ handScores: [hand('call-1')], personas: [persona], weeklyGoal: 5, added: { calls: 1, handScores: 1, personas: 1 }, noRoom: 0, skipped: 0 })
    expect(restoreMessage(r)).toBe('Added 1 call, 1 hand score, 1 buyer.')
  })
  it('never carries settings or an API key', () => {
    expect(Object.keys(makeBackup({ ...empty, settings: { apiKey: 'x' }, apiKey: 'x' })).sort()).toEqual(['createdAt', 'format', 'handScores', 'history', 'personas', 'version', 'weeklyGoal'])
  })
  it('keeps this browser\'s copy when both have the same call, and its own goal', () => {
    const mine = call('call-1', 2, { outcome: 'lost' })
    const r = mergeBackup({ ...empty, history: [mine], weeklyGoal: 2 }, readBackup(file()).data)
    expect(r.history).toEqual([mine])
    expect(r.weeklyGoal).toBe(2)
    expect(restoreMessage({ ...r, added: { calls: 0, handScores: 0, personas: 0 } })).toMatch(/Nothing new/)
  })
  it('fills only the room left, newest first, and drops none of this browser\'s calls', () => {
    const mine = Array.from({ length: BACKUP.calls - 1 }, (_, i) => call(`mine-${i}`, 1))
    const r = mergeBackup({ ...empty, history: mine }, readBackup(file({ history: [call('old', 2), call('new', 9)] })).data)
    expect(r.history).toHaveLength(BACKUP.calls)
    expect(r.history[0].id).toBe('new')
    expect(mine.every((c) => r.history.includes(c))).toBe(true)
    expect(r.noRoom).toBe(1)
    expect(restoreMessage(r)).toContain('1 older call left out')
  })
  it('recomputes totals and drops fields it does not know', () => {
    const c = call('call-1')
    const { data } = readBackup(file({ history: [{ ...c, extra: 1, outcome: 'hacked', sample: true, score: { ...c.score, overall: 999, analytics: { talkRatio: 'x' }, method: { a: 1 } } }] }))
    expect(data.history[0].score.overall).toBe(c.score.overall)
    expect(data.history[0].score.analytics).toEqual(c.score.analytics)
    expect(data.history[0].score.method).toBe('heuristic')
    expect(data.history[0]).not.toHaveProperty('extra')
    expect(data.history[0]).not.toHaveProperty('sample')
    expect(data.history[0].outcome).toBeNull()
  })
  it('leaves out calls that would break the scorecard', () => {
    const c = call('call-1')
    const bad = [null, 7, { ...c, id: '../x' }, { ...c, createdAt: 'soon' }, { ...c, turns: 'hi' }, { ...c, turns: [{ speaker: 'rep', text: {} }] }, { ...c, score: { scores: { ...c.score.scores, close: 9 } } }, { ...c, score: null }]
    const { data } = readBackup(file({ history: bad, handScores: [null, { id: 'a' }], personas: 'x' }))
    expect(data).toMatchObject({ history: [], handScores: [], personas: [], skipped: bad.length })
  })
  it('refuses files that are not a backup', () => {
    expect(readBackup('').error).toMatch(/empty/)
    expect(readBackup('{').error).toMatch(/JSON/)
    expect(readBackup('null').error).toMatch(/not a PitchPerfect backup/)
    expect(readBackup('{"format":"pitchperfect-buyer","version":1}').error).toMatch(/not a PitchPerfect backup/)
    expect(readBackup('x'.repeat(BACKUP.maxBytes + 1)).error).toMatch(/too large/)
  })
})
