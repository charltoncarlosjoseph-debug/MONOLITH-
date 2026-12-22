import type { EqPresetId, RepeatMode } from '../types/music';

export const EQ_PRESETS: Record<EqPresetId, { label: string; bands: [number, number, number, number, number] }> = {
  flat: { label: 'Studio Flat', bands: [0, 0, 0, 0, 0] },
  bass: { label: 'Deep Sub', bands: [6, 4, -1, 1, 2] },
  vocal: { label: 'Vocal Air', bands: [-2, 0, 4, 5, 3] },
  'late-night': { label: 'Late Night', bands: [3, 2, -2, -1, 1] },
  vinyl: { label: 'Warm Tape', bands: [4, 3, 1, -2, -4] },
  custom: { label: 'Custom', bands: [0, 0, 0, 0, 0] },
};

export const EQ_FREQUENCIES = ['60Hz', '230Hz', '910Hz', '3.6kHz', '14kHz'] as const;

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function buildShuffleOrder(length: number, anchorIndex: number, rng: () => number = Math.random): number[] {
  if (length <= 0) return [];
  const safeAnchor = clamp(anchorIndex, 0, length - 1);
  const remaining: number[] = [];
  for (let i = 0; i < length; i += 1) {
    if (i !== safeAnchor) remaining.push(i);
  }
  for (let i = remaining.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [remaining[i], remaining[j]] = [remaining[j], remaining[i]];
  }
  return [safeAnchor, ...remaining];
}

export function getNextTrackIndex(params: {
  queueLength: number;
  currentIndex: number;
  repeatMode: RepeatMode;
  isShuffle: boolean;
  shuffleOrder: number[];
  manualAdvance?: boolean;
}): number {
  const { queueLength, currentIndex, repeatMode, isShuffle, shuffleOrder, manualAdvance = false } = params;
  if (queueLength <= 0) return -1;

  if (repeatMode === 'one' && !manualAdvance) {
    return clamp(currentIndex, 0, queueLength - 1);
  }

  if (isShuffle && shuffleOrder.length === queueLength) {
    const pos = shuffleOrder.indexOf(currentIndex);
    if (pos !== -1) {
      if (pos + 1 < shuffleOrder.length) {
        return shuffleOrder[pos + 1];
      }
      return repeatMode === 'all' ? shuffleOrder[0] : -1;
    }
  }

  if (currentIndex + 1 < queueLength) {
    return currentIndex + 1;
  }

  return repeatMode === 'all' ? 0 : -1;
}

export function getPrevTrackIndex(params: {
  queueLength: number;
  currentIndex: number;
  currentTime: number;
  repeatMode: RepeatMode;
  isShuffle: boolean;
  shuffleOrder: number[];
}): number {
  const { queueLength, currentIndex, currentTime, repeatMode, isShuffle, shuffleOrder } = params;
  if (queueLength <= 0) return -1;

  // Spotify/iOS behavior: pressing previous after >3s restarts the current song
  if (currentTime > 3) {
    return clamp(currentIndex, 0, queueLength - 1);
  }

  if (isShuffle && shuffleOrder.length === queueLength) {
    const pos = shuffleOrder.indexOf(currentIndex);
    if (pos > 0) {
      return shuffleOrder[pos - 1];
    }
    return repeatMode === 'all' ? shuffleOrder[shuffleOrder.length - 1] : shuffleOrder[0];
  }

  if (currentIndex > 0) {
    return currentIndex - 1;
  }

  return repeatMode === 'all' ? queueLength - 1 : 0;
}

export function reorderList<T>(items: T[], fromIndex: number, toIndex: number): T[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= items.length ||
    toIndex >= items.length ||
    fromIndex === toIndex
  ) {
    return items.slice();
  }
  const copy = items.slice();
  const [moved] = copy.splice(fromIndex, 1);
  copy.splice(toIndex, 0, moved);
  return copy;
}

export function extractYouTubeId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
  try {
    const url = new URL(trimmed);
    const host = url.hostname.toLowerCase();
    if (host.includes('youtu.be')) {
      const id = url.pathname.replace(/^\//, '').slice(0, 11);
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (host.includes('youtube.com')) {
      const v = url.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
      const parts = url.pathname.split('/').filter(Boolean);
      const embedIdx = parts.findIndex((p) => p === 'embed' || p === 'shorts' || p === 'live');
      if (embedIdx !== -1 && parts[embedIdx + 1]) {
        const id = parts[embedIdx + 1].slice(0, 11);
        return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
      }
    }
  } catch {
    return null;
  }
  return null;
}
