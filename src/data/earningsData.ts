export interface SupportOption {
  id: string;
  title: string;
  amountNgn: number;
  summary: string;
}

export const MIN_EARNINGS_NGN = 500;
export const MAX_EARNINGS_NGN = 500000;
export const BUILDER_EMAIL = 'ibrahimglory14@gmail.com';

export const EARNINGS_TIERS: SupportOption[] = [
  {
    id: 'support-500',
    title: 'Support ChatOAU Hosting',
    amountNgn: 500,
    summary: 'Voluntary contribution to keep ChatOAU fast, free, and online for Great Ife students.',
  },
];
