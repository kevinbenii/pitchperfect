// Back up practice data to a file and bring it back in another browser. The file is untrusted
// input: every call is rebuilt field by field, its numbers are recomputed from the transcript and
// skill scores, and anything that does not fit is left out. Settings and the API key are never included.
import { sanitizeStoredPersonas, cleanText, LIMITS } from './customPersona.js'
import { parseWeeklyGoal } from './progress.js'
import { RUBRIC, overallScore } from './rubric.js'
import { analyze } from './analytics.js'
import { MAX_TURN_CHARS } from './session.js'

export const BACKUP = { format: 'pitchperfect-backup', version: 1, maxBytes: 4 * 1024 * 1024, calls: 50, handScores: 200, turns: 400 }

const ID = /^[A-Za-z0-9_-]{1,64}$/
const isScore = (v) => Number.isInteger(v) && v >= 1 && v <= 5
const list = (v, max) => (Array.isArray(v) ? v.slice(0, max) : [])

export function makeBackup({ history = [], handScores = [], personas = [], weeklyGoal = null }, now = new Date()) {
  return { format: BACKUP.format, version: BACKUP.version, createdAt: now.toISOString(), history, handScores, personas, weeklyGoal }
}

function cleanTurns(raw) {
  return list(raw, BACKUP.turns).flatMap((t) => {
    if (!t || (t.speaker !== 'rep' && t.speaker !== 'buyer') || typeof t.text !== 'string') return []
    const turn = { speaker: t.speaker, text: cleanText(t.text, MAX_TURN_CHARS) }
    if (!turn.text) return []
    for (const k of ['startMs', 'endMs']) if (Number.isFinite(t[k]) && t[k] >= 0) turn[k] = t[k]
    if (t.typed === true) turn.typed = true
    return [turn]
  })
}

function cleanCall(raw) {
  if (!raw || typeof raw !== 'object' || !ID.test(raw.id) || !ID.test(raw.personaId)) return null
  const at = typeof raw.createdAt === 'string' ? Date.parse(raw.createdAt) : NaN
  const turns = cleanTurns(raw.turns)
  if (!Number.isFinite(at) || !turns.length || !RUBRIC.every((d) => isScore(raw.score?.scores?.[d.id]))) return null
  const pick = (from, max) => Object.fromEntries(RUBRIC.map((d) => [d.id, typeof from?.[d.id] === 'string' ? cleanText(from[d.id], max) : '']))
  const scores = Object.fromEntries(RUBRIC.map((d) => [d.id, raw.score.scores[d.id]]))
  const method = typeof raw.score.method === 'string' && raw.score.method.startsWith('llm:') ? cleanText(raw.score.method, 100) : 'heuristic'
  const call = {
    id: raw.id,
    personaId: raw.personaId,
    createdAt: new Date(at).toISOString(),
    provider: ID.test(raw.provider) ? raw.provider : 'offline',
    outcome: raw.outcome === 'won' || raw.outcome === 'lost' ? raw.outcome : null,
    turns,
    score: { scores, overall: overallScore(scores), evidence: pick(raw.score.evidence, 400), tips: pick(raw.score.tips, 400), analytics: analyze({ turns }), method },
  }
  const name = typeof raw.personaName === 'string' ? cleanText(raw.personaName, LIMITS.short) : ''
  if (name) call.personaName = name
  if (typeof raw.score.judgeError === 'string') call.score.judgeError = cleanText(raw.score.judgeError, 200)
  if (raw.revealed === true) call.revealed = true
  return call
}

function cleanHandScore(raw) {
  if (!raw || typeof raw !== 'object' || !ID.test(raw.id) || !ID.test(raw.personaId)) return null
  const labels = Object.fromEntries(RUBRIC.filter((d) => isScore(raw.labels?.[d.id])).map((d) => [d.id, raw.labels[d.id]]))
  const turns = cleanTurns(raw.turns)
  if (!Object.keys(labels).length || !turns.length) return null
  return { id: raw.id, personaId: raw.personaId, source: 'hand', blind: raw.blind === true, labels, turns }
}

const uniqueById = (items) => [...new Map(items.filter(Boolean).map((x) => [x.id, x])).values()]

/** Read a backup file. Returns { data, error }: data has only clean values, and `skipped` counts calls that did not fit. */
export function readBackup(text) {
  if (typeof text !== 'string' || !text) return { data: null, error: 'The file is empty.' }
  if (text.length > BACKUP.maxBytes) return { data: null, error: 'The file is too large to be a PitchPerfect backup.' }
  let raw
  try { raw = JSON.parse(text.replace(/^\ufeff/, '')) } catch { return { data: null, error: 'The file is not valid JSON.' } }
  if (!raw || raw.format !== BACKUP.format || raw.version !== BACKUP.version) return { data: null, error: 'This is not a PitchPerfect backup file.' }
  const calls = list(raw.history, BACKUP.calls)
  const history = uniqueById(calls.map(cleanCall))
  return {
    error: null,
    data: {
      history,
      handScores: uniqueById(list(raw.handScores, BACKUP.handScores).map(cleanHandScore)),
      personas: sanitizeStoredPersonas(raw.personas),
      weeklyGoal: raw.weeklyGoal == null ? null : parseWeeklyGoal(raw.weeklyGoal),
      skipped: calls.length - history.length,
    },
  }
}

/**
 * Add a backup to what this browser already has. Nothing here is replaced or dropped: when the same
 * item is in both, this browser's copy stays, and new items only fill the room that is left.
 */
export function mergeBackup(current, data) {
  const merge = (mine, theirs, max) => {
    const have = new Set(mine.map((x) => x.id))
    return [...mine, ...theirs.filter((x) => !have.has(x.id)).slice(0, Math.max(0, max - mine.length))]
  }
  const newestFirst = (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)
  const incoming = [...data.history].sort(newestFirst)
  const history = merge(current.history, incoming, BACKUP.calls).sort(newestFirst)
  const handScores = merge(current.handScores, data.handScores, BACKUP.handScores)
  const personas = merge(current.personas, data.personas, LIMITS.saved)
  const known = new Set(current.history.map((c) => c.id))
  return {
    history, handScores, personas,
    weeklyGoal: current.weeklyGoal ?? data.weeklyGoal,
    added: { calls: history.length - current.history.length, handScores: handScores.length - current.handScores.length, personas: personas.length - current.personas.length },
    noRoom: incoming.filter((c) => !known.has(c.id)).length - (history.length - current.history.length),
    skipped: data.skipped,
  }
}

const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** One line for the rep about what a restore did. */
export function restoreMessage({ added, noRoom, skipped }) {
  const got = [added.calls && count(added.calls, 'call'), added.handScores && count(added.handScores, 'hand score'), added.personas && count(added.personas, 'buyer')].filter(Boolean)
  const parts = [got.length ? `Added ${got.join(', ')}.` : 'Nothing new to add: this browser already has it.']
  if (noRoom) parts.push(`${count(noRoom, 'older call')} left out, because this browser keeps up to ${BACKUP.calls}.`)
  if (skipped) parts.push(`${count(skipped, 'call')} in the file could not be read.`)
  return parts.join(' ')
}
