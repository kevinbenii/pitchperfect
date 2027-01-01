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
const LEAD_IN = /^(so|and|ok|okay|great|got it|right|well)[, ]+/i
const SET_UP = /^(before|after|when|if|since|given|while|once|as|with|for|out of curiosity|quick question)\b/i
// "Before I pitch, what does...?" is open: skip a set-up clause and judge the question itself.
const mainClause = (q) => {
  const main = q.replace(LEAD_IN, '')
  const rest = SET_UP.test(main) && main.split(/,\s+/).slice(1).find((part) => QUESTION_START.test(part.replace(LEAD_IN, '')))
  return (rest || main).replace(LEAD_IN, '')
}
export const isOpenQuestion = (q) => OPEN_STARTERS.test(mainClause(q))

// How to reopen a closed question, by its first word. Shown next to the rep's own question.
const REOPEN = [
  [/^(do|does|did|have|has)\b/i, 'Try "How do you..." or "Walk me through..."'],
  [/^(is|are|was|were)\b/i, 'Try "What does ... look like today?"'],
  [/^(can|could|would|will|should)\b/i, 'Try "What would it take to..."'],
  [/^when\b/i, 'Try "What is driving the timing?"'],
]
export const reopenHint = (q) => REOPEN.find(([re]) => re.test(mainClause(q)))?.[1] ?? 'Try starting with "What" or "How".'

export const FILLERS = ['um', 'uh', 'umm', 'uhh', 'erm', 'like', 'you know', 'basically', 'actually', 'literally', 'sort of', 'kind of', 'i mean']
/** Fillers used in a text, as { word: count }. Words that were not used are left out. */
export function fillerWords(text) {
  const t = ` ${text.toLowerCase().replace(/[^a-z' ]/g, ' ')} `
  const found = {}
  for (const f of FILLERS) {
    // "like" only counts when it isn't a verb ("I'd like", "would like", "looks like")
    const re = f === 'like' ? /(?<!(i'd|would|you'd|we'd|looks|sounds|feel|feels|i|we|they|you) )\blike\b/g : new RegExp(`\\b${f}\\b`, 'g')
    const n = (t.match(re) ?? []).length
    if (n) found[f] = n
  }
  return found
}
export const fillerCount = (text) => Object.values(fillerWords(text)).reduce((a, n) => a + n, 0)

export const hasNumber = (s) => /(\$\s?\d|\d+\s?(%|percent|x\b|k\b|weeks?|months?|days?|hours?|minutes?)|\d[\d,.]*\s?(million|thousand)|\bpercent\b)/i.test(s)
