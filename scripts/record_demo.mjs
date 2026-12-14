// Records a ~60-second walkthrough of the built app (offline buyer, no API key) with
// headless Chromium, and writes matching WebVTT captions from the real step timings.
//
//   npm run build
//   npm i --no-save playwright && npx playwright install chromium   (not a project dependency)
//   node scripts/record_demo.mjs            # writes demo-out/pitchperfect-demo.webm + .vtt
//
// Uses the scripted strong rep from eval/scripts.js, so the call is reproducible.
import { createServer } from 'node:http'
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { extname, join, normalize, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { SCRIPTS } from '../eval/scripts.js'

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)))
const DIST = join(ROOT, 'dist')
const OUT = join(ROOT, 'demo-out')
const PERSONA = 'Marcus'
const LINES = SCRIPTS.cfo.strong
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.woff2': 'font/woff2', '.png': 'image/png', '.webp': 'image/webp' }

const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname)
  const file = normalize(join(DIST, path.endsWith('/') ? `${path}index.html` : path))
  if (!file.startsWith(DIST)) return res.writeHead(403).end()
  try {
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream' }).end(readFileSync(file))
  } catch {
    res.writeHead(404).end()
  }
})
await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
const url = `http://127.0.0.1:${server.address().port}/`

mkdirSync(OUT, { recursive: true })
const browser = await chromium.launch()
const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, recordVideo: { dir: OUT, size: { width: 1280, height: 900 } } })
const page = await context.newPage()
const t0 = Date.now()
const cues = []
let open = null
const caption = (text) => {
  const now = (Date.now() - t0) / 1000
  if (open) cues.push({ ...open, end: now })
  open = { start: now, text }
}
const pause = (ms) => page.waitForTimeout(ms)

try {
  await page.goto(url)
  await page.waitForSelector('.persona')
  caption('PitchPerfect: practice sales calls with an AI buyer, then get scored.')
  await pause(3500)
  caption('Pick a buyer. Each one has hidden problems and real objections.')
  const card = page.locator('.persona', { hasText: PERSONA })
  await card.scrollIntoViewIfNeeded()
  await pause(3000)
  await card.getByRole('button', { name: 'Start call' }).click()
  await page.waitForSelector('.convo')
  await page.evaluate(() => window.scrollTo(0, 0))
  caption(`Calling ${PERSONA}, a CFO. Talk or type, like a real discovery call.`)
  await pause(2500)

  const notes = [
    'Open with a question, not a pitch.',
    'Dig into the problems he mentions.',
    'Ask how he measures it today.',
    'Tie the value to his own numbers.',
    'Handle the ROI objection with proof.',
    'Answer price with payback.',
    'Handle change management.',
    'Ask for a specific next step.',
  ]
  for (const [i, line] of LINES.entries()) {
    if (await page.locator('.ended').count()) break
    caption(notes[i] ?? 'Keep the conversation going.')
    const input = page.getByLabel('Your reply')
    await input.pressSequentially(line.slice(0, 60), { delay: 12 })
    await input.fill(line)
    await page.getByRole('button', { name: 'Send' }).click()
    await page.waitForFunction(() => !document.querySelector('.bubble.typing'), null, { timeout: 15000 })
    await pause(2200)
  }

  caption('Hang up to get a rubric scorecard: discovery, listening, value, objections, close.')
  await page.getByRole('button', { name: /Hang up/ }).click()
  await page.waitForSelector('.score-title', { timeout: 20000 })
  await page.evaluate(() => window.scrollTo(0, 0))
  await pause(4000)
  caption('Each score comes with evidence, call analytics and the full transcript.')
  await page.mouse.wheel(0, 500)
  await pause(3500)
  await page.mouse.wheel(0, 600)
  await pause(3500)
  caption('Free, runs in your browser. Bring your own LLM key for a live AI buyer. kevinbenii.github.io/pitchperfect')
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }))
  await pause(4500)
  caption(null)
} finally {
  const video = page.video()
  await context.close()
  await browser.close()
  server.close()
  if (video) renameSync(await video.path(), join(OUT, 'pitchperfect-demo.webm'))
}

const ts = (s) => {
  const ms = Math.round(s * 1000)
  const h = String(Math.floor(ms / 3600000)).padStart(2, '0')
  const m = String(Math.floor(ms / 60000) % 60).padStart(2, '0')
  const sec = String(Math.floor(ms / 1000) % 60).padStart(2, '0')
  return `${h}:${m}:${sec}.${String(ms % 1000).padStart(3, '0')}`
}
const vtt = ['WEBVTT', '', ...cues.filter((c) => c.text).flatMap((c, i) => [String(i + 1), `${ts(c.start)} --> ${ts(c.end)}`, c.text, ''])].join('\n')
writeFileSync(join(OUT, 'pitchperfect-demo.vtt'), vtt)
console.log(`wrote demo-out/pitchperfect-demo.webm and .vtt (${cues.length} captions, ${((Date.now() - t0) / 1000).toFixed(1)} s)`)
