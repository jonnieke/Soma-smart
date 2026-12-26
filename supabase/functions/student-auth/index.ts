// Supabase Edge Function: Collision-free student registration, Phone/Code + hashed PIN login, and token verification.
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
  hashPin,
  normalizeKenyanPhoneVariants,
  signStudentToken,
  studentCodeVariants,
  verifyPin,
  verifyStudentToken,
} from '../_shared/studentSession.ts';

const BASE_CORS_HEADERS = {
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-student-token, x-student-code',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  Vary: 'Origin',
};

const PRODUCTION_ORIGINS = new Set([
  'https://somaai.co.ke',
  'https://www.somaai.co.ke',
]);

const PREVIEW_ORIGINS = new Set(
  String(Deno.env.get('ALLOWED_PREVIEW_ORIGINS') || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean)
);

const isAllowedOrigin = (origin: string | null) => {
  if (!origin) return true;
  if (PRODUCTION_ORIGINS.has(origin)) return true;
  if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return true;
  return PREVIEW_ORIGINS.has(origin);
};

const corsHeadersFor = (req: Request) => {
  const origin = req.headers.get('Origin');
  return {
    ...BASE_CORS_HEADERS,
    ...(origin && isAllowedOrigin(origin) ? { 'Access-Control-Allow-Origin': origin } : {}),
  };
};

const json = (body: unknown, status: number, headers: Record<string, string>) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...headers, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });

const getClientIp = (req: Request) =>
  req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
  req.headers.get('cf-connecting-ip') ||
  req.headers.get('x-real-ip') ||
  'unknown';

const sanitizeProfile = (profile: Record<string, any>) => ({
  id: profile.id,
  role: profile.role,
  full_name: profile.full_name,
  grade: profile.grade,
  student_id: profile.student_id,
  referral_code: profile.referral_code ?? null,
  referred_by: profile.referred_by ?? null,
  school_id: profile.school_id ?? null,
  email: profile.email ?? null,
  phone: profile.phone ?? null,
  parent_phone: profile.parent_phone ?? null,
  parent_whatsapp_consent_at: profile.parent_whatsapp_consent_at ?? null,
  chat_approved: Boolean(profile.chat_approved),
  education_level: profile.education_level ?? 'SENIOR',
  institution_name: profile.institution_name ?? null,
  session_id: profile.session_id ?? null,
  subscription_tier: profile.subscription_tier ?? 'FREE',
  subscription_status: profile.subscription_status ?? 'FREE',
  subscription_expiry: profile.subscription_expiry ?? profile.expiry ?? null,
});

const getServiceSupabase = () => {
  const url = Deno.env.get('SUPABASE_URL') || '';
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  if (!url || !key) throw new Error('Supabase service credentials are not configured');
  return createClient(url, key);
};

const randomStrongPassword = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
};

