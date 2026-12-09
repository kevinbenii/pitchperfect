// One practice call. Wraps the offline engine or an LLM behind the same interface.
import { createBuyerState, offlineReply } from './offlineBuyer.js'
import { buyerSystemPrompt } from './prompts.js'
import { chat } from './providers.js'

export function newSession(persona, cfg = { provider: 'offline' }) {
  return {
    personaId: persona.id,
    provider: cfg.provider ?? 'offline',
    startedAt: Date.now(),
    turns: [{ speaker: 'buyer', text: persona.opener, startMs: 0, endMs: 0 }],
    buyerState: createBuyerState(persona),
    ended: false,
    outcome: null,
  }
}

const END_HINTS = /\b(have to (go|jump|run)|send me an email|goodbye|bye now|i'll let you go)\b/i

// Long inputs cost money on a paid provider and make prompt injection easier. A real
// spoken turn is rarely over 300 words, so cap each one.
export const MAX_TURN_CHARS = 2000

export async function repTurn(session, persona, cfg, repTurnObj, opts = {}) {
  repTurnObj = { ...repTurnObj, text: String(repTurnObj.text ?? '').slice(0, MAX_TURN_CHARS) }
  const s = { ...session, turns: [...session.turns, { speaker: 'rep', ...repTurnObj }] }
  let reply, meta = {}
  if (!cfg || cfg.provider === 'offline') {
    const r = offlineReply(persona, s.buyerState, repTurnObj.text)
    reply = r.reply
    s.buyerState = r.state
    s.ended = r.state.ended
    s.outcome = r.state.outcome
  } else {
    const messages = [{ role: 'system', content: buyerSystemPrompt(persona) }]
    // The LLM plays the buyer, so the buyer's lines are 'assistant' and the rep's are 'user'.
    for (const t of s.turns) messages.push({ role: t.speaker === 'buyer' ? 'assistant' : 'user', content: t.text })
    if (messages[1]?.role === 'assistant') messages.splice(1, 0, { role: 'user', content: '(phone rings, you pick up)' })
    const r = await chat(cfg, messages, { temperature: 0.8, maxTokens: 160, ...opts })
    reply = r.text
    meta = { latencyMs: r.latencyMs, model: r.model }
    if (END_HINTS.test(reply)) { s.ended = true; s.outcome = 'lost' }
  }
  const t = (repTurnObj.endMs ?? Date.now() - s.startedAt)
  s.turns.push({ speaker: 'buyer', text: reply, startMs: t, endMs: t, ...meta })
  return s
}
