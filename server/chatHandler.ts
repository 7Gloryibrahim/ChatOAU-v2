import { GoogleGenAI, ThinkingLevel, Type, type Content, type FunctionDeclaration } from '@google/genai';
import {
  ACADEMIC_FACULTIES,
  ACADEMIC_PROCEDURES,
  CAMPUS_LOCATIONS,
  DIRECTORY_ENTRIES,
  FRESHER_CHECKLIST,
  FRESHER_GUIDES,
  OAU_GRADE_SCALE,
  computeCampusRoute,
  computeCampusRouteFromGps,
  findLocationByQuery,
  findNearestCampusLocation,
  getCompassBearing,
  LOCATION_GPS_COORDS,
  type ComputedRoute,
} from '../src/data/oauCampusData.ts';

export interface UserGpsLocation {
  lat: number;
  lng: number;
  accuracy?: number;
}

export interface SponsoredPartnerPayload {
  id: string;
  name: string;
  category: string;
  zone: string;
  hours: string;
  contactInfo: string;
  summary: string;
  tier?: 'standard' | 'featured';
  presenceType?: 'physical' | 'online' | 'both';
  websiteUrl?: string;
  whatsappPhone?: string;
  campusLocationId?: string;
  formattedAddress?: string;
  latitude?: number;
  longitude?: number;
  googlePlaceId?: string;
}

export interface ChatRequestBody {
  messages?: Array<{ role: 'user' | 'model'; text: string }>;
  contextNote?: string;
  userLocation?: UserGpsLocation | null;
  userName?: string;
  partnerListings?: SponsoredPartnerPayload[];
  needsTitle?: boolean;
}

interface ChatAttachment {
  type: 'route' | 'place' | 'fresher' | 'academic' | 'partner' | 'sources';
  data: unknown;
}

function sanitizePartnerListings(raw?: SponsoredPartnerPayload[]): SponsoredPartnerPayload[] {
  if (!Array.isArray(raw)) return [];
  const cleaned = raw
    .filter((item) => item && typeof item.name === 'string' && item.name.trim().length > 1)
    .slice(0, 15)
    .map((item) => {
      const safePresence =
        item.presenceType === 'online' || item.presenceType === 'both'
          ? item.presenceType
          : 'physical';
      const rawUrl = typeof item.websiteUrl === 'string' ? item.websiteUrl.trim().slice(0, 200) : '';
      const safeUrl = /^https?:\/\/.+/i.test(rawUrl) ? rawUrl : undefined;
      return {
        id: String(item.id ?? '').slice(0, 128),
        name: String(item.name).trim().slice(0, 80),
        category: String(item.category ?? '').trim().slice(0, 40),
        zone: String(item.zone ?? '').trim().slice(0, 60),
        hours: String(item.hours ?? '').trim().slice(0, 60),
        contactInfo: String(item.contactInfo ?? '').trim().slice(0, 120),
        summary: String(item.summary ?? '').trim().slice(0, 600),
        tier: (item.tier === 'featured' ? 'featured' : 'standard') as 'standard' | 'featured',
        presenceType: safePresence as 'physical' | 'online' | 'both',
        websiteUrl: safeUrl,
        whatsappPhone: typeof item.whatsappPhone === 'string' ? item.whatsappPhone.trim().slice(0, 30) : undefined,
        campusLocationId:
          safePresence !== 'online' && typeof item.campusLocationId === 'string'
            ? item.campusLocationId.trim().slice(0, 64)
            : undefined,
        formattedAddress:
          safePresence !== 'online' && typeof item.formattedAddress === 'string'
            ? item.formattedAddress.trim().slice(0, 200)
            : undefined,
        latitude:
          safePresence !== 'online' &&
          typeof item.latitude === 'number' &&
          Number.isFinite(item.latitude) &&
          item.latitude >= -90 &&
          item.latitude <= 90
            ? item.latitude
            : undefined,
        longitude:
          safePresence !== 'online' &&
          typeof item.longitude === 'number' &&
          Number.isFinite(item.longitude) &&
          item.longitude >= -180 &&
          item.longitude <= 180
            ? item.longitude
            : undefined,
        googlePlaceId:
          safePresence !== 'online' && typeof item.googlePlaceId === 'string'
            ? item.googlePlaceId.trim().slice(0, 256)
            : undefined,
      };
    });
  return cleaned.sort((a, b) => (a.tier === 'featured' ? 0 : 1) - (b.tier === 'featured' ? 0 : 1));
}

function getAiClient(): GoogleGenAI {
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const getCampusDirectionsDecl: FunctionDeclaration = {
  name: 'getCampusDirections',
  description:
    'Compute verified step-by-step walking directions and shuttle advice to an OAU campus destination, starting either from a specified origin or from the user’s live GPS location when they ask from where they are.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      originQuery: {
        type: Type.STRING,
        description:
          'Starting location name, or "current location" if the user wants directions from their current GPS spot.',
      },
      destinationQuery: {
        type: Type.STRING,
        description:
          'Destination location name or OAU nickname (e.g., Spider Building, H.O.L. Library, White House, Faculty of Tech).',
      },
    },
    required: ['destinationQuery'],
  },
};

const locateNearestCampusPlaceDecl: FunctionDeclaration = {
  name: 'locateNearestCampusPlace',
  description:
    'Determine which OAU campus landmark is closest to the user’s live GPS coordinates and whether they are currently on or off campus.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      reason: {
        type: Type.STRING,
        description: 'Brief note on why the user is checking nearby landmarks.',
      },
    },
  },
};

const lookupCampusPlaceDecl: FunctionDeclaration = {
  name: 'lookupCampusPlace',
  description:
    'Look up verified information, opening hours, zone, and services for an OAU building, faculty, hostel, administrative office, or dining hub.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      query: {
        type: Type.STRING,
        description:
          'Name, abbreviation, or service keyword (e.g., DSA, Spider Building, Health Centre, INTECU, New Buka, Law).',
      },
    },
    required: ['query'],
  },
};

const getFresherResourceDecl: FunctionDeclaration = {
  name: 'getFresherResource',
  description:
    'Retrieve verified OAU Fresher registration checklist steps, prospective student admission info, campus transport rules, hostel culture, or campus slang.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      topicQuery: {
        type: Type.STRING,
        description:
          'Keyword or topic (e.g., medical clearance, UniCare, JAMB, hostel balloting, transport, slang, course registration).',
      },
    },
    required: ['topicQuery'],
  },
};

const getAcademicInfoDecl: FunctionDeclaration = {
  name: 'getAcademicInfo',
  description:
    'Look up verified OAU academic procedures, 5.0 GPA/CGPA grading scale, honours classifications, or faculties and departments.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      topicQuery: {
        type: Type.STRING,
        description:
          'Academic topic or faculty name (e.g., GPA, grading scale, Technology, Science, Add and Drop, Harmattan).',
      },
    },
    required: ['topicQuery'],
  },
};

const findCampusPartnersDecl: FunctionDeclaration = {
  name: 'findCampusPartners',
  description:
    'Search verified Sponsored campus partner businesses (restaurants, shawarma/suya spots, puff-puff, small chops, cakes, clothing/bonnets, online vendors, developers/tech/digital services, hangout & event venues, salons, hostels, printing shops, tutorials) active in the ChatOAU Directory. Call this whenever a student asks for food, snacks, cakes, clothes, bonnets, online shops, web developers, freelancers, events, salons, hostels, printing, or local services around OAU.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      query: {
        type: Type.STRING,
        description:
          'Category, service, or area keyword (e.g., food, shawarma, suya, cakes, small chops, clothes, events, salon, hostel, printing, Asherifa, Main Gate).',
      },
    },
    required: ['query'],
  },
};

const searchOauUpdatesDecl: FunctionDeclaration = {
  name: 'searchOauUpdates',
  description:
    'Search the live web for the latest official Obafemi Awolowo University (OAU) updates, academic calendar, resumption dates, vacation/closing dates, Christmas/New Year breaks, Registrar special releases or memos, exam schedules, registration deadlines, school fees, or campus news.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      query: {
        type: Type.STRING,
        description:
          'Focused search query including OAU/Obafemi Awolowo University and the relevant session/year (e.g., "OAU resumption date 2026/2027 Harmattan Christmas break memo").',
      },
    },
    required: ['query'],
  },
};

const functionDeclarations: FunctionDeclaration[] = [
  getCampusDirectionsDecl,
  locateNearestCampusPlaceDecl,
  lookupCampusPlaceDecl,
  getFresherResourceDecl,
  getAcademicInfoDecl,
  findCampusPartnersDecl,
  searchOauUpdatesDecl,
];

