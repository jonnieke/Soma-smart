import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import {
  Check,
  Copy,
  ExternalLink,
  Loader2,
  Music,
  Pause,
  Play,
  Plus,
  Share2,
  Star,
  Trash2,
  Users,
  Video,
  Wallet,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { supabase } from '../../lib/supabase';
import {
  calculateLiveClassSplit,
  createLiveProgram,
  DAY_OF_WEEK_LABELS,
  formatLiveClassWhatsAppInvite,
  getTeacherEnrollments,
  getTeacherLivePrograms,
  PRICING_MODEL_LABELS,
  PROGRAM_CATEGORY_LABELS,
  PROGRAM_TYPE_LABELS,
  releaseEnrollmentEscrow,
  updateLiveProgramStatus,
  type LiveEnrollment,
  type LivePricingModel,
  type LiveProgram,
  type LiveProgramCategory,
  type LiveProgramType,
} from '../../services/liveClassService';

export const TeacherLiveClassesPage: React.FC = () => {
  const navigate = useNavigate();
  const { teacherProfile } = useApp();

  const [authUserId, setAuthUserId] = useState<string | null>(null);
  const [programs, setPrograms] = useState<LiveProgram[]>([]);
  const [enrollments, setEnrollments] = useState<LiveEnrollment[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedProgramId, setExpandedProgramId] = useState<string | null>(null);
  const [releasingId, setReleasingId] = useState<string | null>(null);

  // Create form state
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [programType, setProgramType] = useState<LiveProgramType>('GROUP_CLASS');
  const [category, setCategory] = useState<LiveProgramCategory>('ACADEMICS');
  const [subjectOrSkill, setSubjectOrSkill] = useState('Mathematics');
  const [gradeOrLevel, setGradeOrLevel] = useState('Grade 10');
  const [pricingModel, setPricingModel] = useState<LivePricingModel>('MONTHLY');
  const [priceKes, setPriceKes] = useState(1000);
  const [maxStudents, setMaxStudents] = useState(30);
  const [scheduleSummary, setScheduleSummary] = useState('Tue & Thu · 5:00 PM EAT');
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [requiredKit, setRequiredKit] = useState('');
  const [musicAudioMode, setMusicAudioMode] = useState(false);
  const [parentObserverAllowed, setParentObserverAllowed] = useState(true);
  const [roomProvider, setRoomProvider] = useState<'LIVEKIT' | 'EXTERNAL_LINK'>('LIVEKIT');
  const [externalMeetingUrl, setExternalMeetingUrl] = useState('');
  const [isListedInMarketplace, setIsListedInMarketplace] = useState(true);
  const [slots, setSlots] = useState<Array<{ day_of_week: number; start_time_eat: string; end_time_eat: string }>>([
    { day_of_week: 6, start_time_eat: '10:00', end_time_eat: '11:00' },
  ]);

  const byoSplit = useMemo(() => calculateLiveClassSplit(priceKes, 'BYO_INVITE'), [priceKes]);
  const mktSplit = useMemo(() => calculateLiveClassSplit(priceKes, 'MARKETPLACE'), [priceKes]);

  const loadData = useCallback(async (uid: string) => {
    setLoading(true);
    try {
      const [progs, enrolls] = await Promise.all([
        getTeacherLivePrograms(uid),
        getTeacherEnrollments(),
      ]);
      setPrograms(progs);
      setEnrollments(enrolls);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load your live classes.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const init = async () => {
      const { data } = await supabase.auth.getUser();
      const uid = data.user?.id || null;
      if (!active) return;
      setAuthUserId(uid);
      if (uid) {
        await loadData(uid);
      } else {
        setLoading(false);
      }
    };
    void init();
    return () => {
      active = false;
    };
  }, [loadData]);

  const handleCategoryChange = (next: LiveProgramCategory) => {
    setCategory(next);
    if (next === 'MUSIC') {
      setMusicAudioMode(true);
      setProgramType('SPECIAL_PROGRAM');
    } else if (next === 'ART' || next === 'CODING' || next === 'CHESS_LIFE_SKILLS') {
      setProgramType('SPECIAL_PROGRAM');
    }
  };

  const handleTypeChange = (next: LiveProgramType) => {
    setProgramType(next);
    if (next === 'ONE_ON_ONE') {
      setMaxStudents(1);
    } else if (next === 'SPECIAL_PROGRAM' && maxStudents > 15) {
      setMaxStudents(12);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUserId) return;
    setError('');
    setSuccessMsg('');

    if (!title.trim() || !subjectOrSkill.trim() || !scheduleSummary.trim()) {
      setError('Title, subject/skill, and schedule summary are required.');
      return;
    }
    if (Number(priceKes) < 50) {
      setError('Minimum tuition fee is KES 50.');
      return;
    }

    setCreating(true);
    try {
      const created = await createLiveProgram({
        teacherId: authUserId,
        teacherName: teacherProfile?.name || 'Mwalimu',
        title,
        description,
        programType,
        category,
        subjectOrSkill,
        gradeOrLevel,
        pricingModel,
        priceKes: Number(priceKes),
        maxStudents: Number(maxStudents),
        scheduleSummary,
        durationMinutes: Number(durationMinutes),
        requiredKit: requiredKit.trim() || null,
        musicAudioMode,
        parentObserverAllowed,
        roomProvider,
        externalMeetingUrl: externalMeetingUrl.trim() || null,
        isListedInMarketplace,
        slots: programType === 'ONE_ON_ONE' ? slots : undefined,
      });
      setPrograms((prev) => [created, ...prev]);
      setTitle('');
      setDescription('');
      setRequiredKit('');
      setExternalMeetingUrl('');
      setSuccessMsg(`Created "${created.title}"! Share the WhatsApp invite link to enroll students.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create live class.');
    } finally {
      setCreating(false);
    }
  };

  const handleCopyInvite = async (program: LiveProgram) => {
    const url = `${window.location.origin}/live/${program.invite_code}`;
    await navigator.clipboard?.writeText(url);
    setCopiedId(program.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleShareWhatsApp = (program: LiveProgram) => {
    const message = formatLiveClassWhatsAppInvite(program, window.location.origin);
    window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, '_blank', 'noopener,noreferrer');
  };

  const handleToggleStatus = async (program: LiveProgram) => {
    const nextStatus = program.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE';
    try {
      await updateLiveProgramStatus(program.id, nextStatus);
      setPrograms((prev) => prev.map((p) => (p.id === program.id ? { ...p, status: nextStatus } : p)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update class status.');
    }
  };

  const handleReleaseEscrow = async (enrollment: LiveEnrollment) => {
    setReleasingId(enrollment.id);
    setError('');
    try {
      await releaseEnrollmentEscrow(enrollment.id);
      setEnrollments((prev) =>
        prev.map((row) =>
          row.id === enrollment.id
            ? { ...row, settlement_status: 'RELEASED_TO_WALLET', released_at: new Date().toISOString() }
            : row
        )
      );
      setSuccessMsg(`Released KES ${Number(enrollment.teacher_net_kes).toLocaleString('en-KE')} to your teacher wallet.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not release escrow funds.');
    } finally {
      setReleasingId(null);
    }
  };

  const totalEscrowKes = enrollments
    .filter((e) => e.settlement_status === 'ESCROW_HELD')
    .reduce((sum, e) => sum + Number(e.teacher_net_kes || 0), 0);

  const totalReleasedKes = enrollments
    .filter((e) => e.settlement_status === 'RELEASED_TO_WALLET')
    .reduce((sum, e) => sum + Number(e.teacher_net_kes || 0), 0);

  const paidSeats = enrollments.filter((e) => e.payment_status === 'PAID').length;

  if (!loading && !authUserId) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <Video className="mx-auto h-10 w-10 text-indigo-600" />
        <h1 className="mt-3 text-2xl font-black text-slate-900">Sign In to Host Live Classes</h1>
        <p className="mt-2 text-sm text-slate-600">
          Teachers must be logged in to create live tuition cohorts, Music &amp; Art programs, and 1-on-1 classes.
        </p>
        <Link
          to="/teacher"
          className="mt-6 inline-block rounded-xl bg-indigo-600 px-6 py-3 text-sm font-bold text-white hover:bg-indigo-700"
        >
          Go to Teacher Login
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-20">
      <Helmet>
        <title>Live Classes Studio | Soma AI Teacher</title>
      </Helmet>

      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <p className="text-xs font-black uppercase tracking-wider text-indigo-600">
              Soma Live Classroom Studio
            </p>
            <h1 className="text-2xl font-black text-slate-900 sm:text-3xl">
              Live Classes, Music, Art &amp; 1-on-1 Tuition
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Keep <strong>85%</strong> of tuition from students you invite via WhatsApp, or{' '}
              <strong>80%</strong> from learners who discover you in the Soma marketplace.
            </p>
          </div>
          <Link
            to="/live"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
          >
            View Public Catalog <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        </div>

        {/* Summary metrics */}
        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Paid Enrollments</p>
            <p className="mt-1 text-2xl font-black text-slate-900">{paidSeats}</p>
          </div>
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
            <p className="text-xs font-bold uppercase tracking-wider text-amber-700">Held in Escrow</p>
            <p className="mt-1 text-2xl font-black text-amber-950">
              KES {totalEscrowKes.toLocaleString('en-KE')}
            </p>
          </div>
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5">
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">Released to Wallet</p>
            <p className="mt-1 text-2xl font-black text-emerald-950">
              KES {totalReleasedKes.toLocaleString('en-KE')}
            </p>
          </div>
        </div>

        {error && (
          <div className="mt-5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm font-semibold text-rose-800">
            {error}
          </div>
        )}
        {successMsg && (
          <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">
            {successMsg}
          </div>
        )}

        <div className="mt-8 grid gap-8 lg:grid-cols-5">
          {/* Create form */}
          <form
            onSubmit={(e) => void handleCreate(e)}
            className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2"
          >
            <h2 className="flex items-center gap-2 text-lg font-black text-slate-900">
              <Plus className="h-5 w-5 text-indigo-600" /> Create Live Class
            </h2>

            <div>
              <label className="block text-xs font-bold text-slate-700">Class / Program Title *</label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Grade 10 Core Maths Revision"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700">Format</label>
                <select
                  value={programType}
                  onChange={(e) => handleTypeChange(e.target.value as LiveProgramType)}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold"
                >
                  {Object.entries(PROGRAM_TYPE_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700">Category</label>
                <select
                  value={category}
                  onChange={(e) => handleCategoryChange(e.target.value as LiveProgramCategory)}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold"
                >
                  {Object.entries(PROGRAM_CATEGORY_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700">Subject / Skill *</label>
                <input
                  required
                  value={subjectOrSkill}
                  onChange={(e) => setSubjectOrSkill(e.target.value)}
                  placeholder="Piano, Biology, Sketching..."
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700">Grade / Level</label>
                <input
                  value={gradeOrLevel}
                  onChange={(e) => setGradeOrLevel(e.target.value)}
                  placeholder="Grade 10 / Beginner"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700">Description</label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What learners will master each week..."
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-xs font-bold text-slate-700">Billing</label>
                <select
                  value={pricingModel}
                  onChange={(e) => setPricingModel(e.target.value as LivePricingModel)}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-2 py-2 text-xs font-semibold"
                >
                  {Object.entries(PRICING_MODEL_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700">Fee (KES)</label>
                <input
                  type="number"
                  min={50}
                  value={priceKes}
                  onChange={(e) => setPriceKes(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-2.5 py-2 text-sm font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700">Max Seats</label>
                <input
                  type="number"
                  min={1}
                  max={200}
                  value={maxStudents}
                  onChange={(e) => setMaxStudents(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-2.5 py-2 text-sm"
                />
              </div>
            </div>

            {/* Live earnings calculator */}
            <div className="rounded-2xl bg-slate-900 p-3.5 text-xs text-slate-200">
              <p className="font-black text-emerald-400">Your Estimated Net Earnings per Seat</p>
              <div className="mt-1.5 flex justify-between">
                <span>Your WhatsApp invite (85%):</span>
                <strong>KES {byoSplit.teacherNetKes.toLocaleString('en-KE')}</strong>
              </div>
              <div className="mt-1 flex justify-between text-slate-400">
                <span>Marketplace discovery (80%):</span>
                <strong>KES {mktSplit.teacherNetKes.toLocaleString('en-KE')}</strong>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2">
                <label className="block text-xs font-bold text-slate-700">Schedule *</label>
                <input
                  required
                  value={scheduleSummary}
                  onChange={(e) => setScheduleSummary(e.target.value)}
                  placeholder="Sat 10:00 AM EAT"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700">Mins</label>
                <input
                  type="number"
                  min={15}
                  max={240}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-2.5 py-2 text-sm"
                />
              </div>
            </div>

            {(programType === 'SPECIAL_PROGRAM' || category === 'MUSIC' || category === 'ART' || category === 'CODING') && (
              <div>
                <label className="block text-xs font-bold text-slate-700">Required Kit / Instrument</label>
                <input
                  value={requiredKit}
                  onChange={(e) => setRequiredKit(e.target.value)}
                  placeholder="e.g. Keyboard/guitar, A4 sketchbook & 2B pencil"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
            )}

            {programType === 'ONE_ON_ONE' && (
              <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50 p-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-slate-700">1-on-1 Weekly Slots (EAT)</span>
                  <button
                    type="button"
                    onClick={() =>
                      setSlots((prev) => [...prev, { day_of_week: 1, start_time_eat: '16:00', end_time_eat: '17:00' }])
                    }
                    className="text-xs font-bold text-indigo-600"
                  >
                    + Add Slot
                  </button>
                </div>
                {slots.map((slot, idx) => (
                  <div key={idx} className="flex items-center gap-1.5">
                    <select
                      value={slot.day_of_week}
                      onChange={(e) =>
                        setSlots((prev) =>
                          prev.map((s, i) => (i === idx ? { ...s, day_of_week: Number(e.target.value) } : s))
                        )
                      }
                      className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs"
                    >
                      {DAY_OF_WEEK_LABELS.map((d, dIdx) => (
                        <option key={d} value={dIdx}>
                          {d}
                        </option>
                      ))}
                    </select>
                    <input
                      type="time"
                      value={slot.start_time_eat}
                      onChange={(e) =>
                        setSlots((prev) =>
                          prev.map((s, i) => (i === idx ? { ...s, start_time_eat: e.target.value } : s))
                        )
                      }
                      className="rounded-lg border border-slate-200 px-1.5 py-1 text-xs"
                    />
                    <span className="text-xs text-slate-400">–</span>
                    <input
                      type="time"
                      value={slot.end_time_eat}
                      onChange={(e) =>
                        setSlots((prev) =>
                          prev.map((s, i) => (i === idx ? { ...s, end_time_eat: e.target.value } : s))
                        )
                      }
                      className="rounded-lg border border-slate-200 px-1.5 py-1 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => setSlots((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-slate-400 hover:text-rose-600"
                      aria-label="Remove slot"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-2 rounded-2xl border border-slate-200 p-3 text-xs">
              <label className="flex items-center gap-2 font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={musicAudioMode}
                  onChange={(e) => setMusicAudioMode(e.target.checked)}
                />
                <Music className="h-3.5 w-3.5 text-fuchsia-600" />
                Studio Music Audio Mode (no noise suppression)
              </label>
              <label className="flex items-center gap-2 font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={parentObserverAllowed}
                  onChange={(e) => setParentObserverAllowed(e.target.checked)}
                />
                Allow silent Parent Observer mode (safeguarding)
              </label>
              <label className="flex items-center gap-2 font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={isListedInMarketplace}
                  onChange={(e) => setIsListedInMarketplace(e.target.checked)}
                />
                List publicly on /live catalog
              </label>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700">Classroom Engine</label>
              <select
                value={roomProvider}
                onChange={(e) => setRoomProvider(e.target.value as 'LIVEKIT' | 'EXTERNAL_LINK')}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold"
              >
                <option value="LIVEKIT">Soma LiveKit Server (Contabo VPS — Built-in)</option>
                <option value="EXTERNAL_LINK">External Meet / Zoom Link (Gated for paid only)</option>
              </select>
              <input
                value={externalMeetingUrl}
                onChange={(e) => setExternalMeetingUrl(e.target.value)}
                placeholder="Optional backup Google Meet / Zoom URL (private)"
                className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>

            <button
              type="submit"
              disabled={creating}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-black text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              {creating ? 'Publishing...' : 'Publish Live Class'}
            </button>
          </form>

          {/* Existing programs list */}
          <div className="space-y-4 lg:col-span-3">
            <h2 className="text-lg font-black text-slate-900">Your Live Classes ({programs.length})</h2>

            {loading ? (
              <div className="flex justify-center py-12">
                <Loader2 className="h-7 w-7 animate-spin text-indigo-600" />
              </div>
            ) : programs.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
                Create your first group class, music/art program, or 1-on-1 tuition offer on the left.
              </div>
            ) : (
              programs.map((program) => {
                const progEnrollments = enrollments.filter((e) => e.program_id === program.id);
                const progPaid = progEnrollments.filter((e) => e.payment_status === 'PAID');
                const isExpanded = expandedProgramId === program.id;

                return (
                  <div
                    key={program.id}
                    className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700">
                            {PROGRAM_TYPE_LABELS[program.program_type]}
                          </span>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                              program.status === 'ACTIVE'
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {program.status}
                          </span>
                          {program.rating_count > 0 && (
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-600">
                              <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                              {Number(program.rating_avg).toFixed(1)}
                            </span>
                          )}
                        </div>
                        <h3 className="mt-2 text-lg font-black text-slate-900">{program.title}</h3>
                        <p className="text-xs font-semibold text-slate-500">
                          {program.schedule_summary} · KES {Number(program.price_kes).toLocaleString('en-KE')} (
                          {PRICING_MODEL_LABELS[program.pricing_model]}) · Invite Code:{' '}
                          <span className="font-mono text-slate-800">{program.invite_code}</span>
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => navigate(`/live/room/${program.id}?role=teacher`)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-black text-white hover:bg-emerald-700"
                        >
                          <Video className="h-3.5 w-3.5" /> Start Class
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleShareWhatsApp(program)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-green-600 px-3 py-2 text-xs font-bold text-white hover:bg-green-700"
                        >
                          <Share2 className="h-3.5 w-3.5" /> WhatsApp
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleCopyInvite(program)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                        >
                          {copiedId === program.id ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-600" /> Copied
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" /> Copy Link
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleToggleStatus(program)}
                          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"
                        >
                          {program.status === 'ACTIVE' ? (
                            <>
                              <Pause className="h-3.5 w-3.5" /> Pause
                            </>
                          ) : (
                            <>
                              <Play className="h-3.5 w-3.5" /> Resume
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600">
                        <Users className="h-4 w-4 text-slate-400" />
                        {progPaid.length} / {program.max_students} paid seats
                      </span>
                      <button
                        type="button"
                        onClick={() => setExpandedProgramId(isExpanded ? null : program.id)}
                        className="text-xs font-bold text-indigo-600 hover:underline"
                      >
                        {isExpanded ? 'Hide Roster & Escrow' : `View Roster & Escrow (${progEnrollments.length})`}
                      </button>
                    </div>

                    {isExpanded && (
                      <div className="mt-4 space-y-2 border-t border-slate-100 pt-3">
                        {progEnrollments.length === 0 ? (
                          <p className="text-xs text-slate-500">No enrollments yet. Share your WhatsApp invite link above.</p>
                        ) : (
                          progEnrollments.map((row) => (
                            <div
                              key={row.id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-slate-50 p-3 text-xs"
                            >
                              <div>
                                <p className="font-bold text-slate-900">
                                  {row.learner_name}{' '}
                                  <span className="font-mono text-[11px] font-normal text-slate-500">
                                    ({row.access_code})
                                  </span>
                                </p>
                                <p className="text-slate-500">
                                  {row.acquisition_source === 'MARKETPLACE' ? 'Marketplace (80%)' : 'BYO Invite (85%)'} ·
                                  Net: <strong>KES {Number(row.teacher_net_kes).toLocaleString('en-KE')}</strong> ·
                                  Attended: {row.sessions_attended}
                                  {row.preferred_slot_note ? ` · Slot: ${row.preferred_slot_note}` : ''}
                                </p>
                              </div>

                              <div className="flex items-center gap-2">
                                <span
                                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase ${
                                    row.payment_status === 'PAID'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : 'bg-slate-200 text-slate-600'
                                  }`}
                                >
                                  {row.payment_status}
                                </span>
                                {row.settlement_status === 'ESCROW_HELD' && (
                                  <button
                                    type="button"
                                    disabled={releasingId === row.id}
                                    onClick={() => void handleReleaseEscrow(row)}
                                    className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
                                  >
                                    <Wallet className="h-3 w-3" />
                                    {releasingId === row.id ? 'Releasing...' : 'Release to Wallet'}
                                  </button>
                                )}
                                {row.settlement_status === 'RELEASED_TO_WALLET' && (
                                  <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-[10px] font-black text-indigo-800">
                                    In Wallet
                                  </span>
                                )}
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default TeacherLiveClassesPage;
