import { useEffect, useState } from 'react';
import {
  ChevronDown,
  Heart,
  ListMusic,
  Mic2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { RepeatMode, ThemePolarity, Track } from '../types/music';
import { formatTime } from '../utils/lyrics';
import { ArtworkImage } from './ArtworkImage';
import { LyricsPanel } from './LyricsPanel';
import { QueuePanel } from './QueuePanel';
import { SpectrumVisualizer } from './SpectrumVisualizer';

interface FullscreenPlayerProps {
  open: boolean;
  onClose: () => void;
  track: Track | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  isShuffle: boolean;
  repeatMode: RepeatMode;
  isLiked: boolean;
  lyricsLoading: boolean;
  analyser: AnalyserNode | null;
  themePolarity: ThemePolarity;
  queue: Track[];
  currentIndex: number;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (sec: number) => void;
  onChangeVolume: (vol: number) => void;
  onToggleMute: () => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onToggleLike: () => void;
  onOpenEq: () => void;
  onSelectQueueTrack: (idx: number) => void;
  onMoveQueueItem: (from: number, to: number) => void;
  onRemoveQueueItem: (idx: number) => void;
  onClearUpcoming: () => void;
  onGenerateLyrics?: (track: Track) => void;
  initialMobilePanel?: 'player' | 'lyrics' | 'queue';
}

export function FullscreenPlayer({
  open,
  initialMobilePanel = 'player',
  onClose,
  track,
  isPlaying,
  currentTime,
  duration,
  volume,
  isMuted,
  isShuffle,
  repeatMode,
  isLiked,
  lyricsLoading,
  analyser,
  themePolarity,
  queue,
  currentIndex,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onChangeVolume,
  onToggleMute,
  onToggleShuffle,
  onCycleRepeat,
  onToggleLike,
  onOpenEq,
  onSelectQueueTrack,
  onMoveQueueItem,
  onRemoveQueueItem,
  onClearUpcoming,
  onGenerateLyrics,
}: FullscreenPlayerProps) {
  const [tab, setTab] = useState<'lyrics' | 'queue'>('lyrics');
  const [mobilePanel, setMobilePanel] = useState<'player' | 'lyrics' | 'queue'>(initialMobilePanel);

  useEffect(() => {
    if (open) {
      setMobilePanel(initialMobilePanel);
    }
  }, [open, initialMobilePanel]);

  if (!open || !track) return null;

  const effectiveDuration = duration > 0 ? duration : track.duration || 30;
  const progressPct = Math.min(100, Math.max(0, (currentTime / effectiveDuration) * 100));

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[#f5f5f7] dark:bg-[#050507] text-neutral-950 dark:text-white overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Immersive Now Playing"
      data-testid="fullscreen-player"
    >
      {/* Blurred Monochrome Atmospheric Artwork Backdrop */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <div className="absolute inset-0 scale-125 opacity-25 dark:opacity-30 blur-3xl grayscale">
          <ArtworkImage src={track.artwork} alt="" className="w-full h-full object-cover" />
        </div>
        <div className="absolute inset-0 bg-gradient-to-b from-white/75 via-white/80 to-white/95 dark:from-black/65 dark:via-black/75 dark:to-black/95" />
      </div>

      {/* Top Bar */}
      <header className="relative z-10 flex items-center justify-between px-5 sm:px-10 py-4 border-b glass-hairline">
        <button
          type="button"
          onClick={onClose}
          aria-label="Exit fullscreen player"
          className="liquid-glass-button inline-flex items-center gap-2 px-3.5 py-2 rounded-full text-sm font-medium"
        >
          <ChevronDown className="w-5 h-5" />
          <span className="hidden sm:inline">Minimize</span>
        </button>

        {/* Mobile View Switcher */}
        <div className="flex lg:hidden items-center gap-1 p-1 rounded-xl bg-black/[0.06] dark:bg-white/[0.08]">
          {(['player', 'lyrics', 'queue'] as const).map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setMobilePanel(item)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition-colors ${
                mobilePanel === item
                  ? 'bg-neutral-950 text-white dark:bg-white dark:text-black'
                  : 'text-neutral-600 dark:text-neutral-400'
              }`}
            >
              {item}
            </button>
          ))}
        </div>

        <div className="hidden lg:block text-center">
          <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
            Playing from {track.album}
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenEq}
          aria-label="Open Studio Equalizer"
          className="liquid-glass-button inline-flex items-center gap-2 px-3.5 py-2 rounded-full text-sm font-medium"
        >
          <SlidersHorizontal className="w-4 h-4" />
          <span className="hidden sm:inline">Equalizer</span>
        </button>
      </header>

      {/* Main Content Split */}
      <div className="relative z-10 flex-1 min-h-0 max-w-6xl w-full mx-auto px-5 sm:px-10 py-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        {/* Left Artwork + Transport */}
        <div
          className={`lg:col-span-5 flex flex-col items-center lg:items-start justify-center space-y-6 ${
            mobilePanel === 'player' ? 'flex' : 'hidden lg:flex'
          }`}
        >
          <div
            className={`w-64 h-64 sm:w-80 sm:h-80 lg:w-full lg:max-w-[360px] aspect-square rounded-3xl overflow-hidden glass-elevated transition-transform duration-500 ${
              isPlaying ? 'scale-100' : 'scale-[0.96]'
            }`}
          >
            <ArtworkImage src={track.artwork} alt={`${track.title} album art`} monochromeFilter />
          </div>

          <div className="w-full max-w-[360px] space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <h2 className="font-display text-2xl font-bold tracking-tight truncate">
                  {track.title}
                </h2>
                <p className="text-sm text-neutral-600 dark:text-neutral-400 truncate mt-0.5">
                  {track.artist}
                  {track.source === 'youtube'
                    ? ' · Full Length · YouTube'
                    : track.isPreview
                      ? ' · Preview'
                      : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={onToggleLike}
                aria-label={isLiked ? `Unlike ${track.title}` : `Like ${track.title}`}
                className="p-2.5 rounded-full hover:bg-black/[0.06] dark:hover:bg-white/[0.08] transition-colors shrink-0"
              >
                <Heart
                  className={`w-5 h-5 ${isLiked ? 'fill-current text-neutral-950 dark:text-white' : 'text-neutral-500 dark:text-neutral-400'}`}
                />
              </button>
            </div>

            {/* Live Spectrum */}
            <SpectrumVisualizer
              analyser={analyser}
              isPlaying={isPlaying}
              themePolarity={themePolarity}
              className="h-10"
            />

            {/* Progress Bar */}
            <div className="space-y-1.5">
              <div className="relative h-2 rounded-full bg-black/10 dark:bg-white/15 overflow-hidden">
                <div
                  className="h-full bg-neutral-950 dark:bg-white rounded-full transition-[width] duration-100"
                  style={{ width: `${progressPct}%` }}
                />
                <input
                  type="range"
                  min={0}
                  max={effectiveDuration}
                  step={0.1}
                  value={Math.min(currentTime, effectiveDuration)}
                  onChange={(e) => onSeek(Number(e.target.value))}
                  aria-label="Seek playback position"
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
              </div>
              <div className="flex items-center justify-between text-xs font-mono-tabular text-neutral-500 dark:text-neutral-400">
                <span>{formatTime(currentTime)}</span>
                <span>{formatTime(effectiveDuration)}</span>
              </div>
            </div>

            {/* Primary Controls */}
            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={onToggleShuffle}
                aria-label="Toggle shuffle"
                aria-pressed={isShuffle}
                className={`p-2.5 rounded-full transition-colors ${
                  isShuffle
                    ? 'text-neutral-950 dark:text-white bg-black/[0.07] dark:bg-white/[0.12]'
                    : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
                }`}
              >
                <Shuffle className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={onPrev}
                aria-label="Previous track"
                className="p-3 rounded-full hover:bg-black/[0.06] dark:hover:bg-white/[0.08] transition-colors"
              >
                <SkipBack className="w-6 h-6 fill-current" />
              </button>

              <button
                type="button"
                onClick={onTogglePlay}
                aria-label={isPlaying ? 'Pause playback' : 'Play playback'}
                className="w-14 h-14 rounded-full bg-neutral-950 text-white dark:bg-white dark:text-black flex items-center justify-center shadow-xl hover:scale-105 active:scale-95 transition-transform"
              >
                {isPlaying ? (
                  <Pause className="w-6 h-6 fill-current" />
                ) : (
                  <Play className="w-6 h-6 fill-current ml-0.5" />
                )}
              </button>

              <button
                type="button"
                onClick={onNext}
                aria-label="Next track"
                className="p-3 rounded-full hover:bg-black/[0.06] dark:hover:bg-white/[0.08] transition-colors"
              >
                <SkipForward className="w-6 h-6 fill-current" />
              </button>

              <button
                type="button"
                onClick={onCycleRepeat}
                aria-label={`Repeat mode: ${repeatMode}`}
                className={`p-2.5 rounded-full transition-colors ${
                  repeatMode !== 'off'
                    ? 'text-neutral-950 dark:text-white bg-black/[0.07] dark:bg-white/[0.12]'
                    : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
                }`}
              >
                {repeatMode === 'one' ? (
                  <Repeat1 className="w-4 h-4" />
                ) : (
                  <Repeat className="w-4 h-4" />
                )}
              </button>
            </div>

            {/* Volume */}
            <div className="flex items-center gap-3 pt-1">
              <button
                type="button"
                onClick={onToggleMute}
                aria-label={isMuted ? 'Unmute' : 'Mute'}
                className="p-1.5 text-neutral-500 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white shrink-0"
              >
                {isMuted || volume === 0 ? (
                  <VolumeX className="w-4 h-4" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
              </button>
              <div className="relative flex-1 h-1.5 rounded-full bg-black/15 dark:bg-white/20 overflow-hidden">
                <div
                  className="h-full bg-neutral-950 dark:bg-white rounded-full transition-[width] duration-75"
                  style={{ width: `${(isMuted ? 0 : volume) * 100}%` }}
                />
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={isMuted ? 0 : volume}
                  onChange={(e) => onChangeVolume(Number(e.target.value))}
                  aria-label="Fullscreen volume"
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Right Lyrics / Queue Glass Panel */}
        <div
          className={`lg:col-span-7 h-[65vh] lg:h-[74vh] rounded-3xl glass-surface flex flex-col overflow-hidden ${
            mobilePanel !== 'player' ? 'flex' : 'hidden lg:flex'
          }`}
        >
          <div className="hidden lg:flex items-center justify-between px-6 py-4 border-b glass-hairline">
            <div className="flex items-center gap-1 p-1 rounded-xl bg-black/[0.05] dark:bg-white/[0.07]">
              <button
                type="button"
                onClick={() => setTab('lyrics')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                  tab === 'lyrics'
                    ? 'bg-neutral-950 text-white dark:bg-white dark:text-black'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                }`}
              >
                <Mic2 className="w-3.5 h-3.5" />
                Lyrics
              </button>
              <button
                type="button"
                onClick={() => setTab('queue')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                  tab === 'queue'
                    ? 'bg-neutral-950 text-white dark:bg-white dark:text-black'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                }`}
              >
                <ListMusic className="w-3.5 h-3.5" />
                Up Next
              </button>
            </div>
            <span className="text-xs font-mono-tabular text-neutral-500 dark:text-neutral-400">
              {track.bitrateLabel ??
                (track.source === 'youtube' ? 'Full Length · YouTube' : 'Full Stream')}
            </span>
          </div>

          <div className="flex-1 min-h-0">
            {(mobilePanel === 'queue' || (mobilePanel === 'player' && tab === 'queue')) ? (
              <QueuePanel
                queue={queue}
                currentIndex={currentIndex}
                onSelectTrack={onSelectQueueTrack}
                onMoveItem={onMoveQueueItem}
                onRemoveItem={onRemoveQueueItem}
                onClearUpcoming={onClearUpcoming}
              />
            ) : (
              <LyricsPanel
                track={track}
                currentTime={currentTime}
                loading={lyricsLoading}
                onSeek={onSeek}
                onGenerateLyrics={onGenerateLyrics}
                largeMode
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
