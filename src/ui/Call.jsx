import { useEffect, useRef, useState } from 'react'
import { newSession, repTurn } from '../core/session.js'
import { scoreWithJudge } from '../core/judge.js'
import { analyze } from '../core/analytics.js'
import { liveTip } from '../core/liveTip.js'
import { transcribe } from '../core/providers.js'
import { usePushToTalk, speak, stopSpeaking, browserSttSupported } from './speech.js'

export default function Call({ persona, settings, onFinish, onCancel }) {
  const [session, setSession] = useState(() => newSession(persona, settings))
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [scoring, setScoring] = useState(false)
  const t0 = useRef(performance.now())
  const bottom = useRef(null)
  const sttMode = settings.stt === 'whisper' && settings.apiKey ? 'whisper' : settings.stt === 'typing' || !browserSttSupported ? 'typing' : 'browser'

  const send = async (text, { typed, durationMs } = {}) => {
    if (!text.trim() || busy || session.ended) return
    setBusy(true); setError('')
    const endMs = Math.round(performance.now() - t0.current)
    const turn = { text: text.trim(), typed: !!typed, startMs: durationMs ? endMs - Math.round(durationMs) : endMs, endMs }
    try {
      const next = await repTurn(session, persona, settings, turn)
      setSession(next)
      if (settings.tts) speak(next.turns.at(-1).text, persona.voice)
    } catch (e) {
      setError(`${e.message}. Switch to Offline mode in Settings to keep practicing for free.`)
    } finally { setBusy(false) }
  }

  const ptt = usePushToTalk({ mode: sttMode, onFinal: (t, ms) => send(t, { durationMs: ms }), transcribeBlob: (b) => transcribe(settings, b) })

  useEffect(() => { if (settings.tts) speak(persona.opener, persona.voice); return stopSpeaking }, [])
  // Scroll only the transcript pane, never the whole page (keeps the header and brief in view on phones)
  useEffect(() => { const box = bottom.current?.parentElement; if (box) box.scrollTo({ top: box.scrollHeight, behavior: 'smooth' }) }, [session.turns.length, ptt.interim])
  useEffect(() => {
    if (sttMode === 'typing') return
    const down = (e) => { if (e.code === 'Space' && e.target.tagName !== 'INPUT' && !e.repeat) { e.preventDefault(); ptt.start() } }
    const up = (e) => { if (e.code === 'Space' && e.target.tagName !== 'INPUT') { e.preventDefault(); ptt.stop() } }
    window.addEventListener('keydown', down); window.addEventListener('keyup', up)
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up) }
  })

  const hangUp = async () => {
    stopSpeaking(); setScoring(true)
    const score = await scoreWithJudge(settings.llmJudge ? settings : null, session, persona)
    onFinish({ id: `call-${Date.now()}`, personaId: persona.id, personaName: persona.name, createdAt: new Date().toISOString(), provider: settings.provider, outcome: session.outcome, turns: session.turns, score })
  }

  const a = analyze(session)
  // No tips while building the blind validation set: those calls should show the rep's own skill.
  const tip = settings.liveTips && !settings.blindFirst && !busy ? liveTip(session) : null
  const st = session.buyerState
  const offline = settings.provider === 'offline'

  return (
    <div className="call kb-container kb-container--wide">
      <aside className="brief">
        <h3>Call brief</h3>
        <p><b>{persona.name}</b>, {persona.title}<br /><span className="muted">{persona.company}</span></p>
        <p className="muted">{persona.style}</p>
        <h4>You're selling {persona.product.name}</h4>
        <p>{persona.product.pitch}</p>
        <ul>{persona.product.facts.map((f) => <li key={f}>{f}</li>)}</ul>
        <h4>Goal</h4>
        <p>Uncover their problems, handle objections, and book a specific next step.</p>
      </aside>
      <section className="convo">
        <div className="convo-head"><div className="avatar sm" aria-hidden="true">{persona.name.split(' ').map((x) => x[0]).join('')}</div><div><b>{persona.name}</b><div className="muted small">{persona.title} · {session.ended ? 'call ended' : 'on the line'}</div></div><span className={`live-dot ${session.ended ? 'off' : ''}`} aria-hidden="true" /></div>
        <div className="turns" aria-live="polite">
          {session.turns.map((t, i) => (
            <div key={i} className={`bubble ${t.speaker}`}>
              <div className="who">{t.speaker === 'rep' ? 'You' : persona.name}</div>
              {t.text}
            </div>
          ))}
          {ptt.interim && <div className="bubble rep interim"><div className="who">You (listening…)</div>{ptt.interim}</div>}
          {busy && <div className="bubble buyer typing" aria-label={`${persona.name} is replying`}><div className="who">{persona.name}</div><span className="dots"><i /><i /><i /></span></div>}
          {session.ended && <div className={`ended ${session.outcome}`}>{session.outcome === 'won' ? '✅ The buyer agreed to a next step.' : '❌ The buyer ended the call.'} Hang up to see your score.</div>}
          <div ref={bottom} />
        </div>
        {error && <div className="kb-callout kb-callout--bad call-error" role="alert">{error}</div>}
        <div className="pp-tip" role="status">{tip && <p><b>Tip:</b> {tip.text}</p>}</div>
        <div className="controls">
          {sttMode !== 'typing' && (
            <button className={`mic ${ptt.listening ? 'on' : ''}`} disabled={busy || session.ended}
              onMouseDown={ptt.start} onMouseUp={ptt.stop} onMouseLeave={() => ptt.listening && ptt.stop()}
              onTouchStart={(e) => { e.preventDefault(); ptt.start() }} onTouchEnd={(e) => { e.preventDefault(); ptt.stop() }}>
              {ptt.listening ? '● Listening… release to send' : '🎙️ Hold to talk (or hold Space)'}
            </button>
          )}
          <form onSubmit={(e) => { e.preventDefault(); send(draft, { typed: true }); setDraft('') }}>
            <input className="kb-input" aria-label="Your reply" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={sttMode === 'typing' ? 'Type what you would say…' : '…or type instead'} disabled={busy || session.ended} />
            <button className="kb-btn kb-btn--primary" type="submit" disabled={busy || session.ended || !draft.trim()}>Send</button>
          </form>
          <div className="row">
            <button className="kb-btn hangup" onClick={hangUp} disabled={scoring || session.turns.length < 3}>{scoring ? <><span className="kb-spinner" /> Scoring…</> : 'Hang up & score'}</button>
            <button className="kb-btn kb-btn--ghost" onClick={() => { stopSpeaking(); onCancel() }}>Cancel</button>
          </div>
        </div>
      </section>
      <aside className="live">
        <h3>Live stats</h3>
        <Stat label="Your talk share" value={`${Math.round(100 * a.talkRatio)}%`} hint="aim for under 50%" warn={a.talkRatio > 0.6} />
        <Stat label="Questions asked" value={`${a.questions} (${a.openQuestions} open)`} />
        <Stat label="Filler words / 100" value={a.fillerPer100.toFixed(1)} warn={a.fillerPer100 > 4} />
        <Stat label="Longest turn" value={`${a.longestMonologue} words`} warn={a.longestMonologue > 80} />
        {a.wpm && <Stat label="Speaking pace" value={`${a.wpm} wpm`} hint="140-160 is typical" />}
        {offline && st && <>
          <h4>Buyer state</h4>
          <Stat label="Problems uncovered" value={`${st.revealed.length} / ${persona.pains.length}`} />
          <Stat label="Objections handled" value={`${st.resolved.length} / ${st.raised.length} raised`} />
          <div className="patience" title="Buyer patience">{'●'.repeat(Math.max(0, st.patience))}{'○'.repeat(5 - Math.max(0, st.patience))} patience</div>
        </>}
      </aside>
    </div>
  )
}

const Stat = ({ label, value, hint, warn }) => (
  <div className={`stat ${warn ? 'warn' : ''}`}><div className="muted">{label}</div><div className="v">{value}</div>{hint && <div className="hint">{hint}</div>}</div>
)
