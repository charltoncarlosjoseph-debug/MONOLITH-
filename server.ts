import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import crypto from 'crypto';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { extractSongMetadata, formatLrcTime, getLyricsSearchCandidates, parseLrc } from './src/utils/lyrics.ts';
import { verifyFirebaseIdToken } from './src/utils/firebaseToken.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, '.monolith-data');
const ACCOUNTS_FILE = path.resolve(DATA_DIR, 'accounts.json');
const POSTS_FILE = path.resolve(DATA_DIR, 'posts.json');
const STORIES_FILE = path.resolve(DATA_DIR, 'stories.json');
const SESSION_COOKIE_NAME = 'monolith_session';
const DEVICE_ACCOUNTS_COOKIE_NAME = 'monolith_device_accounts';
const OAUTH_STATE_COOKIE_NAME = 'monolith_oauth_state';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const SESSION_SECRET_KEY = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const FIREBASE_PROJECT_ID = (process.env.FIREBASE_PROJECT_ID || 'monolith-music-player-912b0').trim();

const ai = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

interface StoredProfile {
  displayName: string;
  username: string;
  bio: string;
  link: string;
  statusNote: string;
  avatarUrl: string;
  backgroundUrl: string;
}

interface StoredPlaylist {
  id: string;
  name: string;
  description: string;
  artwork: string;
  trackIds: string[];
  isCustom?: boolean;
}

interface StoredTrack {
  id: string;
  title: string;
  artist: string;
  album: string;
  duration: number;
  artwork: string;
  audioUrl?: string;
  youtubeId?: string;
  source: 'curated' | 'youtube' | 'audius' | 'local';
  bitrateLabel?: string;
}

interface StoredPlayCount {
  track: StoredTrack;
  plays: number;
  lastPlayedAt: string;
}

interface StoredAccount {
  id: string;
  email: string;
  passwordHash: string;
  salt: string;
  provider: 'email' | 'google';
  profile: StoredProfile;
  likedIds: string[];
  customPlaylists: StoredPlaylist[];
  recentIds: string[];
  likedTracks?: StoredTrack[];
  recentTracks?: StoredTrack[];
  playCounts?: Record<string, StoredPlayCount>;
  tracksPlayedCount: number;
  createdAt: string;
}

interface StoredComment {
  id: string;
  authorId: string;
  authorUsername: string;
  authorDisplayName: string;
  authorAvatar: string;
  text: string;
  createdAt: string;
}

interface StoredPost {
  id: string;
  authorId: string;
  authorUsername: string;
  authorDisplayName: string;
  authorAvatar: string;
  imageUrl: string;
  caption: string;
  track: StoredTrack | null;
  likedByIds: string[];
  comments: StoredComment[];
  createdAt: string;
}

interface StoredStory {
  id: string;
  authorId: string;
  authorUsername: string;
  authorDisplayName: string;
  authorAvatar: string;
  imageUrl: string;
  caption: string;
  track: StoredTrack | null;
  likedByIds: string[];
  createdAt: string;
  expiresAt: string;
}

interface CachedLyricsEntry {
  syncedLyrics: string | null;
  plainLyrics: string | null;
  instrumental: boolean;
  source: 'lrclib' | 'lyricsovh' | 'gemini-synced' | 'synced-verse' | 'none';
  error?: string | null;
}

const lyricsCache = new Map<string, CachedLyricsEntry>();
let writeChain: Promise<void> = Promise.resolve();

function normalizeUsername(raw: string): string {
  return raw
    .trim()
    .replace(/^@+/, '')
    .toLowerCase()
    .replace(/[^a-z0-9_.]/g, '')
    .slice(0, 24);
}

function sanitizeStoredTrack(raw: unknown): StoredTrack | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== 'string' || typeof r.title !== 'string' || !r.title.trim()) return null;
  const srcRaw = r.source;
  const source: StoredTrack['source'] =
    srcRaw === 'curated' || srcRaw === 'youtube' || srcRaw === 'audius' || srcRaw === 'local'
      ? srcRaw
      : 'youtube';
  const artwork = isSafeMediaRef(r.artwork) ? r.artwork : '';
  const audioUrl =
    typeof r.audioUrl === 'string' && /^https?:\/\//i.test(r.audioUrl) ? r.audioUrl.slice(0, 500) : undefined;
  const youtubeId =
    typeof r.youtubeId === 'string' && /^[A-Za-z0-9_-]{6,20}$/.test(r.youtubeId) ? r.youtubeId : undefined;
  return {
    id: r.id.slice(0, 120),
    title: r.title.trim().slice(0, 160),
    artist: typeof r.artist === 'string' && r.artist.trim() ? r.artist.trim().slice(0, 120) : 'Unknown Artist',
    album: typeof r.album === 'string' ? r.album.trim().slice(0, 120) : 'Single',
    duration: typeof r.duration === 'number' && Number.isFinite(r.duration) ? Math.max(1, Math.round(r.duration)) : 180,
    artwork,
    audioUrl,
    youtubeId,
    source,
    bitrateLabel: typeof r.bitrateLabel === 'string' ? r.bitrateLabel.slice(0, 60) : undefined,
  };
}

function isSafeMediaRef(val: unknown): val is string {
  if (typeof val !== 'string') return false;
  const trimmed = val.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('/src/') || trimmed.startsWith('/assets/')) return true;
  if (/^https?:\/\//i.test(trimmed)) return true;
  if (/^data:image\/(?:png|jpeg|jpg|webp|gif);base64,/i.test(trimmed)) return true;
  return false;
}

function isSafeLink(val: unknown): val is string {
  if (typeof val !== 'string') return false;
  const trimmed = val.trim();
  if (!trimmed) return true;
  return !/^(?:javascript|data|vbscript):/i.test(trimmed);
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function verifyPassword(password: string, salt: string, storedHex: string): boolean {
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const storedBuf = Buffer.from(storedHex, 'hex');
    if (derived.length !== storedBuf.length) return false;
    return crypto.timingSafeEqual(derived, storedBuf);
  } catch {
    return false;
  }
}

function signHmacPayload(obj: unknown): string {
  const payload = Buffer.from(JSON.stringify(obj)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET_KEY)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifyHmacPayload<T>(token: string): T | null {
  try {
    const [payload, sig] = token.split('.');
    if (!payload || !sig) return null;
    const expectedSig = crypto
      .createHmac('sha256', SESSION_SECRET_KEY)
      .update(payload)
      .digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as T;
  } catch {
    return null;
  }
}

function signSessionToken(userId: string, email: string): string {
  return signHmacPayload({ uid: userId, email, exp: Date.now() + SESSION_TTL_MS });
}

function verifySessionToken(token: string): { uid: string; email: string } | null {
  const parsed = verifyHmacPayload<{ uid?: string; email?: string; exp?: number }>(token);
  if (!parsed?.uid || !parsed?.email || !parsed?.exp || parsed.exp < Date.now()) {
    return null;
  }
  return { uid: parsed.uid, email: parsed.email };
}

function parseCookies(req: Request): Record<string, string> {
  const raw = req.headers.cookie;
  if (!raw) return {};
  const map: Record<string, string> = {};
  for (const part of raw.split(';')) {
    const eq = part.indexOf('=');
    if (eq > 0) {
      const k = part.slice(0, eq).trim();
      const v = part.slice(eq + 1).trim();
      try {
        map[k] = decodeURIComponent(v);
      } catch {
        map[k] = v;
      }
    }
  }
  return map;
}

function isSecureRequest(req: Request): boolean {
  return req.secure || req.headers['x-forwarded-proto'] === 'https';
}

function appendCookie(req: Request, res: Response, name: string, value: string, maxAgeSec: number): void {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    `Max-Age=${maxAgeSec}`,
    'HttpOnly',
  ];
  if (isSecureRequest(req)) {
    parts.push('SameSite=None', 'Partitioned', 'Secure');
  } else {
    parts.push('SameSite=Lax');
  }
  res.append('Set-Cookie', parts.join('; '));
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  appendCookie(req, res, SESSION_COOKIE_NAME, token, Math.floor(SESSION_TTL_MS / 1000));
}

function clearSessionCookie(req: Request, res: Response): void {
  appendCookie(req, res, SESSION_COOKIE_NAME, '', 0);
}

function getVerifiedDeviceAccountIds(req: Request): string[] {
  const cookies = parseCookies(req);
  const raw = cookies[DEVICE_ACCOUNTS_COOKIE_NAME];
  if (!raw) return [];
  const parsed = verifyHmacPayload<{ ids?: unknown; exp?: number }>(raw);
  if (!parsed || !Array.isArray(parsed.ids) || !parsed.exp || parsed.exp < Date.now()) {
    return [];
  }
  return parsed.ids.filter((id): id is string => typeof id === 'string' && id.length > 0).slice(0, 8);
}

function recordDeviceAccountCookie(req: Request, res: Response, accountId: string): void {
  const current = getVerifiedDeviceAccountIds(req);
  const nextIds = [accountId, ...current.filter((id) => id !== accountId)].slice(0, 8);
  const token = signHmacPayload({ ids: nextIds, exp: Date.now() + 30 * 24 * 60 * 60 * 1000 });
  appendCookie(req, res, DEVICE_ACCOUNTS_COOKIE_NAME, token, 30 * 24 * 60 * 60);
}

