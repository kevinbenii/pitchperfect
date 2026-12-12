// Offline buyer: a rule-based state machine that plays a persona with no API key and no cost.
// It rewards the same behaviors as the rubric: discovery before pitching, short turns,
// handling objections with evidence, and asking for a specific next step.
import { questions, isOpenQuestion, includesAny, wordCount } from './text.js'

const PITCH_WORDS = ['our platform', 'our product', 'our solution', 'we offer', 'we help', 'we provide', 'it helps', 'it lets', 'it will', 'feature', 'we can', 'our tool', 'our software']
export const CLOSE_WORDS = ['demo', 'meeting', 'pilot', 'trial', 'next step', 'calendar', 'schedule', 'book', 'set up', 'proposal', 'get started', 'come by', 'follow up', 'sign up']
const PRICE_WORDS = ['price', 'pricing', 'cost', 'how much', 'per month', 'per user', 'per truck', 'per location', '$']
const SMALLTALK = ['how are you', "how's it going", 'how is your day', 'hope you', 'good morning', 'good afternoon']

export function createBuyerState(persona) {
  return { personaId: persona.id, revealed: [], raised: [], resolved: [], pitched: 0, patience: 5, turn: 0, ended: false, outcome: null, fallbackIdx: 0 }
}

export function offlineReply(persona, state, repText) {
  const s = structuredClone(state)
  s.turn++
  const text = repText.trim()
  const lower = text.toLowerCase()
  const qs = questions(text)
  const open = qs.filter(isOpenQuestion)
  const n = wordCount(text)
  const say = (reply, extra = {}) => ({ reply, state: Object.assign(s, extra) })

  if (s.ended) return say('(The buyer has already hung up.)')
  if (!text) return say('Sorry, I didn\'t catch that.')

  if (n > 120) s.patience -= 2
  else if (n > 80) s.patience -= 1

  const pending = persona.objections.find((o) => s.raised.includes(o.id) && !s.resolved.includes(o.id))

  // 1. Rep addresses the open objection.
  if (pending && includesAny(lower, pending.resolvers)) {
    s.resolved.push(pending.id)
    return say(pending.satisfied + (qs.length ? '' : ' What else?'))
  }

  // 2. Rep asks for a next step.
  if (includesAny(lower, CLOSE_WORDS) && (qs.length || /\b(let's|how about|can we|i'll send)\b/.test(lower))) {
    preempt(s, persona, lower)
    const ok = s.revealed.length >= persona.nextStep.minPains && s.resolved.length >= persona.nextStep.minResolved && !pending
    if (ok) return say(persona.nextStep.accept, { ended: true, outcome: 'won' })
    s.patience -= 1
    if (pending) return say(`Before we talk next steps, I still need an answer: ${pending.text}`)
    const unraised = persona.objections.find((o) => !s.raised.includes(o.id))
    if (s.revealed.length < persona.nextStep.minPains) return checkPatience(s, persona, "Slow down. You don't really know our situation yet, so why would I commit to anything?")
    if (unraised) { s.raised.push(unraised.id); return say(`Maybe. But ${lowerFirst(unraised.text)}`) }
    return checkPatience(s, persona, "I'm not convinced yet.")
  }

  // 3. Discovery questions reveal pains.
  if (qs.length) {
    if (includesAny(lower, SMALLTALK) && !open.slice(1).length && n < 15) return say("Fine, thanks. Busy. What's on your mind?")
    const byKeyword = persona.pains.find((p) => !s.revealed.includes(p.id) && includesAny(lower, p.keywords))
    const pain = byKeyword ?? (open.length ? persona.pains.find((p) => !s.revealed.includes(p.id)) : null)
    if (pain) {
      s.revealed.push(pain.id)
      s.patience = Math.min(5, s.patience + 1)
      return say(pain.text)
    }
    if (includesAny(lower, PRICE_WORDS)) return raise(s, persona, 'price')
    if (open.length) return say(s.revealed.length === persona.pains.length ? "I think I've told you the main issues. What would you do about them?" : 'Hard to say. What specifically do you want to know?')
    return say(s.revealed.length ? 'Yes, more or less.' : 'Depends. Why do you ask?')
  }

  // 4. Pitching.
  const mentionsProduct = lower.includes(persona.product.name.toLowerCase())
  if (mentionsProduct || includesAny(lower, PITCH_WORDS) || includesAny(lower, PRICE_WORDS) || n > 40) {
    s.pitched++
    if (s.revealed.length && !pending) preempt(s, persona, lower)
    if (!s.revealed.length) {
      s.patience -= 1
      return checkPatience(s, persona, "Hold on. You're pitching and you haven't asked me a single thing about our business.")
    }
    if (pending) { s.patience -= 1; return checkPatience(s, persona, `You didn't answer my question. ${pending.text}`) }
    if (includesAny(lower, PRICE_WORDS)) return raise(s, persona, 'price')
    return raise(s, persona)
  }

  if (includesAny(lower, SMALLTALK)) return say("Doing fine. What's this about?")
  if (pending) return say(pending.text)
  const fallbacks = ["OK. Where are you going with this?", 'Go on.', "I'm listening, but I don't have all day."]
  return say(fallbacks[s.fallbackIdx++ % fallbacks.length])
}

// A rep who answers an objection before the buyer raises it gets credit for it, if the answer
// is specific (at least two of that objection's resolver terms).
function preempt(s, persona, lower) {
  for (const o of persona.objections) {
    if (s.raised.includes(o.id)) continue
    const hits = o.resolvers.filter((r) => lower.includes(r)).length
    if (hits >= 2) { s.raised.push(o.id); s.resolved.push(o.id); s.preempted = [...(s.preempted ?? []), o.id] }
  }
}

function raise(s, persona, prefer) {
  const o = persona.objections.find((x) => x.id === prefer && !s.raised.includes(x.id)) ?? persona.objections.find((x) => !s.raised.includes(x.id))
  if (!o) return { reply: "That all sounds reasonable. So what are you proposing?", state: s }
  s.raised.push(o.id)
  return { reply: o.text, state: s }
}

function checkPatience(s, persona, reply) {
  if (s.patience <= 0) {
    s.ended = true; s.outcome = 'lost'
    return { reply: `${reply} Look, I have to jump. Send me an email.`, state: s }
  }
  return { reply, state: s }
}

const lowerFirst = (t) => t.charAt(0).toLowerCase() + t.slice(1)
