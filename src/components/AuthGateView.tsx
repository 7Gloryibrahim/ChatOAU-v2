import { useEffect, useState, type FormEvent } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User as FirebaseUser,
} from 'firebase/auth';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  ArrowRight,
  CheckCircle2,
  Compass,
  LogOut,
  Mail,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sun,
  UserCheck,
} from 'lucide-react';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import type { UserProfile } from '../types';
import FestiveGreetingBanner from './FestiveGreetingBanner';

export interface PendingProfileDraft {
  firstName: string;
  lastName: string;
  nickname: string;
  username: string;
}

const PENDING_PROFILE_PREFIX = 'chatoau_pending_profile_v1_';

export function savePendingProfileDraft(uid: string, draft: PendingProfileDraft): void {
  try {
    localStorage.setItem(`${PENDING_PROFILE_PREFIX}${uid}`, JSON.stringify(draft));
  } catch {
    // Ignore storage issues
  }
}

export function loadPendingProfileDraft(uid: string): PendingProfileDraft | null {
  try {
    const raw = localStorage.getItem(`${PENDING_PROFILE_PREFIX}${uid}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingProfileDraft>;
    if (
      typeof parsed.firstName === 'string' &&
      typeof parsed.lastName === 'string' &&
      typeof parsed.username === 'string'
    ) {
      return {
        firstName: parsed.firstName,
        lastName: parsed.lastName,
        nickname: typeof parsed.nickname === 'string' ? parsed.nickname : '',
        username: parsed.username,
      };
    }
  } catch {
    // Ignore malformed draft
  }
  return null;
}

export function clearPendingProfileDraft(uid: string): void {
  try {
    localStorage.removeItem(`${PENDING_PROFILE_PREFIX}${uid}`);
  } catch {
    // Ignore
  }
}

function mapAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';

  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Google sign-in popup was closed before completing.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Popup was blocked by your browser. Allow popups for this site and try again.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'An account with this email already exists. Switch to Sign In instead.';
  }
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return 'Incorrect email or password. Please check your details and try again.';
  }
  if (code === 'auth/weak-password') {
    return 'Password must be at least 6 characters long.';
  }
  if (code === 'auth/invalid-email') {
    return 'Please enter a valid email address.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many attempts. Please wait a minute before trying again.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Email & password sign-in is not enabled yet in Firebase Console. Use Continue with Google or enable Email/Password in Firebase Auth.';
  }
  return err instanceof Error ? err.message : 'Unable to complete sign-in. Please try again.';
}

function validateProfileFields(draft: PendingProfileDraft): string | null {
  const first = draft.firstName.trim();
  const last = draft.lastName.trim();
  const nick = draft.nickname.trim();
  const user = draft.username.trim();

  if (!first || first.length > 50) {
    return 'Please enter your first name (up to 50 characters).';
  }
  if (!last || last.length > 50) {
    return 'Please enter your last name (up to 50 characters).';
  }
  if (nick.length > 40) {
    return 'Nickname cannot exceed 40 characters.';
  }
  if (!/^[a-zA-Z0-9._-]{3,30}$/.test(user)) {
    return 'Username must be 3–30 characters using only letters, numbers, dots, underscores, or hyphens.';
  }
  return null;
}

export async function createUserProfileInFirestore(
  user: FirebaseUser,
  draft: PendingProfileDraft,
): Promise<UserProfile> {
  const firstName = draft.firstName.trim();
  const lastName = draft.lastName.trim();
  const nickname = draft.nickname.trim();
  const username = draft.username.trim();
  const preferredCallName = nickname || firstName;
  const email = user.email ?? '';

  const payload: Record<string, unknown> = {
    uid: user.uid,
    email,
    firstName,
    lastName,
    username,
    preferredCallName,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (nickname) {
    payload.nickname = nickname;
  }

  const profilePath = `users/${user.uid}`;
  try {
    await setDoc(doc(db, 'users', user.uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, profilePath);
  }

  clearPendingProfileDraft(user.uid);
  return {
    uid: user.uid,
    email,
    firstName,
    lastName,
    nickname: nickname || undefined,
    username,
    preferredCallName,
  };
}

interface AuthGateViewProps {
  firebaseUser: FirebaseUser | null;
  needsProfileCompletion: boolean;
  onVerificationComplete: () => Promise<void>;
  onProfileCompleted: (profile: UserProfile) => void;
  isDark?: boolean;
  onToggleTheme?: () => void;
}

export default function AuthGateView({
  firebaseUser,
  needsProfileCompletion,
  onVerificationComplete,
  onProfileCompleted,
  isDark = false,
  onToggleTheme,
}: AuthGateViewProps) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [nickname, setNickname] = useState('');
  const [username, setUsername] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  // Pre-fill profile completion step when a verified Google user signs in for the first time
  useEffect(() => {
    if (!firebaseUser || !needsProfileCompletion) return;
    const saved = loadPendingProfileDraft(firebaseUser.uid);
    if (saved) {
      setFirstName(saved.firstName);
      setLastName(saved.lastName);
      setNickname(saved.nickname);
      setUsername(saved.username);
      return;
    }
    const parts = (firebaseUser.displayName ?? '').trim().split(/\s+/).filter(Boolean);
    if (parts.length > 0 && !firstName) {
      setFirstName(parts[0].slice(0, 50));
    }
    if (parts.length > 1 && !lastName) {
      setLastName(parts.slice(1).join(' ').slice(0, 50));
    }
    if (firebaseUser.email && !username) {
      const localPart = firebaseUser.email.split('@')[0]?.replace(/[^a-zA-Z0-9._-]/g, '') ?? '';
      if (localPart.length >= 3) {
        setUsername(localPart.slice(0, 30));
      }
    }
  }, [firebaseUser, needsProfileCompletion]);

  const handleGoogleSignIn = async () => {
    setError(null);
    setInfoMsg(null);
    setSubmitting(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleEmailSignIn = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);

    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setError('Please enter both your email address and password.');
      return;
    }

    setSubmitting(true);
    try {
      await signInWithEmailAndPassword(auth, cleanEmail, password);
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPassword = async () => {
    setError(null);
    setInfoMsg(null);
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setError('Enter your email address first to receive a password reset link.');
      return;
    }
    setSubmitting(true);
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      setInfoMsg(`Password reset email sent to ${cleanEmail}. Check your inbox or spam folder.`);
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateAccount = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);

    const draft: PendingProfileDraft = {
      firstName,
      lastName,
      nickname,
      username,
    };
    const profileError = validateProfileFields(draft);
    if (profileError) {
      setError(profileError);
      return;
    }

    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setSubmitting(true);
    try {
      const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
      const displayName = `${draft.firstName.trim()} ${draft.lastName.trim()}`.trim();
      await updateProfile(cred.user, { displayName });
      savePendingProfileDraft(cred.user.uid, {
        firstName: draft.firstName.trim(),
        lastName: draft.lastName.trim(),
        nickname: draft.nickname.trim(),
        username: draft.username.trim(),
      });
      await sendEmailVerification(cred.user);
      setInfoMsg('Verification email sent. Check your inbox and click the link to continue.');
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCheckVerification = async () => {
    if (!auth.currentUser) return;
    setError(null);
    setInfoMsg(null);
    setSubmitting(true);
    try {
      await auth.currentUser.reload();
      if (!auth.currentUser.emailVerified) {
        setError('Your email is not verified yet. Open the verification email in your inbox, click the link, then tap Continue.');
        return;
      }
      await auth.currentUser.getIdToken(true);
      await onVerificationComplete();
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendVerification = async () => {
    if (!auth.currentUser) return;
    setError(null);
    setInfoMsg(null);
    setSubmitting(true);
    try {
      await sendEmailVerification(auth.currentUser);
      setInfoMsg(`Verification link re-sent to ${auth.currentUser.email}.`);
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCompleteProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setError(null);
    setInfoMsg(null);

    const draft: PendingProfileDraft = {
      firstName,
      lastName,
      nickname,
      username,
    };
    const profileError = validateProfileFields(draft);
    if (profileError) {
      setError(profileError);
      return;
    }

    setSubmitting(true);
    try {
      const profile = await createUserProfileInFirestore(firebaseUser, draft);
      onProfileCompleted(profile);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save your profile. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignOut = async () => {
    setError(null);
    setInfoMsg(null);
    await signOut(auth);
  };

  // Screen A: Email verification required before Firestore access
  if (firebaseUser && !firebaseUser.emailVerified) {
    return (
      <div className="min-h-dvh bg-[#F8F8F6] dark:bg-slate-950 flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 border border-[#0F2942]/12 dark:border-slate-800 p-6 sm:p-8 shadow-sm space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#0F2942] text-[#C89B2B] flex items-center justify-center shrink-0">
              <Mail className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-[#6B7280] dark:text-slate-400">ChatOAU Account</p>
              <h1 className="font-display text-xl font-bold text-[#0F2942] dark:text-white">
                Verify your email
              </h1>
            </div>
          </div>

          <p className="text-sm text-[#4B5563] dark:text-slate-300 leading-relaxed">
            We sent a verification link to{' '}
            <span className="font-semibold text-[#0F2942] dark:text-white">{firebaseUser.email}</span>.
            Click the link in your inbox, then tap Continue to enter ChatOAU.
          </p>

          {error && (
            <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}
          {infoMsg && (
            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 px-3.5 py-2.5 text-xs text-emerald-800 dark:text-emerald-300">
              {infoMsg}
            </div>
          )}

          <div className="space-y-2.5">
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleCheckVerification()}
              className="min-h-[44px] w-full px-4 py-2.5 rounded-xl bg-[#0F2942] text-white text-sm font-semibold hover:bg-[#193B5E] disabled:opacity-50 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              {submitting ? 'Checking...' : "I've Verified — Continue"}
            </button>

            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleResendVerification()}
              className="min-h-[44px] w-full px-4 py-2.5 rounded-xl border border-[#0F2942]/15 dark:border-slate-700 text-xs font-semibold text-[#0F2942] dark:text-slate-200 hover:bg-[#F8F8F6] dark:hover:bg-slate-800 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Resend Verification Link
            </button>

            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="min-h-[40px] w-full px-4 py-2 text-xs font-medium text-[#6B7280] hover:text-[#111827] dark:hover:text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Use a different account
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Screen B: Profile details form (First Name, Last Name, Nickname, Username) after Google or verified login without profile doc
  if (firebaseUser && needsProfileCompletion) {
    return (
      <div className="min-h-dvh bg-[#F8F8F6] dark:bg-slate-950 flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 border border-[#0F2942]/12 dark:border-slate-800 p-6 sm:p-8 shadow-sm space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-[#0F2942] text-[#C89B2B] flex items-center justify-center shrink-0">
                <UserCheck className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs font-medium text-[#6B7280] dark:text-slate-400 truncate max-w-[220px]">
                  {firebaseUser.email}
                </p>
                <h1 className="font-display text-xl font-bold text-[#0F2942] dark:text-white">
                  Finish setting up your account
                </h1>
              </div>
            </div>
          </div>

          <p className="text-sm text-[#4B5563] dark:text-slate-300 leading-relaxed">
            Tell ChatOAU how you&apos;d like to be known so your chats and greetings are personalized from the start.
          </p>

          <form onSubmit={(e) => void handleCompleteProfile(e)} noValidate className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#111827] dark:text-slate-200 mb-1">
                  First Name *
                </label>
                <input
                  type="text"
                  required
                  maxLength={50}
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  placeholder="e.g. Linda"
                  className="w-full min-h-[44px] rounded-xl border border-[#0F2942]/15 dark:border-slate-700 bg-[#F8F8F6] dark:bg-slate-800 px-3.5 text-sm text-[#111827] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0F2942]/30"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#111827] dark:text-slate-200 mb-1">
                  Last Name *
                </label>
                <input
                  type="text"
                  required
                  maxLength={50}
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  placeholder="e.g. Adeyemi"
                  className="w-full min-h-[44px] rounded-xl border border-[#0F2942]/15 dark:border-slate-700 bg-[#F8F8F6] dark:bg-slate-800 px-3.5 text-sm text-[#111827] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0F2942]/30"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#111827] dark:text-slate-200 mb-1">
                Nickname <span className="font-normal text-[#6B7280]">(optional)</span>
              </label>
              <input
                type="text"
                maxLength={40}
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="What should ChatOAU call you?"
                className="w-full min-h-[44px] rounded-xl border border-[#0F2942]/15 dark:border-slate-700 bg-[#F8F8F6] dark:bg-slate-800 px-3.5 text-sm text-[#111827] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0F2942]/30"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#111827] dark:text-slate-200 mb-1">
                Username *
              </label>
              <input
                type="text"
                required
                maxLength={30}
                value={username}
                onChange={(e) => setUsername(e.target.value.replace(/\s+/g, ''))}
                placeholder="e.g. linda_ife"
                className="w-full min-h-[44px] rounded-xl border border-[#0F2942]/15 dark:border-slate-700 bg-[#F8F8F6] dark:bg-slate-800 px-3.5 text-sm text-[#111827] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0F2942]/30"
              />
              <p className="text-[11px] text-[#6B7280] dark:text-slate-400 mt-1">
                3–30 characters (letters, numbers, dots, underscores, or hyphens).
              </p>
            </div>

            {error && (
              <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="min-h-[44px] w-full px-4 py-2.5 rounded-xl bg-[#0F2942] text-white text-sm font-semibold hover:bg-[#193B5E] disabled:opacity-50 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {submitting ? 'Saving Profile...' : 'Continue to ChatOAU'}
              <ArrowRight className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="min-h-[40px] w-full px-4 py-2 text-xs font-medium text-[#6B7280] hover:text-[#111827] dark:hover:text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign out
            </button>
          </form>
        </div>
      </div>
    );
  }

  // Screen C: Primary Sign In / Create Account Gate
  return (
    <div className="min-h-dvh bg-[#F8F8F6] dark:bg-slate-950 flex flex-col justify-center py-8 px-4 relative">
      {onToggleTheme && (
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          className="fixed top-4 right-4 min-h-[40px] min-w-[40px] rounded-xl bg-white dark:bg-slate-900 border border-[#0F2942]/15 dark:border-slate-700 text-[#0F2942] dark:text-amber-300 flex items-center justify-center shadow-2xs hover:bg-[#EFECE6] dark:hover:bg-slate-800 cursor-pointer"
        >
          {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      )}
      <div className="w-full max-w-md mx-auto space-y-5">
        <FestiveGreetingBanner compact displayName="" />
        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-[#0F2942] text-[#C89B2B] flex items-center justify-center mx-auto font-display font-bold text-lg shadow-xs">
            OAU
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0F2942] dark:text-white tracking-tight">
            Welcome to ChatOAU
          </h1>
          <p className="text-sm text-[#4B5563] dark:text-slate-300">
            Sign in or create an account to unlock your smart Great Ife companion, saved chat history, and campus tools.
          </p>
        </div>

        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-[#0F2942]/12 dark:border-slate-800 p-6 sm:p-7 shadow-sm space-y-5">
          {/* Google Sign In */}
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleGoogleSignIn()}
            className="min-h-[44px] w-full px-4 py-2.5 rounded-xl border border-[#0F2942]/20 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold text-[#111827] dark:text-white hover:bg-[#F8F8F6] dark:hover:bg-slate-700 disabled:opacity-50 transition-colors inline-flex items-center justify-center gap-2.5 cursor-pointer"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.37 24 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.37 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
              />
            </svg>
            Continue with Google
          </button>

          <div className="relative flex items-center justify-center">
            <div className="border-t border-[#0F2942]/10 dark:border-slate-800 w-full" />
            <span className="bg-white dark:bg-slate-900 px-3 text-[11px] font-medium text-[#6B7280] dark:text-slate-400 uppercase tracking-wider shrink-0">
              or with email
            </span>
            <div className="border-t border-[#0F2942]/10 dark:border-slate-800 w-full" />
          </div>

          {/* Sign In / Create Account Tabs */}
          <div className="grid grid-cols-2 rounded-xl bg-[#F8F8F6] dark:bg-slate-800 p-1">
            <button
              type="button"
              onClick={() => {
                setMode('signin');
                setError(null);
                setInfoMsg(null);
              }}
              className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                mode === 'signin'
                  ? 'bg-white dark:bg-slate-900 text-[#0F2942] dark:text-white shadow-2xs'
                  : 'text-[#6B7280] dark:text-slate-400 hover:text-[#111827] dark:hover:text-white'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setError(null);
                setInfoMsg(null);
              }}
              className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                mode === 'signup'
                  ? 'bg-white dark:bg-slate-900 text-[#0F2942] dark:text-white shadow-2xs'
                  : 'text-[#6B7280] dark:text-slate-400 hover:text-[#111827] dark:hover:text-white'
              }`}
            >
              Create Account
            </button>
          </div>

          {mode === 'signin' ? (
            <form onSubmit={(e) => void handleEmailSignIn(e)} noValidate className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#111827] dark:text-slate-200 mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full min-h-[44px] rounded-xl border border-[#0F2942]/15 dark:border-slate-700 bg-[#F8F8F6] dark:bg-slate-800 px-3.5 text-sm text-[#111827] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0F2942]/30"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-[#111827] dark:text-slate-200">
                    Password
                  </label>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleResetPassword()}
                    className="text-[11px] font-medium text-[#0F2942] dark:text-amber-400 hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full min-h-[44px] rounded-xl border border-[#0F2942]/15 dark:border-slate-700 bg-[#F8F8F6] dark:bg-slate-800 px-3.5 text-sm text-[#111827] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0F2942]/30"
                />
              </div>

              {error && (
                <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
                  {error}
                </div>
              )}
              {infoMsg && (
                <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 px-3.5 py-2.5 text-xs text-emerald-800 dark:text-emerald-300">
                  {infoMsg}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="min-h-[44px] w-full px-4 py-2.5 rounded-xl bg-[#0F2942] text-white text-sm font-semibold hover:bg-[#193B5E] disabled:opacity-50 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {submitting ? 'Signing In...' : 'Sign In to ChatOAU'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          ) : (
            <form onSubmit={(e) => void handleCreateAccount(e)} noValidate className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#111827] dark:text-slate-200 mb-1">
                    First Name *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={50}
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="e.g. Linda"
                    className="w-full min-h-[44px] rounded-xl border border-[#0F2942]/15 dark:border-slate-700 bg-[#F8F8F6] dark:bg-slate-800 px-3.5 text-sm text-[#111827] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0F2942]/30"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#111827] dark:text-slate-200 mb-1">
                    Last Name *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={50}
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder="e.g. Adeyemi"
                    className="w-full min-h-[44px] rounded-xl border border-[#0F2942]/15 dark:border-slate-700 bg-[#F8F8F6] dark:bg-slate-800 px-3.5 text-sm text-[#111827] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0F2942]/30"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#111827] dark:text-slate-200 mb-1">
                    Nickname <span className="font-normal text-[#6B7280]">(optional)</span>
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    placeholder="e.g. Lin"
                    className="w-full min-h-[44px] rounded-xl border border-[#0F2942]/15 dark:border-slate-700 bg-[#F8F8F6] dark:bg-slate-800 px-3.5 text-sm text-[#111827] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0F2942]/30"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#111827] dark:text-slate-200 mb-1">
                    Username *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={30}
                    value={username}
                    onChange={(e) => setUsername(e.target.value.replace(/\s+/g, ''))}
                    placeholder="e.g. linda_ife"
                    className="w-full min-h-[44px] rounded-xl border border-[#0F2942]/15 dark:border-slate-700 bg-[#F8F8F6] dark:bg-slate-800 px-3.5 text-sm text-[#111827] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0F2942]/30"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#111827] dark:text-slate-200 mb-1">
                  Email Address *
                </label>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full min-h-[44px] rounded-xl border border-[#0F2942]/15 dark:border-slate-700 bg-[#F8F8F6] dark:bg-slate-800 px-3.5 text-sm text-[#111827] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0F2942]/30"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#111827] dark:text-slate-200 mb-1">
                  Password *
                </label>
                <input
                  type="password"
                  required
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="w-full min-h-[44px] rounded-xl border border-[#0F2942]/15 dark:border-slate-700 bg-[#F8F8F6] dark:bg-slate-800 px-3.5 text-sm text-[#111827] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0F2942]/30"
                />
              </div>

              {error && (
                <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
                  {error}
                </div>
              )}
              {infoMsg && (
                <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 px-3.5 py-2.5 text-xs text-emerald-800 dark:text-emerald-300">
                  {infoMsg}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="min-h-[44px] w-full px-4 py-2.5 rounded-xl bg-[#0F2942] text-white text-sm font-semibold hover:bg-[#193B5E] disabled:opacity-50 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {submitting ? 'Creating Account...' : 'Create Account'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}
        </div>

        <div className="flex items-center justify-center gap-4 text-[11px] text-[#6B7280] dark:text-slate-400">
          <span className="inline-flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-[#B8860B]" />
            Private Cloud Chat History
          </span>
          <span className="inline-flex items-center gap-1">
            <Compass className="w-3.5 h-3.5 text-[#B8860B]" />
            Obafemi Awolowo University
          </span>
        </div>
      </div>
    </div>
  );
}
