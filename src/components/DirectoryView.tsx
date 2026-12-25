import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  ImagePlus,
  Mail,
  MapPin,
  Maximize2,
  MessageCircle,
  MessageSquare,
  Phone,
  RefreshCw,
  Search,
  ShieldCheck,
  Star,
  Store,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { CAMPUS_LOCATIONS, DIRECTORY_ENTRIES, type DirectoryEntry } from '../data/oauCampusData';
import {
  approveAndPublishPartnerRequest,
  buildPartnerWhatsAppUrl,
  compressImageToCoverDataUrl,
  deletePartnerListing,
  deletePartnerRequest,
  getPartnerExpiryState,
  isPartnerAdmin,
  isPartnerListingExpired,
  loadAllPartnerRequests,
  loadPartnerListings,
  normalizePartnerPhone,
  rejectPartnerRequest,
  renewPartnerListing,
  sortPartnerListings,
  togglePartnerListingActive,
  updatePartnerListingCoverImage,
  updatePartnerListingTier,
  type PartnerListingRecord,
  type PartnerPresenceType,
  type PartnerRequestRecord,
  type PartnerTier,
} from '../services/partnerStorage';
import type { AttachedContext, MapNavigationRequest, UserProfile } from '../types';
import AdminGrowthPanel from './AdminGrowthPanel';
import OauUpdatesCard from './OauUpdatesCard';

interface DirectoryViewProps {
  userProfile: UserProfile;
  onAskChat: (context: AttachedContext, prompt?: string) => void;
  onOpenMapRoute: (req: MapNavigationRequest) => void;
  onOpenSupport: (tierId?: string) => void;
  onPartnerListingsChanged?: () => void;
}

const CATEGORIES: Array<
  | 'All'
  | 'Partners'
  | DirectoryEntry['category']
  | 'Online Store & Vendors'
  | 'Tech, Dev & Digital Services'
  | 'Academic & Printing'
> = [
  'All',
  'Partners',
  'Restaurants & Food',
  'Snacks, Shawarma & Suya',
  'Hangout & Events',
  'Fashion & Campus Shops',
  'Online Store & Vendors',
  'Tech, Dev & Digital Services',
  'Hostel',
  'Dining & Services',
  'Student Support',
  'Faculty',
  'Administration',
  'Health & Safety',
  'Academic & Printing',
];

const COMMERCIAL_CATEGORIES = new Set<string>([
  'Partners',
  'Restaurants & Food',
  'Snacks, Shawarma & Suya',
  'Fashion & Campus Shops',
  'Online Store & Vendors',
  'Tech, Dev & Digital Services',
  'Academic & Printing',
]);

function getLandmarkName(id?: string): string | null {
  if (!id) return null;
  return CAMPUS_LOCATIONS.find((l) => l.id === id)?.shortName ?? null;
}

function getPresenceLabel(presenceType?: PartnerPresenceType): string {
  if (presenceType === 'online') return 'Online Only';
  if (presenceType === 'both') return 'Physical Shop & Online';
  return 'Physical Shop';
}

function safeExternalUrl(url?: string): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  return /^https?:\/\/.+/i.test(trimmed) ? trimmed : null;
}

