import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AudioLines,
  Camera,
  Disc3,
  Flame,
  FolderUp,
  Heart,
  Home,
  Link2,
  ListMusic,
  Loader2,
  Maximize2,
  Mic2,
  Moon,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Repeat,
  Repeat1,
  Search,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Sun,
  Trash2,
  TrendingUp,
  User,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { ArtworkImage } from './components/ArtworkImage';
import { EqualizerModal } from './components/EqualizerModal';
import { FriendProfileModal } from './components/FriendProfileModal';
import { FullscreenPlayer } from './components/FullscreenPlayer';
import { LyricsPanel } from './components/LyricsPanel';
import { MomentsView } from './components/MomentsView';
import { MonochromeButterflies } from './components/MonochromeButterflies';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ProfileView } from './components/ProfileView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { QueuePanel } from './components/QueuePanel';
import { SongQuotesBanner } from './components/SongQuotesBanner';
import { SpectrumVisualizer } from './components/SpectrumVisualizer';
import { TrackRow } from './components/TrackRow';
import { CURATED_TRACKS, HERO_STAGE_IMAGE } from './data/curatedLibrary';
import { useAudioPlayer } from './hooks/useAudioPlayer';
import type {
  ActiveView,
  PublicFriendProfile,
  RightPanelMode,
  ThemePolarity,
  Track,
} from './types/music';
import { formatTime } from './utils/lyrics';
import { isUiSoundEnabled, playUiSound, setUiSoundEnabled } from './utils/uiSounds';

const QUICK_SEARCH_TERMS = [
  'Starboy',
  'Blinding Lights',
  'NIKI',
  'Arctic Monkeys',
  'Siti Nurhaliza',
  'Coldplay',
];

