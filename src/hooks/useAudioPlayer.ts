import { useCallback, useEffect, useRef, useState } from 'react';
import { getRedirectResult, signOut } from 'firebase/auth';
import { CURATED_PLAYLISTS, CURATED_TRACKS, HERO_STAGE_IMAGE } from '../data/curatedLibrary';
import { firebaseAuth } from '../firebase';
import type {
  AuthUser,
  EqPresetId,
  EqSettings,
  Playlist,
  RepeatMode,
  Track,
  UserProfile,
} from '../types/music';
import { getOrCreateSynthWavUrl } from '../utils/audioSynth';
import {
  buildShuffleOrder,
  clamp,
  EQ_PRESETS,
  extractYouTubeId,
  getNextTrackIndex,
  getPrevTrackIndex,
  reorderList,
} from '../utils/playerLogic';

const EQ_CENTER_FREQUENCIES = [60, 230, 910, 3600, 14000];
const STORAGE_KEYS = {
  likedIds: 'monolith_liked_ids_v1',
  customPlaylists: 'monolith_custom_playlists_v1',
  savedTracks: 'monolith_saved_tracks_v1',
  eqSettings: 'monolith_eq_v1',
  recentIds: 'monolith_recent_v1',
  profile: 'monolith_profile_v1',
  tracksPlayedCount: 'monolith_plays_v1',
};

const DEFAULT_PROFILE: UserProfile = {
  displayName: 'Monolith Listener',
  username: 'monolith',
  bio: 'Late night acoustic sessions & lossless black-and-white soundscapes.',
  link: '',
  statusNote: 'Listening in monochrome',
  avatarUrl: CURATED_TRACKS[1].artwork,
  backgroundUrl: HERO_STAGE_IMAGE,
};

interface YTPlayerInstance {
  loadVideoById: (videoId: string) => void;
  cueVideoById: (videoId: string) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  stopVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  setVolume: (volume: number) => void;
  mute: () => void;
  unMute: () => void;
  setPlaybackRate: (rate: number) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  destroy: () => void;
}

interface YTGlobal {
  Player: new (
    elementId: string,
    options: {
      height: string;
      width: string;
      playerVars?: Record<string, number | string>;
      events?: {
        onReady?: () => void;
        onStateChange?: (event: { data: number }) => void;
        onError?: (event: { data: number }) => void;
      };
    }
  ) => YTPlayerInstance;
  PlayerState: {
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
  };
}