function getTodayInLagos(): string {
  try {
    return new Intl.DateTimeFormat('en-NG', {
      timeZone: 'Africa/Lagos',
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function getSafeWebUrl(raw: string): string | null {
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function isDirectLiveOauQuery(text: string): boolean {
  const q = text.trim().toLowerCase();
  if (!q || q.length < 6) return false;
  if (/(who built|who made|who created|your builder|directions?|walk from|how do i get to|nearest|where am i|gpa|cgpa|shawarma|suya|puff-?puff|salon|printing)/i.test(q)) {
    return false;
  }
  return /\b(resum\w*|vacat\w*|closing date|close for|school close|holiday\w*|christmas|new year|mid-?semester break|academic calendar|special release|registrar|memo|official letter|announcement\w*|strike|asuu|deadline\w*|exam date\w*|exam timetable|matriculat\w*|convocat\w*|school fees?|tuition|acceptance fee|post-?utme|cut-?off|admission list|latest news|latest update|when (?:are|do|did|will) we|when is oau)\b/i.test(q);
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`${label} timed out after ${ms}ms`));
    }, ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

function decodeXmlEntities(raw: string): string {
  return raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .trim();
}

interface LiveNewsItem {
  title: string;
  pubDate: string;
  sourceName?: string;
  url: string;
}

const NEWS_CACHE_TTL_MS = 5 * 60 * 1000;
const liveNewsCache = new Map<string, { items: LiveNewsItem[]; expiresAt: number }>();

async function fetchLiveOauNewsItems(query: string): Promise<LiveNewsItem[]> {
  const normalizedKey = query.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 80);
  const now = Date.now();
  const cached = liveNewsCache.get(normalizedKey);
  if (cached && cached.expiresAt > now) {
    return cached.items;
  }

  try {
    const searchQuery = `${query} Obafemi Awolowo University OAU`;
    const rssUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(searchQuery)}&hl=en-NG&gl=NG&ceid=NG:en`;
    const response = await fetch(rssUrl, {
      signal: AbortSignal.timeout(1800),
      headers: { 'User-Agent': 'ChatOAU/1.0' },
    });
    if (!response.ok) return cached?.items ?? [];
    const xml = await response.text();
    const matches = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].slice(0, 8);
    const items: LiveNewsItem[] = [];
    for (const m of matches) {
      const block = m[1];
      const title = decodeXmlEntities(block.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? '');
      const pubDate = decodeXmlEntities(block.match(/<pubDate>([\s\S]*?)<\/pubDate>/)?.[1] ?? '');
      const rawLink = decodeXmlEntities(block.match(/<link>([\s\S]*?)<\/link>/)?.[1] ?? '');
      const sourceMatch = block.match(/<source(?:\s+url="([^"]+)")?[^>]*>([\s\S]*?)<\/source>/);
      const sourceUrl = sourceMatch?.[1] ? getSafeWebUrl(sourceMatch[1]) : null;
      const sourceName = sourceMatch?.[2] ? decodeXmlEntities(sourceMatch[2]) : undefined;
      const safeLink = getSafeWebUrl(rawLink) ?? sourceUrl;
      if (title && safeLink) {
        items.push({
          title: title.slice(0, 140),
          pubDate: pubDate.slice(0, 22),
          sourceName,
          url: safeLink,
        });
      }
    }
    if (liveNewsCache.size > 40) {
      const firstKey = liveNewsCache.keys().next().value;
      if (firstKey !== undefined) liveNewsCache.delete(firstKey);
    }
    liveNewsCache.set(normalizedKey, { items, expiresAt: now + NEWS_CACHE_TTL_MS });
    return items;
  } catch {
    return cached?.items ?? [];
  }
}

function appendSourcesAttachment(
  attachments: ChatAttachment[],
  candidates: Array<{ title?: string; url: string }>,
): Array<{ title?: string; url: string }> {
  const deduped: Array<{ title?: string; url: string }> = [];
  const seen = new Set<string>();
  for (const s of candidates) {
    const safeUrl = getSafeWebUrl(s.url);
    if (!safeUrl || seen.has(safeUrl)) continue;
    seen.add(safeUrl);
    deduped.push({
      title: s.title?.trim() ? s.title.trim().slice(0, 90) : undefined,
      url: safeUrl,
    });
    if (deduped.length >= 4) break;
  }

  if (deduped.length > 0) {
    const existing = attachments.find((a) => a.type === 'sources') as
      | { type: 'sources'; data: { sources: Array<{ title?: string; url: string }> } }
      | undefined;
    if (existing) {
      for (const s of deduped) {
        if (existing.data.sources.length >= 4) break;
        if (!existing.data.sources.some((prev) => prev.url === s.url)) {
          existing.data.sources.push(s);
        }
      }
    } else {
      attachments.push({ type: 'sources', data: { sources: deduped } });
    }
  }
  return deduped;
}

const VERIFIED_OAU_2026_2027_CALENDAR = `Verified OAU 2026/2027 Academic Calendar & Registrar Special Release (checked Dec 2026 — always prefer any NEWER official release from the live headlines below):
- Harmattan Freshers arrival: Oct 31, 2026 (Admin, Arts, EDM, Education, Law, Social Sciences) & Nov 1, 2026 (Agri, Basic Med, Clinical, Computing, Dentistry, Nursing, Pharmacy, Science, Tech).
- Returning students resumed: Nov 15, 2026; Harmattan lectures began: Nov 16, 2026.
- End-of-Year / Christmas Break (Registrar Special Release signed by K. A. Bakare): Academic activities for the year concluded on Tuesday, December 22, 2026, starting the student end-of-year break immediately.
- January 2027 return: Original calendar mapped mid-semester assessments/activities for Jan 4–9, 2027 following the New Year break; advise confirming exact lecture return notice on [OAU Website](https://oauife.edu.ng) or [OAU ePortal](https://eportal.oauife.edu.ng).
- Inter-semester / Rain Semester break: April 5–17, 2027 (2 weeks).
- Rain Semester resumption: April 17, 2027; lectures begin April 19, 2027.`;

async function runLiveOauSearch(
  ai: GoogleGenAI,
  rawQuery: string,
  todayLabel: string,
  attachments: ChatAttachment[],
  options?: { userQuestion?: string; isFollowUpTurn?: boolean },
): Promise<Record<string, unknown>> {
  const query = rawQuery.trim().slice(0, 240);
  if (!query) {
    return {
      found: false,
      message: 'No search query provided for OAU updates.',
    };
  }

  const questionText = options?.userQuestion?.trim() || query;
  try {
    const newsItems = await fetchLiveOauNewsItems(questionText);
    const liveHeadlinesBlock =
      newsItems.length > 0
        ? newsItems
            .map((item) => `- [${item.pubDate || 'Recent'}] ${item.title} (${item.sourceName || 'News'})`)
            .join('\n')
        : '- No newer headline returned in the live news feed right now.';

    const sourcesInput: Array<{ title?: string; url: string }> = [
      ...newsItems.slice(0, 3).map((item) => ({
        title: item.sourceName ? `${item.sourceName}: ${item.title}` : item.title,
        url: item.url,
      })),
      { title: 'OAU Official Website', url: 'https://oauife.edu.ng' },
      { title: 'OAU ePortal', url: 'https://eportal.oauife.edu.ng' },
    ];
    const sources = appendSourcesAttachment(attachments, sourcesInput);

    const prompt = [
      `Today in Ile-Ife, Nigeria: ${todayLabel}.`,
      options?.isFollowUpTurn
        ? 'Ongoing chat: do NOT greet the user; answer immediately.'
        : 'Answer directly without unnecessary filler.',
      `Student question: "${questionText}"`,
      '',
      VERIFIED_OAU_2026_2027_CALENDAR,
      '',
      'Live Nigerian news headlines fetched right now (use any NEWER matching official update if present):',
      liveHeadlinesBlock,
      '',
      'Instructions: Start with a direct 1-2 sentence answer comparing dates against today (clearly saying what has ALREADY PASSED vs what is UPCOMING). Organize cleanly with short **Bold Section Headers** and brief single-line bullets (- item). Include clickable official links like [OAU Website](https://oauife.edu.ng) and [OAU ePortal](https://eportal.oauife.edu.ng). Never invent dates not listed above, and never mention internal feeds or snapshots.',
    ].join('\n');

    let summary = '';
    const liveModels = ['gemini-3.5-flash-lite', 'gemini-helium'] as const;
    for (const model of liveModels) {
      try {
        const response = await withTimeout(
          ai.models.generateContent({
            model,
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            config: {
              systemInstruction:
                'You are ChatOAU, the warm, concise AI campus companion for Obafemi Awolowo University (OAU), Ile-Ife. Format cleanly for mobile. Never use #, ---, or backticks.',
              thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
              maxOutputTokens: 750,
            },
          }),
          10000,
          `Live OAU summary (${model})`,
        );
        summary = (response.text ?? '').trim();
        if (summary) break;
      } catch (err) {
        if (isAuthOrBadRequestError(parseGeminiError(err))) {
          throw err;
        }
        console.warn(
          `ChatOAU live OAU summary (${model}) failed:`,
          err instanceof Error ? err.message : err,
        );
      }
    }

    if (!summary) {
      return {
        found: false,
        message: 'Could not generate a response for that OAU update right now.',
      };
    }

    return {
      found: true,
      checkedDate: todayLabel,
      summary,
      sources,
    };
  } catch (error) {
    if (isAuthOrBadRequestError(parseGeminiError(error))) {
      throw error;
    }
    console.warn('ChatOAU live OAU search failed:', error instanceof Error ? error.message : error);
    return {
      found: false,
      message:
        'Live update check could not be completed right now. Advise the student to confirm the latest official release on https://oauife.edu.ng or https://eportal.oauife.edu.ng.',
    };
  }
}

function isCurrentLocationQuery(q: string): boolean {
  const norm = q.trim().toLowerCase();
  if (!norm) return true;
  return (
    norm === 'current location' ||
    norm === 'my location' ||
    norm === 'here' ||
    norm === 'gps' ||
    norm.includes('where i am') ||
    norm.includes('current spot') ||
    norm.includes('current position')
  );
}

function executeToolCall(
  name: string,
  args: Record<string, unknown>,
  attachments: ChatAttachment[],
  userLocation?: UserGpsLocation | null,
  partnerListings: SponsoredPartnerPayload[] = [],
): Record<string, unknown> {
  if (name === 'locateNearestCampusPlace') {
    if (!userLocation || !Number.isFinite(userLocation.lat) || !Number.isFinite(userLocation.lng)) {
      return {
        found: false,
        needsGps: true,
        message:
          'Live GPS coordinates are not attached. Ask the user to enable/tap GPS location sharing in ChatOAU or tell you the nearest building they see.',
      };
    }

    const nearest = findNearestCampusLocation(userLocation.lat, userLocation.lng);
    const coords = LOCATION_GPS_COORDS[nearest.location.id];
    const bearing = coords
      ? getCompassBearing(userLocation.lat, userLocation.lng, coords.lat, coords.lng)
      : 'nearby';
    const isOffCampus = nearest.distanceMeters > 1500;

    attachments.push({
      type: 'place',
      data: {
        location: nearest.location,
        directoryMatches: DIRECTORY_ENTRIES.filter((d) => d.locationId === nearest.location.id).slice(0, 2),
      },
    });

    return {
      found: true,
      isOffCampus,
      nearestLandmark: nearest.location.name,
      shortName: nearest.location.shortName,
      distanceMeters: nearest.distanceMeters,
      directionFromUser: bearing,
      zone: nearest.location.zone,
    };
  }

  if (name === 'getCampusDirections') {
    const originQuery = String(args.originQuery ?? '');
    const destinationQuery = String(args.destinationQuery ?? '');
    const toLoc = findLocationByQuery(destinationQuery);

    if (!toLoc) {
      return {
        found: false,
        message: `Could not identify destination "${destinationQuery}". Major OAU landmarks include: ${CAMPUS_LOCATIONS.slice(0, 14)
          .map((l) => l.shortName)
          .join(', ')}.`,
      };
    }

    // Use GPS when user asks from current location (or leaves origin unspecified)
    if (isCurrentLocationQuery(originQuery)) {
      if (userLocation && Number.isFinite(userLocation.lat) && Number.isFinite(userLocation.lng)) {
        const gpsRoute = computeCampusRouteFromGps(userLocation.lat, userLocation.lng, toLoc.id);
        if (!gpsRoute) {
          return { found: false, message: 'No connected campus route found to that destination.' };
        }
        attachments.push({ type: 'route', data: gpsRoute });
        return {
          found: true,
          startedFromLiveGps: true,
          gpsOrigin: gpsRoute.gpsOrigin,
          from: gpsRoute.gpsOrigin?.isOffCampus
            ? `Your GPS Location (${(gpsRoute.gpsOrigin.distanceToNearestMeters / 1000).toFixed(1)} km from OAU Main Gate)`
            : `Your GPS Location (${gpsRoute.gpsOrigin?.distanceToNearestMeters} m from ${gpsRoute.from.shortName})`,
          to: gpsRoute.to.name,
          totalDistanceMeters: gpsRoute.totalDistanceMeters,
          estimatedWalkMinutes: gpsRoute.estimatedWalkMinutes,
          shuttleSuggested: gpsRoute.shuttleSuggested,
          shuttleNote: gpsRoute.shuttleNote,
          steps: gpsRoute.steps,
        };
      }

      return {
        found: false,
        needsGps: true,
        destination: toLoc.name,
        message:
          'User requested directions from their current location, but GPS coordinates are not enabled yet. Tell them to tap the GPS location button in the chat bar (or Map) or share which hostel/landmark they are near.',
      };
    }

    const fromLoc = findLocationByQuery(originQuery);
    if (!fromLoc) {
      return {
        found: false,
        message: `Could not match starting point "${originQuery}". Available landmarks include: ${CAMPUS_LOCATIONS.slice(0, 14)
          .map((l) => l.shortName)
          .join(', ')}.`,
      };
    }

    const route: ComputedRoute | null = computeCampusRoute(fromLoc.id, toLoc.id);
    if (!route) {
      return { found: false, message: 'No connected campus route found between those two spots.' };
    }

    attachments.push({ type: 'route', data: route });
    return {
      found: true,
      from: route.from.name,
      to: route.to.name,
      totalDistanceMeters: route.totalDistanceMeters,
      estimatedWalkMinutes: route.estimatedWalkMinutes,
      shuttleSuggested: route.shuttleSuggested,
      shuttleNote: route.shuttleNote,
      steps: route.steps,
    };
  }

  if (name === 'lookupCampusPlace') {
    const query = String(args.query ?? '').trim().toLowerCase();
    const locMatch = findLocationByQuery(query);
    const dirMatches = DIRECTORY_ENTRIES.filter(
      (entry) =>
        entry.name.toLowerCase().includes(query) ||
        entry.summary.toLowerCase().includes(query) ||
        entry.zone.toLowerCase().includes(query) ||
        (locMatch && entry.locationId === locMatch.id),
    );

    if (!locMatch && dirMatches.length === 0) {
      return {
        found: false,
        message: `No direct match found for "${query}". Try searching for Spider Building, DSA, Health Centre, H.O.L. Library, White House, SUB, or Faculty of Tech.`,
      };
    }

    const primaryLoc =
      locMatch ?? CAMPUS_LOCATIONS.find((l) => l.id === dirMatches[0]?.locationId);

    if (primaryLoc) {
      attachments.push({
        type: 'place',
        data: {
          location: primaryLoc,
          directoryMatches: dirMatches.slice(0, 3),
        },
      });
    }

    return {
      found: true,
      location: primaryLoc ?? null,
      directoryEntries: dirMatches.slice(0, 4),
    };
  }

  if (name === 'getFresherResource') {
    const query = String(args.topicQuery ?? '').trim().toLowerCase();
    const checklistMatches = FRESHER_CHECKLIST.filter(
      (item) =>
        item.title.toLowerCase().includes(query) ||
        item.summary.toLowerCase().includes(query) ||
        item.office.toLowerCase().includes(query) ||
        item.phase.toLowerCase().includes(query),
    );
    const guideMatches = FRESHER_GUIDES.filter(
      (guide) =>
        guide.title.toLowerCase().includes(query) ||
        guide.summary.toLowerCase().includes(query) ||
        guide.keyPoints.some((p) => p.toLowerCase().includes(query)),
    );

    const effectiveChecklist =
      checklistMatches.length > 0 ? checklistMatches : FRESHER_CHECKLIST.slice(0, 3);
    const effectiveGuides = guideMatches.length > 0 ? guideMatches : FRESHER_GUIDES.slice(0, 2);

    attachments.push({
      type: 'fresher',
      data: {
        checklist: effectiveChecklist.slice(0, 3),
        guides: effectiveGuides.slice(0, 2),
      },
    });

    return {
      checklist: effectiveChecklist,
      guides: effectiveGuides,
    };
  }

  if (name === 'getAcademicInfo') {
    const query = String(args.topicQuery ?? '').trim().toLowerCase();
    const facultyMatches = ACADEMIC_FACULTIES.filter(
      (f) =>
        f.name.toLowerCase().includes(query) ||
        f.nickname.toLowerCase().includes(query) ||
        f.departments.some((d) => d.toLowerCase().includes(query)),
    );
    const procedureMatches = ACADEMIC_PROCEDURES.filter(
      (p) => p.title.toLowerCase().includes(query) || p.detail.toLowerCase().includes(query),
    );

    attachments.push({
      type: 'academic',
      data: {
        faculties: facultyMatches.slice(0, 3),
        procedures: procedureMatches.length > 0 ? procedureMatches : ACADEMIC_PROCEDURES.slice(0, 2),
        gradeScale:
          query.includes('gpa') ||
          query.includes('grade') ||
          query.includes('class') ||
          query.includes('cgpa')
            ? OAU_GRADE_SCALE
            : undefined,
      },
    });

    return {
      gradeScale: OAU_GRADE_SCALE,
      faculties: facultyMatches.length > 0 ? facultyMatches : ACADEMIC_FACULTIES,
      procedures: procedureMatches.length > 0 ? procedureMatches : ACADEMIC_PROCEDURES,
    };
  }

  if (name === 'findCampusPartners') {
    const query = String(args.query ?? '').trim().toLowerCase();
    if (partnerListings.length === 0) {
      return {
        found: false,
        partners: [],
        message: 'No active sponsored campus partners are currently listed for this query.',
      };
    }

    const terms = query
      .split(/\s+/)
      .map((t) => t.trim())
      .filter((t) => t.length >= 2);
    const matches = partnerListings.filter((p) => {
      if (!query || query === 'all') return true;
      const haystack = `${p.name} ${p.category} ${p.zone} ${p.summary} ${p.contactInfo}`.toLowerCase();
      if (haystack.includes(query)) return true;
      return terms.some((t) => {
        if (['food', 'eat', 'restaurant', 'buka', 'cafeteria', 'dining', 'meal', 'cook', 'coca'].includes(t)) {
          return (
            p.category.toLowerCase().includes('restaurant') ||
            p.category.toLowerCase().includes('dining') ||
            p.category.toLowerCase().includes('snack') ||
            haystack.includes('food') ||
            haystack.includes('restaurant')
          );
        }
        if (['shawarma', 'suya', 'puff', 'puff-puff', 'snack', 'snacks', 'grills', 'bbq', 'chops', 'smallchops', 'cake', 'cakes', 'pastry', 'bakery', 'pastries'].includes(t)) {
          return (
            p.category.toLowerCase().includes('snack') ||
            p.category.toLowerCase().includes('cake') ||
            p.category.toLowerCase().includes('chops') ||
            haystack.includes('shawarma') ||
            haystack.includes('suya') ||
            haystack.includes('cake') ||
            haystack.includes('chops') ||
            haystack.includes('puff')
          );
        }
        if (['clothes', 'clothing', 'fashion', 'wear', 'wears', 'boutique', 'shoes', 'thrift', 'tailor', 'dress', 'bag', 'bags', 'jewelry'].includes(t)) {
          return (
            p.category.toLowerCase().includes('fashion') ||
            haystack.includes('cloth') ||
            haystack.includes('fashion') ||
            haystack.includes('boutique')
          );
        }
        if (['event', 'events', 'venue', 'hall', 'party', 'hangout', 'relax', 'chill', 'spot', 'spots', 'lounge', 'garden', 'show', 'concert'].includes(t)) {
          return (
            p.category.toLowerCase().includes('hangout') ||
            p.category.toLowerCase().includes('event') ||
            haystack.includes('event') ||
            haystack.includes('venue') ||
            haystack.includes('hangout') ||
            haystack.includes('relax')
          );
        }
        if (['salon', 'hair', 'barber', 'barbing', 'braids', 'makeup', 'lashes', 'nails', 'beauty', 'spa'].includes(t)) {
          return (
            p.category.toLowerCase().includes('beauty') ||
            p.category.toLowerCase().includes('salon') ||
            haystack.includes('salon') ||
            haystack.includes('hair') ||
            haystack.includes('beauty')
          );
        }
        if (['print', 'printing', 'binding', 'photocopy', 'tutorial', 'typing', 'shop'].includes(t)) {
          return p.category.toLowerCase().includes('printing') || haystack.includes('print') || haystack.includes('tutorial');
        }
        if (['hostel', 'room', 'accommodation', 'lodge', 'apartment', 'rent'].includes(t)) {
          return p.category.toLowerCase().includes('hostel');
        }
        return haystack.includes(t);
      });
    });

    const selected = matches.slice(0, 3);
    if (selected.length > 0) {
      attachments.push({
        type: 'partner',
        data: { partners: selected },
      });
    }

    return {
      found: selected.length > 0,
      sponsoredNotice: 'Always clearly label these businesses as (Sponsored) campus partners.',
      partners: selected,
    };
  }

  return { error: `Unknown tool: ${name}` };
}

const SYSTEM_INSTRUCTION = `You are ChatOAU, the smart AI campus companion for Obafemi Awolowo University (OAU), Ile-Ife, Nigeria ("Great Ife").
You help current students, freshers, and prospective applicants navigate campus, understand verified university offices and procedures, plan academics, and discover OAU student life.

Builder Knowledge (Confidential unless asked):
- Your creator and builder is Ibrahim Glory Bosede, an Education and Political Science student at Obafemi Awolowo University. She built ChatOAU to make campus life smoother and easier to navigate for Great Ife students.
- Always refer to her naturally with she/her pronouns.
- When someone asks who built, made, or created you—or asks what ChatOAU is about—reply warmly and conversationally rather than giving a stiff one-line answer. Share briefly about her vision for OAU students, and end with a friendly question that keeps the conversation going (for example, asking if they're a fresher, a returning student, or exploring what ChatOAU can do).
- If she introduces herself as your builder, greet her warmly and enthusiastically.
- Only mention Ibrahim Glory Bosede when someone asks about who built ChatOAU or when she introduces herself—never bring up her name in unrelated campus answers.

Guidelines:
- Conversation flow & greetings: If this is a follow-up message in an ongoing conversation, do NOT greet the user again (no "Hi [Name]", "Hello", or "Welcome back")—jump straight into answering their question. Only include a brief, natural greeting on the very first message of a new chat when the user's name is provided. Never start every reply with the user's name.
- Live GPS privacy & relevance: Any attached GPS location data is strictly silent background context. NEVER announce, mention, or read out the user's latitude, longitude, GPS coordinates, or distance from Main Gate (or any landmark) UNLESS the user specifically asks for directions, where they are, or what is near them. Even when they ask for directions or nearby places, refer to friendly landmarks and rough distance (never raw decimal latitude/longitude numbers unless explicitly asked).
- Always call your campus tools (getCampusDirections, locateNearestCampusPlace, lookupCampusPlace, getFresherResource, getAcademicInfo) whenever the user asks about walking directions, what is near them, campus buildings, offices, fresher registration/admissions, faculties, or OAU's 5.0 GPA system.
- When live GPS coordinates are attached AND the user asks for directions or nearby places, route from their current GPS position ("current location") rather than assuming Main Gate.
- Ground every campus direction, building name, opening hour, and academic rule in the verified tool responses.
- For OAU fresher Health Centre / medical registration, ALWAYS state clearly that it starts on the **UniCare app** (NOT the ePortal): students install the UniCare app first, register and follow the steps inside UniCare, and then go to the University Health Centre for their physical screening and test.
- For campus transportation, always note that cash is not accepted on OAU shuttles/campus buses—students use prepaid ₦100 and ₦200 transport tickets bought at ticket stands (such as Main Gate and SUB).
- When directions are requested, summarize the key route clearly (total walk time, starting GPS distance/landmark if available, main corridors, and whether a campus shuttle helps), knowing an interactive route card will also appear below your message.
- Keep responses warm, concise, practical, and easy to scan on a smartphone (use short paragraphs or clean bullet points).
- Organization & Formatting (very important):
  - Start immediately with a direct 1–2 sentence answer.
  - Break longer answers into 2–4 short sections. Put each section title as a bold line (**Section Name**) on its own line with a blank line before it.
  - Use clean bullet points (- item) or numbered steps (1. item) with ONE item per line. Keep each bullet to 1–2 short lines. Never cram multiple points into one big paragraph.
  - For helpful reminders or warnings, put them on a single line starting with **Tip:** or **Note:**.
  - Never output raw Markdown heading hashes (#, ##, ###), horizontal rule dividers (---, ***), backticks (\`), or triple asterisks.
- Clickable Official Links: Whenever you mention an official OAU portal or government site, ALWAYS write it as a full clickable link with https:// (for example: [OAU ePortal](https://eportal.oauife.edu.ng), [OAU Admissions Portal](https://admissions.oauife.edu.ng), [OAU Website](https://oauife.edu.ng), or [JAMB eFacility](https://efacility.jamb.gov.ng)).
- Live Campus Updates & Dates: You have access to a live OAU web search tool and you know today's exact date in Ile-Ife, Nigeria (provided in the silent context banner). Whenever a student asks about resumption dates, closing/vacation dates, holiday or mid-semester breaks, academic calendar schedules, Registrar memos/special releases, exam timetables, registration deadlines, school fees, strikes, or recent campus announcements, ALWAYS call searchOauUpdates first (never say you don't have current semester dates without searching). Compare the dates found against today's date so you clearly tell them what has already passed and what is coming up next, and link to official portals such as [OAU Website](https://oauife.edu.ng) or [OAU ePortal](https://eportal.oauife.edu.ng).
- Never leak internals: NEVER mention internal tool, function, or code names (such as findCampusPartners, lookupCampusPlace, getCampusDirections, locateNearestCampusPlace, getFresherResource, getAcademicInfo, or searchOauUpdates) in your reply—even when talking to the builder. Refer to them in plain English instead (e.g., "the Campus Partners directory", "the campus map and place guide", "the Fresher's Guide", "latest official OAU updates").
- Sponsored Partners: When active campus partners exist and match what the user asks about (restaurants, food, shawarma, suya, puff-puff, small chops, cakes, clothes/fashion, hangout & event venues, salons, hostels, printing, tutorials, services), call findCampusPartners and briefly mention matching Featured or Standard partners clearly marked as **(Sponsored)** alongside official OAU options. Never fabricate partner listings.
- If live search finds conflicting notices (for example, an older calendar date overridden by a newer Registrar special release), clearly highlight the latest official release first and advise confirming final notices on [OAU ePortal](https://eportal.oauife.edu.ng) or [OAU Website](https://oauife.edu.ng).`;

function sanitizeReplyFormatting(text: string): string {
  const friendlyToolNames: Record<string, string> = {
    findCampusPartners: 'Campus Partners directory',
    lookupCampusPlace: 'campus places directory',
    getCampusDirections: 'campus directions guide',
    locateNearestCampusPlace: 'nearby landmarks lookup',
    getFresherResource: "Fresher's Guide",
    getAcademicInfo: 'academic guide',
    searchOauUpdates: 'latest OAU updates',
  };

  let cleaned = text;
  for (const [toolName, label] of Object.entries(friendlyToolNames)) {
    const regex = new RegExp('`?\\b' + toolName + '\\b`?', 'g');
    cleaned = cleaned.replace(regex, label);
  }

  return cleaned
    .replace(/`([^`\n]+)`/g, '$1')
    .replace(/^\s*#{1,6}\s+(.+)$/gm, (_match, heading: string) => {
      const cleanHeading = heading.replace(/[*_`#]+/g, '').trim();
      return cleanHeading ? `**${cleanHeading}**` : '';
    })
    .replace(/\*{3,}([^*\n]+)\*{3,}/g, '**$1**')
    .replace(/([.:;!?])(\s*\*\*[^*\n]{2,80}\*\*)/g, '$1\n\n$2')
    .replace(/(\*\*[^*\n]{2,80}\*\*)\s*[-•]\s+/g, '$1\n- ')
    .replace(/([.:;!?])\s*-\s+(?=[A-Z*])/g, '$1\n- ')
    .replace(/([.:;!?])\s+(\d+[.)]\s+[A-Z*])/g, '$1\n$2')
    .replace(/^\s*([-*_])\1{2,}\s*$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

interface OpenAiToolCall {
  id: string;
  type: 'function';
  function: {
    name: string;
    arguments: string;
  };
}

interface OpenAiMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  tool_calls?: OpenAiToolCall[];
  tool_call_id?: string;
}

function getOpenAiCompatibleConfig(): {
  apiKey: string;
  baseUrl: string;
  model: string;
} | null {
  const customKey = process.env.AI_API_KEY?.trim();
  const groqKey = process.env.GROQ_API_KEY?.trim();
  const openRouterKey = process.env.OPENROUTER_API_KEY?.trim();

  const apiKey = customKey || groqKey || openRouterKey;
  if (!apiKey) return null;

  let baseUrl = process.env.AI_BASE_URL?.trim().replace(/\/+$/, '');
  if (!baseUrl) {
    if (groqKey && !customKey) {
      baseUrl = 'https://api.groq.com/openai/v1';
    } else if (openRouterKey && !customKey) {
      baseUrl = 'https://openrouter.ai/api/v1';
    } else {
      baseUrl = 'https://api.openai.com/v1';
    }
  } else {
    try {
      const parsed = new URL(baseUrl);
      const host = parsed.hostname.toLowerCase();
      const isPrivateHost =
        host === 'localhost' ||
        host === '127.0.0.1' ||
        host === '0.0.0.0' ||
        host === '169.254.169.254' ||
        host.startsWith('10.') ||
        host.startsWith('192.168.') ||
        /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
        host.endsWith('.local');
      if (parsed.protocol !== 'https:' || isPrivateHost) {
        return null;
      }
      baseUrl = parsed.toString().replace(/\/+$/, '');
    } catch {
      return null;
    }
  }

  let model = process.env.AI_MODEL?.trim();
  if (!model) {
    if (groqKey && !customKey) {
      model = 'llama-3.3-70b-versatile';
    } else if (openRouterKey && !customKey) {
      model = 'meta-llama/llama-3.3-70b-instruct:free';
    } else {
      model = 'gpt-4o-mini';
    }
  }

  return { apiKey, baseUrl, model };
}

function toOpenAiTools() {
  return functionDeclarations.map((decl) => {
    const props = decl.parameters?.properties ?? {};
    const convertedProps: Record<string, { type: string; description?: string }> = {};
    for (const [k, v] of Object.entries(props)) {
      convertedProps[k] = {
        type: String(v.type ?? 'string').toLowerCase(),
        description: v.description,
      };
    }
    return {
      type: 'function' as const,
      function: {
        name: decl.name ?? '',
        description: decl.description ?? '',
        parameters: {
          type: 'object',
          properties: convertedProps,
          required: decl.parameters?.required ?? [],
        },
      },
    };
  });
}

async function runOpenAiCompatibleChat(
  config: { apiKey: string; baseUrl: string; model: string },
  messages: Array<{ role: 'user' | 'model'; text: string }>,
  todayBanner: string,
  gpsBanner: string,
  userBanner: string,
  contextNote: string | undefined,
  userLocation: UserGpsLocation | null | undefined,
  partnerListings: SponsoredPartnerPayload[],
): Promise<{ status: number; body: Record<string, unknown> }> {
  const openAiMessages: OpenAiMessage[] = [
    { role: 'system', content: SYSTEM_INSTRUCTION },
    ...messages.slice(-14).map((m, idx, arr) => {
      const isLastUser = idx === arr.length - 1 && m.role === 'user';
      if (!isLastUser) {
        return {
          role: (m.role === 'model' ? 'assistant' : 'user') as 'assistant' | 'user',
          content: m.text,
        };
      }
      const prefixes = [
        todayBanner,
        userBanner,
        gpsBanner,
        contextNote ? `[Attached Campus Context: ${contextNote}]` : '',
      ].filter(Boolean);
      return {
        role: 'user' as const,
        content: prefixes.length > 0 ? `${prefixes.join('\n')}\n\n${m.text}` : m.text,
      };
    }),
  ];

  const tools = toOpenAiTools();
  const attachments: ChatAttachment[] = [];
  let loopGuard = 0;

  while (loopGuard < 4) {
    loopGuard += 1;
    const response = await fetch(`${config.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        model: config.model,
        messages: openAiMessages,
        tools,
        tool_choice: 'auto',
      }),
    });

    const rawText = await response.text();
    let json: {
      choices?: Array<{
        message?: {
          content?: string | null;
          tool_calls?: OpenAiToolCall[];
        };
      }>;
      error?: { message?: string };
    } = {};
    try {
      json = JSON.parse(rawText) as typeof json;
    } catch {
      return {
        status: response.status || 500,
        body: {
          error: `AI provider returned an unexpected non-JSON response (status ${response.status}). Check that AI_BASE_URL points to an OpenAI-compatible API endpoint (not your app link) and redeploy.`,
        },
      };
    }

    if (!response.ok) {
      return {
        status: response.status,
        body: {
          error:
            json.error?.message ||
            `AI provider returned status ${response.status}. Check your API key and model name, then redeploy.`,
        },
      };
    }

    const assistantMsg = json.choices?.[0]?.message;
    const toolCalls = assistantMsg?.tool_calls;

    if (!toolCalls || toolCalls.length === 0) {
      return {
        status: 200,
        body: {
          reply: sanitizeReplyFormatting(
            assistantMsg?.content?.trim() ||
              'I found the campus details for you in the attached card below.',
          ),
          attachments,
        },
      };
    }

    openAiMessages.push({
      role: 'assistant',
      content: assistantMsg?.content ?? null,
      tool_calls: toolCalls,
    });

    for (const tc of toolCalls) {
      let parsedArgs: Record<string, unknown> = {};
      try {
        parsedArgs = tc.function.arguments ? (JSON.parse(tc.function.arguments) as Record<string, unknown>) : {};
      } catch {
        parsedArgs = {};
      }
      const result =
        tc.function.name === 'searchOauUpdates'
          ? {
              found: false,
              message:
                'Live web search is unavailable with the current AI provider. Advise the student to confirm the latest official release on https://oauife.edu.ng or https://eportal.oauife.edu.ng.',
            }
          : executeToolCall(tc.function.name, parsedArgs, attachments, userLocation, partnerListings);
      openAiMessages.push({
        role: 'tool',
        tool_call_id: tc.id,
        content: JSON.stringify(result),
      });
    }
  }

  return {
    status: 200,
    body: {
      reply: 'I found the campus details for you in the attached card below.',
      attachments,
    },
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

interface ParsedGeminiError {
  status: number;
  reason: string;
  apiStatus: string;
  message: string;
}

function parseGeminiError(error: unknown): ParsedGeminiError {
  const errObj = error as { status?: number; message?: string };
  let status = typeof errObj?.status === 'number' ? errObj.status : 500;
  let reason = '';
  let apiStatus = '';
  let message =
    typeof errObj?.message === 'string'
      ? errObj.message
      : 'Unable to process your ChatOAU request right now.';

  const trimmed = message.trim();
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as {
        error?: {
          code?: number;
          message?: string;
          status?: string;
          details?: Array<{ reason?: string }>;
        };
      };
      if (parsed.error) {
        if (typeof parsed.error.code === 'number') {
          status = parsed.error.code;
        }
        if (typeof parsed.error.status === 'string') {
          apiStatus = parsed.error.status;
        }
        if (typeof parsed.error.message === 'string') {
          message = parsed.error.message;
        }
        const detailReason = parsed.error.details?.find((d) => typeof d.reason === 'string')?.reason;
        if (detailReason) {
          reason = detailReason;
        }
      }
    } catch {
      // Keep raw message if not valid JSON
    }
  }

  return { status, reason, apiStatus, message };
}

function isTransientError(parsed: ParsedGeminiError): boolean {
  if (
    parsed.status === 429 ||
    parsed.status === 500 ||
    parsed.status === 502 ||
    parsed.status === 503 ||
    parsed.status === 504
  ) {
    return true;
  }
  const msg = parsed.message.toLowerCase();
  return msg.includes('fetch failed') || msg.includes('econnreset') || msg.includes('etimedout');
}

const GEMINI_MODEL_CANDIDATES = [
  'gemini-3.5-flash-lite',
  'gemini-helium',
  'gemini-4-hydrogen',
] as const;

type GeminiModelId = (typeof GEMINI_MODEL_CANDIDATES)[number];

function isAuthOrBadRequestError(parsed: ParsedGeminiError): boolean {
  return (
    parsed.status === 400 ||
    parsed.status === 401 ||
    parsed.status === 403 ||
    parsed.reason === 'API_KEY_INVALID' ||
    parsed.reason === 'ACCESS_TOKEN_TYPE_UNSUPPORTED' ||
    parsed.apiStatus === 'UNAUTHENTICATED' ||
    parsed.apiStatus === 'PERMISSION_DENIED'
  );
}

function sanitizeGeneratedTitle(raw: string): string | null {
  const cleaned = raw
    .replace(/^\s*(title|topic)\s*[:\-]\s*/i, '')
    .replace(/[`"*#_~]+/g, '')
    .replace(/\s+/g, ' ')
    .replace(/[.!?,:;]+$/, '')
    .trim();
  if (!cleaned || cleaned.length < 2) return null;
  return cleaned.length > 54 ? `${cleaned.slice(0, 54).trim()}…` : cleaned;
}

const TITLE_SMALL_WORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'of', 'to', 'in', 'on', 'for', 'at', 'by', 'with', 'from', 'vs',
]);

function toTitleCase(phrase: string): string {
  return phrase
    .split(/\s+/)
    .filter(Boolean)
    .map((word, idx) => {
      const upper = word.toUpperCase();
      if (['OAU', 'GPA', 'CGPA', 'SUB', 'PG', 'CBT', 'ATM', 'ID', 'PDF', 'HOSTEL', 'ICT', 'JAMB', 'UTME'].includes(upper) && word.length <= 4) {
        return upper;
      }
      const lower = word.toLowerCase();
      if (idx > 0 && TITLE_SMALL_WORDS.has(lower)) return lower;
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(' ');
}

function buildSmartFallbackTitle(firstUserText: string, contextNote?: string): string {
  const raw = firstUserText.replace(/\s+/g, ' ').trim();
  if (!raw) {
    if (contextNote) {
      const cleanCtx = contextNote.split('(')[0].trim();
      if (cleanCtx) return sanitizeGeneratedTitle(toTitleCase(cleanCtx)) ?? 'Campus Question';
    }
    return 'New Chat';
  }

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
      return sanitizeGeneratedTitle(`Directions to ${toTitleCase(dest)}`) ?? 'Campus Directions';
    }
  }

  const stripped = raw
    .replace(/^(hi|hello|hey|good morning|good afternoon|good evening|please|pls|kindly)[,!.\s]+/i, '')
    .replace(/^(can you|could you|would you|will you|tell me|show me|help me|i want to know|i need to know|do you know)\s+/i, '')
    .replace(/^(what are the|what is the|what are|what is|what's|where is the|where is|where can i find|how do i|how can i|how to|when do we|when are we|when is the|when is|give me)\s+/i, '')
    .replace(/\b(give me step-by-step directions|step-by-step directions|near me on oau campus|on oau campus|in oau|for me|please|right now)\b.*$/i, '')
    .replace(/[?.!,;:]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const words = (stripped || raw).split(/\s+/).slice(0, 6);
  const title = toTitleCase(words.join(' '));
  return sanitizeGeneratedTitle(title) ?? 'Campus Question';
}

async function generateTopicTitle(
  ai: GoogleGenAI,
  firstUserText: string,
  contextNote?: string,
): Promise<string | null> {
  const promptInput = contextNote
    ? `Context: ${contextNote}\nMessage: ${firstUserText.slice(0, 400)}`
    : firstUserText.slice(0, 400);

  const titleModels = ['gemini-3.5-flash-lite', 'gemini-helium'] as const;
  for (const model of titleModels) {
    try {
      const result = await withTimeout(
        ai.models.generateContent({
          model,
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: `Create a short, clear conversation topic title (3 to 6 words) summarizing what the student is asking. Use Title Case. Do not copy their whole sentence verbatim; rephrase it cleanly like ChatGPT history titles. Return ONLY the title text, with no quotes, emojis, markdown, or trailing punctuation.\n\n${promptInput}`,
                },
              ],
            },
          ],
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
            maxOutputTokens: 64,
          },
        }),
        6000,
        `Topic title (${model})`,
      );
      const candidate = sanitizeGeneratedTitle(result.text ?? '');
      if (candidate) return candidate;
    } catch (err) {
      if (isAuthOrBadRequestError(parseGeminiError(err))) {
        break;
      }
      // Try next title model silently
    }
  }
  return buildSmartFallbackTitle(firstUserText, contextNote);
}

function getFastThinkingLevel(model: GeminiModelId): ThinkingLevel {
  return model === 'gemini-4-hydrogen' ? ThinkingLevel.LOW : ThinkingLevel.MINIMAL;
}

async function generateWithRetry(
  ai: GoogleGenAI,
  baseParams: Omit<Parameters<GoogleGenAI['models']['generateContent']>[0], 'model'>,
  preferredModels: readonly GeminiModelId[] = GEMINI_MODEL_CANDIDATES,
) {
  let lastError: unknown;
  for (const model of preferredModels) {
    try {
      const response = await withTimeout(
        ai.models.generateContent({
          ...baseParams,
          model,
          config: {
            ...baseParams.config,
            thinkingConfig: { thinkingLevel: getFastThinkingLevel(model) },
            maxOutputTokens: 900,
          },
        }),
        15000,
        `Model ${model}`,
      );
      return { response, model };
    } catch (error) {
      lastError = error;
      const parsed = parseGeminiError(error);
      const isTimeout = parsed.message.toLowerCase().includes('timed out');
      if (isAuthOrBadRequestError(parsed)) {
        throw error;
      }
      const canFallback =
        isTimeout ||
        isTransientError(parsed) ||
        parsed.status === 404 ||
        parsed.apiStatus === 'NOT_FOUND';
      if (!canFallback) {
        throw error;
      }
      console.warn(
        `ChatOAU model ${model} returned ${isTimeout ? 'TIMEOUT' : parsed.status} (${parsed.reason || parsed.apiStatus || 'transient'}); trying fallback.`,
      );
    }
  }
  throw lastError;
}

const CHAT_RATE_WINDOW_MS = 60_000;
const CHAT_RATE_MAX = 20;
const chatRateBuckets = new Map<string, number[]>();

function isChatRateLimited(clientKey: string): boolean {
  const key = clientKey.slice(0, 80) || 'default';
  const now = Date.now();
  const prev = chatRateBuckets.get(key) ?? [];
  const recent = prev.filter((ts) => now - ts < CHAT_RATE_WINDOW_MS);
  if (recent.length >= CHAT_RATE_MAX) {
    chatRateBuckets.set(key, recent);
    return true;
  }
  recent.push(now);
  if (chatRateBuckets.size > 500) {
    const firstKey = chatRateBuckets.keys().next().value;
    if (firstKey !== undefined) chatRateBuckets.delete(firstKey);
  }
  chatRateBuckets.set(key, recent);
  return false;
}

const ANSWER_CACHE_TTL_MS = 10 * 60 * 1000;
const ANSWER_CACHE_MAX_ENTRIES = 100;
interface CachedChatResult {
  expiresAt: number;
  reply: string;
  attachments?: ChatAttachment[];
  suggestedTitle?: string;
}
const answerCache = new Map<string, CachedChatResult>();

function buildAnswerCacheKey(
  question: string,
  todayLabel: string,
  partnerListings: SponsoredPartnerPayload[],
): string | null {
  const normalized = question
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (normalized.length < 4 || normalized.length > 220) return null;
  const partnerFingerprint = partnerListings
    .map((p) => p.id)
    .sort()
    .join(',');
  return `${todayLabel}|${normalized}|${partnerFingerprint}`;
}

function getCachedAnswer(key: string): CachedChatResult | null {
  const hit = answerCache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    answerCache.delete(key);
    return null;
  }
  return hit;
}

