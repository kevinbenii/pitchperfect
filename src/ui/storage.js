import { LIMITS, sanitizeStoredPersonas } from '../core/customPersona.js'
import { parseWeeklyGoal } from '../core/progress.js'
import { makeBackup, mergeBackup } from '../core/backup.js'

const KEY_SETTINGS = 'pp.settings.v1'
const KEY_HISTORY = 'pp.history.v1'
const KEY_LABELS = 'pp.handScores.v1'

const KEY_APIKEY = 'pp.apiKey.v1'
const KEY_PERSONAS = 'pp.personas.v1'
const KEY_GOAL = 'pp.weeklyGoal.v1'

export const DEFAULT_SETTINGS = { provider: 'offline', apiKey: '', rememberKey: false, model: '', baseUrl: '', stt: 'browser', tts: true, llmJudge: true, blindFirst: false, liveTips: true }
const read = (k, d, store = localStorage) => { try { return JSON.parse(store.getItem(k)) ?? d } catch { return d } }
const write = (k, v, store = localStorage) => store.setItem(k, JSON.stringify(v))

// The API key is kept apart from the other settings. By default it lives in sessionStorage,
// so it is gone when the tab closes. Only if the user ticks "remember" does it go to
// localStorage. It is never sent anywhere except the provider the user picked.
export function loadSettings() {
  const saved = read(KEY_SETTINGS, {})
  const { apiKey: legacyKey, ...rest } = saved
  const s = { ...DEFAULT_SETTINGS, ...rest }
  if (legacyKey) { // settings saved before this change kept the key in localStorage: keep honouring that choice
    s.rememberKey = true
    write(KEY_SETTINGS, { ...rest, rememberKey: true })
    localStorage.setItem(KEY_APIKEY, legacyKey)
  }
  s.apiKey = (s.rememberKey ? localStorage.getItem(KEY_APIKEY) : sessionStorage.getItem(KEY_APIKEY)) ?? ''
  return s
}

export function saveSettings(settings) {
  const { apiKey = '', ...rest } = settings
  write(KEY_SETTINGS, rest)
  localStorage.removeItem(KEY_APIKEY)
  sessionStorage.removeItem(KEY_APIKEY)
  if (apiKey) (settings.rememberKey ? localStorage : sessionStorage).setItem(KEY_APIKEY, apiKey)
}
export const loadHistory = () => read(KEY_HISTORY, [])
export const saveCall = (call) => write(KEY_HISTORY, [call, ...loadHistory().filter((c) => c.id !== call.id)].slice(0, 50))
// Custom buyers are rebuilt and re-validated every time they are read back (storage is untrusted).
export const loadCustomPersonas = () => sanitizeStoredPersonas(read(KEY_PERSONAS, []))
export const saveCustomPersonas = (list) => write(KEY_PERSONAS, list.slice(0, LIMITS.saved))
// Privacy controls: delete one call, or every saved call (and any hand scores made from them).
export function deleteCall(id) {
  write(KEY_HISTORY, loadHistory().filter((c) => c.id !== id))
  write(KEY_LABELS, loadHandScores().filter((c) => c.id !== id))
  return loadHistory()
}
// The rep chose to see the coach's scores without scoring the call first, so it no longer counts as blind.
export function markRevealed(id) {
  write(KEY_HISTORY, loadHistory().map((c) => (c.id === id ? { ...c, revealed: true } : c)))
  return loadHistory()
}
export function clearHistory() {
  localStorage.removeItem(KEY_HISTORY)
  localStorage.removeItem(KEY_LABELS)
  return []
}
// Weekly practice goal (calls per week), re-validated on read.
export const loadWeeklyGoal = () => parseWeeklyGoal(read(KEY_GOAL, undefined) ?? 'default')
export const saveWeeklyGoal = (n) => write(KEY_GOAL, parseWeeklyGoal(n))
export const loadHandScores = () => read(KEY_LABELS, [])
export const saveHandScore = (call) => write(KEY_LABELS, [call, ...loadHandScores().filter((c) => c.id !== call.id)])

const practiceData = () => ({ history: loadHistory(), handScores: loadHandScores(), personas: loadCustomPersonas(), weeklyGoal: read(KEY_GOAL, null) })
/** Calls, hand scores, custom buyers and the weekly goal. Never the settings or the API key. */
export const loadBackup = () => makeBackup(practiceData())
/** Add a backup (already checked by readBackup) to this browser. All of it is saved, or none of it. */
export function restoreBackup(data) {
  const next = mergeBackup(practiceData(), data)
  const keys = [KEY_HISTORY, KEY_LABELS, KEY_PERSONAS, KEY_GOAL]
  const before = keys.map((k) => localStorage.getItem(k))
  try {
    write(KEY_HISTORY, next.history)
    write(KEY_LABELS, next.handScores)
    write(KEY_PERSONAS, next.personas)
    if (next.weeklyGoal != null) write(KEY_GOAL, next.weeklyGoal)
  } catch (err) { // storage is full: put everything back as it was
    keys.forEach((k) => localStorage.removeItem(k))
    keys.forEach((k, i) => { if (before[i] !== null) localStorage.setItem(k, before[i]) })
    throw err
  }
  return next
}

export function download(name, data) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

export function downloadText(name, text, type = 'text/csv') {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob(['﻿', text], { type: `${type};charset=utf-8` }))
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
