// Keyboard sounds made with the Web Audio API (no audio files to download).

import type { SoundId } from '@/lib/appearance'

let ctx: AudioContext | null = null
let noise: AudioBuffer | null = null

function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AC) return null
    ctx = new AC()
  }
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}

function noiseBuffer(c: AudioContext): AudioBuffer {
  if (noise) return noise
  noise = c.createBuffer(1, Math.floor(c.sampleRate * 0.05), c.sampleRate)
  const d = noise.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3)
  return noise
}

/** One key press: a click for a right key, a duller thud for a wrong one */
export function playKey(sound: SoundId, ok: boolean) {
  if (sound === 'off') return
  const c = audio()
  if (!c) return
  const t = c.currentTime
  const gain = c.createGain()
  gain.connect(c.destination)

  if (sound === 'soft') {
    const osc = c.createOscillator()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(ok ? 1500 + Math.random() * 200 : 220, t)
    gain.gain.setValueAtTime(ok ? 0.05 : 0.08, t)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + (ok ? 0.03 : 0.08))
    osc.connect(gain)
    osc.start(t)
    osc.stop(t + 0.1)
    return
  }

  // Typewriter: a filtered noise burst, lower for a mistake
  const src = c.createBufferSource()
  src.buffer = noiseBuffer(c)
  const filter = c.createBiquadFilter()
  filter.type = 'bandpass'
  filter.frequency.value = ok ? 2400 + Math.random() * 600 : 600
  filter.Q.value = 1.2
  gain.gain.setValueAtTime(ok ? 0.5 : 0.7, t)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.06)
  src.connect(filter)
  filter.connect(gain)
  src.start(t)
}
