import type { LyricLine } from '../types/music.ts';

const LRC_TIMESTAMP_RE = /\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g;

export function parseLrc(lrcText: string | null | undefined): LyricLine[] {
  if (!lrcText || !lrcText.trim()) return [];

  const lines: LyricLine[] = [];
  const rawLines = lrcText.split(/\r?\n/);

  for (const rawLine of rawLines) {
    const timestamps: number[] = [];
    let match: RegExpExecArray | null;
    LRC_TIMESTAMP_RE.lastIndex = 0;

    while ((match = LRC_TIMESTAMP_RE.exec(rawLine)) !== null) {
      const minutes = Number(match[1]);
      const seconds = Number(match[2]);
      const fractionRaw = match[3] ?? '0';
      const fraction =
        fractionRaw.length === 1
          ? Number(fractionRaw) / 10
          : fractionRaw.length === 2
            ? Number(fractionRaw) / 100
            : Number(fractionRaw) / 1000;

      timestamps.push(minutes * 60 + seconds + fraction);
    }

    if (timestamps.length === 0) continue;

    const text = rawLine.replace(LRC_TIMESTAMP_RE, '').trim();
    if (!text) continue;

    for (const time of timestamps) {
      lines.push({ time, text });
    }
  }

  return lines.sort((a, b) => a.time - b.time);
}

export function parsePlainLyrics(plainText: string | null | undefined): string[] {
  if (!plainText || !plainText.trim()) return [];
  return plainText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

export function getActiveLyricIndex(lines: LyricLine[], currentTime: number): number {
  if (lines.length === 0) return -1;
  if (currentTime < lines[0].time) return -1;

  let low = 0;
  let high = lines.length - 1;
  let result = 0;

  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    if (lines[mid].time <= currentTime + 0.12) {
      result = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  return result;
}

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatLrcTime(seconds: number): string {
  const clamped = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const mins = Math.floor(clamped / 60);
  const secs = Math.floor(clamped % 60);
  return `[${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}.00]`;
}

export function extractSongMetadata(
  rawTitle: string,
  rawArtist: string
): { cleanTitle: string; cleanArtist: string; embeddedArtist: string | null } {
  let title = rawTitle
    .replace(/[\u{1F300}-\u{1FAFF}]/gu, '')
    .replace(
      /\s*[\(\[][^\)\]]*(?:official|audio|video|lirik|terjemahan|lyrics?|hd|hq|4k|explicit|8d|sped\s*up|slowed|reverb|acoustic|cover|remix|refix|flip|edit|kbps|version|extended|live)[^\)\]]*[\)\]]/gi,
      ''
    )
    .replace(/\s*\[[A-Za-z0-9_-]{8,14}\]\s*/g, ' ')
    .replace(/\s*(?:\||\/\/)\s*.*$/g, '')
    .trim();

  let artist = rawArtist.replace(/\s*-\s*Topic$/i, '').trim();
  let embeddedArtist: string | null = null;

  const dashIdx = title.indexOf(' - ');
  if (dashIdx > 1 && dashIdx < title.length - 3) {
    const leftArtist = title.slice(0, dashIdx).trim();
    const rightTitle = title.slice(dashIdx + 3).trim();
    if (leftArtist && rightTitle) {
      embeddedArtist = leftArtist;
      if (
        !artist ||
        artist === 'YouTube Artist' ||
        artist.toLowerCase().includes('clouds') ||
        artist.toLowerCase().includes('vibes') ||
        artist.toLowerCase().includes('music')
      ) {
        artist = leftArtist;
      } else if (
        leftArtist.toLowerCase().includes(artist.toLowerCase()) ||
        artist.toLowerCase().includes(leftArtist.toLowerCase())
      ) {
        artist = leftArtist;
      }
      title = rightTitle;
    }
  }

  title = title
    .replace(/\s*(?:\(|\[)?(?:feat\.?|ft\.?|featuring)\s+[^)\]]+(?:\)|\])?/gi, '')
    .replace(/\s*\([^)]*\)\s*/g, ' ')
    .replace(/\s*\[[^\]]*\]\s*/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();

  return {
    cleanTitle: title || rawTitle.trim(),
    cleanArtist: embeddedArtist ?? (artist || rawArtist.trim()),
    embeddedArtist,
  };
}

export function getLyricsSearchCandidates(rawTitle: string, rawArtist: string): string[] {
  const { cleanTitle, cleanArtist, embeddedArtist } = extractSongMetadata(rawTitle, rawArtist);
  const rawBare = cleanTitle.replace(/\s+(?:remix|refix|slowed|reverb|sped\s*up|cover)$/i, '').trim();
  const candidates = [
    `${cleanTitle} ${embeddedArtist ?? cleanArtist}`.trim(),
    `${rawBare} ${rawArtist.replace(/\s*-\s*Topic$/i, '').trim()}`.trim(),
    rawBare,
    cleanTitle,
  ].filter((q) => q.length >= 2);

  return Array.from(new Set(candidates));
}
