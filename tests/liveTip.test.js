import { describe, it, expect } from 'vitest'
import { liveTip } from '../src/core/liveTip.js'

const call = (...lines) => ({ turns: lines.map(([speaker, text]) => ({ speaker, text })) })
const hello = ['buyer', 'Marcus here, you have five minutes.']
const id = (c) => liveTip(c)?.id ?? null

describe('liveTip', () => {
  it('starts with how to open the call', () => expect(id(call(hello))).toBe('open'))
  it('puts a fresh concern first, even after a long turn', () => {
    const long = ['rep', 'word '.repeat(80)]
    expect(id(call(hello, long, ['buyer', "That is too expensive for us, we can't do it."]))).toBe('objection')
    expect(id(call(hello, long, ['buyer', 'Go on.']))).toBe('long')
  })
  it('asks for an open question until there is one', () => {
    expect(id(call(hello, ['rep', 'We sell software.'], ['buyer', 'Go on.']))).toBe('discovery')
    expect(id(call(hello, ['rep', 'How do you close the books today?'], ['buyer', 'By hand.']))).toBeNull()
  })
  it('suggests a next step after four turns without one', () => {
    const turns = [hello]
    for (let i = 0; i < 4; i++) turns.push(['rep', 'How does that work for the team?'], ['buyer', 'By hand.'])
    expect(id(call(...turns))).toBe('close')
    turns.push(['rep', 'Could we set up a demo on Thursday at 10 am?'], ['buyer', 'Fine.'])
    expect(id(call(...turns))).toBeNull()
  })
  it('notices two turns in a row without a question', () => {
    expect(id(call(hello, ['rep', 'What slows you down?'], ['buyer', 'Paper.'], ['rep', 'I see.'], ['buyer', 'Yes.'], ['rep', 'We fix that.'], ['buyer', 'Go on.']))).toBe('ask')
  })
  it('says nothing once the call has ended or without a call', () => {
    expect(liveTip({ ...call(hello), ended: true })).toBeNull()
    expect(liveTip(null)).toBeNull()
    expect(liveTip({ turns: [] })).toBeNull()
  })
})
