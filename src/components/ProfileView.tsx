import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  CheckCircle2,
  ChevronLeft,
  Clock,
  Heart,
  ImagePlus,
  Link2,
  ListMusic,
  Loader2,
  LogOut,
  Pencil,
  Play,
  X,
  XCircle,
} from 'lucide-react';
import { COVER_PRESETS } from '../data/curatedLibrary';
import type { AuthUser, Playlist, Track, UserProfile } from '../types/music';
import { playUiSound } from '../utils/uiSounds';
import { ArtworkImage } from './ArtworkImage';
import { AuthPanel } from './AuthPanel';
import { TrackRow } from './TrackRow';

interface ProfileViewProps {
  authUser: AuthUser | null;
  authLoading: boolean;
  onSignUp: (
    displayName: string,
    username: string,
    email: string,
    password: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onLogIn: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  onChooseGoogleAccount: (opts: {
    accountId?: string;
    email?: string;
    displayName?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onSignInWithFirebaseToken: (idToken: string) => Promise<{ ok: boolean; error?: string }>;
  onCompleteOAuthPopup: (token: string | null, user: AuthUser) => void;
  onLogOut: () => Promise<void>;
  profile: UserProfile;
  onUpdateProfile: (patch: Partial<UserProfile>) => Promise<{ ok: boolean; error?: string }>;
  likedTracks: Track[];
  recentTracks: Track[];
  playlists: Playlist[];
  currentTrack: Track | null;
  isPlaying: boolean;
  likedIds: string[];
  customPlaylists: Playlist[];
  onPlayTrack: (track: Track, list: Track[]) => void;
  onToggleLike: (track: Track) => void;
  onAddToQueue: (track: Track) => void;
  onOpenPlaylist: (playlistId: string) => void;
  onNotify: (msg: string) => void;
}

async function compressImageToDataUrl(file: File, maxDim: number, quality = 0.84): Promise<string> {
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

export function ProfileView({
  authUser,
  authLoading,
  onSignUp,
  onLogIn,
  onChooseGoogleAccount,
  onSignInWithFirebaseToken,
  onCompleteOAuthPopup,
  onLogOut,
  profile,
  onUpdateProfile,
  likedTracks,
  recentTracks,
  playlists,
  currentTrack,
  isPlaying,
  likedIds,
  customPlaylists,
  onPlayTrack,
  onToggleLike,
  onAddToQueue,
  onOpenPlaylist,
  onNotify,
}: ProfileViewProps) {
  const [editMode, setEditMode] = useState(false);
  const [activeTab, setActiveTab] = useState<'liked' | 'playlists' | 'recent'>('liked');
  const [bgPickerOpen, setBgPickerOpen] = useState(false);

  const [draft, setDraft] = useState<UserProfile>(profile);
  const [savingProfile, setSavingProfile] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [usernameStatus, setUsernameStatus] = useState<{
    checking: boolean;
    available: boolean | null;
    message: string | null;
  }>({ checking: false, available: null, message: null });

  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const bgInputRef = useRef<HTMLInputElement | null>(null);

  const openEditor = () => {
    setDraft(profile);
    setSaveError(null);
    setUsernameStatus({ checking: false, available: null, message: null });
    setEditMode(true);
  };

  useEffect(() => {
    if (!editMode) return;
    const cleaned = draft.username.trim().replace(/^@+/, '').toLowerCase();
    if (!cleaned || cleaned === profile.username.toLowerCase()) {
      setUsernameStatus({ checking: false, available: null, message: null });
      return;
    }

    setUsernameStatus((p) => ({ ...p, checking: true }));
    const timer = window.setTimeout(() => {
      const exclude = authUser?.id ? `&excludeUserId=${encodeURIComponent(authUser.id)}` : '';
      fetch(`/api/auth/check-username?username=${encodeURIComponent(cleaned)}${exclude}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { available?: boolean; message?: string } | null) => {
          if (!data) {
            setUsernameStatus({ checking: false, available: null, message: null });
            return;
          }
          setUsernameStatus({
            checking: false,
            available: Boolean(data.available),
            message: data.message ?? null,
          });
        })
        .catch(() => setUsernameStatus({ checking: false, available: null, message: null }));
    }, 240);

    return () => window.clearTimeout(timer);
  }, [draft.username, editMode, authUser?.id, profile.username]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError(null);
    if (usernameStatus.available === false) {
      setSaveError(usernameStatus.message ?? 'Username already exists');
      return;
    }
    setSavingProfile(true);
    try {
      const result = await onUpdateProfile({
        displayName: draft.displayName.trim() || 'Monolith Listener',
        username: draft.username.trim().replace(/^@+/, '').toLowerCase() || 'monolith',
        bio: draft.bio.trim(),
        link: draft.link.trim(),
        statusNote: draft.statusNote.trim(),
        avatarUrl: draft.avatarUrl,
        backgroundUrl: draft.backgroundUrl,
      });
      if (!result.ok) {
        setSaveError(result.error ?? 'Could not save profile.');
        return;
      }
      setEditMode(false);
      playUiSound('success');
      onNotify('Profile updated');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAvatarUpload = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file, 420, 0.86);
      if (editMode) {
        setDraft((prev) => ({ ...prev, avatarUrl: dataUrl }));
      } else {
        onUpdateProfile({ avatarUrl: dataUrl });
        onNotify('Profile photo updated');
      }
    } catch {
      onNotify('Could not process image file');
    }
  };

  const handleBgUpload = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file, 1280, 0.84);
      if (editMode) {
        setDraft((prev) => ({ ...prev, backgroundUrl: dataUrl }));
      } else {
        onUpdateProfile({ backgroundUrl: dataUrl });
        onNotify('Cover background updated');
      }
      setBgPickerOpen(false);
    } catch {
      onNotify('Could not process background image');
    }
  };

  return (
    <div className="space-y-6" data-testid="profile-view">
      {/* Hidden File Inputs */}
      <input
        ref={avatarInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => handleAvatarUpload(e.target.files)}
        className="hidden"
      />
      <input
        ref={bgInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => handleBgUpload(e.target.files)}
        className="hidden"
      />

      {authLoading ? (
        <div className="flex items-center justify-center py-20 gap-2 text-sm text-neutral-500 dark:text-neutral-400">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Loading account...</span>
        </div>
      ) : !authUser ? (
        <AuthPanel
          onSignUp={onSignUp}
          onLogIn={onLogIn}
          onChooseGoogleAccount={onChooseGoogleAccount}
          onSignInWithFirebaseToken={onSignInWithFirebaseToken}
          onCompleteOAuthPopup={onCompleteOAuthPopup}
          onSuccess={(msg) => {
            playUiSound('success');
            onNotify(msg);
          }}
        />
      ) : !editMode ? (
        <>
          {/* PUBLIC PROFILE SHOWCASE */}
          <section className="rounded-3xl overflow-hidden border glass-hairline glass-surface">
            {/* Full-Bleed Cover Background */}
            <div className="relative h-48 sm:h-60 w-full overflow-hidden">
              <ArtworkImage
                src={profile.backgroundUrl}
                alt="Profile cover background"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-black/25" />

              {/* Top Floating Liquid Glass Actions */}
              <div className="absolute top-4 left-4 right-4 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={openEditor}
                  aria-label="Edit profile"
                  className="liquid-glass-button px-3 sm:px-3.5 py-1.5 sm:py-2 rounded-full text-[11px] sm:text-xs font-semibold text-white inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <Pencil className="w-3.5 h-3.5 shrink-0" />
                  <span>Edit Profile</span>
                </button>

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setBgPickerOpen((v) => !v)}
                    aria-label="Change cover background"
                    className="liquid-glass-button px-3 sm:px-3.5 py-1.5 sm:py-2 rounded-full text-[11px] sm:text-xs font-semibold text-white inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <ImagePlus className="w-3.5 h-3.5 shrink-0" />
                    <span>Change Background</span>
                  </button>

                  {bgPickerOpen && (
                    <div className="absolute right-0 mt-2 w-60 rounded-2xl glass-elevated p-3 z-30 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold">Cover Background</span>
                        <button
                          type="button"
                          onClick={() => setBgPickerOpen(false)}
                          aria-label="Close background picker"
                          className="p-1 rounded-lg hover:bg-black/10 dark:hover:bg-white/10"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => bgInputRef.current?.click()}
                        className="w-full py-2 px-3 rounded-xl bg-neutral-950 text-white dark:bg-white dark:text-black text-xs font-semibold hover:opacity-90 transition-opacity"
                      >
                        Upload Custom Photo
                      </button>

                      <div className="grid grid-cols-2 gap-1.5">
                        {COVER_PRESETS.map((preset) => (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => {
                              onUpdateProfile({ backgroundUrl: preset.url });
                              setBgPickerOpen(false);
                              onNotify(`Background set to ${preset.label}`);
                            }}
                            className="group relative h-12 rounded-xl overflow-hidden border glass-hairline text-left"
                          >
                            <img
                              src={preset.url}
                              alt={preset.label}
                              className="w-full h-full object-cover grayscale"
                            />
                            <span className="absolute inset-0 bg-black/45 flex items-end p-1.5 text-[10px] font-medium text-white">
                              {preset.label}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Profile Identity + Avatar + Status Note */}
            <div className="px-5 sm:px-8 pb-6 -mt-12 relative z-10">
              <div className="flex flex-col-reverse sm:flex-row sm:items-end justify-between gap-4">
                <div className="space-y-2 min-w-0">
                  <div>
                    <h1
                      className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-neutral-950 dark:text-white"
                      data-testid="profile-display-name"
                    >
                      {profile.displayName}
                    </h1>
                  <p className="text-sm text-neutral-500 dark:text-neutral-400">
                      @{profile.username}
                      {authUser.provider === 'email' && (
                        <span className="opacity-80"> · {authUser.email}</span>
                      )}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onLogOut();
                      onNotify('Logged out — tap any account to switch');
                    }}
                    data-testid="logout-btn"
                    className="liquid-glass-button px-3.5 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Switch / Log Out</span>
                  </button>

                  {/* Clean Tabular Stats */}
                  <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-neutral-600 dark:text-neutral-300">
                    <span>
                      <strong className="font-mono-tabular text-sm font-semibold text-neutral-950 dark:text-white">
                        {playlists.length}
                      </strong>{' '}
                      Playlists
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      <strong className="font-mono-tabular text-sm font-semibold text-neutral-950 dark:text-white">
                        {likedTracks.length}
                      </strong>{' '}
                      Liked
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      <strong className="font-mono-tabular text-sm font-semibold text-neutral-950 dark:text-white">
                        {recentTracks.length}
                      </strong>{' '}
                      Recent
                    </span>
                  </div>
                </div>

                {/* Circular Avatar + Thought Status Note */}
                <div className="flex items-end gap-3 self-start sm:self-end">
                  {profile.statusNote && (
                    <div className="liquid-glass-capsule px-3.5 py-2 rounded-2xl text-xs font-medium max-w-[190px] truncate mb-2">
                      {profile.statusNote}
                    </div>
                  )}
                  <div className="relative shrink-0">
                    <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full overflow-hidden border-2 border-white/80 dark:border-white/30 shadow-2xl bg-neutral-900">
                      <ArtworkImage
                        src={profile.avatarUrl}
                        alt={profile.displayName}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => avatarInputRef.current?.click()}
                      aria-label="Change profile photo"
                      className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-neutral-950 text-white dark:bg-white dark:text-black flex items-center justify-center shadow-lg border border-white/25 hover:scale-105 transition-transform"
                    >
                      <Camera className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Bio & Optional Link */}
              {(profile.bio || profile.link) && (
                <div className="mt-4 pt-4 border-t glass-hairline space-y-1.5">
                  {profile.bio && (
                    <p className="text-sm text-neutral-700 dark:text-neutral-300 whitespace-pre-line max-w-2xl leading-relaxed">
                      {profile.bio}
                    </p>
                  )}
                  {profile.link && (
                    <p className="text-xs text-neutral-500 dark:text-neutral-400 inline-flex items-center gap-1.5 pt-0.5">
                      <Link2 className="w-3.5 h-3.5" />
                      <span>{profile.link}</span>
                    </p>
                  )}
                </div>
              )}
            </div>
          </section>

          {/* Profile Collection Tabs */}
          <section className="space-y-4">
            <div className="inline-flex max-w-full overflow-x-auto items-center gap-1 p-1 rounded-2xl liquid-glass-capsule">
              <button
                type="button"
                onClick={() => setActiveTab('liked')}
                className={`px-3 sm:px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all ${
                  activeTab === 'liked'
                    ? 'bg-neutral-950 text-white dark:bg-white dark:text-black shadow-sm'
                    : 'text-neutral-600 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white'
                }`}
              >
                <Heart className="w-3.5 h-3.5 shrink-0" />
                <span>Liked ({likedTracks.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('playlists')}
                className={`px-3 sm:px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all ${
                  activeTab === 'playlists'
                    ? 'bg-neutral-950 text-white dark:bg-white dark:text-black shadow-sm'
                    : 'text-neutral-600 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white'
                }`}
              >
                <ListMusic className="w-3.5 h-3.5 shrink-0" />
                <span>Playlists ({playlists.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('recent')}
                className={`px-3 sm:px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all ${
                  activeTab === 'recent'
                    ? 'bg-neutral-950 text-white dark:bg-white dark:text-black shadow-sm'
                    : 'text-neutral-600 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white'
                }`}
              >
                <Clock className="w-3.5 h-3.5 shrink-0" />
                <span>Recent ({recentTracks.length})</span>
              </button>
            </div>

            {activeTab === 'liked' && (
              <div className="space-y-1">
                {likedTracks.length === 0 ? (
                  <p className="text-sm text-neutral-500 dark:text-neutral-400 py-8 text-center">
                    No liked tracks yet.
                  </p>
                ) : (
                  likedTracks.map((track, idx) => (
                    <TrackRow
                      key={track.id}
                      track={track}
                      index={idx}
                      isActive={currentTrack?.id === track.id}
                      isPlaying={isPlaying}
                      isLiked
                      customPlaylists={customPlaylists}
                      onPlay={() => onPlayTrack(track, likedTracks)}
                      onToggleLike={() => onToggleLike(track)}
                      onAddToQueue={() => onAddToQueue(track)}
                    />
                  ))
                )}
              </div>
            )}

            {activeTab === 'playlists' && (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                {playlists.map((pl) => (
                  <button
                    key={pl.id}
                    type="button"
                    onClick={() => onOpenPlaylist(pl.id)}
                    className="group text-left rounded-2xl p-3 glass-surface hover:scale-[1.01] transition-transform"
                  >
                    <div className="relative aspect-square rounded-xl overflow-hidden mb-3">
                      <ArtworkImage src={pl.artwork} alt={pl.name} monochromeFilter />
                      <span className="absolute bottom-2 right-2 w-8 h-8 rounded-full bg-white text-black flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity shadow-md">
                        <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                      </span>
                    </div>
                    <p className="text-[13px] font-semibold truncate">{pl.name}</p>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                      {pl.trackIds.length} tracks
                    </p>
                  </button>
                ))}
              </div>
            )}

            {activeTab === 'recent' && (
              <div className="space-y-1">
                {recentTracks.length === 0 ? (
                  <p className="text-sm text-neutral-500 dark:text-neutral-400 py-8 text-center">
                    Play any track to build your listening history.
                  </p>
                ) : (
                  recentTracks.map((track, idx) => (
                    <TrackRow
                      key={track.id}
                      track={track}
                      index={idx}
                      isActive={currentTrack?.id === track.id}
                      isPlaying={isPlaying}
                      isLiked={likedIds.includes(track.id)}
                      customPlaylists={customPlaylists}
                      onPlay={() => onPlayTrack(track, recentTracks)}
                      onToggleLike={() => onToggleLike(track)}
                      onAddToQueue={() => onAddToQueue(track)}
                    />
                  ))
                )}
              </div>
            )}
          </section>
        </>
      ) : (
        /* EDIT PROFILE VIEW (inspired by Screenshot 1) */
        <form onSubmit={handleSaveProfile} className="rounded-3xl overflow-hidden border glass-hairline glass-surface">
          {/* Top Editable Cover Banner */}
          <div className="relative h-44 sm:h-52 w-full overflow-hidden">
            <ArtworkImage
              src={draft.backgroundUrl}
              alt="Draft cover background"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/35 to-black/30" />

            <div className="absolute top-4 left-4 right-4 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setEditMode(false)}
                aria-label="Back to profile"
                className="liquid-glass-button px-3 py-1.5 sm:py-2 rounded-full text-[11px] sm:text-xs font-semibold text-white inline-flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <ChevronLeft className="w-4 h-4 shrink-0" />
                <span>Back</span>
              </button>

              <button
                type="button"
                onClick={() => bgInputRef.current?.click()}
                className="liquid-glass-button px-3.5 sm:px-4 py-1.5 sm:py-2 rounded-full text-[11px] sm:text-xs font-semibold text-white inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <ImagePlus className="w-3.5 h-3.5 shrink-0" />
                <span>Change Background</span>
              </button>
            </div>
          </div>

          {/* Centered Overlapping Avatar + Change Photo */}
          <div className="flex flex-col items-center -mt-14 relative z-10 px-6">
            <button
              type="button"
              onClick={() => avatarInputRef.current?.click()}
              aria-label="Upload new profile photo"
              className="group relative w-24 h-24 rounded-full overflow-hidden border-2 border-white/85 dark:border-white/35 shadow-2xl bg-neutral-900"
            >
              <ArtworkImage src={draft.avatarUrl} alt={draft.displayName} className="w-full h-full object-cover" />
              <span className="absolute inset-0 bg-black/45 flex items-center justify-center transition-opacity">
                <Camera className="w-6 h-6 text-white" />
              </span>
            </button>
            <button
              type="button"
              onClick={() => avatarInputRef.current?.click()}
              className="mt-2.5 text-xs font-semibold text-neutral-900 dark:text-white hover:opacity-75 transition-opacity"
            >
              Change Photo
            </button>
          </div>

          {/* Quick Background Presets */}
          <div className="px-5 sm:px-8 pt-5">
            <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400 mb-2">
              Background Presets
            </p>
            <div className="grid grid-cols-4 gap-2">
              {COVER_PRESETS.map((preset) => {
                const selected = draft.backgroundUrl === preset.url;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setDraft((p) => ({ ...p, backgroundUrl: preset.url }))}
                    className={`relative h-14 rounded-xl overflow-hidden border transition-all ${
                      selected
                        ? 'border-neutral-950 dark:border-white ring-2 ring-neutral-950/30 dark:ring-white/40'
                        : 'glass-hairline opacity-75 hover:opacity-100'
                    }`}
                  >
                    <img src={preset.url} alt={preset.label} className="w-full h-full object-cover grayscale" />
                    <span className="absolute inset-0 bg-black/40 flex items-end p-1.5 text-[10px] font-medium text-white">
                      {preset.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Glass Form Fields (TikTok-clean single-column mobile-safe rows) */}
          <div className="p-4 sm:p-8 space-y-4">
            <div className="rounded-2xl bg-black/[0.03] dark:bg-white/[0.04] border glass-hairline divide-y glass-hairline overflow-hidden">
              <label className="flex items-center justify-between gap-2.5 px-3.5 sm:px-4 py-3 min-w-0">
                <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400 w-24 shrink-0">
                  Name
                </span>
                <input
                  type="text"
                  value={draft.displayName}
                  onChange={(e) => setDraft((p) => ({ ...p, displayName: e.target.value }))}
                  placeholder="Your display name"
                  maxLength={40}
                  className="flex-1 min-w-0 w-full bg-transparent text-xs sm:text-sm font-medium text-right truncate focus:outline-none"
                />
              </label>

              <div className="px-3.5 sm:px-4 py-3 space-y-1 min-w-0">
                <label className="flex items-center justify-between gap-2.5 min-w-0">
                  <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400 w-24 shrink-0">
                    Username
                  </span>
                  <div className="flex-1 min-w-0 flex items-center justify-end gap-1.5">
                    <input
                      type="text"
                      value={draft.username}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          username: e.target.value.toLowerCase().replace(/[^a-z0-9_.]/g, '').slice(0, 24),
                        }))
                      }
                      placeholder="username"
                      data-testid="edit-username-input"
                      className="flex-1 min-w-0 w-full bg-transparent text-xs sm:text-sm font-medium text-right truncate focus:outline-none"
                    />
                    {usernameStatus.checking && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0 text-neutral-400" />}
                    {!usernameStatus.checking && usernameStatus.available === true && (
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-neutral-900 dark:text-white" />
                    )}
                    {!usernameStatus.checking && usernameStatus.available === false && (
                      <XCircle className="w-3.5 h-3.5 shrink-0 text-neutral-500 dark:text-neutral-300" />
                    )}
                  </div>
                </label>
                {usernameStatus.message && (
                  <p
                    data-testid="edit-username-status"
                    className={`text-[11px] text-right font-medium ${
                      usernameStatus.available
                        ? 'text-neutral-500 dark:text-neutral-400'
                        : 'text-neutral-950 dark:text-white'
                    }`}
                  >
                    {usernameStatus.message}
                  </p>
                )}
              </div>

              <label className="flex items-center justify-between gap-2.5 px-3.5 sm:px-4 py-3 min-w-0">
                <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400 w-24 shrink-0">
                  Status Note
                </span>
                <input
                  type="text"
                  value={draft.statusNote}
                  onChange={(e) => setDraft((p) => ({ ...p, statusNote: e.target.value }))}
                  placeholder="Kopi atau teh?"
                  maxLength={40}
                  className="flex-1 min-w-0 w-full bg-transparent text-xs sm:text-sm font-medium text-right truncate focus:outline-none"
                />
              </label>

              <label className="flex items-center justify-between gap-2.5 px-3.5 sm:px-4 py-3 min-w-0">
                <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400 w-24 shrink-0">
                  Link
                </span>
                <input
                  type="text"
                  value={draft.link}
                  onChange={(e) => setDraft((p) => ({ ...p, link: e.target.value }))}
                  placeholder="Add social link"
                  maxLength={120}
                  className="flex-1 min-w-0 w-full bg-transparent text-xs sm:text-sm font-medium text-right truncate focus:outline-none"
                />
              </label>
            </div>

            <div className="rounded-2xl bg-black/[0.03] dark:bg-white/[0.04] border glass-hairline p-3.5 sm:p-4 space-y-2">
              <label htmlFor="profile-bio-input" className="block text-xs font-medium text-neutral-500 dark:text-neutral-400">
                Bio
              </label>
              <textarea
                id="profile-bio-input"
                rows={3}
                value={draft.bio}
                onChange={(e) => setDraft((p) => ({ ...p, bio: e.target.value }))}
                placeholder="Write a short bio or mood..."
                maxLength={240}
                className="w-full min-w-0 bg-transparent text-xs sm:text-sm leading-relaxed focus:outline-none resize-none"
              />
            </div>

            {saveError && (
              <p role="alert" className="text-xs font-semibold text-neutral-950 dark:text-white px-1">
                {saveError}
              </p>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2 pb-2">
              <button
                type="button"
                onClick={() => setEditMode(false)}
                className="liquid-glass-button px-5 py-2.5 rounded-full text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingProfile || usernameStatus.available === false}
                data-testid="save-profile-btn"
                className="px-6 py-2.5 rounded-full bg-neutral-950 text-white dark:bg-white dark:text-black text-xs font-semibold inline-flex items-center gap-1.5 shadow-lg hover:scale-[1.02] active:scale-[0.98] disabled:opacity-55 transition-transform"
              >
                {savingProfile ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                <span>Save Profile</span>
              </button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
}
