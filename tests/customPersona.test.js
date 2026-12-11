import { describe, expect, it, beforeEach } from 'vitest'
import { buildPersona, sanitizeStoredPersonas, parseKeywords, cleanText, personaToForm, LIMITS, personaToFile, personaFromFile, PERSONA_FILE } from '../src/core/customPersona.js'
import { getPersona, setCustomPersonas } from '../src/core/personas.js'
import { createBuyerState, offlineReply } from '../src/core/offlineBuyer.js'
import { buyerSystemPrompt } from '../src/core/prompts.js'

const form = () => ({
  name: 'Dana Brooks', title: 'VP of Operations', company: 'Carolina Dental Group (12 clinics)', style: '', opener: '',
  productName: 'SlotSync', productPitch: 'Online booking that syncs every clinic calendar.', facts: '$40 per seat\n\n30-day pilot', accept: '',
  pains: [{ text: 'We double-book patients every week.', keywords: 'appointment, calendar' }, { text: '', keywords: '' }],
  objections: [{ text: 'We already have a booking tool.', resolvers: 'migrate, import, pilot', satisfied: '' }],
})

describe('custom persona builder', () => {
  beforeEach(() => setCustomPersonas([]))

  it('builds a persona with the built-in shape and sensible defaults', () => {
    const { persona, errors } = buildPersona(form())
    expect(errors).toEqual([])
    expect(persona.id).toMatch(/^custom-[a-z0-9]+$/)
    expect(persona.custom).toBe(true)
    expect(persona.product.facts).toEqual(['$40 per seat', '30-day pilot'])
    expect(persona.pains).toHaveLength(1) // blank rows are dropped
    expect(persona.nextStep).toMatchObject({ minPains: 1, minResolved: 1 })
    expect(persona.opener).toContain('Dana Brooks')
    expect(persona.objections[0].satisfied).toBeTruthy()
  })

  it('reports every missing required field', () => {
    const { persona, errors } = buildPersona({})
    expect(persona).toBeNull()
    expect(errors.length).toBeGreaterThanOrEqual(7)
  })

  it('requires keywords, and drops keywords too short to be safe', () => {
    const f = form(); f.pains[0].keywords = ' , a, '
    const { errors } = buildPersona(f)
    expect(errors.some((e) => e.includes('Problem 1'))).toBe(true)
    expect(parseKeywords('Fuel, fuel , x, diesel;Cost')).toEqual(['fuel', 'diesel', 'cost'])
  })

  it('strips control characters and caps lengths', () => {
    expect(cleanText('a\u0000b\nc\u2028d', 100)).toBe('a b c d')
    const f = form(); f.name = 'x'.repeat(500); f.pains = Array.from({ length: 9 }, () => ({ text: 'p', keywords: 'kw' }))
    const { persona } = buildPersona(f)
    expect(persona.name).toHaveLength(LIMITS.short)
    expect(persona.pains).toHaveLength(LIMITS.pains)
  })

  it('keeps a valid id when editing and refuses a crafted one', () => {
    expect(buildPersona(form(), { id: 'custom-abc123' }).persona.id).toBe('custom-abc123')
    expect(buildPersona(form(), { id: 'cfo' }).persona.id).not.toBe('cfo')
    expect(buildPersona(form(), { id: 'custom-<img>' }).persona.id).toMatch(/^custom-[a-z0-9]+$/)
  })

  it('round-trips through the edit form', () => {
    const { persona } = buildPersona(form())
    const again = buildPersona(personaToForm(persona), { id: persona.id }).persona
    expect(again).toEqual(persona)
  })

  it('re-validates stored personas and drops junk', () => {
    const { persona } = buildPersona(form(), { id: 'custom-one' })
    const list = sanitizeStoredPersonas([persona, null, 'x', { id: 'custom-bad' }, { ...persona }, ...Array(20).fill(persona)])
    expect(list).toEqual([persona])
    expect(sanitizeStoredPersonas('nope')).toEqual([])
  })

  it('is found by getPersona once registered', () => {
    const { persona } = buildPersona(form(), { id: 'custom-two' })
    setCustomPersonas([persona])
    expect(getPersona('custom-two').name).toBe('Dana Brooks')
  })

  it('plays through the offline buyer to a won call', () => {
    const { persona } = buildPersona(form())
    let s = createBuyerState(persona)
    let r = offlineReply(persona, s, 'How do patients get appointments across your clinics today?'); s = r.state
    expect(r.reply).toContain('double-book')
    r = offlineReply(persona, s, 'SlotSync fixes that for you.'); s = r.state
    expect(r.reply).toContain('already have a booking tool')
    r = offlineReply(persona, s, 'We migrate your data and start with a pilot.'); s = r.state
    r = offlineReply(persona, s, 'Can we book a pilot kickoff next week?'); s = r.state
    expect(s.outcome).toBe('won')
  })

  it('feeds the LLM buyer prompt', () => {
    const { persona } = buildPersona(form())
    const p = buyerSystemPrompt(persona)
    expect(p).toContain('Dana Brooks')
    expect(p).toContain('SlotSync')
  })
})

describe('buyer file export and import', () => {
  it('round-trips a custom buyer with a fresh id', () => {
    const { persona } = buildPersona(form(), { id: 'custom-abc' })
    const text = JSON.stringify(personaToFile(persona))
    expect(text).not.toContain('custom-abc')
    const { persona: back, errors } = personaFromFile(text)
    expect(errors).toEqual([])
    expect(back.id).toMatch(/^custom-/)
    expect(back.id).not.toBe('custom-abc')
    expect(back.name).toBe('Dana Brooks')
    expect(back.pains[0].keywords).toEqual(['appointment', 'calendar'])
    expect(back.objections[0].resolvers).toEqual(['migrate', 'import', 'pilot'])
  })

  it('rejects files that are empty, oversized, not JSON or the wrong format', () => {
    expect(personaFromFile('').persona).toBeNull()
    expect(personaFromFile(undefined).persona).toBeNull()
    expect(personaFromFile('x'.repeat(PERSONA_FILE.maxBytes + 1)).errors[0]).toMatch(/too large/)
    expect(personaFromFile('{oops').errors[0]).toMatch(/not valid JSON/)
    expect(personaFromFile(JSON.stringify({ format: 'other', version: 1, persona: {} })).errors[0]).toMatch(/not a PitchPerfect/)
    expect(personaFromFile(JSON.stringify({ format: 'pitchperfect-buyer', version: 1, persona: { name: 'x' } })).persona).toBeNull()
  })

  it('cleans hostile content in an imported file', () => {
    const { persona } = buildPersona(form())
    const file = personaToFile(persona)
    file.persona.name = '<img src=x onerror=alert(1)>\u0000' + 'A'.repeat(500)
    file.persona.__proto__polluted = true
    const { persona: back } = personaFromFile(JSON.stringify(file))
    expect(back.name.length).toBeLessThanOrEqual(LIMITS.short)
    expect(back).not.toHaveProperty('__proto__polluted')
    expect(back.name).not.toMatch(/[\u0000-\u001f]/)
  })
})
