import { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  MapPin,
  MessageCircle,
  Sparkles,
  Store,
} from 'lucide-react';
import {
  buildPartnerWhatsAppUrl,
  normalizePartnerPhone,
  sanitizeCoverImage,
} from '../services/partnerStorage';
import { recordPartnerClick } from '../services/partnerStatsStorage';
import type { MapNavigationRequest, SponsoredPartnerSummary } from '../types';

interface CampusSponsorSlotProps {
  partners: SponsoredPartnerSummary[];
  onOpenSupport: (tierId?: string) => void;
  onOpenMapRoute: (req: MapNavigationRequest) => void;
}

function getSafeExternalUrl(raw?: string): string | null {
  if (!raw?.trim()) return null;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

export default function CampusSponsorSlot({
  partners,
  onOpenSupport,
  onOpenMapRoute,
}: CampusSponsorSlotProps) {
  const ordered = useMemo(() => {
    const featured = partners.filter((p) => p.tier === 'featured');
    const standard = partners.filter((p) => p.tier !== 'featured');
    return [...featured, ...standard];
  }, [partners]);

  const [index, setIndex] = useState(0);

  if (ordered.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-[#C89B2B]/55 dark:border-amber-500/40 bg-[#FFFDF7] dark:bg-amber-950/15 px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[#0F2942] text-[#C89B2B] flex items-center justify-center shrink-0 mt-0.5">
            <Store className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold text-[#0F2942] dark:text-amber-200">
              Promote Your Business on ChatOAU
            </p>
            <p className="text-[11px] text-[#4B5563] dark:text-slate-300 mt-0.5 leading-snug">
              Reach Great Ife students daily with your shop photo or flyer, WhatsApp link &amp; Map pin. Sponsorship helps keep ChatOAU free.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onOpenSupport('partner')}
          className="min-h-[38px] px-3.5 rounded-xl bg-[#0F2942] hover:bg-[#173B5E] dark:bg-[#C89B2B] dark:hover:bg-[#B88D22] text-white dark:text-[#0F2942] text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
        >
          List Your Business
        </button>
      </div>
    );
  }

  const activeIndex = index % ordered.length;
  const partner = ordered[activeIndex];
  const cover = sanitizeCoverImage(partner.coverImage);
  const parsedPhone = normalizePartnerPhone(partner.whatsappPhone ?? partner.contactInfo);
  const waUrl = parsedPhone ? buildPartnerWhatsAppUrl(partner.name, parsedPhone.waDigits) : null;
  const webUrl = getSafeExternalUrl(partner.websiteUrl);
  const canOpenMap =
    partner.presenceType !== 'online' &&
    (Boolean(partner.campusLocationId) ||
      (typeof partner.latitude === 'number' && typeof partner.longitude === 'number'));

  return (
    <div className="rounded-2xl border border-[#0F2942]/12 dark:border-slate-700 bg-[#FAF9F5] dark:bg-slate-800/60 overflow-hidden">
      <div className="px-3.5 py-2 border-b border-[#0F2942]/8 dark:border-slate-700/70 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Sparkles className="w-3.5 h-3.5 text-[#C89B2B] shrink-0" />
          <span className="text-[11px] font-semibold text-[#0F2942] dark:text-amber-300 truncate">
            {partner.tier === 'featured' ? 'Featured Campus Partner' : 'Sponsored Campus Spot'}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {ordered.length > 1 && (
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                aria-label="Previous sponsor"
                onClick={() => setIndex((prev) => (prev - 1 + ordered.length) % ordered.length)}
                className="w-6 h-6 rounded-lg hover:bg-[#0F2942]/8 dark:hover:bg-slate-700 flex items-center justify-center text-[#0F2942] dark:text-slate-200 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="text-[10px] tabular-nums text-[#6B7280] dark:text-slate-400 px-0.5">
                {activeIndex + 1}/{ordered.length}
              </span>
              <button
                type="button"
                aria-label="Next sponsor"
                onClick={() => setIndex((prev) => (prev + 1) % ordered.length)}
                className="w-6 h-6 rounded-lg hover:bg-[#0F2942]/8 dark:hover:bg-slate-700 flex items-center justify-center text-[#0F2942] dark:text-slate-200 cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={() => onOpenSupport('partner')}
            className="text-[11px] font-semibold text-[#008751] dark:text-emerald-400 hover:underline whitespace-nowrap cursor-pointer"
          >
            Advertise
          </button>
        </div>
      </div>

      <div className="p-3.5 flex items-start gap-3">
        {cover ? (
          <img
            src={cover}
            alt={partner.name}
            className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl object-cover border border-[#0F2942]/10 dark:border-slate-700 shrink-0 bg-white dark:bg-slate-900"
            loading="lazy"
          />
        ) : (
          <div className="w-12 h-12 rounded-xl bg-[#0F2942] text-[#C89B2B] flex items-center justify-center shrink-0">
            <Store className="w-5 h-5" />
          </div>
        )}

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <h3 className="text-sm font-bold text-[#0F2942] dark:text-white truncate">
              {partner.name}
            </h3>
            <span className="text-[11px] text-[#6B7280] dark:text-slate-400 truncate">
              {partner.category} · {partner.zone}
            </span>
          </div>
          {partner.summary && (
            <p className="text-xs text-[#4B5563] dark:text-slate-300 mt-1 line-clamp-2 leading-snug">
              {partner.summary}
            </p>
          )}
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            {waUrl && (
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => recordPartnerClick(partner.id, 'whatsapp')}
                className="min-h-[32px] px-2.5 rounded-lg bg-[#008751] hover:bg-[#007043] text-white text-[11px] font-semibold inline-flex items-center gap-1 transition-colors"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                WhatsApp
              </a>
            )}
            {canOpenMap && (
              <button
                type="button"
                onClick={() => {
                  recordPartnerClick(partner.id, 'map');
                  const hasCoords =
                    typeof partner.latitude === 'number' &&
                    typeof partner.longitude === 'number' &&
                    Number.isFinite(partner.latitude) &&
                    Number.isFinite(partner.longitude);
                  if (hasCoords) {
                    onOpenMapRoute({
                      useGpsOrigin: true,
                      customPin: {
                        id: partner.id || partner.name,
                        title: partner.name,
                        subtitle: `Sponsored · ${partner.category}`,
                        address: partner.formattedAddress || partner.contactInfo || partner.zone,
                        coords: { lat: partner.latitude!, lng: partner.longitude! },
                        googlePlaceId: partner.googlePlaceId,
                        whatsappPhone: partner.whatsappPhone,
                        websiteUrl: webUrl ?? undefined,
                        isPartner: true,
                      },
                    });
                  } else if (partner.campusLocationId) {
                    onOpenMapRoute({
                      toId: partner.campusLocationId,
                      useGpsOrigin: true,
                    });
                  }
                }}
                className="min-h-[32px] px-2.5 rounded-lg border border-[#0F2942]/18 dark:border-slate-600 bg-white dark:bg-slate-900 hover:bg-[#F1EFEA] dark:hover:bg-slate-800 text-[#0F2942] dark:text-slate-100 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
              >
                <MapPin className="w-3.5 h-3.5" />
                Map Pin
              </button>
            )}
            {webUrl && (
              <a
                href={webUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => recordPartnerClick(partner.id, 'website')}
                className="min-h-[32px] px-2.5 rounded-lg border border-[#0F2942]/18 dark:border-slate-600 bg-white dark:bg-slate-900 hover:bg-[#F1EFEA] dark:hover:bg-slate-800 text-[#0F2942] dark:text-slate-100 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Visit
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
