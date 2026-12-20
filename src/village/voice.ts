// Minimal bilingual voice output for the driver alert demo (Web Speech API).
// Falls back silently when no voice is installed. Vibration where supported.
export type Lang = 'en' | 'hi'

let last = 0
export function say(text: string, lang: Lang, enabled: boolean, urgent = false) {
  if (!enabled) return
  try {
    const api = window.speechSynthesis
    if (!api || typeof SpeechSynthesisUtterance !== 'function') return
    const now = Date.now()
    if (!urgent && now - last < 1200 && api.speaking) return
    if (urgent || api.speaking) api.cancel()
    last = now
    const u = new SpeechSynthesisUtterance(text)
    const code = lang === 'hi' ? 'hi-IN' : 'en-IN'
    const voices = api.getVoices()
    u.voice = voices.find(v => v.lang.replace('_', '-') === code) ?? voices.find(v => v.lang.startsWith(lang)) ?? null
    u.lang = code
    u.rate = lang === 'hi' ? 1 : 1.05
    api.speak(u)
  } catch { /* speech unavailable */ }
}
export function buzz(pattern: number | number[]) {
  try { if (typeof navigator.vibrate === 'function') navigator.vibrate(pattern) } catch { /* unsupported */ }
}
export function beep(freq = 880, ms = 160) {
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    const ctx = new AC(), o = ctx.createOscillator(), g = ctx.createGain()
    o.frequency.value = freq; o.connect(g); g.connect(ctx.destination); g.gain.value = 0.08
    o.start(); o.stop(ctx.currentTime + ms / 1000); o.onended = () => ctx.close()
  } catch { /* audio unavailable */ }
}