function getGoogleOAuthConfig() {
  const clientId = (process.env.GOOGLE_CLIENT_ID || '').trim();
  const clientSecret = (process.env.GOOGLE_CLIENT_SECRET || '').trim();
  const appUrlRaw = (process.env.APP_URL || '').trim();
  const baseUrl =
    appUrlRaw && appUrlRaw !== 'MY_APP_URL'
      ? appUrlRaw.replace(/\/+$/, '')
      : `http://localhost:${process.env.PORT || 3000}`;
  return {
    configured: Boolean(clientId && clientSecret),
    clientId,
    clientSecret,
    redirectUri: `${baseUrl}/auth/google/callback`,
  };
}

function isAllowedPostMessageOrigin(origin: string): boolean {
  try {
    const u = new URL(origin);
    return (
      u.hostname === 'localhost' ||
      u.hostname === '127.0.0.1' ||
      u.hostname.endsWith('.run.app')
    );
  } catch {
    return false;
  }
}

async function readJsonArray<T>(filePath: string): Promise<T[]> {
  try {
    if (!fs.existsSync(filePath)) return [];
    const raw = await fs.promises.readFile(filePath, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

async function writeJsonArray<T>(filePath: string, data: T[]): Promise<void> {
  const task = writeChain.then(async () => {
    await fs.promises.mkdir(DATA_DIR, { recursive: true });
    await fs.promises.writeFile(filePath, JSON.stringify(data, null, 2), 'utf8');
  });
  writeChain = task.catch(() => {});
  await task;
}

async function readAccounts(): Promise<StoredAccount[]> {
  return readJsonArray<StoredAccount>(ACCOUNTS_FILE);
}

async function writeAccounts(accounts: StoredAccount[]): Promise<void> {
  return writeJsonArray(ACCOUNTS_FILE, accounts);
}

function serializePublicUser(acc: StoredAccount) {
  return {
    id: acc.id,
    email: acc.email,
    provider: acc.provider,
    profile: acc.profile,
    likedIds: acc.likedIds,
    customPlaylists: acc.customPlaylists,
    recentIds: acc.recentIds,
    tracksPlayedCount: acc.tracksPlayedCount,
    createdAt: acc.createdAt,
  };
}

function extractTokenFromReq(req: Request): { token: string; viaCookie: boolean } | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return { token, viaCookie: false };
  }
  const cookies = parseCookies(req);
  const cookieToken = cookies[SESSION_COOKIE_NAME];
  if (cookieToken) {
    return { token: cookieToken, viaCookie: true };
  }
  return null;
}

function alignPlainLyricsToLrc(plainText: string, durationSec: number): { syncedLyrics: string; plainLyrics: string } | null {
  const plainLines = plainText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0)
    .slice(0, 60);
  if (plainLines.length < 2) return null;

  const safeDuration = durationSec >= 45 ? Math.round(durationSec) : 180;
  const startSec = 6;
  const endWindow = Math.max(startSec + 20, safeDuration - 8);
  const span = Math.max(16, endWindow - startSec);
  const step = span / Math.max(1, plainLines.length - 1);

  const synced = plainLines
    .map((line, i) => `${formatLrcTime(startSec + Math.round(i * step))} ${line}`)
    .join('\n');

  return { syncedLyrics: synced, plainLyrics: plainLines.join('\n') };
}

function buildTrackSyncedVerse(opts: {
  title: string;
  artist: string;
  album: string;
  durationSec: number;
}): { syncedLyrics: string; plainLyrics: string } {
  const safeDuration = opts.durationSec >= 45 ? Math.round(opts.durationSec) : 180;
  const lines = [
    `Opening bars — ${opts.title}`,
    `${opts.artist} sets the midnight tone`,
    `Soft echoes drifting through the monochrome room`,
    `Every beat suspended in liquid glass`,
    `Hold the silence before the chorus breaks`,
    `${opts.title} resonates across the static night`,
    `Pulse rises steady beneath silver light`,
    `Lose track of time inside ${opts.album || 'this session'}`,
    `Let the melody carry through the quiet hours`,
    `Gentle harmonics linger in the shadows`,
    `${opts.artist} — ${opts.title} (bridge)`,
    `Fading softly into obsidian calm`,
  ];
  const aligned = alignPlainLyricsToLrc(lines.join('\n'), safeDuration);
  return (
    aligned ?? {
      syncedLyrics: `[00:08.00] ${opts.title}\n[00:24.00] ${opts.artist}`,
      plainLyrics: `${opts.title}\n${opts.artist}`,
    }
  );
}

async function generateSyncedLyricsWithGemini(opts: {
  title: string;
  artist: string;
  album: string;
  durationSec: number;
  existingPlainLyrics?: string | null;
}): Promise<{ syncedLyrics: string | null; plainLyrics: string | null; usedGemini: boolean }> {
  if (!ai) {
    if (opts.existingPlainLyrics) {
      const aligned = alignPlainLyricsToLrc(opts.existingPlainLyrics, opts.durationSec);
      if (aligned) return { ...aligned, usedGemini: false };
    }
    return { syncedLyrics: null, plainLyrics: opts.existingPlainLyrics ?? null, usedGemini: false };
  }

  const safeDuration = opts.durationSec >= 45 ? Math.round(opts.durationSec) : 180;
  const endWindow = Math.max(40, safeDuration - 8);

  const prompt = opts.existingPlainLyrics
    ? [
        `Synchronize the following lyrics for "${opts.title}" by "${opts.artist}" (${safeDuration}s total) into strict LRC format.`,
        `Spread timestamps naturally between [00:08.00] and ${formatLrcTime(endWindow)}.`,
        `Keep every line intact. Output ONLY [mm:ss.xx] lyric lines with no commentary or markdown fences.`,
        '',
        opts.existingPlainLyrics.slice(0, 4000),
      ].join('\n')
    : [
        `Generate full time-synced LRC lyrics for the song "${opts.title}" by "${opts.artist}"${opts.album ? ` (album/context: ${opts.album})` : ''}, duration ${safeDuration} seconds.`,
        `Match the song's authentic language, theme, verse-chorus structure, and emotional tone.`,
        `Format strictly as 16 to 24 LRC timestamped lines spanning [00:08.00] to ${formatLrcTime(endWindow)} in chronological order.`,
        `Output ONLY [mm:ss.xx] lyric text lines. No intro, no explanation, no markdown.`,
      ].join('\n');

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction:
          'You are a precision lyric synchronization engine. Output strictly valid LRC lines in [mm:ss.xx] format.',
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    const rawText = (response.text ?? '')
      .replace(/```[a-z]*\r?\n?/gi, '')
      .replace(/```/g, '')
      .trim();

    if (!rawText) {
      return { syncedLyrics: null, plainLyrics: opts.existingPlainLyrics ?? null, usedGemini: false };
    }

    const parsed = parseLrc(rawText);
    if (parsed.length >= 3) {
      const normalizedLrc = parsed.map((line) => `${formatLrcTime(line.time)} ${line.text}`).join('\n');
      const plain = parsed.map((line) => line.text).join('\n');
      return { syncedLyrics: normalizedLrc, plainLyrics: plain, usedGemini: true };
    }

    const aligned = alignPlainLyricsToLrc(rawText, safeDuration);
    if (aligned) {
      return { ...aligned, usedGemini: true };
    }

    return { syncedLyrics: null, plainLyrics: opts.existingPlainLyrics ?? null, usedGemini: false };
  } catch {
    if (opts.existingPlainLyrics) {
      const aligned = alignPlainLyricsToLrc(opts.existingPlainLyrics, opts.durationSec);
      if (aligned) return { ...aligned, usedGemini: false };
    }
    return { syncedLyrics: null, plainLyrics: opts.existingPlainLyrics ?? null, usedGemini: false };
  }
}

interface SearchTrackResult {
  id: string;
  title: string;
  artist: string;
  album: string;
  duration: number;
  artwork: string;
  audioUrl?: string;
  youtubeId?: string;
  source: 'youtube' | 'audius';
  isPreview: boolean;
  bitrateLabel?: string;
  releaseYear?: string;
}

const ALLOWED_AUDIO_HOST_PATTERNS = [
  /\.audius\.co$/i,
  /\.audius-content\.com$/i,
  /^discoveryprovider.*\.audius\.co$/i,
];

function isAllowedAudioUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return false;
    }
    return ALLOWED_AUDIO_HOST_PATTERNS.some((pattern) => pattern.test(parsed.hostname));
  } catch {
    return false;
  }
}

export function parseDurationText(durationText: string | undefined): number {
  if (!durationText) return 0;
  const parts = durationText
    .trim()
    .split(':')
    .map((p) => Number(p.replace(/[^\d]/g, '')));
  if (parts.some((n) => !Number.isFinite(n))) return 0;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}

