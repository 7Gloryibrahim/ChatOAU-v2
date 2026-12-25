import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowDown,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  ExternalLink,
  Globe,
  HeartHandshake,
  ImagePlus,
  Mail,
  MessageCircle,
  Pencil,
  ShieldCheck,
  Star,
  Store,
  Trash2,
  X,
} from 'lucide-react';
import BusinessAddressPicker, {
  type ResolvedBusinessLocation,
} from './BusinessAddressPicker';
import {
  BUILDER_EMAIL,
  MAX_EARNINGS_NGN,
  MIN_EARNINGS_NGN,
} from '../data/earningsData';
import {
  compressImageToCoverDataUrl,
  DEFAULT_PARTNER_PRICING,
  formatNgn,
  formatPartnerDuration,
  formatPartnerPaymentMethod,
  formatPartnerPaymentTiming,
  getPartnerPriceNgn,
  loadMyPartnerRequests,
  loadPartnerPricing,
  normalizeWebsiteUrl,
  PARTNER_CATEGORIES,
  PARTNER_DURATION_OPTIONS,
  PARTNER_PAYMENT_METHODS,
  PARTNER_PAYMENT_TIMINGS,
  submitPartnerRequest,
  type PartnerCategory,
  type PartnerDurationDays,
  type PartnerPaymentMethod,
  type PartnerPaymentTiming,
  type PartnerPresenceType,
  type PartnerPricingTable,
  type PartnerRequestRecord,
  type PartnerTier,
} from '../services/partnerStorage';
import { notifyAdminByEmail } from '../services/notifyClient';

interface PayPublicConfig {
  paystackReady: boolean;
  paymentPageUrl: string | null;
  whatsappDigits: string | null;
  bankTransfer?: {
    bankName: string;
    accountNumber: string;
    accountName: string;
  } | null;
  supportEmail: string;
  minAmountNgn: number;
}

export interface VerifiedPaymentReceipt {
  verified: boolean;
  status: string;
  amountNgn: number;
  reference: string;
  paidAt: string | null;
  channel: string | null;
  tierTitle: string;
}

interface SupportAndEarningsModalProps {
  isOpen: boolean;
  initialTierId?: string;
  verifiedReceipt?: VerifiedPaymentReceipt | null;
  userUid?: string;
  userName?: string;
  userEmail?: string;
  onClose: () => void;
}

interface FieldErrors {
  fullName?: string;
  email?: string;
  amount?: string;
  businessName?: string;
  zone?: string;
  hours?: string;
  contactInfo?: string;
  websiteUrl?: string;
  whatsappPhone?: string;
  summary?: string;
}

type ModalTab = 'support' | 'partner';

const SUPPORT_PRESETS = [500, 1000, 2500, 5000] as const;

