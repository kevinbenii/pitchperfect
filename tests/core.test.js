import { describe, it, expect, vi } from 'vitest'
import { PERSONAS, getPersona } from '../src/core/personas.js'
import { analyze, questionReview } from '../src/core/analytics.js'
import { questions, isOpenQuestion, fillerCount, fillerWords } from '../src/core/text.js'
import { fillerReview } from '../src/core/analytics.js'
import { scoreHeuristic, overallScore, coachingTips, RUBRIC, objectionReview, nextStepReview, valueReview, listeningReview, LONG_TURN_WORDS } from '../src/core/rubric.js'
import { createBuyerState, offlineReply } from '../src/core/offlineBuyer.js'
import { chat, resolveConfig } from '../src/core/providers.js'
import { parseJudge, scoreWithJudge } from '../src/core/judge.js'
import { buyerSystemPrompt } from '../src/core/prompts.js'
import { newSession, repTurn } from '../src/core/session.js'
import { simulate } from '../eval/simulate_calls.js'
import { SCRIPTS } from '../eval/scripts.js'
import { makeCall } from '../eval/generate_synthetic.js'
import { spearman, qwk, mae } from '../eval/stats.js'

const T = (...pairs) => ({ turns: pairs.map(([speaker, text]) => ({ speaker, text })) })

describe('text helpers', () => {
  it('finds questions and tells open from closed', () => {
    const qs = questions('Thanks. What does your process look like? Do you use Excel?')
    expect(qs).toHaveLength(2)
    expect(isOpenQuestion(qs[0])).toBe(true)
    expect(isOpenQuestion(qs[1])).toBe(false)
  })
  it('ignores pleasantries as discovery questions', () => {
    expect(questions('Hi Priya! How are you?')).toHaveLength(0)
  })
  it('counts fillers but not "I would like"', () => {
    expect(fillerCount('Um, it is like, you know, basically great')).toBe(4)
    expect(fillerCount('I would like to show you')).toBe(0)
  })
})

describe('analytics', () => {
  it('computes talk ratio, questions and pace', () => {
    const a = analyze({ turns: [
      { speaker: 'buyer', text: 'one two three four five six', startMs: 0, endMs: 0 },
      { speaker: 'rep', text: 'what is your biggest problem today?', startMs: 1000, endMs: 4000 },
    ] })
    expect(a.talkRatio).toBeCloseTo(6 / 12)
    expect(a.openQuestions).toBe(1)
    expect(a.wpm).toBe(120)
  })
  it('skips pace for typed turns', () => {
    expect(analyze(T(['rep', 'hello there'])).wpm).toBeNull()
  })
})

describe('heuristic rubric', () => {
  it('weights sum to 1 and maps scores to 0-100', () => {
    expect(RUBRIC.reduce((a, d) => a + d.weight, 0)).toBeCloseTo(1)
    expect(overallScore({ discovery: 5, listening: 5, value: 5, objections: 5, close: 5 })).toBe(100)
    expect(overallScore({ discovery: 1, listening: 1, value: 1, objections: 1, close: 1 })).toBe(0)
  })
  it('gives no-next-step calls a 1 on close', () => {
    expect(scoreHeuristic(T(['buyer', 'Hi'], ['rep', 'Thanks for your time.'])).scores.close).toBe(1)
  })
  it('rewards acknowledge + clarify + evidence on objections', () => {
    const good = scoreHeuristic(T(['buyer', "It's too expensive for us, I'm not sure."], ['rep', "That's fair. What budget did you have in mind? Our customers save 12% in 6 months."]))
    const bad = scoreHeuristic(T(['buyer', "It's too expensive for us, I'm not sure."], ['rep', 'No it is not.']))
    expect(good.scores.objections).toBeGreaterThan(bad.scores.objections)
  })
  it('coaching tips target the weakest dimensions', () => {
    const tips = coachingTips({ discovery: 1, listening: 5, value: 4, objections: 2, close: 5 })
    expect(tips.map((t) => t.id)).toEqual(['discovery', 'objections', 'value'])
  })
})

