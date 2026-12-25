import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';

export const ADMIN_EMAIL = 'ibrahimglory14@gmail.com';

export type PartnerCategory =
  | 'Restaurants & Food'
  | 'Snacks, Shawarma & Suya'
  | 'Cakes & Small Chops'
  | 'Fashion & Clothing'
  | 'Online Store & Vendors'
  | 'Tech, Dev & Digital Services'
  | 'Hangout & Events'
  | 'Beauty & Salon'
  | 'Hostel'
  | 'Academic & Printing'
  | 'Dining & Services'
  | 'Student Support'
  | 'Health & Safety';

export const PARTNER_CATEGORIES: PartnerCategory[] = [
  'Restaurants & Food',
  'Snacks, Shawarma & Suya',
  'Cakes & Small Chops',
  'Fashion & Clothing',
  'Online Store & Vendors',
  'Tech, Dev & Digital Services',
  'Hangout & Events',
  'Beauty & Salon',
  'Hostel',
  'Academic & Printing',
  'Dining & Services',
  'Student Support',
  'Health & Safety',
];

export type PartnerRequestStatus = 'pending' | 'approved' | 'rejected';

export type PartnerTier = 'standard' | 'featured';

export type PartnerPresenceType = 'physical' | 'online' | 'both';

export type PartnerDurationDays = 7 | 30 | 60 | 90 | 180 | 365;
export type PartnerPaymentMethod = 'transfer' | 'paystack' | 'whatsapp';
export type PartnerPaymentTiming = 'pay_now' | 'after_approval' | 'discuss_first';

export const PARTNER_DURATION_OPTIONS: ReadonlyArray<{
  days: PartnerDurationDays;
  shortLabel: string;
  label: string;
}> = [
  { days: 7, shortLabel: '1 week', label: '1 week (7 days)' },
  { days: 30, shortLabel: '1 month', label: '1 month (30 days)' },
  { days: 60, shortLabel: '2 months', label: '2 months (60 days)' },
  { days: 90, shortLabel: '3 months', label: '3 months (90 days)' },
  { days: 180, shortLabel: '6 months', label: '6 months (180 days)' },
  { days: 365, shortLabel: '1 year', label: '1 year (365 days)' },
];

export const PARTNER_PAYMENT_METHODS: ReadonlyArray<{
  id: PartnerPaymentMethod;
  label: string;
  hint: string;
}> = [
  { id: 'transfer', label: 'Bank Transfer', hint: 'Transfer to our account' },
  { id: 'paystack', label: 'Paystack / Card', hint: 'Pay via link after review' },
  { id: 'whatsapp', label: 'WhatsApp', hint: 'Arrange & pay via chat' },
];

export const PARTNER_PAYMENT_TIMINGS: ReadonlyArray<{
  id: PartnerPaymentTiming;
  label: string;
}> = [
  { id: 'pay_now', label: 'Ready to pay now' },
  { id: 'after_approval', label: 'Pay right after approval' },
  { id: 'discuss_first', label: 'Discuss fee first' },
];

const VALID_DURATIONS = new Set<number>([7, 30, 60, 90, 180, 365]);

export function sanitizePartnerDuration(val: unknown): PartnerDurationDays | undefined {
  return typeof val === 'number' && Number.isInteger(val) && VALID_DURATIONS.has(val)
    ? (val as PartnerDurationDays)
    : undefined;
}

export function sanitizePartnerPaymentMethod(val: unknown): PartnerPaymentMethod | undefined {
  return val === 'transfer' || val === 'paystack' || val === 'whatsapp' ? val : undefined;
}

export function sanitizePartnerPaymentTiming(val: unknown): PartnerPaymentTiming | undefined {
  return val === 'pay_now' || val === 'after_approval' || val === 'discuss_first' ? val : undefined;
}

export function formatPartnerDuration(days?: number): string {
  const match = PARTNER_DURATION_OPTIONS.find((o) => o.days === days);
  return match ? match.label : '1 month (30 days)';
}

export function formatPartnerPaymentMethod(method?: PartnerPaymentMethod): string {
  if (method === 'transfer') return 'Bank Transfer';
  if (method === 'paystack') return 'Paystack / Card';
  if (method === 'whatsapp') return 'Arrange on WhatsApp';
  return 'Not specified';
}

