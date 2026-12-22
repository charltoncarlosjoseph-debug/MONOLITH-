import { Clock, Disc3, Flame, Heart, Link2, Pause, Play, X } from 'lucide-react';
import type { PublicFriendProfile, Track } from '../types/music';
import { ArtworkImage } from './ArtworkImage';

interface FriendProfileModalProps {
  friend: PublicFriendProfile | null;
  currentTrack: Track | null;
  isPlaying: boolean;
  onClose: () => void;
  onPlayTrack: (track: Track, list: Track[]) => void;
}

export function FriendProfileModal({
  friend,
  currentTrack,
  isPlaying,
  onClose,
  onPlayTrack,
}: FriendProfileModalProps) {
  if (!friend) return null;

  const topTrackList = friend.topTracks.map((item) => item.track);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/65 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label={`${friend.profile.displayName} listening profile`}
      onClick={onClose}
      data-testid="friend-profile-modal"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[88vh] rounded-3xl glass-elevated overflow-hidden flex flex-col shadow-2xl"
      >
        {/* Cover & Close */}
        <div className="relative h-36 sm:h-44 shrink-0 overflow-hidden">
          <ArtworkImage
            src={friend.profile.backgroundUrl}
            alt={`${friend.profile.displayName} cover`}
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 to-black/25" />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close friend profile"
            className="absolute top-3.5 right-3.5 liquid-glass-button p-2 rounded-full text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto smooth-scroll px-5 sm:px-7 pb-7 -mt-10 relative z-10 space-y-6">
          {/* Identity Header */}
          <div className="flex items-end justify-between gap-4">
            <div className="flex items-end gap-3.5 min-w-0">
              <div className="w-20 h-20 rounded-full overflow-hidden border-2 border-white/80 dark:border-white/30 bg-neutral-900 shrink-0 shadow-xl">
                <ArtworkImage
                  src={friend.profile.avatarUrl}
                  alt={friend.profile.displayName}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="min-w-0 pb-1">
                <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight truncate">
                  {friend.profile.displayName}
                </h2>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 truncate">
                  @{friend.profile.username} · {friend.tracksPlayedCount} plays
                </p>
              </div>
            </div>

            {friend.profile.statusNote && (
              <div className="hidden sm:block liquid-glass-capsule px-3 py-1.5 rounded-2xl text-[11px] font-medium max-w-[180px] truncate mb-1">
                {friend.profile.statusNote}
              </div>
            )}
          </div>

          {(friend.profile.bio || friend.profile.link) && (
            <div className="space-y-1.5 text-xs text-neutral-700 dark:text-neutral-300">
              {friend.profile.bio && <p className="leading-relaxed">{friend.profile.bio}</p>}
              {friend.profile.link && (
                <p className="inline-flex items-center gap-1.5 text-neutral-500 dark:text-neutral-400">
                  <Link2 className="w-3.5 h-3.5" />
                  <span className="truncate">{friend.profile.link}</span>
                </p>
              )}
            </div>
          )}

          {/* Most Frequently Played Songs */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-neutral-500 dark:text-neutral-400 inline-flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5" />
                <span>Frequently Played</span>
              </h3>
              <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
                Top rotation
              </span>
            </div>

            {friend.topTracks.length === 0 ? (
              <div className="rounded-2xl p-5 border glass-hairline text-center text-xs text-neutral-500 dark:text-neutral-400">
                <Disc3 className="w-6 h-6 mx-auto mb-1.5 opacity-45" />
                No frequent songs recorded yet.
              </div>
            ) : (
              <div className="space-y-1.5">
                {friend.topTracks.map((entry, idx) => {
                  const active = currentTrack?.id === entry.track.id;
                  return (
                    <button
                      key={entry.track.id}
                      type="button"
                      onClick={() => onPlayTrack(entry.track, topTrackList)}
                      className={`w-full flex items-center gap-3 p-2.5 rounded-2xl text-left border transition-colors ${
                        active
                          ? 'bg-black/[0.08] dark:bg-white/[0.12] border-black/15 dark:border-white/25'
                          : 'bg-black/[0.025] dark:bg-white/[0.04] glass-hairline hover:bg-black/[0.05] dark:hover:bg-white/[0.08]'
                      }`}
                    >
                      <span className="w-5 text-center text-xs font-mono-tabular text-neutral-500 dark:text-neutral-400 shrink-0">
                        {idx + 1}
                      </span>
                      <div className="w-10 h-10 rounded-xl overflow-hidden shrink-0 border glass-hairline">
                        <ArtworkImage
                          src={entry.track.artwork}
                          alt={entry.track.title}
                          monochromeFilter
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-semibold truncate">{entry.track.title}</p>
                        <p className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                          {entry.track.artist}
                        </p>
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-black/[0.06] dark:bg-white/[0.1] text-[10px] font-mono-tabular font-semibold whitespace-nowrap shrink-0">
                        {entry.plays}x plays
                      </span>
                      <span className="w-8 h-8 rounded-full bg-neutral-950 text-white dark:bg-white dark:text-black flex items-center justify-center shrink-0">
                        {active && isPlaying ? (
                          <Pause className="w-3.5 h-3.5 fill-current" />
                        ) : (
                          <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Recently Listened */}
          {friend.recentTracks.length > 0 && (
            <section className="space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-neutral-500 dark:text-neutral-400 inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                <span>Recently Played</span>
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {friend.recentTracks.slice(0, 6).map((t) => {
                  const active = currentTrack?.id === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => onPlayTrack(t, friend.recentTracks)}
                      className="flex items-center gap-2.5 p-2 rounded-2xl border glass-hairline bg-black/[0.025] dark:bg-white/[0.04] hover:bg-black/[0.06] dark:hover:bg-white/[0.08] text-left transition-colors min-w-0"
                    >
                      <div className="w-9 h-9 rounded-lg overflow-hidden shrink-0">
                        <ArtworkImage src={t.artwork} alt={t.title} monochromeFilter />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold truncate">{t.title}</p>
                        <p className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                          {t.artist}
                        </p>
                      </div>
                      {active && isPlaying ? (
                        <Pause className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <Play className="w-3.5 h-3.5 shrink-0 opacity-60" />
                      )}
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Liked Collection */}
          {friend.likedTracks.length > 0 && (
            <section className="space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-neutral-500 dark:text-neutral-400 inline-flex items-center gap-1.5">
                <Heart className="w-3.5 h-3.5" />
                <span>Liked Favorites</span>
              </h3>
              <div className="flex flex-wrap gap-2">
                {friend.likedTracks.slice(0, 8).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onPlayTrack(t, friend.likedTracks)}
                    className="liquid-glass-button inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium max-w-full"
                  >
                    <Play className="w-3 h-3 fill-current shrink-0" />
                    <span className="truncate max-w-[180px]">{t.title}</span>
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
