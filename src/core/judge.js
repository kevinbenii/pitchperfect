// LLM-as-judge scoring with strict parsing and a fallback to the heuristic scorer.
import { chat } from './providers.js'
import { judgePrompt } from './prompts.js'
import { RUBRIC, overallScore, scoreHeuristic } from './rubric.js'

// Model output is untrusted: keep only short plain strings.
const cleanText = (v) => (typeof v === 'string' ? v : '').replace(/[\u0000-\u001f]/g, ' ').slice(0, 400)

export function parseJudge(text) {
  const m = text.match(/\{[\s\S]*\}/)
  if (!m) throw new Error('Judge returned no JSON')
  const raw = JSON.parse(m[0])
  const scores = {}, evidence = {}, tips = {}
  for (const d of RUBRIC) {
    const v = raw[d.id]
    const s = Number(typeof v === 'object' ? v?.score : v)
    if (!Number.isFinite(s)) throw new Error(`Judge JSON missing ${d.id}`)
    scores[d.id] = Math.max(1, Math.min(5, Math.round(s)))
    evidence[d.id] = cleanText(v?.evidence)
    tips[d.id] = cleanText(v?.tip)
  }
  return { scores, evidence, tips }
}

export async function scoreWithJudge(cfg, transcript, persona, opts = {}) {
  const heuristic = scoreHeuristic(transcript)
  if (!cfg || cfg.provider === 'offline') return heuristic
  try {
    const { text, latencyMs, model } = await chat(cfg, judgePrompt(transcript, persona), { temperature: 0, maxTokens: 900, json: true, ...opts })
    const j = parseJudge(text)
    return { ...heuristic, scores: j.scores, overall: overallScore(j.scores), evidence: j.evidence, tips: j.tips, method: `llm:${model}`, latencyMs, heuristic }
  } catch (err) {
    return { ...heuristic, judgeError: err.message }
  }
}
