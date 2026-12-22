import { useState } from 'react'
import { RUBRIC, coachingTips } from '../core/rubric.js'
import { getPersona } from '../core/personas.js'
import { download, saveHandScore, loadHandScores } from './storage.js'
import { scorecardPrintTitle, scorecardSummaryText, changeSinceLast } from '../core/progress.js'

const grade = (s) => (s >= 85 ? 'A' : s >= 70 ? 'B' : s >= 55 ? 'C' : s >= 40 ? 'D' : 'F')

export default function Scorecard({ call, history, onHome, onRetry }) {
  const p = getPersona(call.personaId)
  const { score } = call
  const a = score.analytics
  const tips = coachingTips(score.scores).map((t) => ({ ...t, tip: score.tips?.[t.id] || t.tip }))
  const [hand, setHand] = useState(() => loadHandScores().find((c) => c.id === call.id)?.labels ?? {})
  const [saved, setSaved] = useState(false)
  const handDone = RUBRIC.every((d) => hand[d.id])
  const since = changeSinceLast(call, history)
  const [copyState, setCopyState] = useState('') // '' | 'copied' | 'manual'
  const summary = scorecardSummaryText(call, call.personaName ?? p.name, RUBRIC, tips)

  // Copies a short text summary (no transcript). If the clipboard is blocked, show the text to copy by hand.
  const copySummary = async () => {
    try {
      await navigator.clipboard.writeText(summary)
      setCopyState('copied')
    } catch {
      setCopyState('manual')
    }
  }

  // The print stylesheet shows only the scorecard; the title becomes the PDF file name.
  const printScorecard = () => {
    const before = document.title
    const restore = () => { document.title = before; window.removeEventListener('afterprint', restore) }
    window.addEventListener('afterprint', restore)
    document.title = scorecardPrintTitle(call, call.personaName ?? p.name)
    window.print()
  }

  return (
    <div className="score kb-container">
      <section className="score-top">
        <ScoreRing value={score.overall} letter={grade(score.overall)} />
        <div className="score-meta">
          <span className="kb-eyebrow">Scorecard</span>
          <h1 className="score-title">Call with {p.name}</h1>
          <div className="muted">{p.title} · selling {p.product.name}</div>
          <div className="score-badges">
            {call.outcome === 'won' ? <span className="kb-pill kb-pill--good">✓ Next step booked</span> : call.outcome === 'lost' ? <span className="kb-pill kb-pill--bad">Buyer hung up</span> : <span className="kb-pill kb-pill--neutral">No next step yet</span>}
            {call.sample && <span className="kb-pill">Sample call</span>}
          </div>
          <div className="print-only muted small">PitchPerfect practice call{call.createdAt && Number.isFinite(Date.parse(call.createdAt)) ? ` · ${new Date(call.createdAt).toLocaleString()}` : ''}</div>
          <div className="muted small">Scored by {score.method === 'heuristic' ? 'the built-in heuristic rubric (offline)' : `LLM judge (${score.method.slice(4)})`}{score.judgeError ? ` · LLM judge failed (${score.judgeError}), heuristic used` : ''}{call.sample ? ' · sample call played by a scripted rep' : ''}</div>
          <div className="row">
            <button className="kb-btn kb-btn--primary" onClick={onRetry}>Try again</button>
            <button className="kb-btn kb-btn--secondary" onClick={() => download(`${call.id}.json`, call)}>Download transcript</button>
            <button type="button" className="kb-btn kb-btn--secondary" onClick={printScorecard}>Print or save (PDF)</button>
            <button type="button" className="kb-btn kb-btn--secondary no-print" onClick={copySummary}>{copyState === 'copied' ? 'Summary copied' : 'Copy summary'}</button>
            <button className="kb-btn kb-btn--ghost" onClick={onHome}>All buyers</button>
          </div>
          <span className="kb-sr" role="status">{copyState === 'copied' ? 'Scorecard summary copied to clipboard' : ''}</span>
          {copyState === 'manual' && (
            <label className="kb-field no-print">Copy this summary (scores and tips only, no transcript)
              <textarea className="kb-textarea" readOnly rows={8} value={summary} onFocus={(e) => e.target.select()} />
            </label>
          )}
        </div>
      </section>

      {since && <SinceLast since={since} />}

      <section className="dims">
        {RUBRIC.map((d) => (
          <div key={d.id} className="dim">
            <div className="dim-head"><b>{d.label}</b><span className="muted">weight {Math.round(d.weight * 100)}%</span><span className="dim-score">{score.scores[d.id]}/5</span></div>
            <div className="bar"><div style={{ width: `${score.scores[d.id] * 20}%` }} className={`s${score.scores[d.id]}`} /></div>
            <div className="muted small">{score.evidence[d.id]}</div>
          </div>
        ))}
      </section>

      <section className="grid2">
        <div className="card">
          <h3>Fix these next</h3>
          {tips.length ? <ol>{tips.map((t) => <li key={t.id}><b>{t.label} ({t.score}/5).</b> {t.tip}</li>)}</ol> : <p>Nothing major. Try the hard persona.</p>}
        </div>
        <div className="card analytics">
          <h3>Talk analytics</h3>
          <Tile label="Talk share" v={`${Math.round(100 * a.talkRatio)}%`} />
          <Tile label="Questions" v={`${a.questions}`} sub={`${a.openQuestions} open / ${a.closedQuestions} closed`} />
          <Tile label="Fillers / 100 words" v={a.fillerPer100.toFixed(1)} />
          <Tile label="Longest turn" v={`${a.longestMonologue}`} sub="words" />
          <Tile label="Pace" v={a.wpm ? `${a.wpm}` : 'n/a'} sub={a.wpm ? 'words / min' : 'typed turns'} />
          <Tile label="Turns" v={`${a.repTurns}`} sub={`${a.repWords} words from you`} />
        </div>
      </section>

      <section className="grid2">
        <div className="card transcript">
          <h3>Transcript</h3>
          {call.turns.map((t, i) => <p key={i}><b>{t.speaker === 'rep' ? 'You' : p.name.split(' ')[0]}:</b> {t.text}</p>)}
        </div>
        <div className="card no-print">
          <h3>Hand-score this call</h3>
          <p className="muted small">Scoring calls yourself builds the validation set for the AI judge. Score before you read the numbers above if you can.</p>
          {RUBRIC.map((d) => (
            <div key={d.id} className="hand-row">
              <span>{d.label}</span>
              {[1, 2, 3, 4, 5].map((n) => <button key={n} className={`pill ${hand[d.id] === n ? 'on' : ''}`} aria-pressed={hand[d.id] === n} aria-label={`${d.label} ${n}`} onClick={() => { setHand({ ...hand, [d.id]: n }); setSaved(false) }}>{n}</button>)}
            </div>
          ))}
          <div className="row">
            <button className="kb-btn kb-btn--primary" disabled={!handDone} onClick={() => { saveHandScore({ id: call.id, personaId: call.personaId, source: 'hand', labels: hand, turns: call.turns }); setSaved(true) }}>{saved ? 'Saved ✓' : 'Save score'}</button>
            <button className="kb-btn kb-btn--secondary" onClick={() => download('hand_scored_calls.json', loadHandScores())}>Export all ({loadHandScores().length})</button>
          </div>
        </div>
      </section>
    </div>
  )
}

