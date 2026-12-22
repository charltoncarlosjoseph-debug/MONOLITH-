import { ArrowDown, ArrowUp, ListMusic, Play, Trash2, X } from 'lucide-react';
import type { Track } from '../types/music';
import { formatTime } from '../utils/lyrics';
import { ArtworkImage } from './ArtworkImage';

interface QueuePanelProps {
  queue: Track[];
  currentIndex: number;
  onSelectTrack: (index: number) => void;
  onMoveItem: (fromIndex: number, toIndex: number) => void;
  onRemoveItem: (index: number) => void;
  onClearUpcoming: () => void;
}

export function QueuePanel({
  queue,
  currentIndex,
  onSelectTrack,
  onMoveItem,
  onRemoveItem,
  onClearUpcoming,
}: QueuePanelProps) {
  const currentTrack = currentIndex >= 0 && currentIndex < queue.length ? queue[currentIndex] : null;
  const upcoming = queue
    .map((track, idx) => ({ track, idx }))
    .filter(({ idx }) => idx > currentIndex);

  if (queue.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-center px-6 py-12 text-neutral-500 dark:text-neutral-400">
        <ListMusic className="w-8 h-8 mb-3 opacity-45" strokeWidth={1.5} />
        <p className="text-sm font-medium text-neutral-800 dark:text-neutral-200">Queue is empty</p>
        <p className="text-xs mt-1 max-w-[220px]">Play a track or add songs from search to build your session.</p>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto px-4 py-4 space-y-6">
      {currentTrack && (
        <div>
          <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400 mb-2.5 px-1">
            Now Playing
          </p>
          <div className="flex items-center gap-3 p-2.5 rounded-2xl bg-black/[0.04] dark:bg-white/[0.07] border glass-hairline">
            <div className="w-11 h-11 rounded-xl overflow-hidden shrink-0">
              <ArtworkImage src={currentTrack.artwork} alt={currentTrack.title} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-neutral-950 dark:text-white truncate">
                {currentTrack.title}
              </p>
              <p className="text-xs text-neutral-600 dark:text-neutral-400 truncate">
                {currentTrack.artist}
              </p>
            </div>
            <span className="text-xs font-mono-tabular text-neutral-500 dark:text-neutral-400 pr-1">
              {formatTime(currentTrack.duration)}
            </span>
          </div>
        </div>
      )}

      <div>
        <div className="flex items-center justify-between px-1 mb-2.5">
          <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
            Up Next · {upcoming.length}
          </p>
          {upcoming.length > 0 && (
            <button
              type="button"
              onClick={onClearUpcoming}
              className="text-xs font-medium text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white transition-colors inline-flex items-center gap-1 whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear
            </button>
          )}
        </div>

        {upcoming.length === 0 ? (
          <p className="text-xs text-neutral-500 dark:text-neutral-400 px-1 py-4">
            No upcoming tracks queued. Use “Add to queue” on any song.
          </p>
        ) : (
          <ul className="space-y-1.5" data-testid="queue-upcoming-list">
            {upcoming.map(({ track, idx }) => (
              <li
                key={`${track.id}-${idx}`}
                className="group flex items-center gap-2.5 p-2 rounded-xl hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors"
              >
                <button
                  type="button"
                  onClick={() => onSelectTrack(idx)}
                  aria-label={`Play ${track.title} from queue`}
                  className="flex items-center gap-3 min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-400 rounded-lg"
                >
                  <div className="relative w-10 h-10 rounded-lg overflow-hidden shrink-0">
                    <ArtworkImage src={track.artwork} alt={track.title} />
                    <span className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                      <Play className="w-4 h-4 text-white fill-white" />
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-neutral-900 dark:text-neutral-100 truncate">
                      {track.title}
                    </p>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400 truncate">
                      {track.artist}
                    </p>
                  </div>
                </button>

                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    disabled={idx <= currentIndex + 1}
                    onClick={() => onMoveItem(idx, idx - 1)}
                    aria-label={`Move ${track.title} up`}
                    className="p-1.5 rounded-lg text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white disabled:opacity-25 transition-colors"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx >= queue.length - 1}
                    onClick={() => onMoveItem(idx, idx + 1)}
                    aria-label={`Move ${track.title} down`}
                    className="p-1.5 rounded-lg text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white disabled:opacity-25 transition-colors"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveItem(idx)}
                    aria-label={`Remove ${track.title} from queue`}
                    className="p-1.5 rounded-lg text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
