import { useCallback, useEffect, useRef, useState } from 'react';
import {
  NavLink,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router';
import { onAuthStateChanged, signOut, type User as FirebaseUser } from 'firebase/auth';
import {
  AlertTriangle,
  BookOpen,
  Building2,
  Compass,
  GraduationCap,
  HeartHandshake,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  Sun,
  X,
} from 'lucide-react';
import AcademicsView from './components/AcademicsView';
import AuthGateView, {
  createUserProfileInFirestore,
  loadPendingProfileDraft,
} from './components/AuthGateView';
import CampusMapView from './components/CampusMapView';
import ChatAssistantView from './components/ChatAssistantView';
import DirectoryView from './components/DirectoryView';
import FreshersGuideView from './components/FreshersGuideView';
import MobileSideMenu from './components/MobileSideMenu';
import NotificationCenter from './components/NotificationCenter';
import { OfflineIndicator } from './components/PWAInstallControls';
import SupportAndEarningsModal, {
  type VerifiedPaymentReceipt,
} from './components/SupportAndEarningsModal';
import { auth } from './firebase';
import { useTheme } from './hooks/useTheme';
import { useUserLocation } from './hooks/useUserLocation';
import {
  deleteChatMessagesAndUpdateThread,
  deleteChatThreadAndMessages,
  fetchChatMessages,
  fetchUserProfile,
  persistChatMessage,
  setChatArchivedState,
  subscribeToUserChats,
  updateUserBirthday,
} from './services/chatStorage';
import {
  getPartnerExpiryState,
  isPartnerAdmin,
  isPartnerListingExpired,
  loadPartnerListings,
} from './services/partnerStorage';
import type {
  AppSection,
  AttachedContext,
  ChatAttachment,
  ChatMessage,
  ChatSession,
  MapNavigationRequest,
  SponsoredPartnerSummary,
  UserProfile,
} from './types';

function createEmptySession(): ChatSession {
  const now = new Date().toISOString();
  return {
    id: `chat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: 'New Chat',
    messages: [],
    messageCount: 0,
    messagesLoaded: true,
    createdAt: now,
    updatedAt: now,
    archived: false,
  };
}

function deriveChatTitle(firstMessage: string): string {
  const raw = firstMessage.replace(/\s+/g, ' ').trim();
  if (!raw) return 'New Chat';
  const lower = raw.toLowerCase();
  if (/(when|date).*(resum|school open|back to school)/.test(lower) || /resum.*(oau|date|when)/.test(lower)) {
    return 'OAU Resumption Dates';
  }
  if (/academic calendar|latest.*update|oau update|registrar memo/.test(lower)) {
    return 'Latest OAU Academic Updates';
  }
  if (/medical clearance|health centre.*clearance/.test(lower)) {
    return 'Fresher Medical Clearance';
  }
  if (/gpa|cgpa|5\.0.*grad|grading system/.test(lower)) {
    return 'OAU 5.0 Grading Guide';
  }
  if (/cafeteria|buka|where.*eat|food near/.test(lower)) {
    return 'Campus Cafeterias & Bukas';
  }
  const routeMatch = raw.match(/(?:get|go|walk|route|directions?)(?:\s+from\s+[^?.!]+?)?\s+to\s+([^?.!,]+)/i);
  if (routeMatch?.[1]) {
    const dest = routeMatch[1].replace(/\s+(on|at|in)\s+oau.*$/i, '').trim();
    if (dest) {
      return `Directions to ${dest.replace(/\b\w/g, (c) => c.toUpperCase())}`.slice(0, 48);
    }
  }
  const small = new Set(['a', 'an', 'the', 'and', 'or', 'of', 'to', 'in', 'on', 'for', 'at', 'by', 'with', 'from']);
  const stripped = raw
    .replace(/^(hi|hello|hey|good morning|good afternoon|good evening|please|pls|kindly)[,!.\s]+/i, '')
    .replace(/^(can you|could you|would you|tell me|show me|help me|i want to know|i need to know)\s+/i, '')
    .replace(/^(what are the|what is the|what are|what is|what's|where is the|where is|how do i|how can i|how to|when do we|when are we|when is the|when is|give me)\s+/i, '')
    .replace(/\b(give me step-by-step directions|step-by-step directions|near me on oau campus|on oau campus|for me|please)\b.*$/i, '')
    .replace(/[?.!,;:]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const words = (stripped || raw).split(/\s+/).slice(0, 6);
  const title = words
    .map((w, i) => {
      const upper = w.toUpperCase();
      if (['OAU', 'GPA', 'CGPA', 'SUB', 'PG', 'CBT', 'ATM', 'ID', 'ICT'].includes(upper)) return upper;
      const lw = w.toLowerCase();
      if (i > 0 && small.has(lw)) return lw;
      return lw.charAt(0).toUpperCase() + lw.slice(1);
    })
    .join(' ');
  return title.length > 48 ? `${title.slice(0, 48).trim()}…` : title;
}

const NAV_ITEMS: Array<{ id: AppSection; path: string; label: string; mobileLabel: string }> = [
  { id: 'chat', path: '/', label: 'Assistant', mobileLabel: 'Chat' },
  { id: 'map', path: '/map', label: 'Campus Map', mobileLabel: 'Map' },
  { id: 'fresher', path: '/fresher', label: "Fresher's Guide", mobileLabel: 'Fresher' },
  { id: 'directory', path: '/directory', label: 'Directory', mobileLabel: 'Directory' },
  { id: 'academics', path: '/academics', label: 'Academics', mobileLabel: 'Academics' },
];

const SECTION_PATHS: Record<AppSection, string> = {
  chat: '/',
  map: '/map',
  fresher: '/fresher',
  directory: '/directory',
  academics: '/academics',
};

function formatTimeNow(): string {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export default function App() {
  const navigate = useNavigate();
  const location = useLocation();

  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [needsProfileCompletion, setNeedsProfileCompletion] = useState(false);
  const [profileLoadError, setProfileLoadError] = useState<string | null>(null);

  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string>('');
  const [loadingMessagesChatId, setLoadingMessagesChatId] = useState<string | null>(null);
  const cloudChatIdsRef = useRef<Set<string>>(new Set());
  const fetchedChatIdsRef = useRef<Set<string>>(new Set());
  const hasInitializedLandingChatRef = useRef(false);
  const landingDraftRef = useRef<ChatSession | null>(null);

  const [isLoading, setIsLoading] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [attachedContext, setAttachedContext] = useState<AttachedContext | null>(null);
  const [mapRouteRequest, setMapRouteRequest] = useState<MapNavigationRequest | null>(null);
  const [earningsModalOpen, setEarningsModalOpen] = useState(false);
  const [earningsTierId, setEarningsTierId] = useState<string>('support-500');
  const [verifiedReceipt, setVerifiedReceipt] = useState<VerifiedPaymentReceipt | null>(null);
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);
  const [activePartners, setActivePartners] = useState<SponsoredPartnerSummary[]>([]);
  const [adminExpiryCounts, setAdminExpiryCounts] = useState<{
    expired: number;
    expiring: number;
    names: string[];
  }>({ expired: 0, expiring: 0, names: [] });
  const [expiryDismissedToday, setExpiryDismissedToday] = useState<boolean>(() => {
    try {
      const todayKey = new Date().toISOString().slice(0, 10);
      return window.localStorage.getItem('chatoau_expiry_alert_dismissed') === todayKey;
    } catch {
      return false;
    }
  });
  const gps = useUserLocation();
  const { themeMode, isDark, setThemeMode, toggleDarkLight } = useTheme();

  useEffect(() => {
    const onQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  const resolveVerifiedUserProfile = useCallback(async (user: FirebaseUser) => {
    setFirebaseUser(user);
    setProfileLoadError(null);
    if (!user.emailVerified) {
      setUserProfile(null);
      setNeedsProfileCompletion(false);
      return;
    }

    const existingProfile = await fetchUserProfile(user.uid);
    if (existingProfile) {
      setUserProfile(existingProfile);
      setNeedsProfileCompletion(false);
      return;
    }

    const pendingDraft = loadPendingProfileDraft(user.uid);
    if (pendingDraft) {
      const created = await createUserProfileInFirestore(user, pendingDraft);
      setUserProfile(created);
      setNeedsProfileCompletion(false);
      return;
    }

    setUserProfile(null);
    setNeedsProfileCompletion(true);
  }, []);

  // Firebase Auth listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (!user) {
        setFirebaseUser(null);
        setUserProfile(null);
        setNeedsProfileCompletion(false);
        setProfileLoadError(null);
        setSessions([]);
        setActiveSessionId('');
        cloudChatIdsRef.current = new Set();
        fetchedChatIdsRef.current = new Set();
        hasInitializedLandingChatRef.current = false;
        landingDraftRef.current = null;
        setAuthReady(true);
        return;
      }

      void resolveVerifiedUserProfile(user)
        .catch(() => {
          setProfileLoadError(
            'Could not reach ChatOAU cloud database right now. Check your internet connection and tap Retry.',
          );
        })
        .finally(() => {
          setAuthReady(true);
        });
    });

    return unsubscribe;
  }, [resolveVerifiedUserProfile]);

  // Firestore Chat History listener (only after verified auth + completed UserProfile)
  const uid = userProfile?.uid ?? null;
  useEffect(() => {
    if (!authReady || !uid) return;

    const unsubscribe = subscribeToUserChats(uid, (cloudChats) => {
      cloudChatIdsRef.current = new Set(cloudChats.map((c) => c.id));

      const shouldOpenFreshWelcome = !hasInitializedLandingChatRef.current;
      let freshDraftId: string | null = null;
      if (shouldOpenFreshWelcome) {
        hasInitializedLandingChatRef.current = true;
        if (!landingDraftRef.current) {
          landingDraftRef.current = createEmptySession();
        }
        freshDraftId = landingDraftRef.current.id;
      }

      setSessions((prev) => {
        const prevById = new Map<string, ChatSession>(prev.map((s) => [s.id, s]));

        const mergedCloud: ChatSession[] = cloudChats.map((cloud) => {
          const existing = prevById.get(cloud.id);
          if (existing && (existing.messagesLoaded || existing.messages.length > 0)) {
            return {
              ...cloud,
              messages: existing.messages,
              messagesLoaded: existing.messagesLoaded ?? true,
            };
          }
          return cloud;
        });

        // Keep local unsaved draft chats (e.g., blank "New Chat") alongside cloud history
        const localDrafts = prev.filter(
          (s) => !cloudChatIdsRef.current.has(s.id) && s.messages.length === 0,
        );

        if (
          shouldOpenFreshWelcome &&
          landingDraftRef.current &&
          !localDrafts.some((s) => s.id === landingDraftRef.current?.id) &&
          !mergedCloud.some((s) => s.id === landingDraftRef.current?.id)
        ) {
          localDrafts.unshift(landingDraftRef.current);
        }

        const combined = [...localDrafts, ...mergedCloud];
        if (!combined.some((s) => !s.archived)) {
          const fallbackDraft = createEmptySession();
          return [fallbackDraft, ...combined];
        }
        return combined;
      });

      if (freshDraftId) {
        setActiveSessionId(freshDraftId);
      }
    });

    return unsubscribe;
  }, [authReady, uid]);

  const isAdminUser = isPartnerAdmin(userProfile?.email || firebaseUser?.email);

  const refreshActivePartners = useCallback(async () => {
    if (!authReady || !uid) {
      setActivePartners([]);
      setAdminExpiryCounts({ expired: 0, expiring: 0, names: [] });
      return;
    }
    try {
      const list = await loadPartnerListings(isAdminUser);
      setActivePartners(
        list
          .filter((item) => item.active && !isPartnerListingExpired(item))
          .slice(0, 15)
          .map((item) => ({
            id: item.id,
            name: item.name,
            category: item.category,
            zone: item.zone,
            hours: item.hours,
            contactInfo: item.contactInfo,
            summary: item.summary,
            tier: item.tier,
            presenceType: item.presenceType,
            websiteUrl: item.websiteUrl,
            whatsappPhone: item.whatsappPhone,
            campusLocationId: item.presenceType === 'online' ? undefined : item.campusLocationId,
            formattedAddress: item.presenceType === 'online' ? undefined : item.formattedAddress,
            latitude: item.presenceType === 'online' ? undefined : item.latitude,
            longitude: item.presenceType === 'online' ? undefined : item.longitude,
            googlePlaceId: item.presenceType === 'online' ? undefined : item.googlePlaceId,
            coverImage: item.coverImage,
          })),
      );
      if (isAdminUser) {
        let expired = 0;
        let expiring = 0;
        const flaggedNames: string[] = [];
        for (const item of list) {
          const st = getPartnerExpiryState(item.expiresAtDate).status;
          if (st === 'expired') {
            expired += 1;
            flaggedNames.push(item.name);
          } else if (st === 'expiring') {
            expiring += 1;
            flaggedNames.push(item.name);
          }
        }
        setAdminExpiryCounts({
          expired,
          expiring,
          names: flaggedNames.slice(0, 3),
        });
      } else {
        setAdminExpiryCounts({ expired: 0, expiring: 0, names: [] });
      }
    } catch {
      // Keep chat functional even if partner cache fetch fails
    }
  }, [authReady, uid, isAdminUser]);

  useEffect(() => {
    void refreshActivePartners();
  }, [refreshActivePartners]);

  const adminExpiryTotal = adminExpiryCounts.expired + adminExpiryCounts.expiring;

  const handleDismissExpiryAlert = () => {
    setExpiryDismissedToday(true);
    try {
      const todayKey = new Date().toISOString().slice(0, 10);
      window.localStorage.setItem('chatoau_expiry_alert_dismissed', todayKey);
    } catch {
      // Ignore storage error
    }
  };

  const activeSession =
    sessions.find((s) => s.id === activeSessionId) ??
    sessions.find((s) => !s.archived) ??
    sessions[0];
  const messages = activeSession?.messages ?? [];

  useEffect(() => {
    if (sessions.length === 0) return;
    if (!activeSessionId || !sessions.some((s) => s.id === activeSessionId)) {
      const fallback = sessions.find((s) => !s.archived) ?? sessions[0];
      if (fallback) setActiveSessionId(fallback.id);
    }
  }, [activeSessionId, sessions]);

  // Lazy-load messages for the active cloud chat thread when selected
  const activeId = activeSession?.id ?? '';
  const activeMessagesLoaded = activeSession?.messagesLoaded ?? true;
  useEffect(() => {
    if (!uid || !activeId || activeMessagesLoaded) return;
    if (!cloudChatIdsRef.current.has(activeId)) return;
    if (fetchedChatIdsRef.current.has(activeId)) return;

    fetchedChatIdsRef.current.add(activeId);
    setLoadingMessagesChatId(activeId);

    void fetchChatMessages(uid, activeId)
      .then((loadedMessages) => {
        setSessions((prev) =>
          prev.map((s) =>
            s.id === activeId
              ? {
                  ...s,
                  messages: loadedMessages,
                  messageCount: loadedMessages.length,
                  messagesLoaded: true,
                }
              : s,
          ),
        );
      })
      .catch(() => {
        fetchedChatIdsRef.current.delete(activeId);
      })
      .finally(() => {
        setLoadingMessagesChatId((curr) => (curr === activeId ? null : curr));
      });
  }, [uid, activeId, activeMessagesLoaded]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const paymentFlag = params.get('payment');
    const reference = params.get('reference') || params.get('trxref');
    if (paymentFlag === 'verify' && reference) {
      fetch(`/api/pay?reference=${encodeURIComponent(reference)}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data: VerifiedPaymentReceipt | null) => {
          if (data && typeof data.verified === 'boolean') {
            setVerifiedReceipt(data);
            setEarningsModalOpen(true);
          }
        })
        .catch(() => {
          // Ignore network errors during callback verification
        })
        .finally(() => {
          window.history.replaceState({}, document.title, window.location.pathname);
        });
    }
  }, []);

  const handleOpenSupport = useCallback((tierId = 'support-500') => {
    setEarningsTierId(tierId);
    setEarningsModalOpen(true);
  }, []);

  const handleSignOut = useCallback(async () => {
    setAttachedContext(null);
    setIsLoading(false);
    await signOut(auth);
    navigate('/');
  }, [navigate]);

  const sendMessage = async (text: string, overrideContext?: AttachedContext | null) => {
    const trimmed = text.trim();
    if (!trimmed || isLoading || !activeSession || !userProfile) return;

    const targetSessionId = activeSession.id;
    const isNewCloudChat = !cloudChatIdsRef.current.has(targetSessionId);
    const nextTitle =
      activeSession.messages.length === 0 ? deriveChatTitle(trimmed) : activeSession.title;

    const ctx = overrideContext !== undefined ? overrideContext : attachedContext;
    const contextNote = ctx ? `${ctx.title} (${ctx.detail})` : undefined;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
      timestamp: formatTimeNow(),
    };

    const nextMessages = [...activeSession.messages, userMsg];
    const nowIso = new Date().toISOString();

    setSessions((prev) =>
      prev.map((s) =>
        s.id === targetSessionId
          ? {
              ...s,
              title: nextTitle,
              messages: nextMessages,
              messageCount: nextMessages.length,
              messagesLoaded: true,
              updatedAt: nowIso,
              archived: false,
            }
          : s,
      ),
    );
    setAttachedContext(null);
    setIsLoading(true);

    // Mark as created in cloud ref immediately so concurrent writes stay consistent
    cloudChatIdsRef.current.add(targetSessionId);
    fetchedChatIdsRef.current.add(targetSessionId);

    try {
      const persistPromise = persistChatMessage({
        uid: userProfile.uid,
        chatId: targetSessionId,
        title: nextTitle,
        isNewCloudChat,
        nextMessageCount: nextMessages.length,
        message: userMsg,
      }).catch((err) => {
        console.warn('Background user message save failed:', err);
      });

      const isFirstMessage = activeSession.messages.length === 0;
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: nextMessages.map((m) => ({ role: m.role, text: m.text })),
          contextNote,
          userLocation: gps.coords,
          userName: userProfile.preferredCallName || userProfile.firstName,
          partnerListings: activePartners.map(({ coverImage: _coverImage, ...rest }) => rest),
          needsTitle: isFirstMessage,
        }),
      });
      await persistPromise;

      const rawText = await response.text();
      let payload: {
        reply?: string;
        attachments?: ChatAttachment[];
        suggestedTitle?: string;
        error?: string;
      } = {};
      try {
        payload = JSON.parse(rawText) as typeof payload;
      } catch {
        throw new Error(
          response.ok
            ? 'Received an unexpected response format from the server.'
            : `Server returned status ${response.status}. Verify API routes and AI API key configuration.`,
        );
      }

      if (!response.ok) {
        throw new Error(payload.error || 'Failed to get a response from ChatOAU.');
      }

      const finalTitle =
        payload.suggestedTitle && payload.suggestedTitle.trim()
          ? payload.suggestedTitle.trim()
          : nextTitle;

      const modelMsg: ChatMessage = {
        id: `m-${Date.now()}`,
        role: 'model',
        text: payload.reply ?? 'Here is what I found for you.',
        timestamp: formatTimeNow(),
        attachments: payload.attachments,
      };
      const updatedCount = nextMessages.length + 1;

      setSessions((prev) =>
        prev.map((s) =>
          s.id === targetSessionId
            ? {
                ...s,
                title: finalTitle,
                messages: [...s.messages, modelMsg],
                messageCount: updatedCount,
                updatedAt: new Date().toISOString(),
              }
            : s,
        ),
      );

      await persistChatMessage({
        uid: userProfile.uid,
        chatId: targetSessionId,
        title: finalTitle,
        isNewCloudChat: false,
        nextMessageCount: updatedCount,
        message: modelMsg,
      });
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : 'Unable to reach ChatOAU right now. Please try again.';
      const errMsg: ChatMessage = {
        id: `e-${Date.now()}`,
        role: 'model',
        text: message,
        timestamp: formatTimeNow(),
        error: true,
      };
      const updatedCount = nextMessages.length + 1;

      setSessions((prev) =>
        prev.map((s) =>
          s.id === targetSessionId
            ? {
                ...s,
                messages: [...s.messages, errMsg],
                messageCount: updatedCount,
                updatedAt: new Date().toISOString(),
              }
            : s,
        ),
      );

      // Persist error message in thread if the chat exists in Firestore
      try {
        await persistChatMessage({
          uid: userProfile.uid,
          chatId: targetSessionId,
          title: nextTitle,
          isNewCloudChat: false,
          nextMessageCount: updatedCount,
          message: errMsg,
        });
      } catch {
        // Ignore secondary persistence error if Firestore write failed initially
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleEditMessage = async (messageId: string, newText: string) => {
    const trimmed = newText.trim();
    if (!trimmed || isLoading || !activeSession || !userProfile) return;

    const targetIndex = activeSession.messages.findIndex((m) => m.id === messageId);
    if (targetIndex === -1) return;

    const targetSessionId = activeSession.id;
    const prefixMessages = activeSession.messages.slice(0, targetIndex);
    const removedIds = activeSession.messages.slice(targetIndex).map((m) => m.id);
    const nextTitle = targetIndex === 0 ? deriveChatTitle(trimmed) : activeSession.title;

    const editedUserMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
      timestamp: formatTimeNow(),
    };
    const nextMessages = [...prefixMessages, editedUserMsg];
    const nowIso = new Date().toISOString();

    setSessions((prev) =>
      prev.map((s) =>
        s.id === targetSessionId
          ? {
              ...s,
              title: nextTitle,
              messages: nextMessages,
              messageCount: nextMessages.length,
              messagesLoaded: true,
              updatedAt: nowIso,
              archived: false,
            }
          : s,
      ),
    );
    setIsLoading(true);

    const isNewCloudChat = !cloudChatIdsRef.current.has(targetSessionId);
    cloudChatIdsRef.current.add(targetSessionId);
    fetchedChatIdsRef.current.add(targetSessionId);

    try {
      const syncPromise = (async () => {
        if (!isNewCloudChat && removedIds.length > 0) {
          await deleteChatMessagesAndUpdateThread({
            uid: userProfile.uid,
            chatId: targetSessionId,
            messageIdsToDelete: removedIds,
            title: nextTitle,
            remainingCount: prefixMessages.length,
          });
        }

        await persistChatMessage({
          uid: userProfile.uid,
          chatId: targetSessionId,
          title: nextTitle,
          isNewCloudChat,
          nextMessageCount: nextMessages.length,
          message: editedUserMsg,
        });
      })().catch((err) => {
        console.warn('Background edit sync failed:', err);
      });

      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: nextMessages.map((m) => ({ role: m.role, text: m.text })),
          userLocation: gps.coords,
          userName: userProfile.preferredCallName || userProfile.firstName,
          partnerListings: activePartners.map(({ coverImage: _coverImage, ...rest }) => rest),
          needsTitle: targetIndex === 0,
        }),
      });
      await syncPromise;

      const rawText = await response.text();
      let payload: {
        reply?: string;
        attachments?: ChatAttachment[];
        suggestedTitle?: string;
        error?: string;
      } = {};
      try {
        payload = JSON.parse(rawText) as typeof payload;
      } catch {
        throw new Error(
          response.ok
            ? 'Received an unexpected response format from the server.'
            : `Server returned status ${response.status}. Verify API routes and AI API key configuration.`,
        );
      }

      if (!response.ok) {
        throw new Error(payload.error || 'Failed to get a response from ChatOAU.');
      }

      const finalTitle =
        payload.suggestedTitle && payload.suggestedTitle.trim()
          ? payload.suggestedTitle.trim()
          : nextTitle;

      const modelMsg: ChatMessage = {
        id: `m-${Date.now()}`,
        role: 'model',
        text: payload.reply ?? 'Here is what I found for you.',
        timestamp: formatTimeNow(),
        attachments: payload.attachments,
      };
      const updatedCount = nextMessages.length + 1;

      setSessions((prev) =>
        prev.map((s) =>
          s.id === targetSessionId
            ? {
                ...s,
                title: finalTitle,
                messages: [...s.messages, modelMsg],
                messageCount: updatedCount,
                updatedAt: new Date().toISOString(),
              }
            : s,
        ),
      );

      await persistChatMessage({
        uid: userProfile.uid,
        chatId: targetSessionId,
        title: finalTitle,
        isNewCloudChat: false,
        nextMessageCount: updatedCount,
        message: modelMsg,
      });
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : 'Unable to reach ChatOAU right now. Please try again.';
      const errMsg: ChatMessage = {
        id: `e-${Date.now()}`,
        role: 'model',
        text: message,
        timestamp: formatTimeNow(),
        error: true,
      };
      const updatedCount = nextMessages.length + 1;

      setSessions((prev) =>
        prev.map((s) =>
          s.id === targetSessionId
            ? {
                ...s,
                messages: [...s.messages, errMsg],
                messageCount: updatedCount,
                updatedAt: new Date().toISOString(),
              }
            : s,
        ),
      );

      try {
        await persistChatMessage({
          uid: userProfile.uid,
          chatId: targetSessionId,
          title: nextTitle,
          isNewCloudChat: false,
          nextMessageCount: updatedCount,
          message: errMsg,
        });
      } catch {
        // Ignore secondary persistence error
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleResetChat = () => {
    setAttachedContext(null);
    const existingBlank = sessions.find((s) => !s.archived && s.messages.length === 0);
    if (existingBlank) {
      setActiveSessionId(existingBlank.id);
    } else {
      const fresh = createEmptySession();
      setSessions((prev) => [fresh, ...prev]);
      setActiveSessionId(fresh.id);
    }
    navigate('/');
  };

  const handleSelectSession = (id: string) => {
    setActiveSessionId(id);
    setAttachedContext(null);
    navigate('/');
  };

  const handleArchiveSession = (id: string) => {
    setSessions((prev) => {
      const updated = prev.map((s) => (s.id === id ? { ...s, archived: true } : s));
      const remainingActive = updated.filter((s) => !s.archived);
      if (remainingActive.length === 0) {
        const fresh = createEmptySession();
        setActiveSessionId(fresh.id);
        return [fresh, ...updated];
      }
      if (id === activeSession?.id) {
        setActiveSessionId(remainingActive[0].id);
      }
      return updated;
    });

    if (userProfile && cloudChatIdsRef.current.has(id)) {
      void setChatArchivedState(userProfile.uid, id, true);
    }
  };

  const handleUnarchiveSession = (id: string) => {
    setSessions((prev) =>
      prev.map((s) => (s.id === id ? { ...s, archived: false } : s)),
    );
    setActiveSessionId(id);

    if (userProfile && cloudChatIdsRef.current.has(id)) {
      void setChatArchivedState(userProfile.uid, id, false);
    }
  };

  const handleDeleteSession = (id: string) => {
    setSessions((prev) => {
      const remaining = prev.filter((s) => s.id !== id);
      const remainingUnarchived = remaining.filter((s) => !s.archived);
      if (remainingUnarchived.length === 0) {
        const fresh = createEmptySession();
        setActiveSessionId(fresh.id);
        return [fresh, ...remaining];
      }
      if (id === activeSession?.id) {
        setActiveSessionId(remainingUnarchived[0].id);
      }
      return remaining;
    });

    if (userProfile && cloudChatIdsRef.current.has(id)) {
      cloudChatIdsRef.current.delete(id);
      fetchedChatIdsRef.current.delete(id);
      void deleteChatThreadAndMessages(userProfile.uid, id);
    }
  };

  const handleUpdateBirthday = useCallback(
    async (mmdd: string | null) => {
      if (!userProfile) return;
      const saved = await updateUserBirthday(userProfile.uid, mmdd);
      setUserProfile((prev) => (prev ? { ...prev, birthday: saved } : prev));
    },
    [userProfile],
  );

  const handleOpenMapRoute = (req: MapNavigationRequest) => {
    setMapRouteRequest(req);
    navigate('/map');
  };

  const handleConsumeRouteRequest = useCallback(() => {
    setMapRouteRequest(null);
  }, []);

  const handleAskChatFromSection = (context: AttachedContext, prompt?: string) => {
    navigate('/');
    if (prompt) {
      void sendMessage(prompt, context);
    } else {
      setAttachedContext(context);
    }
  };

  const handleNavigateSection = (section: AppSection) => {
    navigate(SECTION_PATHS[section]);
  };

  // Loading auth state screen
  if (!authReady) {
    return (
      <div className="min-h-dvh bg-[#F8F8F6] dark:bg-slate-950 flex flex-col items-center justify-center p-4 gap-3">
        <div className="px-4 h-12 rounded-2xl bg-[#0F2942] text-[#C89B2B] inline-flex items-center justify-center font-display font-bold text-lg tracking-tight animate-pulse">
          ChatOAU
        </div>
        <p className="text-sm font-medium text-[#4B5563] dark:text-slate-300">
          Loading ChatOAU...
        </p>
      </div>
    );
  }

  // Reconnect screen if Firestore is temporarily unreachable during profile load
  if (firebaseUser && firebaseUser.emailVerified && profileLoadError && !userProfile) {
    return (
      <div className="min-h-dvh bg-[#F8F8F6] dark:bg-slate-950 flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 border border-[#0F2942]/12 dark:border-slate-800 p-6 sm:p-8 shadow-sm text-center space-y-4">
          <div className="px-4 h-12 rounded-2xl bg-[#0F2942] text-[#C89B2B] inline-flex items-center justify-center font-display font-bold text-lg tracking-tight">
            ChatOAU
          </div>
          <h1 className="font-display text-xl font-bold text-[#0F2942] dark:text-white">
            Connection Interrupted
          </h1>
          <p className="text-sm text-[#4B5563] dark:text-slate-300 leading-relaxed">
            {profileLoadError}
          </p>
          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => {
                if (auth.currentUser) {
                  setAuthReady(false);
                  void resolveVerifiedUserProfile(auth.currentUser)
                    .catch(() => {
                      setProfileLoadError(
                        'Still unable to reach ChatOAU cloud database. Check your internet connection and retry.',
                      );
                    })
                    .finally(() => setAuthReady(true));
                }
              }}
              className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-[#0F2942] text-white text-sm font-semibold hover:bg-[#193B5E] cursor-pointer"
            >
              Retry Connection
            </button>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="min-h-[44px] px-4 py-2.5 rounded-xl border border-[#0F2942]/15 dark:border-slate-700 text-sm font-medium text-[#4B5563] dark:text-slate-300 hover:bg-[#F8F8F6] dark:hover:bg-slate-800 cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Gate entire app behind sign-in, email verification, and account profile creation
  if (!firebaseUser || !firebaseUser.emailVerified || needsProfileCompletion || !userProfile) {
    return (
      <AuthGateView
        firebaseUser={firebaseUser}
        needsProfileCompletion={needsProfileCompletion}
        isDark={isDark}
        onToggleTheme={toggleDarkLight}
        onVerificationComplete={async () => {
          if (auth.currentUser) {
            await resolveVerifiedUserProfile(auth.currentUser);
          }
        }}
        onProfileCompleted={(profile) => {
          setUserProfile(profile);
          setNeedsProfileCompletion(false);
        }}
      />
    );
  }

  const currentNav =
    NAV_ITEMS.find((n) => (n.path === '/' ? location.pathname === '/' : location.pathname.startsWith(n.path))) ??
    NAV_ITEMS[0];

  const renderMobileIcon = (id: AppSection, active: boolean) => {
    const cls = `w-[20px] h-[20px] ${active ? 'stroke-[2.2]' : 'stroke-[1.75]'}`;
    if (id === 'chat') return <MessageSquare className={cls} />;
    if (id === 'map') return <Compass className={cls} />;
    if (id === 'fresher') return <BookOpen className={cls} />;
    if (id === 'directory') return <Building2 className={cls} />;
    return <GraduationCap className={cls} />;
  };

  return (
    <div className="min-h-dvh flex flex-col bg-[#F8F8F6] dark:bg-slate-950 text-[#111827] dark:text-slate-100">
      {gmpQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}
      {/* Desktop Top Bar (Strict 3-zone contract) */}
      <header className="hidden md:flex sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-[#0F2942]/10 dark:border-slate-800">
        <div className="w-full max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden min-h-[40px] min-w-[40px] rounded-xl border border-[#0F2942]/15 dark:border-slate-700 text-[#0F2942] dark:text-slate-200 flex items-center justify-center hover:bg-[#F8F8F6] dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <NavLink
              to="/"
              className="inline-flex items-center gap-2.5 font-display text-xl font-bold tracking-tight text-[#0F2942] dark:text-white whitespace-nowrap shrink-0"
            >
              <span className="w-9 h-9 rounded-xl bg-[#0F2942] text-[#C89B2B] flex items-center justify-center font-display font-bold text-xs tracking-tight shrink-0">
                OAU
              </span>
              ChatOAU
            </NavLink>
          </div>

          <nav className="flex items-center gap-3.5 lg:gap-6" aria-label="Primary sections">
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.id}
                to={item.path}
                end={item.path === '/'}
                className={({ isActive }) =>
                  `min-h-[44px] px-1 inline-flex items-center text-sm font-medium transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                    isActive
                      ? 'text-[#0F2942] dark:text-amber-400 border-[#0F2942] dark:border-amber-400 font-semibold'
                      : 'text-[#4B5563] dark:text-slate-300 border-transparent hover:text-[#0F2942] dark:hover:text-white'
                  }`
                }
              >
                {item.label}
                {item.id === 'directory' && isAdminUser && adminExpiryTotal > 0 && (
                  <span
                    className={`ml-1.5 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold inline-flex items-center justify-center text-white tabular-nums ${
                      adminExpiryCounts.expired > 0 ? 'bg-red-600' : 'bg-amber-600'
                    }`}
                    title={`${adminExpiryCounts.expired} expired, ${adminExpiryCounts.expiring} ending soon`}
                  >
                    {adminExpiryTotal}
                  </span>
                )}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <NotificationCenter
              userUid={userProfile.uid}
              displayName={userProfile.preferredCallName || userProfile.firstName || 'Student'}
              birthday={userProfile.birthday}
              isAdmin={isAdminUser}
              adminExpiryCounts={adminExpiryCounts}
              onNavigatePath={(path) => navigate(path)}
              onOpenMapRoute={handleOpenMapRoute}
            />
            <button
              type="button"
              onClick={toggleDarkLight}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="min-h-[40px] min-w-[40px] rounded-xl border border-[#0F2942]/15 dark:border-slate-700 text-[#0F2942] dark:text-amber-300 hover:bg-[#F8F8F6] dark:hover:bg-slate-800 transition-colors flex items-center justify-center cursor-pointer"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => handleOpenSupport('support-500')}
              title="Help keep ChatOAU free and running"
              className="min-h-[40px] px-3 py-2 rounded-xl bg-[#C89B2B] hover:bg-[#B88D22] text-[#0F2942] text-xs font-bold shadow-xs ring-1 ring-[#0F2942]/10 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <HeartHandshake className="w-3.5 h-3.5" />
              Support
            </button>
            <button
              type="button"
              onClick={handleResetChat}
              className="min-h-[40px] px-3.5 lg:px-4 py-2 rounded-xl bg-[#0F2942] text-white text-xs font-semibold hover:bg-[#193B5E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              New Chat
            </button>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="min-h-[40px] px-2.5 lg:px-3 py-2 rounded-xl border border-[#0F2942]/15 dark:border-slate-700 text-xs font-medium text-[#4B5563] dark:text-slate-300 hover:bg-[#F8F8F6] dark:hover:bg-slate-800 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              title={`Signed in as @${userProfile.username}`}
              aria-label="Sign Out"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Compact Top App Bar (48px) with Menu Icon */}
      <header className="flex md:hidden sticky top-0 z-30 h-12 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-[#0F2942]/10 dark:border-slate-800 px-3 items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="min-h-[40px] min-w-[40px] rounded-xl text-[#0F2942] dark:text-white flex items-center justify-center hover:bg-[#F8F8F6] dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Open menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          <NavLink
            to="/"
            className="inline-flex items-center gap-2 font-display text-base font-bold text-[#0F2942] dark:text-white whitespace-nowrap shrink-0"
          >
            <span className="w-7 h-7 rounded-lg bg-[#0F2942] text-[#C89B2B] flex items-center justify-center font-display font-bold text-[10px] tracking-tight shrink-0">
              OAU
            </span>
            ChatOAU
          </NavLink>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <NotificationCenter
            userUid={userProfile.uid}
            displayName={userProfile.preferredCallName || userProfile.firstName || 'Student'}
            birthday={userProfile.birthday}
            isAdmin={isAdminUser}
            adminExpiryCounts={adminExpiryCounts}
            onNavigatePath={(path) => navigate(path)}
            onOpenMapRoute={handleOpenMapRoute}
            compact
          />
          <button
            type="button"
            onClick={() => handleOpenSupport('support-500')}
            aria-label="Support ChatOAU"
            className="min-h-[32px] px-2.5 py-1 rounded-lg bg-[#C89B2B] hover:bg-[#B88D22] text-[#0F2942] text-[11px] font-bold shadow-xs inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <HeartHandshake className="w-3.5 h-3.5" />
            Support
          </button>
          {currentNav.id === 'chat' ? (
            <button
              type="button"
              onClick={handleResetChat}
              className="min-h-[36px] px-2 text-xs font-semibold text-[#0F2942] dark:text-amber-400 whitespace-nowrap shrink-0 cursor-pointer"
            >
              New Chat
            </button>
          ) : (
            <NavLink
              to="/"
              className="min-h-[36px] px-2 inline-flex items-center text-xs font-semibold text-[#0F2942] dark:text-amber-400 whitespace-nowrap shrink-0"
            >
              Ask AI
            </NavLink>
          )}
        </div>
      </header>

      {/* Admin-only Expired / Ending Soon Deal Alert Banner */}
      {isAdminUser && adminExpiryTotal > 0 && !expiryDismissedToday && location.pathname !== '/directory' && (
        <div
          className={`border-b px-3 sm:px-6 py-2.5 ${
            adminExpiryCounts.expired > 0
              ? 'bg-red-50 dark:bg-red-950/35 border-red-200 dark:border-red-900/70 text-red-950 dark:text-red-100'
              : 'bg-amber-50 dark:bg-amber-950/35 border-amber-200 dark:border-amber-900/70 text-amber-950 dark:text-amber-100'
          }`}
          role="status"
        >
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-start sm:items-center gap-2 min-w-0">
              <AlertTriangle
                className={`w-4 h-4 shrink-0 mt-0.5 sm:mt-0 ${
                  adminExpiryCounts.expired > 0
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-amber-600 dark:text-amber-400'
                }`}
              />
              <p className="text-xs leading-snug">
                <strong>
                  {adminExpiryCounts.expired > 0
                    ? `${adminExpiryCounts.expired} business ${adminExpiryCounts.expired === 1 ? 'deal' : 'deals'} expired`
                    : `${adminExpiryCounts.expiring} business ${adminExpiryCounts.expiring === 1 ? 'deal' : 'deals'} ending soon`}
                  {adminExpiryCounts.expired > 0 && adminExpiryCounts.expiring > 0
                    ? ` · ${adminExpiryCounts.expiring} ending soon`
                    : ''}
                  :
                </strong>{' '}
                {adminExpiryCounts.names.join(', ')}
                {adminExpiryTotal > adminExpiryCounts.names.length ? ` +${adminExpiryTotal - adminExpiryCounts.names.length} more` : ''}.{' '}
                <span className="opacity-85">
                  {adminExpiryCounts.expired > 0
                    ? 'Already hidden from students — remind to renew or cancel.'
                    : 'Remind them before their paid period ends.'}
                </span>
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => navigate('/directory?panel=expiring')}
                className={`min-h-[30px] px-3 rounded-lg text-xs font-semibold text-white cursor-pointer ${
                  adminExpiryCounts.expired > 0
                    ? 'bg-red-600 hover:bg-red-700'
                    : 'bg-amber-600 hover:bg-amber-700'
                }`}
              >
                Review Deals
              </button>
              <button
                type="button"
                onClick={handleDismissExpiryAlert}
                aria-label="Dismiss deal expiry alert for today"
                className="min-h-[30px] px-2 rounded-lg text-xs font-medium opacity-75 hover:opacity-100 inline-flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                Later
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6 pb-20 md:pb-8">
        <Routes>
          <Route
            path="/"
            element={
              <ChatAssistantView
                messages={messages}
                sessions={sessions}
                activeSessionId={activeSession?.id ?? ''}
                userProfile={userProfile}
                onSignOut={() => void handleSignOut()}
                onSelectSession={handleSelectSession}
                onArchiveSession={handleArchiveSession}
                onUnarchiveSession={handleUnarchiveSession}
                onDeleteSession={handleDeleteSession}
                isLoading={isLoading}
                isLoadingMessages={loadingMessagesChatId === activeSession?.id}
                attachedContext={attachedContext}
                onClearContext={() => setAttachedContext(null)}
                onAttachContext={(ctx) => setAttachedContext(ctx)}
                onSendMessage={(text) => void sendMessage(text)}
                onEditMessage={(messageId, newText) => void handleEditMessage(messageId, newText)}
                onResetChat={handleResetChat}
                onOpenMapRoute={handleOpenMapRoute}
                onNavigateSection={handleNavigateSection}
                gpsCoords={gps.coords}
                gpsStatus={gps.status}
                gpsNearest={gps.nearest}
                gpsError={gps.errorMessage}
                onRequestGps={gps.requestLocation}
                onClearGps={gps.clearLocation}
                onOpenSupport={handleOpenSupport}
                activePartners={activePartners}
                onUpdateBirthday={handleUpdateBirthday}
                themeMode={themeMode}
                onSetThemeMode={setThemeMode}
              />
            }
          />
          <Route
            path="/map"
            element={
              <CampusMapView
                initialRouteRequest={mapRouteRequest}
                onConsumeRouteRequest={handleConsumeRouteRequest}
                onAskChat={handleAskChatFromSection}
                gpsCoords={gps.coords}
                gpsStatus={gps.status}
                gpsNearest={gps.nearest}
                gpsError={gps.errorMessage}
                onRequestGps={gps.requestLocation}
                activePartners={activePartners}
              />
            }
          />
          <Route
            path="/fresher"
            element={
              <FreshersGuideView
                onAskChat={handleAskChatFromSection}
                onOpenMapRoute={handleOpenMapRoute}
              />
            }
          />
          <Route
            path="/directory"
            element={
              <DirectoryView
                userProfile={userProfile}
                onAskChat={handleAskChatFromSection}
                onOpenMapRoute={handleOpenMapRoute}
                onOpenSupport={handleOpenSupport}
                onPartnerListingsChanged={refreshActivePartners}
              />
            }
          />
          <Route
            path="/academics"
            element={
              <AcademicsView
                userUid={userProfile.uid}
                onAskChat={handleAskChatFromSection}
                onOpenMapRoute={handleOpenMapRoute}
              />
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>

      {/* Mobile Fixed Bottom Tab Bar (56px) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-[#0F2942]/10 dark:border-slate-800 pb-safe"
      >
        <div className="grid grid-cols-5 h-14 items-center">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.id}
              to={item.path}
              end={item.path === '/'}
              className={({ isActive }) =>
                `min-h-[44px] h-full flex flex-col items-center justify-center transition-colors ${
                  isActive
                    ? 'text-[#0F2942] dark:text-amber-400 font-semibold'
                    : 'text-[#6B7280] dark:text-slate-400'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span className="relative inline-flex">
                    {renderMobileIcon(item.id, isActive)}
                    {item.id === 'directory' && isAdminUser && adminExpiryTotal > 0 && (
                      <span
                        className={`absolute -top-1.5 -right-2 min-w-[16px] h-[16px] px-1 rounded-full text-[9px] font-bold flex items-center justify-center text-white tabular-nums ${
                          adminExpiryCounts.expired > 0 ? 'bg-red-600' : 'bg-amber-600'
                        }`}
                      >
                        {adminExpiryTotal}
                      </span>
                    )}
                  </span>
                  <span className="text-[10px] tracking-tight mt-0.5 whitespace-nowrap">
                    {item.mobileLabel}
                  </span>
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>
      <MobileSideMenu
        isOpen={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        userProfile={userProfile}
        sessions={sessions}
        activeSessionId={activeSession?.id ?? ''}
        onSelectSession={handleSelectSession}
        onResetChat={handleResetChat}
        onArchiveSession={handleArchiveSession}
        onUnarchiveSession={handleUnarchiveSession}
        onDeleteSession={handleDeleteSession}
        onNavigateSection={handleNavigateSection}
        onOpenSupport={handleOpenSupport}
        onSignOut={() => void handleSignOut()}
        themeMode={themeMode}
        onSetThemeMode={setThemeMode}
      />
      <OfflineIndicator />
      <SupportAndEarningsModal
        isOpen={earningsModalOpen}
        initialTierId={earningsTierId}
        verifiedReceipt={verifiedReceipt}
        userUid={userProfile.uid}
        userName={[userProfile.firstName, userProfile.lastName].filter(Boolean).join(' ')}
        userEmail={userProfile.email}
        onClose={() => setEarningsModalOpen(false)}
      />
    </div>
  );
}
