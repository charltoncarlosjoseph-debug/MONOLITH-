export type UiSoundKind = 'tap' | 'switch' | 'success';

const SFX_STORAGE_KEY = 'monolith_ui_sfx_v1';

let sharedCtx: AudioContext | null = null;
let sfxEnabledCache: boolean | null = null;

export function isUiSoundEnabled(): boolean {
  if (sfxEnabledCache !== null) return sfxEnabledCache;
  try {
    const saved = localStorage.getItem(SFX_STORAGE_KEY);
    sfxEnabledCache = saved === null ? true : saved === 'true';
  } catch {
    sfxEnabledCache = true;
  }
  return sfxEnabledCache;
}

export function setUiSoundEnabled(enabled: boolean): void {
  sfxEnabledCache = enabled;
  try {
    localStorage.setItem(SFX_STORAGE_KEY, String(enabled));
  } catch {
    // ignore storage quota
  }
}

function getSoundContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!sharedCtx) {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    sharedCtx = new Ctx();
  }
  if (sharedCtx.state === 'suspended') {
    sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

export function playUiSound(kind: UiSoundKind = 'tap'): void {
  if (!isUiSoundEnabled()) return;
  const ctx = getSoundContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;

    if (kind === 'tap') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1240, now);
      osc.frequency.exponentialRampToValueAtTime(720, now + 0.028);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.042, now + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.036);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.04);
      return;
    }

    if (kind === 'switch') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.exponentialRampToValueAtTime(980, now + 0.045);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.038, now + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.062);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.068);
      return;
    }

    // 'success' — subtle two-note monochrome crystal chime
    const notes = [1046.5, 1567.98];
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.045, t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.17);
    });
  } catch {
    // ignore Web Audio restrictions
  }
}
