import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Home,
  MessageCircle,
  Plus,
  SearchCheck,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  deleteCampusPost,
  loadAllCampusPostsAdmin,
  loadApprovedCampusPosts,
  loadMyCampusPosts,
  submitCampusPost,
  updateCampusPostStatus,
  type CampusPostGenderPref,
  type CampusPostRecord,
  type CampusPostType,
} from '../services/campusBoardStorage';
import { normalizePartnerPhone } from '../services/partnerStorage';
import { notifyAdminByEmail } from '../services/notifyClient';

interface CampusBoardSectionProps {
  userUid: string;
  userName: string;
  isAdmin: boolean;
}

const POST_FILTERS: ReadonlyArray<{ id: 'all' | CampusPostType; label: string }> = [
  { id: 'all', label: 'All Posts' },
  { id: 'lost', label: 'Lost' },
  { id: 'found', label: 'Found' },
  { id: 'roommate', label: 'Roommates' },
];

export default function CampusBoardSection({
  userUid,
  userName,
  isAdmin,
}: CampusBoardSectionProps) {
  const [posts, setPosts] = useState<CampusPostRecord[]>([]);
  const [myPosts, setMyPosts] = useState<CampusPostRecord[]>([]);
  const [adminPosts, setAdminPosts] = useState<CampusPostRecord[]>([]);
  const [filter, setFilter] = useState<'all' | CampusPostType>('all');
  const [showForm, setShowForm] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [type, setType] = useState<CampusPostType>('lost');
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [area, setArea] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [budget, setBudget] = useState('');
  const [genderPref, setGenderPref] = useState<CampusPostGenderPref>('any');

  const refresh = useCallback(async () => {
    try {
      const approved = await loadApprovedCampusPosts();
      setPosts(approved);
      if (userUid) {
        const mine = await loadMyCampusPosts(userUid);
        setMyPosts(mine);
      }
      if (isAdmin) {
        const all = await loadAllCampusPostsAdmin();
        setAdminPosts(all);
      }
    } catch {
      // Keep UI responsive
    }
  }, [userUid, isAdmin]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!userUid) {
      setError('Please sign in first to post on the board.');
      return;
    }
    if (title.trim().length < 3) {
      setError('Add a short clear title (at least 3 characters).');
      return;
    }
    if (details.trim().length < 10) {
      setError('Describe the item or roommate request (at least 10 characters).');
      return;
    }
    if (area.trim().length < 2) {
      setError('Enter the campus hall or off-campus area (e.g., Moremi, Asherifa, SUB).');
      return;
    }
    if (contactPhone.trim().length < 7) {
      setError('Enter a valid WhatsApp or phone number so students can reach you.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await submitCampusPost({
        uid: userUid,
        authorName: userName || 'OAU Student',
        type,
        title,
        details,
        area,
        contactPhone,
        budget: type === 'roommate' ? budget : undefined,
        genderPref: type === 'roommate' ? genderPref : undefined,
      });
      setMyPosts((prev) => [created, ...prev]);
      if (isAdmin) setAdminPosts((prev) => [created, ...prev]);
      setTitle('');
      setDetails('');
      setArea('');
      setContactPhone('');
      setBudget('');
      setShowForm(false);
      setNotice('Submitted for quick admin check — your post goes live once approved so students stay safe from spam.');
      void notifyAdminByEmail({
        kind: 'new_campus_post',
        subject: `New ${type.toUpperCase()} post: ${created.title}`,
        summary: `${created.authorName} submitted a ${type} post in ${created.area}.\n\n${created.details}\nContact: ${created.contactPhone}`,
      });
    } catch {
      setError('Could not submit your post right now. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleModerate = async (postId: string, nextStatus: 'approved' | 'rejected') => {
    setBusyId(postId);
    setError(null);
    try {
      await updateCampusPostStatus(postId, nextStatus);
      await refresh();
    } catch {
      setError('Could not update post status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (postId: string) => {
    setBusyId(postId);
    setError(null);
    try {
      await deleteCampusPost(postId);
      await refresh();
    } catch {
      setError('Could not delete post.');
    } finally {
      setBusyId(null);
    }
  };

  const filteredPosts = useMemo(
    () => (filter === 'all' ? posts : posts.filter((p) => p.type === filter)),
    [posts, filter],
  );
  const pendingAdminPosts = useMemo(
    () => adminPosts.filter((p) => p.status === 'pending'),
    [adminPosts],
  );

  return (
    <section
      id="campus-board"
      className="rounded-2xl bg-white dark:bg-slate-900 border border-[#0F2942]/10 dark:border-slate-800 p-5 space-y-4 scroll-mt-20"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#0F2942]/10 dark:border-slate-800">
        <div>
          <h2 className="font-display text-lg font-bold text-[#0F2942] dark:text-white flex items-center gap-2">
            <SearchCheck className="w-5 h-5 text-[#008751] dark:text-emerald-400" />
            Lost &amp; Found + Roommate Board
          </h2>
          <p className="text-xs text-[#6B7280] dark:text-slate-400 mt-0.5">
            Free community board for Great Ife students — every post is reviewed before going live to block spam.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setShowForm((v) => !v);
            setError(null);
          }}
          className="min-h-[38px] px-3.5 rounded-xl bg-[#008751] hover:bg-[#007043] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          {showForm ? 'Close Form' : 'Post Free Notice'}
        </button>
      </div>

      {notice && (
        <p className="text-xs text-emerald-900 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 rounded-xl px-3.5 py-2.5">
          {notice}
        </p>
      )}
      {error && (
        <p className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 rounded-xl px-3.5 py-2.5">
          {error}
        </p>
      )}

      {showForm && (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="rounded-xl bg-[#FAF9F5] dark:bg-slate-800/60 border border-[#0F2942]/12 dark:border-slate-700 p-4 space-y-3"
        >
          <div className="grid grid-cols-3 gap-1.5 rounded-lg bg-white dark:bg-slate-900 p-1 border border-[#0F2942]/10 dark:border-slate-700">
            {(
              [
                { id: 'lost', label: 'Lost Item' },
                { id: 'found', label: 'Found Item' },
                { id: 'roommate', label: 'Roommate' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setType(opt.id)}
                className={`min-h-[34px] rounded-md text-[11px] font-semibold cursor-pointer ${
                  type === opt.id
                    ? 'bg-[#0F2942] text-white dark:bg-amber-400 dark:text-[#0F2942]'
                    : 'text-[#6B7280] dark:text-slate-300'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              maxLength={90}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                type === 'roommate'
                  ? 'e.g., Female roommate needed at Asherifa'
                  : 'e.g., Black student ID card found near SUB'
              }
              className="w-full min-h-[38px] rounded-lg border border-[#0F2942]/15 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs text-[#111827] dark:text-white"
            />
            <input
              type="text"
              maxLength={60}
              value={area}
              onChange={(e) => setArea(e.target.value)}
              placeholder="Area / Hall (e.g., Moremi, Damico, Motion Ground)"
              className="w-full min-h-[38px] rounded-lg border border-[#0F2942]/15 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs text-[#111827] dark:text-white"
            />
          </div>

          <textarea
            rows={3}
            maxLength={500}
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            placeholder={
              type === 'roommate'
                ? 'Room type, distance to campus, light/water info, rules...'
                : 'Describe the item, time/place lost or found, and how to confirm ownership...'
            }
            className="w-full rounded-lg border border-[#0F2942]/15 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 text-xs text-[#111827] dark:text-white resize-y"
          />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input
              type="tel"
              maxLength={30}
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              placeholder="WhatsApp / Phone (e.g., 0803...)"
              className="w-full min-h-[38px] rounded-lg border border-[#0F2942]/15 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs text-[#111827] dark:text-white"
            />
            {type === 'roommate' && (
              <>
                <input
                  type="text"
                  maxLength={40}
                  value={budget}
                  onChange={(e) => setBudget(e.target.value)}
                  placeholder="Rent share (e.g., ₦180k/yr)"
                  className="w-full min-h-[38px] rounded-lg border border-[#0F2942]/15 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs text-[#111827] dark:text-white"
                />
                <select
                  value={genderPref}
                  onChange={(e) => setGenderPref(e.target.value as CampusPostGenderPref)}
                  className="w-full min-h-[38px] rounded-lg border border-[#0F2942]/15 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs text-[#111827] dark:text-white"
                >
                  <option value="any">Any gender</option>
                  <option value="female">Female preferred</option>
                  <option value="male">Male preferred</option>
                </select>
              </>
            )}
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[38px] px-4 rounded-lg bg-[#0F2942] text-white text-xs font-semibold hover:bg-[#193B5E] disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Submitting...' : 'Submit for Review'}
            </button>
          </div>
        </form>
      )}

      {/* Admin moderation queue */}
      {isAdmin && pendingAdminPosts.length > 0 && (
        <div className="rounded-xl border border-[#C89B2B]/45 bg-amber-50/70 dark:bg-amber-950/20 p-3.5 space-y-2.5">
          <p className="text-xs font-bold text-[#0F2942] dark:text-amber-200 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-[#B8860B] dark:text-amber-400" />
            Admin · Pending Board Posts ({pendingAdminPosts.length})
          </p>
          <div className="space-y-2">
            {pendingAdminPosts.map((p) => (
              <div
                key={p.id}
                className="rounded-lg bg-white dark:bg-slate-900 border border-[#0F2942]/10 dark:border-slate-700 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#0F2942] dark:text-white">
                    [{p.type.toUpperCase()}] {p.title}
                  </p>
                  <p className="text-[11px] text-[#4B5563] dark:text-slate-300 mt-0.5 line-clamp-2">
                    {p.details}
                  </p>
                  <p className="text-[10px] text-[#6B7280] dark:text-slate-400 mt-0.5">
                    {p.authorName} · {p.area} · {p.contactPhone}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={busyId === p.id}
                    onClick={() => void handleModerate(p.id, 'approved')}
                    className="min-h-[30px] px-2.5 rounded-lg bg-emerald-600 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3 h-3" />
                    Approve
                  </button>
                  <button
                    type="button"
                    disabled={busyId === p.id}
                    onClick={() => void handleModerate(p.id, 'rejected')}
                    className="min-h-[30px] px-2.5 rounded-lg border border-red-300 text-red-700 dark:border-red-800 dark:text-red-300 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <XCircle className="w-3 h-3" />
                    Decline
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filter pills */}
      <div className="flex flex-wrap gap-1.5">
        {POST_FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id)}
            className={`min-h-[32px] px-3 rounded-lg text-xs font-semibold border cursor-pointer ${
              filter === f.id
                ? 'bg-[#0F2942] text-white border-[#0F2942] dark:bg-amber-400 dark:text-[#0F2942] dark:border-amber-400'
                : 'border-[#0F2942]/12 dark:border-slate-700 text-[#4B5563] dark:text-slate-300'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Approved community posts */}
      {filteredPosts.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#0F2942]/20 dark:border-slate-700 bg-[#F8F8F6] dark:bg-slate-800/40 px-4 py-6 text-center">
          <p className="text-xs font-semibold text-[#0F2942] dark:text-white">
            No {filter === 'all' ? '' : `${filter} `}notices yet
          </p>
          <p className="text-[11px] text-[#6B7280] dark:text-slate-400 mt-0.5">
            Lost an ID card, found keys, or looking for a roommate? Tap &ldquo;Post Free Notice&rdquo; above.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {filteredPosts.map((post) => {
            const phone = normalizePartnerPhone(post.contactPhone);
            const canDelete = isAdmin || post.ownerId === userUid;
            const badgeStyle =
              post.type === 'roommate'
                ? 'bg-[#0F2942]/10 text-[#0F2942] dark:bg-amber-400/20 dark:text-amber-300'
                : post.type === 'found'
                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300';
            return (
              <article
                key={post.id}
                className="rounded-xl border border-[#0F2942]/10 dark:border-slate-700 bg-[#FAF9F5] dark:bg-slate-800/50 p-3.5 space-y-2 flex flex-col justify-between"
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide inline-flex items-center gap-1 ${badgeStyle}`}>
                      {post.type === 'roommate' && <Home className="w-3 h-3" />}
                      {post.type}
                    </span>
                    <span className="text-[10px] text-[#6B7280] dark:text-slate-400">
                      {post.createdAtLabel}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-[#0F2942] dark:text-white leading-snug">
                    {post.title}
                  </h3>
                  <p className="text-xs text-[#374151] dark:text-slate-300 leading-relaxed whitespace-pre-wrap break-words">
                    {post.details}
                  </p>
                  <p className="text-[11px] text-[#6B7280] dark:text-slate-400">
                    Area: <strong className="text-[#0F2942] dark:text-slate-200">{post.area}</strong>
                    {post.budget ? ` · ${post.budget}` : ''}
                    {post.genderPref && post.genderPref !== 'any' ? ` · ${post.genderPref} pref.` : ''}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#0F2942]/8 dark:border-slate-700/70">
                  {phone ? (
                    <a
                      href={`https://wa.me/${phone.waDigits}?text=${encodeURIComponent(
                        `Hi ${post.authorName}, I saw your ${post.type} notice "${post.title}" on ChatOAU.`,
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[32px] px-3 rounded-lg bg-[#1E605A] text-white text-[11px] font-semibold hover:bg-[#184E49] inline-flex items-center gap-1"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      Message on WhatsApp
                    </a>
                  ) : (
                    <span className="text-[11px] font-medium text-[#0F2942] dark:text-slate-200">
                      {post.contactPhone}
                    </span>
                  )}
                  {canDelete && (
                    <button
                      type="button"
                      disabled={busyId === post.id}
                      onClick={() => void handleDelete(post.id)}
                      aria-label="Remove notice"
                      className="min-h-[32px] px-2 rounded-lg text-[#6B7280] hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* User's own pending notices */}
      {myPosts.some((p) => p.status !== 'approved') && (
        <div className="pt-2 border-t border-[#0F2942]/10 dark:border-slate-800 space-y-1.5">
          <p className="text-[11px] font-semibold text-[#6B7280] dark:text-slate-400">
            Your submitted notices
          </p>
          {myPosts
            .filter((p) => p.status !== 'approved')
            .slice(0, 3)
            .map((p) => (
              <div
                key={p.id}
                className="rounded-lg bg-[#F8F8F6] dark:bg-slate-800/70 px-3 py-2 flex items-center justify-between gap-2 text-xs"
              >
                <span className="font-medium text-[#0F2942] dark:text-white truncate">
                  {p.title}
                </span>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-semibold shrink-0 ${
                    p.status === 'rejected'
                      ? 'bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300'
                      : 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                  }`}
                >
                  {p.status === 'rejected' ? 'Declined' : 'Pending review'}
                </span>
              </div>
            ))}
        </div>
      )}
    </section>
  );
}