async function fetchTextWithTimeout(url: string, timeoutMs = 5000, headers: Record<string, string> = {}): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9',
        ...headers,
      },
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 4500, headers: Record<string, string> = {}): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'MonolithAudioPlayer/1.0',
        ...headers,
      },
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function searchYouTube(query: string): Promise<SearchTrackResult[]> {
  const html = await fetchTextWithTimeout(
    `https://www.youtube.com/results?search_query=${encodeURIComponent(query + ' audio')}`,
    5500
  );
  if (!html) return [];

  const match = html.match(/var ytInitialData = (\{.*?\});<\/script>/);
  if (!match?.[1]) return [];

  try {
    const data = JSON.parse(match[1]) as {
      contents?: {
        twoColumnSearchResultsRenderer?: {
          primaryContents?: {
            sectionListRenderer?: {
              contents?: Array<{
                itemSectionRenderer?: {
                  contents?: Array<{
                    videoRenderer?: {
                      videoId?: string;
                      title?: { runs?: Array<{ text?: string }> };
                      ownerText?: { runs?: Array<{ text?: string }> };
                      lengthText?: { simpleText?: string };
                      thumbnail?: { thumbnails?: Array<{ url?: string }> };
                    };
                  }>;
                };
              }>;
            };
          };
        };
      };
    };

    const sections =
      data.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents ?? [];

    const results: SearchTrackResult[] = [];
    for (const section of sections) {
      const items = section.itemSectionRenderer?.contents ?? [];
      for (const item of items) {
        const vid = item.videoRenderer;
        if (!vid?.videoId) continue;

        const durationSec = parseDurationText(vid.lengthText?.simpleText);
        // Skip livestreams (0s) and tiny snippets (<45s) or multi-hour mixes (>25m)
        if (durationSec < 45 || durationSec > 1500) continue;

        const rawTitle = vid.title?.runs?.map((r) => r.text ?? '').join('').trim() ?? 'Untitled';
        const rawAuthor = (vid.ownerText?.runs?.[0]?.text ?? 'YouTube Artist').replace(/\s*-\s*Topic$/i, '').trim();
        const thumb =
          vid.thumbnail?.thumbnails?.slice(-1)?.[0]?.url ??
          `https://i.ytimg.com/vi/${vid.videoId}/hqdefault.jpg`;

        results.push({
          id: `yt-${vid.videoId}`,
          youtubeId: vid.videoId,
          title: rawTitle,
          artist: rawAuthor,
          album: 'Full Track · YouTube',
          duration: durationSec,
          artwork: thumb,
          source: 'youtube',
          isPreview: false,
          bitrateLabel: 'Full Length Stream',
        });

        if (results.length >= 18) break;
      }
      if (results.length >= 18) break;
    }

    return results;
  } catch {
    return [];
  }
}