export function formatPartnerPaymentTiming(timing?: PartnerPaymentTiming): string {
  if (timing === 'pay_now') return 'Ready to pay now';
  if (timing === 'after_approval') return 'Pay right after approval';
  if (timing === 'discuss_first') return 'Discuss fee first';
  return 'Not specified';
}

export type PartnerTierPrices = Record<`${PartnerDurationDays}`, number>;

export interface PartnerPricingTable {
  standard: PartnerTierPrices;
  featured: PartnerTierPrices;
}

export const DEFAULT_PARTNER_PRICING: PartnerPricingTable = {
  standard: {
    '7': 1000,
    '30': 3000,
    '60': 5500,
    '90': 7500,
    '180': 14000,
    '365': 25000,
  },
  featured: {
    '7': 2000,
    '30': 6000,
    '60': 11000,
    '90': 15000,
    '180': 27000,
    '365': 48000,
  },
};

export function formatNgn(amount: number): string {
  const safe = Number.isFinite(amount) && amount >= 0 ? Math.round(amount) : 0;
  return `₦${safe.toLocaleString('en-NG')}`;
}

export function getPartnerPriceNgn(
  pricing: PartnerPricingTable,
  tier: PartnerTier,
  durationDays: PartnerDurationDays,
): number {
  const key = String(durationDays) as `${PartnerDurationDays}`;
  const table = tier === 'featured' ? pricing.featured : pricing.standard;
  const fallback =
    tier === 'featured' ? DEFAULT_PARTNER_PRICING.featured[key] : DEFAULT_PARTNER_PRICING.standard[key];
  const raw = table[key];
  return typeof raw === 'number' && Number.isFinite(raw) && raw >= 0 && raw <= 5000000
    ? Math.round(raw)
    : fallback;
}

function sanitizeTierPriceMap(raw: unknown, fallback: PartnerTierPrices): PartnerTierPrices {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const keys: Array<`${PartnerDurationDays}`> = ['7', '30', '60', '90', '180', '365'];
  const out = { ...fallback };
  for (const key of keys) {
    const val = src[key];
    if (typeof val === 'number' && Number.isInteger(val) && val >= 0 && val <= 5000000) {
      out[key] = val;
    }
  }
  return out;
}

export async function loadPartnerPricing(): Promise<PartnerPricingTable> {
  const path = 'appConfig/partnerPricing';
  try {
    const snap = await getDoc(doc(db, 'appConfig', 'partnerPricing'));
    if (!snap.exists()) {
      return {
        standard: { ...DEFAULT_PARTNER_PRICING.standard },
        featured: { ...DEFAULT_PARTNER_PRICING.featured },
      };
    }
    const data = snap.data();
    return {
      standard: sanitizeTierPriceMap(data.standard, DEFAULT_PARTNER_PRICING.standard),
      featured: sanitizeTierPriceMap(data.featured, DEFAULT_PARTNER_PRICING.featured),
    };
  } catch (error) {
    console.warn(`Using default partner pricing (${path}):`, error);
    return {
      standard: { ...DEFAULT_PARTNER_PRICING.standard },
      featured: { ...DEFAULT_PARTNER_PRICING.featured },
    };
  }
}

export async function savePartnerPricing(
  pricing: PartnerPricingTable,
  adminUid: string,
): Promise<PartnerPricingTable> {
  const path = 'appConfig/partnerPricing';
  const clean: PartnerPricingTable = {
    standard: sanitizeTierPriceMap(pricing.standard, DEFAULT_PARTNER_PRICING.standard),
    featured: sanitizeTierPriceMap(pricing.featured, DEFAULT_PARTNER_PRICING.featured),
  };
  try {
    await setDoc(doc(db, 'appConfig', 'partnerPricing'), {
      standard: clean.standard,
      featured: clean.featured,
      updatedBy: adminUid,
      updatedAt: serverTimestamp(),
    });
    return clean;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function normalizeWebsiteUrl(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withProtocol);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (!parsed.hostname.includes('.')) return null;
    const out = parsed.toString();
    return out.length <= 200 ? out : null;
  } catch {
    return null;
  }
}

export const MAX_COVER_IMAGE_CHARS = 180000;

export function sanitizeCoverImage(raw?: string | null): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_COVER_IMAGE_CHARS) return null;
  if (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    return trimmed;
  }
  if (/^https:\/\/[^\s]{1,290}$/.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:') return parsed.toString();
    } catch {
      return null;
    }
  }
  return null;
}

