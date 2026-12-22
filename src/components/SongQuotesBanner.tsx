import { useCallback, useEffect, useState } from 'react';
import { ChevronRight, Play, Quote, RefreshCw } from 'lucide-react';
import type { SongQuote } from '../types/music';

interface SongQuotesBannerProps {
  onPlayQuote: (songTitle: string, artist: string) => void;
}

const FALLBACK_QUOTES: SongQuote[] = [
  {
    id: 'local-q-1',
    quote: 'In the quiet between midnight chords, every memory finds its own echo.',
    songTitle: 'Obsidian Nocturne',
    artist: 'Kaelen Vance',
    mood: 'Nocturnal',
  },
  {
    id: 'local-q-2',
    quote: 'We were never afraid of the dark; we just waited for the chorus to bring us home.',
    songTitle: 'Blinding Lights',
    artist: 'The Weeknd',
    mood: 'Electric',
  },
  {
    id: 'local-q-3',
    quote: 'Every mile away from yesterday sounds sweeter when played in monochrome.',
    songTitle: 'lowkey',
    artist: 'NIKI',
    mood: 'Midnight',
  },
];

export function SongQuotesBanner({ onPlayQuote }: SongQuotesBannerProps) {
  const [quotes, setQuotes] = useState<SongQuote[]>(FALLBACK_QUOTES);
  const [activeIdx, setActiveIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const loadQuotes = useCallback(async (forceRefresh = false) => {
    setRefreshing(true);
    try {
      const res = await fetch(`/api/quotes${forceRefresh ? '?refresh=1' : ''}`);
      if (!res.ok) return;
      const data = (await res.json()) as { quotes?: SongQuote[] };
      if (Array.isArray(data.quotes) && data.quotes.length > 0) {
        setQuotes(data.quotes);
        setActiveIdx(0);
      }
    } catch {
      // keep fallback quotes
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadQuotes(false);
  }, [loadQuotes]);

  useEffect(() => {
    if (paused || quotes.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % quotes.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [paused, quotes.length]);

  const current = quotes[activeIdx % quotes.length] ?? FALLBACK_QUOTES[0];

  return (
    <section
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      data-testid="home-song-quotes"
      aria-label="Live rotating song quotes"
      className="relative rounded-3xl glass-surface border glass-hairline p-5 sm:p-6 overflow-hidden"
    >
      <div className="flex items-center justify-between gap-3 mb-3">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-7 h-7 rounded-full bg-neutral-950 text-white dark:bg-white dark:text-black flex items-center justify-center shrink-0">
            <Quote className="w-3.5 h-3.5" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-neutral-500 dark:text-neutral-400">
              Lyric Pulse · {current.mood}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => loadQuotes(true)}
            disabled={refreshing}
            aria-label="Update song quotes"
            className="liquid-glass-button p-2 rounded-full text-neutral-700 dark:text-neutral-200 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => setActiveIdx((prev) => (prev + 1) % quotes.length)}
            aria-label="Next song quote"
            data-testid="next-quote-btn"
            className="liquid-glass-button inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[11px] font-semibold"
          >
            <span>Next</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="min-h-[82px] flex flex-col justify-between gap-4">
        <div
          key={current.id}
          className="quote-enter flex flex-col sm:flex-row sm:items-end justify-between gap-4"
        >
          <div className="space-y-2 max-w-2xl min-w-0">
            <p
              data-testid="active-song-quote-text"
              className="font-display text-lg sm:text-xl font-semibold tracking-tight leading-snug text-neutral-950 dark:text-white"
            >
              “{current.quote}”
            </p>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 truncate">
              {current.songTitle} · {current.artist}
            </p>
          </div>

          <button
            type="button"
            onClick={() => onPlayQuote(current.songTitle, current.artist)}
            className="self-start sm:self-end inline-flex items-center gap-2 px-4 py-2 rounded-full bg-neutral-950 text-white dark:bg-white dark:text-black text-xs font-semibold hover:scale-[1.02] active:scale-[0.98] transition-transform whitespace-nowrap shrink-0 shadow-md"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Play Song</span>
          </button>
        </div>

        {/* Smooth Auto-Rotate Progress Dots */}
        <div className="flex items-center gap-1.5 pt-1">
          {quotes.slice(0, 8).map((q, idx) => (
            <button
              key={q.id}
              type="button"
              onClick={() => setActiveIdx(idx)}
              aria-label={`Show quote ${idx + 1}`}
              className={`h-1 rounded-full transition-all duration-300 ${
                idx === activeIdx % Math.min(8, quotes.length)
                  ? 'w-7 bg-neutral-950 dark:bg-white'
                  : 'w-2 bg-black/15 dark:bg-white/20 hover:bg-black/35 dark:hover:bg-white/40'
              }`}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
