import { useCallback, useEffect, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  Map as GoogleMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { CheckCircle2, Loader2, MapPin, Search, X } from 'lucide-react';
import { ILE_IFE_OAU_BOUNDS } from '../data/oauCampusData';

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() ?? '';

export interface ResolvedBusinessLocation {
  formattedAddress: string;
  latitude: number;
  longitude: number;
  googlePlaceId?: string;
}

interface BusinessAddressPickerProps {
  businessName?: string;
  value: string;
  resolvedLocation: ResolvedBusinessLocation | null;
  error?: string;
  onChangeText: (text: string) => void;
  onResolveLocation: (loc: ResolvedBusinessLocation | null) => void;
}

function isQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return (
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('QuotaExceededError')
  );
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

function AddressPickerInner({
  businessName,
  value,
  resolvedLocation,
  error,
  onChangeText,
  onResolveLocation,
}: BusinessAddressPickerProps) {
  const placesLib = useMapsLibrary('places');
  const [suggestions, setSuggestions] = useState<google.maps.places.AutocompleteSuggestion[]>([]);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [lookingUp, setLookingUp] = useState(false);
  const [lookupMessage, setLookupMessage] = useState<{ type: 'ok' | 'warn'; text: string } | null>(null);

  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const lastQueryRef = useRef<string | null>(null);
  const suppressNextAutocompleteRef = useRef(false);

  const trimmed = value.trim();

  // Debounced Places API (New) autocomplete biased to OAU & Ile-Ife
  useEffect(() => {
    if (!placesLib || trimmed.length < 3 || suppressNextAutocompleteRef.current) {
      suppressNextAutocompleteRef.current = false;
      setSuggestions([]);
      return;
    }

    if (resolvedLocation && resolvedLocation.formattedAddress === trimmed) {
      setSuggestions([]);
      return;
    }

    if (lastQueryRef.current === trimmed) return;

    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      lastQueryRef.current = trimmed;
      const { AutocompleteSessionToken, AutocompleteSuggestion } = placesLib;
      if (!sessionTokenRef.current) {
        sessionTokenRef.current = new AutocompleteSessionToken();
      }
      AutocompleteSuggestion.fetchAutocompleteSuggestions({
        input: trimmed,
        sessionToken: sessionTokenRef.current,
        locationBias: ILE_IFE_OAU_BOUNDS,
        includedRegionCodes: ['ng'],
        language: 'en',
        region: 'ng',
      })
        .then((res) => {
          if (cancelled) return;
          const items = (res.suggestions ?? []).slice(0, 5);
          setSuggestions(items);
          setDropdownOpen(items.length > 0);
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          if (isQuotaError(err)) {
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          }
          setSuggestions([]);
        });
    }, 400);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [placesLib, trimmed, resolvedLocation]);

  const handleSelectSuggestion = useCallback(
    async (suggestion: google.maps.places.AutocompleteSuggestion) => {
      if (!suggestion.placePrediction) return;
      const place = suggestion.placePrediction.toPlace();
      setLookingUp(true);
      setLookupMessage(null);
      setDropdownOpen(false);
      try {
        await place.fetchFields({
          fields: ['displayName', 'formattedAddress', 'location', 'id'],
        });
        sessionTokenRef.current = null;
        lastQueryRef.current = null;
        const coords = toLatLngLiteral(place.location);
        if (!coords) {
          setLookupMessage({
            type: 'warn',
            text: 'Could not get exact map coordinates for that option. Try a nearby street or landmark.',
          });
          return;
        }
        const formatted = (
          place.formattedAddress?.trim() ||
          place.displayName?.trim() ||
          suggestion.placePrediction.text.text
        ).slice(0, 200);
        suppressNextAutocompleteRef.current = true;
        onChangeText(formatted);
        onResolveLocation({
          formattedAddress: formatted,
          latitude: coords.lat,
          longitude: coords.lng,
          googlePlaceId: place.id?.slice(0, 256) || undefined,
        });
        setSuggestions([]);
        setLookupMessage({ type: 'ok', text: 'Location pinned on the map.' });
      } catch (err: unknown) {
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        setLookupMessage({
          type: 'warn',
          text: 'Could not verify that address right now. You can still submit your typed address.',
        });
      } finally {
        setLookingUp(false);
      }
    },
    [onChangeText, onResolveLocation],
  );

  const handleFindLocation = useCallback(async () => {
    if (!trimmed) return;
    if (!placesLib) {
      setLookupMessage({
        type: 'warn',
        text: 'Map lookup is still loading. Try again in a moment.',
      });
      return;
    }

    setLookingUp(true);
    setLookupMessage(null);
    setDropdownOpen(false);
    setSuggestions([]);

    const hasCityHint = /ile[\s-]?ife|oau|obafemi awolowo|osun/i.test(trimmed);
    const queryText = hasCityHint ? trimmed : `${trimmed}, Ile-Ife, Osun State, Nigeria`;

    try {
      const { places } = await placesLib.Place.searchByText({
        textQuery: queryText,
        fields: ['displayName', 'formattedAddress', 'location', 'id'],
        locationBias: ILE_IFE_OAU_BOUNDS,
        maxResultCount: 1,
        language: 'en',
        region: 'ng',
      });

      const match = places?.[0];
      const coords = toLatLngLiteral(match?.location);
      if (!match || !coords) {
        onResolveLocation(null);
        setLookupMessage({
          type: 'warn',
          text: 'No exact match found automatically. You can add a street/area name (e.g., "Asherifa, Ile-Ife") or still submit as typed.',
        });
        return;
      }

      const formatted = (
        match.formattedAddress?.trim() ||
        match.displayName?.trim() ||
        trimmed
      ).slice(0, 200);

      onResolveLocation({
        formattedAddress: formatted,
        latitude: coords.lat,
        longitude: coords.lng,
        googlePlaceId: match.id?.slice(0, 256) || undefined,
      });
      setLookupMessage({
        type: 'ok',
        text: `Matched: ${formatted}`,
      });
    } catch (err: unknown) {
      if (isQuotaError(err)) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }
      setLookupMessage({
        type: 'warn',
        text: 'Could not look up the address right now. You can still submit your typed location.',
      });
    } finally {
      setLookingUp(false);
    }
  }, [placesLib, trimmed, onResolveLocation]);

  const pinLabel = businessName?.trim() || 'Your Business';

  return (
    <div className="space-y-2">
      <label className="block text-xs font-medium text-[#374151] dark:text-slate-300">
        Business Address / Location <span className="text-red-500">*</span>
      </label>
      <p className="text-[11px] text-[#6B7280] dark:text-slate-400">
        Type your street, house number, shop, or area—we&apos;ll automatically locate it and pin your business name on the map.
      </p>

      <div className="relative flex gap-2">
        <div className="relative flex-1 min-w-0">
          <MapPin className="w-3.5 h-3.5 text-[#6B7280] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            maxLength={180}
            value={value}
            onChange={(e) => {
              const next = e.target.value;
              onChangeText(next);
              lastQueryRef.current = null;
              setLookupMessage(null);
              if (resolvedLocation) {
                onResolveLocation(null);
              }
            }}
            onBlur={() => {
              window.setTimeout(() => setDropdownOpen(false), 180);
            }}
            onFocus={() => {
              if (suggestions.length > 0) setDropdownOpen(true);
            }}
            placeholder="e.g., 12 Asherifa Road, Ile-Ife or SUB Arcade, OAU"
            className="w-full min-h-[42px] rounded-xl border border-[#0F2942]/15 dark:border-slate-700 bg-[#F8F8F6] dark:bg-slate-800 pl-8 pr-8 text-xs text-[#111827] dark:text-white"
          />
          {value && (
            <button
              type="button"
              onClick={() => {
                onChangeText('');
                onResolveLocation(null);
                setSuggestions([]);
                setDropdownOpen(false);
                setLookupMessage(null);
                lastQueryRef.current = null;
              }}
              aria-label="Clear address"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[28px] min-h-[28px] flex items-center justify-center text-[#6B7280] hover:text-[#111827] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}

          {dropdownOpen && suggestions.length > 0 && (
            <ul className="absolute left-0 right-0 top-full mt-1 z-30 rounded-xl bg-white dark:bg-slate-900 border border-[#0F2942]/15 dark:border-slate-700 shadow-lg divide-y divide-[#0F2942]/10 dark:divide-slate-800 max-h-52 overflow-y-auto">
              {suggestions.map((s) => {
                const pred = s.placePrediction;
                if (!pred) return null;
                return (
                  <li key={pred.placeId || pred.text.text}>
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        void handleSelectSuggestion(s);
                      }}
                      className="w-full text-left px-3 py-2.5 text-xs hover:bg-[#F8F8F6] dark:hover:bg-slate-800 flex items-start gap-2 cursor-pointer"
                    >
                      <MapPin className="w-3.5 h-3.5 text-[#B45309] shrink-0 mt-0.5" />
                      <span className="text-[#111827] dark:text-slate-100 leading-snug">
                        {pred.text.text}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <button
          type="button"
          disabled={lookingUp || trimmed.length < 3}
          onClick={() => void handleFindLocation()}
          className="min-h-[42px] px-3 rounded-xl bg-[#0F2942] text-white text-xs font-semibold hover:bg-[#193B5E] disabled:opacity-50 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
        >
          {lookingUp ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Search className="w-3.5 h-3.5" />
          )}
          Pin
        </button>
      </div>

      {error && (
        <p className="text-[11px] text-red-600 dark:text-red-400">{error}</p>
      )}

      {lookupMessage && (
        <p
          className={`text-[11px] flex items-start gap-1.5 ${
            lookupMessage.type === 'ok'
              ? 'text-emerald-700 dark:text-emerald-300'
              : 'text-amber-700 dark:text-amber-300'
          }`}
        >
          {lookupMessage.type === 'ok' && <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />}
          <span>{lookupMessage.text}</span>
        </p>
      )}

      {resolvedLocation && (
        <div className="rounded-xl overflow-hidden border border-emerald-300/70 dark:border-emerald-800/70 bg-emerald-50/40 dark:bg-emerald-950/20">
          <div className="px-3 py-1.5 text-[11px] text-emerald-900 dark:text-emerald-200 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-medium truncate">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span className="truncate">{resolvedLocation.formattedAddress}</span>
            </span>
            <button
              type="button"
              onClick={() => {
                onResolveLocation(null);
                setLookupMessage(null);
              }}
              className="text-[10px] font-semibold underline shrink-0 cursor-pointer"
            >
              Change
            </button>
          </div>
          <div className="w-full h-36 bg-[#E8E4D8] dark:bg-slate-950">
            <GoogleMap
              key={`${resolvedLocation.latitude.toFixed(5)},${resolvedLocation.longitude.toFixed(5)}`}
              mapId="DEMO_MAP_ID"
              defaultCenter={{
                lat: resolvedLocation.latitude,
                lng: resolvedLocation.longitude,
              }}
              defaultZoom={17}
              gestureHandling="cooperative"
              disableDefaultUI={true}
              zoomControl={true}
              internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
              style={{ width: '100%', height: '100%' }}
            >
              <AdvancedMarker
                position={{
                  lat: resolvedLocation.latitude,
                  lng: resolvedLocation.longitude,
                }}
                title={pinLabel}
              >
                <div className="flex flex-col items-center -translate-y-1">
                  <div className="mb-1 px-2.5 py-0.5 rounded-md bg-[#0F2942] text-white border border-[#C89B2B] text-[11px] font-bold shadow-md whitespace-nowrap max-w-[200px] truncate">
                    {pinLabel}
                  </div>
                  <div className="w-7 h-7 rounded-full bg-[#C89B2B] border-2 border-white shadow-md flex items-center justify-center">
                    <MapPin className="w-3.5 h-3.5 text-[#0F2942]" />
                  </div>
                </div>
              </AdvancedMarker>
            </GoogleMap>
          </div>
        </div>
      )}
    </div>
  );
}

export default function BusinessAddressPicker(props: BusinessAddressPickerProps) {
  if (!MAPS_API_KEY) {
    return (
      <div className="space-y-1.5">
        <label className="block text-xs font-medium text-[#374151] dark:text-slate-300">
          Business Address / Location <span className="text-red-500">*</span>
        </label>
        <input
          type="text"
          maxLength={180}
          value={props.value}
          onChange={(e) => props.onChangeText(e.target.value)}
          placeholder="e.g., 12 Asherifa Road, Ile-Ife or SUB Arcade, OAU"
          className="w-full min-h-[42px] rounded-xl border border-[#0F2942]/15 dark:border-slate-700 bg-[#F8F8F6] dark:bg-slate-800 px-3 text-xs text-[#111827] dark:text-white"
        />
        {props.error && (
          <p className="text-[11px] text-red-600 dark:text-red-400">{props.error}</p>
        )}
      </div>
    );
  }

  return (
    <APIProvider
      apiKey={MAPS_API_KEY}
      libraries={['places', 'marker']}
      language="en"
      region="NG"
    >
      <AddressPickerInner {...props} />
    </APIProvider>
  );
}