serve(async (req: Request) => {
  const corsHeaders = corsHeadersFor(req);
  if (!isAllowedOrigin(req.headers.get('Origin'))) {
    return json({ error: 'Origin not allowed' }, 403, BASE_CORS_HEADERS);
  }
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return json({ error: 'Method not allowed' }, 405, corsHeaders);
  }

  try {
    const supabase = getServiceSupabase();
    const url = new URL(req.url);
    const path = url.pathname.toLowerCase();

    if (path.endsWith('/register')) {
      const body = await req.json();
      const name = String(body.name || '').trim().slice(0, 120);
      const grade = String(body.grade || '').trim().slice(0, 60);
      const pin = String(body.pin || '').trim();
      const parentPhone = String(body.parentPhone || '').trim().slice(0, 30) || null;
      const phone = String(body.phone || '').trim().slice(0, 30) || null;
      const educationLevel = String(body.educationLevel || 'SENIOR').trim().slice(0, 40);
      const institutionName = String(body.institutionName || '').trim().slice(0, 160) || null;
      const schoolId = body.schoolId ? String(body.schoolId).trim() : null;
      const browserSessionId = body.sessionId ? String(body.sessionId).trim().slice(0, 120) : null;
      const prefix = schoolId ? 'SS' : 'SOMA';

      if (!name || !grade) {
        return json({ error: 'Name and grade are required.' }, 400, corsHeaders);
      }
      if (!/^\d{4,6}$/.test(pin)) {
        return json({ error: 'PIN must be 4 to 6 digits.' }, 400, corsHeaders);
      }

      const { data: generatedCode, error: codeErr } = await supabase.rpc(
        'generate_unique_student_code',
        { p_prefix: prefix }
      );
      if (codeErr || !generatedCode) {
        throw new Error(codeErr?.message || 'Could not allocate unique student code');
      }
      const studentCode = String(generatedCode);
      const referralCode = `SOMO-${studentCode.replace(/^(SOMA|SS)-?/i, '').replace(/[^A-Za-z0-9]/g, '').toUpperCase()}`;
      const referredBy = String(body.referredBy || '').trim().toUpperCase().slice(0, 24) || null;

      const syntheticEmail = `${studentCode.toLowerCase().replace(/[^a-z0-9]/g, '')}-${Date.now()}@students.somaai.co.ke`;
      const { data: createdAuth, error: authErr } = await supabase.auth.admin.createUser({
        email: syntheticEmail,
        password: randomStrongPassword(),
        email_confirm: true,
        user_metadata: { role: 'LEARNER', student_id: studentCode, full_name: name },
      });

      if (authErr || !createdAuth?.user?.id) {
        throw new Error(authErr?.message || 'Could not create student auth record');
      }
      const userId = createdAuth.user.id;
      const pinHash = await hashPin(pin);

      const profileRow: Record<string, unknown> = {
        id: userId,
        role: 'LEARNER',
        full_name: name,
        grade,
        student_id: studentCode,
        referral_code: referralCode,
        recovery_pin: null,
        recovery_pin_hash: pinHash,
        phone,
        parent_phone: parentPhone,
        education_level: educationLevel,
        institution_name: institutionName,
        school_id: schoolId,
      };
      if (browserSessionId) {
        profileRow.session_id = browserSessionId;
        profileRow.active_sessions = [browserSessionId];
      }

      const { data: inserted, error: dbErr } = await supabase
        .from('profiles')
        .upsert(profileRow)
        .select('*')
        .single();

      if (dbErr) {
        await supabase.auth.admin.deleteUser(userId).catch(() => undefined);
        throw new Error(dbErr.message);
      }

      let referralApplied = false;
      if (referredBy) {
        try {
          const { data: refRes } = await supabase.rpc('claim_student_referral', {
            p_referred_user_id: userId,
            p_referral_code: referredBy,
          });
          referralApplied = Boolean((refRes as Record<string, unknown> | null)?.applied);
        } catch (refErr) {
          console.warn('Referral claim skipped:', refErr);
        }
      }

      const studentToken = await signStudentToken({ uid: userId, code: studentCode });
      return json(
        {
          userId,
          studentCode,
          referralCode,
          referralApplied,
          studentToken,
          profile: sanitizeProfile(inserted),
        },
        201,
        corsHeaders
      );
    }

    if (path.endsWith('/login')) {
      const body = await req.json();
      const rawIdentifier = String(body.identifier || body.code || '').trim();
      const pin = String(body.pin || '').trim();
      const browserSessionId = body.sessionId ? String(body.sessionId).trim().slice(0, 120) : null;

      if (!rawIdentifier || !/^\d{4,6}$/.test(pin)) {
        return json({ error: 'Enter a valid Student ID or phone number and 4–6 digit PIN.' }, 400, corsHeaders);
      }

      // 15-minute brute-force bucket using EAT daily counter keyed by bucket window
      const windowBucket = Math.floor(Date.now() / (15 * 60 * 1000));
      const ip = getClientIp(req);
      const { data: throttle } = await supabase.rpc('consume_ai_feature_quota', {
        p_identifier: `auth:${ip}:${windowBucket}`,
        p_feature: 'student_login_attempt',
        p_limit: 20,
        p_amount: 1,
      });
      const throttleRow = Array.isArray(throttle) ? throttle[0] : throttle;
      if (throttleRow && throttleRow.allowed === false) {
        return json({ error: 'Too many login attempts. Please wait 15 minutes and try again.' }, 429, corsHeaders);
      }

      const codeCandidates = studentCodeVariants(rawIdentifier);
      const phoneCandidates = normalizeKenyanPhoneVariants(rawIdentifier);

      let profile: Record<string, any> | null = null;

      if (codeCandidates.length > 0) {
        const { data } = await supabase
          .from('profiles')
          .select('*')
          .in('student_id', codeCandidates)
          .limit(1)
          .maybeSingle();
        profile = data;
      }

      if (!profile && phoneCandidates.length > 0) {
        const { data: byPhone } = await supabase
          .from('profiles')
          .select('*')
          .in('phone', phoneCandidates)
          .limit(5);
        if (byPhone?.length) {
          for (const candidate of byPhone) {
            const check = await verifyPin(pin, candidate.recovery_pin_hash, candidate.recovery_pin);
            if (check.matched) {
              profile = candidate;
              break;
            }
          }
        }
      }

      if (!profile) {
        return json({ error: 'Invalid Student ID / phone number or PIN.' }, 401, corsHeaders);
      }

      const pinCheck = await verifyPin(pin, profile.recovery_pin_hash, profile.recovery_pin);
      if (!pinCheck.matched) {
        return json({ error: 'Invalid Student ID / phone number or PIN.' }, 401, corsHeaders);
      }

      const updates: Record<string, unknown> = {};
      if (pinCheck.needsUpgrade) {
        updates.recovery_pin_hash = await hashPin(pin);
        updates.recovery_pin = null;
      }
      if (browserSessionId) {
        const currentSessions = Array.isArray(profile.active_sessions) ? profile.active_sessions : [];
        updates.session_id = browserSessionId;
        updates.active_sessions = [...currentSessions.filter((s: string) => s !== browserSessionId), browserSessionId].slice(-2);
      }
      if (Object.keys(updates).length > 0) {
        await supabase.from('profiles').update(updates).eq('id', profile.id);
      }

      const studentToken = await signStudentToken({
        uid: profile.id,
        code: profile.student_id,
      });

      return json(
        {
          userId: profile.id,
          studentCode: profile.student_id,
          studentToken,
          profile: sanitizeProfile(profile),
        },
        200,
        corsHeaders
      );
    }

    if (path.endsWith('/verify')) {
      const headerToken = req.headers.get('x-student-token') || '';
      const body = await req.json().catch(() => ({}));
      const rawToken = headerToken || String(body?.studentToken || '');
      const payload = await verifyStudentToken(rawToken);
      if (!payload) {
        return json({ error: 'Invalid or expired student session.' }, 401, corsHeaders);
      }

      const { data: profile, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', payload.uid)
        .maybeSingle();

      if (error || !profile) {
        return json({ error: 'Student profile not found.' }, 401, corsHeaders);
      }

      return json(
        {
          userId: profile.id,
          studentCode: profile.student_id,
          studentToken: rawToken,
          profile: sanitizeProfile(profile),
        },
        200,
        corsHeaders
      );
    }

    return json({ error: 'Not found' }, 404, corsHeaders);
  } catch (err) {
    console.error('student-auth error:', err);
    return json({ error: err instanceof Error ? err.message : 'Internal server error' }, 500, corsHeaders);
  }
});
