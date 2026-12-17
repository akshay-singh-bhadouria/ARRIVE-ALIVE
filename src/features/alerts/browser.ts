import type { Language, Preferences } from './scheduler'

export function speechApi() {
  try {
    const api = window.speechSynthesis
    if (typeof window.SpeechSynthesisUtterance === 'function' &&
      typeof api?.getVoices === 'function' && typeof api.speak === 'function' &&
      typeof api.cancel === 'function') return api
  } catch { /* A restricted browser may deny access even to the property. */ }
  return null
}

export function localVoice(api: SpeechSynthesis | null, language: Language) {
  try {
    const voices = api?.getVoices().filter(v => v.localService === true &&
      v.lang.toLowerCase().split(/[-_]/)[0] === language) ?? []
    return voices.find(v => v.lang.toLowerCase().replace('_','-') === language + '-in') ?? voices[0]
  } catch { return undefined }
}

export function hasVibration() {
  return typeof navigator.vibrate === 'function'
}

export type Channel = 'voice' | 'vibration'

export function createOutput(report: (channel: Channel, problem: string) => void) {
  let speaking: SpeechSynthesisUtterance | null = null
  let watchdog: number | undefined
  let vibrating = false

  function silence() {
    if (!speaking) return
    speaking = null
    window.clearTimeout(watchdog)
    try { speechApi()?.cancel() } catch { /* Best effort on suspension. */ }
  }

  function stopVibration() {
    if (!vibrating) return
    vibrating = false
    try { if (hasVibration()) navigator.vibrate(0) } catch { /* Device unavailable. */ }
  }

  function speak(text: string, preferences: Preferences) {
    if (speaking || document.hidden || preferences.muted || preferences.volume === 0) return false
    const api = speechApi()
    const voice = localVoice(api, preferences.language)
    if (!api || !voice) return false
    try {
      // Do not enqueue behind unrelated speech or fall back to a default voice.
      if (api.speaking || api.pending || api.paused) {
        report('voice','Speech busy or paused. Try the voice test.')
        return false
      }
      const line = new SpeechSynthesisUtterance(text)
      line.voice = voice
      line.lang = voice.lang
      line.volume = preferences.volume
      line.rate = preferences.rate
      line.onend = () => {
        if (speaking !== line) return
        window.clearTimeout(watchdog)
        speaking = null
      }
      line.onerror = event => {
        if (speaking !== line) return
        window.clearTimeout(watchdog)
        speaking = null
        report('voice',event.error === 'not-allowed' ? 'Speech blocked. Try the voice test.' : 'Speech failed. Try a local voice test.')
      }
      speaking = line
      watchdog = window.setTimeout(() => {
        if (speaking !== line) return
        silence()
        report('voice','Speech timed out. Try the voice test.')
      }, 14000)
      api.speak(line)
      return true
    } catch {
      silence()
      report('voice','Speech blocked or unavailable.')
      return false
    }
  }

  function vibrate(pattern: number[]) {
    if (!hasVibration() || !pattern.length || document.hidden) return false
    try {
      if (navigator.vibrate(pattern)) {
        vibrating = true
        return true
      }
    } catch { /* Report a rejected device request below. */ }
    report('vibration','Vibration blocked. Check device settings.')
    return false
  }

  return {speak, vibrate, silence, stopVibration, cancel: () => {silence(); stopVibration()}}
}
