import { useState } from 'react';
import { Heart, ListPlus, Pause, Play, Plus, Trash2 } from 'lucide-react';
import type { Playlist, Track } from '../types/music';
import { formatTime } from '../utils/lyrics';
import { ArtworkImage } from './ArtworkImage';

interface TrackRowProps {
  track: Track;
  index: number;
  isActive: boolean;
  isPlaying: boolean;
  isLiked: boolean;
  customPlaylists: Playlist[];
  onPlay: () => void;
  onToggleLike: () => void;
  onAddToQueue: () => void;
  onAddToPlaylist?: (playlistId: string) => void;
  onRemoveFromPlaylist?: () => void;
}

export function TrackRow({
  track,
  index,
  isActive,
  isPlaying,
  isLiked,
  customPlaylists,
  onPlay,
  onToggleLike,
  onAddToQueue,
  onAddToPlaylist,
  onRemoveFromPlaylist,
}: TrackRowProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div
      className={`group relative flex items-center gap-3 px-3 py-2.5 rounded-2xl transition-colors ${
        isActive
          ? 'bg-black/[0.06] dark:bg-white/[0.09]'
          : 'hover:bg-black/[0.035] dark:hover:bg-white/[0.05]'
      }`}
    >
      <button
        type="button"
        onClick={onPlay}
        aria-label={isActive && isPlaying ? `Pause ${track.title}` : `Play ${track.title} by ${track.artist}`}
        className="flex items-center gap-3.5 flex-1 min-w-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-400 dark:focus-visible:ring-white/50 rounded-xl"
      >
        <span className="w-6 text-center text-xs font-mono-tabular text-neutral-500 dark:text-neutral-400 shrink-0 hidden sm:inline-flex items-center justify-center">
          {isActive && isPlaying ? (
            <Pause className="w-3.5 h-3.5 fill-current text-neutral-950 dark:text-white" />
          ) : (
            <span className="group-hover:hidden">{index + 1}</span>
          )}
          {!(isActive && isPlaying) && (
            <Play className="w-3.5 h-3.5 fill-current text-neutral-950 dark:text-white hidden group-hover:block" />
          )}
        </span>

        <div className="relative w-11 h-11 rounded-xl overflow-hidden shrink-0 border glass-hairline">
          <ArtworkImage src={track.artwork} alt={`${track.title} cover`} monochromeFilter />
          <span className="sm:hidden absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
            {isActive && isPlaying ? (
              <Pause className="w-4 h-4 text-white fill-white" />
            ) : (
              <Play className="w-4 h-4 text-white fill-white" />
            )}
          </span>
        </div>

        <div className="min-w-0 flex-1">
          <p
            className={`text-sm font-semibold truncate ${
              isActive
                ? 'text-neutral-950 dark:text-white'
                : 'text-neutral-900 dark:text-neutral-100'
            }`}
          >
            {track.title}
          </p>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 truncate mt-0.5">
            {track.artist}
            <span aria-hidden="true"> · </span>
            {track.album}
            {track.isPreview ? (
              <>
                <span aria-hidden="true"> · </span>
                <span>Preview</span>
              </>
            ) : null}
          </p>
        </div>
      </button>

      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={onToggleLike}
          aria-label={isLiked ? `Unlike ${track.title}` : `Like ${track.title}`}
          className="p-2 rounded-xl text-neutral-500 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors"
        >
          <Heart
            className={`w-4 h-4 ${
              isLiked ? 'fill-current text-neutral-950 dark:text-white' : ''
            }`}
          />
        </button>

        <button
          type="button"
          onClick={onAddToQueue}
          aria-label={`Add ${track.title} to queue`}
          className="p-2 rounded-xl text-neutral-500 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors"
        >
          <ListPlus className="w-4 h-4" />
        </button>

        {onAddToPlaylist && customPlaylists.length > 0 && (
          <div className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label={`Add ${track.title} to playlist`}
              aria-expanded={menuOpen}
              className="p-2 rounded-xl text-neutral-500 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors"
            >
              <Plus className="w-4 h-4" />
            </button>
            {menuOpen && (
              <div
                className="absolute right-0 bottom-full mb-1 w-48 rounded-2xl glass-elevated p-1.5 z-30"
                onMouseLeave={() => setMenuOpen(false)}
              >
                <p className="px-2.5 py-1 text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                  Add to Playlist
                </p>
                {customPlaylists.map((pl) => (
                  <button
                    key={pl.id}
                    type="button"
                    onClick={() => {
                      onAddToPlaylist(pl.id);
                      setMenuOpen(false);
                    }}
                    className="w-full text-left px-2.5 py-1.5 rounded-xl text-xs font-medium text-neutral-900 dark:text-white hover:bg-black/[0.06] dark:hover:bg-white/[0.1] truncate transition-colors"
                  >
                    {pl.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {onRemoveFromPlaylist && (
          <button
            type="button"
            onClick={onRemoveFromPlaylist}
            aria-label={`Remove ${track.title} from playlist`}
            className="p-2 rounded-xl text-neutral-500 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}

        <span className="w-11 text-right text-xs font-mono-tabular text-neutral-500 dark:text-neutral-400 hidden sm:inline-block">
          {formatTime(track.duration)}
        </span>
      </div>
    </div>
  );
}
