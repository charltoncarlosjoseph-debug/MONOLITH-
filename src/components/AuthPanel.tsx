import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { signInWithPopup, signInWithRedirect } from 'firebase/auth';
import {
  ArrowLeft,
  AtSign,
  CheckCircle2,
  Loader2,
  Lock,
  Mail,
  User as UserIcon,
  UserCircle2,
  X,
  XCircle,
} from 'lucide-react';
import { firebaseAuth, googleAuthProvider } from '../firebase';
import type { AuthUser } from '../types/music';
import { ArtworkImage } from './ArtworkImage';

interface DeviceAccountItem {
  id: string;
  displayName: string;
  email: string;
  username: string;
  avatarUrl: string;
  provider: 'email' | 'google';
}

interface AuthPanelProps {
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
  onSuccess?: (msg: string) => void;
}

function GoogleColorG({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 48 48" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

export function AuthPanel({
  onSignUp,
  onLogIn,
  onChooseGoogleAccount,
  onSignInWithFirebaseToken,
  onCompleteOAuthPopup,
  onSuccess,
}: AuthPanelProps) {
  const [mode, setMode] = useState<'signup' | 'login'>('signup');
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [usernameTouched, setUsernameTouched] = useState(false);
  const [usernameStatus, setUsernameStatus] = useState<{
    checking: boolean;
    available: boolean | null;
    message: string | null;
  }>({ checking: false, available: null, message: null });

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [googleNotice, setGoogleNotice] = useState<string | null>(null);

  // Google Auth & "Choose an account" modal state
  const [oauthConfigured, setOauthConfigured] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [chooserOpen, setChooserOpen] = useState(false);
  const [chooserStep, setChooserStep] = useState<'list' | 'add'>('list');
  const [deviceAccounts, setDeviceAccounts] = useState<DeviceAccountItem[]>([]);
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null);
  const [googleEmailInput, setGoogleEmailInput] = useState('');
  const [googleNameInput, setGoogleNameInput] = useState('');
  const [chooserError, setChooserError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/auth/google/status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { oauthConfigured?: boolean } | null) => {
        if (typeof data?.oauthConfigured === 'boolean') {
          setOauthConfigured(data.oauthConfigured);
        }
      })
      .catch(() => {});
  }, []);

  // Listen for real Google OAuth popup callback postMessage
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const origin = event.origin;
      if (
        origin !== window.location.origin &&
        !origin.endsWith('.run.app') &&
        !origin.includes('localhost')
      ) {
        return;
      }
      const payload = event.data as
        | { type?: string; token?: string; user?: AuthUser; error?: string }
        | undefined;
      if (!payload || typeof payload !== 'object') return;
      if (payload.type === 'MONOLITH_GOOGLE_AUTH_SUCCESS' && payload.user) {
        setGoogleLoading(false);
        setChooserOpen(false);
        onCompleteOAuthPopup(payload.token ?? null, payload.user);
        onSuccess?.(`Signed in as ${payload.user.profile.displayName}`);
      } else if (payload.type === 'MONOLITH_GOOGLE_AUTH_ERROR') {
        setGoogleLoading(false);
        setErrorMsg(payload.error ?? 'Google sign-in could not be completed.');
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [onCompleteOAuthPopup, onSuccess]);

  // Real-time TikTok-style username availability check on Sign Up
  useEffect(() => {
    if (mode !== 'signup') return;
    const cleaned = username.trim().replace(/^@+/, '');
    if (!cleaned) {
      setUsernameStatus({ checking: false, available: null, message: null });
      return;
    }

    setUsernameStatus((prev) => ({ ...prev, checking: true }));
    const timer = window.setTimeout(() => {
      fetch(`/api/auth/check-username?username=${encodeURIComponent(cleaned)}`)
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
    }, 260);

    return () => window.clearTimeout(timer);
  }, [username, mode]);

  const handleDisplayNameChange = (val: string) => {
    setDisplayName(val);
    if (!usernameTouched) {
      const autoHandle = val
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_.]/g, '')
        .slice(0, 20);
      setUsername(autoHandle);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);

    try {
      if (mode === 'signup') {
        if (usernameStatus.available === false) {
          setErrorMsg(usernameStatus.message ?? 'Username already exists');
          return;
        }
        const res = await onSignUp(displayName, username, email, password);
        if (!res.ok) {
          setErrorMsg(res.error ?? 'Could not create account.');
        } else {
          onSuccess?.('Account created & synced');
        }
      } else {
        const res = await onLogIn(email, password);
        if (!res.ok) {
          setErrorMsg(res.error ?? 'Could not log in.');
        } else {
          onSuccess?.('Welcome back');
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  const openFallbackAccountChooser = async () => {
    try {
      const accRes = await fetch('/api/auth/device-accounts', { credentials: 'include' });
      const accJson = accRes.ok
        ? ((await accRes.json()) as { accounts?: DeviceAccountItem[] })
        : { accounts: [] };
      const list = Array.isArray(accJson.accounts) ? accJson.accounts : [];
      setDeviceAccounts(list);
    } catch {
      setDeviceAccounts([]);
    }
    setChooserStep('list');
    setGoogleEmailInput('');
    setGoogleNameInput('');
    setChooserOpen(true);
  };

  const openGoogleChooser = async () => {
    setErrorMsg(null);
    setGoogleNotice(null);
    setChooserError(null);
    setGoogleLoading(true);

    try {
      // Primary: real Firebase Google Sign-In ("Choose an account") on user's Firebase project
      const cred = await signInWithPopup(firebaseAuth, googleAuthProvider);
      const idToken = await cred.user.getIdToken();
      const res = await onSignInWithFirebaseToken(idToken);
      if (!res.ok) {
        setErrorMsg(res.error ?? 'Could not complete Google sign-in.');
      } else {
        onSuccess?.(`Signed in as ${cred.user.displayName || cred.user.email || 'Listener'}`);
      }
      setGoogleLoading(false);
      return;
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';

      if (code === 'auth/popup-blocked') {
        try {
          await signInWithRedirect(firebaseAuth, googleAuthProvider);
          return;
        } catch {
          setGoogleLoading(false);
          setErrorMsg('Popup blocked. Allow popups in your browser or use Quick Account Chooser below.');
          return;
        }
      }

      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setGoogleLoading(false);
        return;
      }

      if (code === 'auth/unauthorized-domain' && !oauthConfigured) {
        setGoogleLoading(false);
        setGoogleNotice(
          `Add "${window.location.hostname}" to Firebase Console → Authentication → Settings → Authorized domains for direct Google popup, or use Quick Account Chooser below.`
        );
        return;
      }

      if (code === 'auth/operation-not-allowed' && !oauthConfigured) {
        setGoogleLoading(false);
        setGoogleNotice(
          'Enable Google under Firebase Console → Authentication → Sign-in method, or use Quick Account Chooser below.'
        );
        return;
      }

      // Secondary fallback: server OAuth or quick device account chooser
      if (oauthConfigured) {
        try {
          const res = await fetch(
            `/api/auth/google/url?origin=${encodeURIComponent(window.location.origin)}`,
            { credentials: 'include' }
          );
          if (res.ok) {
            const data = (await res.json()) as { configured?: boolean; url?: string };
            if (data.configured && data.url) {
              const popup = window.open(
                data.url,
                'monolith_google_oauth',
                'width=480,height=640,menubar=no,toolbar=no'
              );
              if (!popup) {
                setGoogleLoading(false);
                setErrorMsg('Popup blocked by browser. Please allow popups to choose your Google account.');
              }
              return;
            }
          }
        } catch {
          // fall through to quick chooser
        }
      }

      setGoogleLoading(false);
      await openFallbackAccountChooser();
    }
  };

  const handleSelectChooserAccount = async (acc: DeviceAccountItem) => {
    setChooserError(null);
    setSelectedAccountId(acc.id);
    try {
      const res = await onChooseGoogleAccount({ accountId: acc.id });
      if (!res.ok) {
        setChooserError(res.error ?? 'Could not sign in to this account.');
      } else {
        setChooserOpen(false);
        onSuccess?.(`Signed in as ${acc.displayName}`);
      }
    } finally {
      setSelectedAccountId(null);
    }
  };

  const handleUseAnotherSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setChooserError(null);
    setSelectedAccountId('__new__');
    try {
      const trimmedEmail = googleEmailInput.trim();
      const derivedName =
        googleNameInput.trim() ||
        trimmedEmail
          .split('@')[0]
          .replace(/[._-]+/g, ' ')
          .replace(/\b\w/g, (c) => c.toUpperCase());
      const res = await onChooseGoogleAccount({
        email: trimmedEmail,
        displayName: derivedName,
      });
      if (!res.ok) {
        setChooserError(res.error ?? 'Could not sign in with that Google email.');
      } else {
        setChooserOpen(false);
        onSuccess?.(`Signed in as ${derivedName}`);
      }
    } finally {
      setSelectedAccountId(null);
    }
  };

  return (
    <>
      <section
        className="rounded-3xl glass-surface p-5 sm:p-7 space-y-5 max-w-xl mx-auto"
        data-testid="auth-panel"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight">
              {mode === 'signup' ? 'Create Your Account' : 'Log In to Monolith'}
            </h2>
            <p className="text-xs sm:text-sm text-neutral-600 dark:text-neutral-400">
              {mode === 'signup'
                ? 'Choose a Google account to enter right away, or register with email below.'
                : 'Sign in with your Google account or your registered email and password.'}
            </p>
          </div>

          <div className="inline-flex items-center gap-1 p-1 rounded-2xl liquid-glass-capsule self-start sm:self-auto shrink-0">
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setErrorMsg(null);
              }}
              data-testid="auth-tab-signup"
              className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
                mode === 'signup'
                  ? 'bg-neutral-950 text-white dark:bg-white dark:text-black shadow-sm'
                  : 'text-neutral-600 dark:text-neutral-300'
              }`}
            >
              Sign Up
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setErrorMsg(null);
              }}
              data-testid="auth-tab-login"
              className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
                mode === 'login'
                  ? 'bg-neutral-950 text-white dark:bg-white dark:text-black shadow-sm'
                  : 'text-neutral-600 dark:text-neutral-300'
              }`}
            >
              Log In
            </button>
          </div>
        </div>

        {/* Clean Official-Style Continue with Google Button */}
        <button
          type="button"
          onClick={openGoogleChooser}
          disabled={googleLoading}
          data-testid="auth-google-btn"
          className="liquid-glass-button w-full py-3.5 px-4 rounded-2xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2.5 disabled:opacity-60"
        >
          {googleLoading ? (
            <Loader2 className="w-4 h-4 animate-spin shrink-0" />
          ) : (
            <GoogleColorG className="w-4 h-4 shrink-0" />
          )}
          <span>Continue with Google</span>
        </button>

        {googleNotice && (
          <div
            data-testid="google-firebase-notice"
            className="rounded-2xl p-3.5 bg-black/[0.05] dark:bg-white/[0.06] border glass-hairline space-y-2.5 text-xs leading-relaxed"
          >
            <p className="text-neutral-700 dark:text-neutral-200">{googleNotice}</p>
            <button
              type="button"
              onClick={openFallbackAccountChooser}
              data-testid="open-quick-chooser-btn"
              className="px-3.5 py-2 rounded-full bg-neutral-950 text-white dark:bg-white dark:text-black text-[11px] font-semibold"
            >
              Open Quick Account Chooser
            </button>
          </div>
        )}

        <div className="flex items-center gap-3 text-[11px] text-neutral-500 dark:text-neutral-400">
          <span className="flex-1 h-px bg-black/10 dark:bg-white/10" />
          <span>or with email</span>
          <span className="flex-1 h-px bg-black/10 dark:bg-white/10" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          {mode === 'signup' && (
            <>
              <div className="relative">
                <UserIcon className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none" />
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => handleDisplayNameChange(e.target.value)}
                  placeholder="Display Name (e.g. StudyCharl)"
                  aria-label="Display Name"
                  className="w-full min-w-0 pl-11 pr-4 py-3 rounded-2xl bg-black/[0.04] dark:bg-white/[0.06] border glass-hairline text-sm focus:outline-none focus:ring-2 focus:ring-neutral-400"
                />
              </div>

              <div className="space-y-1">
                <div className="relative">
                  <AtSign className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none" />
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => {
                      setUsernameTouched(true);
                      setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_.]/g, '').slice(0, 24));
                    }}
                    placeholder="Username (e.g. charlcjc)"
                    aria-label="Username"
                    data-testid="auth-username-input"
                    className="w-full min-w-0 pl-11 pr-10 py-3 rounded-2xl bg-black/[0.04] dark:bg-white/[0.06] border glass-hairline text-sm focus:outline-none focus:ring-2 focus:ring-neutral-400"
                  />
                  {usernameStatus.checking && (
                    <Loader2 className="w-4 h-4 animate-spin absolute right-3.5 top-1/2 -translate-y-1/2 text-neutral-400" />
                  )}
                  {!usernameStatus.checking && usernameStatus.available === true && (
                    <CheckCircle2 className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 text-neutral-900 dark:text-white" />
                  )}
                  {!usernameStatus.checking && usernameStatus.available === false && (
                    <XCircle className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 text-neutral-500 dark:text-neutral-300" />
                  )}
                </div>
                {usernameStatus.message && (
                  <p
                    data-testid="auth-username-status"
                    className={`text-[11px] px-2 font-medium ${
                      usernameStatus.available
                        ? 'text-neutral-600 dark:text-neutral-300'
                        : 'text-neutral-950 dark:text-white underline underline-offset-2'
                    }`}
                  >
                    {usernameStatus.message}
                  </p>
                )}
              </div>
            </>
          )}

          <div className="relative">
            <Mail className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none" />
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email address"
              aria-label="Email address"
              className="w-full min-w-0 pl-11 pr-4 py-3 rounded-2xl bg-black/[0.04] dark:bg-white/[0.06] border glass-hairline text-sm focus:outline-none focus:ring-2 focus:ring-neutral-400"
            />
          </div>

          <div className="relative">
            <Lock className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none" />
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password (min 6 characters)"
              aria-label="Password"
              className="w-full min-w-0 pl-11 pr-4 py-3 rounded-2xl bg-black/[0.04] dark:bg-white/[0.06] border glass-hairline text-sm focus:outline-none focus:ring-2 focus:ring-neutral-400"
            />
          </div>

          {errorMsg && (
            <p role="alert" className="text-xs font-medium text-neutral-900 dark:text-white px-1">
              {errorMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting || (mode === 'signup' && usernameStatus.available === false)}
            data-testid="auth-submit-btn"
            className="w-full py-3 px-6 rounded-full bg-neutral-950 text-white dark:bg-white dark:text-black text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-lg hover:scale-[1.01] active:scale-[0.98] disabled:opacity-60 transition-transform"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{mode === 'signup' ? 'Sign Up with Email' : 'Log In'}</span>
          </button>
        </form>
      </section>

      {/* Google "Choose an account" Sheet / Dialog */}
      {chooserOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/70 backdrop-blur-md"
            role="dialog"
            aria-modal="true"
            aria-labelledby="google-chooser-title"
            data-testid="google-choose-account-modal"
          >
          <div className="w-full max-w-md rounded-3xl bg-[#121215] text-white border border-white/15 shadow-2xl p-6 sm:p-7 space-y-6">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-3">
                <GoogleColorG className="w-7 h-7" />
                <div>
                  <h3
                    id="google-chooser-title"
                    className="font-display text-2xl font-normal tracking-tight text-white"
                  >
                    {chooserStep === 'list' ? 'Choose an account' : 'Sign in with Google'}
                  </h3>
                  <p className="text-xs sm:text-sm text-neutral-400 mt-1">
                    {chooserStep === 'list'
                      ? 'to continue to MONOLITH'
                      : 'Enter your Google email to continue to MONOLITH'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setChooserOpen(false)}
                aria-label="Close account chooser"
                className="p-2 rounded-full text-neutral-400 hover:text-white hover:bg-white/10 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {chooserStep === 'list' ? (
              <div className="divide-y divide-white/10">
                {deviceAccounts.map((acc) => (
                  <button
                    key={acc.id}
                    type="button"
                    disabled={Boolean(selectedAccountId)}
                    onClick={() => handleSelectChooserAccount(acc)}
                    data-testid={`chooser-account-${acc.username}`}
                    className="w-full py-3.5 px-1 flex items-center justify-between gap-3 text-left hover:bg-white/[0.04] rounded-xl transition-colors"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-9 h-9 rounded-full overflow-hidden shrink-0 bg-neutral-800 border border-white/15">
                        <ArtworkImage
                          src={acc.avatarUrl}
                          alt={acc.displayName}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-white truncate">{acc.displayName}</p>
                        <p className="text-xs text-neutral-400 truncate">{acc.email}</p>
                      </div>
                    </div>
                    {selectedAccountId === acc.id && (
                      <Loader2 className="w-4 h-4 animate-spin text-neutral-300 shrink-0" />
                    )}
                  </button>
                ))}

                <button
                  type="button"
                  onClick={() => {
                    setChooserError(null);
                    setChooserStep('add');
                  }}
                  data-testid="google-use-another-btn"
                  className="w-full py-3.5 px-1 flex items-center gap-3.5 text-left hover:bg-white/[0.04] rounded-xl transition-colors"
                >
                  <div className="w-9 h-9 rounded-full flex items-center justify-center text-neutral-300 shrink-0">
                    <UserCircle2 className="w-6 h-6 stroke-[1.6]" />
                  </div>
                  <span className="text-sm font-medium text-neutral-100">Use another account</span>
                </button>
              </div>
            ) : (
              <form onSubmit={handleUseAnotherSubmit} className="space-y-3.5">
                <button
                  type="button"
                  onClick={() => {
                    setChooserError(null);
                    setChooserStep('list');
                  }}
                  className="inline-flex items-center gap-1.5 text-xs text-neutral-400 hover:text-white transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to accounts</span>
                </button>

                <div className="space-y-2.5">
                  <input
                    type="text"
                    value={googleNameInput}
                    onChange={(e) => setGoogleNameInput(e.target.value)}
                    placeholder="Full name (e.g. Charlton Carlos)"
                    aria-label="Google full name"
                    data-testid="google-name-input"
                    className="w-full px-4 py-3 rounded-xl bg-white/[0.06] border border-white/15 text-sm text-white placeholder:text-neutral-500 focus:outline-none focus:ring-2 focus:ring-white/30"
                  />
                  <input
                    type="email"
                    required
                    autoFocus
                    value={googleEmailInput}
                    onChange={(e) => setGoogleEmailInput(e.target.value)}
                    placeholder="Email (e.g. name@gmail.com)"
                    aria-label="Google email"
                    data-testid="google-email-input"
                    className="w-full px-4 py-3 rounded-xl bg-white/[0.06] border border-white/15 text-sm text-white placeholder:text-neutral-500 focus:outline-none focus:ring-2 focus:ring-white/30"
                  />
                </div>

                {chooserError && (
                  <p role="alert" className="text-xs text-red-300">
                    {chooserError}
                  </p>
                )}

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setChooserOpen(false)}
                    className="px-4 py-2 rounded-full text-xs font-medium text-neutral-300 hover:bg-white/10 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={Boolean(selectedAccountId)}
                    data-testid="google-chooser-continue-btn"
                    className="px-5 py-2.5 rounded-full bg-white text-black text-xs font-semibold inline-flex items-center gap-2 hover:opacity-90 disabled:opacity-60 transition-opacity"
                  >
                    {selectedAccountId === '__new__' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Continue</span>
                  </button>
                </div>
              </form>
            )}

            {chooserStep === 'list' && chooserError && (
              <p role="alert" className="text-xs text-red-300">
                {chooserError}
              </p>
            )}

            <p className="text-[11px] leading-relaxed text-neutral-500 pt-1">
              By continuing, MONOLITH links your display name, email, and profile photo to save your likes, stories, and listening history.
            </p>
          </div>
        </div>,
          document.body,
        )}
    </>
  );
}
