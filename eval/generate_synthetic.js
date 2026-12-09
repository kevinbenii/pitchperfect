// Generates 30 labeled synthetic practice calls for checking the scorers.
// Each call is assembled from behavior "levels" (1-5) for the five rubric dimensions, following
// the rubric anchors, with several phrasings per behavior. The label is the intended level.
// This is a sanity check that the scorers move in the right direction, NOT a substitute for
// human-scored real calls (see eval/HAND_SCORING.md).
import { mkdirSync, writeFileSync } from 'node:fs'
import { PERSONAS } from '../src/core/personas.js'

let seed = 20261209
const rand = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296)
const pick = (a) => a[Math.floor(rand() * a.length)]

const PAD = [
  "We've grown a lot this year and the whole team is really excited about where things are heading.",
  'I always tell people we are more of a partner than a vendor, and that is something we take a lot of pride in.',
  'Our founders actually came out of this industry, so they built it based on what they saw on the ground for years.',
  'We have a really strong roadmap too, with a lot of new things coming next quarter that I could walk you through.',
  'And honestly the onboarding team is amazing, everybody who works with them ends up loving them.',
]
const pad = (lvl, turnKind) => {
  const n = { 5: 0, 4: turnKind === 'pitch' ? 1 : 0, 3: 1, 2: 2, 1: 4 }[lvl]
  return Array.from({ length: n }, () => pick(PAD)).join(' ')
}
const join = (...xs) => xs.filter(Boolean).join(' ')

const OPEN_Q = {
  cfo: ['What does fuel spend look like for you this year?', 'How are your routes planned today?', 'How do you report cost per mile to the board?'],
  it: ['How do your clinical teams reach physicians today?', 'What happens when clinicians need to share patient details quickly?', 'What does your team have on its plate right now?'],
  owner: ['How do you get customers to come back today?', 'What do you use for rewards right now?', 'What happens to sales in the summer?'],
}
const CLOSED_Q = { cfo: 'Do you track fuel by truck?', it: 'Do you use pagers?', owner: 'Do you have a loyalty program?' }
const FOLLOW = ['And how is that affecting the business?', 'What has that cost you so far?', 'Why hasn\'t that been fixed yet?']

function valuePitch(p, v, painsHeard) {
  const f = p.product.facts
  const painWords = painsHeard.length ? painsHeard[0].text.split(' ').slice(0, 6).join(' ').replace(/[.,]$/, '').toLowerCase() : ''
  switch (v) {
    case 1: return `${p.product.name} has dashboards, alerts, integrations, mobile apps and reporting. It has lots of features.`
    case 2: return `${p.product.name} helps companies work better and save time. ${p.product.pitch}`
    case 3: return `For a business like yours, ${p.product.name} could help with that. ${p.product.pitch}`
    case 4: return `${p.product.name} would help with that. ${f[0]}.`
    default: return painWords ? `You mentioned that ${painWords}. ${f[0]}, and ${f[4].replace('Reference customer: ', '')}.` : `${f[0]}. ${f[4].replace('Reference customer: ', '')}.`
  }
}

function objectionReply(p, o, lvl) {
  const fact = p.product.facts.find((x) => o.resolvers.some((r) => x.toLowerCase().includes(r))) ?? p.product.facts[1]
  switch (lvl) {
    case 1: return pick(["No, that won't be a problem, trust me.", "Everyone says that at first. It's fine.", "I don't think that's really an issue."])
    case 2: return `${p.product.name} is a great product and ${p.product.pitch.charAt(0).toLowerCase() + p.product.pitch.slice(1)}`
    case 3: return `${fact}.`
    case 4: return `${pick(['That makes sense.', 'I hear you.', "That's fair."])} ${fact}.`
    default: return `${pick(["That's a fair concern.", 'I completely understand.', 'Good question.'])} What would you need to see to feel comfortable? ${fact}, and ${p.product.facts[4].replace('Reference customer: ', '')}.`
  }
}

