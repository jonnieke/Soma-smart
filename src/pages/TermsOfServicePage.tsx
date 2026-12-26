import React from 'react';
import { Helmet } from 'react-helmet-async';
import { Link } from 'react-router-dom';
import { ArrowLeft, BookOpenCheck, FileText } from 'lucide-react';
import { SUPPORT_DISPLAY_PHONE, SUPPORT_EMAIL } from '../config/supportConfig';

export const TermsOfServicePage: React.FC = () => {
  return (
    <div className="min-h-screen bg-[#fbf9f4] text-slate-900">
      <Helmet>
        <title>Terms of Service | Soma AI Kenya</title>
        <meta
          name="description"
          content="Terms of Service for Kenyan learners, parents, and teachers using Soma AI, including Pesapal/M-Pesa billing, KICD/KNEC independence notice, and 60/40 creator terms."
        />
        <link rel="canonical" href="https://www.somaai.co.ke/terms" />
      </Helmet>

      <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6 space-y-8 pb-24">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-sm font-bold text-indigo-700 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Soma AI
        </Link>

        <header className="space-y-3 rounded-3xl border border-indigo-100 bg-white p-6 sm:p-8 shadow-sm">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-black uppercase tracking-wider text-indigo-700">
            <FileText className="h-3.5 w-3.5" /> Soma AI · Republic of Kenya
          </span>
          <h1 className="text-3xl font-black tracking-tight text-slate-950">Terms of Service</h1>
          <p className="text-sm text-slate-500">Last updated: December 26, 2026</p>
        </header>

        <article className="space-y-6 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 text-sm leading-relaxed text-slate-700 shadow-sm">
          <section className="space-y-2">
            <h2 className="text-lg font-black text-slate-900">1. Acceptance &amp; Educational Use</h2>
            <p>
              By accessing Soma AI, you agree to these Terms of Service and our{' '}
              <Link to="/privacy" className="font-bold text-indigo-700 underline">
                Privacy Policy
              </Link>
              . Soma AI is intended for personal studying, revision, classroom instruction, and
              parental progress oversight. Learners under 18 must register with parent or guardian
              consent.
            </p>
          </section>

          <section className="space-y-2 rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
            <h2 className="text-lg font-black text-amber-950 flex items-center gap-2">
              <BookOpenCheck className="h-4 w-4" /> 2. KICD &amp; KNEC Independence Notice
            </h2>
            <p className="text-amber-950/90">
              Soma AI is an independent educational support platform and is <strong>not</strong> an
              official publication of the Kenya Institute of Curriculum Development (KICD) or the
              Kenya National Examinations Council (KNEC). AI-generated study explanations, quizzes,
              and practice exams are clearly distinguished as original learning aids and do not
              guarantee examination marks or replace official school instruction.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-black text-slate-900">3. Payments, Passes &amp; Fair-Use Limits</h2>
            <p>
              Paid plans and credit packs are priced in Kenya Shillings (KES) and processed securely
              through <strong>Pesapal</strong> (supporting M-Pesa and cards). Renewals stack onto
              any active unexpired pass so you never lose paid time. Daily fair-use limits apply to
              AI tutoring, document analysis, WhatsApp queries, and voice synthesis to keep pricing
              sustainable from KES 20/day.
            </p>
            <p>
              If M-Pesa completes a payment while verification is still pending, do not pay twice —
              wait for confirmation or contact support with your payment reference at{' '}
              <strong>{SUPPORT_DISPLAY_PHONE}</strong>.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-black text-slate-900">4. Teacher Creator Content &amp; 60/40 Share</h2>
            <p>
              Teachers uploading materials represent that their submissions are original or properly
              licensed and agree to quality and originality moderation before publication. Net
              teacher compensation from eligible monthly usage pools follows a 60% creator / 40%
              platform split subject to moderation status and settlement verification.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-black text-slate-900">5. Governing Law &amp; Support</h2>
            <p>
              These Terms are governed by the laws of the Republic of Kenya. Questions or complaints
              may be sent to{' '}
              <a className="font-bold text-indigo-700 underline" href={`mailto:${SUPPORT_EMAIL}`}>
                {SUPPORT_EMAIL}
              </a>{' '}
              or via WhatsApp at <strong>{SUPPORT_DISPLAY_PHONE}</strong>.
            </p>
          </section>
        </article>
      </main>
    </div>
  );
};

export default TermsOfServicePage;
