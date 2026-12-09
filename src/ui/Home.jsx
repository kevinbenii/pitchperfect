import { PERSONAS, getPersona } from '../core/personas.js'

export default function Home({ history, onStart, onOpen, onSample }) {
  return (
    <div className="home">
      <section className="hero">
        <h1>Practice the sales call before the real one.</h1>
        <p>Pick a buyer, hold the mic button (or the space bar) and talk. The buyer pushes back like a real one. When you hang up you get a rubric score, talk analytics and three things to fix.</p>
      </section>
      <section className="personas">
        {PERSONAS.map((p) => (
          <article key={p.id} className="persona">
            <div className="persona-head">
              <div className="avatar">{p.name.split(' ').map((x) => x[0]).join('')}</div>
              <div>
                <h3>{p.name}</h3>
                <div className="muted">{p.title}, {p.company}</div>
              </div>
              <span className={`diff diff-${p.difficulty.toLowerCase()}`}>{p.difficulty}</span>
            </div>
            <p className="sell">You're selling <b>{p.product.name}</b>: {p.product.pitch}</p>
            <div className="row">
              <button onClick={() => onStart(p)}>Start call</button>
              <button className="ghost" onClick={() => onSample(p.id)}>See a sample scorecard</button>
            </div>
          </article>
        ))}
      </section>
      {history.length > 0 && (
        <section className="history">
          <h2>Your past calls</h2>
          <table>
            <thead><tr><th>When</th><th>Buyer</th><th>Outcome</th><th>Score</th><th></th></tr></thead>
            <tbody>
              {history.map((c) => (
                <tr key={c.id}>
                  <td>{new Date(c.createdAt).toLocaleString()}</td>
                  <td>{getPersona(c.personaId).name}</td>
                  <td>{c.outcome === 'won' ? '✅ next step' : c.outcome === 'lost' ? '❌ hung up' : '…open'}</td>
                  <td><b>{c.score.overall}</b>/100</td>
                  <td><button className="link" onClick={() => onOpen(c)}>Open</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  )
}