export default function App() {
  const player = useAudioPlayer();
  const [themePolarity, setThemePolarity] = useState<ThemePolarity>(() => {
    try {
      const saved = localStorage.getItem('monolith_theme_v1');
      return saved === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });

  const [activeView, setActiveView] = useState<ActiveView>('home');
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string>(
    player.allPlaylists[0]?.id ?? 'pl-obsidian-sessions'
  );
  const [rightPanelMode, setRightPanelMode] = useState<RightPanelMode>('lyrics');
  const [fullscreenOpen, setFullscreenOpen] = useState<boolean>(false);
  const [fullscreenMobileTab, setFullscreenMobileTab] = useState<'player' | 'lyrics' | 'queue'>('player');
  const [eqOpen, setEqOpen] = useState<boolean>(false);

  // Search state (Songs & Friends)
  const [searchMode, setSearchMode] = useState<'songs' | 'friends'>('songs');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchResults, setSearchResults] = useState<Track[]>([]);
  const [searchLoading, setSearchLoading] = useState<boolean>(false);
  const [searchAttempted, setSearchAttempted] = useState<boolean>(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const [friendQuery, setFriendQuery] = useState<string>('');
  const [friendResults, setFriendResults] = useState<PublicFriendProfile[]>([]);
  const [friendLoading, setFriendLoading] = useState<boolean>(false);
  const [inspectedFriend, setInspectedFriend] = useState<PublicFriendProfile | null>(null);

  // Home Viral & Suggested Songs state
  const [trendingMood, setTrendingMood] = useState<'viral' | 'tiktok' | 'global' | 'chill'>('viral');
  const [trendingTracks, setTrendingTracks] = useState<Track[]>([]);
  const [trendingLoading, setTrendingLoading] = useState<boolean>(true);

  // Playlist creation state
  const [creatingPlaylist, setCreatingPlaylist] = useState<boolean>(false);
  const [newPlaylistName, setNewPlaylistName] = useState<string>('');

  // Local / direct URL input state
  const [directUrl, setDirectUrl] = useState<string>('');
  const [directTitle, setDirectTitle] = useState<string>('');
  const [directArtist, setDirectArtist] = useState<string>('');
  const [isDraggingFile, setIsDraggingFile] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Tactile UI click sound state
  const [uiSfxOn, setUiSfxOn] = useState<boolean>(() => isUiSoundEnabled());

  const toggleUiSfx = useCallback(() => {
    setUiSfxOn((prev) => {
      const next = !prev;
      setUiSoundEnabled(next);
      if (next) playUiSound('success');
      return next;
    });
  }, []);

  // Delegated tactile glass sound effect on every interactive button press
  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      const btn = target?.closest('button');
      if (!btn || (btn as HTMLButtonElement).disabled) return;
      if (btn.getAttribute('aria-label')?.includes('button sounds')) return;
      const isNavOrToggle = Boolean(btn.closest('nav')) || btn.getAttribute('aria-pressed') !== null;
      playUiSound(isNavOrToggle ? 'switch' : 'tap');
    };
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, []);

  // Toast feedback
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const t = window.setTimeout(() => setToastMessage(null), 2600);
    return () => window.clearTimeout(t);
  }, [toastMessage]);

  // Sync Tailwind dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (themePolarity === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('monolith_theme_v1', themePolarity);
    } catch {
      // ignore
    }
  }, [themePolarity]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);

      if (e.key === 'Escape') {
        if (eqOpen) setEqOpen(false);
        else if (fullscreenOpen) setFullscreenOpen(false);
        return;
      }

      if (isTyping) return;

      if (e.code === 'Space') {
        e.preventDefault();
        player.togglePlayPause();
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        player.seek(player.currentTime + 5);
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        player.seek(player.currentTime - 5);
      } else if (e.key.toLowerCase() === 'm') {
        player.toggleMute();
      } else if (e.key.toLowerCase() === 'l') {
        setRightPanelMode((prev) => (prev === 'lyrics' ? 'closed' : 'lyrics'));
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [eqOpen, fullscreenOpen, player]);

  const executeSearch = useCallback(async (rawQuery: string) => {
    const q = rawQuery.trim();
    if (!q) {
      setSearchResults([]);
      setSearchAttempted(false);
      setSearchError(null);
      return;
    }

    setSearchLoading(true);
    setSearchAttempted(true);
    setSearchError(null);

    try {
      const res = await fetch(`/api/music/search?q=${encodeURIComponent(q)}`);
      if (!res.ok) throw new Error('Search request failed');
      const data = (await res.json()) as { tracks?: Track[] };
      setSearchResults(data.tracks ?? []);
    } catch {
      setSearchError('Could not reach catalog search. Try local audio or curated tracks.');
      setSearchResults([]);
    } finally {
      setSearchLoading(false);
    }
  }, []);

  const executeFriendSearch = useCallback(async (rawQuery: string) => {
    setFriendLoading(true);
    try {
      const res = await fetch(`/api/users/search?q=${encodeURIComponent(rawQuery.trim())}`);
      if (!res.ok) return;
      const data = (await res.json()) as { users?: PublicFriendProfile[] };
      setFriendResults(data.users ?? []);
    } catch {
      // ignore
    } finally {
      setFriendLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeView === 'search' && searchMode === 'friends') {
      executeFriendSearch(friendQuery);
    }
  }, [activeView, searchMode, friendQuery, executeFriendSearch]);

  const loadTrendingSongs = useCallback(
    async (mood: 'viral' | 'tiktok' | 'global' | 'chill', refresh = false) => {
      setTrendingLoading(true);
      try {
        const res = await fetch(
          `/api/music/trending?mood=${encodeURIComponent(mood)}${refresh ? '&refresh=1' : ''}`
        );
        if (!res.ok) return;
        const data = (await res.json()) as { tracks?: Track[] };
        if (Array.isArray(data.tracks) && data.tracks.length > 0) {
          setTrendingTracks(data.tracks);
        }
      } catch {
        // fallback cleanly to curated tracks
      } finally {
        setTrendingLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    loadTrendingSongs(trendingMood, false);
  }, [trendingMood, loadTrendingSongs]);

  const openFriendByUsername = useCallback(
    async (username: string) => {
      try {
        const res = await fetch(`/api/users/${encodeURIComponent(username)}`);
        if (!res.ok) {
          showToast(`Could not load @${username}`);
          return;
        }
        const data = (await res.json()) as { user?: PublicFriendProfile };
        if (data.user) {
          setInspectedFriend(data.user);
        }
      } catch {
        showToast('Could not load friend profile');
      }
    },
    [showToast]
  );

  const handlePlayQuote = useCallback(
    async (songTitle: string, artist: string) => {
      const localMatch = CURATED_TRACKS.find(
        (t) => t.title.toLowerCase() === songTitle.toLowerCase()
      );
      if (localMatch) {
        player.playTrackFromList(localMatch, CURATED_TRACKS);
        showToast(`Playing "${localMatch.title}"`);
        return;
      }

      try {
        const res = await fetch(
          `/api/music/search?q=${encodeURIComponent(`${songTitle} ${artist}`)}`
        );
        if (res.ok) {
          const data = (await res.json()) as { tracks?: Track[] };
          const first = data.tracks?.[0];
          if (first) {
            player.playTrackFromList(first, data.tracks);
            showToast(`Playing "${first.title}"`);
            return;
          }
        }
      } catch {
        // fallback below
      }
      setSearchMode('songs');
      setSearchQuery(`${songTitle} ${artist}`);
      setActiveView('search');
      executeSearch(`${songTitle} ${artist}`);
    },
    [executeSearch, player, showToast]
  );

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchMode === 'friends') {
      executeFriendSearch(friendQuery);
    } else {
      executeSearch(searchQuery);
    }
  };

  const handleCreatePlaylist = (e: React.FormEvent) => {
    e.preventDefault();
    const created = player.createPlaylist(newPlaylistName);
    if (created) {
      setNewPlaylistName('');
      setCreatingPlaylist(false);
      setSelectedPlaylistId(created.id);
      setActiveView('playlist');
      showToast(`Created playlist "${created.name}"`);
    }
  };

  const handleLocalFileChange = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const imported = await player.importLocalFiles(files);
    if (imported.length > 0) {
      showToast(`Added ${imported.length} local track${imported.length > 1 ? 's' : ''}`);
      setActiveView('local');
    } else {
      showToast('No supported audio files selected');
    }
  };

  const handleAddDirectUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const track = player.addDirectAudioTrack(directUrl, directTitle, directArtist);
    if (track) {
      setDirectUrl('');
      setDirectTitle('');
      setDirectArtist('');
      player.playTrackFromList(track, [track, ...player.localTracks]);
      showToast(`Playing "${track.title}"`);
    }
  };

  const activePlaylist =
    player.allPlaylists.find((p) => p.id === selectedPlaylistId) ?? player.allPlaylists[0];
  const activePlaylistTracks: Track[] = activePlaylist
    ? activePlaylist.trackIds
        .map((id) => player.trackCatalog[id])
        .filter((t): t is Track => Boolean(t))
    : [];

  const currentTrack = player.currentTrack;
  const effectiveDuration =
    player.duration > 0 ? player.duration : currentTrack?.duration || 30;
  const progressPct = Math.min(100, Math.max(0, (player.currentTime / effectiveDuration) * 100));

  const isCurrentLiked = currentTrack ? player.likedIds.includes(currentTrack.id) : false;

  const heroTrack = currentTrack ?? CURATED_TRACKS[0];
  const isHeroPlaying = Boolean(currentTrack && currentTrack.id === heroTrack.id && player.isPlaying);

  return (
    <div
      data-playing={player.isPlaying ? 'true' : 'false'}
      data-theme={themePolarity}
      className="relative min-h-screen w-full bg-[#f4f4f6] dark:bg-[#050507] text-neutral-950 dark:text-white transition-colors duration-300 overflow-x-hidden"
    >
      {/* Subtle Monochrome Ambient Light Fields */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="absolute -top-40 -left-40 w-[560px] h-[560px] rounded-full bg-black/[0.04] dark:bg-white/[0.045] blur-[120px]" />
        <div className="absolute bottom-[-180px] right-[-120px] w-[520px] h-[520px] rounded-full bg-black/[0.03] dark:bg-white/[0.035] blur-[130px]" />
      </div>

      {/* Main Desktop + Mobile Shell */}
      <div className="relative z-10 max-w-[1600px] mx-auto px-3 sm:px-5 pt-3 sm:pt-5 pb-40 md:pb-28 flex gap-4 lg:gap-5 min-h-screen">
        {/* Left Glass Sidebar (Desktop lg+) */}
        <aside className="hidden lg:flex flex-col w-[248px] shrink-0 rounded-3xl glass-surface p-5 justify-between sticky top-5 h-[calc(100vh-124px)]">
          <div className="space-y-6 min-h-0 flex flex-col">
            {/* Brand Zone */}
            <div className="flex items-center justify-between px-1">
              <span className="font-display text-lg font-bold tracking-[0.14em] whitespace-nowrap shrink-0">
                MONOLITH
              </span>
              <button
                type="button"
                onClick={() => setThemePolarity((p) => (p === 'dark' ? 'light' : 'dark'))}
                aria-label={themePolarity === 'dark' ? 'Switch to white frost glass' : 'Switch to black obsidian glass'}
                className="p-2 rounded-xl hover:bg-black/[0.06] dark:hover:bg-white/[0.08] text-neutral-600 dark:text-neutral-300 transition-colors"
              >
                {themePolarity === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            </div>

            {/* Primary Navigation */}
            <nav className="space-y-1" aria-label="Library Navigation">
              <button
                type="button"
                onClick={() => setActiveView('home')}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                  activeView === 'home'
                    ? 'bg-neutral-950 text-white dark:bg-white dark:text-black'
                    : 'text-neutral-600 hover:text-neutral-950 hover:bg-black/[0.04] dark:text-neutral-300 dark:hover:text-white dark:hover:bg-white/[0.06]'
                }`}
              >
                <Home className="w-4 h-4 shrink-0" />
                <span>Home</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveView('search')}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                  activeView === 'search'
                    ? 'bg-neutral-950 text-white dark:bg-white dark:text-black'
                    : 'text-neutral-600 hover:text-neutral-950 hover:bg-black/[0.04] dark:text-neutral-300 dark:hover:text-white dark:hover:bg-white/[0.06]'
                }`}
              >
                <Search className="w-4 h-4 shrink-0" />
                <span>Search & Friends</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveView('moments')}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                  activeView === 'moments'
                    ? 'bg-neutral-950 text-white dark:bg-white dark:text-black'
                    : 'text-neutral-600 hover:text-neutral-950 hover:bg-black/[0.04] dark:text-neutral-300 dark:hover:text-white dark:hover:bg-white/[0.06]'
                }`}
              >
                <Camera className="w-4 h-4 shrink-0" />
                <span>Moments & Stories</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveView('liked')}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                  activeView === 'liked'
                    ? 'bg-neutral-950 text-white dark:bg-white dark:text-black'
                    : 'text-neutral-600 hover:text-neutral-950 hover:bg-black/[0.04] dark:text-neutral-300 dark:hover:text-white dark:hover:bg-white/[0.06]'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Heart className="w-4 h-4 shrink-0" />
                  <span>Liked Songs</span>
                </span>
                <span className="text-xs font-mono-tabular opacity-70" data-testid="liked-count">
                  {player.likedTracks.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveView('local')}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                  activeView === 'local'
                    ? 'bg-neutral-950 text-white dark:bg-white dark:text-black'
                    : 'text-neutral-600 hover:text-neutral-950 hover:bg-black/[0.04] dark:text-neutral-300 dark:hover:text-white dark:hover:bg-white/[0.06]'
                }`}
              >
                <span className="flex items-center gap-3">
                  <FolderUp className="w-4 h-4 shrink-0" />
                  <span>Local & URL</span>
                </span>
                {player.localTracks.length > 0 && (
                  <span className="text-xs font-mono-tabular opacity-70">
                    {player.localTracks.length}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setActiveView('profile')}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                  activeView === 'profile'
                    ? 'bg-neutral-950 text-white dark:bg-white dark:text-black'
                    : 'text-neutral-600 hover:text-neutral-950 hover:bg-black/[0.04] dark:text-neutral-300 dark:hover:text-white dark:hover:bg-white/[0.06]'
                }`}
              >
                <User className="w-4 h-4 shrink-0" />
                <span>Profile</span>
              </button>
            </nav>

            {/* Playlists Section */}
            <div className="pt-4 border-t glass-hairline flex-1 min-h-0 flex flex-col">
              <div className="flex items-center justify-between px-1 mb-2">
                <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                  Playlists
                </span>
                <button
                  type="button"
                  onClick={() => setCreatingPlaylist((v) => !v)}
                  aria-label="Create new playlist"
                  className="p-1.5 rounded-lg hover:bg-black/[0.06] dark:hover:bg-white/[0.08] text-neutral-600 dark:text-neutral-300 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              {creatingPlaylist && (
                <form onSubmit={handleCreatePlaylist} className="mb-2.5 flex items-center gap-1.5">
                  <input
                    type="text"
                    value={newPlaylistName}
                    onChange={(e) => setNewPlaylistName(e.target.value)}
                    placeholder="Playlist name..."
                    aria-label="New playlist name"
                    className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg text-xs bg-black/[0.05] dark:bg-white/[0.08] border glass-hairline focus:outline-none focus:ring-1 focus:ring-neutral-400"
                    autoFocus
                  />
                  <button
                    type="submit"
                    className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-neutral-950 text-white dark:bg-white dark:text-black shrink-0"
                  >
                    Add
                  </button>
                </form>
              )}

              <div className="flex-1 overflow-y-auto smooth-scroll space-y-1 pr-1">
                {player.allPlaylists.map((pl) => {
                  const selected = activeView === 'playlist' && selectedPlaylistId === pl.id;
                  return (
                    <button
                      key={pl.id}
                      type="button"
                      onClick={() => {
                        setSelectedPlaylistId(pl.id);
                        setActiveView('playlist');
                      }}
                      className={`w-full text-left px-2.5 py-2 rounded-xl text-xs font-medium truncate transition-colors ${
                        selected
                          ? 'bg-black/[0.08] text-neutral-950 dark:bg-white/[0.12] dark:text-white'
                          : 'text-neutral-600 hover:text-neutral-950 hover:bg-black/[0.04] dark:text-neutral-400 dark:hover:text-white dark:hover:bg-white/[0.06]'
                      }`}
                    >
                      {pl.name}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Bottom Polarity & Audio Spec */}
          <div className="pt-3 border-t glass-hairline space-y-2.5">
            <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl liquid-glass-capsule">
              <button
                type="button"
                onClick={() => setThemePolarity('dark')}
                className={`py-1.5 rounded-xl text-xs font-medium transition-all ${
                  themePolarity === 'dark'
                    ? 'bg-neutral-950 text-white dark:bg-white dark:text-black shadow-sm'
                    : 'text-neutral-600 dark:text-neutral-400'
                }`}
              >
                Obsidian
              </button>
              <button
                type="button"
                onClick={() => setThemePolarity('light')}
                className={`py-1.5 rounded-xl text-xs font-medium transition-all ${
                  themePolarity === 'light'
                    ? 'bg-neutral-950 text-white dark:bg-white dark:text-black shadow-sm'
                    : 'text-neutral-600 dark:text-neutral-400'
                }`}
              >
                Alabaster
              </button>
            </div>
          </div>
        </aside>

        {/* Center Glass Stage */}
        <main className="relative flex-1 min-w-0 rounded-3xl glass-surface flex flex-col overflow-hidden md:h-[calc(100vh-124px)]">
          {/* Animated Monochrome Butterflies Wallpaper on Home */}
          {activeView === 'home' && <MonochromeButterflies />}

          {/* Top Bar */}
          <header className="relative z-10 flex items-center justify-between gap-2 px-4 sm:px-7 py-3 sm:py-4 border-b glass-hairline">
            <div className="flex items-center gap-2 shrink-0 lg:min-w-0 lg:shrink">
              <span className="lg:hidden font-display text-sm sm:text-base font-bold tracking-[0.12em] whitespace-nowrap shrink-0">
                MONOLITH
              </span>
              <span className="hidden lg:inline font-display text-base font-semibold tracking-tight truncate">
                {activeView === 'home' && 'Discover'}
                {activeView === 'search' && (searchMode === 'friends' ? 'Find Friends' : 'Search Any Song')}
                {activeView === 'moments' && 'Moments & Stories'}
                {activeView === 'liked' && 'Liked Songs'}
                {activeView === 'local' && 'Local & Stream Import'}
                {activeView === 'playlist' && (activePlaylist?.name ?? 'Playlist')}
                {activeView === 'profile' && (player.authUser ? 'Account & Profile' : 'Sign In & Profile')}
              </span>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={toggleUiSfx}
                aria-label={uiSfxOn ? 'Mute button sounds' : 'Enable button sounds'}
                aria-pressed={uiSfxOn}
                title={uiSfxOn ? 'Button sounds on' : 'Button sounds muted'}
                data-testid="toggle-ui-sfx"
                className={`liquid-glass-button p-2 rounded-full transition-opacity ${
                  uiSfxOn ? 'opacity-100' : 'opacity-45'
                }`}
              >
                <AudioLines className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setActiveView('search')}
                aria-label="Go to universal song search"
                className="hidden sm:inline-flex liquid-glass-button items-center gap-2 px-3.5 py-2 rounded-full text-xs font-medium whitespace-nowrap shrink-0"
              >
                <Search className="w-3.5 h-3.5" />
                <span>Search Any Song</span>
              </button>

              <button
                type="button"
                onClick={() => setEqOpen(true)}
                aria-label="Open Studio Equalizer"
                className="liquid-glass-button inline-flex items-center gap-2 p-2 sm:px-3.5 sm:py-2 rounded-full text-xs font-medium whitespace-nowrap shrink-0"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Equalizer</span>
              </button>

              <PWAInstallButton onInstalledToast={showToast} />

              <button
                type="button"
                onClick={() => setThemePolarity((p) => (p === 'dark' ? 'light' : 'dark'))}
                aria-label="Toggle monochrome glass theme"
                className="lg:hidden liquid-glass-button p-2 rounded-full"
              >
                {themePolarity === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={() => setActiveView('profile')}
                aria-label="Open user profile"
                data-testid="header-profile-btn"
                className={`liquid-glass-button inline-flex items-center gap-2 p-1 sm:pr-3 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 ${
                  activeView === 'profile' ? 'ring-2 ring-neutral-950/30 dark:ring-white/40' : ''
                }`}
              >
                <span className="w-6 h-6 rounded-full overflow-hidden border border-white/40 shrink-0 bg-neutral-900">
                  <ArtworkImage
                    src={player.profile.avatarUrl}
                    alt={player.profile.displayName}
                    className="w-full h-full object-cover"
                  />
                </span>
                <span className="hidden sm:inline max-w-[115px] truncate">
                  {player.authUser ? player.profile.displayName : 'Sign In'}
                </span>
              </button>
            </div>
          </header>

          {/* Audio Error Banner if stream blocked */}
          {player.audioError && (
            <div className="relative z-10 mx-5 mt-4 px-4 py-2.5 rounded-2xl bg-black/[0.06] dark:bg-white/[0.08] border glass-hairline flex items-center justify-between gap-3 text-xs">
              <span>{player.audioError}</span>
              <button
                type="button"
                onClick={player.dismissError}
                aria-label="Dismiss playback notice"
                className="p-1 rounded-lg hover:bg-black/10 dark:hover:bg-white/10"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Stage Scroll Body */}
          <div className="relative z-10 flex-1 overflow-y-auto smooth-scroll p-4 sm:p-7 pb-44 md:pb-8 space-y-7">
            {/* HOME VIEW */}
            {activeView === 'home' && (
              <>
                {/* Hero Feature Banner */}
                <section className="relative rounded-3xl overflow-hidden border glass-hairline min-h-[240px] sm:min-h-[270px] flex items-end">
                  <img
                    src={HERO_STAGE_IMAGE}
                    alt="Monochrome architectural acoustic listening room"
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 w-full h-full object-cover grayscale"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/45 to-black/15" />

                  <div className="relative z-10 w-full p-6 sm:p-8 flex flex-col sm:flex-row sm:items-end justify-between gap-6 text-white">
                    <div className="space-y-2 max-w-xl">
                      <p className="text-xs font-medium text-neutral-300">
                        Featured Session · {heroTrack.releaseYear ?? '2026'} · {heroTrack.bitrateLabel ?? 'Studio Master'}
                      </p>
                      <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight [text-wrap:balance]">
                        {heroTrack.title}
                      </h1>
                      <p className="text-sm text-neutral-300">
                        {heroTrack.artist} · {heroTrack.album}
                      </p>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <button
                        type="button"
                        onClick={() => player.playTrackFromList(heroTrack, CURATED_TRACKS)}
                        className="inline-flex items-center gap-2.5 px-6 py-3 rounded-full bg-white text-black font-semibold text-sm hover:scale-[1.02] active:scale-[0.98] transition-transform whitespace-nowrap"
                      >
                        {isHeroPlaying ? (
                          <>
                            <Pause className="w-4 h-4 fill-current" />
                            <span>Pause Session</span>
                          </>
                        ) : (
                          <>
                            <Play className="w-4 h-4 fill-current" />
                            <span>Play Featured</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => setFullscreenOpen(true)}
                        aria-label="Open immersive fullscreen player"
                        className="liquid-glass-button p-3 rounded-full text-white"
                      >
                        <Maximize2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </section>

                {/* Mobile & Quick Shortcut Capsules */}
                <div className="flex items-center gap-2 overflow-x-auto smooth-scroll pb-1 lg:hidden">
                  <button
                    type="button"
                    onClick={() => {
                      setSearchMode('friends');
                      setActiveView('search');
                    }}
                    className="liquid-glass-button px-3.5 py-2 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>Find Friends</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveView('liked')}
                    className="liquid-glass-button px-3.5 py-2 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Heart className="w-3.5 h-3.5" />
                    <span>Liked ({player.likedTracks.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveView('local')}
                    className="liquid-glass-button px-3.5 py-2 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <FolderUp className="w-3.5 h-3.5" />
                    <span>Local & URL</span>
                  </button>
                </div>

                {/* Live Rotating Song Quotes */}
                <SongQuotesBanner onPlayQuote={handlePlayQuote} />

                {/* Viral & Trending Songs (Replaces Curated Monochrome Collections) */}
                <section className="space-y-4" data-testid="home-viral-section">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <TrendingUp className="w-4 h-4 shrink-0" />
                      <h2 className="font-display text-xl font-semibold tracking-tight">
                        Viral &amp; Trending Songs
                      </h2>
                    </div>

                    <div className="flex items-center gap-1.5 overflow-x-auto smooth-scroll pb-1 sm:pb-0">
                      {(
                        [
                          { id: 'viral', label: 'Viral Now' },
                          { id: 'tiktok', label: 'TikTok Slow' },
                          { id: 'global', label: 'Global Hits' },
                          { id: 'chill', label: 'Chill Vibes' },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setTrendingMood(tab.id)}
                          data-testid={`viral-tab-${tab.id}`}
                          className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition-all ${
                            trendingMood === tab.id
                              ? 'bg-neutral-950 text-white dark:bg-white dark:text-black shadow-sm'
                              : 'liquid-glass-button text-neutral-700 dark:text-neutral-200'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => loadTrendingSongs(trendingMood, true)}
                        disabled={trendingLoading}
                        aria-label="Refresh viral songs"
                        className="liquid-glass-button p-1.5 rounded-full shrink-0 disabled:opacity-50"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${trendingLoading ? 'animate-spin' : ''}`} />
                      </button>
                    </div>
                  </div>

                  {(() => {
                    const cardSongs =
                      trendingTracks.length >= 4
                        ? trendingTracks.slice(0, 4)
                        : [...trendingTracks, ...CURATED_TRACKS].slice(0, 4);
                    const queueSource = trendingTracks.length > 0 ? trendingTracks : CURATED_TRACKS;
                    return (
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                        {cardSongs.map((track) => {
                          const active = currentTrack?.id === track.id;
                          return (
                            <button
                              key={track.id}
                              type="button"
                              onClick={() => player.playTrackFromList(track, queueSource)}
                              className="group text-left rounded-2xl p-3 bg-black/[0.03] hover:bg-black/[0.06] dark:bg-white/[0.04] dark:hover:bg-white/[0.08] border glass-hairline transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-400 flex flex-col"
                            >
                              <div className="relative aspect-square w-full rounded-xl overflow-hidden mb-3 bg-neutral-900">
                                <ArtworkImage
                                  src={track.artwork}
                                  alt={track.title}
                                  className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                                  monochromeFilter
                                />
                                <span
                                  className={`absolute bottom-2 right-2 w-8 h-8 rounded-full bg-white text-black flex items-center justify-center shadow-lg transition-opacity ${
                                    active ? 'opacity-100' : 'opacity-90 sm:opacity-0 sm:group-hover:opacity-100'
                                  }`}
                                >
                                  {active && player.isPlaying ? (
                                    <Pause className="w-3.5 h-3.5 fill-current" />
                                  ) : (
                                    <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                                  )}
                                </span>
                              </div>
                              <p className="text-[13px] font-semibold leading-snug line-clamp-2">
                                {track.title}
                              </p>
                              <p className="text-xs text-neutral-500 dark:text-neutral-400 truncate mt-0.5">
                                {track.artist}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    );
                  })()}
                </section>

                {/* Suggested For You (Viral & Personalized Song Feed) */}
                <section className="space-y-3" data-testid="home-suggested-section">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-xl font-semibold tracking-tight">
                      Suggested For You
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveView('search')}
                      className="text-xs font-medium text-neutral-500 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white transition-colors"
                    >
                      Search more songs →
                    </button>
                  </div>

                  {(() => {
                    const suggestedPool =
                      trendingTracks.length > 4
                        ? trendingTracks.slice(4, 12)
                        : CURATED_TRACKS;
                    return (
                      <div className="space-y-1">
                        {suggestedPool.map((track, idx) => (
                          <TrackRow
                            key={track.id}
                            track={track}
                            index={idx}
                            isActive={currentTrack?.id === track.id}
                            isPlaying={player.isPlaying}
                            isLiked={player.likedIds.includes(track.id)}
                            customPlaylists={player.customPlaylists}
                            onPlay={() => player.playTrackFromList(track, suggestedPool)}
                            onToggleLike={() => player.toggleLike(track)}
                            onAddToQueue={() => {
                              player.addToQueue(track);
                              showToast(`Added "${track.title}" to queue`);
                            }}
                            onAddToPlaylist={(plId) => {
                              player.addTrackToPlaylist(plId, track);
                              showToast(`Saved "${track.title}" to playlist`);
                            }}
                          />
                        ))}
                      </div>
                    );
                  })()}
                </section>
              </>
            )}

            {/* SEARCH VIEW ("Songs" + "Friends @username") */}
            {activeView === 'search' && (
              <section className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                  <div className="space-y-1.5">
                    <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
                      {searchMode === 'friends' ? 'Discover Friends' : 'Play Any Song'}
                    </h1>
                    <p className="text-sm text-neutral-600 dark:text-neutral-400">
                      {searchMode === 'friends'
                        ? 'Search friends by @username to see the songs they frequently listen to.'
                        : 'Stream full-length songs from YouTube & global catalogs with automatic time-synced lyrics.'}
                    </p>
                  </div>

                  <div
                    className="inline-flex items-center gap-1 p-1 rounded-2xl liquid-glass-capsule self-start shrink-0"
                    role="tablist"
                    aria-label="Search mode"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={searchMode === 'songs'}
                      onClick={() => setSearchMode('songs')}
                      data-testid="search-tab-songs"
                      className={`px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-all whitespace-nowrap ${
                        searchMode === 'songs'
                          ? 'bg-neutral-950 text-white dark:bg-white dark:text-black shadow-sm'
                          : 'text-neutral-600 dark:text-neutral-300'
                      }`}
                    >
                      <Search className="w-3.5 h-3.5" />
                      <span>Songs</span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={searchMode === 'friends'}
                      onClick={() => setSearchMode('friends')}
                      data-testid="search-tab-friends"
                      className={`px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-all whitespace-nowrap ${
                        searchMode === 'friends'
                          ? 'bg-neutral-950 text-white dark:bg-white dark:text-black shadow-sm'
                          : 'text-neutral-600 dark:text-neutral-300'
                      }`}
                    >
                      <Users className="w-3.5 h-3.5" />
                      <span>Friends (@username)</span>
                    </button>
                  </div>
                </div>

                <form onSubmit={handleSearchSubmit} className="flex gap-2.5">
                  <div className="relative flex-1 min-w-0">
                    <Search className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none" />
                    {searchMode === 'songs' ? (
                      <input
                        type="search"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search any song, artist, or album (e.g. Starboy, NIKI, Coldplay)..."
                        aria-label="Search any song, artist, or album"
                        className="w-full pl-11 pr-4 py-3.5 rounded-2xl bg-black/[0.04] dark:bg-white/[0.06] border glass-hairline text-sm focus:outline-none focus:ring-2 focus:ring-neutral-400 dark:focus:ring-white/40"
                      />
                    ) : (
                      <input
                        type="search"
                        value={friendQuery}
                        onChange={(e) => setFriendQuery(e.target.value)}
                        placeholder="Search friend @username or display name..."
                        aria-label="Search friend username"
                        data-testid="friend-search-input"
                        className="w-full pl-11 pr-4 py-3.5 rounded-2xl bg-black/[0.04] dark:bg-white/[0.06] border glass-hairline text-sm focus:outline-none focus:ring-2 focus:ring-neutral-400 dark:focus:ring-white/40"
                      />
                    )}
                  </div>
                  <button
                    type="submit"
                    disabled={searchMode === 'songs' ? searchLoading : friendLoading}
                    className="px-6 py-3.5 rounded-2xl bg-neutral-950 text-white dark:bg-white dark:text-black text-sm font-semibold hover:opacity-90 disabled:opacity-60 transition-opacity whitespace-nowrap shrink-0 shadow-md"
                  >
                    {(searchMode === 'songs' ? searchLoading : friendLoading) ? 'Searching...' : 'Search'}
                  </button>
                </form>

                {searchMode === 'songs' ? (
                  <>
                    {/* Quick Search Suggestions */}
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs text-neutral-500 dark:text-neutral-400 mr-1">Try:</span>
                      {QUICK_SEARCH_TERMS.map((term) => (
                        <button
                          key={term}
                          type="button"
                          onClick={() => {
                            setSearchQuery(term);
                            executeSearch(term);
                          }}
                          className="liquid-glass-button px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap"
                        >
                          {term}
                        </button>
                      ))}
                    </div>

                    {/* Search Results States */}
                    {searchLoading && (
                      <div className="flex items-center justify-center py-16 text-neutral-500 dark:text-neutral-400 gap-3">
                        <Loader2 className="w-5 h-5 animate-spin" />
                        <span className="text-sm">Searching global catalogs...</span>
                      </div>
                    )}

                    {!searchLoading && searchError && (
                      <div className="rounded-2xl p-6 border glass-hairline bg-black/[0.03] dark:bg-white/[0.04] text-sm text-neutral-600 dark:text-neutral-300">
                        {searchError}
                      </div>
                    )}

                    {!searchLoading && !searchError && searchAttempted && searchResults.length === 0 && (
                      <div className="rounded-2xl p-8 border glass-hairline text-center space-y-2">
                        <Disc3 className="w-8 h-8 mx-auto opacity-45" />
                        <p className="text-sm font-medium">No playable tracks matched “{searchQuery}”</p>
                        <p className="text-xs text-neutral-500 dark:text-neutral-400">
                          Try another artist or song title, or import your own audio file in Local & URL.
                        </p>
                      </div>
                    )}

                    {!searchLoading && searchResults.length > 0 && (
                      <div className="space-y-2" data-testid="search-results-list">
                        <div className="flex items-center justify-between px-2">
                          <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                            {searchResults.length} playable tracks found
                          </p>
                        </div>
                        <div className="space-y-1">
                          {searchResults.map((track, idx) => (
                            <TrackRow
                              key={track.id}
                              track={track}
                              index={idx}
                              isActive={currentTrack?.id === track.id}
                              isPlaying={player.isPlaying}
                              isLiked={player.likedIds.includes(track.id)}
                              customPlaylists={player.customPlaylists}
                              onPlay={() => player.playTrackFromList(track, searchResults)}
                              onToggleLike={() => player.toggleLike(track)}
                              onAddToQueue={() => {
                                player.addToQueue(track);
                                showToast(`Added "${track.title}" to queue`);
                              }}
                              onAddToPlaylist={(plId) => {
                                player.addTrackToPlaylist(plId, track);
                                showToast(`Saved "${track.title}" to playlist`);
                              }}
                            />
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  /* FRIENDS DIRECTORY & FREQUENT LISTENING */
                  <div className="space-y-3" data-testid="friend-results-list">
                    {friendLoading ? (
                      <div className="flex items-center justify-center py-14 gap-2 text-neutral-500 dark:text-neutral-400 text-sm">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Finding listeners...</span>
                      </div>
                    ) : friendResults.length === 0 ? (
                      <div className="rounded-3xl p-8 border glass-hairline text-center space-y-2">
                        <Users className="w-8 h-8 mx-auto opacity-45" />
                        <p className="text-sm font-medium">No matching @username found</p>
                        <p className="text-xs text-neutral-500 dark:text-neutral-400">
                          Friends appear here as soon as they create an account in Profile.
                        </p>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {friendResults.map((friend) => {
                          const topHit = friend.topTracks[0];
                          return (
                            <button
                              key={friend.id}
                              type="button"
                              onClick={() => setInspectedFriend(friend)}
                              data-testid={`friend-card-${friend.profile.username}`}
                              className="text-left rounded-3xl glass-surface border glass-hairline p-4 flex items-center gap-3.5 hover:scale-[1.01] transition-transform min-w-0"
                            >
                              <div className="w-12 h-12 rounded-full overflow-hidden border glass-hairline shrink-0 bg-neutral-900">
                                <ArtworkImage
                                  src={friend.profile.avatarUrl}
                                  alt={friend.profile.displayName}
                                  className="w-full h-full object-cover"
                                />
                              </div>
                              <div className="flex-1 min-w-0 space-y-1">
                                <div className="flex items-center justify-between gap-2">
                                  <p className="text-sm font-semibold truncate">
                                    {friend.profile.displayName}
                                  </p>
                                  <span className="text-[11px] font-mono-tabular text-neutral-500 dark:text-neutral-400 shrink-0">
                                    {friend.tracksPlayedCount} plays
                                  </span>
                                </div>
                                <p className="text-xs text-neutral-500 dark:text-neutral-400 truncate">
                                  @{friend.profile.username}
                                  {friend.profile.statusNote ? ` · ${friend.profile.statusNote}` : ''}
                                </p>
                                {topHit ? (
                                  <p className="text-[11px] font-medium inline-flex items-center gap-1.5 text-neutral-700 dark:text-neutral-200 truncate max-w-full">
                                    <Flame className="w-3 h-3 shrink-0" />
                                    <span className="truncate">
                                      Top: {topHit.track.title} ({topHit.plays}x)
                                    </span>
                                  </p>
                                ) : (
                                  <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                                    Tap to view listening profile
                                  </p>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </section>
            )}

            {/* MOMENTS & 24H STORIES FEED */}
            {activeView === 'moments' && (
              <MomentsView
                authUser={player.authUser}
                currentTrack={currentTrack}
                isPlaying={player.isPlaying}
                recentTracks={player.recentTracks}
                likedTracks={player.likedTracks}
                fetchWithAuth={player.fetchWithAuth}
                onPlayTrack={player.playTrackFromList}
                onInspectFriend={openFriendByUsername}
                onGoToProfile={() => setActiveView('profile')}
                onNotify={showToast}
              />
            )}

            {/* LIKED SONGS VIEW */}
            {activeView === 'liked' && (
              <section className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b glass-hairline">
                  <div className="space-y-1.5">
                    <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                      Personal Collection · {player.likedTracks.length} songs
                    </p>
                    <h1 className="font-display text-3xl font-bold tracking-tight">Liked Songs</h1>
                  </div>
                  {player.likedTracks.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        player.playTrackFromList(player.likedTracks[0], player.likedTracks)
                      }
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-neutral-950 text-white dark:bg-white dark:text-black text-sm font-semibold hover:opacity-90 whitespace-nowrap self-start sm:self-auto"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      <span>Play All</span>
                    </button>
                  )}
                </div>

                {player.likedTracks.length === 0 ? (
                  <div className="py-16 text-center space-y-2 text-neutral-500 dark:text-neutral-400">
                    <Heart className="w-8 h-8 mx-auto opacity-40" />
                    <p className="text-sm font-medium text-neutral-800 dark:text-neutral-200">
                      No liked songs yet
                    </p>
                    <p className="text-xs">Tap the heart icon on any track to keep it here.</p>
                  </div>
                ) : (
                  <div className="space-y-1">
                    {player.likedTracks.map((track, idx) => (
                      <TrackRow
                        key={track.id}
                        track={track}
                        index={idx}
                        isActive={currentTrack?.id === track.id}
                        isPlaying={player.isPlaying}
                        isLiked
                        customPlaylists={player.customPlaylists}
                        onPlay={() => player.playTrackFromList(track, player.likedTracks)}
                        onToggleLike={() => player.toggleLike(track)}
                        onAddToQueue={() => {
                          player.addToQueue(track);
                          showToast(`Added "${track.title}" to queue`);
                        }}
                        onAddToPlaylist={(plId) => {
                          player.addTrackToPlaylist(plId, track);
                          showToast(`Saved "${track.title}" to playlist`);
                        }}
                      />
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* PLAYLIST VIEW */}
            {activeView === 'playlist' && activePlaylist && (
              <section className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-end gap-6 pb-6 border-b glass-hairline">
                  <div className="w-36 h-36 sm:w-44 sm:h-44 rounded-3xl overflow-hidden border glass-hairline shrink-0">
                    <ArtworkImage src={activePlaylist.artwork} alt={activePlaylist.name} monochromeFilter />
                  </div>
                  <div className="flex-1 min-w-0 space-y-3">
                    <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                      {activePlaylist.isCustom ? 'Custom Playlist' : 'Curated Collection'} ·{' '}
                      {activePlaylistTracks.length} tracks
                    </p>
                    <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight [text-wrap:balance]">
                      {activePlaylist.name}
                    </h1>
                    <p className="text-sm text-neutral-600 dark:text-neutral-400 max-w-xl">
                      {activePlaylist.description}
                    </p>
                    <div className="flex items-center gap-3 pt-1">
                      {activePlaylistTracks.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            player.playTrackFromList(activePlaylistTracks[0], activePlaylistTracks)
                          }
                          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-neutral-950 text-white dark:bg-white dark:text-black text-sm font-semibold hover:opacity-90 whitespace-nowrap"
                        >
                          <Play className="w-4 h-4 fill-current" />
                          <span>Play Playlist</span>
                        </button>
                      )}
                      {activePlaylist.isCustom && (
                        <button
                          type="button"
                          onClick={() => {
                            player.deletePlaylist(activePlaylist.id);
                            setActiveView('home');
                            showToast(`Deleted "${activePlaylist.name}"`);
                          }}
                          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full border glass-hairline text-xs font-medium hover:bg-black/[0.06] dark:hover:bg-white/[0.08] transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {activePlaylistTracks.length === 0 ? (
                  <div className="py-12 text-center space-y-2 text-neutral-500 dark:text-neutral-400">
                    <p className="text-sm font-medium text-neutral-800 dark:text-neutral-200">
                      This playlist is empty
                    </p>
                    <p className="text-xs">
                      Click the + button on any track in Home or Search to add songs here.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-1">
                    {activePlaylistTracks.map((track, idx) => (
                      <TrackRow
                        key={track.id}
                        track={track}
                        index={idx}
                        isActive={currentTrack?.id === track.id}
                        isPlaying={player.isPlaying}
                        isLiked={player.likedIds.includes(track.id)}
                        customPlaylists={player.customPlaylists}
                        onPlay={() => player.playTrackFromList(track, activePlaylistTracks)}
                        onToggleLike={() => player.toggleLike(track)}
                        onAddToQueue={() => {
                          player.addToQueue(track);
                          showToast(`Added "${track.title}" to queue`);
                        }}
                        onAddToPlaylist={(plId) => {
                          player.addTrackToPlaylist(plId, track);
                          showToast(`Saved "${track.title}" to playlist`);
                        }}
                        onRemoveFromPlaylist={
                          activePlaylist.isCustom
                            ? () => player.removeTrackFromPlaylist(activePlaylist.id, track.id)
                            : undefined
                        }
                      />
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* LOCAL & DIRECT URL VIEW */}
            {activeView === 'local' && (
              <section className="space-y-6">
                <div className="space-y-1.5">
                  <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
                    Local Files & Direct Streams
                  </h1>
                  <p className="text-sm text-neutral-600 dark:text-neutral-400">
                    Drop MP3, WAV, M4A, FLAC, or OGG files from your device, or paste any YouTube link or direct audio URL.
                  </p>
                </div>

                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDraggingFile(true);
                  }}
                  onDragLeave={() => setIsDraggingFile(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDraggingFile(false);
                    handleLocalFileChange(e.dataTransfer.files);
                  }}
                  className={`rounded-3xl border border-dashed p-8 text-center space-y-4 transition-colors ${
                    isDraggingFile
                      ? 'border-neutral-950 bg-black/[0.06] dark:border-white dark:bg-white/[0.09]'
                      : 'glass-hairline bg-black/[0.025] dark:bg-white/[0.03]'
                  }`}
                >
                  <FolderUp className="w-8 h-8 mx-auto opacity-70" strokeWidth={1.5} />
                  <div>
                    <p className="text-sm font-semibold">Drag and drop audio files here</p>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
                      Supports MP3, WAV, M4A, FLAC, OGG — automatically checks synced lyrics too
                    </p>
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="audio/*,.mp3,.wav,.m4a,.flac,.ogg"
                    multiple
                    onChange={(e) => handleLocalFileChange(e.target.files)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-5 py-2.5 rounded-full bg-neutral-950 text-white dark:bg-white dark:text-black text-xs font-semibold hover:opacity-90"
                  >
                    Browse Device Audio
                  </button>
                </div>

                {/* Direct Audio or YouTube URL Form */}
                <form
                  onSubmit={handleAddDirectUrl}
                  className="rounded-3xl border glass-hairline p-5 space-y-3 bg-black/[0.025] dark:bg-white/[0.03]"
                >
                  <div className="flex items-center gap-2 text-xs font-medium text-neutral-500 dark:text-neutral-400">
                    <Link2 className="w-3.5 h-3.5" />
                    <span>Play YouTube Link or Direct Audio URL</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <input
                      type="url"
                      required
                      value={directUrl}
                      onChange={(e) => setDirectUrl(e.target.value)}
                      placeholder="https://youtube.com/watch?v=... or https://example.com/song.mp3"
                      aria-label="YouTube or direct audio URL"
                      className="sm:col-span-3 px-3.5 py-2.5 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] border glass-hairline text-xs focus:outline-none focus:ring-2 focus:ring-neutral-400"
                    />
                    <input
                      type="text"
                      value={directTitle}
                      onChange={(e) => setDirectTitle(e.target.value)}
                      placeholder="Track title (optional)"
                      aria-label="Custom track title"
                      className="px-3.5 py-2.5 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] border glass-hairline text-xs focus:outline-none focus:ring-2 focus:ring-neutral-400"
                    />
                    <input
                      type="text"
                      value={directArtist}
                      onChange={(e) => setDirectArtist(e.target.value)}
                      placeholder="Artist name (optional)"
                      aria-label="Custom artist name"
                      className="px-3.5 py-2.5 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] border glass-hairline text-xs focus:outline-none focus:ring-2 focus:ring-neutral-400"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2.5 rounded-xl bg-neutral-950 text-white dark:bg-white dark:text-black text-xs font-semibold hover:opacity-90"
                    >
                      Add & Play Stream
                    </button>
                  </div>
                </form>

                {player.localTracks.length > 0 && (
                  <div className="space-y-1">
                    {player.localTracks.map((track, idx) => (
                      <TrackRow
                        key={track.id}
                        track={track}
                        index={idx}
                        isActive={currentTrack?.id === track.id}
                        isPlaying={player.isPlaying}
                        isLiked={player.likedIds.includes(track.id)}
                        customPlaylists={player.customPlaylists}
                        onPlay={() => player.playTrackFromList(track, player.localTracks)}
                        onToggleLike={() => player.toggleLike(track)}
                        onAddToQueue={() => {
                          player.addToQueue(track);
                          showToast(`Added "${track.title}" to queue`);
                        }}
                      />
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* USER PROFILE & ACCOUNT VIEW */}
            {activeView === 'profile' && (
              <ProfileView
                authUser={player.authUser}
                authLoading={player.authLoading}
                onSignUp={player.signUpWithEmail}
                onLogIn={player.logInWithEmail}
                onChooseGoogleAccount={player.chooseGoogleAccount}
                onSignInWithFirebaseToken={player.signInWithFirebaseToken}
                onCompleteOAuthPopup={player.completeExternalGoogleLogin}
                onLogOut={player.logOut}
                profile={player.profile}
                onUpdateProfile={player.updateProfile}
                likedTracks={player.likedTracks}
                recentTracks={player.recentTracks}
                playlists={player.allPlaylists}
                currentTrack={currentTrack}
                isPlaying={player.isPlaying}
                likedIds={player.likedIds}
                customPlaylists={player.customPlaylists}
                onPlayTrack={player.playTrackFromList}
                onToggleLike={player.toggleLike}
                onAddToQueue={(track) => {
                  player.addToQueue(track);
                  showToast(`Added "${track.title}" to queue`);
                }}
                onOpenPlaylist={(plId) => {
                  setSelectedPlaylistId(plId);
                  setActiveView('playlist');
                }}
                onNotify={showToast}
              />
            )}
          </div>
        </main>

        {/* Right Glass Panel: Live Synced Lyrics & Queue (Desktop xl+) */}
        {rightPanelMode !== 'closed' && (
          <aside className="hidden xl:flex flex-col w-[360px] shrink-0 rounded-3xl glass-surface overflow-hidden sticky top-5 h-[calc(100vh-124px)]">
            <div className="flex items-center justify-between px-4 py-3.5 border-b glass-hairline">
              <div className="flex items-center gap-1 p-1 rounded-xl bg-black/[0.05] dark:bg-white/[0.07]">
                <button
                  type="button"
                  onClick={() => setRightPanelMode('lyrics')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                    rightPanelMode === 'lyrics'
                      ? 'bg-neutral-950 text-white dark:bg-white dark:text-black'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                  }`}
                >
                  <Mic2 className="w-3.5 h-3.5" />
                  Lyrics
                </button>
                <button
                  type="button"
                  onClick={() => setRightPanelMode('queue')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                    rightPanelMode === 'queue'
                      ? 'bg-neutral-950 text-white dark:bg-white dark:text-black'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                  }`}
                >
                  <ListMusic className="w-3.5 h-3.5" />
                  Queue
                </button>
              </div>

              <button
                type="button"
                onClick={() => setRightPanelMode('closed')}
                aria-label="Hide side panel"
                className="p-1.5 rounded-lg text-neutral-500 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 min-h-0">
              {rightPanelMode === 'lyrics' ? (
                <LyricsPanel
                  track={currentTrack}
                  currentTime={player.currentTime}
                  loading={player.lyricsLoading}
                  onSeek={player.seek}
                  onGenerateLyrics={player.regenerateLyrics}
                />
              ) : (
                <QueuePanel
                  queue={player.queue}
                  currentIndex={player.currentIndex}
                  onSelectTrack={player.selectQueueTrack}
                  onMoveItem={player.moveQueueItem}
                  onRemoveItem={player.removeQueueItem}
                  onClearUpcoming={player.clearUpcomingQueue}
                />
              )}
            </div>

            <div className="px-4 py-3 border-t glass-hairline">
              <SpectrumVisualizer
                analyser={player.analyser}
                isPlaying={player.isPlaying}
                themePolarity={themePolarity}
                className="h-8"
              />
            </div>
          </aside>
        )}
      </div>

      {/* Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          className="fixed top-5 right-5 z-50 px-4 py-2.5 rounded-2xl glass-elevated text-xs font-medium shadow-xl"
        >
          {toastMessage}
        </div>
      )}

      {/* Desktop Floating iOS 27 Liquid Glass Player Dock (md+) */}
      <footer
        className="hidden md:block fixed bottom-3 left-1/2 -translate-x-1/2 w-[calc(100%-32px)] max-w-[1560px] z-40 rounded-[32px] liquid-glass-capsule px-5 py-3"
        aria-label="Playback Controls"
      >
        <div className="grid grid-cols-12 items-center gap-4">
          {/* Left: Active Track Info */}
          <div className="col-span-4 flex items-center gap-3.5 min-w-0">
            <button
              type="button"
              onClick={() => setFullscreenOpen(true)}
              aria-label="Expand Now Playing view"
              className="relative w-12 h-12 rounded-2xl overflow-hidden border glass-hairline shrink-0 group"
            >
              <ArtworkImage
                src={currentTrack?.artwork}
                alt={currentTrack ? `${currentTrack.title} artwork` : 'No track'}
                monochromeFilter
              />
              <span className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                <Maximize2 className="w-4 h-4 text-white" />
              </span>
            </button>

            <div className="min-w-0 flex-1">
              <p
                className="text-sm font-semibold truncate"
                data-testid="player-track-title"
              >
                {currentTrack?.title ?? 'Select a song'}
              </p>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 truncate">
                {currentTrack
                  ? currentTrack.source === 'youtube'
                    ? `${currentTrack.artist} · Full Track · YouTube`
                    : `${currentTrack.artist}${currentTrack.isPreview ? ' · Preview' : ''}`
                  : 'MONOLITH Audio'}
              </p>
            </div>

            {currentTrack && (
              <button
                type="button"
                onClick={() => player.toggleLike(currentTrack)}
                aria-label={isCurrentLiked ? `Unlike ${currentTrack.title}` : `Like ${currentTrack.title}`}
                className="p-2 rounded-xl hover:bg-black/[0.06] dark:hover:bg-white/[0.08] text-neutral-500 dark:text-neutral-400 shrink-0"
              >
                <Heart
                  className={`w-4 h-4 ${
                    isCurrentLiked ? 'fill-current text-neutral-950 dark:text-white' : ''
                  }`}
                />
              </button>
            )}
          </div>

          {/* Center: Transport + Seek Bar */}
          <div className="col-span-4 flex flex-col items-center gap-1.5">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={player.toggleShuffle}
                aria-label="Shuffle"
                aria-pressed={player.isShuffle}
                className={`p-2 rounded-full transition-colors ${
                  player.isShuffle
                    ? 'text-neutral-950 dark:text-white bg-black/[0.07] dark:bg-white/[0.12]'
                    : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                }`}
              >
                <Shuffle className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={player.prevTrack}
                aria-label="Previous track"
                className="p-2 rounded-full text-neutral-700 dark:text-neutral-200 hover:bg-black/[0.06] dark:hover:bg-white/[0.08] transition-colors"
              >
                <SkipBack className="w-4 h-4 fill-current" />
              </button>

              <button
                type="button"
                onClick={player.togglePlayPause}
                aria-label={player.isPlaying ? 'Pause' : 'Play'}
                data-testid="dock-play-pause"
                className="w-10 h-10 rounded-full bg-neutral-950 text-white dark:bg-white dark:text-black flex items-center justify-center hover:scale-105 active:scale-95 transition-transform shadow-md"
              >
                {player.isPlaying ? (
                  <Pause className="w-4 h-4 fill-current" />
                ) : (
                  <Play className="w-4 h-4 fill-current ml-0.5" />
                )}
              </button>

              <button
                type="button"
                onClick={player.nextTrack}
                aria-label="Next track"
                className="p-2 rounded-full text-neutral-700 dark:text-neutral-200 hover:bg-black/[0.06] dark:hover:bg-white/[0.08] transition-colors"
              >
                <SkipForward className="w-4 h-4 fill-current" />
              </button>

              <button
                type="button"
                onClick={player.cycleRepeat}
                aria-label={`Repeat: ${player.repeatMode}`}
                className={`p-2 rounded-full transition-colors ${
                  player.repeatMode !== 'off'
                    ? 'text-neutral-950 dark:text-white bg-black/[0.07] dark:bg-white/[0.12]'
                    : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                }`}
              >
                {player.repeatMode === 'one' ? (
                  <Repeat1 className="w-3.5 h-3.5" />
                ) : (
                  <Repeat className="w-3.5 h-3.5" />
                )}
              </button>
            </div>

            <div className="w-full max-w-md flex items-center gap-2.5">
              <span
                className="text-[11px] font-mono-tabular text-neutral-500 dark:text-neutral-400 w-9 text-right"
                data-testid="player-current-time"
              >
                {formatTime(player.currentTime)}
              </span>
              <div className="relative flex-1 h-1.5 rounded-full bg-black/10 dark:bg-white/15 overflow-hidden">
                <div
                  className="h-full bg-neutral-950 dark:bg-white rounded-full transition-[width] duration-75"
                  style={{ width: `${progressPct}%` }}
                />
                <input
                  type="range"
                  min={0}
                  max={effectiveDuration}
                  step={0.1}
                  value={Math.min(player.currentTime, effectiveDuration)}
                  onChange={(e) => player.seek(Number(e.target.value))}
                  aria-label="Seek track progress"
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
              </div>
              <span className="text-[11px] font-mono-tabular text-neutral-500 dark:text-neutral-400 w-9">
                {formatTime(effectiveDuration)}
              </span>
            </div>
          </div>

          {/* Right: Lyrics, Queue, EQ, Volume, Fullscreen */}
          <div className="col-span-4 flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={() =>
                setRightPanelMode((prev) => (prev === 'lyrics' ? 'closed' : 'lyrics'))
              }
              aria-label="Toggle Lyrics panel"
              className={`hidden xl:inline-flex p-2 rounded-xl transition-colors ${
                rightPanelMode === 'lyrics'
                  ? 'bg-neutral-950 text-white dark:bg-white dark:text-black'
                  : 'text-neutral-500 dark:text-neutral-400 hover:bg-black/[0.06] dark:hover:bg-white/[0.08]'
              }`}
            >
              <Mic2 className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() =>
                setRightPanelMode((prev) => (prev === 'queue' ? 'closed' : 'queue'))
              }
              aria-label="Toggle Queue panel"
              className={`hidden xl:inline-flex p-2 rounded-xl transition-colors ${
                rightPanelMode === 'queue'
                  ? 'bg-neutral-950 text-white dark:bg-white dark:text-black'
                  : 'text-neutral-500 dark:text-neutral-400 hover:bg-black/[0.06] dark:hover:bg-white/[0.08]'
              }`}
            >
              <ListMusic className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setEqOpen(true)}
              aria-label="Open Studio Equalizer"
              className="p-2 rounded-xl text-neutral-500 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white hover:bg-black/[0.06] dark:hover:bg-white/[0.08] transition-colors"
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-2 ml-1 w-28">
              <button
                type="button"
                onClick={player.toggleMute}
                aria-label={player.isMuted ? 'Unmute audio' : 'Mute audio'}
                className="p-1.5 text-neutral-500 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white shrink-0"
              >
                {player.isMuted || player.volume === 0 ? (
                  <VolumeX className="w-4 h-4" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
              </button>
              <div className="relative flex-1 h-1.5 rounded-full bg-black/15 dark:bg-white/20 overflow-hidden">
                <div
                  className="h-full bg-neutral-950 dark:bg-white rounded-full transition-[width] duration-75"
                  style={{ width: `${(player.isMuted ? 0 : player.volume) * 100}%` }}
                />
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={player.isMuted ? 0 : player.volume}
                  onChange={(e) => player.setVolume(Number(e.target.value))}
                  aria-label="Volume"
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => setFullscreenOpen(true)}
              aria-label="Open fullscreen lyrics and player"
              className="p-2 rounded-xl text-neutral-500 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white hover:bg-black/[0.06] dark:hover:bg-white/[0.08] transition-colors"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
          </div>
        </div>
      </footer>

      {/* Mobile iOS 27 Floating Liquid Glass Capsules (< md, <= 14.5% of 844px) */}
      <div className="md:hidden fixed inset-x-0 bottom-0 z-40 pointer-events-none px-3 pb-2.5 space-y-1.5">
        {currentTrack && (
          <div className="pointer-events-auto h-[48px] rounded-[24px] liquid-glass-capsule px-2.5 flex items-center justify-between gap-2.5">
            <button
              type="button"
              onClick={() => {
                setFullscreenMobileTab('player');
                setFullscreenOpen(true);
              }}
              aria-label={`Open full player for ${currentTrack.title}`}
              className="flex items-center gap-2.5 flex-1 min-w-0 text-left"
            >
              <div className="w-8 h-8 rounded-full overflow-hidden shrink-0 border border-white/30">
                <ArtworkImage src={currentTrack.artwork} alt={currentTrack.title} monochromeFilter />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold truncate">{currentTrack.title}</p>
                <p className="text-[10px] text-neutral-600 dark:text-neutral-300 truncate">
                  {currentTrack.artist}
                </p>
              </div>
            </button>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={player.togglePlayPause}
                aria-label={player.isPlaying ? 'Pause' : 'Play'}
                className="w-8 h-8 rounded-full bg-neutral-950 text-white dark:bg-white dark:text-black flex items-center justify-center shadow-sm active:scale-95 transition-transform"
              >
                {player.isPlaying ? (
                  <Pause className="w-3.5 h-3.5 fill-current" />
                ) : (
                  <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                )}
              </button>
              <button
                type="button"
                onClick={player.nextTrack}
                aria-label="Next track"
                className="p-1.5 rounded-full text-neutral-700 dark:text-neutral-200 hover:bg-black/10 dark:hover:bg-white/10 transition-colors"
              >
                <SkipForward className="w-4 h-4 fill-current" />
              </button>
            </div>
          </div>
        )}

        <nav
          className="pointer-events-auto h-[54px] rounded-[28px] liquid-glass-capsule p-1 grid grid-cols-5 items-center"
          aria-label="Mobile Navigation"
          data-testid="mobile-liquid-nav"
        >
          <button
            type="button"
            onClick={() => setActiveView('home')}
            className={`h-full rounded-[22px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-all ${
              activeView === 'home'
                ? 'bg-neutral-950 text-white dark:bg-white dark:text-black shadow-md'
                : 'text-neutral-600 dark:text-neutral-300'
            }`}
          >
            <Home className="w-3.5 h-3.5" />
            <span>Home</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveView('search')}
            className={`h-full rounded-[22px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-all ${
              activeView === 'search'
                ? 'bg-neutral-950 text-white dark:bg-white dark:text-black shadow-md'
                : 'text-neutral-600 dark:text-neutral-300'
            }`}
          >
            <Search className="w-3.5 h-3.5" />
            <span>Search</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveView('moments')}
            className={`h-full rounded-[22px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-all ${
              activeView === 'moments'
                ? 'bg-neutral-950 text-white dark:bg-white dark:text-black shadow-md'
                : 'text-neutral-600 dark:text-neutral-300'
            }`}
          >
            <Camera className="w-3.5 h-3.5" />
            <span>Moments</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setFullscreenMobileTab('lyrics');
              setFullscreenOpen(true);
            }}
            className="h-full rounded-[22px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold text-neutral-600 dark:text-neutral-300 transition-all"
          >
            <Mic2 className="w-3.5 h-3.5" />
            <span>Lyrics</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveView('profile')}
            className={`h-full rounded-[22px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-all ${
              activeView === 'profile'
                ? 'bg-neutral-950 text-white dark:bg-white dark:text-black shadow-md'
                : 'text-neutral-600 dark:text-neutral-300'
            }`}
          >
            <User className="w-3.5 h-3.5" />
            <span>Profile</span>
          </button>
        </nav>
      </div>

      {/* Modals & Overlays */}
      <FullscreenPlayer
        open={fullscreenOpen}
        initialMobilePanel={fullscreenMobileTab}
        onClose={() => setFullscreenOpen(false)}
        track={currentTrack}
        isPlaying={player.isPlaying}
        currentTime={player.currentTime}
        duration={player.duration}
        volume={player.volume}
        isMuted={player.isMuted}
        isShuffle={player.isShuffle}
        repeatMode={player.repeatMode}
        isLiked={isCurrentLiked}
        lyricsLoading={player.lyricsLoading}
        analyser={player.analyser}
        themePolarity={themePolarity}
        queue={player.queue}
        currentIndex={player.currentIndex}
        onTogglePlay={player.togglePlayPause}
        onPrev={player.prevTrack}
        onNext={player.nextTrack}
        onSeek={player.seek}
        onChangeVolume={player.setVolume}
        onToggleMute={player.toggleMute}
        onToggleShuffle={player.toggleShuffle}
        onCycleRepeat={player.cycleRepeat}
        onToggleLike={() => currentTrack && player.toggleLike(currentTrack)}
        onOpenEq={() => setEqOpen(true)}
        onSelectQueueTrack={player.selectQueueTrack}
        onMoveQueueItem={player.moveQueueItem}
        onRemoveQueueItem={player.removeQueueItem}
        onClearUpcoming={player.clearUpcomingQueue}
        onGenerateLyrics={player.regenerateLyrics}
      />

      <EqualizerModal
        open={eqOpen}
        onClose={() => setEqOpen(false)}
        eqSettings={player.eqSettings}
        onSelectPreset={player.selectEqPreset}
        onChangeBand={player.setEqBand}
        playbackRate={player.playbackRate}
        onChangePlaybackRate={player.setPlaybackRate}
        smoothFade={player.smoothFade}
        onToggleSmoothFade={player.toggleSmoothFade}
        sleepSecondsLeft={player.sleepSecondsLeft}
        onSetSleepTimer={player.setSleepTimer}
      />

      <OfflineIndicator />

      <FriendProfileModal
        friend={inspectedFriend}
        currentTrack={currentTrack}
        isPlaying={player.isPlaying}
        onClose={() => setInspectedFriend(null)}
        onPlayTrack={player.playTrackFromList}
      />
    </div>
  );
}
