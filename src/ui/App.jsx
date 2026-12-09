import { useEffect, useState } from 'react'
import { PERSONAS, getPersona } from '../core/personas.js'
import { newSession, repTurn } from '../core/session.js'
import { scoreWithJudge } from '../core/judge.js'
import { SCRIPTS } from '../../eval/scripts.js'
import { loadSettings, saveSettings, loadHistory, saveCall } from './storage.js'
import Home from './Home.jsx'
import Call from './Call.jsx'
import Scorecard from './Scorecard.jsx'
import Settings from './Settings.jsx'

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

  useEffect(() => {
    const q = new URLSearchParams(location.search)
    const demo = q.get('demo'), callId = q.get('call')
    if (callId && PERSONAS.some((p) => p.id === callId)) setView({ name: 'call', persona: getPersona(callId) })
    if (demo) sampleCall(PERSONAS.some((p) => p.id === demo) ? demo : 'cfo').then((call) => setView({ name: 'score', call }))
  }, [])

  const updateSettings = (s) => { setSettings(s); saveSettings(s) }
  const finish = (call) => { if (!call.sample) { saveCall(call); setHistory(loadHistory()) } setView({ name: 'score', call }) }

  return (
    <div className="app">
      <header>
        <button className="brand" onClick={() => setView({ name: 'home' })}>🎙️ PitchPerfect</button>
        <span className="tag">voice AI sales coach</span>
        <span className="spacer" />
        <span className="provider-pill" title="LLM provider">{settings.provider === 'offline' ? 'Offline mode' : `${settings.provider}${settings.model ? ` · ${settings.model}` : ''}`}</span>
        <button className="ghost" onClick={() => setShowSettings(true)}>Settings</button>
      </header>
      <main>
        {view.name === 'home' && <Home history={history} onStart={(persona) => setView({ name: 'call', persona })} onOpen={(call) => setView({ name: 'score', call })} onSample={async (id) => setView({ name: 'score', call: await sampleCall(id) })} />}
        {view.name === 'call' && <Call persona={view.persona} settings={settings} onFinish={finish} onCancel={() => setView({ name: 'home' })} />}
        {view.name === 'score' && <Scorecard call={view.call} onHome={() => setView({ name: 'home' })} onRetry={() => setView({ name: 'call', persona: getPersona(view.call.personaId) })} />}
      </main>
      {showSettings && <Settings settings={settings} onChange={updateSettings} onClose={() => setShowSettings(false)} />}
      <footer>Runs in your browser; API keys never leave it except to call the provider you choose. Practice tool: AI feedback can be wrong. <a href="https://github.com/kevinbenii/pitchperfect/blob/main/LEGAL.md">Privacy &amp; terms</a> · <a href="https://github.com/kevinbenii/pitchperfect">GitHub</a></footer>
    </div>
  )
}
