import type {
  AcademicFacultyInfo,
  CampusLocation,
  ComputedRoute,
  DirectoryEntry,
  FresherChecklistItem,
  FresherGuideSection,
} from './data/oauCampusData';

export type AppSection = 'chat' | 'map' | 'fresher' | 'directory' | 'academics';

export interface UserProfile {
  uid: string;
  email: string;
  firstName: string;
  lastName: string;
  nickname?: string;
  username: string;
  preferredCallName: string;
  birthday?: string;
}

export interface RouteAttachment {
  type: 'route';
  data: ComputedRoute;
}

export interface PlaceAttachment {
  type: 'place';
  data: {
    location: CampusLocation;
    directoryMatches: DirectoryEntry[];
  };
}

export interface FresherAttachment {
  type: 'fresher';
  data: {
    checklist: FresherChecklistItem[];
    guides: FresherGuideSection[];
  };
}

export interface AcademicAttachment {
  type: 'academic';
  data: {
    faculties: AcademicFacultyInfo[];
    procedures: Array<{ title: string; detail: string }>;
    gradeScale?: ReadonlyArray<{ grade: string; range: string; points: number; remark: string }>;
  };
}

export interface SponsoredPartnerSummary {
  id: string;
  name: string;
  category: string;
  zone: string;
  hours: string;
  contactInfo: string;
  summary: string;
  tier: 'standard' | 'featured';
  presenceType?: 'physical' | 'online' | 'both';
  websiteUrl?: string;
  whatsappPhone?: string;
  campusLocationId?: string;
  formattedAddress?: string;
  latitude?: number;
  longitude?: number;
  googlePlaceId?: string;
  coverImage?: string;
}

export interface PartnerAttachment {
  type: 'partner';
  data: {
    partners: SponsoredPartnerSummary[];
  };
}

export interface SourcesAttachment {
  type: 'sources';
  data: {
    sources: Array<{ title?: string; url: string }>;
  };
}

export type ChatAttachment =
  | RouteAttachment
  | PlaceAttachment
  | FresherAttachment
  | AcademicAttachment
  | PartnerAttachment
  | SourcesAttachment;

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: string;
  attachments?: ChatAttachment[];
  error?: boolean;
}

export interface ChatSession {
  id: string;
  title: string;
  messages: ChatMessage[];
  messageCount?: number;
  messagesLoaded?: boolean;
  createdAt: string;
  updatedAt: string;
  archived: boolean;
}

export interface AttachedContext {
  title: string;
  detail: string;
  locationId?: string;
}

export interface CustomMapPin {
  id: string;
  title: string;
  subtitle?: string;
  address: string;
  coords?: { lat: number; lng: number };
  lookupQuery?: string;
  googlePlaceId?: string;
  whatsappPhone?: string;
  websiteUrl?: string;
  isPartner?: boolean;
}

export interface MapNavigationRequest {
  fromId?: string;
  toId?: string;
  useGpsOrigin?: boolean;
  customPin?: CustomMapPin;
}