describe('offline buyer', () => {
  it('pushes back on a pitch before discovery', () => {
    const p = getPersona('cfo')
    const r = offlineReply(p, createBuyerState(p), 'Our platform is the best AI routing tool, we offer dashboards.')
    expect(r.reply).toMatch(/haven't asked/)
  })
  it('reveals a pain that matches the question', () => {
    const p = getPersona('it')
    const r = offlineReply(p, createBuyerState(p), 'Do clinicians ever text patient info on personal phones?')
    expect(r.state.revealed).toEqual(['shadow'])
  })
  it('does not mutate the previous state', () => {
    const p = getPersona('owner'); const s = createBuyerState(p)
    offlineReply(p, s, 'How do customers come back today?')
    expect(s.revealed).toEqual([])
  })
  for (const p of PERSONAS) {
    it(`${p.id}: strong scripted rep books a next step and outscores the weak rep`, async () => {
      const strong = await simulate(p, SCRIPTS[p.id].strong)
      const weak = await simulate(p, SCRIPTS[p.id].weak)
      expect(strong.session.outcome).toBe('won')
      expect(weak.session.outcome).not.toBe('won')
      expect(strong.score.overall - weak.score.overall).toBeGreaterThanOrEqual(30)
    })
  }
  it('hangs up on a rep who keeps rambling', async () => {
    const p = getPersona('cfo')
    const ramble = 'We offer an amazing platform. '.repeat(30)
    const { session } = await simulate(p, Array(6).fill(ramble))
    expect(session.outcome).toBe('lost')
  })
})

describe('providers (mocked fetch)', () => {
  const ok = (body) => vi.fn(async () => ({ ok: true, json: async () => body }))
  it('calls OpenAI-compatible chat/completions with a bearer key', async () => {
    const f = ok({ choices: [{ message: { content: ' Hi there ' } }] })
    const r = await chat({ provider: 'groq', apiKey: 'k' }, [{ role: 'user', content: 'hi' }], { fetchImpl: f })
    expect(r.text).toBe('Hi there')
    const [url, init] = f.mock.calls[0]
    expect(url).toBe('https://api.groq.com/openai/v1/chat/completions')
    expect(init.headers.authorization).toBe('Bearer k')
  })
  it('calls Anthropic messages with system split out', async () => {
    const f = ok({ content: [{ type: 'text', text: 'Hello' }] })
    await chat({ provider: 'anthropic', apiKey: 'k' }, [{ role: 'system', content: 'S' }, { role: 'user', content: 'hi' }], { fetchImpl: f })
    const body = JSON.parse(f.mock.calls[0][1].body)
    expect(body.system).toBe('S')
    expect(body.messages).toEqual([{ role: 'user', content: 'hi' }])
  })
  it('lets the user override model and base URL', () => {
    expect(resolveConfig({ provider: 'ollama', model: 'qwen3', baseUrl: '' })).toMatchObject({ model: 'qwen3', baseUrl: 'http://localhost:11434/v1' })
  })
  it('refuses to call without a key', async () => {
    await expect(chat({ provider: 'openai' }, [])).rejects.toThrow(/API key/)
  })
  it('LLM session sends rep turns as user and buyer turns as assistant', async () => {
    const f = ok({ choices: [{ message: { content: 'Go on.' } }] })
    const p = getPersona('cfo')
    const s = await repTurn(newSession(p), p, { provider: 'groq', apiKey: 'k' }, { text: 'Hi Marcus' }, { fetchImpl: f })
    const msgs = JSON.parse(f.mock.calls[0][1].body).messages
    expect(msgs[0].content).toBe(buyerSystemPrompt(p))
    expect(msgs.slice(1).map((m) => m.role)).toEqual(['user', 'assistant', 'user'])
    expect(s.turns.at(-1)).toMatchObject({ speaker: 'buyer', text: 'Go on.' })
  })
})

describe('LLM judge', () => {
  const json = JSON.stringify(Object.fromEntries(RUBRIC.map((d, i) => [d.id, { score: i + 1, evidence: 'e', tip: 't' }])))
  it('parses JSON even when wrapped in prose', () => {
    expect(parseJudge(`Here you go:\n${json}\nThanks`).scores).toEqual({ discovery: 1, listening: 2, value: 3, objections: 4, close: 5 })
  })
  it('falls back to the heuristic when the judge fails', async () => {
    const f = vi.fn(async () => ({ ok: false, status: 429, text: async () => 'rate limited' }))
    const r = await scoreWithJudge({ provider: 'groq', apiKey: 'k' }, T(['buyer', 'hi'], ['rep', 'hello']), getPersona('cfo'), { fetchImpl: f })
    expect(r.method).toBe('heuristic')
    expect(r.judgeError).toMatch(/429/)
  })
})

describe('evaluation harness', () => {
  it('synthetic calls are deterministic and labeled 1-5', () => {
    const a = makeCall(3)
    expect(Object.values(a.labels).every((v) => v >= 1 && v <= 5)).toBe(true)
    expect(a.turns.every((t, i) => i === 0 || t.speaker !== a.turns[i - 1].speaker)).toBe(true)
  })
  it('stats behave', () => {
    expect(spearman([1, 2, 3], [10, 20, 30])).toBeCloseTo(1)
    expect(qwk([1, 2, 3, 4, 5], [1, 2, 3, 4, 5])).toBeCloseTo(1)
    expect(mae([1, 2], [2, 4])).toBe(1.5)
  })
})

describe('question review', () => {
  it('lists the rep\'s questions in order and hints at how to reopen closed ones', () => {
    const r = questionReview([
      { speaker: 'buyer', text: 'Who is this?' },
      { speaker: 'rep', text: 'Hi Priya! How are you? So, do you use Excel?' },
      { speaker: 'rep', text: 'What does month end look like? Is it slow?' },
    ])
    expect(r.map((q) => [q.text, q.open])).toEqual([
      ['So, do you use Excel?', false], ['What does month end look like?', true], ['Is it slow?', false],
    ])
    expect(r[0].hint).toMatch(/How do you/)
    expect(r[1].hint).toBeNull()
    expect(r[2].hint).toMatch(/What does/)
  })
  it('matches the counts in the talk analytics and handles empty calls', () => {
    const turns = [{ speaker: 'rep', text: 'Can we meet? When does it renew? Tell me about your team?' }]
    const a = analyze({ turns })
    const r = questionReview(turns)
    expect([r.filter((q) => q.open).length, r.filter((q) => !q.open).length]).toEqual([a.openQuestions, a.closedQuestions])
    expect(r.every((q) => q.open || q.hint)).toBe(true)
    expect(questionReview(undefined)).toEqual([])
  })
})

describe('open questions behind a set-up clause', () => {
  it('judges the question itself, not the words before it', () => {
    expect(isOpenQuestion('Before I say anything about us, what does fuel spend look like?')).toBe(true)
    expect(isOpenQuestion('And when the board asks about cost, how do you measure that today?')).toBe(true)
    expect(isOpenQuestion('If we fixed that, would you switch?')).toBe(false)
    expect(isOpenQuestion('When does the contract renew?')).toBe(false)
    expect(isOpenQuestion('Do you use Excel, or what?')).toBe(false)
    expect(questionReview([{ speaker: 'rep', text: 'If we fixed that, would you switch?' }])[0].hint).toMatch(/What would/)
  })
})

describe('objection review', () => {
  const turn = (speaker, text) => ({ speaker, text })
  it('pairs each objection with the next reply and marks what the reply did', () => {
    const r = objectionReview([
      turn('buyer', 'That sounds too expensive for us.'),
      turn('rep', "That's fair. What budget did you have in mind? Customers save 20% on average."),
      turn('buyer', "I'm not sure, we already have a tool."),
      turn('rep', 'It is great though.'),
    ])
    expect(r).toHaveLength(2)
    expect(r[0]).toMatchObject({ acknowledged: true, clarified: true, proof: true })
    expect(r[1]).toMatchObject({ acknowledged: false, clarified: false, proof: false, reply: 'It is great though.' })
    expect(r[0].grade).toBeGreaterThan(r[1].grade)
  })
  it('keeps an unanswered objection without grading it, and copes with no turns', () => {
    const turns = [turn('buyer', 'That is too expensive.')]
    expect(objectionReview(turns)).toEqual([{ objection: 'That is too expensive.', reply: null, acknowledged: false, clarified: false, proof: false, grade: null }])
    expect(scoreHeuristic({ turns }).scores.objections).toBe(3)
    expect(objectionReview(undefined)).toEqual([])
  })
})

describe('nextStepReview', () => {
  const rep = (text) => ({ speaker: 'rep', text })
  const buyer = (text) => ({ speaker: 'buyer', text })
  it('marks each ask as specific and confirmed from the buyer reply', () => {
    const r = nextStepReview([
      rep('Can we set up a demo?'), buyer('That is too expensive for us, but maybe.'),
      rep('How about a pilot on Thursday at 2?'), buyer('Sounds good, send me the invite.'),
    ])
    expect(r.map((x) => [x.specific, x.confirmed])).toEqual([[false, false], [true, true]])
    expect(r[1].reply).toBe('Sounds good, send me the invite.')
  })
  it('handles a call that ends on the ask, no ask, and missing turns', () => {
    expect(nextStepReview([rep('Can we book a meeting tomorrow?')])).toEqual([{ ask: 'Can we book a meeting tomorrow?', specific: true, reply: null, confirmed: false }])
    expect(nextStepReview([rep('What do you use today?'), buyer('Spreadsheets.')])).toEqual([])
    expect(nextStepReview(undefined)).toEqual([])
  })
  it('feeds the close score', () => {
    const close = (turns) => scoreHeuristic({ turns }).scores.close
    expect(close([rep('Hello there.'), buyer('Hi.')])).toBe(1)
    expect(close([rep('Can we set up a demo?'), buyer('I will think it over.')])).toBe(2)
    expect(close([rep('Can we set up a demo Thursday?'), buyer('Yes.')])).toBe(5)
  })
})

describe('valueReview', () => {
  const rep = (text) => ({ speaker: 'rep', text })
  const buyer = (text) => ({ speaker: 'buyer', text })
  it("marks statements that use the buyer's words, give proof, or both", () => {
    const r = valueReview([
      rep('We have a modern platform. Our customers save 20%.'),
      buyer('Month-end reporting takes my finance team forever.'),
      rep('You mentioned reporting is slow. Finance teams cut month-end reporting by 5 days. What would that change?'),
    ])
    expect(r).toEqual([
      { text: 'Our customers save 20%.', tied: false, proof: true },
      { text: 'You mentioned reporting is slow.', tied: true, proof: false },
      { text: 'Finance teams cut month-end reporting by 5 days.', tied: true, proof: true },
    ])
  })
  it('only counts words the buyer has already said', () => {
    expect(valueReview([rep('We fix reporting for finance.'), buyer('Finance reporting is slow.')])).toEqual([])
  })
  it('handles empty calls and feeds the value score', () => {
    expect(valueReview(undefined)).toEqual([])
    const turns = [rep('Our customers save 20%.'), buyer('Okay.')]
    expect(scoreHeuristic({ turns }).evidence.value).toBe("0 statements tied to the buyer's words, 1 with numbers or proof, 0 both.")
  })
})

describe('listeningReview', () => {
  const rep = (text) => ({ speaker: 'rep', text })
  const buyer = (text) => ({ speaker: 'buyer', text })
  const hello = rep('Hi there.')
  it("finds the buyer's words in the reply, including plurals and longer forms", () => {
    const [r] = listeningReview([hello, buyer('Our invoices and reports are always late.'), rep('Which invoice is late, and who does the reporting?')])
    expect(r.picked).toEqual(['invoices', 'reports', 'late'])
    expect(r.long).toBe(false)
  })
  it('counts a reaction or a question about "that", but not a change of subject or stock praise', () => {
    const r = listeningReview([
      hello, buyer('Our spreadsheets break every quarter.'), rep('What does that cost you?'),
      buyer('Two people lose a week.'), rep('Our platform has a modern design.'),
      buyer('Fuel costs went up 14% this year.'), rep("That's a big jump."),
      buyer('Fuel costs went up 14% this year.'), rep("That's great. We have dashboards."),
    ])
    expect(r.map((x) => [x.picked.length, x.responded])).toEqual([[0, true], [0, false], [0, true], [0, false]])
  })
  it('flags only replies over the long-turn limit', () => {
    const say = (n) => listeningReview([hello, buyer('Payroll is painful for us.'), rep(Array(n).fill('word').join(' '))])[0].long
    expect([say(LONG_TURN_WORDS), say(LONG_TURN_WORDS + 1)]).toEqual([false, true])
  })
  it('skips openers and buyer turns with nothing to pick up, and copes with no turns', () => {
    expect(listeningReview([buyer('This is Priya, what can I do for you?'), hello, buyer('OK, go ahead.'), rep('We sell software.')])).toEqual([])
    expect(listeningReview(undefined)).toEqual([])
  })
})

describe('filler review', () => {
  const rep = (text) => ({ speaker: 'rep', text })
  it('names each filler and how often it was used', () => {
    expect(fillerWords('Um, it is like, you know, like great')).toEqual({ um: 1, like: 2, 'you know': 1 })
    expect(fillerWords('I would like to show you')).toEqual({})
  })
  it('totals the call and lists the worst replies in call order', () => {
    const r = fillerReview([rep('Um, hello there.'), { speaker: 'buyer', text: 'Um, um, basically hi.' }, rep('Clean reply.'), rep('Um, um, basically yes.'), rep('Actually no.'), rep('Um, actually, maybe.')])
    expect(r.total).toBe(7)
    expect(r.words[0]).toEqual({ word: 'um', count: 4 })
    expect(r.replies.map((x) => x.count)).toEqual([1, 3, 2])
    expect(r.per100).toBeCloseTo((100 * 7) / 14)
  })
  it('is null when there is nothing to show', () => {
    expect(fillerReview([rep('How do you handle this today?')])).toBeNull()
    expect(fillerReview(undefined)).toBeNull()
  })
})
