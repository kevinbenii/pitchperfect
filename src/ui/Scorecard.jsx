import { useState } from 'react'
import { RUBRIC, coachingTips, objectionReview, nextStepReview, valueReview, listeningReview } from '../core/rubric.js'
import { questionReview, fillerReview } from '../core/analytics.js'
import { getPersona } from '../core/personas.js'
import { download, saveHandScore, loadHandScores } from './storage.js'
import { scorecardPrintTitle, scorecardSummaryText, changeSinceLast } from '../core/progress.js'
import { isComplete, needsBlindScore, compareScores } from '../core/handScore.js'

const grade = (s) => (s >= 85 ? 'A' : s >= 70 ? 'B' : s >= 55 ? 'C' : s >= 40 ? 'D' : 'F')

export default function Scorecard({ call, history, blindFirst = false, onReveal = () => {}, onHome, onRetry }) {
  const p = getPersona(call.personaId)
  const { score } = call
  const a = score.analytics
  const tips = coachingTips(score.scores).map((t) => ({ ...t, tip: score.tips?.[t.id] || t.tip }))
  const [hand, setHand] = useState(() => loadHandScores().find((c) => c.id === call.id)?.labels ?? {})
  const [saved, setSaved] = useState(false)
  const [hidden, setHidden] = useState(() => needsBlindScore(call, blindFirst, loadHandScores()))
  const handDone = isComplete(hand)
  const savedLabels = loadHandScores().find((c) => c.id === call.id)
  const versus = savedLabels && compareScores(savedLabels.labels, score)
  // Re-scoring after the reveal is no longer blind, so the flag is only set while scores are hidden.
  const saveHand = () => { saveHandScore({ id: call.id, personaId: call.personaId, source: 'hand', blind: hidden, labels: hand, turns: call.turns }); setSaved(true) }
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

  if (hidden) {
    return (
      <BlindScore call={call} buyer={call.personaName ?? p.name} hand={hand} done={handDone}
        onPick={(id, n) => setHand({ ...hand, [id]: n })}
        onSave={() => { saveHand(); setHidden(false); window.scrollTo(0, 0) }}
        onSkip={() => { onReveal(call.id); setHidden(false); window.scrollTo(0, 0) }} onHome={onHome} />
    )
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

      {versus && <Versus versus={versus} blind={savedLabels.blind === true} />}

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

      <Questions items={questionReview(call.turns)} />

      <Listening items={listeningReview(call.turns)} />

      <ValueClaims items={valueReview(call.turns)} />

      <Objections items={objectionReview(call.turns)} />

      <NextSteps items={nextStepReview(call.turns)} />

      <Fillers review={fillerReview(call.turns)} />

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
            <button className="kb-btn kb-btn--primary" disabled={!handDone} onClick={saveHand}>{saved ? 'Saved ✓' : 'Save score'}</button>
            <button className="kb-btn kb-btn--secondary" onClick={() => download('hand_scored_calls.json', loadHandScores())}>Export all ({loadHandScores().length})</button>
          </div>
        </div>
      </section>
    </div>
  )
}

const signed = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0')
const tone = (n) => (n > 0 ? 'kb-pill--good' : n < 0 ? 'kb-pill--bad' : 'kb-pill--neutral')