function closeTurns(p, c) {
  switch (c) {
    case 1: return [[pick(['Well, thanks for your time today.', 'OK, I appreciate you hearing me out.']), 'Sure, take care.']]
    case 2: return [["I'll follow up with some information at some point.", 'OK.']]
    case 3: return [['Would you be open to a demo sometime?', "Maybe. Send me some information first and I'll look at it."]]
    case 4: return [['Can we book 30 minutes next Tuesday at 10 am to go deeper?', "I'm not sure yet. Let me check with my team."]]
    default: return [['Can we book 30 minutes Thursday at 2 pm with your team to plan a pilot?', pick(['Yes, that works. Send the invite.', "Sure, let's do it. Put it on my calendar."])]]
  }
}

// Each dimension gets every level 1-5 six times, shuffled independently, so dimensions are balanced
// and not correlated with each other.
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }
const LEVELS = Object.fromEntries(['discovery', 'listening', 'value', 'objections', 'close'].map((d) => [d, shuffle(Array.from({ length: 30 }, (_, i) => (i % 5) + 1))]))

export function makeCall(i) {
  const p = PERSONAS[i % 3]
  const labels = { discovery: LEVELS.discovery[i], listening: LEVELS.listening[i], value: LEVELS.value[i], objections: LEVELS.objections[i], close: LEVELS.close[i] }
  const turns = [{ speaker: 'buyer', text: p.opener }]
  const rep = (text, kind) => turns.push({ speaker: 'rep', text: join(text, pad(labels.listening, kind)), typed: true })
  const buyer = (text) => turns.push({ speaker: 'buyer', text })

  const heard = []
  const d = labels.discovery
  const qPlan = { 1: [], 2: ['closed'], 3: ['open', 'closed'], 4: ['open', 'open'], 5: ['open', 'follow', 'open', 'open'] }[d]
  rep(`Hi, thanks for taking my call. I'm calling about ${p.product.name}.`, 'intro')
  buyer('OK, go ahead.')
  let oi = 0
  for (const q of qPlan) {
    if (q === 'closed') { rep(CLOSED_Q[p.id], 'q'); buyer('Yes, more or less.'); continue }
    if (q === 'follow') { rep(pick(FOLLOW), 'q'); buyer('It adds up. It is a real problem for us.'); continue }
    rep(OPEN_Q[p.id][oi % 3], 'q'); const pain = p.pains[oi % p.pains.length]; heard.push(pain); buyer(pain.text); oi++
  }
  rep(valuePitch(p, labels.value, heard), 'pitch')
  // Per the rubric anchor, value can't be tied to the buyer's pains if none were uncovered.
  if (!heard.length) labels.value = Math.min(labels.value, 3)
  const nObj = 1 + (i % 2)
  for (const o of p.objections.slice(0, nObj)) { buyer(o.text); rep(objectionReply(p, o, labels.objections), 'obj'); buyer(labels.objections >= 4 ? 'OK, that helps.' : 'Hmm.') }
  for (const [r, b] of closeTurns(p, labels.close)) { rep(r, 'close'); buyer(b) }
  // merge back-to-back buyer lines ("OK, that helps." + next objection)
  const merged = []
  for (const t of turns) {
    const last = merged.at(-1)
    if (last && last.speaker === t.speaker) last.text = `${last.text} ${t.text}`
    else merged.push({ ...t })
  }
  return { id: `synthetic-${String(i + 1).padStart(2, '0')}`, personaId: p.id, source: 'synthetic', labels, turns: merged }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  mkdirSync('eval/data', { recursive: true })
  const calls = Array.from({ length: 30 }, (_, i) => makeCall(i))
  writeFileSync('eval/data/synthetic_calls.json', JSON.stringify(calls, null, 2))
  console.log(`wrote ${calls.length} calls to eval/data/synthetic_calls.json`)
}
