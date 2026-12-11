// Persona builder: turns a form (or data read back from localStorage, which is untrusted)
// into a persona with the same shape as the built-in ones, so the offline buyer, the LLM
// buyer prompt and the rubric all work unchanged. Everything is plain text: React renders it
// as text, never as HTML, and every field is length-capped.

export const LIMITS = { short: 60, company: 120, line: 200, long: 300, facts: 6, pains: 3, objections: 3, keywords: 12, keyword: 30, saved: 10 }

// Drop control characters, collapse whitespace, cap length.
export function cleanText(v, max) {
  return String(v ?? '').replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max)
}

// "fuel, diesel , cost" -> ['fuel', 'diesel', 'cost']. Terms under 2 characters are dropped,
// because an empty or one-letter keyword would match almost anything the rep says.
export function parseKeywords(v) {
  const list = Array.isArray(v) ? v : String(v ?? '').split(/[,\n;]/)
  const out = []
  for (const k of list) {
    const t = cleanText(k, LIMITS.keyword).toLowerCase()
    if (t.length >= 2 && !out.includes(t)) out.push(t)
    if (out.length >= LIMITS.keywords) break
  }
  return out
}

const lines = (v) => (Array.isArray(v) ? v : String(v ?? '').split('\n')).map((x) => cleanText(x, LIMITS.line)).filter(Boolean)

export const EMPTY_FORM = {
  name: '', title: '', company: '', style: '', opener: '', productName: '', productPitch: '', facts: '', accept: '',
  pains: [{ text: '', keywords: '' }, { text: '', keywords: '' }, { text: '', keywords: '' }],
  objections: [{ text: '', resolvers: '', satisfied: '' }, { text: '', resolvers: '', satisfied: '' }, { text: '', resolvers: '', satisfied: '' }],
}

/** Persona back to an editable form. */
export function personaToForm(p) {
  const pad = (arr, n, blank) => [...arr, ...Array.from({ length: Math.max(0, n - arr.length) }, () => ({ ...blank }))]
  return {
    name: p.name, title: p.title, company: p.company, style: p.style, opener: p.opener,
    productName: p.product.name, productPitch: p.product.pitch, facts: p.product.facts.join('\n'), accept: p.nextStep.accept,
    pains: pad(p.pains.map((x) => ({ text: x.text, keywords: x.keywords.join(', ') })), LIMITS.pains, EMPTY_FORM.pains[0]),
    objections: pad(p.objections.map((x) => ({ text: x.text, resolvers: x.resolvers.join(', '), satisfied: x.satisfied })), LIMITS.objections, EMPTY_FORM.objections[0]),
  }
}

/**
 * Build a persona from a form. Returns { persona, errors }; persona is null when there are errors.
 * id: keep an existing id when editing; otherwise a new one is made.
 */
export function buildPersona(form, { id } = {}) {
  const f = form ?? {}
  const errors = []
  const name = cleanText(f.name, LIMITS.short)
  const title = cleanText(f.title, LIMITS.short)
  const company = cleanText(f.company, LIMITS.company)
  const productName = cleanText(f.productName, LIMITS.short)
  const productPitch = cleanText(f.productPitch, LIMITS.line)
  if (!name) errors.push('Give the buyer a name.')
  if (!title) errors.push('Give the buyer a job title.')
  if (!company) errors.push('Describe the buyer\'s company.')
  if (!productName) errors.push('Name the product you are selling.')
  if (!productPitch) errors.push('Add a one-line pitch for the product.')

  const pains = (Array.isArray(f.pains) ? f.pains : []).slice(0, LIMITS.pains)
    .map((p, i) => ({ id: `p${i + 1}`, text: cleanText(p?.text, LIMITS.long), keywords: parseKeywords(p?.keywords) }))
    .filter((p) => p.text)
  if (pains.length === 0) errors.push('Add at least one hidden problem the buyer has.')
  pains.forEach((p, i) => { if (p.keywords.length === 0) errors.push(`Problem ${i + 1} needs at least one keyword that reveals it.`) })

  const objections = (Array.isArray(f.objections) ? f.objections : []).slice(0, LIMITS.objections)
    .map((o, i) => ({ id: `o${i + 1}`, text: cleanText(o?.text, LIMITS.long), resolvers: parseKeywords(o?.resolvers), satisfied: cleanText(o?.satisfied, LIMITS.long) || 'OK, that answers it.' }))
    .filter((o) => o.text)
  if (objections.length === 0) errors.push('Add at least one objection.')
  objections.forEach((o, i) => { if (o.resolvers.length === 0) errors.push(`Objection ${i + 1} needs at least one keyword that answers it.`) })

  if (errors.length) return { persona: null, errors }
  const safeId = typeof id === 'string' && /^custom-[a-z0-9-]{1,40}$/.test(id) ? id : `custom-${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`
  const persona = {
    id: safeId,
    custom: true,
    name, title, company,
    difficulty: 'Custom',
    style: cleanText(f.style, LIMITS.long) || 'Professional and busy. Answers honestly when asked good questions.',
    product: { name: productName, pitch: productPitch, facts: lines(f.facts).slice(0, LIMITS.facts) },
    opener: cleanText(f.opener, LIMITS.line) || `${name} speaking. What's this about?`,
    voice: { pitch: 1, rate: 1 },
    pains,
    objections,
    nextStep: {
      minPains: Math.min(2, pains.length),
      minResolved: Math.min(2, objections.length),
      accept: cleanText(f.accept, LIMITS.long) || `OK, that's worth a closer look. Send me the details and let's set up a follow-up.`,
    },
  }
  return { persona, errors: [] }
}

