// One short tip during a call: the most useful thing to do in the next turn.
// Works on the transcript only, so it is the same for the offline and the LLM buyer. It never sees a score.
import { analyze } from './analytics.js'
import { isObjection, nextStepReview, LONG_TURN_WORDS } from './rubric.js'
import { wordCount, questions } from './text.js'

const FILLER_LIMIT = 4 // per 100 words, the same line the live stats turn amber at
const ASK_AFTER_TURNS = 4 // rep turns before the tip suggests asking for a next step

/** { id, text } for the rep's next turn, or null when there is nothing useful to say. */
export function liveTip(session) {
  const turns = session?.turns ?? []
  if (session?.ended || !turns.length) return null
  const rep = turns.filter((t) => t.speaker === 'rep')
  if (!rep.length) return { id: 'open', text: 'Say who you are in one line, then ask what, how or why something works today.' }
  const last = turns.at(-1)
  if (last.speaker === 'buyer' && isObjection(last.text)) {
    return { id: 'objection', text: 'That sounds like a concern. Acknowledge it, ask one question about it, then answer with a number or proof.' }
  }
  if (wordCount(rep.at(-1).text) > LONG_TURN_WORDS) {
    return { id: 'long', text: 'That was a long turn. Keep the next one under three sentences and end with a question.' }
  }
  const a = analyze(session)
  if (!a.openQuestions) return { id: 'discovery', text: 'Ask an open question (what, how, why) before you pitch.' }
  if (rep.length >= ASK_AFTER_TURNS && !nextStepReview(turns).length) {
    return { id: 'close', text: 'You have not asked for a next step yet. Suggest a pilot, demo or meeting, with a day and time.' }
  }
  if (rep.length >= 2 && !rep.slice(-2).some((t) => questions(t.text).length)) {
    return { id: 'ask', text: 'Two turns without a question. Hand the conversation back to the buyer.' }
  }
  if (a.repWords >= 50 && a.fillerPer100 > FILLER_LIMIT) {
    return { id: 'filler', text: 'Slow down a little: a short pause works better than "um" or "like".' }
  }
  return null
}
