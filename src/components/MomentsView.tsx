import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Disc3,
  Heart,
  ImagePlus,
  Loader2,
  MessageCircle,
  Music2,
  Pause,
  Play,
  Plus,
  Search,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { CURATED_TRACKS } from '../data/curatedLibrary';
import type { AuthUser, SocialPost, SocialStory, Track } from '../types/music';
import { playUiSound } from '../utils/uiSounds';
import { ArtworkImage } from './ArtworkImage';

interface MomentsViewProps {
  authUser: AuthUser | null;
  currentTrack: Track | null;
  isPlaying: boolean;
  recentTracks: Track[];
  likedTracks: Track[];
  fetchWithAuth: (url: string, init?: RequestInit) => Promise<Response>;
  onPlayTrack: (track: Track, list?: Track[]) => void;
  onInspectFriend: (username: string) => void;
  onGoToProfile: () => void;
  onNotify: (msg: string) => void;
}

async function compressPhotoDataUrl(file: File, maxDim: number, quality = 0.82): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = objectUrl;
    });
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const targetW = Math.max(1, Math.round(img.width * scale));
    const targetH = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');
    ctx.drawImage(img, 0, 0, targetW, targetH);
    return canvas.toDataURL('image/jpeg', quality);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function formatRelativeTime(iso: string): string {
  const diffSec = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h`;
  return `${Math.floor(diffSec / 86400)}d`;
}

export function MomentsView({
  authUser,
  currentTrack,
  isPlaying,
  recentTracks,
  likedTracks,
  fetchWithAuth,
  onPlayTrack,
  onInspectFriend,
  onGoToProfile,
  onNotify,
}: MomentsViewProps) {
  const [posts, setPosts] = useState<SocialPost[]>([]);
  const [stories, setStories] = useState<SocialStory[]>([]);
  const [loadingFeed, setLoadingFeed] = useState(true);

  // Composer mode ('none' | 'post' | 'story')
  const [composerMode, setComposerMode] = useState<'none' | 'post' | 'story'>('none');
  const [draftImageUrl, setDraftImageUrl] = useState('');
  const [draftCaption, setDraftCaption] = useState('');
  const [draftTrack, setDraftTrack] = useState<Track | null>(currentTrack ?? CURATED_TRACKS[0]);
  const [songQuery, setSongQuery] = useState('');
  const [songResults, setSongResults] = useState<Track[]>([]);
  const [searchingSongs, setSearchingSongs] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [composerError, setComposerError] = useState<string | null>(null);

  // Comments expansion per post
  const [openCommentsPostId, setOpenCommentsPostId] = useState<string | null>(null);
  const [commentInputs, setCommentInputs] = useState<Record<string, string>>({});

  // Fullscreen Story Viewer
  const [activeStoryIndex, setActiveStoryIndex] = useState<number | null>(null);
  const [storyProgress, setStoryProgress] = useState(0);

  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const loadFeed = useCallback(async () => {
    setLoadingFeed(true);
    try {
      const [pRes, sRes] = await Promise.all([fetch('/api/posts'), fetch('/api/stories')]);
      if (pRes.ok) {
        const pData = (await pRes.json()) as { posts?: SocialPost[] };
        setPosts(pData.posts ?? []);
      }
      if (sRes.ok) {
        const sData = (await sRes.json()) as { stories?: SocialStory[] };
        setStories(sData.stories ?? []);
      }
    } catch {
      // ignore
    } finally {
      setLoadingFeed(false);
    }
  }, []);

  useEffect(() => {
    loadFeed();
  }, [loadFeed]);

  // Story viewer auto-advance timer
  useEffect(() => {
    if (activeStoryIndex === null || stories.length === 0) {
      setStoryProgress(0);
      return;
    }
    setStoryProgress(0);
    const stepMs = 70;
    const totalMs = 7000;
    const timer = window.setInterval(() => {
      setStoryProgress((prev) => {
        const next = prev + (stepMs / totalMs) * 100;
        if (next >= 100) {
          setActiveStoryIndex((idx) => {
            if (idx === null) return null;
            if (idx + 1 < stories.length) return idx + 1;
            return null;
          });
          return 0;
        }
        return next;
      });
    }, stepMs);

    return () => window.clearInterval(timer);
  }, [activeStoryIndex, stories.length]);

  const openComposer = (mode: 'post' | 'story') => {
    if (!authUser) {
      onNotify('Log in or sign up in Profile to share photos & stories');
      onGoToProfile();
      return;
    }
    setComposerError(null);
    setDraftCaption('');
    setDraftImageUrl('');
    setDraftTrack(currentTrack ?? recentTracks[0] ?? CURATED_TRACKS[0]);
    setSongQuery('');
    setSongResults([]);
    setComposerMode(mode);
  };

  const handlePhotoSelect = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressPhotoDataUrl(file, 1080, 0.82);
      setDraftImageUrl(dataUrl);
      setComposerError(null);
    } catch {
      setComposerError('Could not process selected image.');
    }
  };

  const handleSearchAttachSong = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = songQuery.trim();
    if (!q) return;
    setSearchingSongs(true);
    try {
      const res = await fetch(`/api/music/search?q=${encodeURIComponent(q)}`);
      if (res.ok) {
        const data = (await res.json()) as { tracks?: Track[] };
        setSongResults((data.tracks ?? []).slice(0, 6));
      }
    } finally {
      setSearchingSongs(false);
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setComposerError(null);
    if (!draftImageUrl) {
      setComposerError('Please choose a photo first.');
      return;
    }
    setPublishing(true);
    try {
      const endpoint = composerMode === 'story' ? '/api/stories' : '/api/posts';
      const res = await fetchWithAuth(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageUrl: draftImageUrl,
          caption: draftCaption.trim(),
          track: draftTrack,
        }),
      });
      const data = (await res.json()) as {
        post?: SocialPost;
        story?: SocialStory;
        error?: string;
      };
      if (!res.ok) {
        setComposerError(data.error ?? 'Could not publish.');
        return;
      }
      if (composerMode === 'story' && data.story) {
        setStories((prev) => [data.story!, ...prev]);
        onNotify('Story published for 24 hours');
      } else if (data.post) {
        setPosts((prev) => [data.post!, ...prev]);
        onNotify('Photo moment shared publicly');
      }
      playUiSound('success');
      setComposerMode('none');
    } catch {
      setComposerError('Network error while publishing.');
    } finally {
      setPublishing(false);
    }
  };

  const handleLikePost = async (postId: string) => {
    if (!authUser) {
      onNotify('Log in in Profile to like posts');
      return;
    }
    const res = await fetchWithAuth(`/api/posts/${postId}/like`, { method: 'POST' });
    if (res.ok) {
      const data = (await res.json()) as { post?: SocialPost };
      if (data.post) {
        setPosts((prev) => prev.map((p) => (p.id === postId ? data.post! : p)));
      }
    }
  };

  const handleAddComment = async (postId: string, e: React.FormEvent) => {
    e.preventDefault();
    if (!authUser) {
      onNotify('Log in in Profile to comment');
      return;
    }
    const text = (commentInputs[postId] ?? '').trim();
    if (!text) return;
    const res = await fetchWithAuth(`/api/posts/${postId}/comment`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    });
    if (res.ok) {
      const data = (await res.json()) as { post?: SocialPost };
      if (data.post) {
        setPosts((prev) => prev.map((p) => (p.id === postId ? data.post! : p)));
        setCommentInputs((prev) => ({ ...prev, [postId]: '' }));
      }
    }
  };

  const handleDeletePost = async (postId: string) => {
    const res = await fetchWithAuth(`/api/posts/${postId}`, { method: 'DELETE' });
    if (res.ok) {
      setPosts((prev) => prev.filter((p) => p.id !== postId));
      onNotify('Post removed');
    }
  };

  const handleLikeStory = async (storyId: string) => {
    if (!authUser) {
      onNotify('Log in in Profile to like stories');
      return;
    }
    const res = await fetchWithAuth(`/api/stories/${storyId}/like`, { method: 'POST' });
    if (res.ok) {
      const data = (await res.json()) as { story?: SocialStory };
      if (data.story) {
        setStories((prev) => prev.map((s) => (s.id === storyId ? data.story! : s)));
      }
    }
  };

  const quickSongPicks: Track[] = Array.from(
    new Map(
      [currentTrack, ...recentTracks, ...likedTracks, ...CURATED_TRACKS]
        .filter((t): t is Track => Boolean(t))
        .map((t) => [t.id, t])
    ).values()
  ).slice(0, 6);

  const activeStory =
    activeStoryIndex !== null && activeStoryIndex >= 0 && activeStoryIndex < stories.length
      ? stories[activeStoryIndex]
      : null;

  return (
    <div className="space-y-6" data-testid="moments-view">
      {/* Header + Action Buttons */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
            Monolith Moments
          </h1>
          <p className="text-xs sm:text-sm text-neutral-600 dark:text-neutral-400">
            Share monochrome photo moments & 24h stories paired with the song you are playing.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => openComposer('story')}
            data-testid="add-story-btn"
            className="liquid-glass-button px-4 py-2.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Add Story</span>
          </button>
          <button
            type="button"
            onClick={() => openComposer('post')}
            data-testid="add-post-btn"
            className="px-4 py-2.5 rounded-full bg-neutral-950 text-white dark:bg-white dark:text-black text-xs font-semibold inline-flex items-center gap-1.5 hover:scale-[1.02] active:scale-[0.98] transition-transform whitespace-nowrap shadow-md"
          >
            <Camera className="w-3.5 h-3.5" />
            <span>Share Photo + Song</span>
          </button>
        </div>
      </div>

      {/* 24h Stories Ring Tray */}
      <section
        className="rounded-3xl glass-surface border glass-hairline p-4"
        aria-label="24-hour music stories"
      >
        <div className="flex items-center gap-3.5 overflow-x-auto smooth-scroll pb-1">
          {/* Your Story Circle */}
          <button
            type="button"
            onClick={() => openComposer('story')}
            className="flex flex-col items-center gap-1.5 shrink-0 w-16 group"
          >
            <div className="relative w-14 h-14 rounded-full p-0.5 border border-dashed border-neutral-400 dark:border-white/40 flex items-center justify-center">
              <div className="w-full h-full rounded-full overflow-hidden bg-neutral-900">
                <ArtworkImage
                  src={authUser?.profile.avatarUrl ?? CURATED_TRACKS[1].artwork}
                  alt="Add story"
                  className="w-full h-full object-cover opacity-80 group-hover:scale-105 transition-transform"
                />
              </div>
              <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-neutral-950 text-white dark:bg-white dark:text-black flex items-center justify-center shadow border border-white/40">
                <Plus className="w-3 h-3" />
              </span>
            </div>
            <span className="text-[11px] font-medium truncate w-full text-center">Your Story</span>
          </button>

          {stories.map((story, idx) => (
            <button
              key={story.id}
              type="button"
              onClick={() => setActiveStoryIndex(idx)}
              data-testid={`story-ring-${story.id}`}
              className="flex flex-col items-center gap-1.5 shrink-0 w-16 group"
            >
              <div className="w-14 h-14 rounded-full p-[2px] bg-gradient-to-tr from-neutral-950 via-neutral-500 to-neutral-950 dark:from-white dark:via-neutral-400 dark:to-white">
                <div className="w-full h-full rounded-full p-[2px] bg-[#f4f4f6] dark:bg-[#050507] overflow-hidden">
                  <ArtworkImage
                    src={story.authorAvatar || story.imageUrl}
                    alt={story.authorUsername}
                    className="w-full h-full rounded-full object-cover group-hover:scale-105 transition-transform"
                  />
                </div>
              </div>
              <span className="text-[11px] font-medium truncate w-full text-center">
                @{story.authorUsername}
              </span>
            </button>
          ))}

          {stories.length === 0 && (
            <p className="text-xs text-neutral-500 dark:text-neutral-400 pl-2">
              No active 24h stories yet — share a song snapshot to appear here.
            </p>
          )}
        </div>
      </section>

      {/* Sign-in Prompt for Guests */}
      {!authUser && (
        <div className="rounded-3xl glass-surface border glass-hairline p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-sm font-semibold">Join the public listening feed</p>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Sign in or create an account to share photo moments, 24h stories, likes, and comments.
            </p>
          </div>
          <button
            type="button"
            onClick={onGoToProfile}
            className="self-start sm:self-auto px-4 py-2 rounded-full bg-neutral-950 text-white dark:bg-white dark:text-black text-xs font-semibold whitespace-nowrap shrink-0"
          >
            Sign In / Sign Up
          </button>
        </div>
      )}

      {/* Photo + Song Composer Modal */}
      {composerMode !== 'none' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/70 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-label={composerMode === 'story' ? 'Create 24h Story' : 'Share Photo Moment'}
        >
          <form
            onSubmit={handlePublish}
            className="w-full max-w-lg max-h-[90vh] rounded-3xl glass-elevated overflow-hidden flex flex-col shadow-2xl"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b glass-hairline shrink-0">
              <h2 className="font-display text-base font-bold">
                {composerMode === 'story' ? 'New 24h Story' : 'Share Public Photo + Song'}
              </h2>
              <button
                type="button"
                onClick={() => setComposerMode('none')}
                aria-label="Close composer"
                className="p-1.5 rounded-full hover:bg-black/10 dark:hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto smooth-scroll p-5 space-y-4">
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => handlePhotoSelect(e.target.files)}
                className="hidden"
                data-testid="moment-photo-input"
              />

              {/* Photo Picker / Preview */}
              {draftImageUrl ? (
                <div className="relative rounded-2xl overflow-hidden border glass-hairline max-h-64">
                  <img
                    src={draftImageUrl}
                    alt="Upload preview"
                    className="w-full h-56 object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => photoInputRef.current?.click()}
                    className="absolute bottom-3 right-3 liquid-glass-button px-3 py-1.5 rounded-full text-xs font-semibold text-white"
                  >
                    Change Photo
                  </button>
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed glass-hairline p-6 text-center space-y-3 bg-black/[0.025] dark:bg-white/[0.03]">
                  <ImagePlus className="w-7 h-7 mx-auto opacity-60" />
                  <div className="space-y-1">
                    <p className="text-xs font-semibold">Upload a photo to share</p>
                    <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                      Pair your photo with any song — visible publicly in Moments.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => photoInputRef.current?.click()}
                      className="px-4 py-2 rounded-full bg-neutral-950 text-white dark:bg-white dark:text-black text-xs font-semibold"
                    >
                      Choose Photo
                    </button>
                    {draftTrack?.artwork && (
                      <button
                        type="button"
                        onClick={() => setDraftImageUrl(draftTrack.artwork)}
                        className="liquid-glass-button px-4 py-2 rounded-full text-xs font-semibold"
                      >
                        Use Song Cover
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Caption */}
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-neutral-500 dark:text-neutral-400">
                  Caption
                </label>
                <textarea
                  rows={2}
                  value={draftCaption}
                  onChange={(e) => setDraftCaption(e.target.value)}
                  placeholder="Write a mood or thought for this song..."
                  maxLength={composerMode === 'story' ? 160 : 360}
                  className="w-full px-3.5 py-2.5 rounded-2xl bg-black/[0.04] dark:bg-white/[0.06] border glass-hairline text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-neutral-400 resize-none"
                />
              </div>

              {/* Attach Song */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400 inline-flex items-center gap-1.5">
                    <Music2 className="w-3.5 h-3.5" />
                    <span>Attached Song</span>
                  </span>
                  {draftTrack && (
                    <button
                      type="button"
                      onClick={() => setDraftTrack(null)}
                      className="text-[11px] text-neutral-500 hover:text-neutral-950 dark:hover:text-white underline"
                    >
                      Remove
                    </button>
                  )}
                </div>

                {draftTrack && (
                  <div className="flex items-center gap-3 p-2.5 rounded-2xl bg-black/[0.05] dark:bg-white/[0.08] border glass-hairline">
                    <div className="w-10 h-10 rounded-xl overflow-hidden shrink-0">
                      <ArtworkImage src={draftTrack.artwork} alt={draftTrack.title} monochromeFilter />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold truncate">{draftTrack.title}</p>
                      <p className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                        {draftTrack.artist}
                      </p>
                    </div>
                  </div>
                )}

                {/* Search Song Inline */}
                <div className="flex gap-2">
                  <div className="relative flex-1 min-w-0">
                    <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
                    <input
                      type="search"
                      value={songQuery}
                      onChange={(e) => setSongQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleSearchAttachSong(e);
                        }
                      }}
                      placeholder="Search any song to attach..."
                      className="w-full pl-8 pr-3 py-2 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] border glass-hairline text-xs focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleSearchAttachSong}
                    disabled={searchingSongs}
                    className="liquid-glass-button px-3 py-2 rounded-xl text-xs font-semibold shrink-0"
                  >
                    {searchingSongs ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Find'}
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                  {(songResults.length > 0 ? songResults : quickSongPicks).map((t) => {
                    const selected = draftTrack?.id === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setDraftTrack(t)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors max-w-full ${
                          selected
                            ? 'bg-neutral-950 text-white dark:bg-white dark:text-black border-transparent'
                            : 'glass-hairline bg-black/[0.03] dark:bg-white/[0.05]'
                        }`}
                      >
                        <span className="truncate max-w-[160px]">{t.title}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {composerError && (
                <p role="alert" className="text-xs font-semibold text-neutral-950 dark:text-white">
                  {composerError}
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t glass-hairline shrink-0">
              <button
                type="button"
                onClick={() => setComposerMode('none')}
                className="liquid-glass-button px-4 py-2 rounded-full text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={publishing || !draftImageUrl}
                data-testid="publish-moment-btn"
                className="px-5 py-2 rounded-full bg-neutral-950 text-white dark:bg-white dark:text-black text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                {publishing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{composerMode === 'story' ? 'Publish Story' : 'Share Publicly'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Public Posts Feed */}
      {loadingFeed ? (
        <div className="flex items-center justify-center py-14 gap-2 text-neutral-500 dark:text-neutral-400 text-sm">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Loading public moments...</span>
        </div>
      ) : posts.length === 0 ? (
        <div className="rounded-3xl glass-surface border glass-hairline p-10 text-center space-y-3">
          <Disc3 className="w-8 h-8 mx-auto opacity-45" />
          <div className="space-y-1">
            <p className="text-sm font-semibold">No public photo moments yet</p>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 max-w-sm mx-auto">
              Be the first to share a photo paired with the track you are listening to right now.
            </p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5" data-testid="public-posts-grid">
          {posts.map((post) => {
            const isLiked = authUser ? post.likedByIds.includes(authUser.id) : false;
            const isOwner = authUser?.id === post.authorId;
            const postTrackPlaying = Boolean(
              post.track && currentTrack?.id === post.track.id && isPlaying
            );
            const commentsOpen = openCommentsPostId === post.id;

            return (
              <article
                key={post.id}
                data-testid={`moment-post-${post.id}`}
                className="rounded-3xl glass-surface border glass-hairline overflow-hidden flex flex-col"
              >
                {/* Author Header */}
                <div className="flex items-center justify-between gap-3 px-4 py-3.5">
                  <button
                    type="button"
                    onClick={() => onInspectFriend(post.authorUsername)}
                    className="flex items-center gap-2.5 min-w-0 text-left group"
                  >
                    <div className="w-9 h-9 rounded-full overflow-hidden border glass-hairline shrink-0 bg-neutral-900">
                      <ArtworkImage
                        src={post.authorAvatar}
                        alt={post.authorDisplayName}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate group-hover:underline">
                        {post.authorDisplayName}
                      </p>
                      <p className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                        @{post.authorUsername} · {formatRelativeTime(post.createdAt)}
                      </p>
                    </div>
                  </button>

                  {isOwner && (
                    <button
                      type="button"
                      onClick={() => handleDeletePost(post.id)}
                      aria-label="Delete post"
                      className="p-1.5 rounded-full text-neutral-500 hover:text-neutral-950 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Photo */}
                <div className="relative aspect-[4/3] w-full bg-neutral-900 overflow-hidden">
                  <img
                    src={post.imageUrl}
                    alt={post.caption || `Photo by @${post.authorUsername}`}
                    className="w-full h-full object-cover"
                  />

                  {/* Embedded Playable Song Strip */}
                  {post.track && (
                    <button
                      type="button"
                      onClick={() => onPlayTrack(post.track!, [post.track!])}
                      className="absolute bottom-3 left-3 right-3 liquid-glass-capsule rounded-2xl p-2 flex items-center gap-2.5 text-left hover:scale-[1.01] transition-transform"
                    >
                      <div className="w-9 h-9 rounded-xl overflow-hidden shrink-0 border border-white/25">
                        <ArtworkImage
                          src={post.track.artwork}
                          alt={post.track.title}
                          monochromeFilter
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold truncate text-neutral-950 dark:text-white">
                          {post.track.title}
                        </p>
                        <p className="text-[10px] text-neutral-600 dark:text-neutral-300 truncate">
                          {post.track.artist}
                        </p>
                      </div>
                      <span className="w-8 h-8 rounded-full bg-neutral-950 text-white dark:bg-white dark:text-black flex items-center justify-center shrink-0">
                        {postTrackPlaying ? (
                          <Pause className="w-3.5 h-3.5 fill-current" />
                        ) : (
                          <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                        )}
                      </span>
                    </button>
                  )}
                </div>

                {/* Actions + Caption + Comments */}
                <div className="p-4 space-y-2.5">
                  <div className="flex items-center gap-4">
                    <button
                      type="button"
                      onClick={() => handleLikePost(post.id)}
                      data-testid={`like-post-${post.id}`}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold hover:opacity-75 transition-opacity"
                    >
                      <Heart className={`w-4 h-4 ${isLiked ? 'fill-current' : ''}`} />
                      <span className="font-mono-tabular">{post.likedByIds.length}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setOpenCommentsPostId(commentsOpen ? null : post.id)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-600 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span className="font-mono-tabular">{post.comments.length}</span>
                    </button>
                  </div>

                  {post.caption && (
                    <p className="text-xs leading-relaxed text-neutral-800 dark:text-neutral-200">
                      <button
                        type="button"
                        onClick={() => onInspectFriend(post.authorUsername)}
                        className="font-semibold mr-1.5 hover:underline"
                      >
                        @{post.authorUsername}
                      </button>
                      {post.caption}
                    </p>
                  )}

                  {commentsOpen && (
                    <div className="pt-2 border-t glass-hairline space-y-2">
                      {post.comments.length > 0 && (
                        <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                          {post.comments.map((cmt) => (
                            <p key={cmt.id} className="text-xs text-neutral-700 dark:text-neutral-300">
                              <button
                                type="button"
                                onClick={() => onInspectFriend(cmt.authorUsername)}
                                className="font-semibold mr-1.5 hover:underline"
                              >
                                @{cmt.authorUsername}
                              </button>
                              {cmt.text}
                            </p>
                          ))}
                        </div>
                      )}
                      <form onSubmit={(e) => handleAddComment(post.id, e)} className="flex gap-2">
                        <input
                          type="text"
                          value={commentInputs[post.id] ?? ''}
                          onChange={(e) =>
                            setCommentInputs((prev) => ({ ...prev, [post.id]: e.target.value }))
                          }
                          placeholder={authUser ? 'Add a comment...' : 'Log in to comment...'}
                          maxLength={200}
                          className="flex-1 min-w-0 px-3 py-1.5 rounded-full bg-black/[0.04] dark:bg-white/[0.07] border glass-hairline text-xs focus:outline-none"
                        />
                        <button
                          type="submit"
                          aria-label="Send comment"
                          className="w-8 h-8 rounded-full bg-neutral-950 text-white dark:bg-white dark:text-black flex items-center justify-center shrink-0"
                        >
                          <Send className="w-3.5 h-3.5" />
                        </button>
                      </form>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Fullscreen 24h Story Viewer */}
      {activeStory && activeStoryIndex !== null && (
        <div
          className="fixed inset-0 z-50 bg-black/95 backdrop-blur-xl flex items-center justify-center p-2 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label={`Story by @${activeStory.authorUsername}`}
          data-testid="story-viewer-modal"
        >
          <div className="relative w-full max-w-md h-[86vh] max-h-[780px] rounded-3xl overflow-hidden bg-neutral-950 border border-white/20 flex flex-col justify-between text-white shadow-2xl">
            <img
              src={activeStory.imageUrl}
              alt={activeStory.caption || 'Story'}
              className="absolute inset-0 w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-black/75 via-transparent to-black/85 pointer-events-none" />

            {/* Top Progress Bars + Author */}
            <div className="relative z-10 p-4 space-y-3">
              <div className="flex gap-1">
                {stories.map((st, idx) => (
                  <div key={st.id} className="flex-1 h-1 rounded-full bg-white/25 overflow-hidden">
                    <div
                      className="h-full bg-white transition-[width] duration-75"
                      style={{
                        width:
                          idx < activeStoryIndex
                            ? '100%'
                            : idx === activeStoryIndex
                              ? `${storyProgress}%`
                              : '0%',
                      }}
                    />
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setActiveStoryIndex(null);
                    onInspectFriend(activeStory.authorUsername);
                  }}
                  className="flex items-center gap-2.5 min-w-0 text-left"
                >
                  <div className="w-9 h-9 rounded-full overflow-hidden border border-white/40 shrink-0">
                    <ArtworkImage src={activeStory.authorAvatar} alt={activeStory.authorUsername} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold truncate">{activeStory.authorDisplayName}</p>
                    <p className="text-[10px] text-neutral-300 truncate">
                      @{activeStory.authorUsername} · {formatRelativeTime(activeStory.createdAt)}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveStoryIndex(null)}
                  aria-label="Close story viewer"
                  className="liquid-glass-button p-2 rounded-full text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Prev / Next Navigation Buttons */}
            <div className="relative z-10 flex items-center justify-between px-3">
              <button
                type="button"
                onClick={() => setActiveStoryIndex((i) => (i !== null && i > 0 ? i - 1 : i))}
                disabled={activeStoryIndex === 0}
                aria-label="Previous story"
                className="p-2 rounded-full bg-black/35 backdrop-blur-md text-white disabled:opacity-25"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() =>
                  setActiveStoryIndex((i) =>
                    i !== null && i + 1 < stories.length ? i + 1 : null
                  )
                }
                aria-label="Next story"
                className="p-2 rounded-full bg-black/35 backdrop-blur-md text-white"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>

            {/* Bottom Caption, Song Strip & Reaction */}
            <div className="relative z-10 p-4 space-y-3">
              {activeStory.caption && (
                <p className="text-sm font-medium leading-snug text-white">{activeStory.caption}</p>
              )}

              <div className="flex items-center gap-2.5">
                {activeStory.track && (
                  <button
                    type="button"
                    onClick={() => onPlayTrack(activeStory.track!, [activeStory.track!])}
                    className="flex-1 min-w-0 liquid-glass-capsule rounded-2xl p-2 flex items-center gap-2.5 text-left text-neutral-950 dark:text-white"
                  >
                    <div className="w-9 h-9 rounded-xl overflow-hidden shrink-0">
                      <ArtworkImage
                        src={activeStory.track.artwork}
                        alt={activeStory.track.title}
                        monochromeFilter
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold truncate">{activeStory.track.title}</p>
                      <p className="text-[10px] opacity-75 truncate">{activeStory.track.artist}</p>
                    </div>
                    <span className="w-8 h-8 rounded-full bg-neutral-950 text-white dark:bg-white dark:text-black flex items-center justify-center shrink-0">
                      {currentTrack?.id === activeStory.track.id && isPlaying ? (
                        <Pause className="w-3.5 h-3.5 fill-current" />
                      ) : (
                        <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                      )}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => handleLikeStory(activeStory.id)}
                  aria-label="Like story"
                  className="liquid-glass-button px-3.5 py-3 rounded-2xl text-white inline-flex items-center gap-1.5 shrink-0"
                >
                  <Heart
                    className={`w-4 h-4 ${
                      authUser && activeStory.likedByIds.includes(authUser.id) ? 'fill-current' : ''
                    }`}
                  />
                  <span className="text-xs font-mono-tabular">
                    {activeStory.likedByIds.length}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
