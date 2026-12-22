import { useEffect, useMemo, useRef } from 'react';
import { Loader2, Mic2, Sparkles } from 'lucide-react';
import type { Track } from '../types/music';
import { formatTime, getActiveLyricIndex, parseLrc, parsePlainLyrics } from '../utils/lyrics';

interface LyricsPanelProps {
  track: Track | null;
  currentTime: number;
  loading: boolean;
  onSeek: (seconds: number) => void;
  onGenerateLyrics?: (track: Track) => void;
  largeMode?: boolean;
}

export function LyricsPanel({
  track,
  currentTime,
  loading,
  onSeek,
  onGenerateLyrics,
  largeMode = false,
}: LyricsPanelProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const activeLineRef = useRef<HTMLButtonElement | null>(null);

  const syncedLines = useMemo(() => parseLrc(track?.syncedLyrics), [track?.syncedLyrics]);
  const plainLines = useMemo(() => parsePlainLyrics(track?.plainLyrics), [track?.plainLyrics]);
  const activeIndex = useMemo(
    () => getActiveLyricIndex(syncedLines, currentTime),
    [syncedLines, currentTime]
  );

  useEffect(() => {
    if (activeIndex < 0 || !activeLineRef.current || !containerRef.current) return;
    activeLineRef.current.scrollIntoView({
      behavior: 'smooth',
      block: 'center',
    });
  }, [activeIndex]);

  if (!track) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-center px-6 py-12 text-neutral-500 dark:text-neutral-400">
        <Mic2 className="w-8 h-8 mb-3 opacity-50" strokeWidth={1.5} />
        <p className="text-sm font-medium text-neutral-800 dark:text-neutral-200">No track active</p>
        <p className="text-xs mt-1 max-w-[220px]">Select any song to view live time-synced lyrics.</p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-center px-6 py-12 text-neutral-500 dark:text-neutral-400">
        <Loader2 className="w-6 h-6 mb-3 animate-spin opacity-75" />
        <p className="text-sm font-medium text-neutral-800 dark:text-neutral-200">
          Syncing lyrics for track
        </p>
        <p className="text-xs mt-1 truncate max-w-[220px]">{track.title}</p>
      </div>
    );
  }

  if (syncedLines.length > 0) {
    return (
      <div
        ref={containerRef}
        data-testid="synced-lyrics-list"
        className={`h-full overflow-y-auto smooth-scroll px-4 ${largeMode ? 'py-14 space-y-5' : 'py-6 space-y-3'}`}
      >
        {(track.lyricsSource === 'gemini-synced' ||
          track.lyricsSource === 'lyricsovh' ||
          track.lyricsSource === 'synced-verse') && (
          <div className="flex items-center justify-between gap-2 px-3 pb-2 border-b glass-hairline text-[11px] text-neutral-500 dark:text-neutral-400">
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="w-3 h-3" />
              <span>
                {track.lyricsSource === 'gemini-synced'
                  ? 'AI-Synced Lyrics · Tailored to Track'
                  : 'Time-Synced Lyrics · Auto-Aligned'}
              </span>
            </span>
            {onGenerateLyrics && (
              <button
                type="button"
                onClick={() => onGenerateLyrics(track)}
                className="hover:text-neutral-950 dark:hover:text-white underline underline-offset-2"
              >
                Refresh
              </button>
            )}
          </div>
        )}

        {syncedLines.map((line, idx) => {
          const isActive = idx === activeIndex;
          const isPast = activeIndex >= 0 && idx < activeIndex;
          return (
            <button
              key={`${line.time}-${idx}`}
              ref={isActive ? activeLineRef : undefined}
              type="button"
              onClick={() => onSeek(line.time)}
              aria-label={`Jump to ${formatTime(line.time)}: ${line.text}`}
              data-active={isActive ? 'true' : 'false'}
              className={`w-full text-left rounded-xl px-3 py-2 transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-400 dark:focus-visible:ring-white/50 ${
                largeMode ? 'text-2xl sm:text-3xl leading-snug' : 'text-[17px] leading-snug'
              } font-display font-semibold tracking-tight ${
                isActive
                  ? 'text-neutral-950 dark:text-white opacity-100 scale-[1.01] bg-black/[0.05] dark:bg-white/[0.08]'
                  : isPast
                    ? 'text-neutral-500 dark:text-neutral-400 opacity-45 hover:opacity-80'
                    : 'text-neutral-600 dark:text-neutral-300 opacity-55 hover:opacity-90'
              }`}
            >
              <span className="block">{line.text}</span>
            </button>
          );
        })}
      </div>
    );
  }

  if (plainLines.length > 0) {
    return (
      <div className={`h-full overflow-y-auto smooth-scroll px-5 ${largeMode ? 'py-12 space-y-4' : 'py-6 space-y-3'}`}>
        <div className="flex items-center justify-between gap-2 pb-2 border-b glass-hairline text-xs text-neutral-500 dark:text-neutral-400">
          <span>Static lyrics</span>
          {onGenerateLyrics && (
            <button
              type="button"
              onClick={() => onGenerateLyrics(track)}
              className="liquid-glass-button px-2.5 py-1 rounded-full text-[11px] font-medium inline-flex items-center gap-1"
            >
              <Sparkles className="w-3 h-3" />
              <span>Sync Timing</span>
            </button>
          )}
        </div>
        {plainLines.map((line, idx) => (
          <p
            key={idx}
            className={`${largeMode ? 'text-xl sm:text-2xl' : 'text-base'} font-medium leading-relaxed text-neutral-800 dark:text-neutral-200`}
          >
            {line}
          </p>
        ))}
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center h-full text-center px-6 py-12 text-neutral-500 dark:text-neutral-400 space-y-3">
      <Mic2 className="w-8 h-8 opacity-40" strokeWidth={1.5} />
      <div className="space-y-1">
        <p className="text-sm font-medium text-neutral-800 dark:text-neutral-200">
          Lyrics ready to sync
        </p>
        <p className="text-xs max-w-[240px]">
          {`Tap below to load time-synced lyrics for “${track.title}”.`}
        </p>
      </div>
      {onGenerateLyrics && (
        <button
          type="button"
          onClick={() => onGenerateLyrics(track)}
          className="liquid-glass-button px-4 py-2 rounded-full text-xs font-semibold text-neutral-950 dark:text-white inline-flex items-center gap-1.5"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Load Synced Lyrics</span>
        </button>
      )}
    </div>
  );
}
