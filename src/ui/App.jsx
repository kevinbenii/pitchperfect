import { useEffect, useState } from 'react'
import { PERSONAS, getPersona, setCustomPersonas } from '../core/personas.js'
import { newSession, repTurn } from '../core/session.js'
import { scoreWithJudge } from '../core/judge.js'
import { SCRIPTS } from '../../eval/scripts.js'
import { loadSettings, saveSettings, loadHistory, saveCall, loadCustomPersonas, saveCustomPersonas, download, deleteCall, clearHistory, markRevealed, loadBackup, restoreBackup } from './storage.js'
import { LIMITS, PERSONA_FILE, personaToFile, personaFromFile } from '../core/customPersona.js'
import { BACKUP, readBackup, restoreMessage } from '../core/backup.js'
import Home from './Home.jsx'
import Call from './Call.jsx'
import Scorecard from './Scorecard.jsx'
import Settings from './Settings.jsx'
import PersonaBuilder from './PersonaBuilder.jsx'
import { KbHeader, KbFooter } from './kb/KbChrome.jsx'

// Plays a scripted strong rep against the offline buyer: used for the "sample scorecard" button.
export async function sampleCall(personaId = 'cfo') {
  const persona = getPersona(personaId)
  let s = newSession(persona)
  let t = 0
  for (const text of SCRIPTS[personaId].strong) {
    if (s.ended) break
    const words = text.split(/\s+/).length
    t += 2500
    const startMs = t, endMs = t + Math.round((words / 150) * 60000)
    s = await repTurn(s, persona, { provider: 'offline' }, { text, startMs, endMs })
    t = endMs
  }
  const score = await scoreWithJudge(null, s, persona)
  return { id: `sample-${personaId}`, personaId, createdAt: new Date().toISOString(), provider: 'offline', outcome: s.outcome, turns: s.turns, score, sample: true }
}

export default function App() {
  const [view, setView] = useState({ name: 'home' })
  const [settings, setSettings] = useState(loadSettings)
  const [showSettings, setShowSettings] = useState(false)
  const [history, setHistory] = useState(loadHistory)
  const [customs, setCustoms] = useState(() => { const l = loadCustomPersonas(); setCustomPersonas(l); return l })
  const [builder, setBuilder] = useState(null) // null | { persona?: existing custom persona }

  const updateCustoms = (list) => { setCustomPersonas(list); saveCustomPersonas(list); setCustoms(list) }
  const savePersona = (p) => { updateCustoms(customs.some((x) => x.id === p.id) ? customs.map((x) => (x.id === p.id ? p : x)) : [...customs, p]); setBuilder(null) }
  const [importMsg, setImportMsg] = useState('')
  const exportPersona = (p) => download(`pitchperfect-buyer-${p.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'custom'}.json`, personaToFile(p))
  const importPersona = async (file) => {
    if (!file) return
    if (file.size > PERSONA_FILE.maxBytes) { setImportMsg('That file is too large to be a PitchPerfect buyer.'); return }
    if (customs.length >= LIMITS.saved) { setImportMsg(`You can save up to ${LIMITS.saved} custom buyers. Delete one first.`); return }
    const { persona, errors } = personaFromFile(await file.text())
    if (!persona) { setImportMsg(errors[0]); return }
    updateCustoms([...customs, persona])
    setImportMsg(`Imported ${persona.name}.`)
  }
  const [backupMsg, setBackupMsg] = useState('')
  const saveBackup = () => { download(`pitchperfect-backup-${new Date().toISOString().slice(0, 10)}.json`, loadBackup()); setBackupMsg('Backup saved. Keep the file private: it holds your transcripts.') }
  const restore = async (file) => {
    if (!file) return
    if (file.size > BACKUP.maxBytes) { setBackupMsg('The file is too large to be a PitchPerfect backup.'); return }
    const { data, error } = readBackup(await file.text())
    if (error) { setBackupMsg(error); return }
    try {
      const r = restoreBackup(data)
      setCustomPersonas(r.personas)
      setCustoms(r.personas)
      setHistory(r.history)
      setBackupMsg(restoreMessage(r))
    } catch { setBackupMsg('This browser has no room for that backup. Nothing was changed.') }
  }
  const deletePersona = (id) => { updateCustoms(customs.filter((x) => x.id !== id)); setBuilder(null) }

  useEffect(() => {
    const q = new URLSearchParams(location.search)
    const demo = q.get('demo'), callId = q.get('call')
    if (callId && PERSONAS.some((p) => p.id === callId)) setView({ name: 'call', persona: getPersona(callId) })
    if (demo) sampleCall(PERSONAS.some((p) => p.id === demo) ? demo : 'cfo').then((call) => setView({ name: 'score', call }))
  }, [])

  // A new screen starts at the top, even when it was opened from far down the page.
  useEffect(() => { window.scrollTo(0, 0) }, [view])

  const updateSettings = (s) => { setSettings(s); saveSettings(s) }
  const finish = (call) => { if (!call.sample) { saveCall(call); setHistory(loadHistory()) } setView({ name: 'score', call }) }

  const providerLabel = settings.provider === 'offline' ? 'Offline mode' : `${settings.provider}${settings.model ? ` · ${settings.model}` : ''}`

  return (
    <div className="kb kb-root app" data-kb-project="pitchperfect">
      <a className="kb-skip" href="#main">Skip to content</a>
      <KbHeader project="pitchperfect">
        <span className="kb-chip" title="LLM provider">{providerLabel}</span>
        <button onClick={() => setShowSettings(true)} aria-haspopup="dialog">
          <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M3 5h8M15 5h2M3 10h3M10 10h7M3 15h9M16 15h1" /><circle cx="13" cy="5" r="2" /><circle cx="8" cy="10" r="2" /><circle cx="14" cy="15" r="2" /></svg>
          <span className="kb-nav__label">Settings</span>
        </button>
      </KbHeader>
      <main id="main" className="pp-main">
        {view.name === 'home' && <Home history={history} blindFirst={settings.blindFirst} onDelete={(id) => setHistory(deleteCall(id))} onClearAll={() => setHistory(clearHistory())} customs={customs} onBuild={(persona) => setBuilder({ persona })} onExport={exportPersona} onImport={importPersona} importMsg={importMsg} onBackup={saveBackup} onRestore={restore} backupMsg={backupMsg} onStart={(persona) => setView({ name: 'call', persona })} onOpen={(call) => setView({ name: 'score', call })} onSample={async (id) => setView({ name: 'score', call: await sampleCall(id) })} />}
        {view.name === 'call' && <Call persona={view.persona} settings={settings} onFinish={finish} onCancel={() => setView({ name: 'home' })} />}
        {view.name === 'score' && <Scorecard key={view.call.id} call={view.call} history={history} blindFirst={settings.blindFirst} onReveal={(id) => setHistory(markRevealed(id))} onHome={() => setView({ name: 'home' })} onRetry={() => setView({ name: 'call', persona: getPersona(view.call.personaId) })} />}
      </main>
      {builder && <PersonaBuilder persona={builder.persona} settings={settings} onSave={savePersona} onDelete={deletePersona} onClose={() => setBuilder(null)} />}
      {showSettings && <Settings settings={settings} onChange={updateSettings} onClose={() => setShowSettings(false)} />}
      <KbFooter project="pitchperfect" legalHref="https://github.com/kevinbenii/pitchperfect/blob/main/LEGAL.md"
        note="Runs in your browser; API keys never leave it except to call the provider you choose. Practice tool: AI feedback can be wrong." />
    </div>
  )
}
