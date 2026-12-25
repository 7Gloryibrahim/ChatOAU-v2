import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  Compass,
  Copy,
  ExternalLink,
  Footprints,
  Globe,
  GraduationCap,
  HeartHandshake,
  LocateFixed,
  LogOut,
  MapPin,
  MessageCircle,
  Monitor,
  Moon,
  Paperclip,
  Pencil,
  Phone,
  Plus,
  Send,
  Share2,
  Star,
  Store,
  Sun,
  Trash2,
  User,
  X,
} from 'lucide-react';
import {
  CAMPUS_LOCATIONS,
  FRESHER_CHECKLIST,
  type CampusLocation,
} from '../data/oauCampusData';
import {
  buildPartnerWhatsAppUrl,
  normalizePartnerPhone,
} from '../services/partnerStorage';
import type {
  AppSection,
  AttachedContext,
  ChatAttachment,
  ChatMessage,
  ChatSession,
  MapNavigationRequest,
  SponsoredPartnerSummary,
  UserProfile,
} from '../types';
import type { GpsStatus, UserCoordinates } from '../hooks/useUserLocation';
import type { ThemeMode } from '../hooks/useTheme';
import { PWAInstallButton } from './PWAInstallControls';
import CampusSponsorSlot from './CampusSponsorSlot';
import FestiveGreetingBanner from './FestiveGreetingBanner';
import NextClassBanner from './NextClassBanner';

function getWorkingPhrase(elapsedSeconds: number): string {
  if (elapsedSeconds < 3) return 'Thinking…';
  if (elapsedSeconds < 6) return 'Working on it…';
  if (elapsedSeconds < 10) return 'Checking campus details…';
  if (elapsedSeconds < 15) return 'Putting your answer together…';
  return 'Almost ready…';
}

function formatElapsed(elapsedSeconds: number): string {
  if (elapsedSeconds < 60) return `${elapsedSeconds}s`;
  const mins = Math.floor(elapsedSeconds / 60);
  const secs = elapsedSeconds % 60;
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

function WorkingStatusIndicator() {
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  useEffect(() => {
    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      setElapsedSeconds(Math.floor((Date.now() - startedAt) / 1000));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const phrase = getWorkingPhrase(elapsedSeconds);

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-center gap-1.5 py-1 text-[11px] leading-tight text-[#6B7280] dark:text-slate-400 tabular-nums select-none"
    >
      <span className="w-1.5 h-1.5 rounded-full bg-[#0F2942]/50 dark:bg-amber-400/70 animate-pulse shrink-0" />
      <span className="transition-opacity duration-300">{phrase}</span>
      {elapsedSeconds >= 1 && (
        <span className="text-[#9CA3AF] dark:text-slate-500">
          · {formatElapsed(elapsedSeconds)}
        </span>
      )}
    </div>
  );
}

function getPublicShareUrl(): string {
  const configured = (import.meta.env.VITE_PUBLIC_URL as string | undefined)?.trim();
  if (configured) {
    try {
      const parsed = new URL(configured);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.origin;
      }
    } catch {
      // Fall back to current origin
    }
  }
  return window.location.origin;
}

function getLiveCampusPulse(): {
  dateLabel: string;
  phaseLabel: string;
  note: string;
} {
  const now = new Date();
  const dateLabel = new Intl.DateTimeFormat('en-NG', {
    timeZone: 'Africa/Lagos',
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).format(now);

  const lagosIso = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Lagos',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);

  const todayMs = Date.parse(`${lagosIso}T00:00:00Z`);
  const janReturnMs = Date.parse('2027-01-04T00:00:00Z');
  const rainBreakMs = Date.parse('2027-04-05T00:00:00Z');
  const rainResumeMs = Date.parse('2027-04-17T00:00:00Z');

  if (lagosIso < '2026-12-22') {
    const days = Math.max(1, Math.ceil((Date.parse('2026-12-22T00:00:00Z') - todayMs) / 86400000));
    return {
      dateLabel,
      phaseLabel: 'Harmattan Session',
      note: `${days}d to Dec 22 break`,
    };
  }
  if (lagosIso < '2027-01-04') {
    const days = Math.max(1, Math.ceil((janReturnMs - todayMs) / 86400000));
    return {
      dateLabel,
      phaseLabel: 'End-of-Year Break',
      note: `${days}d to Jan 4 return window`,
    };
  }
  if (lagosIso < '2027-04-05') {
    const days = Math.max(1, Math.ceil((rainBreakMs - todayMs) / 86400000));
    return {
      dateLabel,
      phaseLabel: 'Harmattan Semester',
      note: `${days}d to Apr 5 break`,
    };
  }
  if (lagosIso < '2027-04-17') {
    const days = Math.max(1, Math.ceil((rainResumeMs - todayMs) / 86400000));
    return {
      dateLabel,
      phaseLabel: 'Inter-Semester Break',
      note: `${days}d to Rain resumption`,
    };
  }
  return {
    dateLabel,
    phaseLabel: '2026/2027 Session',
    note: 'Live OAU campus guide',
  };
}

interface ChatAssistantViewProps {
  messages: ChatMessage[];
  sessions: ChatSession[];
  activeSessionId: string;
  userProfile: UserProfile;
  onSignOut: () => void;
  onSelectSession: (id: string) => void;
  onArchiveSession: (id: string) => void;
  onUnarchiveSession: (id: string) => void;
  onDeleteSession: (id: string) => void;
  isLoading: boolean;
  isLoadingMessages?: boolean;
  attachedContext: AttachedContext | null;
  onClearContext: () => void;
  onAttachContext: (ctx: AttachedContext) => void;
  onSendMessage: (text: string) => void;
  onEditMessage: (messageId: string, newText: string) => void;
  onResetChat: () => void;
  onOpenMapRoute: (req: MapNavigationRequest) => void;
  onNavigateSection: (section: AppSection) => void;
  gpsCoords: UserCoordinates | null;
  gpsStatus: GpsStatus;
  gpsNearest: { location: CampusLocation; distanceMeters: number } | null;
  gpsError: string | null;
  onRequestGps: () => void;
  onClearGps: () => void;
  onOpenSupport: (tierId?: string) => void;
  activePartners?: SponsoredPartnerSummary[];
  onUpdateBirthday?: (mmdd: string | null) => Promise<void>;
  themeMode: ThemeMode;
  onSetThemeMode: (mode: ThemeMode) => void;
}

const QUICK_PROMPTS = [
  {
    title: 'Latest OAU updates',
    subtitle: 'Break & resumption dates',
    prompt: 'When are we resuming in OAU? Give me the latest verified academic calendar update.',
  },
  {
    title: 'Cafeterias near me',
    subtitle: 'New Buka, SUB & food spots',
    prompt:
      'Find cafeterias and bukas near me on OAU campus (such as New Buka, SUB, Forks & Fingers, or hostel dining spots) and tell me how to get there.',
  },
  {
    title: 'Spider Building route',
    subtitle: 'Directions from my location',
    prompt: 'How do I get from my current location to Spider Building? Give me step-by-step directions.',
  },
  {
    title: 'Fresher medical clearance',
    subtitle: 'Health Centre steps & documents',
    prompt: 'What are the exact steps and documents needed for OAU fresher medical clearance at the Health Centre?',
  },
  {
    title: 'OAU 5.0 GPA scale',
    subtitle: 'First Class & CGPA guide',
    prompt: 'Explain the OAU 5.0 grading system and what CGPA I need for First Class or Second Class Upper.',
  },
  {
    title: 'DSA & Hostel balloting',
    subtitle: 'Location & accommodation tips',
    prompt: 'Where is the Division of Student Affairs (DSA) located and how does OAU hostel allocation work?',
  },
  {
    title: 'Campus shuttles & fares',
    subtitle: '₦100 / ₦200 bus & bike routes',
    prompt: 'How do OAU campus shuttles, yellow buses, and town transport fares work between Campus Gate, hostels, and Academic Area?',
  },
];

function toSafeHttpUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (!parsed.hostname.includes('.')) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function renderExternalAnchor(href: string, label: string, key: string) {
  return (
    <a
      key={key}
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="text-[#0F2942] dark:text-amber-300 underline decoration-[#C89B2B] decoration-[1.5px] underline-offset-2 font-medium hover:opacity-80 inline-flex items-baseline gap-0.5 break-all"
    >
      <span>{label}</span>
      <ExternalLink className="w-3 h-3 shrink-0 self-center opacity-75" aria-hidden="true" />
    </a>
  );
}

// Matches [Label](url), full https?:// URLs, or bare official/Nigerian university domains (e.g. eportal.oauife.edu.ng)
const INLINE_LINK_REGEX =
  /(\[[^\]\n]+\]\((?:https?:\/\/)?[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(?:\/[^\s)]*)?\)|https?:\/\/[^\s<>()]+|\b(?:[a-zA-Z0-9-]+\.)*(?:oauife\.edu\.ng|edu\.ng|gov\.ng|nysc\.org\.ng)(?:\/[^\s<>()]*)?)/gi;

function renderTextWithLinks(text: string, keyPrefix: string) {
  const cleanPlain = text
    .replace(/\*{2,}/g, '')
    .replace(/(^|\s)\*(?=\s|$)/g, '$1')
    .replace(/\*+/g, '');

  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let matchIndex = 0;
  INLINE_LINK_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = INLINE_LINK_REGEX.exec(cleanPlain)) !== null) {
    const start = match.index;
    let raw = match[0];

    if (start > lastIndex) {
      nodes.push(<span key={`${keyPrefix}-t-${matchIndex}`}>{cleanPlain.slice(lastIndex, start)}</span>);
    }

    // Handle markdown link: [Label](url)
    const mdMatch = raw.match(/^\[([^\]\n]+)\]\(([^)\s]+)\)$/);
    if (mdMatch) {
      const label = mdMatch[1].trim();
      const safeHref = toSafeHttpUrl(mdMatch[2]);
      if (safeHref) {
        nodes.push(renderExternalAnchor(safeHref, label, `${keyPrefix}-l-${matchIndex}`));
      } else {
        nodes.push(<span key={`${keyPrefix}-t2-${matchIndex}`}>{label}</span>);
      }
      lastIndex = start + raw.length;
      matchIndex += 1;
      continue;
    }

    // Strip trailing sentence punctuation from bare/full URLs
    let trailing = '';
    while (raw.length > 0 && /[.,;:!?)]$/.test(raw)) {
      trailing = raw.slice(-1) + trailing;
      raw = raw.slice(0, -1);
    }

    const safeHref = toSafeHttpUrl(raw);
    if (safeHref) {
      const displayLabel = raw.replace(/^https?:\/\//i, '').replace(/\/$/, '');
      nodes.push(renderExternalAnchor(safeHref, displayLabel, `${keyPrefix}-l-${matchIndex}`));
      if (trailing) {
        nodes.push(<span key={`${keyPrefix}-tr-${matchIndex}`}>{trailing}</span>);
      }
    } else {
      nodes.push(<span key={`${keyPrefix}-raw-${matchIndex}`}>{match[0]}</span>);
    }

    lastIndex = start + match[0].length;
    matchIndex += 1;
  }

  if (lastIndex < cleanPlain.length) {
    nodes.push(<span key={`${keyPrefix}-end`}>{cleanPlain.slice(lastIndex)}</span>);
  }

  return nodes.length > 0 ? nodes : cleanPlain;
}

