// Swappable LLM providers. Everything goes through one function: chat(config, messages) -> text.
// 'offline' needs nothing. Every hosted option is either free-tier or pay-per-token, and the
// user's key stays in their own browser (or in env vars for the Node eval scripts).

export const PROVIDERS = {
  offline: { label: 'Offline (rule-based, free, no key)', kind: 'offline' },
  groq: { label: 'Groq (free tier)', kind: 'openai', baseUrl: 'https://api.groq.com/openai/v1', model: 'llama-3.3-70b-versatile', needsKey: true },
  gemini: { label: 'Google Gemini (free tier)', kind: 'openai', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-2.5-flash', needsKey: true },
  openrouter: { label: 'OpenRouter', kind: 'openai', baseUrl: 'https://openrouter.ai/api/v1', model: 'meta-llama/llama-3.3-70b-instruct:free', needsKey: true },
  ollama: { label: 'Ollama (local, free)', kind: 'openai', baseUrl: 'http://localhost:11434/v1', model: 'llama3.2', needsKey: false },
  openai: { label: 'OpenAI', kind: 'openai', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4.1-mini', needsKey: true },
  anthropic: { label: 'Anthropic Claude', kind: 'anthropic', baseUrl: 'https://api.anthropic.com/v1', model: 'claude-haiku-5-5', needsKey: true },
}

// Where an API key may be sent. A custom base URL must be https, except a model running on
// this computer (Ollama, LM Studio). This stops a typo or a pasted link from sending the
// key in clear text. The site's Content-Security-Policy (vite.config.js) additionally limits
// requests to the providers listed above plus localhost.
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]'])
export function validateBaseUrl(url) {
  let u
  try { u = new URL(url) } catch { throw new Error(`Base URL is not a valid URL: ${String(url).slice(0, 80)}`) }
  if (u.username || u.password) throw new Error('Base URL must not contain a username or password')
  if (u.protocol === 'https:') return u.href.replace(/\/$/, '')
  if (u.protocol === 'http:' && LOCAL_HOSTS.has(u.hostname)) return u.href.replace(/\/$/, '')
  throw new Error('Base URL must use https (plain http is allowed only for localhost)')
}

// Hosts the site may call, used to build the Content-Security-Policy connect-src.
export const PROVIDER_ORIGINS = [...new Set(Object.values(PROVIDERS).filter((p) => p.baseUrl).map((p) => new URL(p.baseUrl).origin))]

export function resolveConfig(cfg = {}) {
  const base = PROVIDERS[cfg.provider] ?? PROVIDERS.offline
  return { provider: cfg.provider in PROVIDERS ? cfg.provider : 'offline', ...base, ...stripEmpty(cfg) }
}
const stripEmpty = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== '' && v != null))

// messages: [{ role: 'system'|'user'|'assistant', content }]
export async function chat(cfg, messages, { temperature = 0.7, maxTokens = 400, json = false, fetchImpl = globalThis.fetch } = {}) {
  const c = resolveConfig(cfg)
  if (c.kind === 'offline') throw new Error('The offline provider does not call an LLM')
  if (c.needsKey && !c.apiKey) throw new Error(`${c.label} needs an API key`)
  c.baseUrl = validateBaseUrl(c.baseUrl)
  const started = Date.now()
  let res, text
  if (c.kind === 'anthropic') {
    const system = messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n\n')
    res = await fetchImpl(`${c.baseUrl}/messages`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': c.apiKey, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
      body: JSON.stringify({ model: c.model, system, max_tokens: maxTokens, temperature, messages: messages.filter((m) => m.role !== 'system') }),
    })
    const body = await readJson(res, c)
    text = body.content?.map((b) => b.text ?? '').join('') ?? ''
  } else {
    const headers = { 'content-type': 'application/json' }
    if (c.apiKey) headers.authorization = `Bearer ${c.apiKey}`
    res = await fetchImpl(`${c.baseUrl.replace(/\/$/, '')}/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ model: c.model, messages, temperature, max_tokens: maxTokens, ...(json ? { response_format: { type: 'json_object' } } : {}) }),
    })
    const body = await readJson(res, c)
    text = body.choices?.[0]?.message?.content ?? ''
  }
  return { text: text.trim(), latencyMs: Date.now() - started, model: c.model, provider: c.provider }
}

async function readJson(res, c) {
  if (!res.ok) {
    const detail = await res.text().catch(() => '')
    throw new Error(`${c.label} returned ${res.status}: ${detail.slice(0, 200)}`)
  }
  return res.json()
}

// Optional server-quality speech-to-text through any OpenAI-compatible /audio/transcriptions
// endpoint (Groq hosts Whisper on its free tier). The browser's built-in recognizer is the default.
export async function transcribe(cfg, blob, { fetchImpl = globalThis.fetch, model = 'whisper-large-v3-turbo' } = {}) {
  const c = resolveConfig(cfg)
  if (c.kind !== 'openai' || !c.apiKey) throw new Error('Whisper transcription needs an OpenAI-compatible provider with a key')
  c.baseUrl = validateBaseUrl(c.baseUrl)
  const form = new FormData()
  form.append('file', blob, 'turn.webm')
  form.append('model', c.provider === 'openai' ? 'whisper-1' : model)
  const res = await fetchImpl(`${c.baseUrl}/audio/transcriptions`, { method: 'POST', headers: { authorization: `Bearer ${c.apiKey}` }, body: form })
  const body = await readJson(res, c)
  return body.text ?? ''
}
