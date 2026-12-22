import type { SynthProfile } from '../types/music';

const wavCache = new Map<string, string>();

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function writeString(view: DataView, offset: number, str: string): void {
  for (let i = 0; i < str.length; i += 1) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}

/**
 * Generates a warm, studio-textured polyphonic ambient/lo-fi PCM WAV composition
 * for curated tracks so playback, seeking, EQ, and FFT spectrum analysis always work cleanly.
 */
export function getOrCreateSynthWavUrl(trackId: string, durationSec: number, profile: SynthProfile): string {
  const existing = wavCache.get(trackId);
  if (existing) return existing;

  const sampleRate = 22050;
  const clampedDuration = Math.max(20, Math.min(180, Math.round(durationSec)));
  const totalSamples = sampleRate * clampedDuration;
  const numChannels = 1;
  const bitsPerSample = 16;
  const dataByteLength = totalSamples * numChannels * (bitsPerSample / 8);

  const buffer = new ArrayBuffer(44 + dataByteLength);
  const view = new DataView(buffer);

  writeString(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataByteLength, true);
  writeString(view, 8, 'WAVE');
  writeString(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * (bitsPerSample / 8), true);
  view.setUint16(32, numChannels * (bitsPerSample / 8), true);
  view.setUint16(34, bitsPerSample, true);
  writeString(view, 36, 'data');
  view.setUint32(40, dataByteLength, true);

  const beatSec = 60 / profile.bpm;
  const chordDurationSec = beatSec * 4;
  const chords = profile.chordProgression;

  let offset = 44;
  for (let i = 0; i < totalSamples; i += 1) {
    const t = i / sampleRate;
    const chordIdx = Math.floor(t / chordDurationSec) % chords.length;
    const chordLocalT = t % chordDurationSec;
    const chord = chords[chordIdx];

    // Smooth Rhodes-style bell attack and warm decay per chord bar
    const attack = Math.min(1, chordLocalT / 0.08);
    const release = Math.min(1, (chordDurationSec - chordLocalT) / 0.35);
    const chordEnv = attack * release * (0.65 + 0.35 * Math.exp(-chordLocalT * 0.7));

    let sample = 0;

    // Warm polyphonic chord voices
    for (let v = 0; v < chord.length; v += 1) {
      const freq = midiToFreq(chord[v]);
      const fundamental = Math.sin(2 * Math.PI * freq * t);
      const secondHarmonic = Math.sin(2 * Math.PI * freq * 2 * t) * 0.25 * profile.brightness;
      const thirdHarmonic = Math.sin(2 * Math.PI * freq * 3 * t) * 0.08 * profile.brightness;
      sample += (fundamental + secondHarmonic + thirdHarmonic) * (1 / chord.length);
    }
    sample *= chordEnv * 0.52;

    // Deep sub-bass root pulse
    const rootMidi = chord[0] - 12;
    const bassFreq = midiToFreq(rootMidi);
    const beatLocal = t % beatSec;
    const bassEnv = Math.min(1, beatLocal / 0.02) * Math.exp(-beatLocal * 1.6);
    sample += Math.sin(2 * Math.PI * bassFreq * t) * bassEnv * 0.28;

    // Subtle arpeggiated shimmer note
    const stepDur = beatSec / Math.max(1, profile.pulseDensity);
    const stepIdx = Math.floor(t / stepDur);
    const stepLocal = t % stepDur;
    const arpNote = chord[stepIdx % chord.length] + 12;
    const arpFreq = midiToFreq(arpNote);
    const arpEnv = Math.min(1, stepLocal / 0.015) * Math.exp(-stepLocal * 5.2);
    sample += Math.sin(2 * Math.PI * arpFreq * t) * arpEnv * 0.14 * profile.brightness;

    // Soft brushed kick / pulse on downbeats
    const barBeat = Math.floor(t / beatSec) % 4;
    if (barBeat === 0 || barBeat === 2) {
      const kickEnv = Math.exp(-beatLocal * 18);
      const kickFreq = 52 + 80 * Math.exp(-beatLocal * 35);
      sample += Math.sin(2 * Math.PI * kickFreq * beatLocal) * kickEnv * 0.22;
    }

    // Master fade in / fade out
    const masterFadeIn = Math.min(1, t / 0.25);
    const masterFadeOut = Math.min(1, (clampedDuration - t) / 0.5);
    const finalSample = Math.max(-0.95, Math.min(0.95, sample * masterFadeIn * masterFadeOut));

    view.setInt16(offset, Math.round(finalSample * 32767), true);
    offset += 2;
  }

  const blob = new Blob([buffer], { type: 'audio/wav' });
  const objectUrl = URL.createObjectURL(blob);
  wavCache.set(trackId, objectUrl);
  return objectUrl;
}