function formatReadableDate(value?: string | null): string | null {
  if (!value) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString('en-NG', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function hasSavedCoords(item: { latitude?: number; longitude?: number }): boolean {
  return (
    typeof item.latitude === 'number' &&
    Number.isFinite(item.latitude) &&
    typeof item.longitude === 'number' &&
    Number.isFinite(item.longitude)
  );
}

function buildBusinessMapRequest(item: {
  id: string;
  name: string;
  category: string;
  zone: string;
  presenceType?: PartnerPresenceType;
  formattedAddress?: string;
  latitude?: number;
  longitude?: number;
  googlePlaceId?: string;
  whatsappPhone?: string;
  websiteUrl?: string;
  campusLocationId?: string;
  isPartner?: boolean;
}): MapNavigationRequest | null {
  if (item.presenceType === 'online') return null;

  const address = (item.formattedAddress || item.zone || '').trim();
  const coordsOk = hasSavedCoords(item);
  const websiteUrl = safeExternalUrl(item.websiteUrl) ?? undefined;

  if (coordsOk || address) {
    return {
      customPin: {
        id: item.id,
        title: item.name,
        subtitle: item.category,
        address: address || item.zone,
        ...(coordsOk ? { coords: { lat: item.latitude!, lng: item.longitude! } } : { lookupQuery: address }),
        ...(item.googlePlaceId ? { googlePlaceId: item.googlePlaceId } : {}),
        ...(item.whatsappPhone ? { whatsappPhone: item.whatsappPhone } : {}),
        ...(websiteUrl ? { websiteUrl } : {}),
        isPartner: item.isPartner ?? true,
      },
    };
  }

  if (item.campusLocationId) {
    return { toId: item.campusLocationId };
  }

  return null;
}

export default function DirectoryView({
  userProfile,
  onAskChat,
  onOpenMapRoute,
  onOpenSupport,
  onPartnerListingsChanged,
}: DirectoryViewProps) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>('All');
  const [partnerListings, setPartnerListings] = useState<PartnerListingRecord[]>([]);
  const [adminRequests, setAdminRequests] = useState<PartnerRequestRecord[]>([]);
  const [showAdminPanel, setShowAdminPanel] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [adminError, setAdminError] = useState<string | null>(null);
  const [adminNotice, setAdminNotice] = useState<string | null>(null);
  const [confirmDeleteListingId, setConfirmDeleteListingId] = useState<string | null>(null);
  const [selectedDurationByReq, setSelectedDurationByReq] = useState<Record<string, number>>({});
  const [selectedRenewByListing, setSelectedRenewByListing] = useState<Record<string, number>>({});
  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(null);
  const [selectedListingId, setSelectedListingId] = useState<string | null>(null);
  const [statsRefreshSignal, setStatsRefreshSignal] = useState(0);

  const isAdmin = isPartnerAdmin(userProfile.email);

  const selectedRequest = useMemo(
    () => (selectedRequestId ? adminRequests.find((r) => r.id === selectedRequestId) ?? null : null),
    [adminRequests, selectedRequestId],
  );
  const selectedListing = useMemo(
    () => (selectedListingId ? partnerListings.find((p) => p.id === selectedListingId) ?? null : null),
    [partnerListings, selectedListingId],
  );

  const DURATION_OPTIONS = [
    { days: 30, label: '1 month (30d)' },
    { days: 60, label: '2 months (60d)' },
    { days: 90, label: '3 months (90d)' },
    { days: 180, label: '6 months (180d)' },
  ] as const;

  const getReqDuration = (reqId: string) => selectedDurationByReq[reqId] ?? 30;
  const getRenewDuration = (listingId: string) => selectedRenewByListing[listingId] ?? 30;

  const onPartnerListingsChangedRef = useRef(onPartnerListingsChanged);
  useEffect(() => {
    onPartnerListingsChangedRef.current = onPartnerListingsChanged;
  }, [onPartnerListingsChanged]);

  const refreshListings = useCallback(async (notifyParent = true) => {
    try {
      const list = await loadPartnerListings(isAdmin);
      setPartnerListings(list);
      if (isAdmin) {
        const reqs = await loadAllPartnerRequests();
        setAdminRequests(reqs);
        setStatsRefreshSignal((n) => n + 1);
      }
      if (notifyParent) {
        onPartnerListingsChangedRef.current?.();
      }
    } catch {
      // Keep UI responsive even if Firestore read fails momentarily
    }
  }, [isAdmin]);

  useEffect(() => {
    void refreshListings(false);
  }, [refreshListings]);

  const entries = useMemo(() => {
    if (category === 'Partners') return [];
    const q = search.trim().toLowerCase();
    return DIRECTORY_ENTRIES.filter((entry) => {
      const catOk = category === 'All' || entry.category === category;
      const qOk =
        !q ||
        entry.name.toLowerCase().includes(q) ||
        entry.summary.toLowerCase().includes(q) ||
        entry.zone.toLowerCase().includes(q) ||
        entry.contactInfo.toLowerCase().includes(q);
      return catOk && qOk;
    });
  }, [search, category]);

  const visiblePartnerListings = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = partnerListings.filter((item) => {
      if (!item.active || isPartnerListingExpired(item)) return false;
      const catOk =
        category === 'All' ||
        category === 'Partners' ||
        item.category === category ||
        (category === 'Snacks, Shawarma & Suya' && item.category === 'Cakes & Small Chops') ||
        (category === 'Fashion & Campus Shops' &&
          (item.category === 'Fashion & Clothing' || item.category === 'Beauty & Salon'));
      const qOk =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q) ||
        item.zone.toLowerCase().includes(q) ||
        item.contactInfo.toLowerCase().includes(q) ||
        (item.websiteUrl?.toLowerCase().includes(q) ?? false);
      return catOk && qOk;
    });
    return sortPartnerListings(filtered);
  }, [partnerListings, search, category]);

  const activePartnerCount = useMemo(
    () => partnerListings.filter((item) => item.active && !isPartnerListingExpired(item)).length,
    [partnerListings],
  );
  const pendingCount = adminRequests.filter((r) => r.status === 'pending').length;
  const expiringOrExpiredCount = adminRequests.length >= 0
    ? partnerListings.filter((p) => {
        const st = getPartnerExpiryState(p.expiresAtDate).status;
        return st === 'expiring' || st === 'expired';
      }).length
    : 0;

  const handleApprove = async (req: PartnerRequestRecord, tier: PartnerTier, durationDays = 30) => {
    setBusyId(req.id);
    setAdminError(null);
    try {
      await approveAndPublishPartnerRequest(req, userProfile.uid, { tier, durationDays });
      await refreshListings();
    } catch {
      setAdminError('Could not publish this partner listing. Please try again.');
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (reqId: string) => {
    setBusyId(reqId);
    setAdminError(null);
    try {
      await rejectPartnerRequest(reqId);
      await refreshListings();
    } catch {
      setAdminError('Could not update request status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteRequest = async (reqId: string) => {
    setBusyId(reqId);
    setAdminError(null);
    try {
      await deletePartnerRequest(reqId);
      if (selectedRequestId === reqId) setSelectedRequestId(null);
      await refreshListings();
    } catch {
      setAdminError('Could not remove request.');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleActive = async (listing: PartnerListingRecord) => {
    setBusyId(listing.id);
    setAdminError(null);
    try {
      await togglePartnerListingActive(listing.id, !listing.active);
      await refreshListings();
    } catch {
      setAdminError('Could not update listing visibility.');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleTier = async (listing: PartnerListingRecord) => {
    setBusyId(listing.id);
    setAdminError(null);
    try {
      await updatePartnerListingTier(listing.id, listing.tier === 'featured' ? 'standard' : 'featured');
      await refreshListings();
    } catch {
      setAdminError('Could not update listing plan.');
    } finally {
      setBusyId(null);
    }
  };

  const handleUpdateListingCover = async (listing: PartnerListingRecord, file: File) => {
    setBusyId(listing.id);
    setAdminError(null);
    setAdminNotice(null);
    try {
      const compressed = await compressImageToCoverDataUrl(file);
      await updatePartnerListingCoverImage(listing.id, compressed);
      await refreshListings();
      setAdminNotice(`Updated cover photo for "${listing.name}".`);
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : 'Could not update listing photo.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRenew = async (listing: PartnerListingRecord, days = 30) => {
    setBusyId(listing.id);
    setAdminError(null);
    try {
      await renewPartnerListing(listing.id, listing.expiresAtDate, days);
      await refreshListings();
    } catch {
      setAdminError('Could not renew listing expiry date.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteListing = async (listingId: string, listingName?: string) => {
    setBusyId(listingId);
    setAdminError(null);
    setAdminNotice(null);
    try {
      await deletePartnerListing(listingId);
      setConfirmDeleteListingId(null);
      if (selectedListingId === listingId) setSelectedListingId(null);
      await refreshListings();
      setAdminNotice(
        listingName
          ? `"${listingName}" has been deleted from the Directory.`
          : 'Published business deleted from the Directory.',
      );
    } catch {
      setAdminError('Could not delete this listing. Please make sure you are signed in with the admin account and try again.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Search */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#0F2942]/10 dark:border-slate-800 p-4 sm:p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-bold text-[#0F2942] dark:text-white">
              OAU Campus Directory
            </h1>
            <p className="text-sm text-[#6B7280] dark:text-slate-400 mt-1">
              Sponsored campus &amp; online businesses (food, fashion, bonnets, developers, digital services, hostels &amp; more) plus official OAU offices and landmarks.
            </p>
          </div>
          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search food, bonnets, developer, DSA, Library..."
              className="w-full min-h-[44px] rounded-xl border border-[#0F2942]/15 dark:border-slate-700 bg-[#F8F8F6] dark:bg-slate-800 pl-10 pr-9 py-2 text-sm text-[#111827] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0F2942]/25"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 min-w-[32px] min-h-[32px] flex items-center justify-center text-[#6B7280] hover:text-[#111827] cursor-pointer"
                aria-label="Clear directory search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 ${
                category === cat
                  ? 'bg-[#0F2942] text-white dark:bg-amber-400 dark:text-slate-950'
                  : cat === 'Partners'
                    ? 'bg-amber-50 dark:bg-amber-950/30 text-[#926B09] dark:text-amber-300 border border-[#C89B2B]/35 hover:bg-amber-100/70'
                    : 'bg-[#F8F8F6] dark:bg-slate-800 text-[#4B5563] dark:text-slate-300 hover:bg-[#EFECE6] dark:hover:bg-slate-700'
              }`}
            >
              {cat === 'Partners' && <Store className="w-3.5 h-3.5" />}
              {cat === 'Partners'
                ? activePartnerCount > 0
                  ? `Campus Partners (${activePartnerCount})`
                  : 'Campus Partners'
                : cat}
            </button>
          ))}
        </div>
      </div>

      {/* Free OAU Updates & Alerts Subscribe Card */}
      <OauUpdatesCard
        userProfile={userProfile}
        onSubscriptionChanged={() => {
          if (isAdmin) setStatsRefreshSignal((n) => n + 1);
        }}
      />

      {/* Private Admin Growth Snapshot (Visible only to verified admin email) */}
      {isAdmin && <AdminGrowthPanel refreshSignal={statsRefreshSignal} />}

      {/* Admin Moderation Drawer (Visible only to verified admin email) */}
      {isAdmin && (
        <section className="rounded-2xl bg-amber-50/70 dark:bg-amber-950/20 border border-[#C89B2B]/40 dark:border-amber-800/60 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#B8860B] dark:text-amber-400 shrink-0" />
              <div>
                <p className="text-xs font-bold text-[#0F2942] dark:text-white">
                  Admin · Partner Listing Review &amp; Renewals
                </p>
                <p className="text-[11px] text-[#4B5563] dark:text-slate-300">
                  {pendingCount} pending · {activePartnerCount} live · {partnerListings.length} total
                  {expiringOrExpiredCount > 0 ? ` · ${expiringOrExpiredCount} due for renewal` : ''}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                const next = !showAdminPanel;
                setShowAdminPanel(next);
                if (next) void refreshListings();
              }}
              className="min-h-[38px] px-3.5 rounded-xl bg-[#0F2942] text-white text-xs font-semibold hover:bg-[#193B5E] cursor-pointer"
            >
              {showAdminPanel ? 'Hide Review Panel' : `Manage Partners (${pendingCount})`}
            </button>
          </div>

          {adminError && (
            <p className="text-xs text-red-700 dark:text-red-300">{adminError}</p>
          )}
          {adminNotice && (
            <div className="flex items-center justify-between gap-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-200">
              <span>{adminNotice}</span>
              <button
                type="button"
                onClick={() => setAdminNotice(null)}
                aria-label="Dismiss notice"
                className="text-emerald-700 dark:text-emerald-300 hover:opacity-75 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {showAdminPanel && (
            <div className="space-y-4 pt-2 border-t border-[#C89B2B]/25">
              <div className="rounded-xl bg-white/80 dark:bg-slate-900/70 border border-[#C89B2B]/25 px-3 py-2 text-[11px] text-[#4B5563] dark:text-slate-300 leading-relaxed">
                <strong>Workflow:</strong> Click any request or published listing to open its full details in a larger view. Submitted businesses stay <strong>hidden</strong> until you approve them. Negotiate via <strong>WhatsApp</strong> or <strong>Email</strong>, then pick a duration and click <strong>Publish</strong>.
              </div>
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#0F2942] dark:text-slate-200">
                  Incoming Business Requests
                </p>
                {adminRequests.length === 0 ? (
                  <p className="text-xs text-[#6B7280] dark:text-slate-400">
                    No partner requests submitted yet.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {adminRequests.map((req) => {
                      const reqLandmark =
                        req.presenceType === 'online' ? null : getLandmarkName(req.campusLocationId);
                      const reqUrl = safeExternalUrl(req.websiteUrl);
                      const reqPhone = normalizePartnerPhone(req.whatsappPhone || req.contactInfo);
                      const negotiateText = `Hi ${req.applicantName}, I received your ChatOAU business listing request for ${req.businessName} (${req.tier === 'featured' ? 'Featured Top Spot' : 'Standard Listing'}). Let's discuss pricing and duration (1, 2, 3+ months) to get you live!`;

                      return (
                        <div
                          key={req.id}
                          role="button"
                          tabIndex={0}
                          onClick={() => setSelectedRequestId(req.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setSelectedRequestId(req.id);
                            }
                          }}
                          className="rounded-xl bg-white dark:bg-slate-900 border border-[#0F2942]/12 dark:border-slate-800 hover:border-[#C89B2B]/70 p-4 space-y-2.5 transition-colors cursor-pointer text-left"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0 space-y-1">
                              <p className="text-sm font-bold text-[#0F2942] dark:text-white flex items-center gap-2 flex-wrap">
                                <span>{req.businessName}</span>
                                {req.tier === 'featured' && (
                                  <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-[#926B09] dark:text-amber-400">
                                    <Star className="w-3 h-3 fill-[#C89B2B] text-[#C89B2B]" />
                                    Featured
                                  </span>
                                )}
                              </p>
                              <p className="text-xs text-[#6B7280] dark:text-slate-400">
                                {req.category} · {getPresenceLabel(req.presenceType)} · {req.zone}
                                {reqLandmark ? ` (Map: ${reqLandmark})` : ''}
                              </p>
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wide shrink-0 ${
                                req.status === 'approved'
                                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                                  : req.status === 'rejected'
                                    ? 'bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300'
                                    : 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                              }`}
                            >
                              {req.status}
                            </span>
                          </div>

                          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-xs border-t border-[#0F2942]/8 dark:border-slate-800 pt-2">
                            <div className="flex gap-1.5 min-w-0">
                              <dt className="font-semibold text-[#6B7280] dark:text-slate-400 shrink-0">Applicant:</dt>
                              <dd className="text-[#111827] dark:text-slate-100 truncate">{req.applicantName}</dd>
                            </div>
                            <div className="flex gap-1.5 min-w-0">
                              <dt className="font-semibold text-[#6B7280] dark:text-slate-400 shrink-0">Contact:</dt>
                              <dd className="text-[#111827] dark:text-slate-100 truncate">
                                {req.whatsappPhone || req.applicantEmail}
                              </dd>
                            </div>
                            {reqUrl && (
                              <div className="flex gap-1.5 min-w-0 sm:col-span-2">
                                <dt className="font-semibold text-[#6B7280] dark:text-slate-400 shrink-0">Website:</dt>
                                <dd className="text-[#0F2942] dark:text-amber-300 truncate">{reqUrl}</dd>
                              </div>
                            )}
                          </dl>

                          <div className="space-y-0.5">
                            <p className="text-[11px] font-semibold text-[#6B7280] dark:text-slate-400">
                              Description:
                            </p>
                            <p className="text-xs text-[#374151] dark:text-slate-300 leading-relaxed line-clamp-2">
                              {req.summary}
                            </p>
                          </div>

                          <div
                            className="flex flex-wrap items-center gap-2 pt-1.5 border-t border-[#0F2942]/8 dark:border-slate-800"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() => setSelectedRequestId(req.id)}
                              className="min-h-[34px] px-3 rounded-lg bg-[#0F2942] text-white text-xs font-semibold hover:bg-[#193B5E] inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Maximize2 className="w-3.5 h-3.5" />
                              View Details
                            </button>
                            {reqPhone && (
                              <a
                                href={`https://wa.me/${reqPhone.waDigits}?text=${encodeURIComponent(negotiateText)}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="min-h-[34px] px-3 rounded-lg bg-[#1E605A] text-white text-xs font-semibold hover:bg-[#184E49] inline-flex items-center gap-1"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                                WhatsApp
                              </a>
                            )}
                            {req.applicantEmail && (
                              <a
                                href={`mailto:${req.applicantEmail}?subject=${encodeURIComponent(
                                  `ChatOAU Listing Request — ${req.businessName}`,
                                )}&body=${encodeURIComponent(negotiateText)}`}
                                className="min-h-[34px] px-3 rounded-lg border border-[#0F2942]/15 dark:border-slate-700 text-xs font-semibold text-[#0F2942] dark:text-slate-200 hover:bg-[#F8F8F6] dark:hover:bg-slate-800 inline-flex items-center gap-1"
                              >
                                <Mail className="w-3.5 h-3.5" />
                                Email
                              </a>
                            )}
                            {req.status !== 'approved' && (
                              <button
                                type="button"
                                disabled={busyId === req.id}
                                onClick={() => void handleApprove(req, req.tier, getReqDuration(req.id))}
                                className="min-h-[34px] px-3 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-50 inline-flex items-center gap-1 cursor-pointer"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Publish ({getReqDuration(req.id)}d)
                              </button>
                            )}
                            {req.status === 'pending' && (
                              <button
                                type="button"
                                disabled={busyId === req.id}
                                onClick={() => void handleReject(req.id)}
                                className="min-h-[34px] px-3 rounded-lg border border-red-300 text-red-700 dark:border-red-800 dark:text-red-300 text-xs font-semibold hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-50 inline-flex items-center gap-1 cursor-pointer"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                Decline
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={busyId === req.id}
                              onClick={() => void handleDeleteRequest(req.id)}
                              className="min-h-[34px] px-3 rounded-lg border border-[#0F2942]/15 dark:border-slate-700 text-xs font-medium text-[#6B7280] dark:text-slate-300 hover:bg-[#F8F8F6] dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Delete
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {partnerListings.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-[#C89B2B]/20">
                  <p className="text-xs font-semibold text-[#0F2942] dark:text-slate-200">
                    Published Campus Partners &amp; Renewals
                  </p>
                  <div className="space-y-2">
                    {partnerListings.map((listing) => {
                      const expiry = getPartnerExpiryState(listing.expiresAtDate);
                      return (
                        <div
                          key={listing.id}
                          role="button"
                          tabIndex={0}
                          onClick={() => setSelectedListingId(listing.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setSelectedListingId(listing.id);
                            }
                          }}
                          className="rounded-xl bg-white dark:bg-slate-900 border border-[#0F2942]/10 dark:border-slate-800 hover:border-[#C89B2B]/70 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 cursor-pointer transition-colors"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <p className="text-sm font-bold text-[#0F2942] dark:text-white flex items-center gap-1.5 flex-wrap">
                              <span>{listing.name}</span>
                              {listing.tier === 'featured' && (
                                <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-[#926B09] dark:text-amber-400">
                                  <Star className="w-3 h-3 fill-[#C89B2B] text-[#C89B2B]" />
                                  Featured
                                </span>
                              )}
                            </p>
                            <p className="text-xs text-[#6B7280] dark:text-slate-400">
                              {listing.category} · {getPresenceLabel(listing.presenceType)} · {listing.zone}
                            </p>
                            <div className="flex flex-wrap items-center gap-2 text-[11px]">
                              <span className="text-[#6B7280] dark:text-slate-400">
                                {listing.active && expiry.status !== 'expired'
                                  ? 'Live in Directory'
                                  : expiry.status === 'expired'
                                    ? 'Auto-hidden (expired)'
                                    : 'Paused (hidden)'}
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 font-medium ${
                                  expiry.status === 'expired'
                                    ? 'text-red-600 dark:text-red-400'
                                    : expiry.status === 'expiring'
                                      ? 'text-amber-700 dark:text-amber-300'
                                      : 'text-emerald-700 dark:text-emerald-400'
                                }`}
                              >
                                <CalendarClock className="w-3 h-3" />
                                {expiry.label}
                              </span>
                            </div>
                          </div>
                          <div
                            className="flex flex-wrap items-center gap-1.5 shrink-0"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() => setSelectedListingId(listing.id)}
                              className="min-h-[32px] px-2.5 rounded-lg bg-[#0F2942] text-white text-xs font-semibold hover:bg-[#193B5E] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Maximize2 className="w-3 h-3" />
                              Details
                            </button>
                            <select
                              aria-label={`Renewal duration for ${listing.name}`}
                              value={getRenewDuration(listing.id)}
                              onChange={(e) =>
                                setSelectedRenewByListing((prev) => ({
                                  ...prev,
                                  [listing.id]: Number(e.target.value),
                                }))
                              }
                              className="min-h-[32px] rounded-lg border border-[#0F2942]/20 dark:border-slate-700 bg-[#F8F8F6] dark:bg-slate-800 px-2 text-xs font-medium text-[#0F2942] dark:text-slate-100"
                            >
                              {DURATION_OPTIONS.map((opt) => (
                                <option key={opt.days} value={opt.days}>
                                  +{opt.days}d
                                </option>
                              ))}
                            </select>
                            {(() => {
                              if (expiry.status !== 'expiring' && expiry.status !== 'expired') return null;
                              const listingPhone = normalizePartnerPhone(
                                listing.whatsappPhone || listing.contactInfo,
                              );
                              if (!listingPhone) return null;
                              const reminderText =
                                expiry.status === 'expired'
                                  ? `Hi ${listing.name}, your ChatOAU Campus Partner listing has expired and is currently hidden from students. Would you like to renew for another 1, 2, 3, or 6 months to go back live?`
                                  : `Hi ${listing.name}, quick reminder that your ChatOAU Campus Partner listing is ${expiry.label.toLowerCase()}. Would you like to renew to keep your spot live without interruption?`;
                              return (
                                <a
                                  href={`https://wa.me/${listingPhone.waDigits}?text=${encodeURIComponent(reminderText)}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="min-h-[32px] px-2.5 rounded-lg bg-[#1E605A] text-white text-xs font-semibold hover:bg-[#184E49] inline-flex items-center gap-1"
                                  title="Send WhatsApp renewal reminder"
                                >
                                  <MessageCircle className="w-3.5 h-3.5" />
                                  Remind
                                </a>
                              );
                            })()}
                            <button
                              type="button"
                              disabled={busyId === listing.id}
                              onClick={() => void handleRenew(listing, getRenewDuration(listing.id))}
                              className="min-h-[32px] px-2.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-50 inline-flex items-center gap-1 cursor-pointer"
                              title="Extend expiry and keep listing live"
                            >
                              <RefreshCw className="w-3 h-3" />
                              Renew
                            </button>
                            <button
                              type="button"
                              disabled={busyId === listing.id}
                              onClick={() => void handleToggleActive(listing)}
                              className="min-h-[32px] px-2.5 rounded-lg border border-[#0F2942]/15 dark:border-slate-700 text-xs font-medium text-[#0F2942] dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                            >
                              {listing.active ? (
                                <>
                                  <EyeOff className="w-3.5 h-3.5" />
                                  Pause
                                </>
                              ) : (
                                <>
                                  <Eye className="w-3.5 h-3.5" />
                                  Resume
                                </>
                              )}
                            </button>
                            {confirmDeleteListingId === listing.id ? (
                              <>
                                <button
                                  type="button"
                                  disabled={busyId === listing.id}
                                  onClick={() => void handleDeleteListing(listing.id, listing.name)}
                                  className="min-h-[32px] px-2.5 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700 disabled:opacity-50 inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  disabled={busyId === listing.id}
                                  onClick={() => setConfirmDeleteListingId(null)}
                                  className="min-h-[32px] px-2.5 rounded-lg border border-[#0F2942]/15 dark:border-slate-700 text-xs font-medium text-[#6B7280] dark:text-slate-300 cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                disabled={busyId === listing.id}
                                onClick={() => setConfirmDeleteListingId(listing.id)}
                                className="min-h-[32px] px-2.5 rounded-lg border border-red-200 dark:border-red-900 text-xs font-semibold text-red-600 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-50 inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                Delete
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* Main Content — Paid Campus Partners sit prominently at the TOP */}
      {entries.length === 0 && visiblePartnerListings.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-dashed border-[#C89B2B]/50 dark:border-amber-700/60 p-8 text-center space-y-3">
          <div className="w-10 h-10 rounded-full bg-amber-50 dark:bg-amber-950/40 text-[#B8860B] dark:text-amber-400 mx-auto flex items-center justify-center">
            <Store className="w-5 h-5" />
          </div>
          <p className="font-display text-lg font-semibold text-[#0F2942] dark:text-white">
            {COMMERCIAL_CATEGORIES.has(category)
              ? `No sponsored ${category === 'Partners' ? 'businesses' : category.toLowerCase()} listed yet`
              : 'No matching campus units found'}
          </p>
          <p className="text-sm text-[#6B7280] dark:text-slate-400 max-w-md mx-auto">
            {COMMERCIAL_CATEGORIES.has(category)
              ? 'This prime spot is reserved for paying Campus Partners—physical shops, online stores, developers, and student vendors. Submit your business to appear here with WhatsApp, Call, Website & Map buttons.'
              : 'Try clearing your search filter or ask ChatOAU directly for help finding a spot or office.'}
          </p>
          {COMMERCIAL_CATEGORIES.has(category) && (
            <button
              type="button"
              onClick={() => onOpenSupport('partner')}
              className="min-h-[42px] px-5 py-2 rounded-xl bg-[#0F2942] text-white text-xs font-semibold hover:bg-[#193B5E] cursor-pointer"
            >
              Claim This Business Spot
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Paid Campus Partners ALWAYS appear first so sponsors get top placement */}
          {visiblePartnerListings.length > 0 && (
            <PartnerListingGrid
              partners={visiblePartnerListings}
              onOpenMapRoute={onOpenMapRoute}
            />
          )}

          {entries.length > 0 && (
            <div className="space-y-3 pt-1">
              {visiblePartnerListings.length > 0 && (
                <div className="flex items-center gap-2 px-1">
                  <ShieldCheck className="w-4 h-4 text-[#0F2942] dark:text-slate-300" />
                  <h2 className="font-display text-base font-bold text-[#0F2942] dark:text-white">
                    Official OAU Offices, Facilities &amp; Landmarks
                  </h2>
                </div>
              )}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {entries.map((entry) => (
                  <article
                    key={entry.id}
                    className="rounded-2xl bg-white dark:bg-slate-900 border border-[#0F2942]/10 dark:border-slate-800 p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2">
                      <p className="text-xs text-[#6B7280] dark:text-slate-400">
                        {entry.category} · {entry.zone}
                      </p>
                      <h2 className="font-display text-lg font-bold text-[#0F2942] dark:text-white">
                        {entry.name}
                      </h2>
                      <p className="text-sm text-[#4B5563] dark:text-slate-300 leading-relaxed">
                        {entry.summary}
                      </p>
                      <div className="pt-1 space-y-1 text-xs text-[#6B7280] dark:text-slate-400">
                        <p className="flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-[#B8860B] shrink-0" />
                          {entry.hours}
                        </p>
                        <p className="flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-[#0F2942] dark:text-amber-400 shrink-0" />
                          {entry.contactInfo}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2 pt-3 border-t border-[#0F2942]/10 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => onOpenMapRoute({ toId: entry.locationId })}
                        className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl border border-[#0F2942]/15 dark:border-slate-700 text-xs font-semibold text-[#0F2942] dark:text-slate-100 hover:bg-[#F8F8F6] dark:hover:bg-slate-800 inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        <MapPin className="w-3.5 h-3.5" />
                        Show on Map
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onAskChat(
                            {
                              title: entry.name,
                              detail: `${entry.zone} · ${entry.hours}`,
                              locationId: entry.locationId,
                            },
                            `What services are handled at ${entry.name} and what should I bring when visiting?`,
                          )
                        }
                        className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl bg-[#0F2942] text-white text-xs font-semibold hover:bg-[#193B5E] inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        Ask ChatOAU
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {/* Clearly Separated Campus Partner Listing Option */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-[#0F2942]/12 dark:border-slate-800 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-semibold text-[#B8860B] dark:text-amber-400 flex items-center gap-1.5">
            <Store className="w-3.5 h-3.5" />
            Campus Partner Listing · Separate from Official OAU Offices
          </p>
          <h2 className="font-display text-lg font-bold text-[#0F2942] dark:text-white">
            Promote Your Shop, Online Store, Brand, Tech Service, or Campus Event
          </h2>
          <p className="text-sm text-[#4B5563] dark:text-slate-300">
            Physical shops, online-only vendors (bonnets, fashion, food delivery, cakes), web developers, freelancers &amp; hostels—with one-tap WhatsApp, Call, Website &amp; Map buttons.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onOpenSupport('partner')}
          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#0F2942] text-white text-xs font-semibold hover:bg-[#193B5E] whitespace-nowrap shrink-0 cursor-pointer"
        >
          List Your Business
        </button>
      </section>

      {/* Admin Request Detail Modal */}
      {isAdmin && selectedRequest && (
        <AdminRequestDetailModal
          request={selectedRequest}
          durationDays={getReqDuration(selectedRequest.id)}
          durationOptions={DURATION_OPTIONS}
          busy={busyId === selectedRequest.id}
          onClose={() => setSelectedRequestId(null)}
          onChangeDuration={(days) =>
            setSelectedDurationByReq((prev) => ({
              ...prev,
              [selectedRequest.id]: days,
            }))
          }
          onApprove={(tier, days) => void handleApprove(selectedRequest, tier, days)}
          onReject={() => void handleReject(selectedRequest.id)}
          onDelete={() => void handleDeleteRequest(selectedRequest.id)}
          onCheckOnMap={(req) => {
            setSelectedRequestId(null);
            onOpenMapRoute(req);
          }}
        />
      )}

      {/* Admin Published Listing Detail Modal */}
      {isAdmin && selectedListing && (
        <AdminListingDetailModal
          listing={selectedListing}
          renewDays={getRenewDuration(selectedListing.id)}
          durationOptions={DURATION_OPTIONS}
          busy={busyId === selectedListing.id}
          onClose={() => setSelectedListingId(null)}
          onChangeRenewDays={(days) =>
            setSelectedRenewByListing((prev) => ({
              ...prev,
              [selectedListing.id]: days,
            }))
          }
          onRenew={(days) => void handleRenew(selectedListing, days)}
          onToggleTier={() => void handleToggleTier(selectedListing)}
          onToggleActive={() => void handleToggleActive(selectedListing)}
          onUpdateCover={(file) => void handleUpdateListingCover(selectedListing, file)}
          onDelete={() => void handleDeleteListing(selectedListing.id, selectedListing.name)}
          onCheckOnMap={(req) => {
            setSelectedListingId(null);
            onOpenMapRoute(req);
          }}
        />
      )}
    </div>
  );
}

function DetailFieldRow({
  label,
  value,
  href,
}: {
  label: string;
  value: string;
  href?: string;
}) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-[170px_1fr] gap-1 sm:gap-3 py-2.5 border-b border-[#0F2942]/8 dark:border-slate-800 last:border-b-0">
      <dt className="text-xs font-semibold uppercase tracking-wide text-[#6B7280] dark:text-slate-400">
        {label}
      </dt>
      <dd className="text-sm text-[#111827] dark:text-slate-100 break-words">
        {href ? (
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#0F2942] dark:text-amber-300 underline decoration-[#C89B2B]/60 hover:decoration-[#C89B2B] inline-flex items-center gap-1 break-all"
          >
            {value}
            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
          </a>
        ) : (
          value
        )}
      </dd>
    </div>
  );
}

function AdminRequestDetailModal({
  request,
  durationDays,
  durationOptions,
  busy,
  onClose,
  onChangeDuration,
  onApprove,
  onReject,
  onDelete,
  onCheckOnMap,
}: {
  request: PartnerRequestRecord;
  durationDays: number;
  durationOptions: ReadonlyArray<{ days: number; label: string }>;
  busy: boolean;
  onClose: () => void;
  onChangeDuration: (days: number) => void;
  onApprove: (tier: PartnerTier, days: number) => void;
  onReject: () => void;
  onDelete: () => void;
  onCheckOnMap: (req: MapNavigationRequest) => void;
}) {
  const isOnlineOnly = request.presenceType === 'online';
  const landmarkName = isOnlineOnly ? null : getLandmarkName(request.campusLocationId);
  const coordsSaved = !isOnlineOnly && hasSavedCoords(request);
  const displayAddress = (request.formattedAddress || request.zone || '').trim();
  const mapRequest = buildBusinessMapRequest({
    id: `req-${request.id}`,
    name: request.businessName,
    category: request.category,
    zone: request.zone,
    presenceType: request.presenceType,
    formattedAddress: request.formattedAddress,
    latitude: request.latitude,
    longitude: request.longitude,
    googlePlaceId: request.googlePlaceId,
    whatsappPhone: request.whatsappPhone,
    websiteUrl: request.websiteUrl,
    campusLocationId: request.campusLocationId,
    isPartner: true,
  });
  const websiteUrl = safeExternalUrl(request.websiteUrl);
  const phone = normalizePartnerPhone(request.whatsappPhone || request.contactInfo);
  const submittedDate = request.createdAtLabel || null;
  const negotiateText = `Hi ${request.applicantName}, I received your ChatOAU business listing request for ${request.businessName} (${request.tier === 'featured' ? 'Featured Top Spot' : 'Standard Listing'}). Let's discuss pricing and duration (1, 2, 3+ months) to get you live!`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-request-detail-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-[#0F2942]/15 dark:border-slate-700 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-[#0F2942]/10 dark:border-slate-800 bg-[#F8F8F6] dark:bg-slate-950/60">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-[#B8860B] dark:text-amber-400">
                Business Listing Request
              </span>
              <span
                className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wide ${
                  request.status === 'approved'
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : request.status === 'rejected'
                      ? 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                      : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                }`}
              >
                {request.status}
              </span>
            </div>
            <h2
              id="admin-request-detail-title"
              className="font-display text-xl font-bold text-[#0F2942] dark:text-white break-words"
            >
              {request.businessName}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close request details"
            className="min-w-[38px] min-h-[38px] rounded-xl flex items-center justify-center text-[#6B7280] hover:bg-[#0F2942]/10 dark:hover:bg-slate-800 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto px-5 py-4 space-y-5">
          {request.coverImage && (
            <div className="rounded-xl overflow-hidden border border-[#0F2942]/10 dark:border-slate-700 bg-[#F3F4F6] dark:bg-slate-800">
              <img
                src={request.coverImage}
                alt={`${request.businessName} cover`}
                className="w-full max-h-64 object-contain mx-auto"
              />
            </div>
          )}
          <dl>
            <DetailFieldRow label="Business Name" value={request.businessName} />
            <DetailFieldRow label="Category" value={request.category} />
            <DetailFieldRow
              label="Requested Plan"
              value={request.tier === 'featured' ? 'Featured Top Spot' : 'Standard Listing'}
            />
            <DetailFieldRow label="Business Mode" value={getPresenceLabel(request.presenceType)} />
            <DetailFieldRow label="Applicant Name" value={request.applicantName} />
            <DetailFieldRow
              label="Applicant Email"
              value={request.applicantEmail}
              href={`mailto:${request.applicantEmail}`}
            />
            <DetailFieldRow
              label="WhatsApp / Phone"
              value={request.whatsappPhone || 'Not provided'}
              href={phone ? `https://wa.me/${phone.waDigits}` : undefined}
            />
            <DetailFieldRow
              label={isOnlineOnly ? 'Service Area' : 'Business Address'}
              value={displayAddress || request.zone}
            />
            <DetailFieldRow
              label="Map Pin Status"
              value={
                isOnlineOnly
                  ? 'Disabled (online-only business)'
                  : coordsSaved
                    ? 'Exact coordinates pinned on map'
                    : displayAddress
                      ? 'Will auto-locate on Map from typed address'
                      : landmarkName
                        ? `${landmarkName} (campus landmark)`
                        : 'No location provided'
              }
            />
            {websiteUrl && (
              <DetailFieldRow label="Website / Social" value={websiteUrl} href={websiteUrl} />
            )}
            <DetailFieldRow label="Hours" value={request.hours} />
            <DetailFieldRow
              label={isOnlineOnly ? 'Delivery / Contact Note' : 'Shop Address / Contact'}
              value={request.contactInfo}
            />
            {submittedDate && <DetailFieldRow label="Submitted On" value={submittedDate} />}
          </dl>

          <div className="rounded-xl bg-[#F8F8F6] dark:bg-slate-800/70 border border-[#0F2942]/10 dark:border-slate-700 p-4 space-y-1.5">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[#6B7280] dark:text-slate-400">
              Description
            </h3>
            <p className="text-sm text-[#111827] dark:text-slate-100 leading-relaxed whitespace-pre-wrap break-words">
              {request.summary}
            </p>
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-[#0F2942]/10 dark:border-slate-800 bg-[#F8F8F6] dark:bg-slate-950/60 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {phone && (
              <a
                href={`https://wa.me/${phone.waDigits}?text=${encodeURIComponent(negotiateText)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[38px] px-3.5 rounded-xl bg-[#1E605A] text-white text-xs font-semibold hover:bg-[#184E49] inline-flex items-center gap-1.5"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                WhatsApp
              </a>
            )}
            {request.applicantEmail && (
              <a
                href={`mailto:${request.applicantEmail}?subject=${encodeURIComponent(
                  `ChatOAU Listing Request — ${request.businessName}`,
                )}&body=${encodeURIComponent(negotiateText)}`}
                className="min-h-[38px] px-3.5 rounded-xl border border-[#0F2942]/15 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-[#0F2942] dark:text-slate-200 hover:bg-[#EFECE6] dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
              >
                <Mail className="w-3.5 h-3.5" />
                Email
              </a>
            )}
            {mapRequest && (
              <button
                type="button"
                onClick={() => onCheckOnMap(mapRequest)}
                className="min-h-[38px] px-3.5 rounded-xl border border-[#0F2942]/20 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-[#0F2942] dark:text-slate-100 hover:bg-[#EFECE6] dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <MapPin className="w-3.5 h-3.5 text-[#B8860B] dark:text-amber-400" />
                Check on Map
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {request.status !== 'approved' && (
              <>
                <select
                  aria-label={`Listing duration for ${request.businessName}`}
                  value={durationDays}
                  onChange={(e) => onChangeDuration(Number(e.target.value))}
                  className="min-h-[38px] rounded-xl border border-[#0F2942]/20 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs font-medium text-[#0F2942] dark:text-slate-100"
                >
                  {durationOptions.map((opt) => (
                    <option key={opt.days} value={opt.days}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onApprove(request.tier, durationDays)}
                  className="min-h-[38px] px-3.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Publish {request.tier === 'featured' ? 'Featured' : 'Standard'}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    onApprove(request.tier === 'featured' ? 'standard' : 'featured', durationDays)
                  }
                  className="min-h-[38px] px-3 rounded-xl border border-[#C89B2B]/50 text-[#926B09] dark:text-amber-300 text-xs font-semibold hover:bg-amber-50 dark:hover:bg-amber-950/30 disabled:opacity-50 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Star className="w-3.5 h-3.5" />
                  As {request.tier === 'featured' ? 'Standard' : 'Featured'}
                </button>
              </>
            )}
            {request.status === 'pending' && (
              <button
                type="button"
                disabled={busy}
                onClick={onReject}
                className="min-h-[38px] px-3 rounded-xl border border-red-300 text-red-700 dark:border-red-800 dark:text-red-300 text-xs font-semibold hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-50 inline-flex items-center gap-1 cursor-pointer"
              >
                <XCircle className="w-3.5 h-3.5" />
                Decline
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={onDelete}
              className="min-h-[38px] px-3 rounded-xl border border-[#0F2942]/15 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-[#6B7280] dark:text-slate-300 hover:bg-[#EFECE6] dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function AdminListingDetailModal({
  listing,
  renewDays,
  durationOptions,
  busy,
  onClose,
  onChangeRenewDays,
  onRenew,
  onToggleTier,
  onToggleActive,
  onUpdateCover,
  onDelete,
  onCheckOnMap,
}: {
  listing: PartnerListingRecord;
  renewDays: number;
  durationOptions: ReadonlyArray<{ days: number; label: string }>;
  busy: boolean;
  onClose: () => void;
  onChangeRenewDays: (days: number) => void;
  onRenew: (days: number) => void;
  onToggleTier: () => void;
  onToggleActive: () => void;
  onUpdateCover: (file: File) => void;
  onDelete: () => void;
  onCheckOnMap: (req: MapNavigationRequest) => void;
}) {
  const isOnlineOnly = listing.presenceType === 'online';
  const landmarkName = isOnlineOnly ? null : getLandmarkName(listing.campusLocationId);
  const coordsSaved = !isOnlineOnly && hasSavedCoords(listing);
  const displayAddress = (listing.formattedAddress || listing.zone || '').trim();
  const mapRequest = buildBusinessMapRequest({
    id: listing.id,
    name: listing.name,
    category: listing.category,
    zone: listing.zone,
    presenceType: listing.presenceType,
    formattedAddress: listing.formattedAddress,
    latitude: listing.latitude,
    longitude: listing.longitude,
    googlePlaceId: listing.googlePlaceId,
    whatsappPhone: listing.whatsappPhone,
    websiteUrl: listing.websiteUrl,
    campusLocationId: listing.campusLocationId,
    isPartner: true,
  });
  const websiteUrl = safeExternalUrl(listing.websiteUrl);
  const phone = normalizePartnerPhone(listing.whatsappPhone || listing.contactInfo);
  const expiry = getPartnerExpiryState(listing.expiresAtDate);
  const expiryDate = formatReadableDate(listing.expiresAtDate);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-listing-detail-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-[#0F2942]/15 dark:border-slate-700 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-[#0F2942]/10 dark:border-slate-800 bg-[#F8F8F6] dark:bg-slate-950/60">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-[#B8860B] dark:text-amber-400">
                Published Campus Partner
              </span>
              {listing.tier === 'featured' && (
                <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-[#926B09] dark:text-amber-400">
                  <Star className="w-3 h-3 fill-[#C89B2B] text-[#C89B2B]" />
                  Featured
                </span>
              )}
            </div>
            <h2
              id="admin-listing-detail-title"
              className="font-display text-xl font-bold text-[#0F2942] dark:text-white break-words"
            >
              {listing.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close listing details"
            className="min-w-[38px] min-h-[38px] rounded-xl flex items-center justify-center text-[#6B7280] hover:bg-[#0F2942]/10 dark:hover:bg-slate-800 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto px-5 py-4 space-y-5">
          <div className="space-y-2">
            {listing.coverImage && (
              <div className="rounded-xl overflow-hidden border border-[#0F2942]/10 dark:border-slate-700 bg-[#F3F4F6] dark:bg-slate-800">
                <img
                  src={listing.coverImage}
                  alt={`${listing.name} cover`}
                  className="w-full max-h-64 object-contain mx-auto"
                />
              </div>
            )}
            <label className="min-h-[36px] px-3 rounded-xl border border-[#0F2942]/15 dark:border-slate-700 bg-[#F8F8F6] dark:bg-slate-800 hover:border-[#C89B2B] text-xs font-semibold text-[#0F2942] dark:text-slate-100 inline-flex items-center gap-1.5 cursor-pointer">
              <ImagePlus className="w-3.5 h-3.5 text-[#B8860B]" />
              {listing.coverImage ? 'Change Shop Photo / Flyer' : 'Add Shop Photo / Flyer'}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={busy}
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) onUpdateCover(file);
                }}
              />
            </label>
          </div>
          <dl>
            <DetailFieldRow label="Business Name" value={listing.name} />
            <DetailFieldRow
              label="Visibility"
              value={
                listing.active && expiry.status !== 'expired'
                  ? 'Live in Directory'
                  : expiry.status === 'expired'
                    ? 'Auto-hidden (expired)'
                    : 'Paused (hidden)'
              }
            />
            <DetailFieldRow
              label="Plan Tier"
              value={listing.tier === 'featured' ? 'Featured Top Spot' : 'Standard Listing'}
            />
            <DetailFieldRow
              label="Renewal / Expiry"
              value={expiryDate ? `${expiry.label} (${expiryDate})` : expiry.label}
            />
            <DetailFieldRow label="Category" value={listing.category} />
            <DetailFieldRow label="Business Mode" value={getPresenceLabel(listing.presenceType)} />
            <DetailFieldRow
              label={isOnlineOnly ? 'Service Area' : 'Business Address'}
              value={displayAddress || listing.zone}
            />
            <DetailFieldRow
              label="Map Pin Status"
              value={
                isOnlineOnly
                  ? 'Disabled (online-only business)'
                  : coordsSaved
                    ? 'Exact coordinates pinned on map'
                    : displayAddress
                      ? 'Will auto-locate on Map from typed address'
                      : landmarkName
                        ? `${landmarkName} (campus landmark)`
                        : 'No location provided'
              }
            />
            <DetailFieldRow
              label="WhatsApp / Phone"
              value={listing.whatsappPhone || 'Not provided'}
              href={phone ? `https://wa.me/${phone.waDigits}` : undefined}
            />
            {websiteUrl && (
              <DetailFieldRow label="Website / Social" value={websiteUrl} href={websiteUrl} />
            )}
            <DetailFieldRow label="Hours" value={listing.hours} />
            <DetailFieldRow
              label={isOnlineOnly ? 'Delivery / Contact Note' : 'Shop Address / Contact'}
              value={listing.contactInfo}
            />
          </dl>

          <div className="rounded-xl bg-[#F8F8F6] dark:bg-slate-800/70 border border-[#0F2942]/10 dark:border-slate-700 p-4 space-y-1.5">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[#6B7280] dark:text-slate-400">
              Description
            </h3>
            <p className="text-sm text-[#111827] dark:text-slate-100 leading-relaxed whitespace-pre-wrap break-words">
              {listing.summary}
            </p>
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-[#0F2942]/10 dark:border-slate-800 bg-[#F8F8F6] dark:bg-slate-950/60 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label={`Renewal duration for ${listing.name}`}
              value={renewDays}
              onChange={(e) => onChangeRenewDays(Number(e.target.value))}
              className="min-h-[38px] rounded-xl border border-[#0F2942]/20 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs font-medium text-[#0F2942] dark:text-slate-100"
            >
              {durationOptions.map((opt) => (
                <option key={opt.days} value={opt.days}>
                  +{opt.days}d ({opt.label})
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={busy}
              onClick={() => onRenew(renewDays)}
              className="min-h-[38px] px-3.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Renew
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {mapRequest && (
              <button
                type="button"
                onClick={() => onCheckOnMap(mapRequest)}
                className="min-h-[38px] px-3.5 rounded-xl border border-[#0F2942]/20 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-[#0F2942] dark:text-slate-100 hover:bg-[#EFECE6] dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <MapPin className="w-3.5 h-3.5 text-[#B8860B] dark:text-amber-400" />
                Check on Map
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={onToggleTier}
              className="min-h-[38px] px-3 rounded-xl border border-[#C89B2B]/50 text-xs font-semibold text-[#926B09] dark:text-amber-300 inline-flex items-center gap-1 cursor-pointer"
            >
              <Star className={`w-3.5 h-3.5 ${listing.tier === 'featured' ? 'fill-[#C89B2B]' : ''}`} />
              {listing.tier === 'featured' ? 'Set Standard' : 'Make Featured'}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={onToggleActive}
              className="min-h-[38px] px-3 rounded-xl border border-[#0F2942]/15 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-[#0F2942] dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer"
            >
              {listing.active ? (
                <>
                  <EyeOff className="w-3.5 h-3.5" />
                  Pause
                </>
              ) : (
                <>
                  <Eye className="w-3.5 h-3.5" />
                  Resume
                </>
              )}
            </button>
            {confirmingDelete ? (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={onDelete}
                  className="min-h-[38px] px-3.5 rounded-xl bg-red-600 text-white text-xs font-semibold hover:bg-red-700 disabled:opacity-50 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Confirm Delete
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirmingDelete(false)}
                  className="min-h-[38px] px-3 rounded-xl border border-[#0F2942]/15 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-[#6B7280] dark:text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmingDelete(true)}
                className="min-h-[38px] px-3 rounded-xl border border-red-200 dark:border-red-900 text-xs font-semibold text-red-600 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-50 inline-flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function PartnerListingGrid({
  partners,
  onOpenMapRoute,
}: {
  partners: PartnerListingRecord[];
  onOpenMapRoute: (req: MapNavigationRequest) => void;
}) {
  const [previewPartner, setPreviewPartner] = useState<PartnerListingRecord | null>(null);

  return (
    <div className="space-y-3 pt-2">
      <div className="flex items-center gap-2 px-1">
        <Store className="w-4 h-4 text-[#B8860B] dark:text-amber-400" />
        <h2 className="font-display text-base font-bold text-[#0F2942] dark:text-white">
          Verified Campus Partners · Sponsored
        </h2>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {partners.map((partner) => {
          const phone = normalizePartnerPhone(partner.whatsappPhone || partner.contactInfo);
          const isFeatured = partner.tier === 'featured';
          const isOnlineOnly = partner.presenceType === 'online';
          const websiteUrl = safeExternalUrl(partner.websiteUrl);
          const landmarkName = isOnlineOnly ? null : getLandmarkName(partner.campusLocationId);
          const displayLocation = isOnlineOnly
            ? partner.contactInfo
            : partner.formattedAddress || partner.contactInfo;
          const mapRequest = buildBusinessMapRequest({
            id: partner.id,
            name: partner.name,
            category: partner.category,
            zone: partner.zone,
            presenceType: partner.presenceType,
            formattedAddress: partner.formattedAddress,
            latitude: partner.latitude,
            longitude: partner.longitude,
            googlePlaceId: partner.googlePlaceId,
            whatsappPhone: partner.whatsappPhone,
            websiteUrl: partner.websiteUrl,
            campusLocationId: partner.campusLocationId,
            isPartner: true,
          });
          const showMapButton = Boolean(mapRequest);

          return (
            <article
              key={partner.id}
              className={`rounded-2xl overflow-hidden flex flex-col justify-between border ${
                isFeatured
                  ? 'bg-amber-50/40 dark:bg-amber-950/15 border-[#C89B2B]/60 dark:border-amber-600/60 shadow-xs'
                  : 'bg-white dark:bg-slate-900 border-[#C89B2B]/30 dark:border-amber-700/40'
              }`}
            >
              {partner.coverImage && (
                <button
                  type="button"
                  onClick={() => setPreviewPartner(partner)}
                  aria-label={`View full photo for ${partner.name}`}
                  className="relative block w-full aspect-[16/10] bg-[#F3F4F6] dark:bg-slate-800 overflow-hidden cursor-pointer group"
                >
                  <img
                    src={partner.coverImage}
                    alt={`${partner.name} shop photo or flyer`}
                    loading="lazy"
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                  />
                  {isFeatured && (
                    <span className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-md bg-[#0F2942]/90 text-[#FCD34D] text-[10px] font-bold inline-flex items-center gap-1 shadow-xs">
                      <Star className="w-3 h-3 fill-[#C89B2B] text-[#C89B2B]" />
                      Featured
                    </span>
                  )}
                  <span className="absolute bottom-2 right-2 px-2 py-1 rounded-md bg-black/60 text-white text-[10px] font-medium inline-flex items-center gap-1">
                    <Maximize2 className="w-3 h-3" />
                    View
                  </span>
                </button>
              )}

              <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <p className="text-xs font-medium text-[#B8860B] dark:text-amber-400 flex items-center gap-1.5 flex-wrap">
                    {isFeatured && !partner.coverImage && (
                      <span className="inline-flex items-center gap-0.5 font-bold text-[#0F2942] dark:text-amber-300">
                        <Star className="w-3 h-3 fill-[#C89B2B] text-[#C89B2B]" />
                        Featured ·
                      </span>
                    )}
                    <span>
                      Sponsored · {partner.category} ·{' '}
                      {isOnlineOnly ? 'Online Only' : partner.zone}
                    </span>
                  </p>
                  <h3 className="font-display text-lg font-bold text-[#0F2942] dark:text-white">
                    {partner.name}
                  </h3>
                  <p className="text-sm text-[#4B5563] dark:text-slate-300 leading-relaxed whitespace-pre-wrap break-words">
                    {partner.summary}
                  </p>
                  <div className="pt-1 space-y-1 text-xs text-[#6B7280] dark:text-slate-400">
                    <p className="flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-[#B8860B] shrink-0" />
                      {partner.hours}
                    </p>
                    <p className="flex items-center gap-1.5">
                      {isOnlineOnly ? (
                        <Globe className="w-3.5 h-3.5 text-[#0F2942] dark:text-amber-400 shrink-0" />
                      ) : (
                        <MapPin className="w-3.5 h-3.5 text-[#0F2942] dark:text-amber-400 shrink-0" />
                      )}
                      <span>
                        {displayLocation}
                        {!partner.formattedAddress && landmarkName ? ` (Near ${landmarkName})` : ''}
                      </span>
                    </p>
                  </div>
                </div>

                {(phone || websiteUrl || showMapButton) && (
                  <div className="flex flex-wrap gap-2 pt-3 border-t border-[#C89B2B]/20 dark:border-amber-800/30">
                    {phone && (
                      <>
                        <a
                          href={buildPartnerWhatsAppUrl(partner.name, phone.waDigits)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex-1 min-h-[42px] px-3 py-2 rounded-xl bg-[#1E605A] text-white text-xs font-semibold hover:bg-[#184E49] inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          WhatsApp
                        </a>
                        <a
                          href={phone.telHref}
                          className="min-h-[42px] px-3.5 py-2 rounded-xl border border-[#0F2942]/15 dark:border-slate-700 text-xs font-semibold text-[#0F2942] dark:text-slate-100 hover:bg-[#F8F8F6] dark:hover:bg-slate-800 inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                        >
                          <Phone className="w-3.5 h-3.5" />
                          Call
                        </a>
                      </>
                    )}
                    {websiteUrl && (
                      <a
                        href={websiteUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[42px] px-3.5 py-2 rounded-xl border border-[#0F2942]/15 dark:border-slate-700 text-xs font-semibold text-[#0F2942] dark:text-slate-100 hover:bg-[#F8F8F6] dark:hover:bg-slate-800 inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                      >
                        <Globe className="w-3.5 h-3.5" />
                        Website
                      </a>
                    )}
                    {showMapButton && mapRequest && (
                      <button
                        type="button"
                        onClick={() => onOpenMapRoute(mapRequest)}
                        className="min-h-[42px] px-3.5 py-2 rounded-xl border border-[#0F2942]/15 dark:border-slate-700 text-xs font-semibold text-[#0F2942] dark:text-slate-100 hover:bg-[#F8F8F6] dark:hover:bg-slate-800 inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        <MapPin className="w-3.5 h-3.5" />
                        Map
                      </button>
                    )}
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {/* Full Flyer / Shop Photo Lightbox */}
      {previewPartner && previewPartner.coverImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${previewPartner.name} photo preview`}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPreviewPartner(null)}
        >
          <div
            className="w-full max-w-2xl rounded-2xl bg-white dark:bg-slate-900 overflow-hidden shadow-2xl border border-white/10"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-black flex items-center justify-center max-h-[72vh] overflow-hidden">
              <img
                src={previewPartner.coverImage}
                alt={previewPartner.name}
                className="w-full max-h-[72vh] object-contain"
              />
            </div>
            <div className="px-4 py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-display text-sm font-bold text-[#0F2942] dark:text-white truncate">
                  {previewPartner.name}
                </p>
                <p className="text-xs text-[#6B7280] dark:text-slate-400 truncate">
                  {previewPartner.category} · {previewPartner.zone}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewPartner(null)}
                className="min-h-[36px] px-3.5 rounded-xl bg-[#0F2942] text-white text-xs font-semibold hover:bg-[#193B5E] inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
