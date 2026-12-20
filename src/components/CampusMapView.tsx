import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import {
  APILoadingStatus,
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  useAdvancedMarkerRef,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  ArrowLeftRight,
  Building2,
  Bus,
  Clock,
  ExternalLink,
  Footprints,
  Globe,
  GraduationCap,
  HeartPulse,
  Home,
  Layers,
  LocateFixed,
  MapPin,
  MessageCircle,
  MessageSquare,
  Navigation,
  RefreshCw,
  Search,
  Sparkles,
  Star,
  Store,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import {
  CAMPUS_LOCATIONS,
  CATEGORY_LABELS,
  ILE_IFE_OAU_BOUNDS,
  LOCATION_GPS_COORDS,
  OAU_CAMPUS_BOUNDS,
  OAU_CENTER,
  computeCampusRoute,
  computeCampusRouteFromGps,
  findNearestCampusLocation,
  getCompassBearing,
  getDistanceMeters,
  type CampusLocation,
  type LocationCategory,
} from '../data/oauCampusData';
import { normalizePartnerPhone, buildPartnerWhatsAppUrl } from '../services/partnerStorage';
import type { GpsStatus, UserCoordinates } from '../hooks/useUserLocation';
import type {
  AttachedContext,
  CustomMapPin,
  MapNavigationRequest,
  SponsoredPartnerSummary,
} from '../types';

const GPS_ORIGIN_ID = '__gps__';
const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() ?? '';

interface CampusMapViewProps {
  initialRouteRequest: MapNavigationRequest | null;
  onConsumeRouteRequest: () => void;
  onAskChat: (context: AttachedContext, prompt?: string) => void;
  gpsCoords: UserCoordinates | null;
  gpsStatus: GpsStatus;
  gpsNearest: { location: CampusLocation; distanceMeters: number } | null;
  gpsError: string | null;
  onRequestGps: () => void;
  activePartners?: SponsoredPartnerSummary[];
}

export interface DiscoveredCampusPlace {
  id: string; // prefixed with 'gplace:'
  placeId: string;
  name: string;
  address: string;
  coords: { lat: number; lng: number };
  businessStatus?: string;
  rating?: number;
  userRatingCount?: number;
  googleMapsURI?: string;
  primaryType?: string;
  isRestaurant: boolean;
}

type MapFilterCategory = 'all' | 'restaurants' | LocationCategory;

const FILTER_OPTIONS: Array<{ id: MapFilterCategory; label: string }> = [
  { id: 'all', label: 'All OAU Spots' },
  { id: 'restaurants', label: 'Restaurants & Buka' },
  { id: 'academic', label: 'Faculties' },
  { id: 'admin', label: 'Admin' },
  { id: 'hostel', label: 'Hostels' },
  { id: 'student_life', label: 'Campus Life' },
  { id: 'health_safety', label: 'Health' },
  { id: 'gate_transport', label: 'Gates' },
];

const CATEGORY_COLORS: Record<LocationCategory, string> = {
  academic: '#0F2942',
  admin: '#B45309',
  hostel: '#0F766E',
  student_life: '#9A3412',
  health_safety: '#B91C1C',
  gate_transport: '#334155',
};

function isQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return (
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('QuotaExceededError')
  );
}

function triggerQuotaBannerIfApplicable(err: unknown): void {
  if (isQuotaError(err)) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }
}

function toLatLngLiteral(
  loc: google.maps.LatLng | google.maps.LatLngLiteral | null | undefined,
): { lat: number; lng: number } | null {
  if (!loc) return null;
  const lat = typeof loc.lat === 'function' ? loc.lat() : loc.lat;
  const lng = typeof loc.lng === 'function' ? loc.lng() : loc.lng;
  if (typeof lat !== 'number' || typeof lng !== 'number' || !Number.isFinite(lat) || !Number.isFinite(lng)) {
    return null;
  }
  return { lat, lng };
}

function isInsideOauBounds(coords: { lat: number; lng: number }): boolean {
  return (
    coords.lat <= OAU_CAMPUS_BOUNDS.north &&
    coords.lat >= OAU_CAMPUS_BOUNDS.south &&
    coords.lng <= OAU_CAMPUS_BOUNDS.east &&
    coords.lng >= OAU_CAMPUS_BOUNDS.west
  );
}

function placeToDiscovered(place: google.maps.places.Place, isRestaurantHint = false): DiscoveredCampusPlace | null {
  const coords = toLatLngLiteral(place.location);
  if (!coords || !place.id) return null;
  const name = place.displayName?.trim() || 'Campus Place';
  const typeLabel = place.primaryTypeDisplayName?.trim() || '';
  const lower = `${name} ${typeLabel}`.toLowerCase();
  const isRestaurant =
    isRestaurantHint ||
    lower.includes('restaurant') ||
    lower.includes('cafe') ||
    lower.includes('food') ||
    lower.includes('bakery') ||
    lower.includes('eatery') ||
    lower.includes('buka') ||
    lower.includes('kitchen') ||
    lower.includes('grill');

  return {
    id: `gplace:${place.id}`,
    placeId: place.id,
    name,
    address: place.formattedAddress?.trim() || 'Obafemi Awolowo University, Ile-Ife',
    coords,
    businessStatus: place.businessStatus ? String(place.businessStatus) : undefined,
    rating: typeof place.rating === 'number' ? place.rating : undefined,
    userRatingCount: typeof place.userRatingCount === 'number' ? place.userRatingCount : undefined,
    googleMapsURI: place.googleMapsURI ?? undefined,
    primaryType: typeLabel || undefined,
    isRestaurant,
  };
}

function getCategoryIcon(category: LocationCategory) {
  if (category === 'academic') return GraduationCap;
  if (category === 'admin') return Building2;
  if (category === 'hostel') return Home;
  if (category === 'health_safety') return HeartPulse;
  if (category === 'gate_transport') return Bus;
  return UtensilsCrossed;
}

interface EndpointMarkerProps {
  position: { lat: number; lng: number };
  title: string;
  label: string;
  color: string;
  isSelected: boolean;
  isRouteEndpoint: boolean;
  showLabel: boolean;
  isPlace?: boolean;
  category?: LocationCategory;
  zIndex?: number;
  onSelect: () => void;
  infoContent?: {
    subtitle: string;
    detail: string;
    uri?: string;
    onSetStart: () => void;
    onNavigateHere: () => void;
  };
  infoOpen: boolean;
  onCloseInfo: () => void;
}