function BlindScore({ call, buyer, hand, done, onPick, onSave, onSkip, onHome }) {
  return (
    <div className="score kb-container">
      <section className="blind-head">
        <span className="kb-eyebrow">Score it yourself first</span>
        <h1 className="score-title">Call with {buyer}</h1>
        <p className="muted">Read the transcript and rate each skill. The coach's scores appear when you save, next to yours.</p>
      </section>
      <section className="grid2">
        <div className="card transcript transcript--tall" tabIndex={0} role="region" aria-label="Transcript">
          <h2 className="blind-h">Transcript</h2>
          {call.turns.map((t, i) => <p key={i}><b>{t.speaker === 'rep' ? 'You' : buyer.split(' ')[0]}:</b> {t.text}</p>)}
        </div>
        <div className="card">
          <h2 className="blind-h">Your scores</h2>
          {RUBRIC.map((d) => (
            <fieldset key={d.id} className="blind-dim">
              <legend>{d.label}</legend>
              <div className="blind-dim__pills">
                {[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" className={`pill ${hand[d.id] === n ? 'on' : ''}`} aria-pressed={hand[d.id] === n} aria-label={`${d.label} ${n}`} onClick={() => onPick(d.id, n)}>{n}</button>)}
              </div>
              <ul className="muted small">{[1, 3, 5].map((n) => <li key={n}><b>{n}</b> {d.anchors[n]}</li>)}</ul>
            </fieldset>
          ))}
          <div className="row">
            <button type="button" className="kb-btn kb-btn--primary" disabled={!done} onClick={onSave}>Save and see the coach's scores</button>
            <button type="button" className="kb-btn kb-btn--ghost" onClick={onSkip}>Skip and show scores</button>
            <button type="button" className="kb-btn kb-btn--ghost" onClick={onHome}>Score it later</button>
          </div>
        </div>
      </section>
    </div>
  )
}

function Versus({ versus, blind }) {
  return (
    <section className="card since" aria-labelledby="versus-title">
      <h3 id="versus-title">Your scores and the coach's</h3>
      <p>You gave this call <b>{versus.you}</b>, the coach gave it <b>{versus.coach}</b>. <span className="muted small">{versus.withinOne} of {versus.dims.length} skills within one point{blind ? ', scored blind' : ''}.</span></p>
      <ul>
        {versus.dims.map((d) => <li key={d.id}>{d.label} <span className="muted">you {d.you}, coach {d.coach}</span></li>)}
      </ul>
    </section>
  )
}

function Questions({ items }) {
  return (
    <section className="card questions" aria-labelledby="questions-title">
      <h3 id="questions-title">Your questions</h3>
      {items.some((q) => !q.open) && <p className="muted small">Closed questions are fine for confirming a detail or booking the next step. Use open ones to learn.</p>}
      {items.length === 0 ? <p>You asked no questions on this call. Open with one, such as "How do you handle this today?"</p> : (
        <ul>
          {items.map((q, i) => (
            <li key={i}>
              <span className={`kb-pill ${q.open ? 'kb-pill--good' : 'kb-pill--neutral'}`}>{q.open ? 'Open' : 'Closed'}</span>
              <span>{q.text}{q.hint && <span className="muted small questions__hint">{q.hint}</span>}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function Listening({ items }) {
  if (!items.length) return null
  const built = (r) => r.picked.length > 0 || r.responded
  const fix = items.filter((r) => r.long || !built(r))
  return (
    <section className="card questions objections" aria-labelledby="listening-title">
      <h3 id="listening-title">Building on what you heard</h3>
      <p className="muted small">You picked up on what the buyer had just said in {items.filter(built).length} of {items.length} replies. This looks for the buyer's words, a reaction or a follow-up question, so check it against what you meant. It does not change your listening score.</p>
      {fix.length === 0 ? <p>Every reply built on the buyer's last point and stayed short. Keep doing that.</p> : (
        <ul>
          {fix.map((r, i) => (
            <li key={i}>
              <span><b>Buyer:</b> {r.buyer}</span>
              <span><b>You:</b> {r.reply}</span>
              <span className="objections__steps">
                <span className={`kb-pill ${built(r) ? 'kb-pill--good' : 'kb-pill--neutral'}`}>{r.picked.length ? `✓ Picked up: ${r.picked.slice(0, 3).join(', ')}` : r.responded ? '✓ Responded to their point' : 'Picked up their point: no'}</span>
                {r.long && <span className="kb-pill kb-pill--neutral">Long: {r.words} words</span>}
              </span>
              {!built(r) && <span className="muted small">Next time, repeat a few of their words before you move on ("You said...").</span>}
              {r.long && <span className="muted small">Make one point, then stop and ask a question.</span>}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

const VALUE_STEPS = [
  ['tied', "Buyer's words", 'start from something the buyer told you ("You said...")'],
  ['proof', 'Number or proof', 'add a number, a customer or a trial'],
]

function ValueClaims({ items }) {
  const both = items.filter((c) => c.tied && c.proof).length
  return (
    <section className="card questions objections" aria-labelledby="value-title">
      <h3 id="value-title">Making the case</h3>
      {items.length === 0 ? <p>Nothing you said used the buyer's own words or gave proof. Try "You said X. Customers like you see Y% less of it."</p> : (
        <>
          <p className="muted small">The strongest statements use the buyer's own words and back them with proof. {both} of {items.length} did both. These are picked out by keywords, so check them against what you meant.</p>
          <ul>
            {items.map((c, i) => {
              const missing = VALUE_STEPS.find(([key]) => !c[key])
              return (
                <li key={i}>
                  <span><b>You:</b> {c.text}</span>
                  <span className="objections__steps">
                    {VALUE_STEPS.map(([key, label]) => <span key={key} className={`kb-pill ${c[key] ? 'kb-pill--good' : 'kb-pill--neutral'}`}>{c[key] ? '✓ ' : ''}{label}{c[key] ? '' : ': no'}</span>)}
                  </span>
                  {missing && <span className="muted small">To make it stronger, {missing[2]}.</span>}
                </li>
              )
            })}
          </ul>
        </>
      )}
    </section>
  )
}

const OBJECTION_STEPS = [
  ['acknowledged', 'Acknowledged', 'show you heard it ("That\'s fair.")'],
  ['clarified', 'Asked back', 'ask what is behind it ("What would you need to see?")'],
  ['proof', 'Gave proof', 'back your answer with a number, a customer or a trial'],
]

function Objections({ items }) {
  if (!items.length) return null
  return (
    <section className="card questions objections" aria-labelledby="objections-title">
      <h3 id="objections-title">Objections and concerns</h3>
      <p className="muted small">A strong answer does three things: acknowledge it, ask a question back, then give proof. These moments are picked out by keywords, so a plain concern can show up here too.</p>
      <ul>
        {items.map((o, i) => {
          const missing = OBJECTION_STEPS.filter(([key]) => !o[key])
          return (
            <li key={i}>
              <span><b>Buyer:</b> {o.objection}</span>
              {o.reply === null ? <span className="muted">The call ended before you answered.</span> : (
                <>
                  <span><b>You:</b> {o.reply}</span>
                  <span className="objections__steps">
                    {OBJECTION_STEPS.map(([key, label]) => <span key={key} className={`kb-pill ${o[key] ? 'kb-pill--good' : 'kb-pill--neutral'}`}>{o[key] ? '✓ ' : ''}{label}{o[key] ? '' : ': no'}</span>)}
                  </span>
                  {missing.length > 0 && <span className="muted small">Next time, {missing.map(([, , how]) => how).join('; ')}.</span>}
                </>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function NextSteps({ items }) {
  return (
    <section className="card questions objections" aria-labelledby="next-steps-title">
      <h3 id="next-steps-title">Asking for the next step</h3>
      {items.length === 0 ? <p>You never asked for a next step. Before you hang up, propose one with a day and time, such as "Can we book 30 minutes Thursday at 2?"</p> : (
        <>
          <p className="muted small">A strong ask names a day or time and gets a clear yes. These moments are picked out by keywords, so check them against what you meant.</p>
          <ul>
            {items.map((s, i) => (
              <li key={i}>
                <span><b>You:</b> {s.ask}</span>
                {s.reply === null ? <span className="muted">The call ended before the buyer answered.</span> : <span><b>Buyer:</b> {s.reply}</span>}
                <span className="objections__steps">
                  <span className={`kb-pill ${s.specific ? 'kb-pill--good' : 'kb-pill--neutral'}`}>{s.specific ? '✓ Day or time named' : 'Day or time named: no'}</span>
                  <span className={`kb-pill ${s.confirmed ? 'kb-pill--good' : 'kb-pill--neutral'}`}>{s.confirmed ? '✓ Buyer agreed' : 'Buyer agreed: no'}</span>
                </span>
                {!s.specific && <span className="muted small">Next time, offer a day, a time and a length ("Thursday at 2, 30 minutes").</span>}
                {s.reply !== null && !s.confirmed && <span className="muted small">No clear yes yet: ask what is in the way, then offer a smaller step.</span>}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}

function Fillers({ review }) {
  if (!review) return null
  const times = (n) => `${n} ${n === 1 ? 'time' : 'times'}`
  return (
    <section className="card questions objections" aria-labelledby="fillers-title">
      <h3 id="fillers-title">Filler words</h3>
      <p>You used {review.total} filler {review.total === 1 ? 'word' : 'words'}, or {review.per100.toFixed(1)} per 100 words. {review.per100 > 4 ? 'Aim for under 4 per 100.' : 'That is under the 4 per 100 to aim for.'}</p>
      <p className="objections__steps">{review.words.map((w) => <span key={w.word} className="kb-pill kb-pill--neutral">"{w.word}" {times(w.count)}</span>)}</p>
      <p className="muted small">{review.replies.length > 1 ? 'These replies had the most' : 'This reply had them'}. When you feel one coming, pause instead. Fillers are matched by word, so a normal use of "like" or "actually" can be counted too.</p>
      <ul>
        {review.replies.map((r, i) => (
          <li key={i}>
            <span><b>You:</b> {r.text}</span>
            <span className="muted small">{r.count} here: {r.words.map((w) => `"${w}"`).join(', ')}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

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