const signed = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0')
const tone = (n) => (n > 0 ? 'kb-pill--good' : n < 0 ? 'kb-pill--bad' : 'kb-pill--neutral')

function SinceLast({ since }) {
  return (
    <section className="card since" aria-labelledby="since-title">
      <h3 id="since-title">Since your last call with this buyer</h3>
      <p>
        Overall {since.before} → <b>{since.after}</b> <span className={`kb-pill ${tone(since.change)}`}>{signed(since.change)}</span>
        <span className="muted small"> compared with {new Date(since.date).toLocaleDateString()}</span>
      </p>
      <ul>
        {since.dims.map((d) => <li key={d.id}>{d.label} <span className="muted">{d.before} → {d.after}</span> <span className={`kb-pill ${tone(d.change)}`}>{signed(d.change)}</span></li>)}
      </ul>
    </section>
  )
}

const Tile = ({ label, v, sub }) => <div className="tile"><div className="muted small">{label}</div><div className="v">{v}</div>{sub && <div className="muted small">{sub}</div>}</div>

function ScoreRing({ value, letter }) {
  const r = 52, c = 2 * Math.PI * r
  const tone = value >= 70 ? 'good' : value >= 55 ? 'mid' : 'low'
  return (
    <div className={`ring ring--${tone}`} role="img" aria-label={`Overall score ${value} out of 100, grade ${letter}`}>
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="60" cy="60" r={r} className="ring__track" />
        <circle cx="60" cy="60" r={r} className="ring__value" strokeDasharray={`${(value / 100) * c} ${c}`} transform="rotate(-90 60 60)" />
      </svg>
      <div className="ring__label"><b>{value}</b><span>/100 · {letter}</span></div>
    </div>
  )
}
