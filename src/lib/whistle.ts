// Referee whistle, synthesized with the Web Audio API (no sound file to download).
//
// A pea whistle is a high tone (around 3 kHz) that trills: the pea inside rattles
// about 30 times a second, which wobbles both the pitch and the volume. A little
// band-passed noise adds the breath.

type AudioContextClass = typeof AudioContext

let shared: AudioContext | null = null

function audioContextClass(): AudioContextClass | undefined {
  return window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioContextClass }).webkitAudioContext
}

/**
 * Call during the tap that will lead to a sound. Phones (iOS above all) only let a
 * page start audio from a user gesture; once unlocked here, the whistle can play
 * later, after the server confirms.
 */
export function unlockAudio(): AudioContext | null {
  try {
    const Ctx = audioContextClass()
    if (!Ctx) return null
    shared ??= new Ctx()
    if (shared.state === 'suspended') void shared.resume()
    return shared
  } catch {
    return null
  }
}

/** One blast: `start` and `length` in seconds on the context's clock. */
export function scheduleWhistle(ctx: BaseAudioContext, destination: AudioNode, start: number, length: number, volume = 0.8) {
  const end = start + length
  const pitch = 3000

  const out = ctx.createGain()
  out.gain.setValueAtTime(0, start)
  out.gain.linearRampToValueAtTime(volume, start + 0.03)
  out.gain.setValueAtTime(volume, end - 0.08)
  out.gain.linearRampToValueAtTime(0, end)
  out.connect(destination)

  // Trill: wobbles the volume of the tone and the breath.
  const trill = ctx.createOscillator()
  trill.frequency.value = 32
  const trillDepth = ctx.createGain()
  trillDepth.gain.value = 0.35
  const body = ctx.createGain()
  body.gain.value = 0.65
  trill.connect(trillDepth).connect(body.gain)
  body.connect(out)

  // Tone: starts a bit low and settles, wobbling with the trill.
  const tone = ctx.createOscillator()
  tone.type = 'sine'
  tone.frequency.setValueAtTime(pitch * 0.88, start)
  tone.frequency.exponentialRampToValueAtTime(pitch, start + 0.06)
  const wobble = ctx.createGain()
  wobble.gain.value = 120
  trill.connect(wobble).connect(tone.frequency)
  const toneLevel = ctx.createGain()
  toneLevel.gain.value = 0.8
  tone.connect(toneLevel).connect(body)

  // A softer overtone makes it sound less like a plain beep.
  const overtone = ctx.createOscillator()
  overtone.type = 'sine'
  overtone.frequency.setValueAtTime(pitch * 2 * 0.88, start)
  overtone.frequency.exponentialRampToValueAtTime(pitch * 2, start + 0.06)
  const overtoneWobble = ctx.createGain()
  overtoneWobble.gain.value = 240
  trill.connect(overtoneWobble).connect(overtone.frequency)
  const overtoneLevel = ctx.createGain()
  overtoneLevel.gain.value = 0.08
  overtone.connect(overtoneLevel).connect(body)

  // Breath: noise around the whistle's pitch.
  const samples = Math.ceil(ctx.sampleRate * length)
  const noiseBuffer = ctx.createBuffer(1, samples, ctx.sampleRate)
  const data = noiseBuffer.getChannelData(0)
  for (let i = 0; i < samples; i++) data[i] = Math.random() * 2 - 1
  const noise = ctx.createBufferSource()
  noise.buffer = noiseBuffer
  const band = ctx.createBiquadFilter()
  band.type = 'bandpass'
  band.frequency.value = pitch
  band.Q.value = 3
  const noiseLevel = ctx.createGain()
  noiseLevel.gain.value = 0.25
  noise.connect(band).connect(noiseLevel).connect(body)

  for (const node of [trill, tone, overtone, noise]) {
    node.start(start)
    node.stop(end)
  }
}

/** Kick-off whistle: one long blast. Plays nothing if the browser blocks audio. */
export function playStartWhistle() {
  const ctx = unlockAudio()
  if (!ctx) return
  try {
    scheduleWhistle(ctx, ctx.destination, ctx.currentTime + 0.02, 1)
  } catch {
    // Audio unavailable: the match starts anyway.
  }
}
