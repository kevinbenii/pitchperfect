// Weighted sales-call rubric and a transparent heuristic scorer.
// The heuristic works offline on any transcript (offline or LLM buyer). The optional LLM judge
// (judge.js) scores the same five dimensions on the same 1-5 anchors.
import { words, wordCount, questions, isOpenQuestion, hasNumber, includesAny, sentences } from './text.js'
import { analyze } from './analytics.js'

export const RUBRIC = [
  { id: 'discovery', label: 'Discovery', weight: 0.25,
    anchors: { 1: 'No real questions; jumps straight to the pitch.', 3: 'A few questions, mostly closed or surface-level.', 5: 'Several open, layered questions that uncover pains and their impact before pitching.' } },
  { id: 'listening', label: 'Listening & talk ratio', weight: 0.15,
    anchors: { 1: 'Rep talks 75%+ of the time, long monologues.', 3: 'Rep talks roughly 55-65%.', 5: 'Rep talks under 45%, short turns, builds on what the buyer said.' } },
  { id: 'value', label: 'Value articulation', weight: 0.20,
    anchors: { 1: 'Generic feature list, nothing tied to the buyer.', 3: 'Some benefits, loosely tied to the buyer.', 5: "Benefits tied to the buyer's own stated pains, with quantified impact or proof." } },
  { id: 'objections', label: 'Objection handling', weight: 0.25,
    anchors: { 1: 'Ignores, argues with or caves on objections.', 3: 'Answers objections but without acknowledging or clarifying.', 5: 'Acknowledges, clarifies with a question, then answers with evidence, every time.' } },
  { id: 'close', label: 'Next step / close', weight: 0.15,
    anchors: { 1: 'No next step asked for.', 3: 'Vague next step ("I\'ll follow up").', 5: 'Specific, time-bound next step proposed and confirmed by the buyer.' } },
]

const ACK = ['understand', 'makes sense', 'fair', 'hear you', 'good question', 'great question', 'that\'s a valid', 'totally get', 'i get that', 'appreciate', 'reasonable', 'you\'re right', 'that\'s a real concern', 'i hear', 'valid concern', 'completely get']
const EVIDENCE = ['customer', 'client', 'case study', 'reference', 'pilot', 'guarantee', 'trial', 'soc 2', 'hipaa', 'certif', 'proven', 'data shows', 'on average', 'free', 'no contract', 'cancel']
const OBJECTION_MARKERS = ['expensive', 'cost', 'price', 'budget', 'concern', 'worried', 'not sure', 'skeptic', 'believe', 'why should', 'how do i know', "can't", 'cannot', "won't", "don't have time", 'too ', 'already', 'risk', 'disaster', 'ignore', 'tight', 'adds up', 'real money', 'promise', 'why would']
const NEXT_STEP = ['demo', 'meeting', 'pilot', 'trial', 'next step', 'follow up', 'follow-up', 'calendar', 'schedule', 'call back', 'set up', 'proposal', 'sign', 'get started', 'come by', 'book']
const SPECIFIC = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'tomorrow', 'next week', 'this week', ' am', ' pm', 'o\'clock', ':', 'minutes', 'invite']
const BUYER_YES = ['yes', 'sure', 'sounds good', 'works', "let's", 'ok,', 'okay', 'alright', 'deal', 'send me', 'put ', 'fine']
const STOP = new Set('the a an and or but to of in on for with is are was were be been it this that we our you your i my me they them he she at as by from so if just about have has had do does did not no can could would will should what how why when where who which there their than then also very really'.split(' '))

const clamp = (x) => Math.max(1, Math.min(5, Math.round(x)))
const contentWords = (s) => new Set(words(s).filter((w) => w.length > 3 && !STOP.has(w)))

