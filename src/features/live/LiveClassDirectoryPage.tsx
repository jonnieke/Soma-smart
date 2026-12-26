import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import {
  Calendar,
  Music,
  Palette,
  Search,
  ShieldCheck,
  Star,
  Users,
  Video,
  ArrowRight,
  Clock,
  Sparkles,
} from 'lucide-react';
import {
  listPublicLivePrograms,
  PRICING_MODEL_LABELS,
  PROGRAM_CATEGORY_LABELS,
  PROGRAM_TYPE_LABELS,
  type LiveProgram,
  type LiveProgramCategory,
  type LiveProgramType,
} from '../../services/liveClassService';

const TYPE_FILTERS: Array<{ value: LiveProgramType | 'ALL'; label: string }> = [
  { value: 'ALL', label: 'All Formats' },
  { value: 'GROUP_CLASS', label: 'Group Classes' },
  { value: 'SPECIAL_PROGRAM', label: 'Music, Art & Skills' },
  { value: 'ONE_ON_ONE', label: '1-on-1 Tuition' },
];

const CATEGORY_FILTERS: Array<{ value: LiveProgramCategory | 'ALL'; label: string }> = [
  { value: 'ALL', label: 'All Categories' },
  { value: 'ACADEMICS', label: 'Academics' },
  { value: 'MUSIC', label: 'Music' },
  { value: 'ART', label: 'Art' },
  { value: 'CODING', label: 'Coding' },
  { value: 'LANGUAGES', label: 'Languages' },
  { value: 'CHESS_LIFE_SKILLS', label: 'Chess & Life Skills' },
];

export const LiveClassDirectoryPage: React.FC = () => {
  const [programs, setPrograms] = useState<LiveProgram[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [programType, setProgramType] = useState<LiveProgramType | 'ALL'>('ALL');
  const [category, setCategory] = useState<LiveProgramCategory | 'ALL'>('ALL');
  const [search, setSearch] = useState('');

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const rows = await listPublicLivePrograms({ programType, category });
        if (active) setPrograms(rows);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Could not load live classes right now.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [programType, category]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return programs;
    return programs.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.teacher_name.toLowerCase().includes(q) ||
        p.subject_or_skill.toLowerCase().includes(q) ||
        p.grade_or_level.toLowerCase().includes(q)
    );
  }, [programs, search]);

  return (
    <div className="min-h-screen bg-slate-50 pb-24 text-slate-900">
      <Helmet>
        <title>Live Classes, Music, Art & 1-on-1 Tuition | Soma AI Kenya</title>
        <meta
          name="description"
          content="Join verified Kenyan teachers for live CBC/KCSE group classes, Music & Art programs, Coding, and 1-on-1 tuition. Low-data 3G friendly, M-Pesa protected."
        />
      </Helmet>

      <section className="bg-slate-950 text-white">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3 py-1 text-xs font-bold uppercase tracking-wider text-emerald-300">
            <Video className="h-3.5 w-3.5" /> Soma Live Classroom
          </div>
          <h1 className="mt-4 max-w-3xl text-3xl font-black tracking-tight sm:text-5xl">
            Live Classes, Music, Art &amp; 1-on-1 Tuition
          </h1>
          <p className="mt-3 max-w-2xl text-sm text-slate-300 sm:text-base">
            Learn directly with Kenyan teachers in small live rooms built for low-data 3G phones,
            studio-quality Music audio, and parent-in-the-loop safety.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              to="/teacher/live-classes"
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-black text-slate-950 transition hover:bg-emerald-400"
            >
              <Sparkles className="h-4 w-4" /> Teach a Live Class
            </Link>
            <div className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-xs font-semibold text-slate-200">
              <ShieldCheck className="h-4 w-4 text-emerald-400" /> Escrow-protected M-Pesa payments &amp; Parent Observer access
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search Math, Piano, Guitar, Art, Coding, Grade 10, teacher name..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-4 text-sm font-medium focus:border-indigo-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-100"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              {TYPE_FILTERS.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => setProgramType(item.value)}
                  className={`rounded-full px-3.5 py-2 text-xs font-bold transition ${
                    programType === item.value
                      ? 'bg-slate-900 text-white'
                      : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
            {CATEGORY_FILTERS.map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => setCategory(item.value)}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                  category === item.value
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {loading && (
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white" />
            ))}
          </div>
        )}

        {error && (
          <div className="mt-8 rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm font-medium text-rose-800">
            {error}
          </div>
        )}

        {!loading && !error && filtered.length === 0 && (
          <div className="mt-10 rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center">
            <Video className="mx-auto h-10 w-10 text-slate-400" />
            <h2 className="mt-3 text-lg font-black text-slate-900">No live classes match yet</h2>
            <p className="mt-1 text-sm text-slate-500">
              Teachers are launching new cohorts. Are you a teacher, music tutor, or artist?
            </p>
            <Link
              to="/teacher/live-classes"
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-indigo-700"
            >
              Create the first live class <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        )}

        {!loading && !error && filtered.length > 0 && (
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((program) => {
              const Icon =
                program.category === 'MUSIC'
                  ? Music
                  : program.category === 'ART'
                  ? Palette
                  : program.program_type === 'ONE_ON_ONE'
                  ? Users
                  : Video;

              return (
                <article
                  key={program.id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-2.5 py-1 text-[11px] font-bold text-indigo-700">
                        <Icon className="h-3.5 w-3.5" />
                        {PROGRAM_TYPE_LABELS[program.program_type]}
                      </span>
                      {program.rating_count > 0 && (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-600">
                          <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                          {Number(program.rating_avg).toFixed(1)} ({program.rating_count})
                        </span>
                      )}
                    </div>

                    <h2 className="mt-3 text-lg font-black text-slate-900">{program.title}</h2>
                    <p className="mt-1 text-xs font-semibold text-slate-500">
                      {program.teacher_name} · {PROGRAM_CATEGORY_LABELS[program.category]} · {program.grade_or_level}
                    </p>
                    {program.description && (
                      <p className="mt-2 line-clamp-2 text-sm text-slate-600">{program.description}</p>
                    )}

                    <div className="mt-4 space-y-1.5 text-xs font-medium text-slate-600">
                      <div className="flex items-center gap-2">
                        <Calendar className="h-3.5 w-3.5 text-slate-400" />
                        <span>{program.schedule_summary}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Clock className="h-3.5 w-3.5 text-slate-400" />
                        <span>
                          {program.duration_minutes} min · Up to {program.max_students} learner
                          {program.max_students === 1 ? '' : 's'}
                        </span>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {program.music_audio_mode && (
                        <span className="rounded-full bg-fuchsia-50 px-2.5 py-0.5 text-[11px] font-bold text-fuchsia-700">
                          Studio Music Audio
                        </span>
                      )}
                      {program.parent_observer_allowed && (
                        <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                          Parent Observer OK
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4">
                    <div>
                      <p className="text-lg font-black text-slate-900">
                        KES {Number(program.price_kes).toLocaleString('en-KE')}
                      </p>
                      <p className="text-[11px] font-semibold text-slate-500">
                        {PRICING_MODEL_LABELS[program.pricing_model]}
                      </p>
                    </div>
                    <Link
                      to={`/live/${program.invite_code}?source=marketplace`}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-indigo-700"
                    >
                      Enroll <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default LiveClassDirectoryPage;