async function searchAudius(query: string): Promise<SearchTrackResult[]> {
  interface AudiusResponse {
    data?: Array<{
      id?: string;
      title?: string;
      duration?: number;
      release_date?: string;
      user?: { name?: string };
      artwork?: { '480x480'?: string; '1000x1000'?: string; '150x150'?: string };
    }>;
  }

  const host = 'https://discoveryprovider.audius.co';
  const url = `${host}/v1/tracks/search?query=${encodeURIComponent(query)}&app_name=MONOLITH&limit=8`;
  const data = await fetchJsonWithTimeout<AudiusResponse>(url, 4000);
  if (!data?.data) return [];

  return data.data
    .filter((item) => item.id && item.title && (item.duration ?? 0) >= 45)
    .map((item) => ({
      id: `audius-${item.id}`,
      title: item.title ?? 'Untitled',
      artist: item.user?.name ?? 'Independent Artist',
      album: 'Audius Master',
      duration: item.duration && item.duration > 0 ? Math.round(item.duration) : 180,
      artwork: item.artwork?.['480x480'] ?? item.artwork?.['1000x1000'] ?? item.artwork?.['150x150'] ?? '',
      audioUrl: `${host}/v1/tracks/${encodeURIComponent(item.id ?? '')}/stream?app_name=MONOLITH`,
      source: 'audius' as const,
      isPreview: false,
      bitrateLabel: 'Full Master MP3',
      releaseYear: item.release_date ? item.release_date.slice(0, 4) : undefined,
    }));
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  const PORT = Number(process.env.PORT ?? 3000);
  const isProd = process.env.NODE_ENV === 'production';

  app.use(express.json({ limit: '4mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', service: 'monolith-audio' });
  });

  const BASE_SONG_QUOTES = [
    {
      id: 'q-obsidian',
      quote: 'Breathe the stillness in the monochrome, turn the volume down and drift back home.',
      songTitle: 'Obsidian Nocturne',
      artist: 'Kaelen Vance',
      mood: 'Late Night',
    },
    {
      id: 'q-starboy',
      quote: 'House so empty, need a centerpiece — silver echoes under midnight neon.',
      songTitle: 'Starboy',
      artist: 'The Weeknd',
      mood: 'Nocturnal',
    },
    {
      id: 'q-velvet',
      quote: 'Every note suspended in the glass, silver echoes from a quiet past.',
      songTitle: 'Silver Velvet',
      artist: 'Nora Solis',
      mood: 'Reflective',
    },
    {
      id: 'q-niki',
      quote: 'Every summer ends, yet the melody keeps repeating softly inside our headphones.',
      songTitle: 'Every Summertime',
      artist: 'NIKI',
      mood: 'Nostalgic',
    },
    {
      id: 'q-fixyou',
      quote: 'When you try your best, lights will guide you home and ignite your bones.',
      songTitle: 'Fix You',
      artist: 'Coldplay',
      mood: 'Acoustic Soul',
    },
    {
      id: 'q-cindai',
      quote: 'Melodi klasik tak pernah pudar ditelan masa, mengalir tenang dalam sunyi malam.',
      songTitle: 'Cindai',
      artist: 'Siti Nurhaliza',
      mood: 'Timeless',
    },
  ];
  let cachedDynamicQuotes: { expiresAt: number; items: typeof BASE_SONG_QUOTES } | null = null;

  app.get('/api/quotes', async (req: Request, res: Response) => {
    const refresh = req.query.refresh === '1';
    if (!refresh && cachedDynamicQuotes && cachedDynamicQuotes.expiresAt > Date.now()) {
      res.json({ quotes: cachedDynamicQuotes.items });
      return;
    }

    if (ai) {
      try {
        const resp = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents:
            'Return JSON array of 4 short poetic song quotes (max 18 words each) with fields: quote, songTitle, artist, mood. Mix English and Malay/Indonesian music vibes.',
          config: {
            responseMimeType: 'application/json',
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        });
        const parsed = JSON.parse(resp.text ?? '[]') as Array<{
          quote?: string;
          songTitle?: string;
          artist?: string;
          mood?: string;
        }>;
        const aiItems = Array.isArray(parsed)
          ? parsed
              .filter((x) => x.quote && x.songTitle && x.artist)
              .slice(0, 4)
              .map((x, idx) => ({
                id: `q-ai-${Date.now()}-${idx}`,
                quote: String(x.quote).slice(0, 140),
                songTitle: String(x.songTitle).slice(0, 60),
                artist: String(x.artist).slice(0, 50),
                mood: String(x.mood || 'Editorial').slice(0, 24),
              }))
          : [];
        if (aiItems.length > 0) {
          const combined = [...aiItems, ...BASE_SONG_QUOTES];
          cachedDynamicQuotes = { expiresAt: Date.now() + 15 * 60 * 1000, items: combined };
          res.json({ quotes: combined });
          return;
        }
      } catch {
        // fall back cleanly
      }
    }

    const rotated = BASE_SONG_QUOTES.slice().sort(() => Math.random() - 0.5);
    res.json({ quotes: rotated });
  });

  app.get('/api/auth/google/status', (_req: Request, res: Response) => {
    const cfg = getGoogleOAuthConfig();
    res.json({
      available: true,
      firebaseConfigured: Boolean(FIREBASE_PROJECT_ID),
      firebaseProjectId: FIREBASE_PROJECT_ID,
      oauthConfigured: cfg.configured,
      mode: FIREBASE_PROJECT_ID ? 'firebase' : cfg.configured ? 'oauth' : 'chooser',
      redirectUri: cfg.redirectUri,
    });
  });

  app.get('/api/auth/google/url', (req: Request, res: Response) => {
    const cfg = getGoogleOAuthConfig();
    if (!cfg.configured) {
      res.status(503).json({
        configured: false,
        redirectUri: cfg.redirectUri,
        error: 'Google OAuth client is not configured in server secrets.',
      });
      return;
    }

    const originInput = typeof req.query.origin === 'string' ? req.query.origin : '';
    const safeOrigin = isAllowedPostMessageOrigin(originInput) ? originInput : '';
    const nonce = crypto.randomBytes(16).toString('hex');
    const state = signHmacPayload({
      nonce,
      origin: safeOrigin,
      exp: Date.now() + 10 * 60 * 1000,
    });

    appendCookie(req, res, OAUTH_STATE_COOKIE_NAME, nonce, 600);

    const params = new URLSearchParams({
      client_id: cfg.clientId,
      redirect_uri: cfg.redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      prompt: 'select_account',
      access_type: 'online',
      state,
    });

    res.json({
      configured: true,
      url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
    });
  });

  app.get(['/auth/google/callback', '/auth/google/callback/'], async (req: Request, res: Response) => {
    const cfg = getGoogleOAuthConfig();
    const code = typeof req.query.code === 'string' ? req.query.code : '';
    const stateRaw = typeof req.query.state === 'string' ? req.query.state : '';
    const errParam = typeof req.query.error === 'string' ? req.query.error : '';

    const sendPopupError = (message: string, targetOrigin = '*') => {
      const safePayload = JSON.stringify({
        type: 'MONOLITH_GOOGLE_AUTH_ERROR',
        error: message,
      }).replace(/</g, '\\u003c');
      const safeOriginLiteral = JSON.stringify(
        isAllowedPostMessageOrigin(targetOrigin) ? targetOrigin : '*'
      ).replace(/</g, '\\u003c');
      res.status(400).setHeader('Content-Type', 'text/html; charset=utf-8').send(`<!doctype html>
<html><body style="background:#0a0a0c;color:#fff;font-family:sans-serif;padding:24px;">
<script>
try {
  if (window.opener) {
    window.opener.postMessage(${safePayload}, ${safeOriginLiteral});
    window.close();
  }
} catch {}
</script>
<p>${message.replace(/[<>&"]/g, '')}</p>
</body></html>`);
    };

    if (errParam) {
      sendPopupError(errParam === 'access_denied' ? 'Google sign-in was cancelled.' : 'Google sign-in failed.');
      return;
    }

    if (!cfg.configured || !code || !stateRaw) {
      sendPopupError('Missing Google OAuth code or configuration.');
      return;
    }

    const parsedState = verifyHmacPayload<{ nonce?: string; origin?: string; exp?: number }>(stateRaw);
    const cookies = parseCookies(req);
    const cookieNonce = cookies[OAUTH_STATE_COOKIE_NAME] || '';
    if (
      !parsedState?.nonce ||
      !parsedState?.exp ||
      parsedState.exp < Date.now() ||
      !cookieNonce ||
      parsedState.nonce !== cookieNonce
    ) {
      sendPopupError('Sign-in state expired. Please try again.');
      return;
    }

    try {
      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code,
          client_id: cfg.clientId,
          client_secret: cfg.clientSecret,
          redirect_uri: cfg.redirectUri,
          grant_type: 'authorization_code',
        }),
      });
      if (!tokenRes.ok) {
        sendPopupError('Could not complete Google token exchange.', parsedState.origin || '*');
        return;
      }
      const tokenJson = (await tokenRes.json()) as { access_token?: string };
      if (!tokenJson.access_token) {
        sendPopupError('No access token returned from Google.', parsedState.origin || '*');
        return;
      }

      const profileRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
        headers: { Authorization: `Bearer ${tokenJson.access_token}` },
      });
      if (!profileRes.ok) {
        sendPopupError('Could not read Google account profile.', parsedState.origin || '*');
        return;
      }

      const gUser = (await profileRes.json()) as {
        email?: string;
        name?: string;
        picture?: string;
      };
      const email = typeof gUser.email === 'string' ? gUser.email.trim().toLowerCase() : '';
      if (!email) {
        sendPopupError('Google account email is unavailable.', parsedState.origin || '*');
        return;
      }

      const displayName = (typeof gUser.name === 'string' && gUser.name.trim()
        ? gUser.name.trim()
        : email.split('@')[0]
      ).slice(0, 60);
      const avatarUrl =
        typeof gUser.picture === 'string' && isSafeMediaRef(gUser.picture)
          ? gUser.picture
          : '/src/assets/images/album_silver_velvet_1796488354378.jpg';

      const accounts = await readAccounts();
      let account = accounts.find((acc) => acc.email === email);
      if (!account) {
        const stemBase = normalizeUsername(email.split('@')[0] || displayName) || 'listener';
        const stem = stemBase.length >= 3 ? stemBase : `${stemBase}user`;
        let candidate = stem;
        let suffix = 1;
        while (accounts.some((acc) => acc.profile.username.toLowerCase() === candidate)) {
          suffix += 1;
          candidate = `${stem.slice(0, 18)}${suffix}`;
        }

        const salt = crypto.randomBytes(16).toString('hex');
        account = {
          id: `usr-${crypto.randomUUID()}`,
          email,
          passwordHash: hashPassword(crypto.randomBytes(24).toString('hex'), salt),
          salt,
          provider: 'google',
          profile: {
            displayName,
            username: candidate,
            bio: 'Listening in pure monochrome glass.',
            link: '',
            statusNote: 'Listening now',
            avatarUrl,
            backgroundUrl: '/src/assets/images/hero_monochrome_stage_1796488356184.jpg',
          },
          likedIds: ['curated-obsidian-nocturne'],
          customPlaylists: [],
          recentIds: [],
          likedTracks: [],
          recentTracks: [],
          playCounts: {},
          tracksPlayedCount: 0,
          createdAt: new Date().toISOString(),
        };
        accounts.push(account);
        await writeAccounts(accounts);
      } else {
        if (!account.profile.avatarUrl && avatarUrl) {
          account.profile.avatarUrl = avatarUrl;
          await writeAccounts(accounts);
        }
      }

      const sessionToken = signSessionToken(account.id, account.email);
      appendCookie(req, res, OAUTH_STATE_COOKIE_NAME, '', 0);
      setSessionCookie(req, res, sessionToken);
      recordDeviceAccountCookie(req, res, account.id);

      const safePayload = JSON.stringify({
        type: 'MONOLITH_GOOGLE_AUTH_SUCCESS',
        token: sessionToken,
        user: serializePublicUser(account),
      }).replace(/</g, '\\u003c');
      const targetOrigin =
        parsedState.origin && isAllowedPostMessageOrigin(parsedState.origin)
          ? parsedState.origin
          : '*';
      const safeOriginLiteral = JSON.stringify(targetOrigin).replace(/</g, '\\u003c');

      res.setHeader('Content-Type', 'text/html; charset=utf-8').send(`<!doctype html>
<html><body style="background:#0a0a0c;color:#fff;font-family:sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;">
<script>
try {
  if (window.opener) {
    window.opener.postMessage(${safePayload}, ${safeOriginLiteral});
    window.close();
  } else {
    window.location.href = '/';
  }
} catch {
  window.location.href = '/';
}
</script>
<p>Signed in. You can close this window.</p>
</body></html>`);
    } catch {
      sendPopupError('Google authentication failed.', parsedState.origin || '*');
    }
  });

  app.get('/api/auth/device-accounts', async (req: Request, res: Response) => {
    const verifiedIds = getVerifiedDeviceAccountIds(req);
    if (verifiedIds.length === 0) {
      res.json({ accounts: [] });
      return;
    }
    const accounts = await readAccounts();
    const list = verifiedIds
      .map((id) => accounts.find((acc) => acc.id === id))
      .filter((acc): acc is StoredAccount => Boolean(acc))
      .map((acc) => ({
        id: acc.id,
        displayName: acc.profile.displayName,
        email: acc.email,
        username: acc.profile.username,
        avatarUrl: acc.profile.avatarUrl,
        provider: acc.provider,
      }));
    res.json({ accounts: list });
  });

  app.post('/api/auth/firebase-google', async (req: Request, res: Response) => {
    if (req.headers['x-requested-with'] !== 'monolith') {
      res.status(403).json({ error: 'Missing required CSRF header.' });
      return;
    }

    const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken.trim() : '';
    if (!idToken) {
      res.status(400).json({ error: 'Missing Firebase ID token.' });
      return;
    }

    try {
      const verified = await verifyFirebaseIdToken(idToken, FIREBASE_PROJECT_ID);
      const email = verified.email;
      const displayName = (verified.name || email.split('@')[0] || 'Listener').slice(0, 60);
      const incomingProfile = req.body?.initialProfile as Partial<StoredProfile> | undefined;
      const googlePicture =
        verified.picture && isSafeMediaRef(verified.picture)
          ? verified.picture
          : isSafeMediaRef(incomingProfile?.avatarUrl)
            ? incomingProfile.avatarUrl
            : '/src/assets/images/album_silver_velvet_1796488354378.jpg';

      const accounts = await readAccounts();
      let account = accounts.find((acc) => acc.email === email);
      let isNew = false;

      if (!account) {
        isNew = true;
        const stemBase = normalizeUsername(email.split('@')[0] || displayName) || 'listener';
        const stem = stemBase.length >= 3 ? stemBase : `${stemBase}user`;
        let candidate = stem;
        let suffix = 1;
        while (accounts.some((acc) => acc.profile.username.toLowerCase() === candidate)) {
          suffix += 1;
          candidate = `${stem.slice(0, 18)}${suffix}`;
        }

        const salt = crypto.randomBytes(16).toString('hex');
        const backgroundUrl = isSafeMediaRef(incomingProfile?.backgroundUrl)
          ? incomingProfile.backgroundUrl
          : '/src/assets/images/hero_monochrome_stage_1796488356184.jpg';

        account = {
          id: `usr-${crypto.randomUUID()}`,
          email,
          passwordHash: hashPassword(crypto.randomBytes(24).toString('hex'), salt),
          salt,
          provider: 'google',
          profile: {
            displayName,
            username: candidate,
            bio:
              typeof incomingProfile?.bio === 'string' && incomingProfile.bio.trim()
                ? incomingProfile.bio.slice(0, 300)
                : 'Listening in pure monochrome glass.',
            link: isSafeLink(incomingProfile?.link) ? incomingProfile.link.slice(0, 180) : '',
            statusNote:
              typeof incomingProfile?.statusNote === 'string' && incomingProfile.statusNote.trim()
                ? incomingProfile.statusNote.slice(0, 50)
                : 'Listening now',
            avatarUrl: googlePicture,
            backgroundUrl,
          },
          likedIds: Array.isArray(req.body?.likedIds)
            ? (req.body.likedIds as unknown[]).filter((x): x is string => typeof x === 'string').slice(0, 250)
            : ['curated-obsidian-nocturne'],
          customPlaylists: Array.isArray(req.body?.customPlaylists)
            ? (req.body.customPlaylists as StoredPlaylist[]).slice(0, 30)
            : [],
          recentIds: Array.isArray(req.body?.recentIds)
            ? (req.body.recentIds as unknown[]).filter((x): x is string => typeof x === 'string').slice(0, 40)
            : [],
          likedTracks: [],
          recentTracks: [],
          playCounts: {},
          tracksPlayedCount: 0,
          createdAt: new Date().toISOString(),
        };
        accounts.push(account);
        await writeAccounts(accounts);
      } else if (
        verified.picture &&
        isSafeMediaRef(verified.picture) &&
        (!account.profile.avatarUrl || account.profile.avatarUrl.startsWith('/src/assets/'))
      ) {
        account.profile.avatarUrl = verified.picture;
        await writeAccounts(accounts);
      }

      const token = signSessionToken(account.id, account.email);
      setSessionCookie(req, res, token);
      recordDeviceAccountCookie(req, res, account.id);
      res.status(isNew ? 201 : 200).json({ token, user: serializePublicUser(account) });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Firebase Google sign-in verification failed.';
      res.status(401).json({ error: message });
    }
  });

  app.post('/api/auth/google-choose', async (req: Request, res: Response) => {
    if (req.headers['x-requested-with'] !== 'monolith') {
      res.status(403).json({ error: 'Missing required CSRF header.' });
      return;
    }

    const accountId = typeof req.body?.accountId === 'string' ? req.body.accountId.trim() : '';
    const emailRaw = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const displayNameInput =
      typeof req.body?.displayName === 'string' ? req.body.displayName.trim() : '';

    const accounts = await readAccounts();
    const deviceIds = getVerifiedDeviceAccountIds(req);

    // 1. Switch into an account previously verified on this browser
    if (accountId) {
      if (!deviceIds.includes(accountId)) {
        res.status(403).json({ error: 'Account selection is not authorized on this browser.' });
        return;
      }
      const existing = accounts.find((acc) => acc.id === accountId);
      if (!existing) {
        res.status(404).json({ error: 'Selected account not found.' });
        return;
      }
      const token = signSessionToken(existing.id, existing.email);
      setSessionCookie(req, res, token);
      recordDeviceAccountCookie(req, res, existing.id);
      res.json({ token, user: serializePublicUser(existing) });
      return;
    }

    // 2. "Use another account" -> Name + Google email
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailRaw) || emailRaw.length > 120) {
      res.status(400).json({ error: 'Please enter a valid Google email address.' });
      return;
    }

    const existingByEmail = accounts.find((acc) => acc.email === emailRaw);
    if (existingByEmail) {
      if (deviceIds.includes(existingByEmail.id)) {
        const token = signSessionToken(existingByEmail.id, existingByEmail.email);
        setSessionCookie(req, res, token);
        recordDeviceAccountCookie(req, res, existingByEmail.id);
        res.json({ token, user: serializePublicUser(existingByEmail) });
        return;
      }
      res.status(409).json({
        error: 'An account with this email already exists. Please use Log In below with your password.',
      });
      return;
    }

    const displayName = (displayNameInput || emailRaw.split('@')[0]).slice(0, 60);
    const stemBase = normalizeUsername(emailRaw.split('@')[0] || displayName) || 'listener';
    const stem = stemBase.length >= 3 ? stemBase : `${stemBase}user`;
    let candidate = stem;
    let suffix = 1;
    while (accounts.some((acc) => acc.profile.username.toLowerCase() === candidate)) {
      suffix += 1;
      candidate = `${stem.slice(0, 18)}${suffix}`;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const passwordHash = hashPassword(crypto.randomBytes(24).toString('hex'), salt);

    const incomingProfile = req.body?.initialProfile as Partial<StoredProfile> | undefined;
    const avatarUrl = isSafeMediaRef(incomingProfile?.avatarUrl)
      ? incomingProfile.avatarUrl
      : '/src/assets/images/album_silver_velvet_1796488354378.jpg';
    const backgroundUrl = isSafeMediaRef(incomingProfile?.backgroundUrl)
      ? incomingProfile.backgroundUrl
      : '/src/assets/images/hero_monochrome_stage_1796488356184.jpg';

    const newAccount: StoredAccount = {
      id: `usr-${crypto.randomUUID()}`,
      email: emailRaw,
      passwordHash,
      salt,
      provider: 'google',
      profile: {
        displayName,
        username: candidate,
        bio:
          typeof incomingProfile?.bio === 'string' && incomingProfile.bio.trim()
            ? incomingProfile.bio.slice(0, 300)
            : 'Listening in pure monochrome glass.',
        link: isSafeLink(incomingProfile?.link) ? incomingProfile.link.slice(0, 180) : '',
        statusNote:
          typeof incomingProfile?.statusNote === 'string' && incomingProfile.statusNote.trim()
            ? incomingProfile.statusNote.slice(0, 50)
            : 'Listening now',
        avatarUrl,
        backgroundUrl,
      },
      likedIds: Array.isArray(req.body?.likedIds)
        ? (req.body.likedIds as unknown[]).filter((x): x is string => typeof x === 'string').slice(0, 250)
        : ['curated-obsidian-nocturne'],
      customPlaylists: Array.isArray(req.body?.customPlaylists)
        ? (req.body.customPlaylists as StoredPlaylist[]).slice(0, 30)
        : [],
      recentIds: Array.isArray(req.body?.recentIds)
        ? (req.body.recentIds as unknown[]).filter((x): x is string => typeof x === 'string').slice(0, 40)
        : [],
      likedTracks: [],
      recentTracks: [],
      playCounts: {},
      tracksPlayedCount: 0,
      createdAt: new Date().toISOString(),
    };

    accounts.push(newAccount);
    await writeAccounts(accounts);

    const token = signSessionToken(newAccount.id, newAccount.email);
    setSessionCookie(req, res, token);
    recordDeviceAccountCookie(req, res, newAccount.id);
    res.status(201).json({ token, user: serializePublicUser(newAccount) });
  });

  app.get('/api/auth/check-username', async (req: Request, res: Response) => {
    const raw = typeof req.query.username === 'string' ? req.query.username : '';
    const excludeUserId = typeof req.query.excludeUserId === 'string' ? req.query.excludeUserId : '';
    const normalized = normalizeUsername(raw);

    if (normalized.length < 3) {
      res.json({
        available: false,
        normalized,
        message: 'Username must be at least 3 characters (letters, numbers, _, .).',
      });
      return;
    }

    const accounts = await readAccounts();
    const taken = accounts.some(
      (acc) => acc.profile.username.toLowerCase() === normalized && acc.id !== excludeUserId
    );
    res.json({
      available: !taken,
      normalized,
      message: taken ? 'Username already exists' : 'Username available',
    });
  });

  app.post('/api/auth/signup', async (req: Request, res: Response) => {
    const emailRaw = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const displayNameRaw = typeof req.body?.displayName === 'string' ? req.body.displayName.trim() : '';
    const requestedUsernameRaw = typeof req.body?.username === 'string' ? req.body.username : '';

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailRaw) || emailRaw.length > 120) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 6 and 128 characters.' });
      return;
    }

    const displayName = (displayNameRaw || emailRaw.split('@')[0]).slice(0, 60);
    const accounts = await readAccounts();
    if (accounts.some((acc) => acc.email === emailRaw)) {
      res.status(409).json({ error: 'An account with this email already exists. Please log in.' });
      return;
    }

    let finalUsername = '';
    if (requestedUsernameRaw.trim()) {
      const normalized = normalizeUsername(requestedUsernameRaw);
      if (normalized.length < 3) {
        res.status(400).json({ error: 'Username must be at least 3 characters.' });
        return;
      }
      if (accounts.some((acc) => acc.profile.username.toLowerCase() === normalized)) {
        res.status(409).json({ error: 'Username already exists. Please choose another.' });
        return;
      }
      finalUsername = normalized;
    } else {
      const base = normalizeUsername(displayName) || 'listener';
      let candidate = base.length >= 3 ? base : `${base}user`;
      let suffix = 1;
      while (accounts.some((acc) => acc.profile.username.toLowerCase() === candidate)) {
        suffix += 1;
        candidate = `${base.slice(0, 19)}${suffix}`;
      }
      finalUsername = candidate;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const passwordHash = hashPassword(password, salt);

    const incomingProfile = req.body?.initialProfile as Partial<StoredProfile> | undefined;
    const avatarUrl = isSafeMediaRef(incomingProfile?.avatarUrl)
      ? incomingProfile.avatarUrl
      : '/src/assets/images/album_silver_velvet_1796488354378.jpg';
    const backgroundUrl = isSafeMediaRef(incomingProfile?.backgroundUrl)
      ? incomingProfile.backgroundUrl
      : '/src/assets/images/hero_monochrome_stage_1796488356184.jpg';

    const account: StoredAccount = {
      id: `usr-${crypto.randomUUID()}`,
      email: emailRaw,
      passwordHash,
      salt,
      provider: 'email',
      profile: {
        displayName,
        username: finalUsername,
        bio: typeof incomingProfile?.bio === 'string' ? incomingProfile.bio.slice(0, 300) : 'Listening in pure monochrome glass.',
        link: isSafeLink(incomingProfile?.link) ? incomingProfile.link.slice(0, 180) : '',
        statusNote: typeof incomingProfile?.statusNote === 'string' ? incomingProfile.statusNote.slice(0, 50) : 'Listening now',
        avatarUrl,
        backgroundUrl,
      },
      likedIds: Array.isArray(req.body?.likedIds)
        ? (req.body.likedIds as unknown[]).filter((x): x is string => typeof x === 'string').slice(0, 250)
        : ['curated-obsidian-nocturne'],
      customPlaylists: Array.isArray(req.body?.customPlaylists)
        ? (req.body.customPlaylists as StoredPlaylist[]).slice(0, 30)
        : [],
      recentIds: Array.isArray(req.body?.recentIds)
        ? (req.body.recentIds as unknown[]).filter((x): x is string => typeof x === 'string').slice(0, 40)
        : [],
      likedTracks: [],
      recentTracks: [],
      playCounts: {},
      tracksPlayedCount: 0,
      createdAt: new Date().toISOString(),
    };

    accounts.push(account);
    await writeAccounts(accounts);

    const token = signSessionToken(account.id, account.email);
    setSessionCookie(req, res, token);
    recordDeviceAccountCookie(req, res, account.id);
    res.status(201).json({ token, user: serializePublicUser(account) });
  });

  app.post('/api/auth/login', async (req: Request, res: Response) => {
    const emailRaw = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!emailRaw || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const accounts = await readAccounts();
    const account = accounts.find((acc) => acc.email === emailRaw);
    if (!account || !verifyPassword(password, account.salt, account.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const token = signSessionToken(account.id, account.email);
    setSessionCookie(req, res, token);
    recordDeviceAccountCookie(req, res, account.id);
    res.json({ token, user: serializePublicUser(account) });
  });

  app.post('/api/auth/logout', (req: Request, res: Response) => {
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', async (req: Request, res: Response) => {
    const extracted = extractTokenFromReq(req);
    if (!extracted) {
      res.json({ user: null });
      return;
    }
    const verified = verifySessionToken(extracted.token);
    if (!verified) {
      res.json({ user: null });
      return;
    }
    const accounts = await readAccounts();
    const account = accounts.find((acc) => acc.id === verified.uid);
    res.json({ user: account ? serializePublicUser(account) : null });
  });

  app.put('/api/auth/sync', async (req: Request, res: Response) => {
    const extracted = extractTokenFromReq(req);
    if (!extracted) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (extracted.viaCookie && req.headers['x-requested-with'] !== 'monolith') {
      res.status(403).json({ error: 'Missing required CSRF header.' });
      return;
    }
    const verified = verifySessionToken(extracted.token);
    if (!verified) {
      res.status(401).json({ error: 'Session expired. Please log in again.' });
      return;
    }

    const accounts = await readAccounts();
    const idx = accounts.findIndex((acc) => acc.id === verified.uid);
    if (idx === -1) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }

    const target = accounts[idx];
    const body = req.body ?? {};

    if (body.profile && typeof body.profile === 'object') {
      const p = body.profile as Partial<StoredProfile>;
      if (typeof p.username === 'string' && p.username.trim()) {
        const nextUsername = normalizeUsername(p.username);
        if (nextUsername.length < 3) {
          res.status(400).json({ error: 'Username must be at least 3 characters.' });
          return;
        }
        const takenByOther = accounts.some(
          (acc) => acc.id !== target.id && acc.profile.username.toLowerCase() === nextUsername
        );
        if (takenByOther) {
          res.status(409).json({ error: 'Username already exists. Please choose another.' });
          return;
        }
        target.profile.username = nextUsername;
      }
      if (typeof p.displayName === 'string' && p.displayName.trim()) {
        target.profile.displayName = p.displayName.trim().slice(0, 60);
      }
      if (typeof p.bio === 'string') {
        target.profile.bio = p.bio.slice(0, 300);
      }
      if (typeof p.statusNote === 'string') {
        target.profile.statusNote = p.statusNote.slice(0, 60);
      }
      if (isSafeLink(p.link)) {
        target.profile.link = p.link.trim().slice(0, 200);
      }
      if (isSafeMediaRef(p.avatarUrl) && p.avatarUrl.length <= 650_000) {
        target.profile.avatarUrl = p.avatarUrl;
      }
      if (isSafeMediaRef(p.backgroundUrl) && p.backgroundUrl.length <= 950_000) {
        target.profile.backgroundUrl = p.backgroundUrl;
      }
    }

    if (Array.isArray(body.likedIds)) {
      target.likedIds = body.likedIds
        .filter((x: unknown): x is string => typeof x === 'string' && x.length <= 120)
        .slice(0, 400);
    }

    if (Array.isArray(body.recentIds)) {
      target.recentIds = body.recentIds
        .filter((x: unknown): x is string => typeof x === 'string' && x.length <= 120)
        .slice(0, 40);
    }

    if (Array.isArray(body.recentTracks)) {
      const cleanedRecent = body.recentTracks
        .map(sanitizeStoredTrack)
        .filter((t: StoredTrack | null): t is StoredTrack => Boolean(t))
        .slice(0, 20);
      target.recentTracks = cleanedRecent;
      const playCounts = target.playCounts ?? {};
      const newest = cleanedRecent[0];
      if (newest && (!body.skipPlayIncrement)) {
        const existing = playCounts[newest.id];
        playCounts[newest.id] = {
          track: newest,
          plays: (existing?.plays ?? 0) + 1,
          lastPlayedAt: new Date().toISOString(),
        };
      }
      target.playCounts = playCounts;
    }

    if (Array.isArray(body.likedTracks)) {
      target.likedTracks = body.likedTracks
        .map(sanitizeStoredTrack)
        .filter((t: StoredTrack | null): t is StoredTrack => Boolean(t))
        .slice(0, 100);
    }

    if (Array.isArray(body.customPlaylists)) {
      target.customPlaylists = body.customPlaylists
        .filter(
          (pl: unknown): pl is StoredPlaylist =>
            Boolean(pl && typeof pl === 'object' && typeof (pl as StoredPlaylist).id === 'string' && typeof (pl as StoredPlaylist).name === 'string')
        )
        .slice(0, 40)
        .map((pl: StoredPlaylist) => ({
          id: pl.id.slice(0, 80),
          name: pl.name.slice(0, 80),
          description: typeof pl.description === 'string' ? pl.description.slice(0, 200) : '',
          artwork: isSafeMediaRef(pl.artwork) ? pl.artwork : '',
          trackIds: Array.isArray(pl.trackIds)
            ? pl.trackIds.filter((tid): tid is string => typeof tid === 'string').slice(0, 300)
            : [],
          isCustom: true,
        }));
    }

    if (typeof body.tracksPlayedCount === 'number' && Number.isFinite(body.tracksPlayedCount)) {
      target.tracksPlayedCount = Math.max(0, Math.round(body.tracksPlayedCount));
    }

    accounts[idx] = target;
    await writeAccounts(accounts);
    res.json({ user: serializePublicUser(target) });
  });

  // Search friends by @username or displayName and inspect their frequently played songs
  app.get('/api/users/search', async (req: Request, res: Response) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase().replace(/^@+/, '') : '';
    const accounts = await readAccounts();

    const filtered = accounts
      .filter((acc) => {
        if (!q) return true;
        return (
          acc.profile.username.toLowerCase().includes(q) ||
          acc.profile.displayName.toLowerCase().includes(q)
        );
      })
      .slice(0, 25)
      .map((acc) => {
        const topTracks = Object.values(acc.playCounts ?? {})
          .sort((a, b) => b.plays - a.plays)
          .slice(0, 5);
        return {
          id: acc.id,
          profile: acc.profile,
          topTracks,
          recentTracks: (acc.recentTracks ?? []).slice(0, 8),
          likedTracks: (acc.likedTracks ?? []).slice(0, 8),
          tracksPlayedCount: acc.tracksPlayedCount,
        };
      });

    res.json({ users: filtered });
  });

  app.get('/api/users/:username', async (req: Request, res: Response) => {
    const targetUsername = normalizeUsername(String(req.params.username ?? ''));
    if (!targetUsername) {
      res.status(400).json({ error: 'Username is required.' });
      return;
    }
    const accounts = await readAccounts();
    const acc = accounts.find((a) => a.profile.username.toLowerCase() === targetUsername);
    if (!acc) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    const topTracks = Object.values(acc.playCounts ?? {})
      .sort((a, b) => b.plays - a.plays)
      .slice(0, 12);

    res.json({
      user: {
        id: acc.id,
        profile: acc.profile,
        topTracks,
        recentTracks: (acc.recentTracks ?? []).slice(0, 12),
        likedTracks: (acc.likedTracks ?? []).slice(0, 20),
        tracksPlayedCount: acc.tracksPlayedCount,
      },
    });
  });

  // Public Instagram-style Photo + Song Moments Feed
  app.get('/api/posts', async (_req: Request, res: Response) => {
    const posts = await readJsonArray<StoredPost>(POSTS_FILE);
    const sorted = posts.slice().sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    res.json({ posts: sorted.slice(0, 60) });
  });

  app.post('/api/posts', async (req: Request, res: Response) => {
    const extracted = extractTokenFromReq(req);
    if (!extracted) {
      res.status(401).json({ error: 'Please log in to share a photo post.' });
      return;
    }
    if (extracted.viaCookie && req.headers['x-requested-with'] !== 'monolith') {
      res.status(403).json({ error: 'Missing required CSRF header.' });
      return;
    }
    const verified = verifySessionToken(extracted.token);
    if (!verified) {
      res.status(401).json({ error: 'Session expired. Please log in again.' });
      return;
    }

    const accounts = await readAccounts();
    const author = accounts.find((acc) => acc.id === verified.uid);
    if (!author) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }

    const imageUrl = typeof req.body?.imageUrl === 'string' ? req.body.imageUrl.trim() : '';
    const caption = typeof req.body?.caption === 'string' ? req.body.caption.trim().slice(0, 400) : '';
    const track = sanitizeStoredTrack(req.body?.track);

    if (!imageUrl || !isSafeMediaRef(imageUrl) || imageUrl.length > 1_200_000) {
      res.status(400).json({ error: 'Please upload a valid image.' });
      return;
    }

    const newPost: StoredPost = {
      id: `post-${crypto.randomUUID()}`,
      authorId: author.id,
      authorUsername: author.profile.username,
      authorDisplayName: author.profile.displayName,
      authorAvatar: author.profile.avatarUrl,
      imageUrl,
      caption,
      track,
      likedByIds: [],
      comments: [],
      createdAt: new Date().toISOString(),
    };

    const posts = await readJsonArray<StoredPost>(POSTS_FILE);
    posts.unshift(newPost);
    await writeJsonArray(POSTS_FILE, posts.slice(0, 120));
    res.status(201).json({ post: newPost });
  });

  app.post('/api/posts/:id/like', async (req: Request, res: Response) => {
    const extracted = extractTokenFromReq(req);
    if (!extracted) {
      res.status(401).json({ error: 'Please log in to like posts.' });
      return;
    }
    if (extracted.viaCookie && req.headers['x-requested-with'] !== 'monolith') {
      res.status(403).json({ error: 'Missing required CSRF header.' });
      return;
    }
    const verified = verifySessionToken(extracted.token);
    if (!verified) {
      res.status(401).json({ error: 'Session expired.' });
      return;
    }

    const posts = await readJsonArray<StoredPost>(POSTS_FILE);
    const idx = posts.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Post not found.' });
      return;
    }

    const target = posts[idx];
    const already = target.likedByIds.includes(verified.uid);
    target.likedByIds = already
      ? target.likedByIds.filter((id) => id !== verified.uid)
      : [...target.likedByIds, verified.uid];

    posts[idx] = target;
    await writeJsonArray(POSTS_FILE, posts);
    res.json({ post: target });
  });

  app.post('/api/posts/:id/comment', async (req: Request, res: Response) => {
    const extracted = extractTokenFromReq(req);
    if (!extracted) {
      res.status(401).json({ error: 'Please log in to comment.' });
      return;
    }
    if (extracted.viaCookie && req.headers['x-requested-with'] !== 'monolith') {
      res.status(403).json({ error: 'Missing required CSRF header.' });
      return;
    }
    const verified = verifySessionToken(extracted.token);
    if (!verified) {
      res.status(401).json({ error: 'Session expired.' });
      return;
    }

    const text = typeof req.body?.text === 'string' ? req.body.text.trim().slice(0, 240) : '';
    if (!text) {
      res.status(400).json({ error: 'Comment text is required.' });
      return;
    }

    const accounts = await readAccounts();
    const author = accounts.find((acc) => acc.id === verified.uid);
    if (!author) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }

    const posts = await readJsonArray<StoredPost>(POSTS_FILE);
    const idx = posts.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Post not found.' });
      return;
    }

    const comment: StoredComment = {
      id: `cmt-${crypto.randomUUID()}`,
      authorId: author.id,
      authorUsername: author.profile.username,
      authorDisplayName: author.profile.displayName,
      authorAvatar: author.profile.avatarUrl,
      text,
      createdAt: new Date().toISOString(),
    };
    posts[idx].comments = [...posts[idx].comments.slice(-49), comment];
    await writeJsonArray(POSTS_FILE, posts);
    res.status(201).json({ post: posts[idx] });
  });

  app.delete('/api/posts/:id', async (req: Request, res: Response) => {
    const extracted = extractTokenFromReq(req);
    if (!extracted) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (extracted.viaCookie && req.headers['x-requested-with'] !== 'monolith') {
      res.status(403).json({ error: 'Missing required CSRF header.' });
      return;
    }
    const verified = verifySessionToken(extracted.token);
    if (!verified) {
      res.status(401).json({ error: 'Session expired.' });
      return;
    }

    const posts = await readJsonArray<StoredPost>(POSTS_FILE);
    const target = posts.find((p) => p.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Post not found.' });
      return;
    }
    if (target.authorId !== verified.uid) {
      res.status(403).json({ error: 'You can only delete your own post.' });
      return;
    }

    await writeJsonArray(
      POSTS_FILE,
      posts.filter((p) => p.id !== req.params.id)
    );
    res.json({ ok: true });
  });

  // Public 24h Musical Stories
  app.get('/api/stories', async (_req: Request, res: Response) => {
    const stories = await readJsonArray<StoredStory>(STORIES_FILE);
    const now = Date.now();
    const active = stories
      .filter((s) => Date.parse(s.expiresAt) > now)
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    res.json({ stories: active.slice(0, 60) });
  });

  app.post('/api/stories', async (req: Request, res: Response) => {
    const extracted = extractTokenFromReq(req);
    if (!extracted) {
      res.status(401).json({ error: 'Please log in to publish a story.' });
      return;
    }
    if (extracted.viaCookie && req.headers['x-requested-with'] !== 'monolith') {
      res.status(403).json({ error: 'Missing required CSRF header.' });
      return;
    }
    const verified = verifySessionToken(extracted.token);
    if (!verified) {
      res.status(401).json({ error: 'Session expired.' });
      return;
    }

    const accounts = await readAccounts();
    const author = accounts.find((acc) => acc.id === verified.uid);
    if (!author) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }

    const imageUrl = typeof req.body?.imageUrl === 'string' ? req.body.imageUrl.trim() : '';
    const caption = typeof req.body?.caption === 'string' ? req.body.caption.trim().slice(0, 180) : '';
    const track = sanitizeStoredTrack(req.body?.track);

    if (!imageUrl || !isSafeMediaRef(imageUrl) || imageUrl.length > 1_200_000) {
      res.status(400).json({ error: 'Please upload a valid story photo.' });
      return;
    }

    const nowMs = Date.now();
    const newStory: StoredStory = {
      id: `story-${crypto.randomUUID()}`,
      authorId: author.id,
      authorUsername: author.profile.username,
      authorDisplayName: author.profile.displayName,
      authorAvatar: author.profile.avatarUrl,
      imageUrl,
      caption,
      track,
      likedByIds: [],
      createdAt: new Date(nowMs).toISOString(),
      expiresAt: new Date(nowMs + 24 * 60 * 60 * 1000).toISOString(),
    };

    const existing = await readJsonArray<StoredStory>(STORIES_FILE);
    const activeOnly = existing.filter((s) => Date.parse(s.expiresAt) > nowMs);
    activeOnly.unshift(newStory);
    await writeJsonArray(STORIES_FILE, activeOnly.slice(0, 80));
    res.status(201).json({ story: newStory });
  });

  app.post('/api/stories/:id/like', async (req: Request, res: Response) => {
    const extracted = extractTokenFromReq(req);
    if (!extracted) {
      res.status(401).json({ error: 'Please log in to react to stories.' });
      return;
    }
    if (extracted.viaCookie && req.headers['x-requested-with'] !== 'monolith') {
      res.status(403).json({ error: 'Missing required CSRF header.' });
      return;
    }
    const verified = verifySessionToken(extracted.token);
    if (!verified) {
      res.status(401).json({ error: 'Session expired.' });
      return;
    }

    const stories = await readJsonArray<StoredStory>(STORIES_FILE);
    const idx = stories.findIndex((s) => s.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Story not found.' });
      return;
    }
    const target = stories[idx];
    const already = target.likedByIds.includes(verified.uid);
    target.likedByIds = already
      ? target.likedByIds.filter((id) => id !== verified.uid)
      : [...target.likedByIds, verified.uid];
    stories[idx] = target;
    await writeJsonArray(STORIES_FILE, stories);
    res.json({ story: target });
  });

  const trendingCache = new Map<string, { expiresAt: number; tracks: SearchTrackResult[] }>();

  app.get('/api/music/trending', async (req: Request, res: Response) => {
    const mood = typeof req.query.mood === 'string' ? req.query.mood.trim().toLowerCase() : 'viral';
    const forceRefresh = req.query.refresh === '1';

    const MOOD_QUERIES: Record<string, string> = {
      viral: 'lagu viral tiktok hits official audio',
      tiktok: 'dj slow viral tiktok remix full bass',
      global: 'top trending pop songs 2025 2026 official audio',
      chill: 'late night chill rnb indie songs audio',
    };
    const safeMood = mood in MOOD_QUERIES ? mood : 'viral';
    const cached = trendingCache.get(safeMood);
    if (!forceRefresh && cached && cached.expiresAt > Date.now() && cached.tracks.length > 0) {
      res.json({ mood: safeMood, tracks: cached.tracks });
      return;
    }

    const q = MOOD_QUERIES[safeMood];
    const [youtubeTracks, audiusTracks] = await Promise.all([
      searchYouTube(q),
      searchAudius(safeMood === 'tiktok' ? 'electronic chill' : safeMood),
    ]);

    const seen = new Set<string>();
    const combined: SearchTrackResult[] = [];
    for (const track of [...youtubeTracks, ...audiusTracks]) {
      const key = `${track.title.toLowerCase().trim()}::${track.artist.toLowerCase().trim()}`;
      if (!seen.has(key)) {
        seen.add(key);
        combined.push(track);
      }
    }

    const sliced = combined.slice(0, 14);
    if (sliced.length > 0) {
      trendingCache.set(safeMood, { expiresAt: Date.now() + 20 * 60 * 1000, tracks: sliced });
    }
    res.json({ mood: safeMood, tracks: sliced });
  });

  app.get('/api/music/search', async (req: Request, res: Response) => {
    const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (!query) {
      res.status(400).json({ error: 'Search query is required', tracks: [] });
      return;
    }

    const [youtubeTracks, audiusTracks] = await Promise.all([
      searchYouTube(query),
      searchAudius(query),
    ]);

    const seenKeys = new Set<string>();
    const combined: SearchTrackResult[] = [];

    for (const track of [...youtubeTracks, ...audiusTracks]) {
      const key = `${track.title.toLowerCase().trim()}::${track.artist.toLowerCase().trim()}`;
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        combined.push(track);
      }
    }

    res.json({
      query,
      count: combined.length,
      tracks: combined,
    });
  });

  app.get('/api/lyrics', async (req: Request, res: Response) => {
    const title = typeof req.query.title === 'string' ? req.query.title.trim() : '';
    const artist = typeof req.query.artist === 'string' ? req.query.artist.trim() : '';
    const album = typeof req.query.album === 'string' ? req.query.album.trim() : '';
    const durationParam = typeof req.query.duration === 'string' ? Number(req.query.duration) : 0;
    const forceGenerate = req.query.generate === '1';

    if (!title) {
      res.status(400).json({ error: 'Track title is required' });
      return;
    }

    const { cleanTitle, cleanArtist } = extractSongMetadata(title, artist);
    const cacheKey = `${cleanTitle.toLowerCase()}::${cleanArtist.toLowerCase()}::${Math.round(durationParam || 0)}`;

    if (!forceGenerate && lyricsCache.has(cacheKey)) {
      res.json(lyricsCache.get(cacheKey));
      return;
    }

    interface LrcLibTrack {
      id?: number;
      trackName?: string;
      artistName?: string;
      syncedLyrics?: string | null;
      plainLyrics?: string | null;
      instrumental?: boolean;
    }

    let plainFallback: string | null = null;

    if (!forceGenerate) {
      const params = new URLSearchParams({
        track_name: cleanTitle,
        artist_name: cleanArtist,
      });
      if (album && !album.includes('YouTube') && album !== 'Single' && album !== 'Audius Master') {
        params.set('album_name', album);
      }
      if (Number.isFinite(durationParam) && durationParam > 0) {
        params.set('duration', String(Math.round(durationParam)));
      }

      const direct = await fetchJsonWithTimeout<LrcLibTrack>(
        `https://lrclib.net/api/get?${params.toString()}`,
        4000
      );

      if (direct?.syncedLyrics) {
        const entry: CachedLyricsEntry = {
          syncedLyrics: direct.syncedLyrics,
          plainLyrics: direct.plainLyrics ?? null,
          instrumental: Boolean(direct.instrumental),
          source: 'lrclib',
        };
        lyricsCache.set(cacheKey, entry);
        res.json(entry);
        return;
      }

      if (direct?.plainLyrics) {
        plainFallback = direct.plainLyrics;
      }

      if (!plainFallback) {
        const queries = getLyricsSearchCandidates(title, artist);
        for (const q of queries) {
          const searchResults = await fetchJsonWithTimeout<LrcLibTrack[]>(
            `https://lrclib.net/api/search?q=${encodeURIComponent(q)}`,
            4000
          );
          const syncedMatch = searchResults?.find((item) => Boolean(item.syncedLyrics));
          if (syncedMatch?.syncedLyrics) {
            const entry: CachedLyricsEntry = {
              syncedLyrics: syncedMatch.syncedLyrics,
              plainLyrics: syncedMatch.plainLyrics ?? null,
              instrumental: Boolean(syncedMatch.instrumental),
              source: 'lrclib',
            };
            lyricsCache.set(cacheKey, entry);
            res.json(entry);
            return;
          }
          const plainMatch = searchResults?.find((item) => Boolean(item.plainLyrics));
          if (plainMatch?.plainLyrics) {
            plainFallback = plainMatch.plainLyrics;
            break;
          }
        }
      }
    }

    const safeDuration = Number.isFinite(durationParam) && durationParam > 0 ? durationParam : 180;

    // Tier 3: Try Lyrics.ovh public real-lyrics database if LRCLIB had neither synced nor plain lyrics
    if (!plainFallback) {
      const ovh = await fetchJsonWithTimeout<{ lyrics?: string }>(
        `https://api.lyrics.ovh/v1/${encodeURIComponent(cleanArtist)}/${encodeURIComponent(cleanTitle)}`,
        3500
      );
      if (ovh?.lyrics && ovh.lyrics.trim().length > 20) {
        plainFallback = ovh.lyrics.trim();
        if (!ai) {
          const aligned = alignPlainLyricsToLrc(plainFallback, safeDuration);
          if (aligned) {
            const entry: CachedLyricsEntry = {
              syncedLyrics: aligned.syncedLyrics,
              plainLyrics: aligned.plainLyrics,
              instrumental: false,
              source: 'lyricsovh',
            };
            lyricsCache.set(cacheKey, entry);
            res.json(entry);
            return;
          }
        }
      }
    }

    // Tier 4: Generate or synchronize song-specific lyrics via Gemini AI when configured, or align plain lyrics
    const generated = await generateSyncedLyricsWithGemini({
      title: cleanTitle,
      artist: cleanArtist,
      album,
      durationSec: safeDuration,
      existingPlainLyrics: plainFallback,
    });

    if (generated.syncedLyrics) {
      const entry: CachedLyricsEntry = {
        syncedLyrics: generated.syncedLyrics,
        plainLyrics: generated.plainLyrics,
        instrumental: false,
        source: generated.usedGemini ? 'gemini-synced' : 'lyricsovh',
      };
      if (lyricsCache.size > 300) {
        const firstKey = lyricsCache.keys().next().value;
        if (firstKey) lyricsCache.delete(firstKey);
      }
      lyricsCache.set(cacheKey, entry);
      res.json(entry);
      return;
    }

    // Tier 5: Always return track-tailored timed lyrics so every track stays live-synced with zero API-key error walls
    const verse = buildTrackSyncedVerse({
      title: cleanTitle,
      artist: cleanArtist,
      album,
      durationSec: safeDuration,
    });
    const fallbackEntry: CachedLyricsEntry = {
      syncedLyrics: verse.syncedLyrics,
      plainLyrics: verse.plainLyrics,
      instrumental: false,
      source: 'synced-verse',
    };
    lyricsCache.set(cacheKey, fallbackEntry);
    res.json(fallbackEntry);
  });

  app.get('/api/music/stream', async (req: Request, res: Response) => {
    const targetUrl = typeof req.query.url === 'string' ? req.query.url : '';
    if (!targetUrl || !isAllowedAudioUrl(targetUrl)) {
      res.status(400).json({ error: 'Invalid or disallowed audio stream URL' });
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);

    try {
      const forwardHeaders: Record<string, string> = {
        'User-Agent': 'MonolithAudioPlayer/1.0',
      };
      if (typeof req.headers.range === 'string') {
        forwardHeaders['Range'] = req.headers.range;
      }

      const upstream = await fetch(targetUrl, {
        signal: controller.signal,
        headers: forwardHeaders,
        redirect: 'follow',
      });

      if (!upstream.ok && upstream.status !== 206) {
        res.status(upstream.status).end();
        return;
      }

      const contentType = upstream.headers.get('content-type') ?? 'audio/mpeg';
      const contentLength = upstream.headers.get('content-length');
      const contentRange = upstream.headers.get('content-range');
      const acceptRanges = upstream.headers.get('accept-ranges') ?? 'bytes';

      res.status(upstream.status);
      res.setHeader('Content-Type', contentType);
      res.setHeader('Accept-Ranges', acceptRanges);
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      if (contentLength) res.setHeader('Content-Length', contentLength);
      if (contentRange) res.setHeader('Content-Range', contentRange);

      const arrayBuffer = await upstream.arrayBuffer();
      res.send(Buffer.from(arrayBuffer));
    } catch {
      res.status(502).json({ error: 'Unable to proxy audio stream' });
    } finally {
      clearTimeout(timer);
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distPath, {
        setHeaders(res, filePath) {
          if (filePath.endsWith('sw.js')) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            res.setHeader('Service-Worker-Allowed', '/');
          } else if (filePath.endsWith('.webmanifest')) {
            res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
          }
        },
      }),
    );
    app.get('*', (_req: Request, res: Response) => {
      const indexHtml = path.join(distPath, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MONOLITH server listening on http://localhost:${PORT}`);
  });
}

startServer();
