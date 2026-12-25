export interface EarningsTier {
  id: string;
  title: string;
  amountNgn: number;
  cadence: string;
  audience: string;
  summary: string;
  deliverables: string[];
}

export const MIN_AMOUNT_NGN = 500;
export const MAX_AMOUNT_NGN = 500000;
export const BUILDER_EMAIL = 'ibrahimglory14@gmail.com';

export const EARNINGS_TIERS: EarningsTier[] = [
  {
    id: 'support-500',
    title: 'Support ChatOAU Hosting',
    amountNgn: 500,
    cadence: 'Voluntary tip',
    audience: 'Students & Alumni',
    summary: 'Voluntary contribution to help keep ChatOAU fast, free, and online for Great Ife students.',
    deliverables: [
      'Helps cover server hosting and AI response capacity',
      'All ChatOAU features remain completely free for every student',
    ],
  },
];

const ALLOWED_EXTERNAL_PAYMENT_HOSTS = new Set([
  'paystack.com',
  'checkout.paystack.com',
  'paystack.shop',
  'flutterwave.com',
  'selar.co',
  'selar.com',
]);

function getValidatedPaymentPageUrl(): string | null {
  const raw = process.env.PAYSTACK_PAYMENT_URL?.trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    const isAllowed =
      ALLOWED_EXTERNAL_PAYMENT_HOSTS.has(host) || host.endsWith('.paystack.com');
    return isAllowed ? parsed.toString() : null;
  } catch {
    return null;
  }
}

function getWhatsappContact(): string | null {
  const digits = process.env.SUPPORT_WHATSAPP?.replace(/\D/g, '') ?? '';
  if (digits.length < 10 || digits.length > 15) return null;
  return digits;
}

function resolveSafeCallbackUrl(requestOrigin?: string): string | undefined {
  const configured = process.env.APP_URL?.trim();
  const candidate = configured || requestOrigin?.trim();
  if (!candidate) return undefined;
  try {
    const parsed = new URL(candidate);
    const isLocalHost = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
    if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && isLocalHost)) {
      return undefined;
    }
    return `${parsed.origin}/?payment=verify`;
  } catch {
    return undefined;
  }
}

function getBankTransferDetails(): {
  bankName: string;
  accountNumber: string;
  accountName: string;
} | null {
  const bankName = process.env.SUPPORT_BANK_NAME?.trim() ?? '';
  const accountNumber = process.env.SUPPORT_ACCOUNT_NUMBER?.replace(/\D/g, '') ?? '';
  const accountName = process.env.SUPPORT_ACCOUNT_NAME?.trim() ?? '';
  if (!bankName || accountNumber.length < 10 || !accountName) return null;
  return {
    bankName: bankName.slice(0, 60),
    accountNumber: accountNumber.slice(0, 12),
    accountName: accountName.slice(0, 80),
  };
}

export function getPublicPayConfig() {
  const secretKey = process.env.PAYSTACK_SECRET_KEY?.trim();
  const paymentPageUrl = getValidatedPaymentPageUrl();
  const whatsappDigits = getWhatsappContact();
  const bankTransfer = getBankTransferDetails();

  return {
    paystackReady: Boolean(secretKey),
    paymentPageUrl,
    whatsappDigits,
    bankTransfer,
    supportEmail: BUILDER_EMAIL,
    minAmountNgn: MIN_AMOUNT_NGN,
  };
}

export interface InitializePaymentInput {
  tierId?: string;
  customAmountNgn?: number;
  email?: string;
  note?: string;
}

const PAY_RATE_WINDOW_MS = 60_000;
const PAY_RATE_MAX = 10;
const payRateBuckets = new Map<string, number[]>();

function isPayRateLimited(clientKey: string): boolean {
  const key = clientKey.slice(0, 80) || 'default';
  const now = Date.now();
  const prev = payRateBuckets.get(key) ?? [];
  const recent = prev.filter((ts) => now - ts < PAY_RATE_WINDOW_MS);
  if (recent.length >= PAY_RATE_MAX) {
    payRateBuckets.set(key, recent);
    return true;
  }
  recent.push(now);
  if (payRateBuckets.size > 500) {
    const firstKey = payRateBuckets.keys().next().value;
    if (firstKey !== undefined) payRateBuckets.delete(firstKey);
  }
  payRateBuckets.set(key, recent);
  return false;
}