function renderFormattedLine(line: string, keyPrefix: string) {
  const cleanedLine = line
    .replace(/^\s*#{1,6}\s+/, '')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*{3,}([^*\n]+?)\*{3,}/g, '**$1**');

  // Protect markdown links first so underscores inside URLs never trigger italics
  const tokenRegex =
    /(\[[^\]\n]+\]\((?:https?:\/\/)?[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(?:\/[^\s)]*)?\)|\*\*[^*\n]+?\*\*|__[^_\n]+?__|\*[^*\s][^*\n]*?\*|(?<!\w)_[^_\s][^_\n]*?_(?!\w))/g;
  const parts = cleanedLine.split(tokenRegex);

  return parts.map((seg, idx) => {
    if (!seg) return null;

    if (/^\[[^\]\n]+\]\([^)\s]+\)$/.test(seg)) {
      return <span key={`${keyPrefix}-md-${idx}`}>{renderTextWithLinks(seg, `${keyPrefix}-md-${idx}`)}</span>;
    }

    if (
      (seg.startsWith('**') && seg.endsWith('**') && seg.length > 4) ||
      (seg.startsWith('__') && seg.endsWith('__') && seg.length > 4)
    ) {
      const inner = seg.slice(2, -2).replace(/\*+/g, '').replace(/^#+\s*/, '');
      return (
        <strong key={`${keyPrefix}-${idx}`} className="font-semibold text-[#0F2942] dark:text-white">
          {renderTextWithLinks(inner, `${keyPrefix}-b-${idx}`)}
        </strong>
      );
    }

    if (
      (seg.startsWith('*') && seg.endsWith('*') && seg.length > 2) ||
      (seg.startsWith('_') && seg.endsWith('_') && seg.length > 2)
    ) {
      const inner = seg.slice(1, -1).replace(/\*+/g, '');
      return (
        <em key={`${keyPrefix}-${idx}`} className="italic text-[#374151] dark:text-slate-200">
          {renderTextWithLinks(inner, `${keyPrefix}-i-${idx}`)}
        </em>
      );
    }

    return <span key={`${keyPrefix}-${idx}`}>{renderTextWithLinks(seg, `${keyPrefix}-p-${idx}`)}</span>;
  });
}

type ParsedBlock =
  | { type: 'heading'; text: string }
  | { type: 'ul'; items: string[] }
  | { type: 'ol'; items: string[] }
  | { type: 'callout'; label: string; text: string }
  | { type: 'paragraph'; text: string };

function normalizeTextForDisplay(text: string): string {
  return text
    .replace(/\r\n/g, '\n')
    .replace(/([.:;!?])(\s*\*\*[^*\n]{2,80}\*\*)/g, '$1\n\n$2')
    .replace(/(\*\*[^*\n]{2,80}\*\*)\s*[-•]\s+/g, '$1\n- ')
    .replace(/([.:;!?])\s*-\s+(?=[A-Z*])/g, '$1\n- ')
    .replace(/([.:;!?])\s+(\d+[.)]\s+[A-Z*])/g, '$1\n$2')
    .replace(/^\s*([-*_])\1{2,}\s*$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function formatTextForCopy(text: string): string {
  return normalizeTextForDisplay(text)
    .replace(/\[([^\]\n]+)\]\(([^)\s]+)\)/g, '$1 ($2)')
    .replace(/`([^`\n]+)`/g, '$1')
    .replace(/^\s*#{1,6}\s+/gm, '')
    .replace(/\*{2,}([^*\n]+?)\*{2,}/g, '$1')
    .replace(/^\s*[-*]\s+/gm, '• ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function parseFormattedBlocks(text: string): ParsedBlock[] {
  const normalized = normalizeTextForDisplay(text);

  if (!normalized) return [];

  const rawLines = normalized.split('\n');
  const blocks: ParsedBlock[] = [];
  let currentUl: string[] = [];
  let currentOl: string[] = [];

  const flushLists = () => {
    if (currentUl.length > 0) {
      blocks.push({ type: 'ul', items: currentUl });
      currentUl = [];
    }
    if (currentOl.length > 0) {
      blocks.push({ type: 'ol', items: currentOl });
      currentOl = [];
    }
  };

  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      flushLists();
      continue;
    }

    if (/^([-*_])\1{2,}$/.test(trimmed)) {
      flushLists();
      continue;
    }

    // Markdown heading (e.g. "### Title" or "### **Title**")
    if (/^#{1,6}\s+/.test(trimmed)) {
      flushLists();
      blocks.push({
        type: 'heading',
        text: trimmed.replace(/^#{1,6}\s+/, '').replace(/[*_`]+/g, '').trim(),
      });
      continue;
    }

    // Standalone bold line treated cleanly as a section label (e.g. "**Shuttle Tip**" or "**Opening Hours:**")
    if (/^\*\*[^*\n]{2,80}\*\*:?$/.test(trimmed)) {
      flushLists();
      blocks.push({
        type: 'heading',
        text: trimmed.replace(/^\*\*|\*\*:?$/g, '').replace(/:$/, '').trim(),
      });
      continue;
    }

    // Tip / Note / Important callout line
    const calloutMatch = trimmed.match(
      /^(?:\*\*)?(Tip|Quick Tip|Note|Important|Reminder|Heads up)\s*:(?:\*\*)?\s+(.+)$/i,
    );
    if (calloutMatch) {
      flushLists();
      blocks.push({
        type: 'callout',
        label: calloutMatch[1],
        text: calloutMatch[2].trim(),
      });
      continue;
    }

    // Unordered list item ("- ", "* ", "• ")
    const ulMatch = trimmed.match(/^[-*•]\s+(.+)$/);
    if (ulMatch) {
      if (currentOl.length > 0) {
        blocks.push({ type: 'ol', items: currentOl });
        currentOl = [];
      }
      currentUl.push(ulMatch[1]);
      continue;
    }

    // Ordered list item ("1. ", "2) ")
    const olMatch = trimmed.match(/^\d+[.)]\s+(.+)$/);
    if (olMatch) {
      if (currentUl.length > 0) {
        blocks.push({ type: 'ul', items: currentUl });
        currentUl = [];
      }
      currentOl.push(olMatch[1]);
      continue;
    }

    flushLists();
    blocks.push({ type: 'paragraph', text: trimmed });
  }

  flushLists();
  return blocks;
}

