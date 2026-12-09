// Runs the scripted strong and weak reps against the offline buyer for every persona and
// prints the outcome and score. Writes reports/simulations.json.
import { mkdirSync, writeFileSync } from 'node:fs'
import { PERSONAS } from '../src/core/personas.js'
import { newSession, repTurn } from '../src/core/session.js'
import { scoreHeuristic } from '../src/core/rubric.js'
import { SCRIPTS } from './scripts.js'

export async function simulate(persona, lines) {
  let s = newSession(persona)
  for (const text of lines) {
    if (s.ended) break
    s = await repTurn(s, persona, { provider: 'offline' }, { text, typed: true })
  }
  return { session: s, score: scoreHeuristic(s) }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const out = []
  for (const p of PERSONAS) {
    for (const kind of ['strong', 'weak']) {
      const { session, score } = await simulate(p, SCRIPTS[p.id][kind])
      out.push({ persona: p.id, rep: kind, outcome: session.outcome ?? 'open', overall: score.overall, scores: score.scores, turns: session.turns })
      console.log(`${p.id.padEnd(6)} ${kind.padEnd(6)} outcome=${(session.outcome ?? 'open').padEnd(5)} overall=${String(score.overall).padStart(3)} ${JSON.stringify(score.scores)}`)
    }
  }
  mkdirSync('reports', { recursive: true })
  writeFileSync('reports/simulations.json', JSON.stringify(out, null, 2))
}
