export type TrackSource = 'curated' | 'youtube' | 'audius' | 'local';

export interface SynthProfile {
  keyRootMidi: number;
  chordProgression: number[][];
  bpm: number;
  brightness: number;
  pulseDensity: number;
}

export interface Track {
  id: string;
  title: string;
  artist: string;
  album: string;
  duration: number;
  artwork: string;
  audioUrl?: string;
  youtubeId?: string;
  source: TrackSource;
  isPreview?: boolean;
  releaseYear?: string;
  bitrateLabel?: string;
  syncedLyrics?: string | null;
  plainLyrics?: string | null;
  lyricsSource?: 'curated' | 'lrclib' | 'lyricsovh' | 'gemini-synced' | 'synced-verse' | 'none';
  lyricsError?: string | null;
  synthProfile?: SynthProfile;
}

export interface PlayCountTrack {
  track: Track;
  plays: number;
  lastPlayedAt: string;
}

export interface PublicFriendProfile {
  id: string;
  profile: UserProfile;
  topTracks: PlayCountTrack[];
  recentTracks: Track[];
  likedTracks: Track[];
  tracksPlayedCount: number;
}

export interface SocialComment {
  id: string;
  authorId: string;
  authorUsername: string;
  authorDisplayName: string;
  authorAvatar: string;
  text: string;
  createdAt: string;
}

export interface SocialPost {
  id: string;
  authorId: string;
  authorUsername: string;
  authorDisplayName: string;
  authorAvatar: string;
  imageUrl: string;
  caption: string;
  track: Track | null;
  likedByIds: string[];
  comments: SocialComment[];
  createdAt: string;
}

export interface SocialStory {
  id: string;
  authorId: string;
  authorUsername: string;
  authorDisplayName: string;
  authorAvatar: string;
  imageUrl: string;
  caption: string;
  track: Track | null;
  likedByIds: string[];
  createdAt: string;
  expiresAt: string;
}

export interface SongQuote {
  id: string;
  quote: string;
  songTitle: string;
  artist: string;
  mood: string;
}

export interface AuthUser {
  id: string;
  email: string;
  provider: 'email' | 'google';
  profile: UserProfile;
  likedIds: string[];
  customPlaylists: Playlist[];
  recentIds: string[];
  tracksPlayedCount: number;
  createdAt: string;
}

export interface Playlist {
  id: string;
  name: string;
  description: string;
  artwork: string;
  trackIds: string[];
  isCustom?: boolean;
}

export interface UserProfile {
  displayName: string;
  username: string;
  bio: string;
  link: string;
  statusNote: string;
  avatarUrl: string;
  backgroundUrl: string;
}

export interface LyricLine {
  time: number;
  text: string;
}

export type RepeatMode = 'off' | 'all' | 'one';

export type EqPresetId = 'flat' | 'bass' | 'vocal' | 'late-night' | 'vinyl' | 'custom';

export interface EqSettings {
  preset: EqPresetId;
  bands: [number, number, number, number, number];
}

export type ActiveView = 'home' | 'search' | 'moments' | 'liked' | 'playlist' | 'local' | 'profile';
export type RightPanelMode = 'lyrics' | 'queue' | 'closed';
export type ThemePolarity = 'dark' | 'light';