function FormattedResponseText({ text }: { text: string }) {
  const blocks = parseFormattedBlocks(text);
  return (
    <div className="space-y-3 text-[15px] leading-[1.65] text-[#1F2937] dark:text-slate-200">
      {blocks.map((block, blockIdx) => {
        if (block.type === 'heading') {
          return (
            <h4
              key={blockIdx}
              className={`font-semibold text-[#0F2942] dark:text-amber-300 text-[14.5px] tracking-tight ${
                blockIdx > 0 ? 'pt-3 mt-1 border-t border-[#0F2942]/8 dark:border-slate-800/80' : ''
              }`}
            >
              {block.text}
            </h4>
          );
        }

        if (block.type === 'callout') {
          return (
            <div
              key={blockIdx}
              className="rounded-r-xl border-l-[3px] border-[#C89B2B] bg-amber-50/55 dark:bg-amber-950/20 px-3.5 py-2.5 text-[14px] leading-relaxed text-[#374151] dark:text-slate-200"
            >
              <span className="font-semibold text-[#0F2942] dark:text-amber-300 mr-1">
                {block.label}:
              </span>
              {renderFormattedLine(block.text, `${blockIdx}-callout`)}
            </div>
          );
        }

        if (block.type === 'ul') {
          return (
            <ul key={blockIdx} className="space-y-2 pl-4 list-disc marker:text-[#C89B2B]">
              {block.items.map((item, itemIdx) => (
                <li key={itemIdx} className="pl-1 leading-[1.6]">
                  {renderFormattedLine(item, `${blockIdx}-ul-${itemIdx}`)}
                </li>
              ))}
            </ul>
          );
        }

        if (block.type === 'ol') {
          return (
            <ol key={blockIdx} className="space-y-2.5 list-none pl-0">
              {block.items.map((item, itemIdx) => (
                <li key={itemIdx} className="flex items-start gap-2.5 leading-[1.6]">
                  <span className="mt-1 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0F2942]/10 dark:bg-amber-400/15 text-[11px] font-bold text-[#0F2942] dark:text-amber-300 tabular-nums">
                    {itemIdx + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    {renderFormattedLine(item, `${blockIdx}-ol-${itemIdx}`)}
                  </div>
                </li>
              ))}
            </ol>
          );
        }

        return (
          <p key={blockIdx} className="whitespace-pre-line">
            {renderFormattedLine(block.text, `${blockIdx}-p`)}
          </p>
        );
      })}
    </div>
  );
}

function AttachmentCard({
  attachment,
  onOpenMapRoute,
  onNavigateSection,
}: {
  attachment: ChatAttachment;
  onOpenMapRoute: (req: MapNavigationRequest) => void;
  onNavigateSection: (section: AppSection) => void;
}) {
  if (attachment.type === 'route') {
    const route = attachment.data;
    return (
      <div className="mt-3 rounded-2xl border border-[#0F2942]/12 dark:border-slate-700 bg-[#F8F8F6] dark:bg-slate-900/70 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#0F2942]/10 dark:border-slate-800">
          <div>
            <p className="text-xs font-medium text-[#6B7280] dark:text-slate-400">
              {route.gpsOrigin
                ? route.gpsOrigin.isOffCampus
                  ? `From Your GPS (${(route.gpsOrigin.distanceToNearestMeters / 1000).toFixed(1)} km from Gate)`
                  : `From Your GPS (${route.gpsOrigin.distanceToNearestMeters} m from ${route.gpsOrigin.nearestLandmarkName})`
                : 'Verified Campus Route'}{' '}
              · {route.shuttleSuggested ? 'Shuttle Recommended' : 'Walkable Corridor'}
            </p>
            <h4 className="text-base font-semibold text-[#0F2942] dark:text-white mt-0.5">
              {route.gpsOrigin ? `My GPS → ${route.to.shortName}` : `${route.from.shortName} → ${route.to.shortName}`}
            </h4>
          </div>
          <div className="text-right tabular-nums">
            <span className="text-lg font-bold text-[#0F2942] dark:text-amber-400">
              {route.estimatedWalkMinutes} min
            </span>
            <p className="text-xs text-[#6B7280] dark:text-slate-400">
              {route.totalDistanceMeters} m walk
            </p>
          </div>
        </div>

        {route.steps.length > 0 && (
          <ol className="mt-3 space-y-2">
            {route.steps.map((step, i) => (
              <li key={i} className="flex items-start gap-2.5 text-sm">
                <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0F2942] text-[11px] font-semibold text-white tabular-nums">
                  {i + 1}
                </span>
                <div className="min-w-0">
                  <p className="text-[#111827] dark:text-slate-100 font-medium">{step.instruction}</p>
                  <p className="text-xs text-[#6B7280] dark:text-slate-400 mt-0.5 tabular-nums">
                    {step.distanceMeters} m · {step.walkMinutes} min · {step.landmarkHint}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        )}

        <div className="mt-3.5 pt-3 border-t border-[#0F2942]/10 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-[#4B5563] dark:text-slate-300 flex items-center gap-1.5">
            <Footprints className="w-3.5 h-3.5 text-[#B8860B] shrink-0" />
            {route.shuttleNote}
          </span>
          <button
            type="button"
            onClick={() =>
              onOpenMapRoute({
                fromId: route.from.id,
                toId: route.to.id,
                useGpsOrigin: Boolean(route.gpsOrigin),
              })
            }
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0F2942] text-white text-xs font-semibold hover:bg-[#193B5E] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Compass className="w-3.5 h-3.5" />
            Open on Campus Map
          </button>
        </div>
      </div>
    );
  }

  if (attachment.type === 'place') {
    const { location } = attachment.data;
    return (
      <div className="mt-3 rounded-2xl border border-[#0F2942]/12 dark:border-slate-700 bg-[#F8F8F6] dark:bg-slate-900/70 p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs text-[#6B7280] dark:text-slate-400">
              {location.zone} · {location.hours}
            </p>
            <h4 className="text-base font-semibold text-[#0F2942] dark:text-white mt-0.5">
              {location.name}
            </h4>
          </div>
          <button
            type="button"
            onClick={() => onOpenMapRoute({ toId: location.id })}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0F2942] text-white text-xs font-semibold hover:bg-[#193B5E] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <MapPin className="w-3.5 h-3.5" />
            Show on Map
          </button>
        </div>
        <p className="text-sm text-[#4B5563] dark:text-slate-300 mt-2 leading-relaxed">
          {location.description}
        </p>
        <p className="text-xs text-[#6B7280] dark:text-slate-400 mt-2">
          Services: {location.services.join(' · ')}
        </p>
      </div>
    );
  }

  if (attachment.type === 'fresher') {
    const { checklist } = attachment.data;
    return (
      <div className="mt-3 rounded-2xl border border-[#0F2942]/12 dark:border-slate-700 bg-[#F8F8F6] dark:bg-slate-900/70 p-4">
        <div className="flex items-center justify-between gap-3 pb-2.5 border-b border-[#0F2942]/10 dark:border-slate-800">
          <div>
            <p className="text-xs text-[#6B7280] dark:text-slate-400">Verified Fresher Onboarding</p>
            <h4 className="text-sm font-semibold text-[#0F2942] dark:text-white">
              Related Registration Steps
            </h4>
          </div>
          <button
            type="button"
            onClick={() => onNavigateSection('fresher')}
            className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#0F2942]/20 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-[#0F2942] dark:text-slate-100 hover:bg-[#EFECE6] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5" />
            Fresher&apos;s Guide
          </button>
        </div>
        <div className="mt-2.5 space-y-2">
          {checklist.map((item) => (
            <div key={item.id} className="text-sm">
              <p className="font-medium text-[#111827] dark:text-slate-100">{item.title}</p>
              <p className="text-xs text-[#6B7280] dark:text-slate-400">
                {item.office} · Needed: {item.documentsNeeded.slice(0, 3).join(', ')}
              </p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (attachment.type === 'academic') {
    const { faculties, gradeScale } = attachment.data;
    return (
      <div className="mt-3 rounded-2xl border border-[#0F2942]/12 dark:border-slate-700 bg-[#F8F8F6] dark:bg-slate-900/70 p-4">
        <div className="flex items-center justify-between gap-3 pb-2.5 border-b border-[#0F2942]/10 dark:border-slate-800">
          <div>
            <p className="text-xs text-[#6B7280] dark:text-slate-400">OAU Academic Reference</p>
            <h4 className="text-sm font-semibold text-[#0F2942] dark:text-white">
              {gradeScale ? '5.0 Grading System & Faculties' : 'Faculty & Academic Guidance'}
            </h4>
          </div>
          <button
            type="button"
            onClick={() => onNavigateSection('academics')}
            className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#0F2942]/20 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-[#0F2942] dark:text-slate-100 hover:bg-[#EFECE6] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <GraduationCap className="w-3.5 h-3.5" />
            Open GPA &amp; Academics
          </button>
        </div>
        {gradeScale && (
          <div className="mt-2.5 grid grid-cols-3 sm:grid-cols-6 gap-2 text-center tabular-nums">
            {gradeScale.map((g) => (
              <div
                key={g.grade}
                className="rounded-xl bg-white dark:bg-slate-800 border border-[#0F2942]/10 dark:border-slate-700 py-1.5 px-2"
              >
                <div className="text-sm font-bold text-[#0F2942] dark:text-white">{g.grade}</div>
                <div className="text-[11px] text-[#6B7280] dark:text-slate-400">
                  {g.range} · {g.points}pt
                </div>
              </div>
            ))}
          </div>
        )}
        {faculties.length > 0 && (
          <div className="mt-2.5 space-y-1.5">
            {faculties.map((f) => (
              <div key={f.name} className="text-xs text-[#4B5563] dark:text-slate-300">
                <span className="font-semibold text-[#111827] dark:text-white">{f.name}</span> ({f.degreeDuration}) ·{' '}
                {f.departments.slice(0, 4).join(', ')}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (attachment.type === 'partner') {
    const { partners } = attachment.data;
    if (!partners || partners.length === 0) return null;
    return (
      <div className="mt-3 rounded-2xl border border-[#C89B2B]/40 dark:border-amber-700/50 bg-amber-50/40 dark:bg-amber-950/15 p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#C89B2B]/25">
          <p className="text-xs font-bold text-[#0F2942] dark:text-amber-300 flex items-center gap-1.5">
            <Store className="w-3.5 h-3.5 text-[#B8860B]" />
            Verified Campus Partners · Sponsored
          </p>
          <button
            type="button"
            onClick={() => onNavigateSection('directory')}
            className="text-[11px] font-semibold text-[#0F2942] dark:text-amber-300 hover:underline cursor-pointer"
          >
            View all
          </button>
        </div>
        <div className="space-y-2.5">
          {partners.map((partner) => {
            const phone = normalizePartnerPhone(partner.whatsappPhone || partner.contactInfo);
            return (
              <div
                key={partner.id || partner.name}
                className="rounded-xl bg-white dark:bg-slate-900 border border-[#0F2942]/10 dark:border-slate-800 p-3 space-y-2"
              >
                <div>
                  <p className="text-[11px] font-medium text-[#B8860B] dark:text-amber-400 flex items-center gap-1">
                    {partner.tier === 'featured' && (
                      <Star className="w-3 h-3 fill-[#C89B2B] text-[#C89B2B]" />
                    )}
                    {partner.tier === 'featured' ? 'Featured · ' : ''}
                    {partner.category} · {partner.zone}
                  </p>
                  <p className="text-sm font-bold text-[#0F2942] dark:text-white">
                    {partner.name}
                  </p>
                  <p className="text-xs text-[#4B5563] dark:text-slate-300 mt-0.5">
                    {partner.summary}
                  </p>
                </div>
                {(() => {
                  const hasMapPin =
                    partner.presenceType !== 'online' &&
                    Boolean(
                      (typeof partner.latitude === 'number' && typeof partner.longitude === 'number') ||
                        partner.formattedAddress ||
                        partner.zone ||
                        partner.campusLocationId,
                    );
                  const openPartnerOnMap = () => {
                    const hasCoords =
                      typeof partner.latitude === 'number' &&
                      typeof partner.longitude === 'number' &&
                      Number.isFinite(partner.latitude) &&
                      Number.isFinite(partner.longitude);
                    if (hasCoords) {
                      onOpenMapRoute({
                        customPin: {
                          id: partner.id || partner.name,
                          title: partner.name,
                          subtitle: `Sponsored · ${partner.category}`,
                          address: partner.formattedAddress || partner.contactInfo || partner.zone,
                          coords: { lat: partner.latitude!, lng: partner.longitude! },
                          googlePlaceId: partner.googlePlaceId,
                          whatsappPhone: partner.whatsappPhone,
                          websiteUrl: partner.websiteUrl,
                          isPartner: true,
                        },
                      });
                    } else if (partner.formattedAddress || partner.zone) {
                      onOpenMapRoute({
                        customPin: {
                          id: partner.id || partner.name,
                          title: partner.name,
                          subtitle: `Sponsored · ${partner.category}`,
                          address: partner.formattedAddress || partner.zone,
                          lookupQuery: partner.formattedAddress || partner.zone,
                          whatsappPhone: partner.whatsappPhone,
                          websiteUrl: partner.websiteUrl,
                          isPartner: true,
                        },
                      });
                    } else if (partner.campusLocationId) {
                      onOpenMapRoute({ toId: partner.campusLocationId });
                    }
                  };

                  if (!phone && !partner.websiteUrl && !hasMapPin) return null;
                  return (
                    <div className="flex flex-wrap gap-1.5">
                      {phone && (
                        <>
                          <a
                            href={buildPartnerWhatsAppUrl(partner.name, phone.waDigits)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-h-[34px] px-2.5 rounded-lg bg-[#1E605A] text-white text-[11px] font-semibold hover:bg-[#184E49] inline-flex items-center gap-1"
                          >
                            <MessageCircle className="w-3 h-3" />
                            WhatsApp
                          </a>
                          <a
                            href={phone.telHref}
                            className="min-h-[34px] px-2.5 rounded-lg border border-[#0F2942]/15 dark:border-slate-700 text-[11px] font-semibold text-[#0F2942] dark:text-slate-100 inline-flex items-center gap-1"
                          >
                            <Phone className="w-3 h-3" />
                            Call
                          </a>
                        </>
                      )}
                      {(() => {
                        if (!partner.websiteUrl) return null;
                        try {
                          const parsed = new URL(partner.websiteUrl);
                          if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
                          return (
                            <a
                              href={parsed.toString()}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="min-h-[34px] px-2.5 rounded-lg border border-[#0F2942]/15 dark:border-slate-700 text-[11px] font-semibold text-[#0F2942] dark:text-slate-100 inline-flex items-center gap-1"
                            >
                              <Globe className="w-3 h-3" />
                              Website
                            </a>
                          );
                        } catch {
                          return null;
                        }
                      })()}
                      {hasMapPin && (
                        <button
                          type="button"
                          onClick={openPartnerOnMap}
                          className="min-h-[34px] px-2.5 rounded-lg border border-[#0F2942]/15 dark:border-slate-700 text-[11px] font-semibold text-[#0F2942] dark:text-slate-100 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <MapPin className="w-3 h-3" />
                          Map
                        </button>
                      )}
                    </div>
                  );
                })()}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (attachment.type === 'sources') {
    const safeSources = attachment.data.sources
      .map((s) => {
        const href = toSafeHttpUrl(s.url);
        if (!href) return null;
        let host = href;
        try {
          host = new URL(href).hostname.replace(/^www\./i, '');
        } catch {
          // keep href fallback
        }
        return {
          title: (s.title || host).trim(),
          host,
          href,
        };
      })
      .filter((item): item is { title: string; host: string; href: string } => Boolean(item));

    if (safeSources.length === 0) return null;

    return (
      <div className="mt-2.5 rounded-2xl border border-[#0F2942]/12 dark:border-slate-700 bg-white/95 dark:bg-slate-900/80 p-3 shadow-xs">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#0F2942]/70 dark:text-slate-300 mb-2">
          <Globe className="w-3.5 h-3.5 text-[#008751]" />
          Sources
        </div>
        <div className="flex flex-wrap gap-1.5">
          {safeSources.map((source) => (
            <a
              key={source.href}
              href={source.href}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 max-w-full rounded-lg border border-[#0F2942]/12 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800/80 px-2.5 py-1.5 text-[11px] font-medium text-[#0F2942] dark:text-slate-100 hover:border-[#008751]/50 hover:text-[#008751] dark:hover:text-emerald-400 transition-colors"
              title={source.title}
            >
              <span className="truncate max-w-[210px]">{source.title}</span>
              <ExternalLink className="w-3 h-3 shrink-0 opacity-70" />
            </a>
          ))}
        </div>
      </div>
    );
  }

  return null;
}

export default function ChatAssistantView({
  messages,
  sessions,
  activeSessionId,
  userProfile,
  onSignOut,
  onSelectSession,
  onArchiveSession,
  onUnarchiveSession,
  onDeleteSession,
  isLoading,
  isLoadingMessages = false,
  attachedContext,
  onClearContext,
  onAttachContext,
  onSendMessage,
  onEditMessage,
  onResetChat,
  onOpenMapRoute,
  onNavigateSection,
  gpsCoords,
  gpsStatus,
  gpsNearest,
  gpsError,
  onRequestGps,
  onClearGps,
  onOpenSupport,
  activePartners = [],
  onUpdateBirthday,
  themeMode,
  onSetThemeMode,
}: ChatAssistantViewProps) {
  const [input, setInput] = useState('');
  const [showContextPicker, setShowContextPicker] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [showScrollDown, setShowScrollDown] = useState(false);
  const [actionMenuMsgId, setActionMenuMsgId] = useState<string | null>(null);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [shareAppCopied, setShareAppCopied] = useState(false);
  const messagesContainerRef = useRef<HTMLDivElement | null>(null);
  const composerInputRef = useRef<HTMLInputElement | null>(null);
  const latestMsgRef = useRef<HTMLDivElement | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const prevSessionIdRef = useRef<string>(activeSessionId);
  const prevMessageCountRef = useRef<number>(messages.length);
  const pressTimerRef = useRef<number | null>(null);
  const pressStartRef = useRef<{ x: number; y: number } | null>(null);

  const handleMessagesScroll = () => {
    const el = messagesContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowScrollDown(distanceFromBottom > 60);
  };

  useEffect(() => {
    const sessionChanged = prevSessionIdRef.current !== activeSessionId;
    const prevCount = prevMessageCountRef.current;
    prevSessionIdRef.current = activeSessionId;
    prevMessageCountRef.current = messages.length;

    if (sessionChanged) {
      requestAnimationFrame(() => handleMessagesScroll());
      return;
    }

    const lastMsg = messages[messages.length - 1];
    if (isLoading || (messages.length > prevCount && lastMsg?.role === 'user')) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    } else if (messages.length > prevCount && lastMsg?.role === 'model') {
      latestMsgRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      requestAnimationFrame(() => handleMessagesScroll());
    }
  }, [activeSessionId, messages, isLoading]);

  const scrollToBottom = () => {
    const el = messagesContainerRef.current;
    if (el) {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    }
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
    setShowScrollDown(false);
  };

  useEffect(() => {
    if (!actionMenuMsgId) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActionMenuMsgId(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [actionMenuMsgId]);

  const cancelLongPress = () => {
    if (pressTimerRef.current !== null) {
      window.clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
    pressStartRef.current = null;
  };

  const startLongPress = (msgId: string, clientX: number, clientY: number) => {
    cancelLongPress();
    pressStartRef.current = { x: clientX, y: clientY };
    pressTimerRef.current = window.setTimeout(() => {
      setActionMenuMsgId(msgId);
      pressTimerRef.current = null;
    }, 420);
  };

  const cancelLongPressIfMoved = (clientX: number, clientY: number) => {
    if (!pressStartRef.current) return;
    const dx = Math.abs(clientX - pressStartRef.current.x);
    const dy = Math.abs(clientY - pressStartRef.current.y);
    if (dx > 10 || dy > 10) {
      cancelLongPress();
    }
  };

  const handleCopyMessage = async (msg: ChatMessage) => {
    try {
      const textToCopy = msg.role === 'model' ? formatTextForCopy(msg.text) : msg.text;
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(textToCopy);
      } else {
        const ta = document.createElement('textarea');
        ta.value = textToCopy;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopiedMsgId(msg.id);
      window.setTimeout(() => {
        setCopiedMsgId((curr) => (curr === msg.id ? null : curr));
      }, 1800);
    } catch {
      // Ignore clipboard failures
    } finally {
      setActionMenuMsgId(null);
    }
  };

  const handleStartEditMessage = (msg: ChatMessage) => {
    setActionMenuMsgId(null);
    if (msg.role === 'user') {
      setEditingMsgId(msg.id);
      setEditDraft(msg.text);
    } else {
      setInput(msg.text);
      requestAnimationFrame(() => composerInputRef.current?.focus());
    }
  };

  const handleSaveEditedMessage = (e: FormEvent, msgId: string) => {
    e.preventDefault();
    const trimmed = editDraft.trim();
    if (!trimmed || isLoading) return;
    setEditingMsgId(null);
    setEditDraft('');
    onEditMessage(msgId, trimmed);
  };

  const activeChats = sessions.filter((s) => !s.archived);
  const archivedChats = sessions.filter((s) => s.archived);
  const displayName = userProfile.preferredCallName || userProfile.firstName;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isLoading) return;
    onSendMessage(trimmed);
    setInput('');
  };

  const handleAttachLocation = (loc: CampusLocation) => {
    onAttachContext({
      title: loc.name,
      detail: `${loc.zone} · ${loc.hours} · Services: ${loc.services.join(', ')}`,
      locationId: loc.id,
    });
    setShowContextPicker(false);
  };

  const renderProfileAndHistorySection = () => (
    <div className="space-y-4">
      {/* Signed-in User Account Card */}
      <div className="rounded-xl bg-[#F8F8F6] dark:bg-slate-800/70 border border-[#0F2942]/10 dark:border-slate-700 p-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#0F2942] text-[#C89B2B] flex items-center justify-center shrink-0">
              <User className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#0F2942] dark:text-white truncate">
                {userProfile.firstName} {userProfile.lastName}
              </p>
              <p className="text-[11px] text-[#6B7280] dark:text-slate-400 truncate">
                @{userProfile.username}
                {userProfile.nickname ? ` · “${userProfile.nickname}”` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="min-h-[36px] min-w-[36px] rounded-lg text-[#4B5563] dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 flex items-center justify-center cursor-pointer shrink-0"
            aria-label="Sign out"
            title="Sign out"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Chat History */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold text-[#6B7280] dark:text-slate-400">
            Chat History ({activeChats.length})
          </h3>
          <button
            type="button"
            onClick={onResetChat}
            className="min-h-[32px] px-2.5 py-1 rounded-lg bg-[#0F2942] text-white text-[11px] font-semibold hover:bg-[#193B5E] inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            New Chat
          </button>
        </div>

        <div className="space-y-1 max-h-52 overflow-y-auto pr-0.5">
          {activeChats.map((chat) => {
            const isSelected = chat.id === activeSessionId;
            return (
              <div
                key={chat.id}
                className={`group rounded-xl border transition-colors flex items-center gap-1 px-2 py-1.5 ${
                  isSelected
                    ? 'bg-[#0F2942]/8 dark:bg-amber-400/10 border-[#0F2942]/25 dark:border-amber-400/30'
                    : 'bg-white dark:bg-slate-900 border-transparent hover:bg-[#F8F8F6] dark:hover:bg-slate-800/70'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectSession(chat.id)}
                  className="flex-1 min-w-0 text-left py-1 px-1 cursor-pointer"
                >
                  <p
                    className={`text-xs truncate ${
                      isSelected
                        ? 'font-semibold text-[#0F2942] dark:text-amber-300'
                        : 'font-medium text-[#111827] dark:text-slate-200'
                    }`}
                  >
                    {chat.title}
                  </p>
                  <p className="text-[10px] text-[#6B7280] dark:text-slate-400 tabular-nums">
                    {(chat.messageCount ?? chat.messages.length) === 0
                      ? 'Empty chat'
                      : `${chat.messageCount ?? chat.messages.length} message${(chat.messageCount ?? chat.messages.length) === 1 ? '' : 's'}`}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => onArchiveSession(chat.id)}
                  className="min-w-[32px] min-h-[32px] rounded-lg flex items-center justify-center text-[#6B7280] hover:text-[#0F2942] dark:hover:text-amber-300 hover:bg-white dark:hover:bg-slate-700 cursor-pointer shrink-0"
                  aria-label={`Archive ${chat.title}`}
                  title="Archive chat"
                >
                  <Archive className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteSession(chat.id)}
                  className="min-w-[32px] min-h-[32px] rounded-lg flex items-center justify-center text-[#6B7280] hover:text-red-600 dark:hover:text-red-400 hover:bg-white dark:hover:bg-slate-700 cursor-pointer shrink-0"
                  aria-label={`Delete ${chat.title}`}
                  title="Delete chat"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Archived Chats Section */}
      <div className="border-t border-[#0F2942]/10 dark:border-slate-800 pt-3 space-y-2">
        <button
          type="button"
          onClick={() => setShowArchived((prev) => !prev)}
          className="w-full min-h-[36px] px-2 py-1 rounded-lg flex items-center justify-between text-xs font-semibold text-[#4B5563] dark:text-slate-300 hover:bg-[#F8F8F6] dark:hover:bg-slate-800 cursor-pointer"
          aria-expanded={showArchived}
        >
          <span className="flex items-center gap-1.5">
            <Archive className="w-3.5 h-3.5 text-[#B8860B]" />
            Archived Chats ({archivedChats.length})
          </span>
          {showArchived ? (
            <ChevronDown className="w-3.5 h-3.5" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5" />
          )}
        </button>

        {showArchived && (
          <div className="space-y-1 max-h-40 overflow-y-auto pr-0.5">
            {archivedChats.length === 0 ? (
              <p className="text-[11px] text-[#6B7280] dark:text-slate-400 px-2 py-1.5">
                No archived chats yet.
              </p>
            ) : (
              archivedChats.map((chat) => (
                <div
                  key={chat.id}
                  className="rounded-xl bg-[#F8F8F6] dark:bg-slate-800/60 border border-[#0F2942]/10 dark:border-slate-700 flex items-center gap-1 px-2 py-1.5"
                >
                  <button
                    type="button"
                    onClick={() => onSelectSession(chat.id)}
                    className="flex-1 min-w-0 text-left py-0.5 px-1 cursor-pointer"
                  >
                    <p className="text-xs font-medium text-[#374151] dark:text-slate-200 truncate">
                      {chat.title}
                    </p>
                    <p className="text-[10px] text-[#6B7280] dark:text-slate-400 tabular-nums">
                      {chat.messageCount ?? chat.messages.length} message
                      {(chat.messageCount ?? chat.messages.length) === 1 ? '' : 's'}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => onUnarchiveSession(chat.id)}
                    className="min-w-[32px] min-h-[32px] rounded-lg flex items-center justify-center text-[#0F2942] dark:text-amber-300 hover:bg-white dark:hover:bg-slate-700 cursor-pointer shrink-0"
                    aria-label={`Unarchive ${chat.title}`}
                    title="Restore to Chat History"
                  >
                    <ArchiveRestore className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteSession(chat.id)}
                    className="min-w-[32px] min-h-[32px] rounded-lg flex items-center justify-center text-[#6B7280] hover:text-red-600 dark:hover:text-red-400 hover:bg-white dark:hover:bg-slate-700 cursor-pointer shrink-0"
                    aria-label={`Delete archived ${chat.title}`}
                    title="Delete permanently"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex flex-col lg:flex-row gap-6 h-[calc(100dvh-132px)] lg:h-[calc(100dvh-112px)] min-h-[460px]">
      {/* Desktop Context, History & Companion Rail */}
      <aside className="hidden lg:flex lg:flex-col lg:w-80 shrink-0 rounded-2xl bg-white dark:bg-slate-900 border border-[#0F2942]/10 dark:border-slate-800 p-5 justify-between gap-4 overflow-y-auto">
        <div className="space-y-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-[#0F2942] text-[#C89B2B] flex items-center justify-center font-display font-bold text-lg shrink-0">
              OAU
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-[#0F2942] dark:text-white">
                ChatOAU
              </h2>
              <p className="text-xs text-[#6B7280] dark:text-slate-400">
                Ile-Ife Campus · Verified Guidance
              </p>
            </div>
          </div>

          {renderProfileAndHistorySection()}

          <div className="space-y-1.5 border-t border-[#0F2942]/10 dark:border-slate-800 pt-3">
            <h3 className="text-xs font-semibold text-[#6B7280] dark:text-slate-400">
              Jump to Campus Tools
            </h3>
            <button
              type="button"
              onClick={() => onNavigateSection('map')}
              className="w-full min-h-[40px] px-2.5 py-2 rounded-xl text-left text-xs font-medium text-[#111827] dark:text-slate-100 hover:bg-[#F8F8F6] dark:hover:bg-slate-800 transition-colors flex items-center justify-between cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Compass className="w-4 h-4 text-[#0F2942] dark:text-amber-400" />
                Interactive Campus Map
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-[#9CA3AF]" />
            </button>
            <button
              type="button"
              onClick={() => onNavigateSection('fresher')}
              className="w-full min-h-[40px] px-2.5 py-2 rounded-xl text-left text-xs font-medium text-[#111827] dark:text-slate-100 hover:bg-[#F8F8F6] dark:hover:bg-slate-800 transition-colors flex items-center justify-between cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-[#0F2942] dark:text-amber-400" />
                Fresher&apos;s Guide &amp; Checklist
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-[#9CA3AF]" />
            </button>
            <button
              type="button"
              onClick={() => onNavigateSection('academics')}
              className="w-full min-h-[40px] px-2.5 py-2 rounded-xl text-left text-xs font-medium text-[#111827] dark:text-slate-100 hover:bg-[#F8F8F6] dark:hover:bg-slate-800 transition-colors flex items-center justify-between cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <GraduationCap className="w-4 h-4 text-[#0F2942] dark:text-amber-400" />
                5.0 GPA &amp; Academics
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-[#9CA3AF]" />
            </button>
          </div>
        </div>

        <div className="space-y-2.5 pt-3 border-t border-[#0F2942]/10 dark:border-slate-800">
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#F8F8F6] dark:bg-slate-800 p-1 border border-[#0F2942]/10 dark:border-slate-700">
            {(
              [
                { id: 'light', label: 'Light', Icon: Sun },
                { id: 'dark', label: 'Dark', Icon: Moon },
                { id: 'system', label: 'Auto', Icon: Monitor },
              ] as const
            ).map(({ id, label, Icon }) => {
              const active = themeMode === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSetThemeMode(id)}
                  className={`min-h-[32px] rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                    active
                      ? 'bg-white dark:bg-slate-900 text-[#0F2942] dark:text-amber-300 shadow-2xs'
                      : 'text-[#6B7280] dark:text-slate-400 hover:text-[#111827] dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {label}
                </button>
              );
            })}
          </div>
          <PWAInstallButton />
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => onOpenSupport('support-500')}
              className="min-h-[44px] w-full px-4 py-2 rounded-xl bg-[#C89B2B] hover:bg-[#B88D22] text-[#0F2942] text-xs font-bold shadow-xs ring-1 ring-[#0F2942]/10 transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <HeartHandshake className="w-4 h-4" />
              Support ChatOAU
            </button>
            <p className="text-[11px] text-center text-[#6B7280] dark:text-slate-400 leading-tight">
              Help keep ChatOAU free &amp; running
            </p>
          </div>
        </div>
      </aside>

      {/* Primary Conversational Surface */}
      <section className="flex-1 min-h-0 flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-[#0F2942]/10 dark:border-slate-800 overflow-hidden">
        <div className="relative flex-1 min-h-0 flex flex-col">
          <div
            ref={messagesContainerRef}
            onScroll={handleMessagesScroll}
            className={`flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-5 ${
              messages.length > 0 ? 'pb-14' : ''
            }`}
          >
          {isLoadingMessages ? (
            <div className="max-w-2xl mx-auto py-12 text-center text-sm text-[#6B7280] dark:text-slate-400">
              Loading conversation history...
            </div>
          ) : messages.length === 0 ? (
            <div className="max-w-2xl mx-auto w-full min-h-full flex flex-col justify-between gap-5 py-3 sm:py-5">
              <div className="space-y-4">
                <FestiveGreetingBanner
                  displayName={displayName}
                  birthday={userProfile.birthday}
                  onSaveBirthday={onUpdateBirthday}
                />

                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-[#0F2942] text-[#C89B2B] flex items-center justify-center font-display font-bold text-lg shrink-0 lg:hidden">
                    OAU
                  </div>
                  <div>
                    <p className="text-xs font-medium text-[#6B7280] dark:text-slate-400">
                      Obafemi Awolowo University · Ile-Ife
                    </p>
                    <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0F2942] dark:text-white tracking-tight mt-1 text-balance">
                      Hello {displayName}, ask anything about Great Ife campus, courses, or navigation.
                    </h1>
                  <p className="text-sm sm:text-base text-[#4B5563] dark:text-slate-300 mt-2.5 leading-relaxed">
                    Get step-by-step walking directions between hostels and lecture halls, check fresher clearance requirements, explore faculties, or clarify OAU&apos;s 5.0 grading system.
                  </p>
                  <div className="mt-3.5 rounded-2xl border border-[#0F2942]/10 dark:border-slate-800 bg-[#F8F8F6] dark:bg-slate-800/60 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
                    {(() => {
                      const pulse = getLiveCampusPulse();
                      return (
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#0F2942] dark:text-white flex items-center gap-1.5">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#008751] shrink-0" />
                            <span>{pulse.phaseLabel}</span>
                            <span className="font-normal text-[#6B7280] dark:text-slate-400">
                              · {pulse.dateLabel}
                            </span>
                          </p>
                          <p className="text-[11px] text-[#6B7280] dark:text-slate-400 mt-0.5">
                            {pulse.note} · Ile-Ife live campus info
                          </p>
                        </div>
                      );
                    })()}
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          const shareUrl = getPublicShareUrl();
                          const text = `Check out ChatOAU — a free smart campus guide for OAU Ile-Ife students (directions, 5.0 GPA, updates & campus spots): ${shareUrl}`;
                          if (navigator.share) {
                            void navigator.share({ title: 'ChatOAU', text, url: shareUrl }).catch(() => {});
                          } else if (navigator.clipboard) {
                            void navigator.clipboard.writeText(text).then(() => {
                              setShareAppCopied(true);
                              window.setTimeout(() => setShareAppCopied(false), 2200);
                            }).catch(() => {});
                          }
                        }}
                        className="min-h-[34px] px-3 rounded-lg bg-[#008751] text-white text-xs font-semibold hover:bg-[#007043] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        {shareAppCopied ? <Check className="w-3.5 h-3.5" /> : <Share2 className="w-3.5 h-3.5" />}
                        {shareAppCopied ? 'Link copied' : 'Share'}
                      </button>
                      <div className="lg:hidden">
                        <PWAInstallButton compact />
                      </div>
                    </div>
                  </div>
                </div>
                </div>
              </div>

              <NextClassBanner
                userUid={userProfile.uid}
                onOpenMapRoute={onOpenMapRoute}
                onNavigateSection={onNavigateSection}
              />

              <CampusSponsorSlot
                partners={activePartners}
                onOpenSupport={onOpenSupport}
                onOpenMapRoute={onOpenMapRoute}
              />

              {/* ChatGPT-style horizontal scrollable suggestion strip */}
              <div className="pt-2">
                <div
                  className="flex items-stretch gap-2.5 overflow-x-auto pb-1.5 snap-x snap-mandatory"
                  aria-label="Suggested campus prompts"
                >
                  {QUICK_PROMPTS.map((item) => (
                    <button
                      key={item.title}
                      type="button"
                      onClick={() => onSendMessage(item.prompt)}
                      className="snap-start shrink-0 min-w-[178px] max-w-[215px] px-3.5 py-2.5 rounded-2xl border border-[#0F2942]/12 dark:border-slate-700 bg-[#F8F8F6] dark:bg-slate-800/70 hover:bg-[#EFECE6] dark:hover:bg-slate-800 text-left transition-colors cursor-pointer"
                    >
                      <p className="text-xs font-semibold text-[#0F2942] dark:text-white truncate">
                        {item.title}
                      </p>
                      <p className="text-[11px] text-[#6B7280] dark:text-slate-400 truncate mt-0.5">
                        {item.subtitle}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="max-w-3xl mx-auto space-y-5">
              {messages.map((msg, idx) => {
                const isMenuOpen = actionMenuMsgId === msg.id;
                const isEditing = editingMsgId === msg.id;
                return (
                  <div
                    key={msg.id}
                    ref={idx === messages.length - 1 ? latestMsgRef : undefined}
                    className={`relative flex flex-col scroll-mt-4 ${
                      msg.role === 'user' ? 'items-end' : 'items-start'
                    }`}
                  >
                    <div className="flex items-center gap-2 mb-1 text-xs text-[#6B7280] dark:text-slate-400 tabular-nums">
                      <span className="font-medium">
                        {msg.role === 'user' ? displayName : 'ChatOAU'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{msg.timestamp}</span>
                      {copiedMsgId === msg.id && (
                        <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                          <Check className="w-3 h-3" />
                          Copied
                        </span>
                      )}
                    </div>

                    {isEditing ? (
                      <form
                        onSubmit={(e) => handleSaveEditedMessage(e, msg.id)}
                        className="w-full sm:max-w-[85%] rounded-2xl border border-[#0F2942]/25 dark:border-amber-400/40 bg-[#F8F8F6] dark:bg-slate-800 p-3 space-y-2.5"
                      >
                        <textarea
                          rows={3}
                          value={editDraft}
                          onChange={(e) => setEditDraft(e.target.value)}
                          autoFocus
                          className="w-full rounded-xl border border-[#0F2942]/15 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-[#111827] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0F2942]/30 resize-y"
                        />
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingMsgId(null);
                              setEditDraft('');
                            }}
                            className="min-h-[36px] px-3 py-1.5 rounded-xl border border-[#0F2942]/15 dark:border-slate-700 text-xs font-semibold text-[#4B5563] dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            disabled={!editDraft.trim() || isLoading}
                            className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-[#0F2942] text-white text-xs font-semibold hover:bg-[#193B5E] disabled:opacity-40 cursor-pointer"
                          >
                            Save &amp; Send
                          </button>
                        </div>
                      </form>
                    ) : (
                      <div
                        onPointerDown={(e) => startLongPress(msg.id, e.clientX, e.clientY)}
                        onPointerMove={(e) => cancelLongPressIfMoved(e.clientX, e.clientY)}
                        onPointerUp={cancelLongPress}
                        onPointerCancel={cancelLongPress}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          setActionMenuMsgId(msg.id);
                        }}
                        className={`[-webkit-touch-callout:none] transition-transform ${
                          isMenuOpen ? 'ring-2 ring-[#C89B2B] scale-[0.99]' : ''
                        } ${
                          msg.role === 'user'
                            ? 'max-w-[88%] sm:max-w-[78%] rounded-2xl rounded-tr-sm bg-[#0F2942] text-white px-4 py-3 text-[15px] leading-relaxed'
                            : `w-full rounded-2xl rounded-tl-sm px-4 py-3.5 border ${
                                msg.error
                                  ? 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-900 text-red-900 dark:text-red-200'
                                  : 'bg-white dark:bg-slate-900 border-[#0F2942]/10 dark:border-slate-800'
                              }`
                        }`}
                      >
                        {msg.role === 'user' ? (
                          <p className="whitespace-pre-line">{msg.text}</p>
                        ) : (
                          <>
                            <FormattedResponseText text={msg.text} />
                            {msg.attachments?.map((att, attIdx) => (
                              <AttachmentCard
                                key={attIdx}
                                attachment={att}
                                onOpenMapRoute={onOpenMapRoute}
                                onNavigateSection={onNavigateSection}
                              />
                            ))}
                          </>
                        )}
                      </div>
                    )}

                    {/* Gemini-style Long-Press / Right-Click Action Menu (Edit & Copy) */}
                    {isMenuOpen && (
                      <>
                        <div
                          className="fixed inset-0 z-20"
                          onClick={() => setActionMenuMsgId(null)}
                        />
                        <div
                          role="menu"
                          aria-label="Message actions"
                          className={`relative z-30 mt-1.5 inline-flex items-center gap-1 rounded-2xl bg-white dark:bg-slate-800 border border-[#0F2942]/15 dark:border-slate-700 shadow-lg p-1 ${
                            msg.role === 'user' ? 'self-end' : 'self-start'
                          }`}
                        >
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => handleStartEditMessage(msg)}
                            className="min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold text-[#0F2942] dark:text-white hover:bg-[#F8F8F6] dark:hover:bg-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5 text-[#B8860B]" />
                            Edit
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => void handleCopyMessage(msg)}
                            className="min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold text-[#0F2942] dark:text-white hover:bg-[#F8F8F6] dark:hover:bg-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5 text-[#0F2942] dark:text-amber-400" />
                            Copy
                          </button>
                          {msg.role === 'model' && !msg.error && (
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setActionMenuMsgId(null);
                                const shareText = `${msg.text.slice(0, 800)}\n\n— Found on ChatOAU: ${getPublicShareUrl()}`;
                                if (navigator.share) {
                                  void navigator.share({ title: 'ChatOAU Answer', text: shareText }).catch(() => {});
                                } else if (navigator.clipboard) {
                                  void navigator.clipboard.writeText(shareText).then(() => {
                                    setCopiedMsgId(msg.id);
                                    window.setTimeout(() => {
                                      setCopiedMsgId((curr) => (curr === msg.id ? null : curr));
                                    }, 1800);
                                  }).catch(() => {});
                                }
                              }}
                              className="min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold text-[#008751] dark:text-emerald-400 hover:bg-[#F8F8F6] dark:hover:bg-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Share2 className="w-3.5 h-3.5" />
                              Share
                            </button>
                          )}
                        </div>
                      </>
                    )}

                    {idx === messages.length - 1 &&
                      msg.role === 'model' &&
                      !msg.error &&
                      !isLoading && (
                        <div className="mt-1.5 pl-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[#6B7280] dark:text-slate-400">
                          <span>Helpful?</span>
                          <button
                            type="button"
                            onClick={() => onOpenSupport('support-500')}
                            className="font-medium text-[#008751] dark:text-emerald-400 hover:underline cursor-pointer"
                          >
                            Support hosting
                          </button>
                          <span aria-hidden="true">·</span>
                          <button
                            type="button"
                            onClick={() => onOpenSupport('partner')}
                            className="font-medium text-[#0F2942] dark:text-amber-300 hover:underline cursor-pointer"
                          >
                            Promote a business
                          </button>
                        </div>
                      )}
                  </div>
                );
              })}

              {isLoading && <WorkingStatusIndicator />}
              <div ref={endRef} />
            </div>
          )}
          </div>

          {/* Fixed Down-Arrow Underneath Chat */}
          {messages.length > 0 && (
            <div className="pointer-events-none absolute bottom-3 left-0 right-0 flex justify-center z-10">
              <button
                type="button"
                onClick={scrollToBottom}
                aria-label="Scroll down to latest message"
                title="Jump to bottom"
                className={`pointer-events-auto w-9 h-9 rounded-full shadow-md border flex items-center justify-center transition-all cursor-pointer ${
                  showScrollDown
                    ? 'bg-[#0F2942] dark:bg-amber-400 text-white dark:text-slate-950 border-[#0F2942] dark:border-amber-300 opacity-100'
                    : 'bg-white/95 dark:bg-slate-800/95 text-[#0F2942] dark:text-slate-200 border-[#0F2942]/15 dark:border-slate-700 opacity-85 hover:opacity-100'
                }`}
              >
                <ArrowDown className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {/* Context Attachment Drawer */}
        {showContextPicker && (
          <div className="border-t border-[#0F2942]/10 dark:border-slate-800 bg-[#F8F8F6] dark:bg-slate-950 px-4 sm:px-6 py-3">
            <div className="max-w-3xl mx-auto">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-[#0F2942] dark:text-slate-200">
                  Attach an OAU Landmark or Fresher Stage to your question
                </span>
                <button
                  type="button"
                  onClick={() => setShowContextPicker(false)}
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#6B7280] hover:text-[#111827] cursor-pointer"
                  aria-label="Close context picker"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex gap-2 overflow-x-auto pb-1">
                {CAMPUS_LOCATIONS.slice(0, 10).map((loc) => (
                  <button
                    key={loc.id}
                    type="button"
                    onClick={() => handleAttachLocation(loc)}
                    className="min-h-[40px] px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-[#0F2942]/12 dark:border-slate-700 text-xs font-medium text-[#111827] dark:text-slate-100 hover:bg-[#EFECE6] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {loc.shortName}
                  </button>
                ))}
                {FRESHER_CHECKLIST.slice(0, 2).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onAttachContext({
                        title: item.title,
                        detail: `${item.office} · ${item.summary}`,
                        locationId: item.locationId,
                      });
                      setShowContextPicker(false);
                    }}
                    className="min-h-[40px] px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-[#B8860B]/30 text-xs font-medium text-[#0F2942] dark:text-amber-300 hover:bg-amber-50 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {item.title}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Composer */}
        <form
          onSubmit={handleSubmit}
          className="relative z-20 shrink-0 border-t-2 border-[#C89B2B]/60 dark:border-amber-500/45 bg-[#F3F2EE] dark:bg-slate-950 px-3 sm:px-6 pt-2.5 pb-3 shadow-[0_-8px_24px_rgba(15,41,66,0.08)] dark:shadow-[0_-8px_24px_rgba(0,0,0,0.45)]"
        >
          <div className="max-w-3xl mx-auto space-y-2">
            {attachedContext && (
              <div className="flex items-center justify-between gap-3 rounded-xl bg-white dark:bg-slate-800 px-3 py-2 border border-[#0F2942]/15 dark:border-slate-700 shadow-xs">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#0F2942] dark:text-amber-300 truncate">
                    Attached: {attachedContext.title}
                  </p>
                  <p className="text-[11px] text-[#6B7280] dark:text-slate-400 truncate">
                    {attachedContext.detail}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onClearContext}
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center text-[#6B7280] hover:text-[#111827] dark:hover:text-white cursor-pointer"
                  aria-label="Remove attached campus context"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* High-contrast elevated input box */}
            <div className="rounded-2xl bg-white dark:bg-slate-900 border-2 border-[#0F2942]/30 dark:border-amber-400/45 shadow-md focus-within:border-[#C89B2B] dark:focus-within:border-amber-400 focus-within:ring-4 focus-within:ring-[#C89B2B]/20 transition-all p-1.5 pl-3.5 sm:pl-4 flex items-center gap-2">
              <input
                ref={composerInputRef}
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask ChatOAU anything..."
                aria-label="Type your message to ChatOAU"
                className="flex-1 min-w-0 min-h-[46px] bg-transparent text-[16px] sm:text-[15px] font-medium text-[#0F2942] dark:text-white placeholder:text-[#6B7280] dark:placeholder:text-slate-400 placeholder:font-normal focus:outline-none"
              />

              <button
                type="submit"
                disabled={!input.trim() || isLoading}
                className="min-h-[46px] px-4 sm:px-5 rounded-xl bg-[#0F2942] dark:bg-[#C89B2B] text-white dark:text-[#0F2942] text-sm font-bold hover:bg-[#193B5E] dark:hover:bg-[#D8AA35] disabled:opacity-55 transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
                aria-label="Send message"
              >
                <Send className="w-4 h-4" />
                <span>Send</span>
              </button>
            </div>

            {/* Compact secondary controls row (GPS + Attach + status) */}
            <div className="flex items-center justify-between gap-2 text-xs px-0.5">
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={gpsCoords ? onRequestGps : onRequestGps}
                  className={`min-h-[32px] px-2.5 rounded-lg border flex items-center justify-center gap-1.5 text-[11px] font-semibold transition-colors shrink-0 cursor-pointer ${
                    gpsCoords
                      ? 'bg-[#1E605A] text-white border-[#1E605A]'
                      : 'bg-white dark:bg-slate-800 text-[#0F2942] dark:text-slate-200 border-[#0F2942]/15 dark:border-slate-700 hover:bg-[#EFECE6]'
                  }`}
                  aria-label={gpsCoords ? 'Refresh GPS location' : 'Use my GPS location'}
                  title={gpsCoords ? 'Refresh live GPS position' : 'Share live GPS location'}
                >
                  <LocateFixed className="w-3.5 h-3.5 shrink-0" />
                  <span>{gpsCoords ? 'GPS On' : 'GPS'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowContextPicker((prev) => !prev)}
                  className={`min-h-[32px] px-2.5 rounded-lg border flex items-center justify-center gap-1.5 text-[11px] font-semibold transition-colors shrink-0 cursor-pointer ${
                    showContextPicker
                      ? 'bg-[#0F2942] text-white border-[#0F2942]'
                      : 'bg-white dark:bg-slate-800 text-[#4B5563] dark:text-slate-300 border-[#0F2942]/15 dark:border-slate-700 hover:bg-[#EFECE6]'
                  }`}
                  aria-label="Attach campus landmark or resource"
                  title="Attach campus landmark or guide"
                >
                  <Paperclip className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline">Attach</span>
                </button>
              </div>

              <div className="min-w-0 text-right text-[11px] text-[#4B5563] dark:text-slate-300 truncate">
                {gpsStatus === 'active' && gpsNearest ? (
                  <span>
                    {gpsNearest.distanceMeters > 1500
                      ? `${(gpsNearest.distanceMeters / 1000).toFixed(1)} km from ${gpsNearest.location.shortName}`
                      : `Near ${gpsNearest.location.shortName} (${gpsNearest.distanceMeters} m)`}
                  </span>
                ) : gpsStatus === 'locating' ? (
                  <span>Detecting GPS...</span>
                ) : gpsError ? (
                  <span className="text-red-600 dark:text-red-400">{gpsError}</span>
                ) : (
                  <span>Ask about routes, clearance, hostels, or GPA</span>
                )}
              </div>

              {gpsCoords ? (
                <button
                  type="button"
                  onClick={onClearGps}
                  className="text-[11px] font-semibold text-[#6B7280] hover:text-[#111827] dark:hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Off
                </button>
              ) : null}
            </div>
          </div>
        </form>
      </section>
    </div>
  );
}