export async function compressImageToCoverDataUrl(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a photo file (JPG, PNG, or WebP).');
  }
  if (file.size > 12 * 1024 * 1024) {
    throw new Error('That image is too large (max 12MB). Please pick a smaller photo.');
  }

  const bitmapUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not read the selected image.'));
    };
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not open that image format. Try JPG or PNG.'));
    el.src = bitmapUrl;
  });

  const maxWidth = 880;
  const scale = Math.min(1, maxWidth / Math.max(1, img.width));
  const targetWidth = Math.max(1, Math.round(img.width * scale));
  const targetHeight = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Image resizing is unavailable on this browser.');
  }
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  const formats: Array<'image/webp' | 'image/jpeg'> = ['image/webp', 'image/jpeg'];
  const qualities = [0.82, 0.72, 0.6, 0.48, 0.36];

  for (const mime of formats) {
    for (const q of qualities) {
      const dataUrl = canvas.toDataURL(mime, q);
      if (
        dataUrl.startsWith(`data:${mime};base64,`) &&
        dataUrl.length <= MAX_COVER_IMAGE_CHARS
      ) {
        return dataUrl;
      }
    }
  }

  // Final smaller resize pass for very detailed flyers
  const smallerCanvas = document.createElement('canvas');
  smallerCanvas.width = Math.max(1, Math.round(targetWidth * 0.72));
  smallerCanvas.height = Math.max(1, Math.round(targetHeight * 0.72));
  const sCtx = smallerCanvas.getContext('2d');
  if (sCtx) {
    sCtx.drawImage(img, 0, 0, smallerCanvas.width, smallerCanvas.height);
    const fallback = smallerCanvas.toDataURL('image/jpeg', 0.58);
    if (fallback.length <= MAX_COVER_IMAGE_CHARS) {
      return fallback;
    }
  }

  throw new Error('This image is too detailed to fit cleanly. Try cropping it or picking another photo.');
}

export interface PartnerRequestRecord {
  id: string;
  ownerId: string;
  applicantName: string;
  applicantEmail: string;
  businessName: string;
  category: PartnerCategory;
  zone: string;
  hours: string;
  contactInfo: string;
  summary: string;
  tier: PartnerTier;
  presenceType: PartnerPresenceType;
  websiteUrl?: string;
  whatsappPhone?: string;
  campusLocationId?: string;
  formattedAddress?: string;
  latitude?: number;
  longitude?: number;
  googlePlaceId?: string;
  coverImage?: string;
  requestedDurationDays?: PartnerDurationDays;
  paymentMethod?: PartnerPaymentMethod;
  paymentTiming?: PartnerPaymentTiming;
  paymentNote?: string;
  quotedAmountNgn?: number;
  status: PartnerRequestStatus;
  createdAtLabel?: string;
}

export interface PartnerListingRecord {
  id: string;
  requestId: string;
  name: string;
  category: PartnerCategory;
  zone: string;
  hours: string;
  contactInfo: string;
  summary: string;
  tier: PartnerTier;
  presenceType: PartnerPresenceType;
  websiteUrl?: string;
  whatsappPhone?: string;
  campusLocationId?: string;
  formattedAddress?: string;
  latitude?: number;
  longitude?: number;
  googlePlaceId?: string;
  coverImage?: string;
  expiresAtDate?: string;
  active: boolean;
  publishedBy: string;
}

export function isPartnerAdmin(email?: string | null): boolean {
  return Boolean(email && email.trim().toLowerCase() === ADMIN_EMAIL);
}

