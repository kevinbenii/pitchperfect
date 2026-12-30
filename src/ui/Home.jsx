import { PERSONAS, getPersona } from '../core/personas.js'
import { progressSummary, sparkPoints, historyToCsv, buyerStats, focusDrill, weeklyGoal, GOAL_LIMITS } from '../core/progress.js'
import { needsBlindScore, handScoreProgress } from '../core/handScore.js'
import { downloadText, loadWeeklyGoal, saveWeeklyGoal, loadHandScores } from './storage.js'
import { useState } from 'react'
import { LIMITS } from '../core/customPersona.js'

const STEPS = [
  ['Pick a buyer', 'Three personas with real objections, from an easy café owner to a hard-nosed CFO, or build your own.'],
  ['Talk it through', 'Hold the mic button (or Space) and pitch. The buyer pushes back like a real one.'],
  ['Get scored', 'A 5-part rubric score, talk analytics and the three things to fix next.'],
]

export default function Home({ history, blindFirst = false, customs = [], onDelete = () => {}, onClearAll = () => {}, onStart, onOpen, onSample, onBuild, onExport, onImport, importMsg, onBackup, onRestore, backupMsg }) {
  // Deleting asks once, inline (no browser dialogs): confirmId is a call id, or 'all'.
  const [confirmId, setConfirmId] = useState(null)
  const [deleteMsg, setDeleteMsg] = useState('')
  // Calls still waiting for a blind hand score keep their number hidden here too.
  const handScores = loadHandScores()
  const pending = new Set(history.filter((c) => needsBlindScore(c, blindFirst, handScores)).map((c) => c.id))
  const handDone = handScoreProgress(handScores)
  const confirmDelete = () => {
    if (confirmId === 'all') { onClearAll(); setDeleteMsg('All saved calls were deleted from this browser.') }
    else { onDelete(confirmId); setDeleteMsg('Call deleted.') }
    setConfirmId(null)
  }
  return (
    <div className="home kb-container">
      <section className="pp-hero">
        <div>
          <span className="kb-eyebrow">Voice AI sales coach</span>
          <h1 className="pp-hero__title">Practice the sales call <span>before the real one.</span></h1>
          <p className="kb-lede">Roleplay discovery calls with AI buyer personas, then get a rubric score, talk-time analytics and coaching tips. Runs free in your browser with no sign-up.</p>
          <div className="pp-hero__cta">
            <button className="kb-btn kb-btn--primary" onClick={() => onStart(PERSONAS[PERSONAS.length - 1])}>Start a practice call</button>
            <button className="kb-btn kb-btn--secondary" onClick={() => onSample('cfo')}>See a sample scorecard</button>
          </div>
        </div>
        <div className="kb-kpis pp-hero__kpis" aria-label="Project facts">
          <div className="kb-kpi"><b className="kb-kpi__value">0.85</b><span className="kb-kpi__label">rubric correlation on synthetic test calls</span></div>
          <div className="kb-kpi"><b className="kb-kpi__value">5</b><span className="kb-kpi__label">rubric dimensions, weighted</span></div>
          <div className="kb-kpi"><b className="kb-kpi__value">6</b><span className="kb-kpi__label">swappable LLM providers, or offline</span></div>
          <div className="kb-kpi"><b className="kb-kpi__value">$0</b><span className="kb-kpi__label">to run: everything stays in the browser</span></div>
        </div>
      </section>

      <ol className="pp-steps" aria-label="How it works">
        {STEPS.map(([t, d], i) => (
          <li key={t}><span className="pp-steps__n">{i + 1}</span><div><b>{t}</b><p>{d}</p></div></li>
        ))}
      </ol>

      <h2 className="kb-section-title">Choose your buyer</h2>
      <section className="personas">
        {[...PERSONAS, ...customs].map((p) => (
          <article key={p.id} className="persona">
            <div className="persona-head">
              <div className="avatar" aria-hidden="true">{p.name.split(' ').map((x) => x[0]).join('')}</div>
              <div className="persona-who">
                <h3>{p.name}</h3>
                <div className="muted">{p.title}</div>
              </div>
              <span className={`diff diff-${p.difficulty.toLowerCase()}`}>{p.difficulty}</span>
            </div>
            <div className="persona-co muted small">{p.company}</div>
            <p className="sell"><span className="sell-label">You're selling</span><b>{p.product.name}</b> {p.product.pitch}</p>
            <div className="row persona-actions">
              <button className="kb-btn kb-btn--primary" onClick={() => onStart(p)}>Start call</button>
              {p.custom
                ? <>
                  <button className="kb-btn kb-btn--ghost" onClick={() => onBuild(p)}>Edit</button>
                  <button className="kb-btn kb-btn--ghost" onClick={() => onExport(p)} aria-label={`Export ${p.name} as a file`}>Export</button>
                </>
                : <button className="kb-btn kb-btn--ghost" onClick={() => onSample(p.id)}>Sample scorecard →</button>}
            </div>
          </article>
        ))}
        {customs.length < LIMITS.saved && (
          <button type="button" className="persona persona--new" onClick={() => onBuild(null)}>
            <span className="persona--new__plus" aria-hidden="true">+</span>
            <b>Build your own buyer</b>
            <span className="muted small">Set the company, product, hidden problems and objections for the call you have coming up.</span>
          </button>
        )}
      </section>
      {customs.length < LIMITS.saved && (
        <div className="pp-import">
          <label className="kb-btn kb-btn--sm kb-btn--secondary">
            Import a buyer file
            <input type="file" accept=".json,application/json" className="pp-import__input" onChange={(e) => { onImport(e.target.files?.[0]); e.target.value = '' }} />
          </label>
          <span className="muted small" role="status">{importMsg || 'Share buyers with a teammate: Export saves a small .json file they can import here.'}</span>
        </div>
      )}

      <section className="history">
        <h2 className="kb-section-title">Your past calls</h2>
        <p className="pp-delete-msg small" role="status">{deleteMsg}</p>
        {history.length === 0 ? (
          <div className="kb-empty">
            <div className="kb-empty__icon" aria-hidden="true">🎧</div>
            <p className="kb-empty__title">No calls yet</p>
            <p>Your scored calls are saved in this browser only. Finish a call to start tracking your progress.</p>
          </div>
        ) : (
          <>
          <Progress history={history.filter((c) => !pending.has(c.id))} allCalls={history} onStart={onStart} />
          {(blindFirst || handDone.done > 0) && (
            <p className="muted small">Hand-scored calls: <b>{handDone.done}</b> of {handDone.target} for the validation set ({handDone.blind} scored blind).{pending.size > 0 && ` ${pending.size} waiting for your score.`}</p>
          )}
          <div className="pp-history-actions">
            <button type="button" className="kb-btn kb-btn--sm kb-btn--ghost" onClick={() => downloadText(`pitchperfect-calls-${new Date().toISOString().slice(0, 10)}.csv`, historyToCsv(history, (c) => c.personaName ?? getPersona(c.personaId).name))}>
              Download call history (CSV)
            </button>
            <span className="muted small">Scores per call and per rubric skill, for a spreadsheet or your coach.</span>
            {confirmId === 'all' ? (
              <span className="pp-confirm" role="group" aria-label="Confirm delete all calls">
                <span className="small">Delete all {history.length} calls and their hand scores?</span>
                <button type="button" className="kb-btn kb-btn--sm kb-btn--danger" onClick={confirmDelete}>Delete all</button>
                <button type="button" className="kb-btn kb-btn--sm kb-btn--ghost" onClick={() => setConfirmId(null)}>Cancel</button>
              </span>
            ) : (
              <button type="button" className="kb-btn kb-btn--sm kb-btn--ghost pp-clear" onClick={() => { setConfirmId('all'); setDeleteMsg('') }}>Delete all calls</button>
            )}
          </div>
          <div className="kb-table-wrap">
            <table className="kb-table">
              <thead><tr><th>When</th><th>Buyer</th><th>Outcome</th><th className="num">Score</th><th><span className="kb-sr">Actions</span></th></tr></thead>
              <tbody>
                {history.map((c) => (
                  <tr key={c.id}>
                    <td>{new Date(c.createdAt).toLocaleString()}</td>
                    <td>{c.personaName ?? getPersona(c.personaId).name}</td>
                    <td>{c.outcome === 'won' ? <span className="kb-pill kb-pill--good">Next step</span> : c.outcome === 'lost' ? <span className="kb-pill kb-pill--bad">Hung up</span> : <span className="kb-pill kb-pill--neutral">Open</span>}</td>
                    <td className="num">{pending.has(c.id) ? <span className="kb-pill kb-pill--neutral">Score it first</span> : <><b>{c.score.overall}</b>/100</>}</td>
                    <td className="pp-row-actions">
                      {confirmId === c.id ? (
                        <>
                          <button type="button" className="kb-btn kb-btn--sm kb-btn--danger" onClick={confirmDelete}>Confirm delete</button>
                          <button type="button" className="kb-btn kb-btn--sm kb-btn--ghost" onClick={() => setConfirmId(null)}>Cancel</button>
                        </>
                      ) : (
                        <>
                          <button type="button" className="kb-btn kb-btn--sm kb-btn--secondary" onClick={() => onOpen(c)}>Open</button>
                          <button type="button" className="kb-btn kb-btn--sm kb-btn--ghost" aria-label={`Delete call from ${new Date(c.createdAt).toLocaleString()}`} onClick={() => { setConfirmId(c.id); setDeleteMsg('') }}>Delete</button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
        <div className="pp-backup" role="group" aria-labelledby="pp-backup-title">
          <h3 id="pp-backup-title" className="pp-buyers__title">Back up your practice</h3>
          <div className="pp-import">
            <button type="button" className="kb-btn kb-btn--sm kb-btn--secondary" disabled={!history.length && !customs.length} onClick={onBackup}>Save a backup file</button>
            <label className="kb-btn kb-btn--sm kb-btn--secondary">
              Restore from a backup
              <input type="file" accept=".json,application/json" className="pp-import__input" onChange={(e) => { onRestore(e.target.files?.[0]); e.target.value = '' }} />
            </label>
            <span className="muted small" role="status">{backupMsg || 'Calls, hand scores, your own buyers and your weekly goal, to keep safe or move to another browser. Restoring only adds; it never replaces what is here. Your API key is not included.'}</span>
          </div>
        </div>
      </section>
    </div>
  )
}

function Progress({ history, allCalls, onStart }) {
  const p = progressSummary(history)
  if (!p) return null
  const drill = focusDrill(p)
  const drillBuyer = drill && PERSONAS.find((x) => x.id === drill.buyerId)
  const trendText = p.trend == null ? 'Do one more call to see a trend' : `${p.trend >= 0 ? '+' : ''}${p.trend} points, latest calls vs your first`
  return (
    <div className="pp-progress kb-card kb-card--pad-sm" aria-label="Your progress">
      <div className="kb-kpis">
        <div className="kb-kpi"><b className="kb-kpi__value">{p.calls}</b><span className="kb-kpi__label">scored calls</span></div>
        <div className="kb-kpi"><b className="kb-kpi__value">{p.average}</b><span className="kb-kpi__label">average score / 100</span></div>
        <div className="kb-kpi"><b className="kb-kpi__value">{p.best}</b><span className="kb-kpi__label">best score</span></div>
        <div className="kb-kpi"><b className="kb-kpi__value">{p.trend == null ? '—' : `${p.trend >= 0 ? '+' : ''}${p.trend}`}</b><span className="kb-kpi__label">trend</span></div>
      </div>
      {p.series.length > 1 && (
        <svg className="pp-spark" viewBox="0 0 160 40" preserveAspectRatio="none" role="img" aria-label={`Scores over your last ${p.series.length} calls: ${p.series.join(', ')}`}>
          <polyline points={sparkPoints(p.series)} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
      )}
      <WeeklyGoal history={allCalls} />
      <BySkill dims={p.dims} />
      <ByBuyer history={history} />
      <p className="muted small">{trendText}.{p.weakest && <> Focus next on <b>{p.weakest.label}</b> (average {p.weakest.avg}/5).</>}</p>
      {drill && drillBuyer && (
        <div className="pp-drill" aria-labelledby="pp-drill-title">
          <h3 id="pp-drill-title" className="pp-drill__title">Next drill: {drill.label}. {drill.goal}</h3>
          <ol className="pp-drill__steps">{drill.steps.map((s) => <li key={s}>{s}</li>)}</ol>
          <button type="button" className="kb-btn kb-btn--sm kb-btn--secondary" onClick={() => onStart(drillBuyer)}>
            Practice it with {drillBuyer.name} ({drillBuyer.difficulty.toLowerCase()})
          </button>
        </div>
      )}
    </div>
  )
}

// How each rubric skill has moved: first scored calls against the latest ones.
function BySkill({ dims }) {
  const rows = dims.filter((d) => d.change != null)
  if (!rows.length) return null
  const n = Math.max(...rows.map((d) => d.compared))
  const span = n === 1 ? 'first call with your latest call' : `first ${n} calls with your latest ${n}`
  const move = (c) => (c === 0 ? 'No change' : `${c > 0 ? '▲ +' : '▼ −'}${Math.abs(c)}`)
  return (
    <div className="pp-buyers">
      <h3 id="pp-skills-title" className="pp-buyers__title">By skill</h3>
      <div className="kb-table-wrap">
        <table className="kb-table" aria-labelledby="pp-skills-title">
          <thead><tr><th>Skill</th><th className="num">First</th><th className="num">Latest</th><th className="num">Change</th><th className="num">Average</th></tr></thead>
          <tbody>
            {rows.map((d) => (
              <tr key={d.id}>
                <td>{d.label}</td>
                <td className="num">{d.first}</td>
                <td className="num"><b>{d.latest}</b></td>
                <td className={`num ${d.change > 0 ? 'pp-up' : d.change < 0 ? 'pp-down' : ''}`}>{move(d.change)}</td>
                <td className="num">{d.avg}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted small">Scores out of 5. Compares your {span}.</p>
    </div>
  )
}

function ByBuyer({ history }) {
  const rows = buyerStats(history, (c) => c.personaName ?? getPersona(c.personaId).name)
  if (rows.length < 2) return null
  return (
    <div className="pp-buyers">
      <h3 id="pp-buyers-title" className="pp-buyers__title">By buyer</h3>
      <div className="kb-table-wrap">
        <table className="kb-table" aria-labelledby="pp-buyers-title">
          <thead><tr><th>Buyer</th><th className="num">Calls</th><th className="num">Average</th><th className="num">Best</th><th className="num">Latest</th><th className="num">Next step</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key}>
                <td>{r.name}</td>
                <td className="num">{r.calls}</td>
                <td className="num"><b>{r.average}</b></td>
                <td className="num">{r.best}</td>
                <td className="num">{r.latest}</td>
                <td className="num">{r.nextSteps} of {r.calls} ({r.nextStepRate}%)</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function WeeklyGoal({ history }) {
  const [goal, setGoal] = useState(loadWeeklyGoal)
  const w = weeklyGoal(history, goal)
  const change = (v) => { saveWeeklyGoal(v); setGoal(loadWeeklyGoal()) }
  const status = w.met
    ? `Goal met for this week.${w.streak > 1 ? ` ${w.streak}-week streak.` : ''}`
    : `${w.left} more ${w.left === 1 ? 'call' : 'calls'} to reach your goal this week.${w.streak ? ` ${w.streak}-week streak so far.` : ''}`
  return (
    <div className="pp-goal">
      <div className="pp-goal__row">
        <span className="small"><b>This week:</b> {w.done} of {w.goal} practice {w.goal === 1 ? 'call' : 'calls'}</span>
        <label className="pp-goal__pick small">Weekly goal
          <select className="kb-select" value={w.goal} onChange={(e) => change(e.target.value)}>
            {Array.from({ length: GOAL_LIMITS.max }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
      </div>
      <progress className="pp-goal__bar" max={w.goal} value={Math.min(w.done, w.goal)} aria-label={`${w.done} of ${w.goal} calls this week`} />
      <p className="muted small" role="status">{status}</p>
    </div>
  )
}
