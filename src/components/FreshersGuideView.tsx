import { useEffect, useState } from 'react';
import { CheckCircle2, Circle, Compass, MessageSquare } from 'lucide-react';
import { FRESHER_CHECKLIST, FRESHER_GUIDES } from '../data/oauCampusData';
import type { AttachedContext, MapNavigationRequest } from '../types';

interface FreshersGuideViewProps {
  onAskChat: (context: AttachedContext, prompt?: string) => void;
  onOpenMapRoute: (req: MapNavigationRequest) => void;
}

const STORAGE_KEY = 'chatoau_fresher_progress_v1';

export default function FreshersGuideView({
  onAskChat,
  onOpenMapRoute,
}: FreshersGuideViewProps) {
  const [completedIds, setCompletedIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? (JSON.parse(saved) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [audienceFilter, setAudienceFilter] = useState<
    'All' | 'New Freshers' | 'Prospective Students' | 'Campus Life'
  >('All');
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(completedIds));
    } catch {
      // Ignore storage quota issues
    }
  }, [completedIds]);

  const toggleItem = (id: string) => {
    setCompletedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const filteredGuides =
    audienceFilter === 'All'
      ? FRESHER_GUIDES
      : FRESHER_GUIDES.filter((g) => g.audience === audienceFilter);

  const completedCount = completedIds.length;
  const totalCount = FRESHER_CHECKLIST.length;
  const progressPercent = Math.round((completedCount / totalCount) * 100);

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-[#0F2942]/10 dark:border-slate-800 overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-7 p-5 sm:p-7 flex flex-col justify-between gap-5">
          <div>
            <p className="text-xs font-medium text-[#6B7280] dark:text-slate-400">
              Great Ife Orientation · New &amp; Prospective Students
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0F2942] dark:text-white tracking-tight mt-1 text-balance">
              Fresher&apos;s Guide &amp; Admissions Roadmap
            </h1>
            <p className="text-sm sm:text-base text-[#4B5563] dark:text-slate-300 mt-2.5 leading-relaxed">
              Follow OAU&apos;s verified registration sequence from JAMB CAPS acceptance to your ID card capture, or explore campus transport, hostel traditions, and Post-UTME essentials.
            </p>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-[#0F2942] dark:text-slate-200 tabular-nums">
              <span>Clearance Progress</span>
              <span>
                {completedCount} of {totalCount} steps ({progressPercent}%)
              </span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-[#EFECE6] dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-[#0F2942] dark:bg-[#C89B2B] transition-transform duration-200 origin-left"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 min-h-[210px] bg-[#EFECE6] dark:bg-slate-800 relative">
          {!heroImgFailed ? (
            <img
              src="/src/assets/images/oau_oduduwa_hall_1797028474080.jpg"
              alt="Oduduwa Hall and Amphitheatre at Obafemi Awolowo University"
              referrerPolicy="no-referrer"
              onError={() => setHeroImgFailed(true)}
              className="w-full h-full lg:h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center p-6 bg-gradient-to-br from-[#0F2942] to-[#1E3A5F] text-white">
              <div className="text-center">
                <p className="font-display text-xl font-bold">Oduduwa Hall</p>
                <p className="text-xs text-slate-200 mt-1">Academic Core · Great Ife</p>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Interactive Registration Checklist */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-[#0F2942]/10 dark:border-slate-800 p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#0F2942]/10 dark:border-slate-800">
          <div>
            <h2 className="font-display text-lg sm:text-xl font-bold text-[#0F2942] dark:text-white">
              6-Stage Fresher Registration Checklist
            </h2>
            <p className="text-xs sm:text-sm text-[#6B7280] dark:text-slate-400">
              Tap any stage to mark complete. Your progress saves automatically on this device.
            </p>
          </div>
          {completedCount > 0 && (
            <button
              type="button"
              onClick={() => setCompletedIds([])}
              className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[#0F2942]/15 dark:border-slate-700 text-xs font-medium text-[#4B5563] dark:text-slate-300 hover:bg-[#F8F8F6] cursor-pointer"
            >
              Reset Checklist
            </button>
          )}
        </div>

        <div className="divide-y divide-[#0F2942]/10 dark:divide-slate-800">
          {FRESHER_CHECKLIST.map((item) => {
            const done = completedIds.includes(item.id);
            return (
              <div key={item.id} className="py-4 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div className="flex items-start gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => toggleItem(item.id)}
                    className="min-w-[44px] min-h-[44px] -ml-2 -mt-1.5 flex items-center justify-center rounded-xl text-[#0F2942] dark:text-amber-400 hover:bg-[#F8F8F6] dark:hover:bg-slate-800 shrink-0 cursor-pointer"
                    aria-label={done ? `Mark ${item.title} incomplete` : `Mark ${item.title} complete`}
                  >
                    {done ? (
                      <CheckCircle2 className="w-5 h-5 text-[#1E605A] dark:text-emerald-400" />
                    ) : (
                      <Circle className="w-5 h-5 text-[#9CA3AF]" />
                    )}
                  </button>

                  <div className="min-w-0 space-y-1">
                    <p className="text-xs text-[#6B7280] dark:text-slate-400">
                      {item.phase} · {item.office}
                    </p>
                    <h3
                      className={`text-base font-semibold ${
                        done
                          ? 'line-through text-[#6B7280] dark:text-slate-500'
                          : 'text-[#111827] dark:text-white'
                      }`}
                    >
                      {item.title}
                    </h3>
                    <p className="text-sm text-[#4B5563] dark:text-slate-300 leading-relaxed">
                      {item.summary}
                    </p>
                    <p className="text-xs text-[#6B7280] dark:text-slate-400 pt-0.5">
                      Required: {item.documentsNeeded.join(' · ')}
                    </p>
                  </div>
                </div>

                <div className="flex sm:flex-col items-center sm:items-end gap-2 shrink-0 pl-10 sm:pl-0">
                  <button
                    type="button"
                    onClick={() => onOpenMapRoute({ toId: item.locationId })}
                    className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#0F2942]/15 dark:border-slate-700 text-xs font-semibold text-[#0F2942] dark:text-slate-100 hover:bg-[#F8F8F6] dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <Compass className="w-3.5 h-3.5" />
                    Locate Office
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onAskChat(
                        {
                          title: item.title,
                          detail: `${item.phase} · ${item.office}`,
                          locationId: item.locationId,
                        },
                        `Walk me through "${item.title}" at OAU and tell me common mistakes freshers should avoid.`,
                      )
                    }
                    className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#0F2942] text-white text-xs font-semibold hover:bg-[#193B5E] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    Ask ChatOAU
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Essential Guides & Prospective Admissions */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="font-display text-lg sm:text-xl font-bold text-[#0F2942] dark:text-white">
            Campus Survival &amp; Prospective Guides
          </h2>
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {(['All', 'New Freshers', 'Prospective Students', 'Campus Life'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setAudienceFilter(tab)}
                className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  audienceFilter === tab
                    ? 'bg-[#0F2942] text-white'
                    : 'bg-white dark:bg-slate-900 border border-[#0F2942]/12 dark:border-slate-800 text-[#4B5563] dark:text-slate-300 hover:bg-[#EFECE6]'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredGuides.map((guide) => (
            <article
              key={guide.id}
              className="rounded-2xl bg-white dark:bg-slate-900 border border-[#0F2942]/10 dark:border-slate-800 p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2.5">
                <p className="text-xs text-[#6B7280] dark:text-slate-400">
                  {guide.audience} · {guide.subtitle}
                </p>
                <h3 className="font-display text-lg font-bold text-[#0F2942] dark:text-white">
                  {guide.title}
                </h3>
                <p className="text-sm text-[#4B5563] dark:text-slate-300 leading-relaxed">
                  {guide.summary}
                </p>
                <ul className="space-y-1.5 pt-1 text-sm text-[#374151] dark:text-slate-300 list-disc pl-4 marker:text-[#B8860B]">
                  {guide.keyPoints.map((pt, idx) => (
                    <li key={idx}>{pt}</li>
                  ))}
                </ul>
              </div>

              <div className="flex flex-wrap gap-2 pt-2 border-t border-[#0F2942]/10 dark:border-slate-800">
                {guide.relatedLocationId && (
                  <button
                    type="button"
                    onClick={() => onOpenMapRoute({ toId: guide.relatedLocationId! })}
                    className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#0F2942]/15 dark:border-slate-700 text-xs font-semibold text-[#0F2942] dark:text-slate-100 hover:bg-[#F8F8F6] dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Compass className="w-3.5 h-3.5" />
                    Show on Map
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    onAskChat(
                      {
                        title: guide.title,
                        detail: guide.subtitle,
                        locationId: guide.relatedLocationId,
                      },
                      `Explain more about "${guide.title}" at OAU and answer practical follow-up questions.`,
                    )
                  }
                  className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#0F2942] text-white text-xs font-semibold hover:bg-[#193B5E] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  Discuss in ChatOAU
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
