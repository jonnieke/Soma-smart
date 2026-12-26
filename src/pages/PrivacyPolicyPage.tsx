import React from 'react';
import { Helmet } from 'react-helmet-async';
import { Link } from 'react-router-dom';
import { ArrowLeft, Lock, ShieldCheck } from 'lucide-react';
import { SUPPORT_DISPLAY_PHONE, SUPPORT_EMAIL } from '../config/supportConfig';

export const PrivacyPolicyPage: React.FC = () => {
  return (
    <div className="min-h-screen bg-[#fbf9f4] text-slate-900">
      <Helmet>
        <title>Privacy Policy &amp; Children&apos;s Data Protection | Soma AI Kenya</title>
        <meta
          name="description"
          content="How Soma AI protects learner, parent, and teacher data under Kenya's Data Protection Act, 2019 (Section 33) and ODPC principles."
        />
        <link rel="canonical" href="https://www.somaai.co.ke/privacy" />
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
            <ShieldCheck className="h-3.5 w-3.5" /> Kenya Data Protection Act, 2019
          </span>
          <h1 className="text-3xl font-black tracking-tight text-slate-950">Privacy Policy</h1>
          <p className="text-sm text-slate-500">Last updated: December 26, 2026</p>
        </header>

        <article className="space-y-6 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 text-sm leading-relaxed text-slate-700 shadow-sm">
          <section className="space-y-2">
            <h2 className="text-lg font-black text-slate-900">1. Who We Are &amp; Contact</h2>
            <p>
              Soma AI operates as a Kenyan digital study companion based in Nairobi, Kenya. For privacy
              questions, data access requests, or deletion requests, contact our Data Protection desk at{' '}
              <a className="font-bold text-indigo-700 underline" href={`mailto:${SUPPORT_EMAIL}`}>
                {SUPPORT_EMAIL}
              </a>{' '}
              or WhatsApp/call <strong>{SUPPORT_DISPLAY_PHONE}</strong>.
            </p>
          </section>

          <section className="space-y-2 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
            <h2 className="text-lg font-black text-emerald-950 flex items-center gap-2">
              <Lock className="h-4 w-4" /> 2. Children&apos;s Data &amp; Parental Consent (Section 33)
            </h2>
            <p className="text-emerald-950/90">
              In compliance with <strong>Section 33 of Kenya&apos;s Data Protection Act, 2019</strong>,
              Soma AI collects only the minimum personal information required to deliver education
              services. Learners in Junior and Senior School (under 18) do not need an email address
              to sign up. Registration requires confirmation of <strong>parent or guardian consent</strong>{' '}
              and a guardian phone number so parents can oversee learning progress and request account
              deletion at any time.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-black text-slate-900">3. Data We Collect</h2>
            <ul className="list-disc pl-5 space-y-1">
              <li>Student display name, grade/class, hashed recovery PIN, and generated Student ID.</li>
              <li>Parent/guardian phone number (for oversight, receipt recovery, and optional WhatsApp updates).</li>
              <li>Study activity, saved notes, quiz attempts, and teacher-uploaded resources.</li>
              <li>Payment reference metadata via Pesapal (we never store your M-Pesa PIN or card details).</li>
              <li>Anonymized, sanitized client crash diagnostics (tokens, emails, and phone numbers are redacted).</li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-black text-slate-900">4. AI Processing &amp; Third-Party Processors</h2>
            <p>We work with vetted service providers solely to deliver the learning experience:</p>
            <ul className="list-disc pl-5 space-y-1">
              <li><strong>Supabase (PostgreSQL &amp; Storage):</strong> secure account, notes, and curriculum data hosting with Row Level Security.</li>
              <li><strong>Google Gemini / Vertex AI:</strong> step-by-step homework explanations and grading guidance; prompts are processed solely to generate your study response.</li>
              <li><strong>ElevenLabs &amp; device speech:</strong> optional audio read-aloud for paid plans; free accounts default to on-device speech synthesis.</li>
              <li><strong>Pesapal:</strong> M-Pesa and card payment checkout processing in Kenya Shillings (KES).</li>
              <li><strong>Meta WhatsApp Cloud API:</strong> only used when a learner or parent chooses to message our WhatsApp homework bot or share a study update.</li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-black text-slate-900">5. Your Rights Under the ODPC</h2>
            <p>
              Under the <strong>Office of the Data Protection Commissioner (ODPC)</strong> framework in
              Kenya, you (or your parent/guardian) have the right to:
            </p>
            <ul className="list-disc pl-5 space-y-1">
              <li>Be informed of how personal data is used and access a copy of your account records.</li>
              <li>Request correction of inaccurate or incomplete profile details.</li>
              <li>Request deletion/erasure of your account and study history.</li>
              <li>Object to processing or withdraw parental consent for WhatsApp or optional communications.</li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-black text-slate-900">6. Security &amp; Retention</h2>
            <p>
              Learner PINs are stored as salted cryptographic hashes and never saved in plaintext in
              your browser. Session tokens are HMAC-signed, traffic is encrypted over HTTPS, and
              database access is restricted by Row Level Security policies. We retain account data
              while an account remains active or as required for payment audit records, and delete
              learner profiles promptly upon verified request.
            </p>
          </section>
        </article>
      </main>
    </div>
  );
};

export default PrivacyPolicyPage;
