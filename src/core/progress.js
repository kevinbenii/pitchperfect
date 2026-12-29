// Progress across saved practice calls: averages, trend and weakest skill.
import { RUBRIC } from './rubric.js'

const num = (x) => (typeof x === 'number' && Number.isFinite(x) ? x : null)
const avg = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null)
const round1 = (x) => (x == null ? null : Math.round(x * 10) / 10)

/**
 * history: saved calls, newest first (as stored). Calls without a numeric overall score are skipped.
 * Returns null when there is nothing to summarise.
 */
export function progressSummary(history, window = 3) {
  const calls = (Array.isArray(history) ? history : [])
    .filter((c) => num(c?.score?.overall) != null)
    .slice()
    .sort((a, b) => (Date.parse(a.createdAt) || 0) - (Date.parse(b.createdAt) || 0))
  if (!calls.length) return null
  const overall = calls.map((c) => Math.max(0, Math.min(100, c.score.overall)))
  const w = Math.min(window, Math.floor(calls.length / 2))
  const trend = w ? Math.round(avg(overall.slice(-w)) - avg(overall.slice(0, w))) : null
  const dims = RUBRIC.map((d) => {
    const xs = calls.map((c) => num(c.score.scores?.[d.id])).filter((x) => x != null)
    // Same comparison as the overall trend: the first few scored calls against the latest few.
    const k = Math.min(window, Math.floor(xs.length / 2))
    const first = k ? round1(avg(xs.slice(0, k))) : null
    const latest = k ? round1(avg(xs.slice(-k))) : null
    return { id: d.id, label: d.label, avg: round1(avg(xs)), first, latest, change: k ? round1(latest - first) : null, compared: k }
  }).filter((d) => d.avg != null)
  const weakest = dims.length ? dims.reduce((a, b) => (b.avg < a.avg ? b : a)) : null
  return {
    calls: calls.length,
    average: Math.round(avg(overall)),
    best: Math.max(...overall),
    latest: overall[overall.length - 1],
    trend,
    series: overall.slice(-20),
    dims,
    weakest,
  }
}

/** SVG polyline points for a 0-100 series in a width x height box. */
export function sparkPoints(series, width = 160, height = 40, pad = 3) {
  if (!series.length) return ''
  const step = series.length > 1 ? (width - 2 * pad) / (series.length - 1) : 0
  return series
    .map((v, i) => `${(pad + i * step).toFixed(1)},${(height - pad - (v / 100) * (height - 2 * pad)).toFixed(1)}`)
    .join(' ')
}

