const KEY_SETTINGS = 'pp.settings.v1'
const KEY_HISTORY = 'pp.history.v1'
const KEY_LABELS = 'pp.handScores.v1'

export const DEFAULT_SETTINGS = { provider: 'offline', apiKey: '', model: '', baseUrl: '', stt: 'browser', tts: true, llmJudge: true }
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d } catch { return d } }
const write = (k, v) => localStorage.setItem(k, JSON.stringify(v))

export const loadSettings = () => ({ ...DEFAULT_SETTINGS, ...read(KEY_SETTINGS, {}) })
export const saveSettings = (s) => write(KEY_SETTINGS, s)
export const loadHistory = () => read(KEY_HISTORY, [])
export const saveCall = (call) => write(KEY_HISTORY, [call, ...loadHistory().filter((c) => c.id !== call.id)].slice(0, 50))
export const loadHandScores = () => read(KEY_LABELS, [])
export const saveHandScore = (call) => write(KEY_LABELS, [call, ...loadHandScores().filter((c) => c.id !== call.id)])

export function download(name, data) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
