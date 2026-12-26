import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  Eye,
  KeyRound,
  Loader2,
  Music,
  ShieldCheck,
  Star,
  Video,
  Wrench,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { pesapalService } from '../../services/pesapalService';
import {
  createEnrollment,
  DAY_OF_WEEK_LABELS,
  getLiveProgramByInviteCode,
  getTeacherProgramSlots,
  lookupEnrollment,
  PRICING_MODEL_LABELS,
  PROGRAM_CATEGORY_LABELS,
  PROGRAM_TYPE_LABELS,
  resolveAcquisitionSource,
  submitLiveRating,
  type LiveProgram,
  type LiveTeacherSlot,
} from '../../services/liveClassService';

export const LiveClassInvitePage: React.FC = () => {
  const { inviteCode } = useParams<{ inviteCode: string }>();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { studentProfile } = useApp();

  const acquisitionSource = useMemo(() => resolveAcquisitionSource(location.search), [location.search]);

  const [program, setProgram] = useState<LiveProgram | null>(null);
  const [slots, setSlots] = useState<LiveTeacherSlot[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // Enrollment form
  const [learnerName, setLearnerName] = useState(studentProfile?.name || '');
  const [learnerPhone, setLearnerPhone] = useState(studentProfile?.parentPhone || '');
  const [parentPhone, setParentPhone] = useState(studentProfile?.parentPhone || '');
  const [email, setEmail] = useState('');
  const [preferredSlotNote, setPreferredSlotNote] = useState('');
  const [parentalConsent, setParentalConsent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  // Returning paid learner / Pesapal polling
  const [accessCodeInput, setAccessCodeInput] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [verifiedEnrollment, setVerifiedEnrollment] = useState<{
    enrollmentId: string;
    learnerName: string;
    paymentStatus: string;
    accessCode: string;
    studentRating: number | null;
    studentReview: string | null;
  } | null>(null);
  const [pollingState, setPollingState] = useState<'idle' | 'polling' | 'paid' | 'failed'>('idle');

  // Rating state
  const [ratingValue, setRatingValue] = useState(5);
  const [reviewText, setReviewText] = useState('');
  const [ratingSaved, setRatingSaved] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!inviteCode) {
        setLoadError('Invalid invite link.');
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const found = await getLiveProgramByInviteCode(inviteCode);
        if (!active) return;
        if (!found) {
          setLoadError('We could not find a live class for that invite code.');
          return;
        }
        setProgram(found);
        if (found.program_type === 'ONE_ON_ONE') {
          const foundSlots = await getTeacherProgramSlots(found.id).catch(() => []);
          if (active) setSlots(foundSlots);
        }
      } catch (err) {
        if (active) setLoadError(err instanceof Error ? err.message : 'Failed to load class.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [inviteCode]);

  // Auto-poll Pesapal after redirect back (?status=verifying&ref=LIVE_...)
  useEffect(() => {
    const statusParam = searchParams.get('status');
    const refParam = searchParams.get('ref');
    if (!program || statusParam !== 'verifying' || !refParam) return;

    let cancelled = false;
    const poll = async () => {
      setPollingState('polling');
      for (let attempt = 0; attempt < 6; attempt++) {
        if (cancelled) return;
        try {
          await pesapalService.checkTransactionStatus({ merchantReference: refParam });
          const result = await lookupEnrollment({ programId: program.id, paymentReference: refParam });
          if (result.enrollment?.paymentStatus === 'PAID') {
            if (!cancelled) {
              setVerifiedEnrollment(result.enrollment);
              setPollingState('paid');
            }
            return;
          }
          if (result.enrollment?.paymentStatus === 'FAILED') {
            if (!cancelled) setPollingState('failed');
            return;
          }
        } catch {
          // Keep polling quietly
        }
        await new Promise((resolve) => setTimeout(resolve, 5000));
      }
      if (!cancelled) setPollingState('idle');
    };
    void poll();
    return () => {
      cancelled = true;
    };
  }, [program, searchParams]);

  const handleEnrollAndPay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!program) return;
    setFormError('');

    if (!learnerName.trim()) {
      setFormError('Please enter the learner name.');
      return;
    }
    if (!learnerPhone.trim()) {
      setFormError('Please enter a Kenyan M-Pesa / WhatsApp phone number.');
      return;
    }
    if (!parentalConsent) {
      setFormError('Parent or guardian consent is required under Kenya Data Protection Act Section 33.');
      return;
    }

    setSubmitting(true);
    try {
      const enrolled = await createEnrollment({
        programId: program.id,
        learnerName: learnerName.trim(),
        learnerPhone: learnerPhone.trim(),
        parentPhone: parentPhone.trim() || learnerPhone.trim(),
        parentalConsentAccepted: true,
        acquisitionSource,
        preferredSlotNote: preferredSlotNote.trim() || undefined,
      });

      const nameParts = learnerName.trim().split(/\s+/);
      const firstName = nameParts[0] || 'Learner';
      const lastName = nameParts.slice(1).join(' ') || 'Soma';

      const order = await pesapalService.initiateLiveClassPayment(
        studentProfile?.id || '00000000-0000-0000-0000-000000000000',
        enrolled.enrollmentId,
        {
          email: email.trim() || 'parent@somaai.co.ke',
          firstName,
          lastName,
          phone: learnerPhone.trim(),
        }
      );

      if (order?.redirect_url) {
        window.location.href = order.redirect_url;
      } else {
        setFormError('Could not launch Pesapal checkout. Please try again.');
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Enrollment failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAccessCodeLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!program || !accessCodeInput.trim()) return;
    setLookupLoading(true);
    setFormError('');
    try {
      const result = await lookupEnrollment({
        programId: program.id,
        accessCode: accessCodeInput.trim().toUpperCase(),
      });
      if (!result.enrollment || result.enrollment.paymentStatus !== 'PAID') {
        setFormError('No paid seat found for that JOIN code.');
        return;
      }
      setVerifiedEnrollment(result.enrollment);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not verify code.');
    } finally {
      setLookupLoading(false);
    }
  };

  const handleRateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifiedEnrollment) return;
    try {
      await submitLiveRating({
        accessCode: verifiedEnrollment.accessCode,
        rating: ratingValue,
        review: reviewText.trim() || undefined,
      });
      setRatingSaved(true);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save rating.');
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
      </div>
    );
  }

  if (loadError || !program) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <AlertCircle className="mx-auto h-10 w-10 text-rose-500" />
        <h1 className="mt-3 text-xl font-black text-slate-900">Class Invite Not Found</h1>
        <p className="mt-2 text-sm text-slate-600">{loadError}</p>
        <Link
          to="/live"
          className="mt-6 inline-block rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-bold text-white"
        >
          Browse Live Classes
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-24">
      <Helmet>
        <title>{program.title} — Live on Soma AI</title>
        <meta
          name="description"
          content={`Join ${program.teacher_name} for ${program.title}. KES ${program.price_kes} (${PRICING_MODEL_LABELS[program.pricing_model]}).`}
        />
      </Helmet>

      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <Link to="/live" className="text-xs font-bold text-indigo-700 hover:underline">
          ← All Live Classes
        </Link>

        {pollingState === 'polling' && (
          <div className="mt-4 flex items-center gap-3 rounded-2xl border border-indigo-200 bg-indigo-50 p-4 text-sm font-semibold text-indigo-900">
            <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
            Confirming your M-Pesa / Pesapal payment... this takes a few seconds.
          </div>
        )}

        {pollingState === 'failed' && (
          <div className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm font-semibold text-rose-800">
            Payment did not complete. You can try enrolling again below.
          </div>
        )}

        <div className="mt-6 grid gap-6 lg:grid-cols-5">
          {/* Program details */}
          <div className="space-y-5 lg:col-span-3">
            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700">
                  {PROGRAM_TYPE_LABELS[program.program_type]}
                </span>
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                  {PROGRAM_CATEGORY_LABELS[program.category]}
                </span>
                {program.rating_count > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-700">
                    <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                    {Number(program.rating_avg).toFixed(1)} ({program.rating_count} review
                    {program.rating_count === 1 ? '' : 's'})
                  </span>
                )}
              </div>

              <h1 className="mt-4 text-2xl font-black text-slate-900 sm:text-3xl">{program.title}</h1>
              <p className="mt-1 text-sm font-semibold text-slate-500">
                Hosted by <span className="text-slate-900">{program.teacher_name}</span> · {program.subject_or_skill} ({program.grade_or_level})
              </p>

              {program.description && (
                <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-slate-700">
                  {program.description}
                </p>
              )}

              <div className="mt-6 grid gap-3 sm:grid-cols-2">
                <div className="rounded-2xl bg-slate-50 p-4">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                    <Calendar className="h-4 w-4 text-indigo-600" /> Schedule
                  </div>
                  <p className="mt-1 text-sm font-bold text-slate-900">{program.schedule_summary}</p>
                </div>
                <div className="rounded-2xl bg-slate-50 p-4">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                    <Clock className="h-4 w-4 text-indigo-600" /> Session Length
                  </div>
                  <p className="mt-1 text-sm font-bold text-slate-900">
                    {program.duration_minutes} minutes · Max {program.max_students} learner
                    {program.max_students === 1 ? '' : 's'}
                  </p>
                </div>
              </div>

              {program.required_kit && (
                <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-4">
                  <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-amber-800">
                    <Wrench className="h-4 w-4" /> Required Kit / Materials
                  </div>
                  <p className="mt-1 text-sm text-amber-950">{program.required_kit}</p>
                </div>
              )}

              <div className="mt-5 flex flex-wrap gap-2">
                {program.music_audio_mode && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-fuchsia-50 px-3 py-1.5 text-xs font-bold text-fuchsia-700">
                    <Music className="h-3.5 w-3.5" /> Studio Music Audio Mode
                  </span>
                )}
                {program.parent_observer_allowed && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700">
                    <Eye className="h-3.5 w-3.5" /> Parent Observer Welcome
                  </span>
                )}
                <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-700">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" /> Kenya DPA Section 33 Protected
                </span>
              </div>
            </div>

            {/* Returning paid student code entry */}
            {!verifiedEnrollment && (
              <form
                onSubmit={(e) => void handleAccessCodeLookup(e)}
                className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm"
              >
                <div className="flex items-center gap-2 text-sm font-black text-slate-900">
                  <KeyRound className="h-4 w-4 text-indigo-600" /> Already Enrolled? Enter Your Join Code
                </div>
                <div className="mt-3 flex gap-2">
                  <input
                    type="text"
                    value={accessCodeInput}
                    onChange={(e) => setAccessCodeInput(e.target.value)}
                    placeholder="e.g. JOIN-4K8P9M"
                    className="flex-1 rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-mono uppercase focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                  />
                  <button
                    type="submit"
                    disabled={lookupLoading}
                    className="rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-60"
                  >
                    {lookupLoading ? 'Checking...' : 'Unlock'}
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Checkout / Unlocked Room Panel */}
          <div className="lg:col-span-2">
            {verifiedEnrollment ? (
              <div className="space-y-5 rounded-3xl border border-emerald-200 bg-white p-6 shadow-sm">
                <div className="flex items-center gap-2 text-emerald-700">
                  <CheckCircle2 className="h-6 w-6" />
                  <h2 className="text-lg font-black">Seat Confirmed!</h2>
                </div>
                <p className="text-sm text-slate-600">
                  Welcome, <strong>{verifiedEnrollment.learnerName}</strong>. Save your personal join code for future sessions:
                </p>
                <div className="rounded-2xl bg-slate-900 p-4 text-center font-mono text-xl font-black tracking-widest text-emerald-400">
                  {verifiedEnrollment.accessCode}
                </div>
                <button
                  type="button"
                  onClick={() =>
                    navigate(
                      `/live/room/${program.id}?code=${encodeURIComponent(
                        verifiedEnrollment.accessCode
                      )}&role=student`
                    )
                  }
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-black text-white hover:bg-emerald-700"
                >
                  <Video className="h-4 w-4" /> Join Live Classroom
                </button>
                {program.parent_observer_allowed && (
                  <button
                    type="button"
                    onClick={() =>
                      navigate(
                        `/live/room/${program.id}?code=${encodeURIComponent(
                          verifiedEnrollment.accessCode
                        )}&role=parent_observer`
                      )
                    }
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
                  >
                    <Eye className="h-4 w-4" /> Join as Parent Observer (Listen-only)
                  </button>
                )}

                <form onSubmit={(e) => void handleRateSubmit(e)} className="border-t border-slate-100 pt-4">
                  <p className="text-xs font-black uppercase tracking-wider text-slate-500">
                    Rate this class
                  </p>
                  {ratingSaved ? (
                    <p className="mt-2 text-xs font-bold text-emerald-700">Asante! Your rating was saved.</p>
                  ) : (
                    <div className="mt-2 space-y-2">
                      <div className="flex gap-1">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <button
                            key={star}
                            type="button"
                            onClick={() => setRatingValue(star)}
                            aria-label={`Rate ${star} stars`}
                          >
                            <Star
                              className={`h-6 w-6 ${
                                star <= ratingValue
                                  ? 'fill-amber-400 text-amber-400'
                                  : 'text-slate-300'
                              }`}
                            />
                          </button>
                        ))}
                      </div>
                      <textarea
                        rows={2}
                        value={reviewText}
                        onChange={(e) => setReviewText(e.target.value)}
                        placeholder="Short feedback for the teacher (optional)"
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                      />
                      <button
                        type="submit"
                        className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white"
                      >
                        Submit Rating
                      </button>
                    </div>
                  )}
                </form>
              </div>
            ) : (
              <form
                onSubmit={(e) => void handleEnrollAndPay(e)}
                className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm"
              >
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Tuition Fee
                  </p>
                  <p className="text-3xl font-black text-slate-900">
                    KES {Number(program.price_kes).toLocaleString('en-KE')}
                  </p>
                  <p className="text-xs font-semibold text-slate-500">
                    {PRICING_MODEL_LABELS[program.pricing_model]} · Protected via Pesapal M-Pesa escrow
                  </p>
                </div>

                {formError && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-800">
                    {formError}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-slate-700">Learner Full Name *</label>
                  <input
                    required
                    value={learnerName}
                    onChange={(e) => setLearnerName(e.target.value)}
                    placeholder="e.g. Amina Wanjiku"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700">M-Pesa / WhatsApp Phone *</label>
                  <input
                    required
                    value={learnerPhone}
                    onChange={(e) => setLearnerPhone(e.target.value)}
                    placeholder="0712 345 678"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700">Parent Phone (for receipts &amp; observer)</label>
                  <input
                    value={parentPhone}
                    onChange={(e) => setParentPhone(e.target.value)}
                    placeholder="Optional if same as above"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700">Email (optional receipt)</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="parent@example.com"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                  />
                </div>

                {program.program_type === 'ONE_ON_ONE' && slots.length > 0 && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700">Preferred Weekly Slot</label>
                    <select
                      value={preferredSlotNote}
                      onChange={(e) => setPreferredSlotNote(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm"
                    >
                      <option value="">Choose a slot...</option>
                      {slots.map((slot) => {
                        const label = `${DAY_OF_WEEK_LABELS[slot.day_of_week]} ${slot.start_time_eat}–${slot.end_time_eat} EAT`;
                        return (
                          <option key={slot.id || label} value={label}>
                            {label}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                )}

                <label className="flex items-start gap-2.5 rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
                  <input
                    type="checkbox"
                    checked={parentalConsent}
                    onChange={(e) => setParentalConsent(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600"
                  />
                  <span>
                    I confirm I am 18+ or have parent/guardian consent to enroll in this live class
                    in line with the <strong>Kenya Data Protection Act, 2019 (Section 33)</strong>.
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={submitting}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-black text-white transition hover:bg-emerald-700 disabled:opacity-60"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> Redirecting to Pesapal...
                    </>
                  ) : (
                    <>Pay KES {Number(program.price_kes).toLocaleString('en-KE')} &amp; Enroll</>
                  )}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default LiveClassInvitePage;