function makeDocId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
      : `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
}

function formatCreatedAt(val: unknown): string {
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as Timestamp).toDate === 'function') {
    return (val as Timestamp).toDate().toLocaleDateString([], {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }
  return 'Just now';
}

function todayDateStr(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysToDateString(days: number, baseDate?: string): string {
  let start = new Date();
  if (baseDate && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(baseDate)) {
    const [y, m, d] = baseDate.split('-').map(Number);
    const parsed = new Date(y, m - 1, d);
    if (parsed.getTime() > start.getTime()) {
      start = parsed;
    }
  }
  start.setDate(start.getDate() + days);
  const y = start.getFullYear();
  const m = String(start.getMonth() + 1).padStart(2, '0');
  const d = String(start.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatDateShort(dateStr: string): string {
  if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(dateStr)) return dateStr;
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function getPartnerExpiryState(expiresAtDate?: string): {
  status: 'none' | 'active' | 'expiring' | 'expired';
  daysLeft: number | null;
  label: string;
} {
  if (!expiresAtDate || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(expiresAtDate)) {
    return { status: 'none', daysLeft: null, label: 'No expiry set' };
  }
  const today = todayDateStr();
  const [ty, tm, td] = today.split('-').map(Number);
  const [ey, em, ed] = expiresAtDate.split('-').map(Number);
  const diffMs = new Date(ey, em - 1, ed).getTime() - new Date(ty, tm - 1, td).getTime();
  const daysLeft = Math.round(diffMs / (1000 * 60 * 60 * 24));
  const pretty = formatDateShort(expiresAtDate);

  if (daysLeft < 0) {
    return { status: 'expired', daysLeft, label: `Expired (${pretty})` };
  }
  if (daysLeft <= 7) {
    return {
      status: 'expiring',
      daysLeft,
      label: daysLeft === 0 ? `Expires today (${pretty})` : `Expiring in ${daysLeft}d (${pretty})`,
    };
  }
  return { status: 'active', daysLeft, label: `Expires ${pretty}` };
}

export function isPartnerListingExpired(listing: Pick<PartnerListingRecord, 'expiresAtDate'>): boolean {
  return getPartnerExpiryState(listing.expiresAtDate).status === 'expired';
}

export function normalizePartnerPhone(raw?: string | null): {
  telHref: string;
  waDigits: string;
  display: string;
} | null {
  if (!raw) return null;
  const cleaned = raw.trim();
  const match = cleaned.match(/(\+?234[\s\-()]?\d{3}[\s\-()]?\d{3}[\s\-()]?\d{4}|0[789][01]\d[\s\-()]?\d{3}[\s\-()]?\d{4}|\+?\d[\d\s\-()]{8,16}\d)/);
  if (!match) return null;

  const digits = match[0].replace(/\D/g, '');
  if (digits.length < 10 || digits.length > 15) return null;

  let waDigits = digits;
  let telHref = `tel:${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) {
    waDigits = `234${digits.slice(1)}`;
    telHref = `tel:+${waDigits}`;
  } else if (digits.startsWith('234') && digits.length === 13) {
    telHref = `tel:+${digits}`;
  } else if (match[0].startsWith('+')) {
    telHref = `tel:+${digits}`;
  }

  return { telHref, waDigits, display: match[0].trim() };
}

export function buildPartnerWhatsAppUrl(
  businessName: string,
  waDigits: string,
): string {
  const msg = `Hello ${businessName}, I found your business on ChatOAU and would like to make an enquiry.`;
  return `https://wa.me/${waDigits}?text=${encodeURIComponent(msg)}`;
}

export function sortPartnerListings<T extends Pick<PartnerListingRecord, 'tier' | 'name'>>(
  list: T[],
): T[] {
  return [...list].sort((a, b) => {
    const aRank = a.tier === 'featured' ? 0 : 1;
    const bRank = b.tier === 'featured' ? 0 : 1;
    if (aRank !== bRank) return aRank - bRank;
    return a.name.localeCompare(b.name);
  });
}