// --- Call history export (CSV) -------------------------------------------------------------
// One row per scored call so a rep (or later a coach) can chart progress in a spreadsheet.
// Cells that a spreadsheet could run as a formula (= + - @, tab, CR) are prefixed with ' .
export function csvCell(v) {
  if (v == null) return ''
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : ''
  let s = String(v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').slice(0, 200)
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

const OUTCOMES = { won: 'Next step', lost: 'Hung up' }

/** history: saved calls (any order). nameOf(call) gives the buyer name. Returns CSV text, oldest first. */
export function historyToCsv(history, nameOf = (c) => c.personaName ?? c.personaId ?? '') {
  const calls = (Array.isArray(history) ? history : [])
    .filter((c) => num(c?.score?.overall) != null)
    .slice()
    .sort((a, b) => (Date.parse(a.createdAt) || 0) - (Date.parse(b.createdAt) || 0))
  const head = ['date', 'buyer', 'outcome', 'overall_0_100', ...RUBRIC.map((d) => `${d.id}_1_5`)]
  const rows = calls.map((c) => {
    const t = Date.parse(c.createdAt)
    return [
      Number.isFinite(t) ? new Date(t).toISOString() : '',
      nameOf(c),
      OUTCOMES[c.outcome] ?? 'Open',
      Math.max(0, Math.min(100, c.score.overall)),
      ...RUBRIC.map((d) => num(c.score.scores?.[d.id])),
    ]
  })
  return [head, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n'
}

// --- Per-buyer breakdown -------------------------------------------------------------------
/**
 * Scores grouped by buyer: calls, average, best, latest and how many ended with a next step.
 * history: saved calls (any order). keyOf(call) groups (persona id), nameOf(call) labels the row.
 * Rows are sorted by calls (most first), then name. Calls without a numeric score are skipped.
 */
export function buyerStats(history, nameOf = (c) => c.personaName ?? c.personaId ?? '', keyOf = (c) => c.personaId ?? nameOf(c)) {
  const calls = (Array.isArray(history) ? history : [])
    .filter((c) => num(c?.score?.overall) != null)
    .slice()
    .sort((a, b) => (Date.parse(a.createdAt) || 0) - (Date.parse(b.createdAt) || 0))
  const groups = new Map()
  for (const c of calls) {
    const key = String(keyOf(c) ?? '')
    if (!groups.has(key)) groups.set(key, { key, name: String(nameOf(c) ?? '').slice(0, 80), scores: [], won: 0 })
    const g = groups.get(key)
    g.scores.push(Math.max(0, Math.min(100, c.score.overall)))
    if (c.outcome === 'won') g.won += 1
  }
  return [...groups.values()]
    .map((g) => ({
      key: g.key,
      name: g.name,
      calls: g.scores.length,
      average: Math.round(avg(g.scores)),
      best: Math.max(...g.scores),
      latest: g.scores[g.scores.length - 1],
      nextSteps: g.won,
      nextStepRate: Math.round((g.won / g.scores.length) * 100),
    }))
    .sort((a, b) => b.calls - a.calls || a.name.localeCompare(b.name))
}

// --- Focus drill ------------------------------------------------------------------------------
// A short, concrete practice plan for the weakest rubric skill, with the built-in buyer that
// tests that skill hardest. Steps follow the rubric's level-5 anchor so the scorer rewards them.
export const DRILLS = {
  discovery: { buyerId: 'owner', goal: 'Ask before you pitch.', steps: [
    'Ask three open questions (what, how, why) before you mention your product.',
    'When the buyer names a problem, ask what it costs them in time or money.',
    'Sum up what you heard in one sentence, then pitch.' ] },
  listening: { buyerId: 'owner', goal: 'Talk less than the buyer.', steps: [
    'Keep every turn under three sentences.',
    'Start each reply by using a word the buyer just said.',
    'After a question, stop and wait for the answer.' ] },
  value: { buyerId: 'it', goal: 'Tie every benefit to their pain.', steps: [
    'Name the buyer\'s own problem before each benefit ("You said paging is slow, so...").',
    'Put a number on it: minutes saved, % fewer errors, or a payback period.',
    'Back it with proof: a customer, a pilot or a guarantee.' ] },
  objections: { buyerId: 'cfo', goal: 'Acknowledge, clarify, then answer.', steps: [
    'Acknowledge first ("That\'s a fair concern").',
    'Ask one clarifying question before you answer.',
    'Answer with evidence: a pilot, a reference customer or a measured baseline.' ] },
  close: { buyerId: 'owner', goal: 'Leave with a dated next step.', steps: [
    'Propose a specific next step: a pilot, a demo or a meeting.',
    'Give a day and time ("Thursday at 10 am?").',
    'Wait for the buyer to say yes before you end the call.' ] },
}

/** Drill for the weakest skill in a progressSummary result, or null when there is none. */
export function focusDrill(summary) {
  const w = summary?.weakest
  if (!w || !Object.hasOwn(DRILLS, w.id)) return null
  return { skill: w.id, label: w.label, avg: w.avg, ...DRILLS[w.id] }
}

/**
 * Title used while printing a scorecard; browsers use it as the default PDF file name.
 * Only letters, digits, spaces, dots and dashes are kept from the buyer name (max 40 chars);
 * the date comes from call.createdAt (YYYY-MM-DD) and is left out when it is not a valid date.
 */
export function scorecardPrintTitle(call, buyerName) {
  const name = String(buyerName ?? '').normalize('NFKC').replace(/[^\p{L}\p{N} .-]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 40).trim()
  const t = Date.parse(call?.createdAt ?? '')
  const date = Number.isFinite(t) ? new Date(t).toISOString().slice(0, 10) : ''
  return ['PitchPerfect scorecard', name, date].filter(Boolean).join(' - ')
}

// Plain-text scorecard summary to paste into a message to a coach or manager.
// Scores and tips only: the transcript is left out on purpose, so nothing the buyer or rep said is shared.
export function scorecardSummaryText(call, buyerName, rubric, tips = []) {
  const s = call?.score ?? {}
  const clean = (v, max = 160) => String(v ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max)
  const overall = Number.isFinite(s.overall) ? Math.round(s.overall) : null
  const t = Date.parse(call?.createdAt ?? '')
  const outcome = call?.outcome === 'won' ? 'next step booked' : call?.outcome === 'lost' ? 'buyer hung up' : 'no next step yet'
  const lines = [
    `PitchPerfect practice call${buyerName ? ` with ${clean(buyerName, 60)}` : ''}${Number.isFinite(t) ? ` (${new Date(t).toISOString().slice(0, 10)})` : ''}`,
    `Overall: ${overall == null ? 'n/a' : `${overall}/100`} · ${outcome}`,
    ...(rubric || []).map((d) => {
      const v = s.scores?.[d.id]
      return `- ${clean(d.label, 40)}: ${Number.isInteger(v) && v >= 1 && v <= 5 ? `${v}/5` : 'n/a'}`
    }),
  ]
  const fixes = (tips || []).slice(0, 3)
  if (fixes.length) lines.push('Fix next:', ...fixes.map((x, i) => `${i + 1}. ${clean(x.label, 40)}: ${clean(x.tip)}`))
  return lines.join('\n')
}

// --- Weekly practice goal -------------------------------------------------------------------
// Weeks start on Monday, local time. A week counts towards the streak when it has at least
// `goal` saved calls; the current week only extends the streak once its goal is met, and an
// unfinished current week never breaks it.
export const GOAL_LIMITS = { min: 1, max: 14, fallback: 3 }

/** Coerce a stored or typed goal into a whole number of calls per week. */
export function parseWeeklyGoal(v) {
  const n = Math.round(Number(v))
  if (!Number.isFinite(n)) return GOAL_LIMITS.fallback
  return Math.max(GOAL_LIMITS.min, Math.min(GOAL_LIMITS.max, n))
}

/** Local-time Monday 00:00 of the week containing date `d`. */
export function weekStart(d) {
  const x = new Date(d)
  x.setHours(0, 0, 0, 0)
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7))
  return x
}

/** { goal, done, left, met, streak } for the week containing `now`. */
export function weeklyGoal(history, goal, now = new Date()) {
  const g = parseWeeklyGoal(goal)
  const counts = new Map()
  for (const c of Array.isArray(history) ? history : []) {
    const t = Date.parse(c?.createdAt)
    if (!Number.isFinite(t) || t > now.getTime()) continue
    const k = weekStart(t).getTime()
    counts.set(k, (counts.get(k) || 0) + 1)
  }
  const thisWeek = weekStart(now)
  const done = counts.get(thisWeek.getTime()) || 0
  let streak = done >= g ? 1 : 0
  const w = new Date(thisWeek)
  for (let i = 0; i < 520; i++) {
    w.setDate(w.getDate() - 7)
    if ((counts.get(weekStart(w).getTime()) || 0) >= g) streak++
    else break
  }
  return { goal: g, done, left: Math.max(0, g - done), met: done >= g, streak }
}

// --- Change since the last call with the same buyer ------------------------------------------
/**
 * Compares a scored call with the most recent earlier saved call with the same buyer.
 * Returns { date, before, after, change, dims: [{ id, label, before, after, change }] }, or null
 * when there is nothing fair to compare (sample call, no earlier call, or no numeric score).
 */
export function changeSinceLast(call, history) {
  const t = Date.parse(call?.createdAt ?? '')
  const after = num(call?.score?.overall)
  if (call?.sample || !call?.personaId || !Number.isFinite(t) || after == null) return null
  let prev = null
  for (const c of Array.isArray(history) ? history : []) {
    const ct = Date.parse(c?.createdAt ?? '')
    if (c?.id === call.id || c?.sample || c?.personaId !== call.personaId) continue
    if (!Number.isFinite(ct) || ct >= t || num(c.score?.overall) == null) continue
    if (!prev || ct > Date.parse(prev.createdAt)) prev = c
  }
  if (!prev) return null
  const dims = RUBRIC.map((d) => {
    const a = num(prev.score.scores?.[d.id])
    const b = num(call.score.scores?.[d.id])
    return a == null || b == null ? null : { id: d.id, label: d.label, before: a, after: b, change: b - a }
  }).filter(Boolean)
  const before = prev.score.overall
  return { date: prev.createdAt, before, after, change: Math.round(after - before), dims }
}
