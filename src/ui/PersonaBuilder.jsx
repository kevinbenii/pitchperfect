import { useEffect, useState } from 'react'
import { EMPTY_FORM, LIMITS, buildPersona, personaToForm } from '../core/customPersona.js'
import { DESCRIPTION_MAX, draftPersona } from '../core/personaDraft.js'

// Modal form for building or editing a custom buyer. All values are plain text.
export default function PersonaBuilder({ persona, settings, onSave, onDelete, onClose }) {
  const [form, setForm] = useState(() => (persona ? personaToForm(persona) : structuredClone(EMPTY_FORM)))
  const [errors, setErrors] = useState([])
  const [description, setDescription] = useState('')
  const [draft, setDraft] = useState({ busy: false, error: '', done: false })
  const canDraft = Boolean(settings?.provider && settings.provider !== 'offline')
  const runDraft = async () => {
    setDraft({ busy: true, error: '', done: false })
    try {
      setForm(await draftPersona(settings, description))
      setErrors([])
      setDraft({ busy: false, error: '', done: true })
    } catch (err) {
      setDraft({ busy: false, error: String(err?.message ?? err).slice(0, 300), done: false })
    }
  }
  useEffect(() => {
    const esc = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onClose])

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })
  const setRow = (list, i, k) => (e) => setForm({ ...form, [list]: form[list].map((r, j) => (j === i ? { ...r, [k]: e.target.value } : r)) })
  const save = (e) => {
    e.preventDefault()
    const { persona: built, errors: errs } = buildPersona(form, { id: persona?.id })
    if (errs.length) { setErrors(errs); return }
    onSave(built)
  }

  return (
    <div className="modal-bg" onClick={onClose}>
      <form className="modal modal--wide builder" role="dialog" aria-modal="true" aria-labelledby="builder-title" onClick={(e) => e.stopPropagation()} onSubmit={save} noValidate>
        <h2 id="builder-title">{persona ? 'Edit your buyer' : 'Build your own buyer'}</h2>
        <p className="muted small">Practise the call you actually have coming up. Saved in this browser only. Don't enter real customer names or private data.</p>

        {!persona && (
          <fieldset className="builder-draft">
            <legend>Start from a description (optional)</legend>
            <label>Describe the buyer and what you sell
              <textarea rows="2" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={DESCRIPTION_MAX}
                placeholder="Practice manager at a 4-clinic pediatric group, tired of no-shows. I sell online scheduling with text reminders." />
            </label>
            <div className="row builder-draft__row">
              <button type="button" className="kb-btn kb-btn--secondary kb-btn--sm" onClick={runDraft} disabled={!canDraft || draft.busy || description.trim().length < 10}>
                {draft.busy ? 'Drafting…' : 'Draft with AI'}
              </button>
              <span className="muted small" aria-live="polite">
                {!canDraft ? 'Uses your own AI provider. Pick one in Settings first.'
                  : draft.done ? 'Draft filled in below. Review and edit it before saving.'
                    : 'Fills the form below with your AI provider. Nothing is saved until you press Save.'}
              </span>
            </div>
            {draft.error && <div className="kb-callout kb-callout--bad" role="alert">{draft.error}</div>}
          </fieldset>
        )}

        <fieldset>
          <legend>The buyer</legend>
          <div className="builder-grid">
            <label>Name <input value={form.name} onChange={set('name')} maxLength={LIMITS.short} placeholder="Dana Brooks" required /></label>
            <label>Job title <input value={form.title} onChange={set('title')} maxLength={LIMITS.short} placeholder="VP of Operations" required /></label>
          </div>
          <label>Company <input value={form.company} onChange={set('company')} maxLength={LIMITS.company} placeholder="Carolina Dental Group (12 clinics)" required /></label>
          <label>Personality <textarea rows="2" value={form.style} onChange={set('style')} maxLength={LIMITS.long} placeholder="Direct, data-driven, short on time." /></label>
          <label>How they answer the phone <input value={form.opener} onChange={set('opener')} maxLength={LIMITS.line} placeholder="Dana here. What's this about?" /></label>
        </fieldset>

        <fieldset>
          <legend>What you're selling</legend>
          <div className="builder-grid">
            <label>Product name <input value={form.productName} onChange={set('productName')} maxLength={LIMITS.short} required /></label>
            <label>One-line pitch <input value={form.productPitch} onChange={set('productPitch')} maxLength={LIMITS.line} required /></label>
          </div>
          <label>Key facts, one per line (up to {LIMITS.facts}) <textarea rows="3" value={form.facts} onChange={set('facts')} placeholder={'$40 per user per month\n30-day free pilot'} /></label>
        </fieldset>

        <fieldset>
          <legend>Hidden problems (revealed only by good questions)</legend>
          <p className="muted small">Keywords are words a good question would use, separated by commas. Avoid next-step words like demo, book or schedule.</p>
          {form.pains.map((p, i) => (
            <div className="builder-row" key={i}>
              <label>Problem {i + 1} <input value={p.text} onChange={setRow('pains', i, 'text')} maxLength={LIMITS.long} placeholder={i === 0 ? 'Patients get double-booked every week.' : 'Optional'} /></label>
              <label>Keywords that reveal it <input value={p.keywords} onChange={setRow('pains', i, 'keywords')} placeholder={i === 0 ? 'appointment, calendar, front desk' : ''} /></label>
            </div>
          ))}
        </fieldset>

        <fieldset>
          <legend>Objections</legend>
          {form.objections.map((o, i) => (
            <div className="builder-row builder-row--3" key={i}>
              <label>Objection {i + 1} <input value={o.text} onChange={setRow('objections', i, 'text')} maxLength={LIMITS.long} placeholder={i === 0 ? 'We already have a tool for this.' : 'Optional'} /></label>
              <label>Keywords that answer it <input value={o.resolvers} onChange={setRow('objections', i, 'resolvers')} placeholder={i === 0 ? 'migrate, import, pilot' : ''} /></label>
              <label>Reply when answered <input value={o.satisfied} onChange={setRow('objections', i, 'satisfied')} maxLength={LIMITS.long} placeholder={i === 0 ? 'If you handle the migration, fine.' : ''} /></label>
            </div>
          ))}
          <label>What they say when they agree to a next step <input value={form.accept} onChange={set('accept')} maxLength={LIMITS.long} placeholder="Send me a proposal and let's meet Thursday." /></label>
        </fieldset>

        {errors.length > 0 && <div className="kb-callout kb-callout--bad" role="alert"><ul>{errors.map((e) => <li key={e}>{e}</li>)}</ul></div>}
        <div className="row builder-actions">
          {persona && <button type="button" className="kb-btn kb-btn--ghost builder-delete" onClick={() => onDelete(persona.id)}>Delete buyer</button>}
          <button type="button" className="kb-btn kb-btn--secondary" onClick={onClose}>Cancel</button>
          <button type="submit" className="kb-btn kb-btn--primary">Save buyer</button>
        </div>
      </form>
    </div>
  )
}
