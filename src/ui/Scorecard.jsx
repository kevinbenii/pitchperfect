import { useState } from 'react'
import { RUBRIC, coachingTips } from '../core/rubric.js'
import { getPersona } from '../core/personas.js'
import { download, saveHandScore, loadHandScores } from './storage.js'

const grade = (s) => (s >= 85 ? 'A' : s >= 70 ? 'B' : s >= 55 ? 'C' : s >= 40 ? 'D' : 'F')

export default function Scorecard({ call, onHome, onRetry }) {
  const p = getPersona(call.personaId)
  const { score } = call
  const a = score.analytics
  const tips = coachingTips(score.scores).map((t) => ({ ...t, tip: score.tips?.[t.id] || t.tip }))
  const [hand, setHand] = useState(() => loadHandScores().find((c) => c.id === call.id)?.labels ?? {})
  const [saved, setSaved] = useState(false)
  const handDone = RUBRIC.every((d) => hand[d.id])

  return (
    <div className="score">
      <section className="score-top">
        <div className={`big grade-${grade(score.overall)}`}>
          <div className="num">{score.overall}</div>
          <div className="of">/100 · {grade(score.overall)}</div>
        </div>
        <div>
          <h2>Call with {p.name} <span className="muted">({p.title}, {p.product.name})</span></h2>
          <div className={`outcome ${call.outcome ?? 'open'}`}>{call.outcome === 'won' ? '✅ Next step booked' : call.outcome === 'lost' ? '❌ Buyer hung up' : '… No next step yet'}</div>
          <div className="muted small">Scored by {score.method === 'heuristic' ? 'the built-in heuristic rubric (offline)' : `LLM judge (${score.method.slice(4)})`}{score.judgeError ? ` · LLM judge failed (${score.judgeError}), heuristic used` : ''}{call.sample ? ' · sample call played by a scripted rep' : ''}</div>
          <div className="row">
            <button onClick={onRetry}>Try again</button>
            <button className="ghost" onClick={() => download(`${call.id}.json`, call)}>Download transcript</button>
            <button className="ghost" onClick={onHome}>Home</button>
          </div>
        </div>
      </section>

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
        <div className="card">
          <h3>Hand-score this call</h3>
          <p className="muted small">Scoring calls yourself builds the validation set for the AI judge. Score before you read the numbers above if you can.</p>
          {RUBRIC.map((d) => (
            <div key={d.id} className="hand-row">
              <span>{d.label}</span>
              {[1, 2, 3, 4, 5].map((n) => <button key={n} className={`pill ${hand[d.id] === n ? 'on' : ''}`} onClick={() => { setHand({ ...hand, [d.id]: n }); setSaved(false) }}>{n}</button>)}
            </div>
          ))}
          <div className="row">
            <button disabled={!handDone} onClick={() => { saveHandScore({ id: call.id, personaId: call.personaId, source: 'hand', labels: hand, turns: call.turns }); setSaved(true) }}>{saved ? 'Saved ✓' : 'Save score'}</button>
            <button className="ghost" onClick={() => download('hand_scored_calls.json', loadHandScores())}>Export all ({loadHandScores().length})</button>
          </div>
        </div>
      </section>
    </div>
  )
}

const Tile = ({ label, v, sub }) => <div className="tile"><div className="muted small">{label}</div><div className="v">{v}</div>{sub && <div className="muted small">{sub}</div>}</div>
