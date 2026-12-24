// Transcript analytics: the numbers a sales manager looks at after a call.
// Transcript shape: { personaId, turns: [{ speaker: 'rep'|'buyer', text, startMs?, endMs?, typed? }] }
import { wordCount, questions, isOpenQuestion, reopenHint, fillerCount } from './text.js'

export function analyze(transcript) {
  const turns = transcript.turns ?? []
  const rep = turns.filter((t) => t.speaker === 'rep')
  const buyer = turns.filter((t) => t.speaker === 'buyer')
  const repWords = rep.reduce((a, t) => a + wordCount(t.text), 0)
  const buyerWords = buyer.reduce((a, t) => a + wordCount(t.text), 0)
  const qs = rep.flatMap((t) => questions(t.text))
  const open = qs.filter(isOpenQuestion)
  const fillers = rep.reduce((a, t) => a + fillerCount(t.text), 0)

  // Speaking pace only from spoken (not typed) turns that have timestamps.
  const spoken = rep.filter((t) => !t.typed && t.endMs > t.startMs)
  const spokenWords = spoken.reduce((a, t) => a + wordCount(t.text), 0)
  const spokenMs = spoken.reduce((a, t) => a + (t.endMs - t.startMs), 0)
  const wpm = spokenMs >= 2000 ? Math.round(spokenWords / (spokenMs / 60000)) : null

  const durationMs = turns.length && turns.at(-1).endMs && turns[0].startMs != null ? turns.at(-1).endMs - turns[0].startMs : null
  const longest = rep.reduce((m, t) => Math.max(m, wordCount(t.text)), 0)

  return {
    turns: turns.length,
    repTurns: rep.length,
    repWords,
    buyerWords,
    talkRatio: repWords + buyerWords ? repWords / (repWords + buyerWords) : 0,
    questions: qs.length,
    openQuestions: open.length,
    closedQuestions: qs.length - open.length,
    fillerPer100: repWords ? (100 * fillers) / repWords : 0,
    fillers,
    longestMonologue: longest,
    avgRepTurnWords: rep.length ? repWords / rep.length : 0,
    wpm,
    durationMs,
  }
}

/** Every question the rep asked, in order: { text, open, hint }. `hint` shows how to reopen a closed one. */
export function questionReview(turns) {
  return (turns ?? [])
    .filter((t) => t.speaker === 'rep')
    .flatMap((t) => questions(t.text))
    .map((text) => {
      const open = isOpenQuestion(text)
      return { text, open, hint: open ? null : reopenHint(text) }
    })
}
