// Browser speech: push-to-talk recognition (Web Speech API) and buyer voice (speechSynthesis).
// Optional: record audio with MediaRecorder and send it to a Whisper endpoint instead.
import { useEffect, useRef, useState } from 'react'

const Recognition = typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null
export const browserSttSupported = !!Recognition
export const ttsSupported = typeof window !== 'undefined' && 'speechSynthesis' in window

export function usePushToTalk({ mode, onFinal, transcribeBlob }) {
  const [listening, setListening] = useState(false)
  const [interim, setInterim] = useState('')
  const rec = useRef(null), media = useRef(null), chunks = useRef([]), text = useRef(''), startedAt = useRef(0)

  useEffect(() => () => { rec.current?.abort?.(); media.current?.stream?.getTracks().forEach((t) => t.stop()) }, [])

  async function start() {
    if (listening) return
    text.current = ''; setInterim(''); startedAt.current = performance.now()
    if (mode === 'whisper') {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const mr = new MediaRecorder(stream)
      chunks.current = []
      mr.ondataavailable = (e) => chunks.current.push(e.data)
      mr.start(); media.current = mr; setListening(true)
      return
    }
    if (!Recognition) return
    const r = new Recognition()
    r.lang = 'en-US'; r.continuous = true; r.interimResults = true
    r.onresult = (e) => {
      let fin = '', mid = ''
      for (let i = 0; i < e.results.length; i++) (e.results[i].isFinal ? (fin += e.results[i][0].transcript) : (mid += e.results[i][0].transcript))
      text.current = fin; setInterim((fin + ' ' + mid).trim())
    }
    r.onerror = () => setListening(false)
    r.start(); rec.current = r; setListening(true)
  }

  async function stop() {
    if (!listening) return
    setListening(false)
    const durationMs = performance.now() - startedAt.current
    if (mode === 'whisper' && media.current) {
      const mr = media.current
      await new Promise((res) => { mr.onstop = res; mr.stop() })
      mr.stream.getTracks().forEach((t) => t.stop())
      const said = await transcribeBlob(new Blob(chunks.current, { type: 'audio/webm' }))
      onFinal(said, durationMs)
      return
    }
    const r = rec.current
    // give the recognizer a moment to flush its last final result
    await new Promise((res) => { r.onend = res; r.stop(); setTimeout(res, 800) })
    const said = (text.current || interim).trim()
    setInterim('')
    if (said) onFinal(said, durationMs)
  }
  return { listening, interim, start, stop }
}

export function speak(text, voiceCfg = {}) {
  if (!ttsSupported) return
  window.speechSynthesis.cancel()
  const u = new SpeechSynthesisUtterance(text)
  u.pitch = voiceCfg.pitch ?? 1; u.rate = voiceCfg.rate ?? 1
  const voices = window.speechSynthesis.getVoices().filter((v) => v.lang.startsWith('en'))
  if (voices.length) u.voice = voices[Math.floor((voiceCfg.pitch ?? 1) * 7) % voices.length]
  window.speechSynthesis.speak(u)
}
export const stopSpeaking = () => ttsSupported && window.speechSynthesis.cancel()
