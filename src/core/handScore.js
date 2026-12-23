// Blind hand-scoring: the rep scores a call before seeing the coach's numbers, so the saved
// labels are an unbiased check on the scorer (see eval/HAND_SCORING.md).
import { RUBRIC, overallScore } from './rubric.js'

/** Calls to hand-score before the judge's agreement is worth reporting. */
export const HAND_TARGET = 30

const valid = (v) => Number.isInteger(v) && v >= 1 && v <= 5

/** True when every rubric skill has a whole score from 1 to 5. */
export function isComplete(labels) {
  return RUBRIC.every((d) => valid(labels?.[d.id]))
}

/** True when the coach's scores should stay hidden until the rep has scored this call. */
export function needsBlindScore(call, blindFirst, handScores) {
  if (!blindFirst || !call || call.sample || call.revealed) return false
  return !(Array.isArray(handScores) ? handScores : []).some((h) => h?.id === call.id && isComplete(h.labels))
}

/** Your scores next to the coach's: per skill and overall, or null until all five are filled in. */
export function compareScores(labels, score) {
  if (!isComplete(labels) || !isComplete(score?.scores)) return null
  const dims = RUBRIC.map((d) => ({ id: d.id, label: d.label, you: labels[d.id], coach: score.scores[d.id], gap: score.scores[d.id] - labels[d.id] }))
  return {
    dims,
    you: overallScore(labels),
    coach: score.overall,
    withinOne: dims.filter((d) => Math.abs(d.gap) <= 1).length,
  }
}

/** Progress towards the validation set: complete hand scores, and how many were made blind. */
export function handScoreProgress(handScores) {
  const done = (Array.isArray(handScores) ? handScores : []).filter((h) => isComplete(h?.labels))
  return { done: done.length, blind: done.filter((h) => h.blind === true).length, target: HAND_TARGET }
}