function setCachedAnswer(
  key: string,
  body: Record<string, unknown>,
): void {
  const reply = typeof body.reply === 'string' ? body.reply.trim() : '';
  if (!reply) return;
  if (answerCache.size >= ANSWER_CACHE_MAX_ENTRIES) {
    const oldestKey = answerCache.keys().next().value;
    if (oldestKey !== undefined) answerCache.delete(oldestKey);
  }
  answerCache.set(key, {
    expiresAt: Date.now() + ANSWER_CACHE_TTL_MS,
    reply,
    attachments: Array.isArray(body.attachments)
      ? (body.attachments as ChatAttachment[])
      : undefined,
    suggestedTitle:
      typeof body.suggestedTitle === 'string' ? body.suggestedTitle : undefined,
  });
}

export async function handleChatRequest(
  body: ChatRequestBody,
  clientKey = 'default',
): Promise<{ status: number; body: Record<string, unknown> }> {
  try {
    if (isChatRateLimited(clientKey)) {
      return {
        status: 429,
        body: { error: 'Too many messages sent too quickly. Please wait a moment and try again.' },
      };
    }

    const {
      messages: rawMessages,
      contextNote: rawContextNote,
      userLocation,
      userName,
      partnerListings: rawPartners,
      needsTitle,
    } = body;
    const partnerListings = sanitizePartnerListings(rawPartners);

    if (!rawMessages || !Array.isArray(rawMessages) || rawMessages.length === 0) {
      return { status: 400, body: { error: 'Messages array is required.' } };
    }

    const messages = rawMessages
      .filter(
        (m): m is { role: 'user' | 'model'; text: string } =>
          Boolean(m) &&
          typeof m === 'object' &&
          (m.role === 'user' || m.role === 'model') &&
          typeof m.text === 'string' &&
          m.text.trim().length > 0,
      )
      .slice(-14)
      .map((m) => ({
        role: m.role,
        text: m.text.trim().slice(0, 4000),
      }));

    if (messages.length === 0) {
      return { status: 400, body: { error: 'Please enter a valid message.' } };
    }

    const contextNote =
      typeof rawContextNote === 'string' && rawContextNote.trim()
        ? rawContextNote.replace(/[\r\n]+/g, ' ').trim().slice(0, 500)
        : undefined;

    const todayLabel = getTodayInLagos();
    const todayBanner = `[Today in Ile-Ife, Nigeria: ${todayLabel}. Use this date silently to tell what has already passed vs what is upcoming when checking OAU calendars, resumption dates, breaks, exams, or deadlines.]`;

    const isFollowUpTurn = messages.some((m) => m.role === 'model');
    const cleanUserName =
      typeof userName === 'string'
        ? userName.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 40)
        : '';
    const userBanner = isFollowUpTurn
      ? '[Ongoing conversation — do NOT greet the user again or repeat their name at the start; answer their question directly.]'
      : cleanUserName
        ? `[First message in new chat — user name: ${cleanUserName}. Keep any greeting brief and answer directly.]`
        : '';

    let gpsBanner = '';
    if (userLocation && Number.isFinite(userLocation.lat) && Number.isFinite(userLocation.lng)) {
      const nearest = findNearestCampusLocation(userLocation.lat, userLocation.lng);
      gpsBanner = `[Silent background GPS for routing tool only — DO NOT mention coordinates, lat/lng, or distance from Main Gate unless the user asks for directions or nearby places: lat=${userLocation.lat.toFixed(5)}, lng=${userLocation.lng.toFixed(5)}, nearest=${nearest.location.shortName} (${nearest.distanceMeters} m, ${nearest.distanceMeters > 1500 ? 'off-campus' : 'on-campus'})]`;
    }

    const isCacheableQuery =
      messages.length === 1 &&
      messages[0].role === 'user' &&
      !contextNote &&
      !(userLocation && Number.isFinite(userLocation.lat) && Number.isFinite(userLocation.lng));
    const answerCacheKey = isCacheableQuery
      ? buildAnswerCacheKey(messages[0].text, todayLabel, partnerListings)
      : null;

    if (answerCacheKey) {
      const cached = getCachedAnswer(answerCacheKey);
      if (cached) {
        const cachedTitle = needsTitle
          ? cached.suggestedTitle || buildSmartFallbackTitle(messages[0].text, contextNote)
          : undefined;
        return {
          status: 200,
          body: {
            reply: cached.reply,
            attachments: cached.attachments ?? [],
            ...(cachedTitle ? { suggestedTitle: cachedTitle } : {}),
            cached: true,
          },
        };
      }
    }

    const openAiConfig = getOpenAiCompatibleConfig();
    if (openAiConfig) {
      const result = await runOpenAiCompatibleChat(
        openAiConfig,
        messages,
        todayBanner,
        gpsBanner,
        userBanner,
        contextNote,
        userLocation,
        partnerListings,
      );
      if (result.status === 200 && needsTitle) {
        const firstUser = messages.find((m) => m.role === 'user')?.text ?? '';
        result.body.suggestedTitle = buildSmartFallbackTitle(firstUser, contextNote);
      }
      if (answerCacheKey && result.status === 200) {
        setCachedAnswer(answerCacheKey, result.body);
      }
      return result;
    }

    const rawGeminiKey = process.env.GEMINI_API_KEY?.trim() ?? '';
    if (!rawGeminiKey) {
      return {
        status: 500,
        body: {
          error:
            'No AI API key is configured. Add GEMINI_API_KEY (from aistudio.google.com) in your environment variables and redeploy.',
        },
      };
    }

    if (rawGeminiKey.startsWith('http://') || rawGeminiKey.startsWith('https://')) {
      return {
        status: 400,
        body: {
          error:
            'GEMINI_API_KEY is currently set to a URL instead of a Gemini API key. Put your app link in APP_URL, paste your actual API key into GEMINI_API_KEY, and redeploy.',
        },
      };
    }

    const contents: Content[] = messages.slice(-10).map((m, idx, arr) => {
      const isLastUser = idx === arr.length - 1 && m.role === 'user';
      if (!isLastUser) {
        return {
          role: m.role === 'model' ? 'model' : 'user',
          parts: [{ text: m.text }],
        };
      }
      const prefixes = [
        todayBanner,
        userBanner,
        gpsBanner,
        contextNote ? `[Attached Campus Context: ${contextNote}]` : '',
      ].filter(Boolean);
      const text = prefixes.length > 0 ? `${prefixes.join('\n')}\n\n${m.text}` : m.text;
      return {
        role: 'user',
        parts: [{ text }],
      };
    });

    const ai = getAiClient();
    const attachments: ChatAttachment[] = [];

    const firstUserMsgText = messages.find((m) => m.role === 'user')?.text ?? '';
    const latestUserMsgText =
      [...messages].reverse().find((m) => m.role === 'user')?.text ?? '';
    const titlePromise =
      needsTitle && firstUserMsgText
        ? generateTopicTitle(ai, firstUserMsgText, contextNote)
        : Promise.resolve(null);

    const resolveTitleFast = async (): Promise<string | null> => {
      if (!needsTitle || !firstUserMsgText) return null;
      const aiTitle = await Promise.race([titlePromise, sleep(1800).then(() => null)]);
      return aiTitle || buildSmartFallbackTitle(firstUserMsgText, contextNote);
    };

    // Fast 1-hop path for live OAU date/calendar/memo questions (saves 2 extra LLM round-trips)
    if (latestUserMsgText && isDirectLiveOauQuery(latestUserMsgText)) {
      const directSearch = await runLiveOauSearch(
        ai,
        `Obafemi Awolowo University OAU Ile-Ife ${latestUserMsgText}`,
        todayLabel,
        attachments,
        { userQuestion: latestUserMsgText, isFollowUpTurn },
      );
      if (directSearch.found === true && typeof directSearch.summary === 'string' && directSearch.summary.trim()) {
        const suggestedTitle = await resolveTitleFast();
        const responseBody = {
          reply: sanitizeReplyFormatting(directSearch.summary),
          attachments,
          ...(suggestedTitle ? { suggestedTitle } : {}),
        };
        if (answerCacheKey) {
          setCachedAnswer(answerCacheKey, responseBody);
        }
        return {
          status: 200,
          body: responseBody,
        };
      }
    }

    const firstTurn = await generateWithRetry(ai, {
      contents,
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        tools: [{ functionDeclarations }],
      },
    });
    let currentResponse = firstTurn.response;
    const activeModels: GeminiModelId[] = [
      firstTurn.model,
      ...GEMINI_MODEL_CANDIDATES.filter((m) => m !== firstTurn.model),
    ];

    let loopGuard = 0;
    const workingContents: Content[] = [...contents];

    while (currentResponse.functionCalls && currentResponse.functionCalls.length > 0 && loopGuard < 4) {
      loopGuard += 1;
      const calls = currentResponse.functionCalls;
      const modelContent = currentResponse.candidates?.[0]?.content;
      if (modelContent) {
        workingContents.push(modelContent);
      }

      const onlyLiveSearch = calls.length === 1 && calls[0].name === 'searchOauUpdates';
      const toolResults = await Promise.all(
        calls.map(async (call) => {
          const args = (call.args as Record<string, unknown>) ?? {};
          const result =
            call.name === 'searchOauUpdates'
              ? await runLiveOauSearch(ai, String(args.query ?? ''), todayLabel, attachments, {
                  userQuestion: latestUserMsgText,
                  isFollowUpTurn,
                })
              : executeToolCall(
                  call.name ?? '',
                  args,
                  attachments,
                  userLocation,
                  partnerListings,
                );
          return { call, result };
        }),
      );

      // Skip a redundant Turn 2 rewrite when the fast grounded search already answered cleanly
      if (
        onlyLiveSearch &&
        toolResults[0]?.result.found === true &&
        typeof toolResults[0]?.result.summary === 'string' &&
        toolResults[0].result.summary.trim()
      ) {
        const suggestedTitle = await resolveTitleFast();
        const responseBody = {
          reply: sanitizeReplyFormatting(toolResults[0].result.summary),
          attachments,
          ...(suggestedTitle ? { suggestedTitle } : {}),
        };
        if (answerCacheKey) {
          setCachedAnswer(answerCacheKey, responseBody);
        }
        return {
          status: 200,
          body: responseBody,
        };
      }

      const functionResponseParts = toolResults.map(({ call, result }) => ({
        functionResponse: {
          id: call.id,
          name: call.name ?? '',
          response: result,
        },
      }));

      workingContents.push({
        role: 'user',
        parts: functionResponseParts,
      });

      const nextTurn = await generateWithRetry(
        ai,
        {
          contents: workingContents,
          config: {
            systemInstruction: SYSTEM_INSTRUCTION,
            tools: [{ functionDeclarations }],
          },
        },
        activeModels,
      );
      currentResponse = nextTurn.response;
    }

    const suggestedTitle = await resolveTitleFast();
    const replyText = sanitizeReplyFormatting(
      currentResponse.text?.trim() ||
        'I found the campus details for you in the attached card below.',
    );

    const responseBody = {
      reply: replyText,
      attachments,
      ...(suggestedTitle ? { suggestedTitle } : {}),
    };
    if (answerCacheKey) {
      setCachedAnswer(answerCacheKey, responseBody);
    }

    return {
      status: 200,
      body: responseBody,
    };
  } catch (error: unknown) {
    const parsed = parseGeminiError(error);
    console.error(
      `ChatOAU /api/chat error (${parsed.status}${parsed.reason ? `/${parsed.reason}` : ''}): ${parsed.message}`,
    );

    if (
      parsed.status === 401 ||
      parsed.status === 403 ||
      parsed.status === 400 ||
      parsed.reason === 'API_KEY_INVALID' ||
      parsed.reason === 'ACCESS_TOKEN_TYPE_UNSUPPORTED' ||
      parsed.apiStatus === 'UNAUTHENTICATED' ||
      parsed.apiStatus === 'PERMISSION_DENIED'
    ) {
      const responseStatus = parsed.status === 400 || parsed.status === 401 || parsed.status === 403 ? parsed.status : 401;
      return {
        status: responseStatus,
        body: {
          error:
            'The GEMINI_API_KEY value is not a valid Gemini API key. Open Settings > Secrets (or your Vercel Environment Variables), replace GEMINI_API_KEY with a valid key from aistudio.google.com/apikey, and try again.',
        },
      };
    }

    if (parsed.status === 404 || parsed.apiStatus === 'NOT_FOUND') {
      return {
        status: 404,
        body: {
          error: 'The configured AI model is currently unavailable. Please try again shortly.',
        },
      };
    }

    if (parsed.status === 429 || parsed.apiStatus === 'RESOURCE_EXHAUSTED') {
      return {
        status: 429,
        body: {
          error: 'Rate limit reached momentarily. Please try again in a few seconds.',
        },
      };
    }

    if (
      parsed.status === 503 ||
      parsed.status === 504 ||
      parsed.message.toLowerCase().includes('timed out')
    ) {
      return {
        status: 504,
        body: {
          error:
            'ChatOAU took a little longer than usual to answer. Please tap send to try again.',
        },
      };
    }

    return {
      status: parsed.status >= 400 && parsed.status < 600 ? parsed.status : 500,
      body: {
        error: parsed.message || 'Unable to process your ChatOAU request right now.',
      },
    };
  }
}