function CampusAdvancedMarker({
  position,
  title,
  label,
  color,
  isSelected,
  isRouteEndpoint,
  showLabel,
  isPlace,
  category,
  zIndex,
  onSelect,
  infoContent,
  infoOpen,
  onCloseInfo,
}: EndpointMarkerProps) {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const Icon = isPlace ? UtensilsCrossed : getCategoryIcon(category ?? 'student_life');

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={position}
        title={title}
        zIndex={zIndex}
        onClick={onSelect}
      >
        <div className="flex flex-col items-center -translate-y-1 group cursor-pointer">
          {showLabel && (
            <div
              className={`mb-1 px-2 py-0.5 rounded-md text-[11px] font-semibold whitespace-nowrap shadow-sm border transition-transform ${
                isSelected || isRouteEndpoint
                  ? 'bg-[#0F2942] text-white border-[#C89B2B] scale-105'
                  : isPlace
                    ? 'bg-amber-50 text-[#7C2D12] border-amber-400/80'
                    : 'bg-white/95 text-[#0F2942] border-[#0F2942]/20'
              }`}
            >
              {label}
            </div>
          )}
          <div
            className={`flex items-center justify-center rounded-full border-2 border-white shadow-md transition-transform ${
              isSelected || isRouteEndpoint ? 'w-9 h-9 scale-110 ring-2 ring-[#C89B2B]' : 'w-7 h-7 group-hover:scale-110'
            }`}
            style={{ backgroundColor: color }}
          >
            <Icon className={isSelected || isRouteEndpoint ? 'w-4 h-4 text-white' : 'w-3.5 h-3.5 text-white'} />
          </div>
        </div>
      </AdvancedMarker>

      {infoOpen && marker && infoContent && (
        <InfoWindow anchor={marker} maxWidth={260} onCloseClick={onCloseInfo}>
          <div className="p-1 space-y-1.5 text-[#111827] font-sans">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#B45309]">
              {infoContent.subtitle}
            </p>
            <h4 className="text-sm font-bold text-[#0F2942] leading-snug">{title}</h4>
            <p className="text-xs text-[#4B5563] leading-relaxed">{infoContent.detail}</p>
            <div className="flex flex-wrap gap-1.5 pt-1">
              <button
                type="button"
                onClick={infoContent.onSetStart}
                className="px-2.5 py-1 rounded-lg border border-[#0F2942]/20 text-[11px] font-semibold text-[#0F2942] hover:bg-[#F8F8F6] cursor-pointer"
              >
                I&apos;m Here
              </button>
              <button
                type="button"
                onClick={infoContent.onNavigateHere}
                className="px-2.5 py-1 rounded-lg bg-[#0F2942] text-white text-[11px] font-semibold hover:bg-[#193B5E] cursor-pointer"
              >
                Directions
              </button>
              {infoContent.uri && (
                <a
                  href={infoContent.uri}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2 py-1 rounded-lg border border-[#0F2942]/15 text-[11px] font-medium text-[#0F2942] inline-flex items-center gap-1 hover:bg-[#F8F8F6]"
                >
                  Google Maps <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

interface GoogleRouteOverlayProps {
  origin: { lat: number; lng: number } | null;
  destination: { lat: number; lng: number } | null;
  travelMode: 'WALKING' | 'DRIVING';
  active: boolean;
  onRouteComputed: (details: {
    distanceMeters: number;
    durationMillis: number;
    steps: Array<{ instruction: string; distanceMeters: number }>;
  } | null) => void;
  onRouteError: (msg: string | null) => void;
}

function GoogleRouteOverlay({
  origin,
  destination,
  travelMode,
  active,
  onRouteComputed,
  onRouteError,
}: GoogleRouteOverlayProps) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{
    key: string;
    promise: ReturnType<typeof google.maps.routes.Route.computeRoutes>;
  } | null>(null);

  const onRouteComputedRef = useRef(onRouteComputed);
  const onRouteErrorRef = useRef(onRouteError);
  const originRef = useRef(origin);
  const destinationRef = useRef(destination);

  useEffect(() => {
    onRouteComputedRef.current = onRouteComputed;
    onRouteErrorRef.current = onRouteError;
    originRef.current = origin;
    destinationRef.current = destination;
  });

  const originKey = origin ? `${origin.lat.toFixed(5)},${origin.lng.toFixed(5)}` : '';
  const destKey = destination ? `${destination.lat.toFixed(5)},${destination.lng.toFixed(5)}` : '';

  useEffect(() => {
    if (!active || !originKey || !destKey || originKey === destKey) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;
      inFlightRef.current = null;
      onRouteComputedRef.current(null);
      onRouteErrorRef.current(null);
      return;
    }

    if (!routesLib || !map) return;

    const requestKey = `${originKey}->${destKey}:${travelMode}`;
    if (lastFetchedKeyRef.current === requestKey) {
      polylinesRef.current.forEach((p) => {
        if (p.getMap() !== map) p.setMap(map);
      });
      return;
    }

    let cancelled = false;
    let activePromise: ReturnType<typeof google.maps.routes.Route.computeRoutes>;

    if (inFlightRef.current?.key === requestKey) {
      activePromise = inFlightRef.current.promise;
    } else {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];

      const request: google.maps.routes.ComputeRoutesRequest = {
        origin: originRef.current!,
        destination: destinationRef.current!,
        travelMode,
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport', 'legs'],
      };
      activePromise = routesLib.Route.computeRoutes(request);
      inFlightRef.current = { key: requestKey, promise: activePromise };
    }

    onRouteErrorRef.current(null);

    activePromise
      .then(({ routes }) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;

        const primaryRoute = routes?.[0];
        if (!primaryRoute) {
          onRouteComputedRef.current(null);
          onRouteErrorRef.current('Showing campus corridor route.');
          return;
        }

        const newPolylines = primaryRoute.createPolylines();
        newPolylines.forEach((polyline: google.maps.Polyline) => {
          polyline.setOptions({
            strokeColor: '#0F2942',
            strokeWeight: 6,
            strokeOpacity: 0.9,
          });
          polyline.setMap(map);
        });
        polylinesRef.current = newPolylines;

        if (primaryRoute.viewport) {
          map.fitBounds(primaryRoute.viewport, 60);
        }

        const extractedSteps: Array<{ instruction: string; distanceMeters: number }> = [];
        const firstLeg = primaryRoute.legs?.[0];
        if (firstLeg?.steps) {
          for (const st of firstLeg.steps) {
            if (st.instructions) {
              extractedSteps.push({
                instruction: st.instructions,
                distanceMeters: st.distanceMeters ?? 0,
              });
            }
          }
        }

        onRouteComputedRef.current({
          distanceMeters: primaryRoute.distanceMeters ?? 0,
          durationMillis: primaryRoute.durationMillis ?? 0,
          steps: extractedSteps,
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        triggerQuotaBannerIfApplicable(err);
        onRouteComputedRef.current(null);
        onRouteErrorRef.current('Using campus walkway directions.');
      });

    return () => {
      cancelled = true;
    };
  }, [active, routesLib, map, originKey, destKey, travelMode]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  return null;
}

interface ResolvedBusinessPin extends CustomMapPin {
  coords: { lat: number; lng: number };
  googleMapsURI?: string;
}

function safeHttpUrl(url?: string): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  return /^https?:\/\/.+/i.test(trimmed) ? trimmed : null;
}

function BusinessPinMarker({
  pin,
  isSelected,
  isRouteEndpoint,
  infoOpen,
  onSelect,
  onCloseInfo,
  onSetStart,
  onNavigateHere,
}: {
  pin: ResolvedBusinessPin;
  isSelected: boolean;
  isRouteEndpoint: boolean;
  infoOpen: boolean;
  onSelect: () => void;
  onCloseInfo: () => void;
  onSetStart: () => void;
  onNavigateHere: () => void;
}) {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const phone = normalizePartnerPhone(pin.whatsappPhone || pin.address);
  const websiteUrl = safeHttpUrl(pin.websiteUrl);

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={pin.coords}
        title={pin.title}
        zIndex={isSelected || isRouteEndpoint ? 60 : 45}
        onClick={onSelect}
      >
        <div className="flex flex-col items-center -translate-y-1 cursor-pointer group">
          {/* Prominent business tag directly on top of the pin */}
          <div className="mb-1 px-2.5 py-1 rounded-lg bg-[#0F2942] text-white border-2 border-[#C89B2B] text-[11px] font-bold shadow-lg whitespace-nowrap max-w-[220px] truncate">
            {pin.title}
          </div>
          <div
            className={`flex items-center justify-center rounded-full border-2 border-white shadow-lg bg-[#C89B2B] transition-transform ${
              isSelected || isRouteEndpoint ? 'w-10 h-10 scale-110 ring-2 ring-[#0F2942]' : 'w-8 h-8 group-hover:scale-110'
            }`}
          >
            <Store className="w-4 h-4 text-[#0F2942]" />
          </div>
        </div>
      </AdvancedMarker>

      {infoOpen && marker && (
        <InfoWindow anchor={marker} maxWidth={280} onCloseClick={onCloseInfo}>
          <div className="p-1 space-y-1.5 text-[#111827] font-sans">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#B45309]">
              {pin.subtitle || 'Campus Business'}
            </p>
            <h4 className="text-sm font-bold text-[#0F2942] leading-snug">{pin.title}</h4>
            <p className="text-xs text-[#4B5563] leading-relaxed">{pin.address}</p>
            <div className="flex flex-wrap gap-1.5 pt-1">
              <button
                type="button"
                onClick={onSetStart}
                className="px-2.5 py-1 rounded-lg border border-[#0F2942]/20 text-[11px] font-semibold text-[#0F2942] hover:bg-[#F8F8F6] cursor-pointer"
              >
                I&apos;m Here
              </button>
              <button
                type="button"
                onClick={onNavigateHere}
                className="px-2.5 py-1 rounded-lg bg-[#0F2942] text-white text-[11px] font-semibold hover:bg-[#193B5E] cursor-pointer"
              >
                Directions
              </button>
              {phone && (
                <a
                  href={buildPartnerWhatsAppUrl(pin.title, phone.waDigits)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-1 rounded-lg bg-[#1E605A] text-white text-[11px] font-semibold inline-flex items-center gap-1"
                >
                  <MessageCircle className="w-3 h-3" /> WhatsApp
                </a>
              )}
              {websiteUrl && (
                <a
                  href={websiteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2 py-1 rounded-lg border border-[#0F2942]/15 text-[11px] font-medium text-[#0F2942] inline-flex items-center gap-1 hover:bg-[#F8F8F6]"
                >
                  <Globe className="w-3 h-3" /> Website
                </a>
              )}
              {pin.googleMapsURI && (
                <a
                  href={pin.googleMapsURI}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2 py-1 rounded-lg border border-[#0F2942]/15 text-[11px] font-medium text-[#0F2942] inline-flex items-center gap-1 hover:bg-[#F8F8F6]"
                >
                  Google Maps <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

function CampusMapInner({
  initialRouteRequest,
  onConsumeRouteRequest,
  onAskChat,
  gpsCoords,
  gpsStatus,
  gpsNearest,
  gpsError,
  onRequestGps,
  activePartners = [],
}: CampusMapViewProps) {
  const map = useMap();
  const placesLib = useMapsLibrary('places');
  const loadingStatus = useApiLoadingStatus();

  const [mapTypeId, setMapTypeId] = useState<'roadmap' | 'hybrid'>('hybrid');
  const [currentZoom, setCurrentZoom] = useState<number>(16);
  const [selectedCategory, setSelectedCategory] = useState<MapFilterCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string>(initialRouteRequest?.toId ?? 'spider-building');
  const [infoOpenId, setInfoOpenId] = useState<string | null>(null);
  const [customBusinessPins, setCustomBusinessPins] = useState<Record<string, ResolvedBusinessPin>>({});
  const [pendingLookupPin, setPendingLookupPin] = useState<CustomMapPin | null>(null);
  const [expandedBounds, setExpandedBounds] = useState(false);

  const [fromId, setFromId] = useState<string>(
    initialRouteRequest?.useGpsOrigin
      ? GPS_ORIGIN_ID
      : (initialRouteRequest?.fromId ?? (gpsCoords ? GPS_ORIGIN_ID : 'campus-gate')),
  );
  const [toId, setToId] = useState<string>(initialRouteRequest?.toId ?? 'spider-building');
  const [routeActive, setRouteActive] = useState<boolean>(
    Boolean(initialRouteRequest?.fromId || initialRouteRequest?.useGpsOrigin),
  );
  const [travelMode, setTravelMode] = useState<'WALKING' | 'DRIVING'>('WALKING');

  const [discoveredPlaces, setDiscoveredPlaces] = useState<Record<string, DiscoveredCampusPlace>>({});
  const [placesLoading, setPlacesLoading] = useState(false);
  const [placesNote, setPlacesNote] = useState<string | null>(null);
  const [autocompleteSuggestions, setAutocompleteSuggestions] = useState<
    google.maps.places.AutocompleteSuggestion[]
  >([]);

  const [googleRouteSummary, setGoogleRouteSummary] = useState<{
    distanceMeters: number;
    durationMillis: number;
    steps: Array<{ instruction: string; distanceMeters: number }>;
  } | null>(null);
  const [googleRouteNote, setGoogleRouteNote] = useState<string | null>(null);

  const initialDiscoveryRanRef = useRef(false);
  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const lastAutocompleteKeyRef = useRef<string | null>(null);

  // Merge published partner businesses that already have saved lat/lng coordinates
  const allBusinessPins = useMemo(() => {
    const merged: Record<string, ResolvedBusinessPin> = {};
    for (const p of activePartners) {
      if (
        p.presenceType !== 'online' &&
        typeof p.latitude === 'number' &&
        typeof p.longitude === 'number' &&
        Number.isFinite(p.latitude) &&
        Number.isFinite(p.longitude)
      ) {
        const pinId = `biz:${p.id}`;
        merged[pinId] = {
          id: pinId,
          title: p.name,
          subtitle: `Sponsored · ${p.category}`,
          address: p.formattedAddress || p.contactInfo || p.zone,
          coords: { lat: p.latitude, lng: p.longitude },
          googlePlaceId: p.googlePlaceId,
          whatsappPhone: p.whatsappPhone,
          websiteUrl: p.websiteUrl,
          isPartner: true,
        };
      }
    }
    return { ...merged, ...customBusinessPins };
  }, [activePartners, customBusinessPins]);

  const focusBusinessPin = useCallback(
    (resolved: ResolvedBusinessPin) => {
      const pinId = resolved.id;
      setCustomBusinessPins((prev) => ({ ...prev, [pinId]: resolved }));
      setSelectedId(pinId);
      setInfoOpenId(pinId);
      setToId(pinId);
      if (!isInsideOauBounds(resolved.coords)) {
        setExpandedBounds(true);
      }
      if (map) {
        window.setTimeout(() => {
          map.panTo(resolved.coords);
          map.setZoom(17.5);
        }, 60);
      }
    },
    [map],
  );

  // Focus on requested location/route or custom business pin from Chat, Directory, or Admin Modal
  useEffect(() => {
    if (!initialRouteRequest) return;

    if (initialRouteRequest.customPin) {
      const rawPin = initialRouteRequest.customPin;
      const pinId = rawPin.id.startsWith('biz:') ? rawPin.id : `biz:${rawPin.id}`;
      if (rawPin.coords) {
        focusBusinessPin({
          ...rawPin,
          id: pinId,
          coords: rawPin.coords,
        });
        if (initialRouteRequest.useGpsOrigin) {
          setFromId(GPS_ORIGIN_ID);
          setRouteActive(true);
        } else if (initialRouteRequest.fromId) {
          setFromId(initialRouteRequest.fromId);
          setRouteActive(true);
        } else {
          setRouteActive(false);
        }
        setPlacesNote(`Showing ${rawPin.title} on map (${rawPin.address}).`);
      } else if (rawPin.lookupQuery || rawPin.address) {
        setPendingLookupPin({ ...rawPin, id: pinId });
        setExpandedBounds(true);
        setPlacesNote(`Locating ${rawPin.title} at "${rawPin.lookupQuery || rawPin.address}"...`);
      }
      onConsumeRouteRequest();
      return;
    }

    if (initialRouteRequest.toId) {
      setSelectedId(initialRouteRequest.toId);
      setInfoOpenId(initialRouteRequest.toId);
      setToId(initialRouteRequest.toId);
      if (initialRouteRequest.useGpsOrigin) {
        setFromId(GPS_ORIGIN_ID);
        setRouteActive(true);
      } else if (initialRouteRequest.fromId) {
        setFromId(initialRouteRequest.fromId);
        setRouteActive(true);
      } else {
        setRouteActive(false);
      }
      const coords = LOCATION_GPS_COORDS[initialRouteRequest.toId];
      if (map && coords) {
        map.panTo(coords);
        map.setZoom(17);
      }
    }
    onConsumeRouteRequest();
  }, [initialRouteRequest, map, onConsumeRouteRequest, focusBusinessPin]);

  // Auto-geocode a business pin from its free-text address if no coordinates were saved yet
  useEffect(() => {
    if (!pendingLookupPin || !placesLib) return;
    let cancelled = false;
    const rawQuery = (pendingLookupPin.lookupQuery || pendingLookupPin.address || '').trim();
    if (!rawQuery) {
      setPendingLookupPin(null);
      return;
    }
    const hasCity = /ile[\s-]?ife|oau|obafemi awolowo|osun/i.test(rawQuery);
    const textQuery = hasCity ? rawQuery : `${rawQuery}, Ile-Ife, Osun State, Nigeria`;

    setPlacesLoading(true);
    placesLib.Place.searchByText({
      textQuery,
      fields: ['displayName', 'formattedAddress', 'location', 'id', 'googleMapsURI'],
      locationBias: ILE_IFE_OAU_BOUNDS,
      maxResultCount: 1,
      language: 'en',
      region: 'ng',
    })
      .then(({ places }) => {
        if (cancelled) return;
        const first = places?.[0];
        const coords = toLatLngLiteral(first?.location);
        if (!first || !coords) {
          setPlacesNote(
            `Could not automatically pinpoint "${rawQuery}". Try editing the address with a nearby street or landmark.`,
          );
          return;
        }
        const resolvedAddress = first.formattedAddress?.trim() || pendingLookupPin.address;
        focusBusinessPin({
          ...pendingLookupPin,
          address: resolvedAddress,
          coords,
          googlePlaceId: first.id ?? pendingLookupPin.googlePlaceId,
          googleMapsURI: first.googleMapsURI ?? undefined,
        });
        setPlacesNote(`Located ${pendingLookupPin.title}: ${resolvedAddress}`);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        triggerQuotaBannerIfApplicable(err);
        setPlacesNote(`Could not look up "${rawQuery}" right now.`);
      })
      .finally(() => {
        if (!cancelled) {
          setPlacesLoading(false);
          setPendingLookupPin(null);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [pendingLookupPin, placesLib, focusBusinessPin]);

  const mergeDiscoveredPlaces = useCallback((items: DiscoveredCampusPlace[]) => {
    if (items.length === 0) return;
    setDiscoveredPlaces((prev) => {
      const next = { ...prev };
      for (const item of items) {
        if (isInsideOauBounds(item.coords)) {
          next[item.id] = item;
        }
      }
      return next;
    });
  }, []);

  // Search Google Places strictly within OAU campus
  const searchOauPlaces = useCallback(
    async (query: string, focusFirst = false) => {
      if (!placesLib) return;
      const trimmed = query.trim();
      if (!trimmed) return;

      setPlacesLoading(true);
      setPlacesNote(null);

      try {
        const { places } = await placesLib.Place.searchByText({
          textQuery: `${trimmed} Obafemi Awolowo University Ile-Ife`,
          fields: [
            'displayName',
            'formattedAddress',
            'location',
            'businessStatus',
            'googleMapsURI',
            'rating',
            'userRatingCount',
            'primaryTypeDisplayName',
          ],
          locationRestriction: OAU_CAMPUS_BOUNDS,
          maxResultCount: 10,
          language: 'en',
          region: 'ng',
        });

        const converted = (places ?? [])
          .map((p) => placeToDiscovered(p, trimmed.toLowerCase().includes('restaurant')))
          .filter((x): x is DiscoveredCampusPlace => Boolean(x));

        mergeDiscoveredPlaces(converted);

        if (converted.length > 0 && focusFirst) {
          const first = converted[0];
          setSelectedId(first.id);
          setInfoOpenId(first.id);
          setToId(first.id);
          if (map) {
            map.panTo(first.coords);
            map.setZoom(18);
          }
          setPlacesNote(`Showing ${first.name} on OAU Campus Map.`);
        } else if (converted.length === 0) {
          setPlacesNote(`No Google Places match inside OAU campus for "${trimmed}".`);
        } else {
          setPlacesNote(`Found ${converted.length} campus spot${converted.length > 1 ? 's' : ''} for "${trimmed}".`);
        }
      } catch (err: unknown) {
        triggerQuotaBannerIfApplicable(err);
        setPlacesNote('Could not fetch live place details right now.');
      } finally {
        setPlacesLoading(false);
      }
    },
    [placesLib, map, mergeDiscoveredPlaces],
  );

  // Scan OAU restaurants & dining hubs once when map loads (and on explicit tap)
  const scanCampusRestaurants = useCallback(
    async (alsoFindBetop = false) => {
      if (!placesLib) return;
      setPlacesLoading(true);
      setPlacesNote(null);

      try {
        const nearbyReq = placesLib.Place.searchNearby({
          fields: [
            'displayName',
            'formattedAddress',
            'location',
            'businessStatus',
            'googleMapsURI',
            'rating',
            'userRatingCount',
            'primaryTypeDisplayName',
          ],
          locationRestriction: {
            center: gpsCoords && isInsideOauBounds(gpsCoords) ? gpsCoords : OAU_CENTER,
            radius: 2200,
          },
          includedPrimaryTypes: [
            'restaurant',
            'cafe',
            'fast_food_restaurant',
            'meal_takeaway',
            'bakery',
          ],
          maxResultCount: 20,
          language: 'en',
          region: 'ng',
        });

        const betopReq = alsoFindBetop
          ? placesLib.Place.searchByText({
              textQuery: 'Betop Restaurant Obafemi Awolowo University Ile-Ife',
              fields: [
                'displayName',
                'formattedAddress',
                'location',
                'businessStatus',
                'googleMapsURI',
                'rating',
                'userRatingCount',
                'primaryTypeDisplayName',
              ],
              locationRestriction: OAU_CAMPUS_BOUNDS,
              maxResultCount: 5,
              language: 'en',
              region: 'ng',
            })
          : Promise.resolve({ places: [] as google.maps.places.Place[] });

        const [nearbyRes, betopRes] = await Promise.all([nearbyReq, betopReq]);
        const allPlaces = [...(betopRes.places ?? []), ...(nearbyRes.places ?? [])];
        const converted = allPlaces
          .map((p) => placeToDiscovered(p, true))
          .filter((x): x is DiscoveredCampusPlace => Boolean(x));

        mergeDiscoveredPlaces(converted);
        if (converted.length > 0) {
          setPlacesNote(
            `Loaded ${converted.length} campus restaurants & eateries on OAU map.`,
          );
        }
      } catch (err: unknown) {
        triggerQuotaBannerIfApplicable(err);
      } finally {
        setPlacesLoading(false);
      }
    },
    [placesLib, gpsCoords, mergeDiscoveredPlaces],
  );

  // Run one initial campus restaurants + Betop discovery per mount
  useEffect(() => {
    if (!placesLib || initialDiscoveryRanRef.current) return;
    initialDiscoveryRanRef.current = true;
    void scanCampusRestaurants(true);
  }, [placesLib, scanCampusRestaurants]);

  // Debounced Places Autocomplete restricted tightly to OAU campus bounds
  const trimmedSearch = searchQuery.trim();
  useEffect(() => {
    if (!placesLib || trimmedSearch.length < 2) {
      lastAutocompleteKeyRef.current = null;
      setAutocompleteSuggestions([]);
      return;
    }

    const requestKey = `${trimmedSearch}::oau`;
    if (lastAutocompleteKeyRef.current === requestKey) return;

    let cancelled = false;
    let completed = false;
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      lastAutocompleteKeyRef.current = requestKey;
      const { AutocompleteSessionToken, AutocompleteSuggestion } = placesLib;
      if (!sessionTokenRef.current) {
        sessionTokenRef.current = new AutocompleteSessionToken();
      }
      AutocompleteSuggestion.fetchAutocompleteSuggestions({
        input: trimmedSearch,
        sessionToken: sessionTokenRef.current,
        locationRestriction: OAU_CAMPUS_BOUNDS,
        includedRegionCodes: ['ng'],
        language: 'en',
        region: 'ng',
      })
        .then((res) => {
          if (cancelled) return;
          completed = true;
          setAutocompleteSuggestions(res.suggestions.slice(0, 5));
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          completed = true;
          setAutocompleteSuggestions([]);
          triggerQuotaBannerIfApplicable(err);
        });
    }, 350);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (!completed && lastAutocompleteKeyRef.current === requestKey) {
        lastAutocompleteKeyRef.current = null;
      }
    };
  }, [placesLib, trimmedSearch]);

  const handleSelectSuggestion = useCallback(
    async (suggestion: google.maps.places.AutocompleteSuggestion) => {
      if (!placesLib || !suggestion.placePrediction) return;
      const place = suggestion.placePrediction.toPlace();
      try {
        await place.fetchFields({
          fields: [
            'displayName',
            'formattedAddress',
            'location',
            'businessStatus',
            'googleMapsURI',
            'rating',
            'userRatingCount',
            'primaryTypeDisplayName',
          ],
        });
        sessionTokenRef.current = null;
        lastAutocompleteKeyRef.current = null;
        setAutocompleteSuggestions([]);

        const converted = placeToDiscovered(place);
        if (converted) {
          if (!isInsideOauBounds(converted.coords)) {
            setPlacesNote(`${converted.name} appears outside OAU campus bounds.`);
            return;
          }
          mergeDiscoveredPlaces([converted]);
          setSelectedId(converted.id);
          setInfoOpenId(converted.id);
          setToId(converted.id);
          setSearchQuery('');
          if (map) {
            map.panTo(converted.coords);
            map.setZoom(18);
          }
        }
      } catch (err: unknown) {
        triggerQuotaBannerIfApplicable(err);
      }
    },
    [placesLib, map, mergeDiscoveredPlaces],
  );

  const discoveredList = useMemo(
    () => Object.values(discoveredPlaces).sort((a, b) => a.name.localeCompare(b.name)),
    [discoveredPlaces],
  );

  const filteredCuratedLocations = useMemo(() => {
    const q = trimmedSearch.toLowerCase();
    return CAMPUS_LOCATIONS.filter((loc) => {
      const catOk =
        selectedCategory === 'all'
          ? true
          : selectedCategory === 'restaurants'
            ? loc.id === 'new-buka' || loc.id === 'old-buka-arcade' || loc.id === 'sub' || loc.id === 'central-market'
            : loc.category === selectedCategory;

      const searchOk =
        !q ||
        loc.name.toLowerCase().includes(q) ||
        loc.shortName.toLowerCase().includes(q) ||
        loc.zone.toLowerCase().includes(q) ||
        loc.services.some((s) => s.toLowerCase().includes(q)) ||
        loc.aliases.some((a) => a.toLowerCase().includes(q));
      return catOk && searchOk;
    });
  }, [selectedCategory, trimmedSearch]);

  const filteredDiscoveredPlaces = useMemo(() => {
    const q = trimmedSearch.toLowerCase();
    return discoveredList.filter((pl) => {
      const catOk =
        selectedCategory === 'all' ||
        selectedCategory === 'restaurants' ||
        (selectedCategory === 'student_life' && !pl.isRestaurant);
      const searchOk =
        !q ||
        pl.name.toLowerCase().includes(q) ||
        pl.address.toLowerCase().includes(q) ||
        (pl.primaryType?.toLowerCase().includes(q) ?? false);
      return catOk && searchOk;
    });
  }, [discoveredList, selectedCategory, trimmedSearch]);

  const getCoordsForEndpoint = useCallback(
    (id: string): { lat: number; lng: number } | null => {
      if (id === GPS_ORIGIN_ID) {
        return gpsCoords ? { lat: gpsCoords.lat, lng: gpsCoords.lng } : null;
      }
      if (id.startsWith('biz:')) {
        return allBusinessPins[id]?.coords ?? null;
      }
      if (id.startsWith('gplace:')) {
        return discoveredPlaces[id]?.coords ?? null;
      }
      return LOCATION_GPS_COORDS[id] ?? null;
    },
    [gpsCoords, discoveredPlaces, allBusinessPins],
  );

  const getNameForEndpoint = useCallback(
    (id: string): string => {
      if (id === GPS_ORIGIN_ID) return 'My Live GPS';
      if (id.startsWith('biz:')) return allBusinessPins[id]?.title ?? 'Business';
      if (id.startsWith('gplace:')) return discoveredPlaces[id]?.name ?? 'Selected Place';
      return CAMPUS_LOCATIONS.find((l) => l.id === id)?.shortName ?? 'Campus Landmark';
    },
    [discoveredPlaces, allBusinessPins],
  );

  const routeOriginCoords = useMemo(
    () => (routeActive ? getCoordsForEndpoint(fromId) : null),
    [routeActive, fromId, getCoordsForEndpoint],
  );
  const routeDestCoords = useMemo(
    () => (routeActive ? getCoordsForEndpoint(toId) : null),
    [routeActive, toId, getCoordsForEndpoint],
  );

  // Curated campus corridor fallback / OAU landmark hints
  const curatedFallbackRoute = useMemo(() => {
    if (!routeActive) return null;
    const fromCoords = getCoordsForEndpoint(fromId);
    const toCoords = getCoordsForEndpoint(toId);
    if (!fromCoords || !toCoords) return null;

    if (!fromId.startsWith('gplace:') && !toId.startsWith('gplace:') && !fromId.startsWith('biz:') && !toId.startsWith('biz:')) {
      if (fromId === GPS_ORIGIN_ID) {
        return computeCampusRouteFromGps(fromCoords.lat, fromCoords.lng, toId);
      }
      return computeCampusRoute(fromId, toId);
    }

    const nearestOrigin =
      fromId === GPS_ORIGIN_ID || fromId.startsWith('gplace:') || fromId.startsWith('biz:')
        ? findNearestCampusLocation(fromCoords.lat, fromCoords.lng).location.id
        : fromId;
    const nearestDest =
      toId.startsWith('gplace:') || toId.startsWith('biz:')
        ? findNearestCampusLocation(toCoords.lat, toCoords.lng).location.id
        : toId;
    return computeCampusRoute(nearestOrigin, nearestDest);
  }, [routeActive, fromId, toId, getCoordsForEndpoint]);

  const directDistanceMeters = useMemo(() => {
    if (!routeOriginCoords || !routeDestCoords) return 0;
    return getDistanceMeters(
      routeOriginCoords.lat,
      routeOriginCoords.lng,
      routeDestCoords.lat,
      routeDestCoords.lng,
    );
  }, [routeOriginCoords, routeDestCoords]);

  const selectedBusinessPin = useMemo(
    () => (selectedId.startsWith('biz:') ? allBusinessPins[selectedId] ?? null : null),
    [selectedId, allBusinessPins],
  );
  const selectedCurated = useMemo(
    () =>
      selectedId.startsWith('gplace:') || selectedId.startsWith('biz:')
        ? null
        : (CAMPUS_LOCATIONS.find((l) => l.id === selectedId) ?? CAMPUS_LOCATIONS[0]),
    [selectedId],
  );
  const selectedPlace = useMemo(
    () => (selectedId.startsWith('gplace:') ? discoveredPlaces[selectedId] ?? null : null),
    [selectedId, discoveredPlaces],
  );

  const businessPinList = useMemo(
    () => Object.values(allBusinessPins),
    [allBusinessPins],
  );

  const handleSelectBusinessPin = useCallback(
    (pin: ResolvedBusinessPin) => {
      setSelectedId(pin.id);
      setInfoOpenId(pin.id);
      if (!isInsideOauBounds(pin.coords)) {
        setExpandedBounds(true);
      }
      if (map) {
        map.panTo(pin.coords);
        if ((map.getZoom() ?? 16) < 16.5) map.setZoom(17.5);
      }
    },
    [map],
  );

  const handleSelectCurated = useCallback(
    (loc: CampusLocation) => {
      setSelectedId(loc.id);
      setInfoOpenId(loc.id);
      const coords = LOCATION_GPS_COORDS[loc.id];
      if (map && coords) {
        map.panTo(coords);
        if ((map.getZoom() ?? 16) < 16.5) map.setZoom(17);
      }
    },
    [map],
  );

  const handleSelectDiscovered = useCallback(
    (pl: DiscoveredCampusPlace) => {
      setSelectedId(pl.id);
      setInfoOpenId(pl.id);
      if (map) {
        map.panTo(pl.coords);
        if ((map.getZoom() ?? 16) < 16.5) map.setZoom(17.5);
      }
    },
    [map],
  );

  const handleSetAsStart = useCallback((id: string) => {
    setFromId(id);
    if (toId === id) {
      setToId(id === 'spider-building' ? 'sub' : 'spider-building');
    }
    setRouteActive(true);
    setInfoOpenId(null);
  }, [toId]);

  const handleNavigateHere = useCallback(
    (id: string) => {
      setToId(id);
      if (gpsCoords && isInsideOauBounds(gpsCoords)) {
        setFromId(GPS_ORIGIN_ID);
      } else if (fromId === id) {
        setFromId(id === 'campus-gate' ? 'sub' : 'campus-gate');
      }
      setRouteActive(true);
      setInfoOpenId(null);
    },
    [fromId, gpsCoords],
  );

  const handleSwapEndpoints = () => {
    if (fromId === GPS_ORIGIN_ID) {
      const anchor = gpsNearest?.location.id ?? 'campus-gate';
      setFromId(toId);
      setToId(anchor);
      setRouteActive(true);
      return;
    }
    setFromId(toId);
    setToId(fromId);
    setRouteActive(true);
  };

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!trimmedSearch) return;
    if (filteredCuratedLocations.length === 1 && filteredDiscoveredPlaces.length === 0) {
      handleSelectCurated(filteredCuratedLocations[0]);
      return;
    }
    void searchOauPlaces(trimmedSearch, true);
  };

  const handleFindBetop = () => {
    const existingBetop = discoveredList.find((p) => p.name.toLowerCase().includes('betop'));
    setSelectedCategory('restaurants');
    if (existingBetop) {
      handleSelectDiscovered(existingBetop);
      setPlacesNote(`Showing ${existingBetop.name} on OAU Campus Map.`);
      return;
    }
    void searchOauPlaces('Betop Restaurant', true);
  };

  const showAllLabels = currentZoom >= 16.8 || selectedCategory !== 'all';

  return (
    <div className="space-y-4">
      {/* Top OAU Filter, Search & Betop Restaurant Quick Action Strip */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#0F2942]/10 dark:border-slate-800 p-3 sm:p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-[#0F2942] dark:text-white">
              OAU Campus Map
            </h1>
            <p className="text-xs sm:text-sm text-[#6B7280] dark:text-slate-400">
              Focused strictly on Obafemi Awolowo University, Ile-Ife — faculties, hostels, restaurants &amp; live routes.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full lg:w-auto">
            <form onSubmit={handleSearchSubmit} className="relative w-full sm:w-80">
              <Search className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search Betop, New Buka, Spider, Awo..."
                className="w-full min-h-[44px] rounded-xl border border-[#0F2942]/15 dark:border-slate-700 bg-[#F8F8F6] dark:bg-slate-800 pl-10 pr-20 py-2 text-sm text-[#111827] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0F2942]/25"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setAutocompleteSuggestions([]);
                  }}
                  className="absolute right-14 top-1/2 -translate-y-1/2 min-w-[28px] min-h-[28px] flex items-center justify-center text-[#6B7280] hover:text-[#111827] cursor-pointer"
                  aria-label="Clear map search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="submit"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 px-2.5 py-1.5 rounded-lg bg-[#0F2942] text-white text-xs font-semibold hover:bg-[#193B5E] cursor-pointer"
              >
                Find
              </button>

              {/* Autocomplete Suggestions Dropdown */}
              {autocompleteSuggestions.length > 0 && (
                <ul className="absolute left-0 right-0 top-full mt-1 z-30 rounded-xl bg-white dark:bg-slate-900 border border-[#0F2942]/15 dark:border-slate-700 shadow-lg divide-y divide-[#0F2942]/10 dark:divide-slate-800 max-h-60 overflow-y-auto">
                  {autocompleteSuggestions.map((s) => {
                    const pred = s.placePrediction;
                    if (!pred) return null;
                    return (
                      <li key={pred.placeId || pred.text.text}>
                        <button
                          type="button"
                          onClick={() => void handleSelectSuggestion(s)}
                          className="w-full text-left px-3.5 py-2.5 text-xs hover:bg-[#F8F8F6] dark:hover:bg-slate-800 flex items-start gap-2 cursor-pointer"
                        >
                          <MapPin className="w-3.5 h-3.5 text-[#B45309] shrink-0 mt-0.5" />
                          <span className="text-[#111827] dark:text-slate-100 font-medium">
                            {pred.text.text}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </form>

            <button
              type="button"
              onClick={handleFindBetop}
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#9A3412] text-white text-xs font-semibold hover:bg-[#7C2D12] transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <UtensilsCrossed className="w-3.5 h-3.5" />
              Find Betop Restaurant
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {FILTER_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSelectedCategory(opt.id)}
                className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedCategory === opt.id
                    ? 'bg-[#0F2942] text-white'
                    : 'bg-[#F8F8F6] dark:bg-slate-800 text-[#4B5563] dark:text-slate-300 hover:bg-[#EFECE6]'
                }`}
              >
                {opt.label}
                {opt.id === 'restaurants' && discoveredList.length > 0
                  ? ` (${discoveredList.length + 4})`
                  : ''}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={placesLoading}
            onClick={() => void scanCampusRestaurants(true)}
            className="min-h-[36px] px-3 py-1.5 rounded-xl border border-[#0F2942]/15 dark:border-slate-700 text-xs font-semibold text-[#0F2942] dark:text-amber-300 hover:bg-[#F8F8F6] dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${placesLoading ? 'animate-spin' : ''}`} />
            {placesLoading ? 'Scanning OAU...' : 'Refresh Restaurants'}
          </button>
        </div>

        {placesNote && (
          <p className="text-xs text-[#0F2942] dark:text-amber-300 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[#C89B2B] shrink-0" />
            {placesNote}
          </p>
        )}
      </div>

      {/* Main Map Canvas + Route & Explanatory Place Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-8 rounded-2xl bg-white dark:bg-slate-900 border border-[#0F2942]/10 dark:border-slate-800 overflow-hidden flex flex-col">
          <div className="relative w-full h-[460px] sm:h-[580px] bg-[#E8E4D8] dark:bg-slate-950">
            {loadingStatus === APILoadingStatus.FAILED ||
            loadingStatus === APILoadingStatus.AUTH_FAILURE ? (
              <div className="h-full flex flex-col items-center justify-center p-6 text-center space-y-2">
                <MapPin className="w-8 h-8 text-[#B45309]" />
                <p className="text-sm font-semibold text-[#0F2942] dark:text-white">
                  Unable to load interactive Google Maps view right now.
                </p>
                <p className="text-xs text-[#6B7280] dark:text-slate-400 max-w-md">
                  You can still browse all OAU campus locations and step-by-step corridor routes in the Route Finder panel.
                </p>
              </div>
            ) : (
              <GoogleMap
                mapId="DEMO_MAP_ID"
                defaultCenter={OAU_CENTER}
                defaultZoom={16}
                minZoom={expandedBounds ? 13 : 14.5}
                maxZoom={20}
                mapTypeId={mapTypeId}
                restriction={{
                  latLngBounds: expandedBounds ? ILE_IFE_OAU_BOUNDS : OAU_CAMPUS_BOUNDS,
                  strictBounds: true,
                }}
                gestureHandling="greedy"
                streetViewControl={false}
                mapTypeControl={false}
                fullscreenControl={true}
                internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                onZoomChanged={(ev) => {
                  const z = ev.detail.zoom;
                  if (typeof z === 'number') setCurrentZoom(z);
                }}
                style={{ width: '100%', height: '100%' }}
              >
                {/* Curated OAU Campus Landmarks */}
                {filteredCuratedLocations.map((loc) => {
                  const coords = LOCATION_GPS_COORDS[loc.id];
                  if (!coords) return null;
                  const isSel = selectedId === loc.id;
                  const isEndpoint =
                    routeActive && (fromId === loc.id || toId === loc.id);
                  const color =
                    routeActive && toId === loc.id
                      ? '#C89B2B'
                      : CATEGORY_COLORS[loc.category];

                  return (
                    <CampusAdvancedMarker
                      key={loc.id}
                      position={coords}
                      title={loc.name}
                      label={loc.shortName}
                      color={color}
                      category={loc.category}
                      isSelected={isSel}
                      isRouteEndpoint={isEndpoint}
                      showLabel={showAllLabels || isSel || isEndpoint}
                      zIndex={isSel || isEndpoint ? 30 : 10}
                      onSelect={() => handleSelectCurated(loc)}
                      infoOpen={infoOpenId === loc.id}
                      onCloseInfo={() => setInfoOpenId(null)}
                      infoContent={{
                        subtitle: `${CATEGORY_LABELS[loc.category]} · ${loc.zone}`,
                        detail: loc.landmarkTip,
                        onSetStart: () => handleSetAsStart(loc.id),
                        onNavigateHere: () => handleNavigateHere(loc.id),
                      }}
                    />
                  );
                })}

                {/* Live Google Places (Betop Restaurant & OAU Eateries) */}
                {filteredDiscoveredPlaces.map((pl) => {
                  const isSel = selectedId === pl.id;
                  const isEndpoint = routeActive && (fromId === pl.id || toId === pl.id);
                  const isBetop = pl.name.toLowerCase().includes('betop');
                  return (
                    <CampusAdvancedMarker
                      key={pl.id}
                      position={pl.coords}
                      title={pl.name}
                      label={pl.name}
                      color={isBetop ? '#C2410C' : '#D97706'}
                      isPlace
                      isSelected={isSel}
                      isRouteEndpoint={isEndpoint}
                      showLabel={
                        showAllLabels ||
                        isSel ||
                        isEndpoint ||
                        isBetop
                      }
                      zIndex={isSel || isEndpoint || isBetop ? 40 : 20}
                      onSelect={() => handleSelectDiscovered(pl)}
                      infoOpen={infoOpenId === pl.id}
                      onCloseInfo={() => setInfoOpenId(null)}
                      infoContent={{
                        subtitle: pl.primaryType || 'OAU Campus Dining & Spot',
                        detail: `${pl.address}${pl.rating ? ` · ★ ${pl.rating}` : ''}`,
                        uri: pl.googleMapsURI,
                        onSetStart: () => handleSetAsStart(pl.id),
                        onNavigateHere: () => handleNavigateHere(pl.id),
                      }}
                    />
                  );
                })}

                {/* Partner & Custom Geocoded Business Pins with Top Name Tags */}
                {businessPinList.map((pin) => (
                  <BusinessPinMarker
                    key={pin.id}
                    pin={pin}
                    isSelected={selectedId === pin.id}
                    isRouteEndpoint={routeActive && (fromId === pin.id || toId === pin.id)}
                    infoOpen={infoOpenId === pin.id}
                    onSelect={() => handleSelectBusinessPin(pin)}
                    onCloseInfo={() => setInfoOpenId(null)}
                    onSetStart={() => handleSetAsStart(pin.id)}
                    onNavigateHere={() => handleNavigateHere(pin.id)}
                  />
                ))}

                {/* User Live GPS Marker */}
                {gpsCoords && (
                  <AdvancedMarker
                    position={{ lat: gpsCoords.lat, lng: gpsCoords.lng }}
                    title="Your Live GPS Location"
                    zIndex={50}
                  >
                    <div className="flex flex-col items-center -translate-y-1">
                      <div className="mb-1 px-2 py-0.5 rounded-md bg-[#2563EB] text-white text-[11px] font-bold shadow-md whitespace-nowrap">
                        You (GPS)
                      </div>
                      <div className="w-5 h-5 rounded-full bg-[#2563EB] border-2 border-white shadow-lg ring-4 ring-[#2563EB]/30" />
                    </div>
                  </AdvancedMarker>
                )}

                {/* Modern Routes API Polyline Overlay */}
                <GoogleRouteOverlay
                  origin={routeOriginCoords}
                  destination={routeDestCoords}
                  travelMode={travelMode}
                  active={routeActive}
                  onRouteComputed={setGoogleRouteSummary}
                  onRouteError={setGoogleRouteNote}
                />
              </GoogleMap>
            )}

            {/* Floating Map Layer & Recenter Controls */}
            <div className="absolute top-3 left-3 flex flex-wrap items-center gap-2 z-10">
              <button
                type="button"
                onClick={() => setMapTypeId((t) => (t === 'hybrid' ? 'roadmap' : 'hybrid'))}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border border-[#0F2942]/15 text-xs font-semibold text-[#0F2942] dark:text-white shadow-sm inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5 text-[#C89B2B]" />
                {mapTypeId === 'hybrid' ? 'Satellite + Labels' : 'Street Map'}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (map) {
                    map.panTo(OAU_CENTER);
                    map.setZoom(16);
                  }
                }}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border border-[#0F2942]/15 text-xs font-semibold text-[#0F2942] dark:text-white shadow-sm inline-flex items-center gap-1.5 cursor-pointer"
              >
                <LocateFixed className="w-3.5 h-3.5 text-[#0F2942] dark:text-amber-300" />
                Center OAU
              </button>
            </div>

            {/* Compact Map Legend */}
            <div className="hidden sm:flex absolute bottom-3 left-3 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm rounded-xl border border-[#0F2942]/10 px-3 py-1.5 text-[11px] text-[#374151] dark:text-slate-200 flex-wrap items-center gap-3 shadow-sm z-10">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#0F2942]" /> Faculties
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#0F766E]" /> Hostels
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#C2410C]" /> Restaurants
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#B45309]" /> Admin
              </span>
            </div>
          </div>

          {/* Scrollable Quick Strip of Campus Restaurants & Filtered Spots */}
          <div className="border-t border-[#0F2942]/10 dark:border-slate-800 px-3.5 py-2.5 bg-[#F8F8F6] dark:bg-slate-900 flex items-center gap-2 overflow-x-auto">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-[#6B7280] dark:text-slate-400 whitespace-nowrap shrink-0">
              Jump to:
            </span>
            {filteredDiscoveredPlaces.slice(0, 10).map((pl) => (
              <button
                key={pl.id}
                type="button"
                onClick={() => handleSelectDiscovered(pl)}
                className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-xs font-medium whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 cursor-pointer ${
                  selectedId === pl.id
                    ? 'bg-[#9A3412] text-white border-[#9A3412]'
                    : 'bg-white dark:bg-slate-800 border-amber-400/50 text-[#7C2D12] dark:text-amber-300'
                }`}
              >
                <UtensilsCrossed className="w-3 h-3" />
                {pl.name}
              </button>
            ))}
            {filteredCuratedLocations.slice(0, 12).map((loc) => (
              <button
                key={loc.id}
                type="button"
                onClick={() => handleSelectCurated(loc)}
                className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedId === loc.id
                    ? 'bg-[#0F2942] text-white border-[#0F2942]'
                    : 'bg-white dark:bg-slate-800 border-[#0F2942]/12 text-[#0F2942] dark:text-white'
                }`}
              >
                {loc.shortName}
              </button>
            ))}
          </div>
        </div>

        {/* Right Panel: Route Navigator + Selected Place/Landmark Inspector */}
        <div className="lg:col-span-4 flex flex-col gap-4">
          {/* Campus Route Finder */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#0F2942]/10 dark:border-slate-800 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold text-[#0F2942] dark:text-white flex items-center gap-2">
                <Navigation className="w-4 h-4 text-[#B8860B]" />
                OAU Route Finder
              </h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setFromId(GPS_ORIGIN_ID);
                    setRouteActive(true);
                    onRequestGps();
                  }}
                  className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
                    fromId === GPS_ORIGIN_ID && gpsCoords
                      ? 'bg-[#0F766E] text-white'
                      : 'bg-[#F8F8F6] dark:bg-slate-800 text-[#0F2942] dark:text-amber-300 border border-[#0F2942]/15 dark:border-slate-700'
                  }`}
                >
                  <LocateFixed className="w-3.5 h-3.5" />
                  {gpsStatus === 'locating' ? 'Locating...' : 'My GPS'}
                </button>
                {routeActive && (
                  <button
                    type="button"
                    onClick={() => setRouteActive(false)}
                    className="text-xs font-medium text-[#6B7280] hover:text-[#111827] dark:hover:text-white cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            {gpsError && fromId === GPS_ORIGIN_ID && (
              <p className="text-xs text-red-600 dark:text-red-400">{gpsError}</p>
            )}

            {/* Mode Toggle: Walk vs Shuttle / Drive */}
            <div className="grid grid-cols-2 gap-1.5 bg-[#F8F8F6] dark:bg-slate-800 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setTravelMode('WALKING')}
                className={`min-h-[36px] rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                  travelMode === 'WALKING'
                    ? 'bg-white dark:bg-slate-900 text-[#0F2942] dark:text-white shadow-sm'
                    : 'text-[#6B7280] dark:text-slate-400'
                }`}
              >
                <Footprints className="w-3.5 h-3.5" /> Walk
              </button>
              <button
                type="button"
                onClick={() => setTravelMode('DRIVING')}
                className={`min-h-[36px] rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                  travelMode === 'DRIVING'
                    ? 'bg-white dark:bg-slate-900 text-[#0F2942] dark:text-white shadow-sm'
                    : 'text-[#6B7280] dark:text-slate-400'
                }`}
              >
                <Bus className="w-3.5 h-3.5" /> Shuttle / Drive
              </button>
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <select
                  aria-label="Starting campus location"
                  value={fromId}
                  onChange={(e) => {
                    const val = e.target.value;
                    setFromId(val);
                    setRouteActive(true);
                    if (val === GPS_ORIGIN_ID && !gpsCoords) {
                      onRequestGps();
                    }
                  }}
                  className="flex-1 min-h-[42px] rounded-xl border border-[#0F2942]/15 dark:border-slate-700 bg-[#F8F8F6] dark:bg-slate-800 px-3 text-sm text-[#111827] dark:text-white"
                >
                  <option value={GPS_ORIGIN_ID}>
                    From: My Live GPS{gpsNearest ? ` (Near ${gpsNearest.location.shortName})` : ''}
                  </option>
                  {discoveredList.length > 0 && (
                    <optgroup label="Restaurants & Discovered Spots">
                      {discoveredList.map((pl) => (
                        <option key={pl.id} value={pl.id}>
                          From: {pl.name}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  <optgroup label="OAU Campus Landmarks">
                    {CAMPUS_LOCATIONS.map((loc) => (
                      <option key={loc.id} value={loc.id}>
                        From: {loc.shortName}
                      </option>
                    ))}
                  </optgroup>
                </select>
                <button
                  type="button"
                  onClick={handleSwapEndpoints}
                  className="min-h-[42px] min-w-[42px] rounded-xl border border-[#0F2942]/15 dark:border-slate-700 flex items-center justify-center text-[#0F2942] dark:text-slate-200 hover:bg-[#F8F8F6] dark:hover:bg-slate-800 cursor-pointer"
                  aria-label="Swap start and destination"
                >
                  <ArrowLeftRight className="w-4 h-4" />
                </button>
              </div>

              <select
                aria-label="Destination campus location"
                value={toId}
                onChange={(e) => {
                  const val = e.target.value;
                  setToId(val);
                  setSelectedId(val);
                  setRouteActive(true);
                }}
                className="w-full min-h-[42px] rounded-xl border border-[#0F2942]/15 dark:border-slate-700 bg-[#F8F8F6] dark:bg-slate-800 px-3 text-sm text-[#111827] dark:text-white"
              >
                {discoveredList.length > 0 && (
                  <optgroup label="Restaurants & Discovered Spots">
                    {discoveredList.map((pl) => (
                      <option key={pl.id} value={pl.id}>
                        To: {pl.name}
                      </option>
                    ))}
                  </optgroup>
                )}
                <optgroup label="OAU Campus Landmarks">
                  {CAMPUS_LOCATIONS.map((loc) => (
                    <option key={loc.id} value={loc.id}>
                      To: {loc.shortName}
                    </option>
                  ))}
                </optgroup>
              </select>

              {!routeActive && (
                <button
                  type="button"
                  onClick={() => {
                    if (fromId === GPS_ORIGIN_ID && !gpsCoords) {
                      onRequestGps();
                    }
                    setRouteActive(true);
                  }}
                  className="w-full min-h-[42px] rounded-xl bg-[#0F2942] text-white text-sm font-semibold hover:bg-[#193B5E] transition-colors cursor-pointer"
                >
                  Show Route on Map
                </button>
              )}
            </div>

            {routeActive && (
              <div className="pt-2 border-t border-[#0F2942]/10 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between text-sm tabular-nums">
                  <span className="font-semibold text-[#0F2942] dark:text-amber-400">
                    {googleRouteSummary
                      ? `${Math.max(1, Math.round(googleRouteSummary.durationMillis / 60000))} min (${
                          travelMode === 'DRIVING' ? 'shuttle/drive' : 'walk'
                        }) · ${
                          googleRouteSummary.distanceMeters >= 1000
                            ? `${(googleRouteSummary.distanceMeters / 1000).toFixed(2)} km`
                            : `${googleRouteSummary.distanceMeters} m`
                        }`
                      : curatedFallbackRoute
                        ? `${curatedFallbackRoute.estimatedWalkMinutes} min walk · ${curatedFallbackRoute.totalDistanceMeters} m`
                        : `~${Math.max(1, Math.round(directDistanceMeters / 75))} min · ${directDistanceMeters} m`}
                  </span>
                  <span className="text-[11px] text-[#6B7280] dark:text-slate-400">
                    {getNameForEndpoint(fromId)} → {getNameForEndpoint(toId)}
                  </span>
                </div>

                {travelMode === 'DRIVING' && (
                  <p className="text-xs text-[#4B5563] dark:text-slate-300">
                    Campus shuttles require prepaid ₦100 / ₦200 tickets from SUB or Main Gate booths (no cash).
                  </p>
                )}

                {googleRouteNote && !googleRouteSummary && (
                  <p className="text-[11px] text-[#6B7280] dark:text-slate-400">{googleRouteNote}</p>
                )}

                {googleRouteSummary && googleRouteSummary.steps.length > 0 ? (
                  <ol className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
                    {googleRouteSummary.steps.map((s, i) => (
                      <li key={i} className="text-xs text-[#374151] dark:text-slate-300 flex gap-2">
                        <span className="font-mono font-semibold text-[#0F2942] dark:text-amber-400 tabular-nums">
                          {i + 1}.
                        </span>
                        <span>
                          {s.instruction}{' '}
                          {s.distanceMeters > 0 && (
                            <span className="text-[#6B7280] tabular-nums">({s.distanceMeters} m)</span>
                          )}
                        </span>
                      </li>
                    ))}
                  </ol>
                ) : (
                  curatedFallbackRoute &&
                  curatedFallbackRoute.steps.length > 0 && (
                    <ol className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
                      {curatedFallbackRoute.steps.map((s, i) => (
                        <li key={i} className="text-xs text-[#374151] dark:text-slate-300 flex gap-2">
                          <span className="font-mono font-semibold text-[#0F2942] dark:text-amber-400 tabular-nums">
                            {i + 1}.
                          </span>
                          <span>
                            {s.instruction}{' '}
                            <span className="text-[#6B7280] tabular-nums">({s.distanceMeters} m)</span>
                          </span>
                        </li>
                      ))}
                    </ol>
                  )
                )}
              </div>
            )}
          </div>

          {/* Selected Business Pin / Place / Landmark Inspector */}
          {selectedBusinessPin ? (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#C89B2B]/50 dark:border-amber-700/60 p-4 flex-1 flex flex-col justify-between space-y-3">
              <div className="space-y-2.5">
                <p className="text-xs font-semibold text-[#B45309] dark:text-amber-400 flex items-center gap-1.5">
                  <Store className="w-3.5 h-3.5 shrink-0" />
                  {selectedBusinessPin.subtitle || 'Campus Business'}
                </p>
                <h3 className="font-display text-lg font-bold text-[#0F2942] dark:text-white">
                  {selectedBusinessPin.title}
                </h3>
                <p className="text-xs text-[#4B5563] dark:text-slate-300 flex items-start gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#C89B2B] shrink-0 mt-0.5" />
                  {selectedBusinessPin.address}
                </p>
                {(() => {
                  const nearest = findNearestCampusLocation(
                    selectedBusinessPin.coords.lat,
                    selectedBusinessPin.coords.lng,
                  );
                  const dir = getCompassBearing(
                    LOCATION_GPS_COORDS[nearest.location.id]?.lat ?? OAU_CENTER.lat,
                    LOCATION_GPS_COORDS[nearest.location.id]?.lng ?? OAU_CENTER.lng,
                    selectedBusinessPin.coords.lat,
                    selectedBusinessPin.coords.lng,
                  );
                  return (
                    <p className="text-xs text-[#6B7280] dark:text-slate-400">
                      {nearest.distanceMeters >= 1000
                        ? `~${(nearest.distanceMeters / 1000).toFixed(1)} km ${dir} of ${nearest.location.shortName}.`
                        : `~${nearest.distanceMeters} m ${dir} of ${nearest.location.shortName}.`}
                    </p>
                  );
                })()}
                {selectedBusinessPin.googleMapsURI && (
                  <a
                    href={selectedBusinessPin.googleMapsURI}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F2942] dark:text-amber-300 underline"
                  >
                    Open in Google Maps <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => handleSetAsStart(selectedBusinessPin.id)}
                  className="min-h-[42px] px-3 py-2 rounded-xl border border-[#0F2942]/20 dark:border-slate-700 text-[#0F2942] dark:text-slate-100 text-xs font-semibold hover:bg-[#F8F8F6] dark:hover:bg-slate-800 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  I&apos;m Here
                </button>
                <button
                  type="button"
                  onClick={() => handleNavigateHere(selectedBusinessPin.id)}
                  className="min-h-[42px] px-3 py-2 rounded-xl bg-[#0F2942] text-white text-xs font-semibold hover:bg-[#193B5E] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Navigation className="w-3.5 h-3.5" />
                  Route Here
                </button>
                {(() => {
                  const phone = normalizePartnerPhone(
                    selectedBusinessPin.whatsappPhone || selectedBusinessPin.address,
                  );
                  const web = safeHttpUrl(selectedBusinessPin.websiteUrl);
                  return (
                    <>
                      {phone && (
                        <a
                          href={buildPartnerWhatsAppUrl(selectedBusinessPin.title, phone.waDigits)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[40px] px-3 py-2 rounded-xl bg-[#1E605A] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          WhatsApp
                        </a>
                      )}
                      {web && (
                        <a
                          href={web}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[40px] px-3 py-2 rounded-xl border border-[#0F2942]/15 dark:border-slate-700 text-[#0F2942] dark:text-slate-100 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                        >
                          <Globe className="w-3.5 h-3.5" />
                          Website
                        </a>
                      )}
                    </>
                  );
                })()}
              </div>
            </div>
          ) : selectedPlace ? (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#0F2942]/10 dark:border-slate-800 p-4 flex-1 flex flex-col justify-between space-y-3">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-[#9A3412] dark:text-amber-400">
                    {selectedPlace.primaryType || 'OAU Restaurant & Place'}
                  </p>
                  {selectedPlace.rating && (
                    <span className="text-xs font-semibold text-[#0F2942] dark:text-white inline-flex items-center gap-1">
                      <Star className="w-3.5 h-3.5 text-[#C89B2B] fill-[#C89B2B]" />
                      {selectedPlace.rating}
                      {selectedPlace.userRatingCount ? ` (${selectedPlace.userRatingCount})` : ''}
                    </span>
                  )}
                </div>
                <h3 className="font-display text-lg font-bold text-[#0F2942] dark:text-white">
                  {selectedPlace.name}
                </h3>
                <p className="text-xs text-[#4B5563] dark:text-slate-300 flex items-start gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#9A3412] shrink-0 mt-0.5" />
                  {selectedPlace.address}
                </p>
                {(() => {
                  const nearest = findNearestCampusLocation(selectedPlace.coords.lat, selectedPlace.coords.lng);
                  const dir = getCompassBearing(
                    LOCATION_GPS_COORDS[nearest.location.id]?.lat ?? OAU_CENTER.lat,
                    LOCATION_GPS_COORDS[nearest.location.id]?.lng ?? OAU_CENTER.lng,
                    selectedPlace.coords.lat,
                    selectedPlace.coords.lng,
                  );
                  return (
                    <p className="text-xs text-[#6B7280] dark:text-slate-400">
                      Campus context: ~{nearest.distanceMeters} m {dir} of {nearest.location.shortName}.
                    </p>
                  );
                })()}
                {selectedPlace.googleMapsURI && (
                  <a
                    href={selectedPlace.googleMapsURI}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F2942] dark:text-amber-300 underline"
                  >
                    View Place Details on Google Maps <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => handleSetAsStart(selectedPlace.id)}
                  className="min-h-[42px] px-3 py-2 rounded-xl border border-[#0F2942]/20 dark:border-slate-700 text-[#0F2942] dark:text-slate-100 text-xs font-semibold hover:bg-[#F8F8F6] dark:hover:bg-slate-800 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  I&apos;m Here
                </button>
                <button
                  type="button"
                  onClick={() => handleNavigateHere(selectedPlace.id)}
                  className="min-h-[42px] px-3 py-2 rounded-xl bg-[#0F2942] text-white text-xs font-semibold hover:bg-[#193B5E] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Navigation className="w-3.5 h-3.5" />
                  Route Here
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onAskChat(
                      {
                        title: selectedPlace.name,
                        detail: selectedPlace.address,
                      },
                      `I am at ${selectedPlace.name} on OAU campus (${selectedPlace.address}). What nearby OAU landmarks, hostels, or shuttle stops are closest to me?`,
                    )
                  }
                  className="col-span-2 min-h-[42px] px-3 py-2 rounded-xl border border-[#0F2942]/15 dark:border-slate-700 text-[#0F2942] dark:text-slate-100 text-xs font-semibold hover:bg-[#F8F8F6] dark:hover:bg-slate-800 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  Ask ChatOAU About This Spot
                </button>
              </div>
            </div>
          ) : selectedCurated ? (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#0F2942]/10 dark:border-slate-800 p-4 flex-1 flex flex-col justify-between space-y-3">
              <div className="space-y-2.5">
                <p className="text-xs text-[#6B7280] dark:text-slate-400">
                  {CATEGORY_LABELS[selectedCurated.category]} · {selectedCurated.zone}
                </p>
                <h3 className="font-display text-lg font-bold text-[#0F2942] dark:text-white">
                  {selectedCurated.name}
                </h3>
                <p className="text-sm text-[#4B5563] dark:text-slate-300 leading-relaxed">
                  {selectedCurated.description}
                </p>
                <div className="pt-1 space-y-1 text-xs text-[#4B5563] dark:text-slate-300">
                  <p className="flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-[#B8860B] shrink-0" />
                    {selectedCurated.hours}
                  </p>
                  <p className="flex items-start gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-[#0F2942] dark:text-amber-400 shrink-0 mt-0.5" />
                    {selectedCurated.landmarkTip}
                  </p>
                </div>
                <p className="text-xs text-[#6B7280] dark:text-slate-400 pt-1">
                  Services: {selectedCurated.services.join(' · ')}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => handleSetAsStart(selectedCurated.id)}
                  className="min-h-[42px] px-3 py-2 rounded-xl border border-[#0F2942]/20 dark:border-slate-700 text-[#0F2942] dark:text-slate-100 text-xs font-semibold hover:bg-[#F8F8F6] dark:hover:bg-slate-800 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  I&apos;m Here
                </button>
                <button
                  type="button"
                  onClick={() => handleNavigateHere(selectedCurated.id)}
                  className="min-h-[42px] px-3 py-2 rounded-xl bg-[#0F2942] text-white text-xs font-semibold hover:bg-[#193B5E] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Navigation className="w-3.5 h-3.5" />
                  Route Here
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onAskChat(
                      {
                        title: selectedCurated.name,
                        detail: `${selectedCurated.zone} · ${selectedCurated.hours}`,
                        locationId: selectedCurated.id,
                      },
                      `Tell me more about ${selectedCurated.name}, what students use it for, and how to get there from SUB.`,
                    )
                  }
                  className="col-span-2 min-h-[42px] px-3 py-2 rounded-xl border border-[#0F2942]/15 dark:border-slate-700 text-[#0F2942] dark:text-slate-100 text-xs font-semibold hover:bg-[#F8F8F6] dark:hover:bg-slate-800 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  Ask ChatOAU
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export default function CampusMapView(props: CampusMapViewProps) {
  if (!MAPS_API_KEY) {
    return (
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#0F2942]/10 dark:border-slate-800 p-6 text-center space-y-2">
        <MapPin className="w-8 h-8 text-[#B45309] mx-auto" />
        <h2 className="font-display text-lg font-bold text-[#0F2942] dark:text-white">
          OAU Campus Map Key Needed
        </h2>
        <p className="text-sm text-[#6B7280] dark:text-slate-400 max-w-md mx-auto">
          The Google Maps API key is not configured in this environment yet. Check your app settings to enable the interactive OAU Campus Map.
        </p>
      </div>
    );
  }

  return (
    <APIProvider
      apiKey={MAPS_API_KEY}
      libraries={['places', 'routes', 'marker']}
      language="en"
      region="NG"
    >
      <CampusMapInner {...props} />
    </APIProvider>
  );
}
