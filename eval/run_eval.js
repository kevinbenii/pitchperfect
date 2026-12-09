// Scores every labeled call with the heuristic scorer (and the LLM judge if configured)
// and reports agreement with the labels. Writes reports/eval.json.
//   node eval/run_eval.js [labeled.json]
//   PP_PROVIDER=groq PP_API_KEY=... [PP_MODEL=...] node eval/run_eval.js   # also run the LLM judge
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { RUBRIC, scoreHeuristic, overallScore } from '../src/core/rubric.js'
import { scoreWithJudge } from '../src/core/judge.js'
import { getPersona } from '../src/core/personas.js'
import { spearman, pearson, mae, exact, within1, qwk } from './stats.js'

const file = process.argv[2] ?? 'eval/data/synthetic_calls.json'
const calls = JSON.parse(readFileSync(file, 'utf8'))
const cfg = process.env.PP_PROVIDER ? { provider: process.env.PP_PROVIDER, apiKey: process.env.PP_API_KEY, model: process.env.PP_MODEL, baseUrl: process.env.PP_BASE_URL } : null

function agreement(pred, gold) {
  const dims = {}
  for (const d of RUBRIC) {
    const p = pred.map((s) => s[d.id]), g = gold.map((s) => s[d.id])
    const base = g.map(() => 3)
    dims[d.id] = { spearman: +spearman(p, g).toFixed(3), qwk: +qwk(p, g).toFixed(3), mae: +mae(p, g).toFixed(2), exact: +exact(p, g).toFixed(2), within1: +within1(p, g).toFixed(2), baselineMae: +mae(base, g).toFixed(2) }
  }
  const po = pred.map(overallScore), go = gold.map(overallScore)
  return { dims, overall: { pearson: +pearson(po, go).toFixed(3), spearman: +spearman(po, go).toFixed(3), mae: +mae(po, go).toFixed(1) } }
}

const gold = calls.map((c) => c.labels)
const t0 = performance.now()
const heur = calls.map((c) => scoreHeuristic(c).scores)
const heurMs = (performance.now() - t0) / calls.length
const report = { file, n: calls.length, generatedAt: new Date().toISOString(), heuristic: { ...agreement(heur, gold), msPerCall: +heurMs.toFixed(2) } }

if (cfg) {
  const llm = [], lat = []
  let failures = 0
  for (const c of calls) {
    const r = await scoreWithJudge(cfg, c, getPersona(c.personaId))
    if (r.judgeError) failures++
    llm.push(r.scores); if (r.latencyMs) lat.push(r.latencyMs)
  }
  report.llm = { provider: cfg.provider, model: cfg.model ?? 'default', ...agreement(llm, gold), failures, medianLatencyMs: lat.sort((a, b) => a - b)[Math.floor(lat.length / 2)] ?? null }
}

mkdirSync('reports', { recursive: true })
const out = file.includes('synthetic') ? 'reports/eval.json' : 'reports/eval_hand_scored.json'
writeFileSync(out, JSON.stringify(report, null, 2))
for (const [name, r] of Object.entries(report).filter(([k]) => k === 'heuristic' || k === 'llm')) {
  console.log(`\n${name}  (n=${report.n})  overall: pearson ${r.overall.pearson}, MAE ${r.overall.mae} points`)
  for (const [d, m] of Object.entries(r.dims)) console.log(`  ${d.padEnd(11)} spearman ${m.spearman.toFixed(2)}  qwk ${m.qwk.toFixed(2)}  MAE ${m.mae.toFixed(2)} (always-3 baseline ${m.baselineMae.toFixed(2)})  exact ${(100 * m.exact).toFixed(0)}%  within-1 ${(100 * m.within1).toFixed(0)}%`)
}
console.log(`\nwrote ${out}`)
