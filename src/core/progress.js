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
    return { id: d.id, label: d.label, avg: round1(avg(xs)) }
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