export async function submitPartnerRequest(input: {
  uid: string;
  applicantName: string;
  applicantEmail: string;
  businessName: string;
  category: PartnerCategory;
  zone: string;
  hours: string;
  contactInfo: string;
  summary: string;
  tier?: PartnerTier;
  presenceType?: PartnerPresenceType;
  websiteUrl?: string;
  whatsappPhone?: string;
  campusLocationId?: string;
  formattedAddress?: string;
  latitude?: number;
  longitude?: number;
  googlePlaceId?: string;
  coverImage?: string;
  requestedDurationDays?: PartnerDurationDays;
  paymentMethod?: PartnerPaymentMethod;
  paymentTiming?: PartnerPaymentTiming;
  paymentNote?: string;
  quotedAmountNgn?: number;
}): Promise<PartnerRequestRecord> {
  const requestId = makeDocId('preq');
  const path = `partnerRequests/${requestId}`;
  const cleanEmail = (auth.currentUser?.email || input.applicantEmail).trim();
  const cleanTier: PartnerTier = input.tier === 'featured' ? 'featured' : 'standard';
  const cleanPresence: PartnerPresenceType =
    input.presenceType === 'online' || input.presenceType === 'both'
      ? input.presenceType
      : 'physical';
  const cleanWebsite = normalizeWebsiteUrl(input.websiteUrl) ?? '';
  const cleanPhone = (input.whatsappPhone ?? '').trim().slice(0, 30);
  const cleanLocationId =
    cleanPresence === 'online' ? '' : (input.campusLocationId ?? '').trim().slice(0, 64);
  const cleanFormattedAddress =
    cleanPresence === 'online' ? '' : (input.formattedAddress ?? '').trim().slice(0, 200);
  const hasValidCoords =
    cleanPresence !== 'online' &&
    typeof input.latitude === 'number' &&
    Number.isFinite(input.latitude) &&
    input.latitude >= -90 &&
    input.latitude <= 90 &&
    typeof input.longitude === 'number' &&
    Number.isFinite(input.longitude) &&
    input.longitude >= -180 &&
    input.longitude <= 180;
  const cleanPlaceId =
    cleanPresence === 'online' ? '' : (input.googlePlaceId ?? '').trim().slice(0, 256);
  const cleanCoverImage = sanitizeCoverImage(input.coverImage);
  const cleanDuration = sanitizePartnerDuration(input.requestedDurationDays) ?? 30;
  const cleanPaymentMethod = sanitizePartnerPaymentMethod(input.paymentMethod) ?? 'whatsapp';
  const cleanPaymentTiming = sanitizePartnerPaymentTiming(input.paymentTiming) ?? 'discuss_first';
  const cleanPaymentNote = (input.paymentNote ?? '').trim().slice(0, 200);
  const cleanQuotedAmount =
    typeof input.quotedAmountNgn === 'number' &&
    Number.isFinite(input.quotedAmountNgn) &&
    input.quotedAmountNgn >= 0 &&
    input.quotedAmountNgn <= 5000000
      ? Math.round(input.quotedAmountNgn)
      : undefined;

  const payload: Record<string, unknown> = {
    id: requestId,
    ownerId: input.uid,
    applicantName: input.applicantName.trim().slice(0, 80),
    applicantEmail: cleanEmail.slice(0, 254),
    businessName: input.businessName.trim().slice(0, 80),
    category: input.category,
    zone: input.zone.trim().slice(0, 60),
    hours: input.hours.trim().slice(0, 60),
    contactInfo: input.contactInfo.trim().slice(0, 120),
    summary: input.summary.trim().slice(0, 600),
    tier: cleanTier,
    presenceType: cleanPresence,
    requestedDurationDays: cleanDuration,
    paymentMethod: cleanPaymentMethod,
    paymentTiming: cleanPaymentTiming,
    status: 'pending' as const,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (cleanWebsite) payload.websiteUrl = cleanWebsite;
  if (cleanPhone) payload.whatsappPhone = cleanPhone;
  if (cleanLocationId) payload.campusLocationId = cleanLocationId;
  if (cleanFormattedAddress) payload.formattedAddress = cleanFormattedAddress;
  if (hasValidCoords) {
    payload.latitude = input.latitude;
    payload.longitude = input.longitude;
  }
  if (cleanPlaceId) payload.googlePlaceId = cleanPlaceId;
  if (cleanCoverImage) payload.coverImage = cleanCoverImage;
  if (cleanPaymentNote) payload.paymentNote = cleanPaymentNote;
  if (cleanQuotedAmount !== undefined) payload.quotedAmountNgn = cleanQuotedAmount;

  try {
    await setDoc(doc(db, 'partnerRequests', requestId), payload);
    return {
      id: requestId,
      ownerId: input.uid,
      applicantName: String(payload.applicantName),
      applicantEmail: String(payload.applicantEmail),
      businessName: String(payload.businessName),
      category: input.category,
      zone: String(payload.zone),
      hours: String(payload.hours),
      contactInfo: String(payload.contactInfo),
      summary: String(payload.summary),
      tier: cleanTier,
      presenceType: cleanPresence,
      websiteUrl: cleanWebsite || undefined,
      whatsappPhone: cleanPhone || undefined,
      campusLocationId: cleanLocationId || undefined,
      formattedAddress: cleanFormattedAddress || undefined,
      latitude: hasValidCoords ? input.latitude : undefined,
      longitude: hasValidCoords ? input.longitude : undefined,
      googlePlaceId: cleanPlaceId || undefined,
      coverImage: cleanCoverImage || undefined,
      requestedDurationDays: cleanDuration,
      paymentMethod: cleanPaymentMethod,
      paymentTiming: cleanPaymentTiming,
      paymentNote: cleanPaymentNote || undefined,
      quotedAmountNgn: cleanQuotedAmount,
      status: 'pending',
      createdAtLabel: 'Just now',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function loadMyPartnerRequests(uid: string): Promise<PartnerRequestRecord[]> {
  const path = 'partnerRequests';
  try {
    const q = query(
      collection(db, 'partnerRequests'),
      where('ownerId', '==', uid),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId ?? uid),
        applicantName: String(data.applicantName ?? ''),
        applicantEmail: String(data.applicantEmail ?? ''),
        businessName: String(data.businessName ?? ''),
        category: data.category as PartnerCategory,
        zone: String(data.zone ?? ''),
        hours: String(data.hours ?? ''),
        contactInfo: String(data.contactInfo ?? ''),
        summary: String(data.summary ?? ''),
        tier: data.tier === 'featured' ? 'featured' : 'standard',
        presenceType:
          data.presenceType === 'online' || data.presenceType === 'both'
            ? data.presenceType
            : 'physical',
        websiteUrl:
          typeof data.websiteUrl === 'string' && data.websiteUrl ? data.websiteUrl : undefined,
        whatsappPhone: typeof data.whatsappPhone === 'string' && data.whatsappPhone ? data.whatsappPhone : undefined,
        campusLocationId:
          typeof data.campusLocationId === 'string' && data.campusLocationId ? data.campusLocationId : undefined,
        formattedAddress:
          typeof data.formattedAddress === 'string' && data.formattedAddress ? data.formattedAddress : undefined,
        latitude: typeof data.latitude === 'number' && Number.isFinite(data.latitude) ? data.latitude : undefined,
        longitude: typeof data.longitude === 'number' && Number.isFinite(data.longitude) ? data.longitude : undefined,
        googlePlaceId:
          typeof data.googlePlaceId === 'string' && data.googlePlaceId ? data.googlePlaceId : undefined,
        coverImage: sanitizeCoverImage(typeof data.coverImage === 'string' ? data.coverImage : null) ?? undefined,
        requestedDurationDays: sanitizePartnerDuration(data.requestedDurationDays),
        paymentMethod: sanitizePartnerPaymentMethod(data.paymentMethod),
        paymentTiming: sanitizePartnerPaymentTiming(data.paymentTiming),
        paymentNote: typeof data.paymentNote === 'string' && data.paymentNote.trim() ? data.paymentNote.trim() : undefined,
        quotedAmountNgn: typeof data.quotedAmountNgn === 'number' && Number.isInteger(data.quotedAmountNgn) && data.quotedAmountNgn >= 0 ? data.quotedAmountNgn : undefined,
        status: (data.status as PartnerRequestStatus) ?? 'pending',
        createdAtLabel: formatCreatedAt(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function loadAllPartnerRequests(): Promise<PartnerRequestRecord[]> {
  const path = 'partnerRequests';
  try {
    const q = query(collection(db, 'partnerRequests'), orderBy('createdAt', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId ?? ''),
        applicantName: String(data.applicantName ?? ''),
        applicantEmail: String(data.applicantEmail ?? ''),
        businessName: String(data.businessName ?? ''),
        category: data.category as PartnerCategory,
        zone: String(data.zone ?? ''),
        hours: String(data.hours ?? ''),
        contactInfo: String(data.contactInfo ?? ''),
        summary: String(data.summary ?? ''),
        tier: data.tier === 'featured' ? 'featured' : 'standard',
        presenceType:
          data.presenceType === 'online' || data.presenceType === 'both'
            ? data.presenceType
            : 'physical',
        websiteUrl:
          typeof data.websiteUrl === 'string' && data.websiteUrl ? data.websiteUrl : undefined,
        whatsappPhone: typeof data.whatsappPhone === 'string' && data.whatsappPhone ? data.whatsappPhone : undefined,
        campusLocationId:
          typeof data.campusLocationId === 'string' && data.campusLocationId ? data.campusLocationId : undefined,
        formattedAddress:
          typeof data.formattedAddress === 'string' && data.formattedAddress ? data.formattedAddress : undefined,
        latitude: typeof data.latitude === 'number' && Number.isFinite(data.latitude) ? data.latitude : undefined,
        longitude: typeof data.longitude === 'number' && Number.isFinite(data.longitude) ? data.longitude : undefined,
        googlePlaceId:
          typeof data.googlePlaceId === 'string' && data.googlePlaceId ? data.googlePlaceId : undefined,
        coverImage: sanitizeCoverImage(typeof data.coverImage === 'string' ? data.coverImage : null) ?? undefined,
        requestedDurationDays: sanitizePartnerDuration(data.requestedDurationDays),
        paymentMethod: sanitizePartnerPaymentMethod(data.paymentMethod),
        paymentTiming: sanitizePartnerPaymentTiming(data.paymentTiming),
        paymentNote: typeof data.paymentNote === 'string' && data.paymentNote.trim() ? data.paymentNote.trim() : undefined,
        quotedAmountNgn: typeof data.quotedAmountNgn === 'number' && Number.isInteger(data.quotedAmountNgn) && data.quotedAmountNgn >= 0 ? data.quotedAmountNgn : undefined,
        status: (data.status as PartnerRequestStatus) ?? 'pending',
        createdAtLabel: formatCreatedAt(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function loadPartnerListings(includeInactive = false): Promise<PartnerListingRecord[]> {
  const path = 'partnerListings';
  try {
    const q = includeInactive
      ? query(collection(db, 'partnerListings'), orderBy('createdAt', 'desc'))
      : query(collection(db, 'partnerListings'), where('active', '==', true));
    const snap = await getDocs(q);
    const list: PartnerListingRecord[] = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        requestId: String(data.requestId ?? ''),
        name: String(data.name ?? ''),
        category: data.category as PartnerCategory,
        zone: String(data.zone ?? ''),
        hours: String(data.hours ?? ''),
        contactInfo: String(data.contactInfo ?? ''),
        summary: String(data.summary ?? ''),
        tier: data.tier === 'featured' ? 'featured' : 'standard',
        presenceType:
          data.presenceType === 'online' || data.presenceType === 'both'
            ? data.presenceType
            : 'physical',
        websiteUrl:
          typeof data.websiteUrl === 'string' && data.websiteUrl ? data.websiteUrl : undefined,
        whatsappPhone: typeof data.whatsappPhone === 'string' && data.whatsappPhone ? data.whatsappPhone : undefined,
        campusLocationId:
          typeof data.campusLocationId === 'string' && data.campusLocationId ? data.campusLocationId : undefined,
        formattedAddress:
          typeof data.formattedAddress === 'string' && data.formattedAddress ? data.formattedAddress : undefined,
        latitude: typeof data.latitude === 'number' && Number.isFinite(data.latitude) ? data.latitude : undefined,
        longitude: typeof data.longitude === 'number' && Number.isFinite(data.longitude) ? data.longitude : undefined,
        googlePlaceId:
          typeof data.googlePlaceId === 'string' && data.googlePlaceId ? data.googlePlaceId : undefined,
        coverImage: sanitizeCoverImage(typeof data.coverImage === 'string' ? data.coverImage : null) ?? undefined,
        expiresAtDate:
          typeof data.expiresAtDate === 'string' && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(data.expiresAtDate)
            ? data.expiresAtDate
            : undefined,
        active: Boolean(data.active),
        publishedBy: String(data.publishedBy ?? ''),
      };
    });
    return sortPartnerListings(list);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function approveAndPublishPartnerRequest(
  req: PartnerRequestRecord,
  adminUid: string,
  options?: { tier?: PartnerTier; durationDays?: number },
): Promise<PartnerListingRecord> {
  const listingId = `plist_${req.id}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  const path = `partnerListings/${listingId}`;
  const tier: PartnerTier = options?.tier ?? req.tier ?? 'standard';
  const durationDays = options?.durationDays ?? 30;
  const expiresAtDate = addDaysToDateString(durationDays);

  const cleanPresence: PartnerPresenceType =
    req.presenceType === 'online' || req.presenceType === 'both'
      ? req.presenceType
      : 'physical';
  const cleanWebsite = normalizeWebsiteUrl(req.websiteUrl) ?? '';

  const listingPayload: Record<string, unknown> = {
    id: listingId,
    requestId: req.id,
    name: req.businessName.trim().slice(0, 80),
    category: req.category,
    zone: req.zone.trim().slice(0, 60),
    hours: req.hours.trim().slice(0, 60),
    contactInfo: req.contactInfo.trim().slice(0, 120),
    summary: req.summary.trim().slice(0, 600),
    tier,
    presenceType: cleanPresence,
    expiresAtDate,
    active: true,
    publishedBy: adminUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (cleanWebsite) {
    listingPayload.websiteUrl = cleanWebsite;
  }
  if (req.whatsappPhone?.trim()) {
    listingPayload.whatsappPhone = req.whatsappPhone.trim().slice(0, 30);
  }
  if (cleanPresence !== 'online' && req.campusLocationId?.trim()) {
    listingPayload.campusLocationId = req.campusLocationId.trim().slice(0, 64);
  }
  const hasCoords =
    cleanPresence !== 'online' &&
    typeof req.latitude === 'number' &&
    Number.isFinite(req.latitude) &&
    req.latitude >= -90 &&
    req.latitude <= 90 &&
    typeof req.longitude === 'number' &&
    Number.isFinite(req.longitude) &&
    req.longitude >= -180 &&
    req.longitude <= 180;
  if (cleanPresence !== 'online' && req.formattedAddress?.trim()) {
    listingPayload.formattedAddress = req.formattedAddress.trim().slice(0, 200);
  }
  if (hasCoords) {
    listingPayload.latitude = req.latitude;
    listingPayload.longitude = req.longitude;
  }
  if (cleanPresence !== 'online' && req.googlePlaceId?.trim()) {
    listingPayload.googlePlaceId = req.googlePlaceId.trim().slice(0, 256);
  }
  const cleanCoverImage = sanitizeCoverImage(req.coverImage);
  if (cleanCoverImage) {
    listingPayload.coverImage = cleanCoverImage;
  }

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'partnerListings', listingId), listingPayload);
    batch.update(doc(db, 'partnerRequests', req.id), {
      status: 'approved',
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    return {
      id: listingId,
      requestId: req.id,
      name: req.businessName,
      category: req.category,
      zone: req.zone,
      hours: req.hours,
      contactInfo: req.contactInfo,
      summary: req.summary,
      tier,
      presenceType: cleanPresence,
      websiteUrl: cleanWebsite || undefined,
      whatsappPhone: req.whatsappPhone,
      campusLocationId: cleanPresence !== 'online' ? req.campusLocationId : undefined,
      formattedAddress: cleanPresence !== 'online' ? req.formattedAddress : undefined,
      latitude: hasCoords ? req.latitude : undefined,
      longitude: hasCoords ? req.longitude : undefined,
      googlePlaceId: cleanPresence !== 'online' ? req.googlePlaceId : undefined,
      coverImage: cleanCoverImage || undefined,
      expiresAtDate,
      active: true,
      publishedBy: adminUid,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function renewPartnerListing(
  listingId: string,
  currentExpiry?: string,
  days = 30,
): Promise<string> {
  const path = `partnerListings/${listingId}`;
  const nextExpiry = addDaysToDateString(days, currentExpiry);
  try {
    await updateDoc(doc(db, 'partnerListings', listingId), {
      expiresAtDate: nextExpiry,
      active: true,
      updatedAt: serverTimestamp(),
    });
    return nextExpiry;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updatePartnerListingTier(
  listingId: string,
  nextTier: PartnerTier,
): Promise<void> {
  const path = `partnerListings/${listingId}`;
  try {
    await updateDoc(doc(db, 'partnerListings', listingId), {
      tier: nextTier,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updatePartnerListingCoverImage(
  listingId: string,
  coverImage: string,
): Promise<string> {
  const path = `partnerListings/${listingId}`;
  const cleanCover = sanitizeCoverImage(coverImage);
  if (!cleanCover) {
    throw new Error('Invalid or oversized image.');
  }
  try {
    await updateDoc(doc(db, 'partnerListings', listingId), {
      coverImage: cleanCover,
      updatedAt: serverTimestamp(),
    });
    return cleanCover;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function rejectPartnerRequest(requestId: string): Promise<void> {
  const path = `partnerRequests/${requestId}`;
  try {
    await updateDoc(doc(db, 'partnerRequests', requestId), {
      status: 'rejected',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deletePartnerRequest(requestId: string): Promise<void> {
  const path = `partnerRequests/${requestId}`;
  try {
    await deleteDoc(doc(db, 'partnerRequests', requestId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function togglePartnerListingActive(
  listingId: string,
  nextActive: boolean,
): Promise<void> {
  const path = `partnerListings/${listingId}`;
  try {
    await updateDoc(doc(db, 'partnerListings', listingId), {
      active: nextActive,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deletePartnerListing(listingId: string): Promise<void> {
  const path = `partnerListings/${listingId}`;
  try {
    await deleteDoc(doc(db, 'partnerListings', listingId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