/** Personas read back from storage: rebuild each one, drop anything invalid, cap the count. */
export function sanitizeStoredPersonas(raw) {
  if (!Array.isArray(raw)) return []
  const out = []
  for (const p of raw.slice(0, LIMITS.saved)) {
    if (!p || typeof p !== 'object' || !p.product) continue
    const { persona } = buildPersona(personaToForm({
      ...p,
      pains: Array.isArray(p.pains) ? p.pains.map((x) => ({ text: x?.text, keywords: Array.isArray(x?.keywords) ? x.keywords : [] })) : [],
      objections: Array.isArray(p.objections) ? p.objections.map((x) => ({ text: x?.text, resolvers: Array.isArray(x?.resolvers) ? x.resolvers : [], satisfied: x?.satisfied })) : [],
      product: { name: p.product.name, pitch: p.product.pitch, facts: Array.isArray(p.product.facts) ? p.product.facts : [] },
      nextStep: { accept: p.nextStep?.accept },
    }), { id: p.id })
    if (persona && !out.some((x) => x.id === persona.id)) out.push(persona)
  }
  return out
}

// Share a custom buyer as a small JSON file (for a teammate or another browser).
export const PERSONA_FILE = { format: 'pitchperfect-buyer', version: 1, maxBytes: 32 * 1024 }

/** File contents for one custom buyer: only the fields the builder uses, no id or history. */
export function personaToFile(p) {
  const { name, title, company, style, opener, product, pains, objections, nextStep } = p
  return {
    format: PERSONA_FILE.format,
    version: PERSONA_FILE.version,
    persona: {
      name, title, company, style, opener,
      product: { name: product.name, pitch: product.pitch, facts: product.facts },
      pains: pains.map(({ text, keywords }) => ({ text, keywords })),
      objections: objections.map(({ text, resolvers, satisfied }) => ({ text, resolvers, satisfied })),
      nextStep: { accept: nextStep.accept },
    },
  }
}

/**
 * Read a buyer file (untrusted text). Returns { persona, errors }. The persona is rebuilt
 * through the same validator as the form and always gets a fresh id.
 */
export function personaFromFile(text) {
  const fail = (msg) => ({ persona: null, errors: [msg] })
  if (typeof text !== 'string' || text.length === 0) return fail('The file is empty.')
  if (text.length > PERSONA_FILE.maxBytes) return fail('The file is too large to be a PitchPerfect buyer.')
  let data
  try { data = JSON.parse(text) } catch { return fail('The file is not valid JSON.') }
  if (!data || data.format !== PERSONA_FILE.format || data.version !== PERSONA_FILE.version) return fail('This is not a PitchPerfect buyer file.')
  const [persona] = sanitizeStoredPersonas([{ ...data.persona, id: undefined }])
  if (!persona) return fail('The buyer in this file is missing required fields.')
  return { persona, errors: [] }
}