export default function SupportAndEarningsModal({
  isOpen,
  initialTierId,
  verifiedReceipt,
  userUid = '',
  userName = '',
  userEmail = '',
  onClose,
}: SupportAndEarningsModalProps) {
  const [activeTab, setActiveTab] = useState<ModalTab>('support');
  const [supportAmount, setSupportAmount] = useState<number>(500);
  const [isCustomSupport, setIsCustomSupport] = useState<boolean>(false);
  const [customAmountInput, setCustomAmountInput] = useState<string>('1500');

  const [fullName, setFullName] = useState<string>(userName);
  const [email, setEmail] = useState<string>(userEmail);
  const [editingBuyer, setEditingBuyer] = useState<boolean>(!userName || !userEmail);
  const [note, setNote] = useState<string>('');

  // Structured Partner Inquiry Fields
  const [businessName, setBusinessName] = useState('');
  const [category, setCategory] = useState<PartnerCategory>('Restaurants & Food');
  const [partnerTier, setPartnerTier] = useState<PartnerTier>('standard');
  const [presenceType, setPresenceType] = useState<PartnerPresenceType>('physical');
  const [typedAddress, setTypedAddress] = useState('');
  const [resolvedLocation, setResolvedLocation] = useState<ResolvedBusinessLocation | null>(null);
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [hours, setHours] = useState('Mon–Sat · 8am–8pm');
  const [contactInfo, setContactInfo] = useState('');
  const [whatsappPhone, setWhatsappPhone] = useState('');
  const [summary, setSummary] = useState('');
  const [coverImage, setCoverImage] = useState<string>('');
  const [coverBusy, setCoverBusy] = useState(false);
  const [coverError, setCoverError] = useState<string | null>(null);
  const [requestedDurationDays, setRequestedDurationDays] = useState<PartnerDurationDays>(30);
  const [paymentMethod, setPaymentMethod] = useState<PartnerPaymentMethod>('transfer');
  const [paymentTiming, setPaymentTiming] = useState<PartnerPaymentTiming>('after_approval');
  const [paymentNote, setPaymentNote] = useState<string>('');
  const [partnerPricing, setPartnerPricing] = useState<PartnerPricingTable>(DEFAULT_PARTNER_PRICING);
  const [myRequests, setMyRequests] = useState<PartnerRequestRecord[]>([]);
  const [submittedRequest, setSubmittedRequest] = useState<PartnerRequestRecord | null>(null);

  const [config, setConfig] = useState<PayPublicConfig | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [checkoutUrl, setCheckoutUrl] = useState<string | null>(null);
  const [checkoutAmount, setCheckoutAmount] = useState<number | null>(null);
  const [copiedAccount, setCopiedAccount] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (initialTierId === 'vendor-spotlight-5000' || initialTierId === 'partner') {
      setActiveTab('partner');
    } else {
      setActiveTab('support');
    }
  }, [initialTierId, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    setFullName((prev) => prev || userName);
    setEmail((prev) => prev || userEmail);
    setEditingBuyer(!userName || !userEmail);
    setFieldErrors({});
    setServerError(null);
    setCheckoutUrl(null);
    setSubmittedRequest(null);

    let active = true;
    fetch('/api/pay')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: PayPublicConfig | null) => {
        if (active && data) {
          setConfig(data);
        }
      })
      .catch(() => {
        // Fallback options stay active
      });

    loadPartnerPricing()
      .then((table) => {
        if (active) setPartnerPricing(table);
      })
      .catch(() => {
        // Keep starter defaults
      });

    if (userUid) {
      loadMyPartnerRequests(userUid)
        .then((list) => {
          if (active) setMyRequests(list);
        })
        .catch(() => {
          // Ignore silent fetch error
        });
    }

    return () => {
      active = false;
    };
  }, [isOpen, userUid, userName, userEmail]);

  if (!isOpen) return null;

  const parsedCustom = Number(customAmountInput);
  const effectiveSupportAmount = isCustomSupport ? parsedCustom : supportAmount;
  const safeDisplayAmount =
    Number.isFinite(effectiveSupportAmount) && effectiveSupportAmount >= MIN_EARNINGS_NGN
      ? effectiveSupportAmount
      : MIN_EARNINGS_NGN;

  const effectiveTierId =
    !isCustomSupport && supportAmount === 500 ? 'support-500' : 'custom';

  const selectedPartnerFeeNgn = getPartnerPriceNgn(
    partnerPricing,
    partnerTier,
    requestedDurationDays,
  );
  const standardWeekNgn = getPartnerPriceNgn(partnerPricing, 'standard', 7);
  const standardMonthNgn = getPartnerPriceNgn(partnerPricing, 'standard', 30);
  const featuredWeekNgn = getPartnerPriceNgn(partnerPricing, 'featured', 7);
  const featuredMonthNgn = getPartnerPriceNgn(partnerPricing, 'featured', 30);

  const validateSupportForm = (): boolean => {
    const errors: FieldErrors = {};
    if (fullName.trim().length < 2) {
      errors.fullName = 'Please enter your name.';
      setEditingBuyer(true);
    }
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmedEmail)) {
      errors.email = 'Please enter a valid email address.';
      setEditingBuyer(true);
    }
    if (isCustomSupport) {
      if (
        !customAmountInput.trim() ||
        !Number.isFinite(parsedCustom) ||
        !Number.isInteger(parsedCustom) ||
        parsedCustom < MIN_EARNINGS_NGN ||
        parsedCustom > MAX_EARNINGS_NGN
      ) {
        errors.amount = `Enter an amount between ₦${MIN_EARNINGS_NGN.toLocaleString()} and ₦${MAX_EARNINGS_NGN.toLocaleString()}.`;
      }
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const resolvePartnerLocation = () => {
    if (presenceType === 'online') {
      return {
        zone: 'Online / Campus Delivery',
        formattedAddress: undefined,
        latitude: undefined,
        longitude: undefined,
        googlePlaceId: undefined,
      };
    }
    const displayAddr = (resolvedLocation?.formattedAddress || typedAddress).trim();
    // Derive a clean short zone/area label (max 60 chars) for card headers
    const shortZone = displayAddr
      .replace(/,?\s*Nigeria$/i, '')
      .replace(/,?\s*Osun State$/i, '')
      .trim()
      .slice(0, 60);
    return {
      zone: shortZone || typedAddress.trim().slice(0, 60),
      formattedAddress: displayAddr.slice(0, 200) || undefined,
      latitude: resolvedLocation?.latitude,
      longitude: resolvedLocation?.longitude,
      googlePlaceId: resolvedLocation?.googlePlaceId,
    };
  };

  const validatePartnerForm = (): boolean => {
    const errors: FieldErrors = {};
    if (fullName.trim().length < 2) {
      errors.fullName = 'Please enter your name.';
      setEditingBuyer(true);
    }
    if (businessName.trim().length < 2) {
      errors.businessName = 'Business name is required.';
    }
    if (presenceType !== 'online' && typedAddress.trim().length < 3) {
      errors.zone = 'Enter your business street, house number, shop, or area.';
    }
    if (hours.trim().length < 2) {
      errors.hours = 'Enter opening or response hours.';
    }

    const trimmedWebsite = websiteUrl.trim();
    const normalizedUrl = trimmedWebsite ? normalizeWebsiteUrl(trimmedWebsite) : null;
    if (trimmedWebsite && !normalizedUrl) {
      errors.websiteUrl = 'Enter a valid link (e.g., instagram.com/yourshop or https://yourwebsite.com).';
    }

    if (presenceType === 'online' && !whatsappPhone.trim() && !normalizedUrl) {
      errors.whatsappPhone = 'Online businesses need a WhatsApp/Phone number or a website link.';
    }

    if (presenceType !== 'online' && !whatsappPhone.trim() && typedAddress.trim().length < 4 && contactInfo.trim().length < 4) {
      errors.contactInfo = 'Enter a WhatsApp/Phone number or shop address note.';
    }

    if (summary.trim().length < 5) {
      errors.summary = 'Write a description of your business (at least 5 characters).';
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setServerError(null);
    setCheckoutUrl(null);

    if (activeTab === 'partner') {
      if (!validatePartnerForm()) return;
      if (!userUid) {
        setServerError('Please sign in first to submit a listing request.');
        return;
      }

      const resolvedLoc = resolvePartnerLocation();
      const normalizedUrl = websiteUrl.trim() ? normalizeWebsiteUrl(websiteUrl.trim()) ?? undefined : undefined;
      const computedContactInfo =
        contactInfo.trim() ||
        (presenceType === 'online'
          ? normalizedUrl
            ? `Online · ${normalizedUrl.replace(/^https?:\/\//i, '').slice(0, 60)}`
            : `Online · WhatsApp ${whatsappPhone.trim()}`
          : resolvedLoc.formattedAddress || typedAddress.trim() || resolvedLoc.zone);

      setSubmitting(true);
      try {
        const created = await submitPartnerRequest({
          uid: userUid,
          applicantName: fullName.trim() || userName || 'Student Partner',
          applicantEmail: email.trim() || userEmail,
          businessName,
          category,
          zone: resolvedLoc.zone,
          hours,
          contactInfo: computedContactInfo.slice(0, 120),
          summary,
          tier: partnerTier,
          presenceType,
          websiteUrl: normalizedUrl,
          whatsappPhone: whatsappPhone.trim() || undefined,
          formattedAddress: resolvedLoc.formattedAddress,
          latitude: resolvedLoc.latitude,
          longitude: resolvedLoc.longitude,
          googlePlaceId: resolvedLoc.googlePlaceId,
          coverImage: coverImage || undefined,
          requestedDurationDays,
          paymentMethod,
          paymentTiming,
          paymentNote: paymentNote.trim() || undefined,
          quotedAmountNgn: selectedPartnerFeeNgn,
        });
        setSubmittedRequest(created);
        setMyRequests((prev) => [created, ...prev]);
        void notifyAdminByEmail({
          kind: 'new_partner_request',
          subject: `New Partner Request: ${created.businessName}`,
          summary: `${created.applicantName} (${created.applicantEmail}) requested a ${created.tier === 'featured' ? 'Featured Top Spot' : 'Standard Listing'} for ${formatPartnerDuration(created.requestedDurationDays)}${typeof created.quotedAmountNgn === 'number' ? ` (${formatNgn(created.quotedAmountNgn)})` : ''}.\nPayment: ${formatPartnerPaymentMethod(created.paymentMethod)} · ${formatPartnerPaymentTiming(created.paymentTiming)}${created.paymentNote ? `\nNote: ${created.paymentNote}` : ''}\nCategory: ${created.category}\nArea: ${created.zone}`,
        });
        setBusinessName('');
        setTypedAddress('');
        setResolvedLocation(null);
        setWebsiteUrl('');
        setContactInfo('');
        setWhatsappPhone('');
        setPartnerTier('standard');
        setSummary('');
        setCoverImage('');
        setCoverError(null);
        setRequestedDurationDays(30);
        setPaymentMethod('transfer');
        setPaymentTiming('after_approval');
        setPaymentNote('');
      } catch (err: unknown) {
        setServerError(
          err instanceof Error
            ? 'Could not save your request right now. Please try again.'
            : 'Could not save your request right now.',
        );
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!validateSupportForm() || !config?.paystackReady) {
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch('/api/pay', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tierId: effectiveTierId,
          customAmountNgn: effectiveTierId === 'custom' ? effectiveSupportAmount : undefined,
          email: email.trim(),
          note: `${fullName.trim()}${note.trim() ? ` — ${note.trim()}` : ''}`.slice(0, 160),
        }),
      });

      const raw = await response.text();
      let payload: { authorizationUrl?: string; amountNgn?: number; error?: string } = {};
      try {
        payload = JSON.parse(raw) as typeof payload;
      } catch {
        throw new Error('Unexpected response while starting checkout.');
      }

      if (!response.ok || !payload.authorizationUrl) {
        throw new Error(payload.error || 'Unable to start Paystack checkout.');
      }

      setCheckoutUrl(payload.authorizationUrl);
      setCheckoutAmount(payload.amountNgn ?? safeDisplayAmount);
    } catch (err: unknown) {
      setServerError(err instanceof Error ? err.message : 'Unable to start payment right now.');
    } finally {
      setSubmitting(false);
    }
  };

  const hasBankTransfer = Boolean(config?.bankTransfer?.accountNumber);
  const supportBody = [
    `Hello ChatOAU Team,`,
    ``,
    hasBankTransfer
      ? `I just sent a voluntary tip to support ChatOAU Hosting:`
      : `I would like to support ChatOAU Hosting with a voluntary tip of ₦${safeDisplayAmount.toLocaleString()}. Could you please share your payment link or bank transfer details?`,
    hasBankTransfer ? `Amount: ₦${safeDisplayAmount.toLocaleString()}` : '',
    `Name: ${fullName.trim() || 'Student'}`,
    `Email: ${email.trim() || 'Not provided'}`,
    note.trim() ? `Note: ${note.trim()}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const mailtoHref = `mailto:${config?.supportEmail || BUILDER_EMAIL}?subject=${encodeURIComponent(
    hasBankTransfer
      ? `ChatOAU Support Transfer Receipt (₦${safeDisplayAmount.toLocaleString()})`
      : `Requesting Payment Details to Support ChatOAU (₦${safeDisplayAmount.toLocaleString()})`,
  )}&body=${encodeURIComponent(supportBody)}`;

  const whatsappHref = config?.whatsappDigits
    ? `https://wa.me/${config.whatsappDigits}?text=${encodeURIComponent(supportBody)}`
    : null;

  const handleCopyAccount = async () => {
    const acct = config?.bankTransfer?.accountNumber;
    if (!acct) return;
    try {
      await navigator.clipboard.writeText(acct);
      setCopiedAccount(true);
      window.setTimeout(() => setCopiedAccount(false), 2000);
    } catch {
      // Clipboard API unavailable
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="earnings-modal-title"
    >
      <div className="w-full sm:max-w-lg max-h-[92dvh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-[#0F2942]/15 dark:border-slate-800 shadow-2xl flex flex-col">
        {/* Header */}
        <div className="sticky top-0 z-10 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-[#0F2942]/10 dark:border-slate-800 px-5 py-4 flex items-center justify-between gap-4">
          <div>
            <h2
              id="earnings-modal-title"
              className="font-display text-lg font-bold text-[#0F2942] dark:text-white"
            >
              {activeTab === 'support' ? 'Support ChatOAU' : 'List Your Business in Directory'}
            </h2>
            <p className="text-xs text-[#6B7280] dark:text-slate-400">
              {activeTab === 'support'
                ? 'Voluntary tip to keep ChatOAU free for OAU students'
                : 'Saved straight to our review queue — no upfront charge'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[#6B7280] hover:text-[#111827] dark:hover:text-white hover:bg-[#F8F8F6] dark:hover:bg-slate-800 cursor-pointer shrink-0"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="p-5 space-y-5">
          {/* Verified Receipt Banner after Paystack Callback */}
          {verifiedReceipt && (
            <div
              className={`rounded-2xl p-4 border ${
                verifiedReceipt.verified
                  ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900 text-emerald-900 dark:text-emerald-200'
                  : 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900 text-amber-900 dark:text-amber-200'
              }`}
            >
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
                <div className="text-sm space-y-1">
                  <p className="font-semibold">
                    {verifiedReceipt.verified
                      ? `Thank you! Contribution Confirmed · ₦${verifiedReceipt.amountNgn.toLocaleString()}`
                      : `Payment Status: ${verifiedReceipt.status}`}
                  </p>
                  <p className="text-[11px] opacity-80 font-mono">
                    Ref: {verifiedReceipt.reference}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Mode Switcher */}
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#F8F8F6] dark:bg-slate-800 p-1 border border-[#0F2942]/10 dark:border-slate-700">
            <button
              type="button"
              onClick={() => {
                setActiveTab('support');
                setFieldErrors({});
                setServerError(null);
                setCheckoutUrl(null);
              }}
              className={`min-h-[38px] rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                activeTab === 'support'
                  ? 'bg-white dark:bg-slate-900 text-[#0F2942] dark:text-white shadow-2xs'
                  : 'text-[#6B7280] dark:text-slate-400 hover:text-[#111827] dark:hover:text-white'
              }`}
            >
              <HeartHandshake className="w-3.5 h-3.5 text-[#B8860B]" />
              Support ChatOAU
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('partner');
                setFieldErrors({});
                setServerError(null);
                setCheckoutUrl(null);
              }}
              className={`min-h-[38px] rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                activeTab === 'partner'
                  ? 'bg-white dark:bg-slate-900 text-[#0F2942] dark:text-white shadow-2xs'
                  : 'text-[#6B7280] dark:text-slate-400 hover:text-[#111827] dark:hover:text-white'
              }`}
            >
              <Building2 className="w-3.5 h-3.5 text-[#0F2942] dark:text-amber-400" />
              Partner Listing
            </button>
          </div>

          {activeTab === 'support' ? (
            <div className="space-y-4">
              <div className="rounded-xl bg-[#F8F8F6] dark:bg-slate-800/60 border border-[#0F2942]/10 dark:border-slate-800 px-3.5 py-2.5 text-xs text-[#4B5563] dark:text-slate-300 leading-relaxed">
                This is a 100% voluntary tip to help cover server hosting and AI costs. Every ChatOAU feature—Campus Map, GPS, Fresher Guide, Directory, and Academics—is completely free.
              </div>

              <div>
                <p className="text-xs font-semibold text-[#0F2942] dark:text-slate-200 mb-2">
                  Choose tip amount
                </p>
                <div className="grid grid-cols-4 gap-2">
                  {SUPPORT_PRESETS.map((amt) => {
                    const active = !isCustomSupport && supportAmount === amt;
                    return (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => {
                          setIsCustomSupport(false);
                          setSupportAmount(amt);
                          setFieldErrors((prev) => ({ ...prev, amount: undefined }));
                          setCheckoutUrl(null);
                        }}
                        className={`min-h-[44px] rounded-xl font-display text-sm font-bold border transition-colors cursor-pointer tabular-nums ${
                          active
                            ? 'bg-[#0F2942] text-white border-[#0F2942] dark:bg-amber-400 dark:text-slate-950 dark:border-amber-400'
                            : 'bg-white dark:bg-slate-900 text-[#0F2942] dark:text-slate-100 border-[#0F2942]/15 dark:border-slate-700 hover:bg-[#F8F8F6] dark:hover:bg-slate-800'
                        }`}
                      >
                        ₦{amt.toLocaleString()}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsCustomSupport(true);
                    setCheckoutUrl(null);
                  }}
                  className={`min-h-[42px] px-3.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer shrink-0 ${
                    isCustomSupport
                      ? 'bg-[#0F2942]/10 dark:bg-amber-400/15 border-[#0F2942] dark:border-amber-400 text-[#0F2942] dark:text-amber-300'
                      : 'bg-white dark:bg-slate-900 border-[#0F2942]/15 dark:border-slate-700 text-[#4B5563] dark:text-slate-300'
                  }`}
                >
                  Other amount
                </button>
                {isCustomSupport && (
                  <div className="flex-1 flex items-center gap-1.5">
                    <span className="text-sm font-bold text-[#0F2942] dark:text-slate-200">₦</span>
                    <input
                      type="number"
                      min={MIN_EARNINGS_NGN}
                      max={MAX_EARNINGS_NGN}
                      step={50}
                      value={customAmountInput}
                      onChange={(e) => {
                        setCustomAmountInput(e.target.value);
                        setFieldErrors((prev) => ({ ...prev, amount: undefined }));
                        setCheckoutUrl(null);
                      }}
                      aria-label="Custom support amount in Naira"
                      placeholder="1500"
                      className="w-full min-h-[42px] rounded-xl border border-[#0F2942]/20 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-sm font-mono font-semibold text-[#111827] dark:text-white tabular-nums"
                    />
                  </div>
                )}
              </div>
              {fieldErrors.amount && (
                <p className="text-xs text-red-600 dark:text-red-400">{fieldErrors.amount}</p>
              )}

              <div>
                <label className="block text-xs text-[#4B5563] dark:text-slate-300 mb-1">
                  Leave a message <span className="text-[#9CA3AF]">(optional)</span>
                </label>
                <input
                  type="text"
                  maxLength={140}
                  value={note}
                  onChange={(e) => {
                    setNote(e.target.value);
                    setCheckoutUrl(null);
                  }}
                  placeholder="Keep up the good work!"
                  className="w-full min-h-[42px] rounded-xl border border-[#0F2942]/15 dark:border-slate-700 bg-[#F8F8F6] dark:bg-slate-800 px-3 text-sm text-[#111827] dark:text-white"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-3.5">
              {submittedRequest && (
                <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 p-3.5 text-xs text-emerald-900 dark:text-emerald-200 space-y-2.5">
                  <div className="space-y-1">
                    <p className="font-semibold flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      Request saved for review!
                    </p>
                    <p>
                      We received <strong>{submittedRequest.businessName}</strong> ({submittedRequest.tier === 'featured' ? 'Featured Top Spot' : 'Standard Listing'} · <strong>{formatPartnerDuration(submittedRequest.requestedDurationDays)}</strong>{typeof submittedRequest.quotedAmountNgn === 'number' ? <> · <strong>{formatNgn(submittedRequest.quotedAmountNgn)}</strong></> : null} · {formatPartnerPaymentMethod(submittedRequest.paymentMethod)} · {formatPartnerPaymentTiming(submittedRequest.paymentTiming)}).
                    </p>
                    <p className="text-[11px] opacity-90">
                      Nothing is charged automatically. Once we confirm the fee and receive payment, your business goes live for the full period you chose (no auto-debit when it ends).
                    </p>
                  </div>
                  {submittedRequest.paymentMethod === 'transfer' && config?.bankTransfer && (
                    <div className="rounded-lg bg-white/90 dark:bg-slate-900/70 border border-emerald-200 dark:border-emerald-800 px-3 py-2 flex items-center justify-between gap-2 text-[#0F2942] dark:text-slate-100">
                      <div className="min-w-0">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
                          Bank Transfer Account
                        </p>
                        <p className="text-xs font-bold tabular-nums">
                          {config.bankTransfer.bankName} · {config.bankTransfer.accountNumber}
                        </p>
                        <p className="text-[11px] text-[#4B5563] dark:text-slate-300 truncate">
                          {config.bankTransfer.accountName}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (!config.bankTransfer) return;
                          void navigator.clipboard?.writeText(config.bankTransfer.accountNumber).then(() => {
                            setCopiedAccount(true);
                            window.setTimeout(() => setCopiedAccount(false), 1800);
                          }).catch(() => {});
                        }}
                        className="min-h-[32px] px-2.5 rounded-lg border border-emerald-300 dark:border-emerald-700 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 inline-flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        {copiedAccount ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        {copiedAccount ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                  )}
                  <div className="flex flex-wrap gap-2">
                    {config?.whatsappDigits && (
                      <a
                        href={`https://wa.me/${config.whatsappDigits}?text=${encodeURIComponent(
                          `Hello ChatOAU, I just submitted a Campus Partner listing request for "${submittedRequest.businessName}" (${submittedRequest.tier === 'featured' ? 'Featured Top Spot' : 'Standard Listing'}).\nDuration: ${formatPartnerDuration(submittedRequest.requestedDurationDays)}${typeof submittedRequest.quotedAmountNgn === 'number' ? `\nShown Fee: ${formatNgn(submittedRequest.quotedAmountNgn)}` : ''}\nPayment method: ${formatPartnerPaymentMethod(submittedRequest.paymentMethod)}\nWhen: ${formatPartnerPaymentTiming(submittedRequest.paymentTiming)}${submittedRequest.paymentNote ? `\nNote: ${submittedRequest.paymentNote}` : ''}\nPlease confirm the details so I can pay and go live!`,
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[34px] px-3 rounded-lg bg-[#1E605A] text-white text-[11px] font-semibold hover:bg-[#184E49] inline-flex items-center gap-1.5"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        Confirm &amp; Pay on WhatsApp
                      </a>
                    )}
                    <a
                      href={`mailto:${config?.supportEmail || BUILDER_EMAIL}?subject=${encodeURIComponent(
                        `ChatOAU Partner Listing — ${submittedRequest.businessName}`,
                      )}&body=${encodeURIComponent(
                        `Hello ChatOAU,\n\nI just submitted a listing request for "${submittedRequest.businessName}" (${submittedRequest.tier === 'featured' ? 'Featured Top Spot' : 'Standard Listing'}).\nRequested Duration: ${formatPartnerDuration(submittedRequest.requestedDurationDays)}${typeof submittedRequest.quotedAmountNgn === 'number' ? `\nShown Fee: ${formatNgn(submittedRequest.quotedAmountNgn)}` : ''}\nPreferred Payment: ${formatPartnerPaymentMethod(submittedRequest.paymentMethod)}\nWhen I'll Pay: ${formatPartnerPaymentTiming(submittedRequest.paymentTiming)}${submittedRequest.paymentNote ? `\nNote / Ref: ${submittedRequest.paymentNote}` : ''}\n\nPlease confirm the details and next steps to publish my listing.`,
                      )}`}
                      className="min-h-[34px] px-3 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-white/80 dark:bg-slate-900/60 text-emerald-900 dark:text-emerald-200 text-[11px] font-semibold hover:bg-white inline-flex items-center gap-1.5"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      Email to Confirm
                    </a>
                  </div>
                </div>
              )}

              {/* Step 1 intro with jump-to-prices shortcut */}
              <div className="flex items-center justify-between gap-2 rounded-xl bg-[#F8F8F6] dark:bg-slate-800/60 border border-[#0F2942]/10 dark:border-slate-700/80 px-3.5 py-2.5">
                <p className="text-xs text-[#374151] dark:text-slate-200">
                  <span className="font-bold text-[#0F2942] dark:text-white">Step 1 of 2:</span> Fill in your business details first — pricing &amp; payment are at the bottom.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    document.getElementById('partner-payment-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }}
                  className="shrink-0 text-[11px] font-semibold text-[#0F2942] dark:text-amber-400 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                >
                  See prices
                  <ArrowDown className="w-3 h-3" />
                </button>
              </div>

              {/* Optional Shop Photo / Flyer / Banner Card Cover */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium text-[#374151] dark:text-slate-300">
                    Shop Photo, Flyer or Banner{' '}
                    <span className="text-[#9CA3AF]">(optional — shown on top of your card)</span>
                  </p>
                </div>

                {coverImage ? (
                  <div className="rounded-2xl overflow-hidden border border-[#C89B2B]/50 dark:border-amber-700/60 bg-white dark:bg-slate-900 shadow-xs">
                    <div className="relative aspect-[16/9] bg-[#F3F4F6] dark:bg-slate-800 overflow-hidden">
                      <img
                        src={coverImage}
                        alt="Business card cover preview"
                        className="w-full h-full object-cover"
                      />
                      {partnerTier === 'featured' && (
                        <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md bg-[#0F2942]/90 text-[#FCD34D] text-[10px] font-bold inline-flex items-center gap-1">
                          <Star className="w-2.5 h-2.5 fill-[#C89B2B] text-[#C89B2B]" />
                          Featured
                        </span>
                      )}
                    </div>
                    <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 border-t border-[#0F2942]/10 dark:border-slate-800">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#0F2942] dark:text-white truncate">
                          {businessName.trim() || 'Your Business Name'}
                        </p>
                        <p className="text-[11px] text-[#6B7280] dark:text-slate-400 truncate">
                          Card preview · {category}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <label className="min-h-[32px] px-2.5 rounded-lg border border-[#0F2942]/15 dark:border-slate-700 text-[11px] font-semibold text-[#0F2942] dark:text-slate-200 hover:bg-[#F8F8F6] dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer">
                          <ImagePlus className="w-3.5 h-3.5" />
                          Change
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            className="sr-only"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              e.target.value = '';
                              if (!file) return;
                              setCoverError(null);
                              setCoverBusy(true);
                              try {
                                const compressed = await compressImageToCoverDataUrl(file);
                                setCoverImage(compressed);
                              } catch (err) {
                                setCoverError(err instanceof Error ? err.message : 'Could not load image.');
                              } finally {
                                setCoverBusy(false);
                              }
                            }}
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            setCoverImage('');
                            setCoverError(null);
                          }}
                          aria-label="Remove cover image"
                          className="min-h-[32px] px-2 rounded-lg border border-red-200 dark:border-red-900 text-red-600 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/30 inline-flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <label className="w-full rounded-xl border border-dashed border-[#0F2942]/25 dark:border-slate-700 bg-[#F8F8F6] dark:bg-slate-800/60 hover:border-[#C89B2B] px-4 py-4 flex items-center gap-3 cursor-pointer transition-colors">
                    <div className="w-10 h-10 rounded-xl bg-white dark:bg-slate-900 border border-[#0F2942]/10 dark:border-slate-700 text-[#B8860B] flex items-center justify-center shrink-0">
                      <ImagePlus className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#0F2942] dark:text-white">
                        {coverBusy ? 'Optimizing photo...' : 'Tap to add a shop photo or flyer'}
                      </p>
                      <p className="text-[11px] text-[#6B7280] dark:text-slate-400">
                        Storefront, food photo, flyer, or banner (JPG, PNG, WebP · auto-resized)
                      </p>
                    </div>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      disabled={coverBusy}
                      className="sr-only"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file) return;
                        setCoverError(null);
                        setCoverBusy(true);
                        try {
                          const compressed = await compressImageToCoverDataUrl(file);
                          setCoverImage(compressed);
                        } catch (err) {
                          setCoverError(err instanceof Error ? err.message : 'Could not load image.');
                        } finally {
                          setCoverBusy(false);
                        }
                      }}
                    />
                  </label>
                )}

                {coverError && (
                  <p className="text-[11px] text-red-600 dark:text-red-400">{coverError}</p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#374151] dark:text-slate-300 mb-1">
                    Business / Brand Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={businessName}
                    onChange={(e) => {
                      setBusinessName(e.target.value);
                      setFieldErrors((prev) => ({ ...prev, businessName: undefined }));
                    }}
                    placeholder="e.g., Taste Hub, Glow Bonnets, or DevStudio"
                    className="w-full min-h-[40px] rounded-xl border border-[#0F2942]/15 dark:border-slate-700 bg-[#F8F8F6] dark:bg-slate-800 px-3 text-xs text-[#111827] dark:text-white"
                  />
                  {fieldErrors.businessName && (
                    <p className="text-[11px] text-red-600 dark:text-red-400 mt-0.5">
                      {fieldErrors.businessName}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#374151] dark:text-slate-300 mb-1">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as PartnerCategory)}
                    className="w-full min-h-[40px] rounded-xl border border-[#0F2942]/15 dark:border-slate-700 bg-[#F8F8F6] dark:bg-slate-800 px-3 text-xs text-[#111827] dark:text-white"
                  >
                    {PARTNER_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Presence Type: Physical / Online Only / Both */}
              <div>
                <p className="text-xs font-medium text-[#374151] dark:text-slate-300 mb-1.5">
                  Where do students reach your business?
                </p>
                <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-[#F8F8F6] dark:bg-slate-800 p-1 border border-[#0F2942]/10 dark:border-slate-700">
                  {(
                    [
                      { id: 'physical', label: 'Physical Shop' },
                      { id: 'online', label: 'Online Only' },
                      { id: 'both', label: 'Both' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setPresenceType(opt.id);
                        setFieldErrors((prev) => ({
                          ...prev,
                          zone: undefined,
                          contactInfo: undefined,
                          websiteUrl: undefined,
                          whatsappPhone: undefined,
                        }));
                      }}
                      className={`min-h-[36px] px-2 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                        presenceType === opt.id
                          ? 'bg-white dark:bg-slate-900 text-[#0F2942] dark:text-white shadow-2xs'
                          : 'text-[#6B7280] dark:text-slate-400 hover:text-[#111827] dark:hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Free-Text Address Picker with Automatic Google Map Pinning */}
              {presenceType !== 'online' && (
                <BusinessAddressPicker
                  businessName={businessName}
                  value={typedAddress}
                  resolvedLocation={resolvedLocation}
                  error={fieldErrors.zone}
                  onChangeText={(next) => {
                    setTypedAddress(next);
                    setFieldErrors((prev) => ({ ...prev, zone: undefined, contactInfo: undefined }));
                  }}
                  onResolveLocation={(loc) => {
                    setResolvedLocation(loc);
                    setFieldErrors((prev) => ({ ...prev, zone: undefined }));
                  }}
                />
              )}

              {/* Opening / Response Hours */}
              <div>
                <label className="block text-xs font-medium text-[#374151] dark:text-slate-300 mb-1">
                  {presenceType === 'online' ? 'Availability / Response Hours' : 'Opening Hours'}{' '}
                  <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  maxLength={60}
                  value={hours}
                  onChange={(e) => {
                    setHours(e.target.value);
                    setFieldErrors((prev) => ({ ...prev, hours: undefined }));
                  }}
                  placeholder={
                    presenceType === 'online'
                      ? 'e.g., Mon–Sun · Replies 9am–9pm'
                      : 'e.g., Mon–Sat · 8am–8pm'
                  }
                  className="w-full min-h-[40px] rounded-xl border border-[#0F2942]/15 dark:border-slate-700 bg-[#F8F8F6] dark:bg-slate-800 px-3 text-xs text-[#111827] dark:text-white"
                />
                {fieldErrors.hours && (
                  <p className="text-[11px] text-red-600 dark:text-red-400 mt-0.5">
                    {fieldErrors.hours}
                  </p>
                )}
              </div>

              {/* Website / Social link (for Online Only or Both) */}
              {presenceType !== 'physical' && (
                <div>
                  <label className="block text-xs font-medium text-[#374151] dark:text-slate-300 mb-1">
                    Website, Portfolio, or Social Link{' '}
                    <span className="text-[#9CA3AF]">
                      {presenceType === 'online' ? '(or provide WhatsApp below)' : '(optional)'}
                    </span>
                  </label>
                  <div className="relative">
                    <Globe className="w-3.5 h-3.5 text-[#6B7280] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      maxLength={200}
                      value={websiteUrl}
                      onChange={(e) => {
                        setWebsiteUrl(e.target.value);
                        setFieldErrors((prev) => ({ ...prev, websiteUrl: undefined, whatsappPhone: undefined }));
                      }}
                      placeholder="e.g., instagram.com/yourshop or https://yourportfolio.com"
                      className="w-full min-h-[40px] rounded-xl border border-[#0F2942]/15 dark:border-slate-700 bg-[#F8F8F6] dark:bg-slate-800 pl-8 pr-3 text-xs text-[#111827] dark:text-white"
                    />
                  </div>
                  {fieldErrors.websiteUrl && (
                    <p className="text-[11px] text-red-600 dark:text-red-400 mt-0.5">
                      {fieldErrors.websiteUrl}
                    </p>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#374151] dark:text-slate-300 mb-1">
                    WhatsApp / Phone{' '}
                    <span className="text-[#9CA3AF]">
                      {presenceType === 'online' ? '(recommended)' : '(for call button)'}
                    </span>
                  </label>
                  <input
                    type="tel"
                    maxLength={30}
                    value={whatsappPhone}
                    onChange={(e) => {
                      setWhatsappPhone(e.target.value);
                      setFieldErrors((prev) => ({ ...prev, whatsappPhone: undefined, contactInfo: undefined }));
                    }}
                    placeholder="e.g., 0803 123 4567"
                    className="w-full min-h-[40px] rounded-xl border border-[#0F2942]/15 dark:border-slate-700 bg-[#F8F8F6] dark:bg-slate-800 px-3 text-xs text-[#111827] dark:text-white"
                  />
                  {fieldErrors.whatsappPhone && (
                    <p className="text-[11px] text-red-600 dark:text-red-400 mt-0.5">
                      {fieldErrors.whatsappPhone}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#374151] dark:text-slate-300 mb-1">
                    {presenceType === 'online' ? 'Delivery / Service Note' : 'Shop / Street Address Note'}{' '}
                    <span className="text-[#9CA3AF]">(optional)</span>
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={contactInfo}
                    onChange={(e) => {
                      setContactInfo(e.target.value);
                      setFieldErrors((prev) => ({ ...prev, contactInfo: undefined }));
                    }}
                    placeholder={
                      presenceType === 'online'
                        ? 'e.g., Free campus delivery / remote work'
                        : 'e.g., Shop 4, upstairs beside pharmacy'
                    }
                    className="w-full min-h-[40px] rounded-xl border border-[#0F2942]/15 dark:border-slate-700 bg-[#F8F8F6] dark:bg-slate-800 px-3 text-xs text-[#111827] dark:text-white"
                  />
                  {fieldErrors.contactInfo && (
                    <p className="text-[11px] text-red-600 dark:text-red-400 mt-0.5">
                      {fieldErrors.contactInfo}
                    </p>
                  )}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-medium text-[#374151] dark:text-slate-300">
                    Business Description <span className="text-red-500">*</span>
                  </label>
                  <span className="text-[10px] text-[#9CA3AF] tabular-nums">
                    {summary.length}/600
                  </span>
                </div>
                <textarea
                  rows={4}
                  maxLength={600}
                  value={summary}
                  onChange={(e) => {
                    setSummary(e.target.value);
                    setFieldErrors((prev) => ({ ...prev, summary: undefined }));
                  }}
                  placeholder="Describe what you sell or do for OAU students (e.g., satin bonnets & wigs, web/mobile development, small chops, shawarma, cakes, clothing, salons, hostels, or printing)..."
                  className="w-full rounded-xl border border-[#0F2942]/15 dark:border-slate-700 bg-[#F8F8F6] dark:bg-slate-800 p-3 text-xs text-[#111827] dark:text-white resize-y"
                />
                {fieldErrors.summary && (
                  <p className="text-[11px] text-red-600 dark:text-red-400 mt-0.5">
                    {fieldErrors.summary}
                  </p>
                )}
              </div>

            </div>
          )}

          {/* Compact Buyer / Contact Section */}
          <div className="rounded-xl border border-[#0F2942]/10 dark:border-slate-800 bg-[#F8F8F6] dark:bg-slate-800/50 p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-[#6B7280] dark:text-slate-400">
                  {activeTab === 'support' ? 'Receipt sent to' : 'Submitted by'}
                </p>
                <p className="text-xs font-semibold text-[#0F2942] dark:text-white truncate">
                  {fullName || 'Add your name'} · {email || 'Add email'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingBuyer((v) => !v)}
                className="text-xs font-medium text-[#0F2942] dark:text-amber-400 inline-flex items-center gap-1 hover:underline shrink-0 cursor-pointer"
              >
                <Pencil className="w-3 h-3" />
                {editingBuyer ? 'Done' : 'Change'}
              </button>
            </div>

            {editingBuyer && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                <div>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => {
                      setFullName(e.target.value);
                      setFieldErrors((prev) => ({ ...prev, fullName: undefined }));
                    }}
                    placeholder="Full name"
                    className="w-full min-h-[38px] rounded-lg border border-[#0F2942]/15 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs text-[#111827] dark:text-white"
                  />
                  {fieldErrors.fullName && (
                    <p className="text-[11px] text-red-600 dark:text-red-400 mt-0.5">
                      {fieldErrors.fullName}
                    </p>
                  )}
                </div>
                {activeTab === 'support' && (
                  <div>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        setFieldErrors((prev) => ({ ...prev, email: undefined }));
                      }}
                      placeholder="Email address"
                      className="w-full min-h-[38px] rounded-lg border border-[#0F2942]/15 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs text-[#111827] dark:text-white"
                    />
                    {fieldErrors.email && (
                      <p className="text-[11px] text-red-600 dark:text-red-400 mt-0.5">
                        {fieldErrors.email}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {serverError && (
            <p className="text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 rounded-xl px-3 py-2">
              {serverError}
            </p>
          )}

          {/* Step 2 (Partner only): Plan, Duration Pricing & Payment — placed LAST right before Submit */}
          {activeTab === 'partner' && (
            <div
              id="partner-payment-section"
              className="pt-4 border-t-2 border-[#0F2942]/12 dark:border-slate-700 space-y-4 scroll-mt-20"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-sm font-bold text-[#0F2942] dark:text-white">
                  Step 2 of 2 · Plan, Pricing &amp; Payment
                </h3>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300 shrink-0">
                  No upfront charge
                </span>
              </div>

              {/* Unmistakable, calm navy-and-gold explainer card */}
              <div className="rounded-xl border border-[#C89B2B]/45 border-l-4 border-l-[#C89B2B] bg-amber-50/80 dark:bg-amber-950/25 p-3.5 space-y-2.5">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#9A6F00] dark:text-amber-400 shrink-0" />
                  <p className="text-xs font-bold text-[#0F2942] dark:text-amber-200">
                    How payment &amp; duration work
                  </p>
                </div>
                <ol className="space-y-1.5 text-xs text-[#374151] dark:text-slate-200">
                  <li className="flex items-start gap-2">
                    <span className="w-4 h-4 rounded-full bg-[#0F2942] dark:bg-amber-400 text-white dark:text-[#0F2942] text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                      1
                    </span>
                    <span>
                      <strong>Submit your request</strong> — nothing is deducted or charged right now.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="w-4 h-4 rounded-full bg-[#0F2942] dark:bg-amber-400 text-white dark:text-[#0F2942] text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                      2
                    </span>
                    <span>
                      <strong>We review &amp; confirm</strong> on WhatsApp or Email, then you pay the fee shown below.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="w-4 h-4 rounded-full bg-[#0F2942] dark:bg-amber-400 text-white dark:text-[#0F2942] text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                      3
                    </span>
                    <span>
                      <strong>Go live immediately</strong> — your listing pauses automatically when your paid time ends (no surprise renewal charge).
                    </span>
                  </li>
                </ol>
              </div>

              {/* Listing Plan */}
              <div>
                <p className="text-xs font-semibold text-[#0F2942] dark:text-white mb-1.5">
                  Choose Listing Plan
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPartnerTier('standard')}
                    className={`rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                      partnerTier === 'standard'
                        ? 'border-[#0F2942] bg-[#0F2942]/5 dark:border-amber-400 dark:bg-amber-400/10'
                        : 'border-[#0F2942]/15 dark:border-slate-700 bg-white dark:bg-slate-900'
                    }`}
                  >
                    <p className="text-xs font-bold text-[#0F2942] dark:text-white flex items-center gap-1.5">
                      <Store className="w-3.5 h-3.5 text-[#0F2942] dark:text-amber-400" />
                      Standard Listing
                    </p>
                    <p className="text-[11px] font-semibold text-[#008751] dark:text-emerald-400 mt-1 tabular-nums">
                      {formatNgn(standardWeekNgn)}/wk · {formatNgn(standardMonthNgn)}/mo
                    </p>
                    <p className="text-[11px] text-[#6B7280] dark:text-slate-400 mt-0.5 leading-snug">
                      Directory card + WhatsApp, Call, Website &amp; Map buttons.
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPartnerTier('featured')}
                    className={`rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                      partnerTier === 'featured'
                        ? 'border-[#C89B2B] bg-amber-50/80 dark:border-amber-400 dark:bg-amber-950/30'
                        : 'border-[#0F2942]/15 dark:border-slate-700 bg-white dark:bg-slate-900'
                    }`}
                  >
                    <p className="text-xs font-bold text-[#0F2942] dark:text-white flex items-center gap-1.5">
                      <Star className="w-3.5 h-3.5 text-[#C89B2B] fill-[#C89B2B]" />
                      Featured Top Spot
                    </p>
                    <p className="text-[11px] font-semibold text-[#9A6F00] dark:text-amber-400 mt-1 tabular-nums">
                      {formatNgn(featuredWeekNgn)}/wk · {formatNgn(featuredMonthNgn)}/mo
                    </p>
                    <p className="text-[11px] text-[#6B7280] dark:text-slate-400 mt-0.5 leading-snug">
                      Pinned first with gold highlight + priority Sponsored chat mention.
                    </p>
                  </button>
                </div>
              </div>

              {/* Duration & Payment Preference */}
              <div className="rounded-xl border border-[#0F2942]/12 dark:border-slate-700 bg-[#FAF9F5] dark:bg-slate-800/50 p-3.5 space-y-3.5">
                <div>
                  <p className="text-xs font-semibold text-[#0F2942] dark:text-white mb-2">
                    How long should your business be showcased?
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {PARTNER_DURATION_OPTIONS.map((opt) => {
                      const active = requestedDurationDays === opt.days;
                      const priceNgn = getPartnerPriceNgn(partnerPricing, partnerTier, opt.days);
                      const monthlyBase = getPartnerPriceNgn(partnerPricing, partnerTier, 30);
                      const monthsEquiv = opt.days / 30;
                      const fullPrice = monthlyBase * monthsEquiv;
                      const savingsPct =
                        opt.days > 30 && fullPrice > 0 && priceNgn < fullPrice
                          ? Math.round(((fullPrice - priceNgn) / fullPrice) * 100)
                          : 0;
                      return (
                        <button
                          key={opt.days}
                          type="button"
                          onClick={() => setRequestedDurationDays(opt.days)}
                          className={`rounded-xl border px-3 py-2.5 text-left transition-colors cursor-pointer ${
                            active
                              ? 'border-[#0F2942] bg-[#0F2942] text-white dark:border-amber-400 dark:bg-amber-400 dark:text-[#0F2942]'
                              : 'border-[#0F2942]/15 dark:border-slate-700 bg-white dark:bg-slate-900 text-[#111827] dark:text-slate-100 hover:border-[#0F2942]/35'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[11px] font-semibold">
                              {opt.shortLabel}
                            </span>
                            {savingsPct >= 5 && (
                              <span
                                className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${
                                  active
                                    ? 'bg-amber-400/25 text-amber-200 dark:bg-[#0F2942]/20 dark:text-[#0F2942]'
                                    : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                }`}
                              >
                                -{savingsPct}%
                              </span>
                            )}
                          </div>
                          <p
                            className={`font-display text-sm font-bold mt-0.5 tabular-nums ${
                              active ? 'text-white dark:text-[#0F2942]' : 'text-[#0F2942] dark:text-amber-300'
                            }`}
                          >
                            {formatNgn(priceNgn)}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Live Fee Summary Strip */}
                <div className="rounded-lg bg-white dark:bg-slate-900 border border-[#0F2942]/12 dark:border-slate-700 px-3 py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold text-[#0F2942] dark:text-white truncate">
                      {partnerTier === 'featured' ? 'Featured Top Spot' : 'Standard Listing'} · {formatPartnerDuration(requestedDurationDays)}
                    </p>
                    <p className="text-[10px] text-[#6B7280] dark:text-slate-400">
                      Pay after approval · pauses automatically when time ends
                    </p>
                  </div>
                  <p className="font-display text-lg font-bold text-[#0F2942] dark:text-amber-300 tabular-nums shrink-0">
                    {formatNgn(selectedPartnerFeeNgn)}
                  </p>
                </div>

                <div>
                  <p className="text-xs font-semibold text-[#0F2942] dark:text-white mb-1.5">
                    How would you like to pay?
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                    {PARTNER_PAYMENT_METHODS.map((m) => {
                      const active = paymentMethod === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setPaymentMethod(m.id)}
                          className={`rounded-lg border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                            active
                              ? 'border-[#008751] bg-emerald-50/80 dark:border-emerald-500 dark:bg-emerald-950/30'
                              : 'border-[#0F2942]/15 dark:border-slate-700 bg-white dark:bg-slate-900'
                          }`}
                        >
                          <p className="text-xs font-semibold text-[#0F2942] dark:text-white">
                            {m.label}
                          </p>
                          <p className="text-[10px] text-[#6B7280] dark:text-slate-400">
                            {m.hint}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {paymentMethod === 'transfer' && (
                  config?.bankTransfer ? (
                    <div className="rounded-lg bg-white dark:bg-slate-900 border border-[#0F2942]/12 dark:border-slate-700 px-3 py-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-[#008751] dark:text-emerald-400">
                          Transfer {formatNgn(selectedPartnerFeeNgn)} (after review confirms)
                        </p>
                        <p className="text-xs font-bold text-[#0F2942] dark:text-white tabular-nums">
                          {config.bankTransfer.bankName} · {config.bankTransfer.accountNumber}
                        </p>
                        <p className="text-[11px] text-[#4B5563] dark:text-slate-300 truncate">
                          {config.bankTransfer.accountName}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (!config.bankTransfer) return;
                          void navigator.clipboard?.writeText(config.bankTransfer.accountNumber).then(() => {
                            setCopiedAccount(true);
                            window.setTimeout(() => setCopiedAccount(false), 1800);
                          }).catch(() => {});
                        }}
                        className="min-h-[32px] px-2.5 rounded-lg border border-[#0F2942]/20 dark:border-slate-600 text-[11px] font-semibold text-[#0F2942] dark:text-slate-100 inline-flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        {copiedAccount ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        {copiedAccount ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                  ) : (
                    <p className="text-[11px] text-[#4B5563] dark:text-slate-300">
                      Bank transfer details will be shared right after we review your request and confirm your <strong>{formatNgn(selectedPartnerFeeNgn)}</strong> listing.
                    </p>
                  )
                )}

                {paymentMethod === 'paystack' && (
                  <p className="text-[11px] text-[#4B5563] dark:text-slate-300">
                    We&apos;ll send you a Paystack payment link for <strong>{formatNgn(selectedPartnerFeeNgn)}</strong> ({formatPartnerDuration(requestedDurationDays)}) right after approval.
                  </p>
                )}

                {paymentMethod === 'whatsapp' && (
                  <p className="text-[11px] text-[#4B5563] dark:text-slate-300">
                    After you submit, tap <strong>Confirm &amp; Pay on WhatsApp</strong> to confirm your <strong>{formatNgn(selectedPartnerFeeNgn)}</strong> slot and start date directly with ChatOAU.
                  </p>
                )}

                <div>
                  <p className="text-xs font-medium text-[#374151] dark:text-slate-300 mb-1.5">
                    When do you plan to pay?
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {PARTNER_PAYMENT_TIMINGS.map((t) => {
                      const active = paymentTiming === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setPaymentTiming(t.id)}
                          className={`min-h-[32px] px-2.5 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer ${
                            active
                              ? 'border-[#0F2942] bg-[#0F2942]/8 text-[#0F2942] font-semibold dark:border-amber-400 dark:bg-amber-400/15 dark:text-amber-200'
                              : 'border-[#0F2942]/15 dark:border-slate-700 bg-white dark:bg-slate-900 text-[#4B5563] dark:text-slate-300'
                          }`}
                        >
                          {t.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-[#374151] dark:text-slate-300 mb-1">
                    Payment Note / Transfer Ref{' '}
                    <span className="text-[#9CA3AF]">(optional — sender name, preferred start date, or receipt ref)</span>
                  </label>
                  <input
                    type="text"
                    maxLength={200}
                    value={paymentNote}
                    onChange={(e) => setPaymentNote(e.target.value)}
                    placeholder="e.g., Paying from GTBank (Ade Ventures) or start next Monday"
                    className="w-full min-h-[38px] rounded-lg border border-[#0F2942]/15 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs text-[#111827] dark:text-white"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Action Footer */}
          <div className="pt-2 border-t border-[#0F2942]/10 dark:border-slate-800 space-y-3">
            {activeTab === 'partner' ? (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#0F2942] text-white text-sm font-semibold hover:bg-[#193B5E] disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    {submitting
                      ? 'Submitting Request...'
                      : `Submit Listing Request · ${formatNgn(selectedPartnerFeeNgn)}`}
                  </button>
                  <p className="text-[11px] text-center text-[#6B7280] dark:text-slate-400">
                    Nothing is charged today — you only pay after your listing is reviewed.
                  </p>
                </div>

                {myRequests.length > 0 && (
                  <div className="pt-2 border-t border-[#0F2942]/10 dark:border-slate-800 space-y-1.5">
                    <p className="text-[11px] font-semibold text-[#6B7280] dark:text-slate-400">
                      Your submitted requests
                    </p>
                    {myRequests.slice(0, 3).map((req) => (
                      <div
                        key={req.id}
                        className="rounded-lg bg-[#F8F8F6] dark:bg-slate-800/70 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <span className="font-medium text-[#0F2942] dark:text-white truncate">
                          {req.businessName}
                          {req.tier === 'featured' && (
                            <span className="ml-1.5 text-[10px] font-semibold text-[#B8860B] dark:text-amber-400">
                              · Featured
                            </span>
                          )}
                          <span className="ml-1.5 text-[10px] font-normal text-[#6B7280] dark:text-slate-400">
                            · {formatPartnerDuration(req.requestedDurationDays)}
                            {typeof req.quotedAmountNgn === 'number' ? ` · ${formatNgn(req.quotedAmountNgn)}` : ''}
                          </span>
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-semibold shrink-0 ${
                            req.status === 'approved'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                              : req.status === 'rejected'
                                ? 'bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300'
                                : 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                          }`}
                        >
                          {req.status === 'approved'
                            ? 'Live in Directory'
                            : req.status === 'rejected'
                              ? 'Declined'
                              : 'Pending review'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-[#4B5563] dark:text-slate-300 font-medium">
                    Voluntary tip
                  </span>
                  <span className="font-display text-xl font-bold text-[#0F2942] dark:text-white tabular-nums">
                    ₦{safeDisplayAmount.toLocaleString()}
                  </span>
                </div>

                {(config?.paystackReady || config?.paymentPageUrl) && (
                  config.paystackReady ? (
                    checkoutUrl ? (
                      <a
                        href={checkoutUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 transition-colors inline-flex items-center justify-center gap-2"
                      >
                        Open Paystack Checkout (₦{(checkoutAmount ?? safeDisplayAmount).toLocaleString()})
                        <ExternalLink className="w-4 h-4" />
                      </a>
                    ) : (
                      <button
                        type="submit"
                        disabled={submitting}
                        className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#0F2942] text-white text-sm font-semibold hover:bg-[#193B5E] disabled:opacity-50 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <CreditCard className="w-4 h-4" />
                        {submitting
                          ? 'Preparing Checkout...'
                          : `Pay with Paystack (₦${safeDisplayAmount.toLocaleString()})`}
                      </button>
                    )
                  ) : (
                    <a
                      href={config.paymentPageUrl!}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => {
                        if (!validateSupportForm()) e.preventDefault();
                      }}
                      className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#0F2942] text-white text-sm font-semibold hover:bg-[#193B5E] transition-colors inline-flex items-center justify-center gap-2"
                    >
                      <CreditCard className="w-4 h-4" />
                      Support via Paystack (₦{safeDisplayAmount.toLocaleString()})
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  )
                )}

                {config?.bankTransfer && (
                  <div className="space-y-3">
                    {(config.paystackReady || config.paymentPageUrl) && (
                      <p className="text-[11px] text-center font-medium text-[#6B7280] dark:text-slate-400">
                        Or transfer directly from your bank app
                      </p>
                    )}
                    <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30 p-3.5 space-y-2">
                      <p className="text-[11px] font-semibold text-emerald-900 dark:text-emerald-200">
                        Transfer ₦{safeDisplayAmount.toLocaleString()} directly from your bank app
                      </p>
                      <div className="flex items-center justify-between gap-2 rounded-lg bg-white dark:bg-slate-900 border border-emerald-200/80 dark:border-emerald-900 px-3 py-2">
                        <div className="min-w-0">
                          <p className="font-mono text-base font-bold text-[#0F2942] dark:text-white tracking-wider tabular-nums">
                            {config.bankTransfer.accountNumber}
                          </p>
                          <p className="text-[11px] text-[#4B5563] dark:text-slate-300 truncate">
                            {config.bankTransfer.bankName} · {config.bankTransfer.accountName}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleCopyAccount()}
                          className="min-h-[34px] px-2.5 rounded-lg bg-[#0F2942] text-white text-[11px] font-semibold hover:bg-[#193B5E] inline-flex items-center gap-1 shrink-0 cursor-pointer"
                        >
                          {copiedAccount ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                          {copiedAccount ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                      <p className="text-[11px] text-emerald-800/90 dark:text-emerald-300/90">
                        After transferring, optionally send a confirmation message below so we can say thank you.
                      </p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {whatsappHref && (
                        <a
                          href={whatsappHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#1E605A] text-white text-xs font-semibold hover:bg-[#184E49] inline-flex items-center justify-center gap-1.5"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          Send Receipt (WhatsApp)
                        </a>
                      )}
                      <a
                        href={mailtoHref}
                        className={`min-h-[40px] px-3.5 py-2 rounded-xl border border-[#0F2942]/20 dark:border-slate-700 text-[#0F2942] dark:text-slate-100 text-xs font-semibold hover:bg-[#F8F8F6] dark:hover:bg-slate-800 inline-flex items-center justify-center gap-1.5 ${
                          whatsappHref ? '' : 'sm:col-span-2'
                        }`}
                      >
                        <Mail className="w-3.5 h-3.5" />
                        Send Receipt (Email)
                      </a>
                    </div>
                  </div>
                )}

                {!config?.paystackReady && !config?.paymentPageUrl && !config?.bankTransfer && (
                  <div className="space-y-2.5">
                    <div className="rounded-xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200/80 dark:border-amber-900/70 px-3 py-2 text-[11px] text-amber-900 dark:text-amber-200 leading-relaxed">
                      <strong>Note:</strong> Clicking email does <strong>not</strong> transfer money. Online checkout or bank transfer details aren&apos;t connected yet—message the builder below to request payment details.
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {whatsappHref && (
                        <a
                          href={whatsappHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => {
                            if (!validateSupportForm()) e.preventDefault();
                          }}
                          className="min-h-[44px] px-4 py-2 rounded-xl bg-[#1E605A] text-white text-xs font-semibold hover:bg-[#184E49] inline-flex items-center justify-center gap-2"
                        >
                          <MessageCircle className="w-4 h-4" />
                          Message on WhatsApp
                        </a>
                      )}
                      <a
                        href={mailtoHref}
                        onClick={(e) => {
                          if (!validateSupportForm()) e.preventDefault();
                        }}
                        className={`min-h-[44px] px-4 py-2 rounded-xl bg-[#0F2942] text-white text-xs font-semibold hover:bg-[#193B5E] inline-flex items-center justify-center gap-2 ${
                          whatsappHref ? '' : 'sm:col-span-2'
                        }`}
                      >
                        <Mail className="w-4 h-4" />
                        Request Payment Details
                      </a>
                    </div>
                    <p className="text-[11px] text-[#6B7280] dark:text-slate-400 flex items-center justify-center gap-1.5 text-center">
                      <ShieldCheck className="w-3.5 h-3.5 text-[#1E605A] dark:text-emerald-400 shrink-0" />
                      Connect Paystack or bank transfer details in your environment variables to accept tips directly.
                    </p>
                  </div>
                )}
              </>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
