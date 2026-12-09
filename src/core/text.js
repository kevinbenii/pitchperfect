// Small text helpers shared by the analytics, the rubric and the offline buyer.

export const words = (s) => (s.toLowerCase().match(/[a-z0-9$%'][a-z0-9$%'.-]*/g) ?? []).map((w) => w.replace(/[.-]+$/, ''))
export const wordCount = (s) => words(s).length
export const includesAny = (s, list) => {
  const t = ` ${s.toLowerCase()} `
  return list.some((k) => t.includes(k.toLowerCase()))
}
export const sentences = (s) => s.split(/(?<=[.!?])\s+/).map((x) => x.trim()).filter(Boolean)

const OPEN_STARTERS = /^(what|how|why|tell me|walk me|describe|help me understand|can you (walk|tell|describe|share)|could you (walk|tell|describe|share)|where|which|who)\b/i
// A question is any sentence that ends with '?', or starts like a question.
const QUESTION_START = /^(what|how|why|when|where|which|who|do|does|did|is|are|was|were|can|could|would|will|should|have|has|tell me|walk me)\b/i

const PLEASANTRY = /^(hi|hey|hello)?[ ,!a-z]*\b(how are you|how's it going|how is your (day|week)|how are things|you doing well)\b[^?]*\?$/i
// Questions in a turn, not counting pleasantries like "How are you?"
export function questions(text) {
  return sentences(text).filter((s) => (s.endsWith('?') || (QUESTION_START.test(s) && s.length < 160 && !/\.$/.test(s))) && !PLEASANTRY.test(s))
}
export const isOpenQuestion = (q) => OPEN_STARTERS.test(q.replace(/^(so|and|ok|okay|great|got it|right|well)[, ]+/i, ''))

export const FILLERS = ['um', 'uh', 'umm', 'uhh', 'erm', 'like', 'you know', 'basically', 'actually', 'literally', 'sort of', 'kind of', 'i mean']
export function fillerCount(text) {
  const t = ` ${text.toLowerCase().replace(/[^a-z' ]/g, ' ')} `
  let n = 0
  for (const f of FILLERS) {
    // "like" only counts when it isn't a verb ("I'd like", "would like", "looks like")
    const re = f === 'like' ? /(?<!(i'd|would|you'd|we'd|looks|sounds|feel|feels|i|we|they|you) )\blike\b/g : new RegExp(`\\b${f}\\b`, 'g')
    n += (t.match(re) ?? []).length
  }
  return n
}

export const hasNumber = (s) => /(\$\s?\d|\d+\s?(%|percent|x\b|k\b|weeks?|months?|days?|hours?|minutes?)|\d[\d,.]*\s?(million|thousand)|\bpercent\b)/i.test(s)