export async function handleInitializePayment(
  input: InitializePaymentInput,
  requestOrigin?: string,
  clientKey = 'default',
): Promise<{ status: number; body: Record<string, unknown> }> {
  if (isPayRateLimited(clientKey)) {
    return {
      status: 429,
      body: { error: 'Too many checkout attempts. Please wait a minute and try again.' },
    };
  }
  const secretKey = process.env.PAYSTACK_SECRET_KEY?.trim();
  if (!secretKey) {
    return {
      status: 503,
      body: {
        error:
          'Online card/transfer checkout is not active yet because PAYSTACK_SECRET_KEY is not configured. Use the Paystack Payment Link or direct builder contact option.',
      },
    };
  }

  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  if (!email || email.length > 254 || !emailRegex.test(email)) {
    return {
      status: 400,
      body: { error: 'Please enter a valid email address for your Paystack receipt.' },
    };
  }

  const tierId = typeof input.tierId === 'string' ? input.tierId.trim() : 'support-500';
  let amountNgn: number;
  let tierTitle = 'Custom ChatOAU Support';

  if (tierId === 'custom') {
    const parsedAmount = Number(input.customAmountNgn);
    if (
      !Number.isFinite(parsedAmount) ||
      !Number.isInteger(parsedAmount) ||
      parsedAmount < MIN_AMOUNT_NGN ||
      parsedAmount > MAX_AMOUNT_NGN
    ) {
      return {
        status: 400,
        body: {
          error: `Please enter a whole Naira amount between ₦${MIN_AMOUNT_NGN.toLocaleString()} and ₦${MAX_AMOUNT_NGN.toLocaleString()}.`,
        },
      };
    }
    amountNgn = parsedAmount;
  } else {
    const matchedTier = EARNINGS_TIERS.find((t) => t.id === tierId);
    if (!matchedTier) {
      return {
        status: 400,
        body: { error: 'Selected support or listing tier is not recognized.' },
      };
    }
    amountNgn = matchedTier.amountNgn;
    tierTitle = matchedTier.title;
  }

  const cleanNote =
    typeof input.note === 'string' ? input.note.trim().slice(0, 160) : '';
  const amountKobo = amountNgn * 100;
  const callbackUrl = resolveSafeCallbackUrl(requestOrigin);

  try {
    const response = await fetch('https://api.paystack.co/transaction/initialize', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email,
        amount: amountKobo,
        currency: 'NGN',
        ...(callbackUrl ? { callback_url: callbackUrl } : {}),
        metadata: {
          app: 'ChatOAU',
          builder: 'Ibrahim Glory Bosede',
          tierId,
          tierTitle,
          note: cleanNote,
        },
      }),
    });

    const data = (await response.json()) as {
      status?: boolean;
      message?: string;
      data?: {
        authorization_url?: string;
        reference?: string;
      };
    };

    if (!response.ok || !data.status || !data.data?.authorization_url) {
      return {
        status: response.status >= 400 && response.status < 500 ? response.status : 502,
        body: {
          error: data.message || 'Unable to start Paystack checkout right now.',
        },
      };
    }

    let safeCheckoutUrl: string;
    try {
      const parsed = new URL(data.data.authorization_url);
      if (
        parsed.protocol !== 'https:' ||
        (!parsed.hostname.endsWith('paystack.com') && parsed.hostname !== 'checkout.paystack.com')
      ) {
        return {
          status: 502,
          body: { error: 'Unexpected checkout URL received from payment provider.' },
        };
      }
      safeCheckoutUrl = parsed.toString();
    } catch {
      return {
        status: 502,
        body: { error: 'Invalid checkout URL received from payment provider.' },
      };
    }

    return {
      status: 200,
      body: {
        authorizationUrl: safeCheckoutUrl,
        reference: data.data.reference ?? '',
        amountNgn,
        tierTitle,
      },
    };
  } catch {
    return {
      status: 502,
      body: { error: 'Network error connecting to Paystack. Please try again.' },
    };
  }
}

export async function handleVerifyPayment(
  reference: string,
): Promise<{ status: number; body: Record<string, unknown> }> {
  const secretKey = process.env.PAYSTACK_SECRET_KEY?.trim();
  if (!secretKey) {
    return {
      status: 503,
      body: { error: 'Paystack verification is not configured on the server.' },
    };
  }

  const trimmedRef = reference.trim();
  if (!/^[a-zA-Z0-9._-]{6,100}$/.test(trimmedRef)) {
    return {
      status: 400,
      body: { error: 'Invalid payment reference format.' },
    };
  }

  try {
    const response = await fetch(
      `https://api.paystack.co/transaction/verify/${encodeURIComponent(trimmedRef)}`,
      {
        headers: {
          Authorization: `Bearer ${secretKey}`,
        },
      },
    );

    const payload = (await response.json()) as {
      status?: boolean;
      message?: string;
      data?: {
        status?: string;
        amount?: number;
        reference?: string;
        paid_at?: string;
        channel?: string;
        metadata?: {
          tierTitle?: string;
          tierId?: string;
        };
      };
    };

    if (!response.ok || !payload.status || !payload.data) {
      return {
        status: 400,
        body: { error: payload.message || 'Unable to verify payment reference.' },
      };
    }

    const amountKobo = Number(payload.data.amount ?? 0);
    const verified = payload.data.status === 'success' && amountKobo >= MIN_AMOUNT_NGN * 100;

    return {
      status: 200,
      body: {
        verified,
        status: payload.data.status ?? 'unknown',
        amountNgn: Math.round(amountKobo / 100),
        reference: payload.data.reference ?? trimmedRef,
        paidAt: payload.data.paid_at ?? null,
        channel: payload.data.channel ?? null,
        tierTitle: payload.data.metadata?.tierTitle ?? 'ChatOAU Support',
      },
    };
  } catch {
    return {
      status: 502,
      body: { error: 'Unable to verify payment with Paystack right now.' },
    };
  }
}
