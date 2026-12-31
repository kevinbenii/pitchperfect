import { useEffect } from 'react'
import { PROVIDERS } from '../core/providers.js'
import { browserSttSupported } from './speech.js'

export default function Settings({ settings, onChange, onClose }) {
  useEffect(() => {
    const esc = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onClose])
  const set = (k, v) => onChange({ ...settings, [k]: v })
  const prov = PROVIDERS[settings.provider]
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="settings-title" onClick={(e) => e.stopPropagation()}>
        <h2 id="settings-title">Settings</h2>
        <label>Buyer + judge model
          <select value={settings.provider} onChange={(e) => onChange({ ...settings, provider: e.target.value, model: '', baseUrl: '' })}>
            {Object.entries(PROVIDERS).map(([id, p]) => <option key={id} value={id}>{p.label}</option>)}
          </select>
        </label>
        {settings.provider !== 'offline' && <>
          {prov.needsKey && <>
            <label>API key <input type="password" autoComplete="off" spellCheck={false} value={settings.apiKey} onChange={(e) => set('apiKey', e.target.value.trim())} placeholder="kept in this browser tab only" /></label>
            <label className="check"><input type="checkbox" checked={settings.rememberKey} onChange={(e) => set('rememberKey', e.target.checked)} /> Remember the key on this device (skip on shared computers)</label>
            {settings.apiKey && <div className="row"><button className="kb-btn kb-btn--secondary kb-btn--sm" onClick={() => onChange({ ...settings, apiKey: '', rememberKey: false })}>Forget key</button></div>}
            <p className="muted small">Your key goes only to {prov.label.split(' (')[0]}. Use a key with a spending limit, and never a key that belongs to your employer.</p>
          </>}
          <label>Model <input value={settings.model} onChange={(e) => set('model', e.target.value)} placeholder={prov.model} /></label>
          <label>Base URL <input inputMode="url" spellCheck={false} value={settings.baseUrl} onChange={(e) => set('baseUrl', e.target.value)} placeholder={prov.baseUrl} /></label>
          <label className="check"><input type="checkbox" checked={settings.llmJudge} onChange={(e) => set('llmJudge', e.target.checked)} /> Use the LLM as the judge too (falls back to the heuristic if it fails)</label>
        </>}
        {settings.provider === 'offline' && <p className="muted small">Offline mode uses a rule-based buyer and the heuristic scorer. It costs nothing and needs no key. Pick Groq or Gemini (both have free tiers) for a more natural buyer.</p>}
        <label>Speech-to-text
          <select value={settings.stt} onChange={(e) => set('stt', e.target.value)}>
            <option value="browser">Browser (free{browserSttSupported ? '' : ', not supported here'})</option>
            <option value="whisper">Whisper via provider (needs key)</option>
            <option value="typing">Typing only</option>
          </select>
        </label>
        <label className="check"><input type="checkbox" checked={settings.tts} onChange={(e) => set('tts', e.target.checked)} /> Speak the buyer's replies out loud</label>
        <label className="check"><input type="checkbox" checked={settings.blindFirst} onChange={(e) => set('blindFirst', e.target.checked)} /> Score my calls myself first (hides the coach's scores until I do)</label>
        <label className="check"><input type="checkbox" checked={settings.liveTips} onChange={(e) => set('liveTips', e.target.checked)} /> Show a tip during the call (off while you score calls yourself first)</label>
        <div className="row"><button className="kb-btn kb-btn--primary" onClick={onClose}>Done</button></div>
      </div>
    </div>
  )
}