export function isObjection(text) {
  return includesAny(text, OBJECTION_MARKERS) && (text.includes('?') || /\b(but|too|can't|won't|don't|not|tight|real money|adds up|disaster)\b/i.test(text))
}

/**
 * Every buyer objection with the rep's next reply and which parts of a good answer it had:
 * [{ objection, reply, acknowledged, clarified, proof, grade }]. reply is null (grade null) when the
 * call ended before the rep answered. The rubric's objection score is the average grade.
 */
export function objectionReview(turns) {
  return (turns ?? []).flatMap((t, i) => {
    if (t.speaker !== 'buyer' || !isObjection(t.text)) return []
    const reply = turns.slice(i + 1).find((x) => x.speaker === 'rep')
    if (!reply) return [{ objection: t.text, reply: null, acknowledged: false, clarified: false, proof: false, grade: null }]
    const acknowledged = includesAny(reply.text, ACK)
    const clarified = questions(reply.text).length > 0
    const proof = hasNumber(reply.text) || includesAny(reply.text, EVIDENCE)
    const objectionWords = contentWords(t.text)
    const overlap = [...contentWords(reply.text)].some((w) => objectionWords.has(w))
    const grade = 1 + 1.3 * acknowledged + 1.0 * clarified + 1.4 * proof + (overlap ? 0.3 : 0)
    return [{ objection: t.text, reply: reply.text, acknowledged, clarified, proof, grade }]
  })
}

/**
 * Every time the rep asked for a next step, in order: [{ ask, specific, reply, confirmed }].
 * specific = named a day, time or length; confirmed = the buyer's next reply said yes without
 * raising an objection. reply is null when the call ended there. The rubric's close score uses this.
 */
export function nextStepReview(turns) {
  return (turns ?? []).flatMap((t, i) => {
    if (t.speaker !== 'rep' || !includesAny(t.text, NEXT_STEP)) return []
    if (!questions(t.text).length && !/\b(let's|i'll send|i will send|how about|i can)\b/i.test(t.text)) return []
    const reply = turns.slice(i + 1).find((x) => x.speaker === 'buyer')
    return [{
      ask: t.text,
      specific: includesAny(t.text, SPECIFIC),
      reply: reply?.text ?? null,
      confirmed: Boolean(reply) && includesAny(reply.text, BUYER_YES) && !isObjection(reply.text),
    }]
  })
}

/**
 * Every rep statement that made a case for value, in order: [{ text, tied, proof }].
 * tied = uses the buyer's own words so far (or says so: "you mentioned"); proof = has a number or evidence.
 * Questions and statements with neither are left out. The rubric's value score counts these.
 */
export function valueReview(turns) {
  const buyerVocab = new Set()
  const out = []
  for (const t of turns ?? []) {
    if (t.speaker === 'buyer') { contentWords(t.text).forEach((w) => buyerVocab.add(w)); continue }
    for (const s of sentences(t.text)) {
      if (s.endsWith('?')) continue
      const overlap = [...contentWords(s)].filter((w) => buyerVocab.has(w)).length
      const tied = overlap >= 2 || /\byou (mentioned|said|told me)\b|\bsince you\b|\bfor (you|your team)\b/i.test(s)
      const proof = hasNumber(s) || includesAny(s, EVIDENCE)
      if (tied || proof) out.push({ text: s, tied, proof })
    }
  }
  return out
}

// About 25 seconds of talking. Past this a buyer usually stops taking it in.
export const LONG_TURN_WORDS = 60
const REACTION = /^(so|ok|okay|wow|right|yes|yeah)?[ ,]*that('s| is| sounds| must)\b(?! (great|good|fine|ok|okay|cool|nice|awesome|perfect)\b)/i
const sameWord = (a, b) => a.replace(/s$/, '') === b.replace(/s$/, '') || (a.length > 5 && a.slice(0, 6) === b.slice(0, 6))

/**
 * How well each rep reply built on the buyer turn just before it, in order:
 * [{ buyer, reply, words, long, picked, responded }]. picked = the buyer's words the rep reused;
 * responded = opened by reacting to the point ("That's a big jump") or asked a question about "that".
 * Stock praise ("That's great") does not count. The opening hello and
 * very short buyer turns ("OK, go ahead.") are left out: there is nothing in them to build on. Shown on the scorecard only: the listening score stays talk share
 * and longest turn.
 */
export function listeningReview(turns) {
  return (turns ?? []).flatMap((t, i) => {
    const before = turns[i - 1]
    if (t.speaker !== 'rep' || before?.speaker !== 'buyer' || wordCount(before.text) < 5) return []
    if (!turns.slice(0, i).some((x) => x.speaker === 'rep')) return []
    const said = [...contentWords(before.text)]
    if (!said.length) return []
    const used = [...contentWords(t.text)]
    const n = wordCount(t.text)
    return [{
      buyer: before.text,
      reply: t.text,
      words: n,
      long: n > LONG_TURN_WORDS,
      picked: said.filter((w) => used.some((u) => sameWord(u, w))),
      responded: REACTION.test(t.text) || questions(t.text).some((q) => /\b(that|those)\b/i.test(q)),
    }]
  })
}

export function scoreHeuristic(transcript) {
  const turns = transcript.turns ?? []
  const a = analyze(transcript)
  const evidence = {}

  // Discovery: open questions asked, weighted toward questions before the first pitch.
  const firstPitch = turns.findIndex((t) => t.speaker === 'rep' && wordCount(t.text) > 35)
  let openEarly = 0
  turns.forEach((t, i) => {
    if (t.speaker !== 'rep') return
    const o = questions(t.text).filter(isOpenQuestion).length
    if (firstPitch === -1 || i <= firstPitch) openEarly += o
  })
  const discRaw = 1 + 0.9 * a.openQuestions + 0.4 * a.closedQuestions + 0.3 * openEarly
  const discovery = clamp(Math.min(discRaw, a.openQuestions === 0 ? 2.4 : 5))
  evidence.discovery = `${a.openQuestions} open and ${a.closedQuestions} closed questions; ${openEarly} open questions before the first long pitch.`

  // Listening: talk ratio plus a penalty for monologues.
  const r = a.talkRatio
  let listening = r <= 0.45 ? 5 : r <= 0.55 ? 4 : r <= 0.65 ? 3 : r <= 0.75 ? 2 : 1
  if (a.longestMonologue > 110) listening -= 1
  listening = clamp(listening)
  evidence.listening = `Rep talked ${(100 * r).toFixed(0)}% of words; longest turn ${a.longestMonologue} words.`

  // Value: rep sentences that reuse the buyer's own words AND carry a number or proof.
  const claims = valueReview(turns)
  const tied = claims.filter((c) => c.tied).length
  const quantified = claims.filter((c) => c.proof).length
  const mirrored = claims.filter((c) => c.tied && c.proof).length
  const value = clamp(1 + 0.6 * Math.min(tied, 4) + 0.5 * Math.min(quantified, 3) + 0.6 * Math.min(mirrored, 2))
  evidence.value = `${tied} statements tied to the buyer's words, ${quantified} with numbers or proof, ${mirrored} both.`

  // Objections: grade the rep's reply to each buyer objection on acknowledge / clarify / evidence.
  const grades = objectionReview(turns).filter((o) => o.reply !== null).map((o) => o.grade)
  const objections = grades.length ? clamp(grades.reduce((x, y) => x + y, 0) / grades.length) : 3
  evidence.objections = grades.length ? `${grades.length} objections; average reply quality ${(grades.reduce((x, y) => x + y, 0) / grades.length).toFixed(1)}/5 (acknowledge, clarify, evidence).` : 'No objections came up, so this is scored neutral (3).'

  // Close: asked for a next step? specific? confirmed?
  const asks = nextStepReview(turns)
  const asked = asks.length > 0, specific = asks.some((x) => x.specific), confirmed = asks.some((x) => x.confirmed)
  const close = !asked ? 1 : clamp(2 + (specific ? 1 : 0) + (confirmed ? 2 : 0))
  evidence.close = !asked ? 'No next step was asked for.' : `Next step asked${specific ? ', specific (day/time)' : ', not time-bound'}${confirmed ? ', and the buyer agreed.' : ', buyer did not clearly agree.'}`

  const scores = { discovery, listening, value, objections, close }
  return { scores, overall: overallScore(scores), evidence, analytics: a, method: 'heuristic' }
}

// Weighted 1-5 scores -> 0-100.
export function overallScore(scores) {
  return Math.round(RUBRIC.reduce((acc, d) => acc + d.weight * ((scores[d.id] - 1) / 4), 0) * 100)
}

const TIPS = {
  discovery: 'Ask two or three open questions ("What happens today when...?", "How is that affecting...?") before you pitch anything.',
  listening: 'Keep turns short and let the buyer talk. Aim for under 50% of the words.',
  value: 'Repeat the buyer\'s pain in their words, then tie one feature to it with a number: "You said X, customers like you see Y%."',
  objections: 'Use acknowledge, clarify, respond: "That\'s fair. What would you need to see? Here\'s what [customer] found..."',
  close: 'End with a specific ask: who, what and when. "Can we book 30 minutes Thursday at 2 with your ops lead?"',
}
export function coachingTips(scores, n = 3) {
  return RUBRIC.map((d) => ({ ...d, score: scores[d.id] }))
    .sort((x, y) => x.score - y.score || y.weight - x.weight)
    .slice(0, n)
    .filter((d) => d.score < 5)
    .map((d) => ({ id: d.id, label: d.label, score: d.score, tip: TIPS[d.id] }))
}