declare global {
  interface Window {
    YT?: YTGlobal;
    onYouTubeIframeAPIReady?: () => void;
  }
}

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function useAudioPlayer() {
  const [trackCatalog, setTrackCatalog] = useState<Record<string, Track>>(() => {
    const map: Record<string, Track> = {};
    for (const track of CURATED_TRACKS) {
      map[track.id] = track;
    }
    const saved = safeReadJson<Track[]>(STORAGE_KEYS.savedTracks, []);
    for (const track of saved) {
      if (track?.id && !map[track.id]) {
        map[track.id] = track;
      }
    }
    return map;
  });

  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const authTokenRef = useRef<string | null>(null);

  const [profile, setProfile] = useState<UserProfile>(() =>
    safeReadJson<UserProfile>(STORAGE_KEYS.profile, DEFAULT_PROFILE)
  );

  const [tracksPlayedCount, setTracksPlayedCount] = useState<number>(() =>
    safeReadJson<number>(STORAGE_KEYS.tracksPlayedCount, 12)
  );

  const [likedIds, setLikedIds] = useState<string[]>(() =>
    safeReadJson<string[]>(STORAGE_KEYS.likedIds, ['curated-obsidian-nocturne'])
  );

  const [customPlaylists, setCustomPlaylists] = useState<Playlist[]>(() =>
    safeReadJson<Playlist[]>(STORAGE_KEYS.customPlaylists, [])
  );

  const [recentIds, setRecentIds] = useState<string[]>(() =>
    safeReadJson<string[]>(STORAGE_KEYS.recentIds, ['curated-obsidian-nocturne'])
  );

  const [localTracks, setLocalTracks] = useState<Track[]>([]);
  const [queue, setQueue] = useState<Track[]>(CURATED_TRACKS);
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(CURATED_TRACKS[0]?.duration ?? 142);
  const [volume, setVolumeState] = useState<number>(0.85);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [isShuffle, setIsShuffle] = useState<boolean>(false);
  const [shuffleOrder, setShuffleOrder] = useState<number[]>([]);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>('off');
  const [playbackRate, setPlaybackRateState] = useState<number>(1.0);
  const [smoothFade, setSmoothFade] = useState<boolean>(true);
  const [lyricsLoading, setLyricsLoading] = useState<boolean>(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [sleepSecondsLeft, setSleepSecondsLeft] = useState<number | null>(null);

  const [eqSettings, setEqSettings] = useState<EqSettings>(() =>
    safeReadJson<EqSettings>(STORAGE_KEYS.eqSettings, {
      preset: 'flat',
      bands: [0, 0, 0, 0, 0],
    })
  );

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const filtersRef = useRef<BiquadFilterNode[]>([]);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);
  const webAudioConnectedRef = useRef<boolean>(false);
  const lyricsFetchedRef = useRef<Set<string>>(new Set());

  const ytPlayerRef = useRef<YTPlayerInstance | null>(null);
  const ytReadyRef = useRef<boolean>(false);
  const pendingYtLoadRef = useRef<{ videoId: string; autoplay: boolean } | null>(null);
  const consecutiveYtErrorsRef = useRef<number>(0);
  const advanceNextRef = useRef<(manual?: boolean) => void>(() => {});

  const currentTrack = currentIndex >= 0 && currentIndex < queue.length ? queue[currentIndex] : null;
  const currentTrackId = currentTrack?.id ?? null;
  const isYouTubeTrack = currentTrack?.source === 'youtube' && Boolean(currentTrack.youtubeId);

  // Persist local data cleanly
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.profile, JSON.stringify(profile));
    } catch {
      // ignore quota
    }
  }, [profile]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.tracksPlayedCount, JSON.stringify(tracksPlayedCount));
    } catch {
      // ignore
    }
  }, [tracksPlayedCount]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.likedIds, JSON.stringify(likedIds));
    } catch {
      // ignore
    }
  }, [likedIds]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.customPlaylists, JSON.stringify(customPlaylists));
    } catch {
      // ignore
    }
  }, [customPlaylists]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.recentIds, JSON.stringify(recentIds));
    } catch {
      // ignore
    }
  }, [recentIds]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.eqSettings, JSON.stringify(eqSettings));
    } catch {
      // ignore
    }
  }, [eqSettings]);

  // Restore authenticated account session from HttpOnly cookie or Firebase redirect result on boot
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const redirectCred = await getRedirectResult(firebaseAuth).catch(() => null);
        if (redirectCred?.user) {
          const idToken = await redirectCred.user.getIdToken();
          const res = await fetch('/api/auth/firebase-google', {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'monolith' },
            body: JSON.stringify({ idToken }),
          });
          if (res.ok) {
            const data = (await res.json()) as { token?: string; user?: AuthUser };
            if (active && data.user) {
              authTokenRef.current = data.token ?? null;
              setAuthUser(data.user);
              setProfile(data.user.profile);
              setLikedIds(data.user.likedIds);
              setCustomPlaylists(data.user.customPlaylists);
              setRecentIds(data.user.recentIds);
              setTracksPlayedCount(data.user.tracksPlayedCount);
              return;
            }
          }
        }

        const meRes = await fetch('/api/auth/me', { credentials: 'include' });
        const data = meRes.ok ? ((await meRes.json()) as { user?: AuthUser | null }) : null;
        if (!active || !data?.user) return;
        const user = data.user;
        setAuthUser(user);
        setProfile(user.profile);
        setLikedIds(user.likedIds);
        setCustomPlaylists(user.customPlaylists);
        setRecentIds(user.recentIds);
        setTracksPlayedCount(user.tracksPlayedCount);
      } catch {
        // ignore boot session restore errors
      } finally {
        if (active) setAuthLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Debounced sync to server account when signed in (includes full recentTracks & likedTracks for friend discovery)
  const syncTimerRef = useRef<number | null>(null);
  const lastSyncedRecentTopRef = useRef<string | null>(null);
  useEffect(() => {
    if (!authUser) return;
    if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    syncTimerRef.current = window.setTimeout(() => {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'monolith',
      };
      if (authTokenRef.current) {
        headers.Authorization = `Bearer ${authTokenRef.current}`;
      }
      const recentList = recentIds
        .map((id) => trackCatalog[id])
        .filter((t): t is Track => Boolean(t))
        .slice(0, 20);
      const likedList = likedIds
        .map((id) => trackCatalog[id])
        .filter((t): t is Track => Boolean(t))
        .slice(0, 100);
      const topRecentId = recentIds[0] ?? null;
      const skipPlayIncrement = topRecentId === lastSyncedRecentTopRef.current;
      lastSyncedRecentTopRef.current = topRecentId;

      fetch('/api/auth/sync', {
        method: 'PUT',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          likedIds,
          customPlaylists,
          recentIds,
          recentTracks: recentList,
          likedTracks: likedList,
          skipPlayIncrement,
          tracksPlayedCount,
        }),
      }).catch(() => {});
    }, 300);

    return () => {
      if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    };
  }, [authUser, likedIds, customPlaylists, recentIds, tracksPlayedCount, trackCatalog]);

  const registerTrackInCatalog = useCallback((track: Track) => {
    setTrackCatalog((prev) => {
      const next = { ...prev, [track.id]: track };
      if (track.source !== 'local') {
        try {
          const persistable = Object.values(next)
            .filter((t) => t.source !== 'curated' && t.source !== 'local')
            .slice(-60);
          localStorage.setItem(STORAGE_KEYS.savedTracks, JSON.stringify(persistable));
        } catch {
          // ignore
        }
      }
      return next;
    });
  }, []);

  const ensureWebAudioChain = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || webAudioConnectedRef.current) return;

    try {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;

      const ctx = new Ctx();
      const source = ctx.createMediaElementSource(audio);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.82;

      const gainNode = ctx.createGain();
      gainNode.gain.value = isMuted ? 0 : volume;

      const filters = EQ_CENTER_FREQUENCIES.map((freq, idx) => {
        const filter = ctx.createBiquadFilter();
        filter.type =
          idx === 0 ? 'lowshelf' : idx === EQ_CENTER_FREQUENCIES.length - 1 ? 'highshelf' : 'peaking';
        filter.frequency.value = freq;
        filter.Q.value = 1.0;
        filter.gain.value = eqSettings.bands[idx] ?? 0;
        return filter;
      });

      let node: AudioNode = source;
      for (const filter of filters) {
        node.connect(filter);
        node = filter;
      }
      node.connect(analyser);
      analyser.connect(gainNode);
      gainNode.connect(ctx.destination);

      audioCtxRef.current = ctx;
      filtersRef.current = filters;
      analyserRef.current = analyser;
      gainNodeRef.current = gainNode;
      webAudioConnectedRef.current = true;
    } catch {
      // Graceful fallback
    }
  }, [eqSettings.bands, isMuted, volume]);

  // Apply EQ changes in real time
  useEffect(() => {
    filtersRef.current.forEach((filter, idx) => {
      const gain = eqSettings.bands[idx] ?? 0;
      filter.gain.setTargetAtTime(gain, audioCtxRef.current?.currentTime ?? 0, 0.04);
    });
  }, [eqSettings.bands]);

  // Apply volume & mute to both HTMLAudio and YouTube IFrame
  useEffect(() => {
    const target = isMuted ? 0 : volume;
    if (gainNodeRef.current && audioCtxRef.current) {
      gainNodeRef.current.gain.setTargetAtTime(target, audioCtxRef.current.currentTime, 0.04);
    } else if (audioRef.current) {
      audioRef.current.volume = target;
    }

    if (ytReadyRef.current && ytPlayerRef.current) {
      try {
        if (isMuted) ytPlayerRef.current.mute();
        else {
          ytPlayerRef.current.unMute();
          ytPlayerRef.current.setVolume(Math.round(volume * 100));
        }
      } catch {
        // ignore YT init race
      }
    }
  }, [volume, isMuted]);

  // Apply playback rate to both HTMLAudio and YouTube IFrame
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
    if (ytReadyRef.current && ytPlayerRef.current) {
      try {
        ytPlayerRef.current.setPlaybackRate(playbackRate);
      } catch {
        // ignore
      }
    }
  }, [playbackRate]);

  // Initialize hidden <audio> element once
  useEffect(() => {
    const audio = new Audio();
    audio.crossOrigin = 'anonymous';
    audio.preload = 'auto';
    audioRef.current = audio;

    return () => {
      audio.pause();
      audio.src = '';
    };
  }, []);

  // Initialize hidden YouTube IFrame API container once
  useEffect(() => {
    const hostId = 'monolith-yt-player-host';
    let hostEl = document.getElementById(hostId);
    if (!hostEl) {
      hostEl = document.createElement('div');
      hostEl.id = hostId;
      hostEl.setAttribute('aria-hidden', 'true');
      hostEl.style.position = 'fixed';
      hostEl.style.bottom = '0';
      hostEl.style.left = '0';
      hostEl.style.width = '1px';
      hostEl.style.height = '1px';
      hostEl.style.opacity = '0';
      hostEl.style.pointerEvents = 'none';
      hostEl.style.zIndex = '-1';
      document.body.appendChild(hostEl);
    }

    const createPlayer = () => {
      if (!window.YT?.Player || ytPlayerRef.current) return;
      ytPlayerRef.current = new window.YT.Player(hostId, {
        height: '1',
        width: '1',
        playerVars: {
          autoplay: 0,
          controls: 0,
          disablekb: 1,
          fs: 0,
          modestbranding: 1,
          playsinline: 1,
          rel: 0,
        },
        events: {
          onReady: () => {
            ytReadyRef.current = true;
            if (ytPlayerRef.current) {
              if (isMuted) ytPlayerRef.current.mute();
              else ytPlayerRef.current.setVolume(Math.round(volume * 100));
            }
            if (pendingYtLoadRef.current && ytPlayerRef.current) {
              const { videoId, autoplay } = pendingYtLoadRef.current;
              pendingYtLoadRef.current = null;
              if (autoplay) ytPlayerRef.current.loadVideoById(videoId);
              else ytPlayerRef.current.cueVideoById(videoId);
            }
          },
          onStateChange: (event) => {
            if (!window.YT?.PlayerState) return;
            if (event.data === window.YT.PlayerState.ENDED) {
              consecutiveYtErrorsRef.current = 0;
              advanceNextRef.current(false);
            } else if (event.data === window.YT.PlayerState.PLAYING) {
              consecutiveYtErrorsRef.current = 0;
              setAudioError(null);
            }
          },
          onError: (event) => {
            if (event.data === 101 || event.data === 150 || event.data === 100 || event.data === 2 || event.data === 5) {
              if (consecutiveYtErrorsRef.current < 2) {
                consecutiveYtErrorsRef.current += 1;
                setAudioError('This upload restricted embedding — trying next match...');
                advanceNextRef.current(true);
              } else {
                consecutiveYtErrorsRef.current = 0;
                setIsPlaying(false);
                setAudioError('YouTube restricted embedded playback for these uploads. Try a Lyrics upload or Audius full track.');
              }
            }
          },
        },
      });
    };

    if (window.YT?.Player) {
      createPlayer();
    } else {
      window.onYouTubeIframeAPIReady = createPlayer;
      if (!document.querySelector('script[src*="youtube.com/iframe_api"]')) {
        const script = document.createElement('script');
        script.src = 'https://www.youtube.com/iframe_api';
        script.async = true;
        document.head.appendChild(script);
      }
    }

    return () => {
      if (ytPlayerRef.current) {
        try {
          ytPlayerRef.current.destroy();
        } catch {
          // ignore
        }
        ytPlayerRef.current = null;
        ytReadyRef.current = false;
      }
    };
  }, []);

  const resolvePlayableSrc = useCallback((track: Track): string => {
    if (track.source === 'curated' && track.synthProfile) {
      return getOrCreateSynthWavUrl(track.id, track.duration, track.synthProfile);
    }
    if (!track.audioUrl) return '';
    if (track.audioUrl.startsWith('blob:') || track.audioUrl.startsWith('data:')) {
      return track.audioUrl;
    }
    return `/api/music/stream?url=${encodeURIComponent(track.audioUrl)}`;
  }, []);

  // Load audio or YouTube video whenever active track changes
  const lastLoadedIdRef = useRef<string | null>(null);
  useEffect(() => {
    const audio = audioRef.current;
    if (!currentTrack) return;

    if (lastLoadedIdRef.current !== currentTrack.id) {
      lastLoadedIdRef.current = currentTrack.id;
      setAudioError(null);
      setCurrentTime(0);
      setDuration(currentTrack.duration || 180);

      setRecentIds((prev) => [currentTrack.id, ...prev.filter((id) => id !== currentTrack.id)].slice(0, 20));
      setTracksPlayedCount((c) => c + 1);

      if (currentTrack.source === 'youtube' && currentTrack.youtubeId) {
        if (audio) {
          audio.pause();
          audio.removeAttribute('src');
        }
        if (ytReadyRef.current && ytPlayerRef.current) {
          if (isPlaying) ytPlayerRef.current.loadVideoById(currentTrack.youtubeId);
          else ytPlayerRef.current.cueVideoById(currentTrack.youtubeId);
        } else {
          pendingYtLoadRef.current = { videoId: currentTrack.youtubeId, autoplay: isPlaying };
        }
      } else {
        if (ytReadyRef.current && ytPlayerRef.current) {
          try {
            ytPlayerRef.current.pauseVideo();
          } catch {
            // ignore
          }
        }
        if (audio) {
          const src = resolvePlayableSrc(currentTrack);
          if (src) {
            audio.src = src;
            audio.playbackRate = playbackRate;
            audio.load();
          }
        }
      }
    }
  }, [currentTrack, isPlaying, playbackRate, resolvePlayableSrc]);

  // Poll YouTube player currentTime & duration while active
  useEffect(() => {
    if (!isYouTubeTrack || !isPlaying) return;
    const timer = window.setInterval(() => {
      if (!ytReadyRef.current || !ytPlayerRef.current) return;
      try {
        const t = ytPlayerRef.current.getCurrentTime();
        const d = ytPlayerRef.current.getDuration();
        if (Number.isFinite(t) && t >= 0) setCurrentTime(t);
        if (Number.isFinite(d) && d > 0) setDuration(d);
      } catch {
        // ignore
      }
    }, 250);
    return () => window.clearInterval(timer);
  }, [isYouTubeTrack, isPlaying]);

  // Auto-fetch or generate lyrics for searched/remote tracks
  useEffect(() => {
    if (!currentTrack) return;
    if (currentTrack.syncedLyrics || currentTrack.plainLyrics) return;
    if (lyricsFetchedRef.current.has(currentTrack.id)) return;

    lyricsFetchedRef.current.add(currentTrack.id);
    let cancelled = false;
    setLyricsLoading(true);

    const params = new URLSearchParams({
      title: currentTrack.title,
      artist: currentTrack.artist,
      album: currentTrack.album,
      duration: String(currentTrack.duration || 0),
    });

    fetch(`/api/lyrics?${params.toString()}`)
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            syncedLyrics?: string | null;
            plainLyrics?: string | null;
            source?: 'lrclib' | 'lyricsovh' | 'gemini-synced' | 'synced-verse' | 'none';
            error?: string | null;
          } | null
        ) => {
          if (cancelled || !data) return;
          const updated: Track = {
            ...currentTrack,
            syncedLyrics: data.syncedLyrics ?? null,
            plainLyrics: data.plainLyrics ?? null,
            lyricsSource: data.source ?? 'none',
            lyricsError: data.error ?? null,
          };
          setQueue((prev) => prev.map((t) => (t.id === currentTrack.id ? updated : t)));
          setTrackCatalog((prev) => ({ ...prev, [currentTrack.id]: updated }));
        }
      )
      .catch(() => {
        // silent fallback
      })
      .finally(() => {
        if (!cancelled) setLyricsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [currentTrack]);

  const regenerateLyrics = useCallback(async (track: Track) => {
    setLyricsLoading(true);
    try {
      const params = new URLSearchParams({
        title: track.title,
        artist: track.artist,
        album: track.album,
        duration: String(track.duration || 0),
        generate: '1',
      });
      const res = await fetch(`/api/lyrics?${params.toString()}`);
      const data = (res.ok ? await res.json() : null) as {
        syncedLyrics?: string | null;
        plainLyrics?: string | null;
        source?: 'lrclib' | 'lyricsovh' | 'gemini-synced' | 'synced-verse' | 'none';
        error?: string | null;
      } | null;
      if (data) {
        const updated: Track = {
          ...track,
          syncedLyrics: data.syncedLyrics ?? track.syncedLyrics ?? null,
          plainLyrics: data.plainLyrics ?? track.plainLyrics ?? null,
          lyricsSource: data.source ?? track.lyricsSource,
          lyricsError: data.error ?? null,
        };
        setQueue((prev) => prev.map((t) => (t.id === track.id ? updated : t)));
        setTrackCatalog((prev) => ({ ...prev, [track.id]: updated }));
      }
    } finally {
      setLyricsLoading(false);
    }
  }, []);

  // Play / pause sync for active source
  useEffect(() => {
    if (!currentTrackId) return;

    if (isYouTubeTrack) {
      if (ytReadyRef.current && ytPlayerRef.current) {
        try {
          if (isPlaying) ytPlayerRef.current.playVideo();
          else ytPlayerRef.current.pauseVideo();
        } catch {
          // ignore
        }
      } else if (pendingYtLoadRef.current) {
        pendingYtLoadRef.current.autoplay = isPlaying;
      }
      return;
    }

    const audio = audioRef.current;
    if (!audio) return;

    if (isPlaying) {
      ensureWebAudioChain();
      if (audioCtxRef.current?.state === 'suspended') {
        audioCtxRef.current.resume().catch(() => {});
      }
      if (smoothFade && gainNodeRef.current && audioCtxRef.current) {
        const target = isMuted ? 0 : volume;
        gainNodeRef.current.gain.setValueAtTime(0.01, audioCtxRef.current.currentTime);
        gainNodeRef.current.gain.linearRampToValueAtTime(target, audioCtxRef.current.currentTime + 0.18);
      }
      audio.play().catch((err) => {
        if (err instanceof Error && err.name !== 'AbortError') {
          setAudioError('Playback requires user interaction or stream unavailable.');
          setIsPlaying(false);
        }
      });
    } else {
      audio.pause();
    }
  }, [isPlaying, currentTrackId, isYouTubeTrack, ensureWebAudioChain, smoothFade, isMuted, volume]);

  const advanceNext = useCallback(
    (manualAdvance = false) => {
      const nextIdx = getNextTrackIndex({
        queueLength: queue.length,
        currentIndex,
        repeatMode,
        isShuffle,
        shuffleOrder,
        manualAdvance,
      });

      if (nextIdx === -1) {
        setIsPlaying(false);
        setCurrentTime(0);
        if (isYouTubeTrack && ytReadyRef.current && ytPlayerRef.current) {
          ytPlayerRef.current.seekTo(0, true);
          ytPlayerRef.current.pauseVideo();
        } else if (audioRef.current) {
          audioRef.current.currentTime = 0;
        }
        return;
      }

      if (nextIdx === currentIndex) {
        setCurrentTime(0);
        if (isYouTubeTrack && ytReadyRef.current && ytPlayerRef.current) {
          ytPlayerRef.current.seekTo(0, true);
          ytPlayerRef.current.playVideo();
        } else if (audioRef.current) {
          audioRef.current.currentTime = 0;
          audioRef.current.play().catch(() => {});
        }
        return;
      }

      setCurrentIndex(nextIdx);
      setIsPlaying(true);
    },
    [queue.length, currentIndex, repeatMode, isShuffle, shuffleOrder, isYouTubeTrack]
  );

  useEffect(() => {
    advanceNextRef.current = advanceNext;
  }, [advanceNext]);

  // HTMLAudio event listeners
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const onTimeUpdate = () => {
      if (!isYouTubeTrack) setCurrentTime(audio.currentTime);
    };
    const onLoadedMetadata = () => {
      if (!isYouTubeTrack && Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
      }
    };
    const onEnded = () => {
      if (!isYouTubeTrack) advanceNext(false);
    };
    const onError = () => {
      if (!isYouTubeTrack && audio.getAttribute('src')) {
        setAudioError('Could not stream audio for this track.');
        setIsPlaying(false);
      }
    };

    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('loadedmetadata', onLoadedMetadata);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('error', onError);

    return () => {
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('loadedmetadata', onLoadedMetadata);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('error', onError);
    };
  }, [advanceNext, isYouTubeTrack]);

  // Sleep timer countdown
  useEffect(() => {
    if (sleepSecondsLeft === null) return;
    if (sleepSecondsLeft <= 0) {
      setIsPlaying(false);
      setSleepSecondsLeft(null);
      return;
    }
    const timer = window.setInterval(() => {
      setSleepSecondsLeft((prev) => (prev !== null ? prev - 1 : null));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [sleepSecondsLeft]);

  const togglePlayPause = useCallback(() => {
    if (!currentTrack && queue.length > 0) {
      setCurrentIndex(0);
      setIsPlaying(true);
      return;
    }
    setIsPlaying((prev) => !prev);
  }, [currentTrack, queue.length]);

  const seek = useCallback(
    (seconds: number) => {
      const clamped = clamp(seconds, 0, duration || 180);
      if (isYouTubeTrack && ytReadyRef.current && ytPlayerRef.current) {
        ytPlayerRef.current.seekTo(clamped, true);
      } else if (audioRef.current) {
        audioRef.current.currentTime = clamped;
      }
      setCurrentTime(clamped);
    },
    [duration, isYouTubeTrack]
  );

  const prevTrack = useCallback(() => {
    const prevIdx = getPrevTrackIndex({
      queueLength: queue.length,
      currentIndex,
      currentTime,
      repeatMode,
      isShuffle,
      shuffleOrder,
    });
    if (prevIdx === -1) return;
    if (prevIdx === currentIndex) {
      seek(0);
      return;
    }
    setCurrentIndex(prevIdx);
    setIsPlaying(true);
  }, [queue.length, currentIndex, currentTime, repeatMode, isShuffle, shuffleOrder, seek]);

  const playTrackFromList = useCallback(
    (track: Track, list?: Track[]) => {
      registerTrackInCatalog(track);
      const sourceList = list && list.length > 0 ? list : [track];
      sourceList.forEach(registerTrackInCatalog);

      const idx = sourceList.findIndex((t) => t.id === track.id);
      const safeIdx = idx >= 0 ? idx : 0;

      if (currentTrack?.id === track.id) {
        togglePlayPause();
        return;
      }

      consecutiveYtErrorsRef.current = 0;
      setQueue(sourceList);
      setCurrentIndex(safeIdx);
      if (isShuffle) {
        setShuffleOrder(buildShuffleOrder(sourceList.length, safeIdx));
      }
      setIsPlaying(true);
    },
    [currentTrack?.id, isShuffle, registerTrackInCatalog, togglePlayPause]
  );

  const selectQueueTrack = useCallback(
    (index: number) => {
      if (index < 0 || index >= queue.length) return;
      setCurrentIndex(index);
      setIsPlaying(true);
    },
    [queue.length]
  );

  const addToQueue = useCallback(
    (track: Track) => {
      registerTrackInCatalog(track);
      setQueue((prev) => [...prev, track]);
    },
    [registerTrackInCatalog]
  );

  const playNextInQueue = useCallback(
    (track: Track) => {
      registerTrackInCatalog(track);
      setQueue((prev) => {
        const insertAt = Math.min(prev.length, currentIndex + 1);
        const copy = prev.slice();
        copy.splice(insertAt, 0, track);
        return copy;
      });
    },
    [currentIndex, registerTrackInCatalog]
  );

  const moveQueueItem = useCallback((fromIndex: number, toIndex: number) => {
    setQueue((prev) => reorderList(prev, fromIndex, toIndex));
  }, []);

  const removeQueueItem = useCallback(
    (index: number) => {
      if (index === currentIndex) return;
      setQueue((prev) => prev.filter((_, i) => i !== index));
      if (index < currentIndex) {
        setCurrentIndex((c) => Math.max(0, c - 1));
      }
    },
    [currentIndex]
  );

  const clearUpcomingQueue = useCallback(() => {
    setQueue((prev) => prev.slice(0, currentIndex + 1));
  }, [currentIndex]);

  const toggleShuffle = useCallback(() => {
    setIsShuffle((prev) => {
      const next = !prev;
      if (next) {
        setShuffleOrder(buildShuffleOrder(queue.length, currentIndex));
      } else {
        setShuffleOrder([]);
      }
      return next;
    });
  }, [queue.length, currentIndex]);

  const cycleRepeat = useCallback(() => {
    setRepeatMode((prev) => (prev === 'off' ? 'all' : prev === 'all' ? 'one' : 'off'));
  }, []);

  const setVolume = useCallback(
    (val: number) => {
      const next = clamp(val, 0, 1);
      setVolumeState(next);
      if (next > 0 && isMuted) setIsMuted(false);
    },
    [isMuted]
  );

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => !prev);
  }, []);

  const selectEqPreset = useCallback((preset: EqPresetId) => {
    setEqSettings({
      preset,
      bands: [...EQ_PRESETS[preset].bands],
    });
  }, []);

  const setEqBand = useCallback((index: number, db: number) => {
    setEqSettings((prev) => {
      const nextBands = [...prev.bands] as [number, number, number, number, number];
      nextBands[index] = clamp(db, -12, 12);
      return { preset: 'custom', bands: nextBands };
    });
  }, []);

  const toggleLike = useCallback(
    (track: Track) => {
      registerTrackInCatalog(track);
      setLikedIds((prev) =>
        prev.includes(track.id) ? prev.filter((id) => id !== track.id) : [track.id, ...prev]
      );
    },
    [registerTrackInCatalog]
  );

  const createPlaylist = useCallback((name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return null;
    const newPlaylist: Playlist = {
      id: `pl-custom-${Date.now()}`,
      name: trimmed,
      description: 'Personal monochrome glass collection.',
      artwork: CURATED_PLAYLISTS[0].artwork,
      trackIds: [],
      isCustom: true,
    };
    setCustomPlaylists((prev) => [newPlaylist, ...prev]);
    return newPlaylist;
  }, []);

  const addTrackToPlaylist = useCallback(
    (playlistId: string, track: Track) => {
      registerTrackInCatalog(track);
      setCustomPlaylists((prev) =>
        prev.map((pl) => {
          if (pl.id !== playlistId) return pl;
          if (pl.trackIds.includes(track.id)) return pl;
          const artwork = pl.trackIds.length === 0 && track.artwork ? track.artwork : pl.artwork;
          return { ...pl, artwork, trackIds: [...pl.trackIds, track.id] };
        })
      );
    },
    [registerTrackInCatalog]
  );

  const removeTrackFromPlaylist = useCallback((playlistId: string, trackId: string) => {
    setCustomPlaylists((prev) =>
      prev.map((pl) =>
        pl.id === playlistId
          ? { ...pl, trackIds: pl.trackIds.filter((id) => id !== trackId) }
          : pl
      )
    );
  }, []);

  const deletePlaylist = useCallback((playlistId: string) => {
    setCustomPlaylists((prev) => prev.filter((pl) => pl.id !== playlistId));
  }, []);

  const importLocalFiles = useCallback(
    async (files: FileList | File[]) => {
      const imported: Track[] = [];
      for (const file of Array.from(files)) {
        if (!file.type.startsWith('audio/') && !/\.(mp3|wav|m4a|flac|ogg|aac)$/i.test(file.name)) {
          continue;
        }
        const objectUrl = URL.createObjectURL(file);
        const cleanName = file.name.replace(/\.[^/.]+$/, '');
        const parts = cleanName.split(' - ');
        const artist = parts.length > 1 ? parts[0].trim() : 'Local Library';
        const title = parts.length > 1 ? parts.slice(1).join(' - ').trim() : cleanName;

        const durationSec = await new Promise<number>((resolve) => {
          const probe = new Audio(objectUrl);
          probe.addEventListener('loadedmetadata', () => {
            resolve(Number.isFinite(probe.duration) ? Math.round(probe.duration) : 180);
          });
          probe.addEventListener('error', () => resolve(180));
        });

        const track: Track = {
          id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          title,
          artist,
          album: 'Local Device Audio',
          duration: durationSec,
          artwork: CURATED_TRACKS[3].artwork,
          audioUrl: objectUrl,
          source: 'local',
          isPreview: false,
          bitrateLabel: 'Local Full Track',
        };
        registerTrackInCatalog(track);
        imported.push(track);
      }
      if (imported.length > 0) {
        setLocalTracks((prev) => [...imported, ...prev]);
      }
      return imported;
    },
    [registerTrackInCatalog]
  );

  const addDirectAudioTrack = useCallback(
    (url: string, title?: string, artist?: string) => {
      const cleanUrl = url.trim();
      if (!cleanUrl) return null;

      const ytId = extractYouTubeId(cleanUrl);
      if (ytId) {
        const track: Track = {
          id: `yt-${ytId}`,
          youtubeId: ytId,
          title: title?.trim() || 'YouTube Track',
          artist: artist?.trim() || 'YouTube Audio',
          album: 'Full Track · YouTube',
          duration: 210,
          artwork: `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`,
          source: 'youtube',
          isPreview: false,
          bitrateLabel: 'Full Length Stream',
        };
        registerTrackInCatalog(track);
        setLocalTracks((prev) => [track, ...prev]);
        return track;
      }

      const track: Track = {
        id: `url-${Date.now()}`,
        title: title?.trim() || 'Custom Stream',
        artist: artist?.trim() || 'External Audio URL',
        album: 'Direct Stream',
        duration: 180,
        artwork: CURATED_TRACKS[2].artwork,
        audioUrl: cleanUrl,
        source: 'local',
        isPreview: false,
        bitrateLabel: 'Direct Audio URL',
      };
      registerTrackInCatalog(track);
      setLocalTracks((prev) => [track, ...prev]);
      return track;
    },
    [registerTrackInCatalog]
  );

  const fetchWithAuth = useCallback(async (url: string, init: RequestInit = {}) => {
    const headers = new Headers(init.headers);
    headers.set('X-Requested-With', 'monolith');
    if (authTokenRef.current && !headers.has('Authorization')) {
      headers.set('Authorization', `Bearer ${authTokenRef.current}`);
    }
    return fetch(url, {
      ...init,
      credentials: 'include',
      headers,
    });
  }, []);

  const updateProfile = useCallback(
    async (patch: Partial<UserProfile>): Promise<{ ok: boolean; error?: string }> => {
      const nextProfile: UserProfile = { ...profile, ...patch };
      if (authUser) {
        try {
          const res = await fetchWithAuth('/api/auth/sync', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ profile: nextProfile }),
          });
          const data = (await res.json()) as { user?: AuthUser; error?: string };
          if (!res.ok) {
            return { ok: false, error: data.error ?? 'Could not update profile.' };
          }
          if (data.user) {
            setAuthUser(data.user);
            setProfile(data.user.profile);
            return { ok: true };
          }
        } catch {
          return { ok: false, error: 'Network error while saving profile.' };
        }
      } else if (patch.username) {
        try {
          const check = await fetch(
            `/api/auth/check-username?username=${encodeURIComponent(patch.username)}`
          );
          if (check.ok) {
            const c = (await check.json()) as { available?: boolean; message?: string };
            if (c.available === false) {
              return { ok: false, error: c.message ?? 'Username already exists' };
            }
          }
        } catch {
          // ignore network check for offline guest
        }
      }
      setProfile(nextProfile);
      return { ok: true };
    },
    [authUser, fetchWithAuth, profile]
  );

  const signUpWithEmail = useCallback(
    async (
      displayName: string,
      username: string,
      email: string,
      password: string
    ): Promise<{ ok: boolean; error?: string }> => {
      try {
        const res = await fetch('/api/auth/signup', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'monolith' },
          body: JSON.stringify({
            displayName,
            username,
            email,
            password,
            initialProfile: profile,
            likedIds,
            customPlaylists,
            recentIds,
          }),
        });
        const data = (await res.json()) as { token?: string; user?: AuthUser; error?: string };
        if (!res.ok || !data.user) {
          return { ok: false, error: data.error ?? 'Could not create account.' };
        }
        authTokenRef.current = data.token ?? null;
        setAuthUser(data.user);
        setProfile(data.user.profile);
        setLikedIds(data.user.likedIds);
        setCustomPlaylists(data.user.customPlaylists);
        setRecentIds(data.user.recentIds);
        return { ok: true };
      } catch {
        return { ok: false, error: 'Network error while signing up.' };
      }
    },
    [profile, likedIds, customPlaylists, recentIds]
  );

  const logInWithEmail = useCallback(
    async (email: string, password: string): Promise<{ ok: boolean; error?: string }> => {
      try {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'monolith' },
          body: JSON.stringify({ email, password }),
        });
        const data = (await res.json()) as { token?: string; user?: AuthUser; error?: string };
        if (!res.ok || !data.user) {
          return { ok: false, error: data.error ?? 'Invalid email or password.' };
        }
        authTokenRef.current = data.token ?? null;
        setAuthUser(data.user);
        setProfile(data.user.profile);
        setLikedIds(data.user.likedIds);
        setCustomPlaylists(data.user.customPlaylists);
        setRecentIds(data.user.recentIds);
        setTracksPlayedCount(data.user.tracksPlayedCount);
        return { ok: true };
      } catch {
        return { ok: false, error: 'Network error while logging in.' };
      }
    },
    []
  );

  const completeExternalGoogleLogin = useCallback((token: string | null, user: AuthUser) => {
    authTokenRef.current = token;
    setAuthUser(user);
    setProfile(user.profile);
    setLikedIds(user.likedIds);
    setCustomPlaylists(user.customPlaylists);
    setRecentIds(user.recentIds);
    setTracksPlayedCount(user.tracksPlayedCount);
  }, []);

  const chooseGoogleAccount = useCallback(
    async (opts: {
      accountId?: string;
      email?: string;
      displayName?: string;
    }): Promise<{ ok: boolean; error?: string }> => {
      try {
        const res = await fetch('/api/auth/google-choose', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'monolith' },
          body: JSON.stringify({
            accountId: opts.accountId,
            email: opts.email,
            displayName: opts.displayName,
            initialProfile: profile,
            likedIds,
            customPlaylists,
            recentIds,
          }),
        });
        const data = (await res.json()) as { token?: string; user?: AuthUser; error?: string };
        if (!res.ok || !data.user) {
          return { ok: false, error: data.error ?? 'Could not sign in with selected account.' };
        }
        completeExternalGoogleLogin(data.token ?? null, data.user);
        return { ok: true };
      } catch {
        return { ok: false, error: 'Network error while signing in.' };
      }
    },
    [profile, likedIds, customPlaylists, recentIds, completeExternalGoogleLogin]
  );

  const signInWithFirebaseToken = useCallback(
    async (idToken: string): Promise<{ ok: boolean; error?: string }> => {
      try {
        const res = await fetch('/api/auth/firebase-google', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'monolith' },
          body: JSON.stringify({
            idToken,
            initialProfile: profile,
            likedIds,
            customPlaylists,
            recentIds,
          }),
        });
        const data = (await res.json()) as { token?: string; user?: AuthUser; error?: string };
        if (!res.ok || !data.user) {
          return { ok: false, error: data.error ?? 'Could not complete Firebase Google sign-in.' };
        }
        completeExternalGoogleLogin(data.token ?? null, data.user);
        return { ok: true };
      } catch {
        return { ok: false, error: 'Network error while verifying Firebase Google sign-in.' };
      }
    },
    [profile, likedIds, customPlaylists, recentIds, completeExternalGoogleLogin]
  );

  const logOut = useCallback(async () => {
    try {
      await Promise.all([
        fetch('/api/auth/logout', {
          method: 'POST',
          credentials: 'include',
          headers: { 'X-Requested-With': 'monolith' },
        }),
        signOut(firebaseAuth).catch(() => {}),
      ]);
    } catch {
      // ignore
    }
    authTokenRef.current = null;
    setAuthUser(null);
    setProfile(DEFAULT_PROFILE);
    setLikedIds(['curated-obsidian-nocturne']);
    setCustomPlaylists([]);
    setRecentIds(['curated-obsidian-nocturne']);
    setTracksPlayedCount(12);
  }, []);

  const allPlaylists = [...customPlaylists, ...CURATED_PLAYLISTS];
  const likedTracks = likedIds.map((id) => trackCatalog[id]).filter((t): t is Track => Boolean(t));
  const recentTracks = recentIds.map((id) => trackCatalog[id]).filter((t): t is Track => Boolean(t));

  return {
    trackCatalog,
    authUser,
    authLoading,
    fetchWithAuth,
    signUpWithEmail,
    logInWithEmail,
    chooseGoogleAccount,
    signInWithFirebaseToken,
    completeExternalGoogleLogin,
    logOut,
    profile,
    updateProfile,
    tracksPlayedCount,
    queue,
    currentIndex,
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    volume,
    isMuted,
    isShuffle,
    repeatMode,
    playbackRate,
    smoothFade,
    eqSettings,
    lyricsLoading,
    regenerateLyrics,
    audioError,
    sleepSecondsLeft,
    analyser: analyserRef.current,
    likedIds,
    likedTracks,
    recentTracks,
    allPlaylists,
    customPlaylists,
    localTracks,
    togglePlayPause,
    seek,
    nextTrack: () => advanceNext(true),
    prevTrack,
    playTrackFromList,
    selectQueueTrack,
    addToQueue,
    playNextInQueue,
    moveQueueItem,
    removeQueueItem,
    clearUpcomingQueue,
    toggleShuffle,
    cycleRepeat,
    setVolume,
    toggleMute,
    selectEqPreset,
    setEqBand,
    setPlaybackRate: setPlaybackRateState,
    toggleSmoothFade: () => setSmoothFade((v) => !v),
    setSleepTimer: (mins: number | null) => setSleepSecondsLeft(mins !== null ? mins * 60 : null),
    toggleLike,
    createPlaylist,
    addTrackToPlaylist,
    removeTrackFromPlaylist,
    deletePlaylist,
    importLocalFiles,
    addDirectAudioTrack,
    dismissError: () => setAudioError(null),
  };
}
