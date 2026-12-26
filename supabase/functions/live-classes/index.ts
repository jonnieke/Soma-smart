import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { verifyStudentToken } from '../_shared/studentSession.ts';

const PRODUCTION_ORIGINS = new Set(['https://somaai.co.ke', 'https://www.somaai.co.ke']);
const PREVIEW_ORIGINS = new Set(
  String(Deno.env.get('ALLOWED_PREVIEW_ORIGINS') || '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean)
);

const CROCKFORD_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

const isAllowedOrigin = (origin: string | null) =>
  !origin ||
  PRODUCTION_ORIGINS.has(origin) ||
  PREVIEW_ORIGINS.has(origin) ||
  /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);

const corsHeadersFor = (req: Request) => {
  const origin = req.headers.get('Origin');
  return {
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-student-token',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
    ...(origin && isAllowedOrigin(origin) ? { 'Access-Control-Allow-Origin': origin } : {}),
  };
};

const json = (body: unknown, status: number, headers: Record<string, string>) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...headers, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });

const serviceClient = () => {
  const url = Deno.env.get('SUPABASE_URL') || '';
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  if (!url || !key) throw new Error('Server database credentials are not configured');
  return createClient(url, key);
};

const cleanText = (value: unknown, maxLength: number) =>
  String(value || '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .trim()
    .slice(0, maxLength);

const generateAccessCode = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  let suffix = '';
  for (let i = 0; i < bytes.length; i++) {
    suffix += CROCKFORD_ALPHABET[bytes[i] % CROCKFORD_ALPHABET.length];
  }
  return `JOIN-${suffix}`;
};

const toBase64Url = (bytes: Uint8Array): string => {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

const signLiveKitJwt = async (params: {
  apiKey: string;
  apiSecret: string;
  identity: string;
  name: string;
  room: string;
  roomAdmin: boolean;
  canPublish: boolean;
  canPublishData: boolean;
  ttlSeconds?: number;
}): Promise<string> => {
  const encoder = new TextEncoder();
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: 'HS256', typ: 'JWT' };
  const payload = {
    iss: params.apiKey,
    sub: params.identity,
    name: params.name,
    nbf: now - 10,
    iat: now,
    exp: now + (params.ttlSeconds ?? 7200),
    video: {
      roomJoin: true,
      room: params.room,
      roomAdmin: params.roomAdmin,
      canPublish: params.canPublish,
      canSubscribe: true,
      canPublishData: params.canPublishData,
    },
  };

  const encodedHeader = toBase64Url(encoder.encode(JSON.stringify(header)));
  const encodedPayload = toBase64Url(encoder.encode(JSON.stringify(payload)));
  const signingInput = `${encodedHeader}.${encodedPayload}`;

  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(params.apiSecret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(signingInput));
  return `${signingInput}.${toBase64Url(new Uint8Array(sig))}`;
};

const getAuthenticatedUser = async (req: Request, supabase: ReturnType<typeof serviceClient>) => {
  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '').trim();
  if (!token) return null;
  const { data, error } = await supabase.auth.getUser(token);
  return error ? null : data.user;
};

const getCallerProfileId = async (
  req: Request,
  supabase: ReturnType<typeof serviceClient>
): Promise<{ userId: string | null; isSupabaseUser: boolean }> => {
  const user = await getAuthenticatedUser(req, supabase);
  if (user?.id) return { userId: user.id, isSupabaseUser: true };

  const studentToken = req.headers.get('x-student-token');
  const verified = await verifyStudentToken(studentToken);
  if (verified?.uid) return { userId: verified.uid, isSupabaseUser: false };

  return { userId: null, isSupabaseUser: false };
};

serve(async (req) => {
  const corsHeaders = corsHeadersFor(req);
  if (!isAllowedOrigin(req.headers.get('Origin'))) {
    return json({ error: 'Origin not allowed' }, 403, corsHeaders);
  }
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405, corsHeaders);

  try {
    const supabase = serviceClient();
    const path = new URL(req.url).pathname.toLowerCase();
    const body = await req.json().catch(() => ({}));

    if (path.endsWith('/create-enrollment')) {
      const programId = cleanText(body.programId, 36);
      const learnerName = cleanText(body.learnerName, 120);
      const learnerPhone = cleanText(body.learnerPhone, 24).replace(/[^+0-9]/g, '');
      const parentPhone = cleanText(body.parentPhone, 24).replace(/[^+0-9]/g, '');
      const preferredSlotNote = cleanText(body.preferredSlotNote, 200);
      const parentalConsentAccepted = body.parentalConsentAccepted === true;
      const acquisitionSource =
        String(body.acquisitionSource || '').toUpperCase() === 'MARKETPLACE'
          ? 'MARKETPLACE'
          : 'BYO_INVITE';

      if (!programId || !learnerName) {
        return json({ error: 'Program and learner name are required.' }, 400, corsHeaders);
      }
      if (!parentalConsentAccepted) {
        return json(
          { error: 'Parent or guardian consent is required under Kenya Data Protection Act Section 33.' },
          400,
          corsHeaders
        );
      }

      const { data: program, error: progError } = await supabase
        .from('live_programs')
        .select('*')
        .eq('id', programId)
        .eq('status', 'ACTIVE')
        .maybeSingle();

      if (progError || !program) {
        return json({ error: 'This live class is no longer open for enrollment.' }, 404, corsHeaders);
      }

      const { count: paidCount } = await supabase
        .from('live_class_enrollments')
        .select('id', { count: 'exact', head: true })
        .eq('program_id', programId)
        .eq('payment_status', 'PAID');

      if ((paidCount ?? 0) >= Number(program.max_students || 30)) {
        return json({ error: 'This class is currently full. Contact the teacher for the next cohort.' }, 409, corsHeaders);
      }

      const caller = await getCallerProfileId(req, supabase);
      const gross = Math.round(Number(program.price_kes) * 100) / 100;
      const feeRate =
        acquisitionSource === 'MARKETPLACE'
          ? Number(program.marketplace_commission_rate ?? 0.2)
          : Number(program.byo_commission_rate ?? 0.15);
      const platformFeeKes = Math.round(gross * feeRate * 100) / 100;
      const teacherNetKes = Math.round((gross - platformFeeKes) * 100) / 100;
      const accessCode = generateAccessCode();

      const { data: enrollment, error: insertError } = await supabase
        .from('live_class_enrollments')
        .insert({
          program_id: program.id,
          teacher_id: program.teacher_id,
          student_profile_id: caller.userId,
          learner_name: learnerName,
          learner_phone: learnerPhone || null,
          parent_phone: parentPhone || learnerPhone || null,
          parental_consent_accepted: true,
          acquisition_source: acquisitionSource,
          preferred_slot_note: preferredSlotNote || null,
          gross_amount_kes: gross,
          platform_fee_rate: feeRate,
          platform_fee_kes: platformFeeKes,
          teacher_net_kes: teacherNetKes,
          payment_status: 'PENDING',
          settlement_status: 'UNPAID',
          access_code: accessCode,
        })
        .select('id, access_code, gross_amount_kes, platform_fee_kes, teacher_net_kes, platform_fee_rate')
        .single();

      if (insertError) throw insertError;

      return json(
        {
          enrollmentId: enrollment.id,
          accessCode: enrollment.access_code,
          grossAmountKes: Number(enrollment.gross_amount_kes),
          platformFeeKes: Number(enrollment.platform_fee_kes),
          teacherNetKes: Number(enrollment.teacher_net_kes),
          platformFeeRate: Number(enrollment.platform_fee_rate),
        },
        200,
        corsHeaders
      );
    }

    if (path.endsWith('/join-token')) {
      const programId = cleanText(body.programId, 36);
      const enrollmentId = cleanText(body.enrollmentId, 36);
      const accessCode = cleanText(body.accessCode, 20).toUpperCase();
      const requestedRole = String(body.role || 'student').toLowerCase();
      const participantNameInput = cleanText(body.participantName, 80);

      if (!programId) return json({ error: 'programId is required.' }, 400, corsHeaders);

      const { data: program, error: progError } = await supabase
        .from('live_programs')
        .select('*')
        .eq('id', programId)
        .maybeSingle();

      if (progError || !program) return json({ error: 'Live class not found.' }, 404, corsHeaders);

      const caller = await getCallerProfileId(req, supabase);
      const isTeacher = Boolean(caller.userId && caller.userId === program.teacher_id);

      let enrollment: Record<string, unknown> | null = null;
      if (!isTeacher) {
        if (accessCode) {
          const { data } = await supabase
            .from('live_class_enrollments')
            .select('*')
            .eq('program_id', program.id)
            .eq('access_code', accessCode)
            .eq('payment_status', 'PAID')
            .maybeSingle();
          enrollment = data;
        } else if (enrollmentId && caller.userId) {
          const { data } = await supabase
            .from('live_class_enrollments')
            .select('*')
            .eq('id', enrollmentId)
            .eq('program_id', program.id)
            .eq('student_profile_id', caller.userId)
            .eq('payment_status', 'PAID')
            .maybeSingle();
          enrollment = data;
        } else if (caller.userId) {
          const { data } = await supabase
            .from('live_class_enrollments')
            .select('*')
            .eq('program_id', program.id)
            .eq('student_profile_id', caller.userId)
            .eq('payment_status', 'PAID')
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle();
          enrollment = data;
        }

        if (!enrollment) {
          return json(
            { error: 'Paid enrollment not found. Please pay tuition or enter your valid JOIN code.' },
            403,
            corsHeaders
          );
        }
      }

      const resolvedRole: 'teacher' | 'student' | 'parent_observer' = isTeacher
        ? 'teacher'
        : requestedRole === 'parent_observer'
        ? 'parent_observer'
        : 'student';

      if (resolvedRole === 'parent_observer' && !program.parent_observer_allowed) {
        return json({ error: 'Parent observer mode is disabled for this class.' }, 403, corsHeaders);
      }

      if (enrollment?.id) {
        const currentAttended = Number(enrollment.sessions_attended || 0);
        await supabase
          .from('live_class_enrollments')
          .update({
            sessions_attended: currentAttended + 1,
            last_joined_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          })
          .eq('id', String(enrollment.id));
      }

      const livekitUrl = (Deno.env.get('LIVEKIT_URL') || '').trim();
      const livekitKey = (Deno.env.get('LIVEKIT_API_KEY') || '').trim();
      const livekitSecret = (Deno.env.get('LIVEKIT_API_SECRET') || '').trim();

      if (program.room_provider === 'LIVEKIT' && livekitUrl && livekitKey && livekitSecret) {
        const identity = isTeacher
          ? `teacher-${program.teacher_id}`
          : resolvedRole === 'parent_observer'
          ? `parent-${String(enrollment?.id)}`
          : `learner-${String(enrollment?.id)}`;

        const displayName = isTeacher
          ? cleanText(participantNameInput || program.teacher_name || 'Teacher', 60)
          : resolvedRole === 'parent_observer'
          ? `Parent (${cleanText(enrollment?.learner_name || 'Learner', 30)})`
          : cleanText(participantNameInput || enrollment?.learner_name || 'Learner', 60);

        const token = await signLiveKitJwt({
          apiKey: livekitKey,
          apiSecret: livekitSecret,
          identity,
          name: displayName,
          room: program.livekit_room_name,
          roomAdmin: isTeacher,
          canPublish: isTeacher || resolvedRole === 'student',
          canPublishData: resolvedRole !== 'parent_observer',
        });

        return json(
          {
            mode: 'LIVEKIT',
            livekitUrl,
            token,
            roomName: program.livekit_room_name,
            musicAudioMode: Boolean(program.music_audio_mode),
            role: resolvedRole,
            programTitle: program.title,
            teacherName: program.teacher_name,
          },
          200,
          corsHeaders
        );
      }

      const { data: accessConfig } = await supabase
        .from('live_program_access_config')
        .select('external_meeting_url')
        .eq('program_id', program.id)
        .maybeSingle();

      const externalUrl = cleanText(accessConfig?.external_meeting_url, 500);
      if (externalUrl && /^https?:\/\//i.test(externalUrl)) {
        return json(
          {
            mode: 'EXTERNAL_FALLBACK',
            externalMeetingUrl: externalUrl,
            roomName: program.livekit_room_name,
            musicAudioMode: Boolean(program.music_audio_mode),
            role: resolvedRole,
            programTitle: program.title,
            teacherName: program.teacher_name,
          },
          200,
          corsHeaders
        );
      }

      return json(
        {
          mode: 'LIVEKIT_PENDING_SETUP',
          roomName: program.livekit_room_name,
          musicAudioMode: Boolean(program.music_audio_mode),
          role: resolvedRole,
          programTitle: program.title,
          teacherName: program.teacher_name,
          message:
            'LiveKit server credentials are not yet configured in Supabase secrets. Set LIVEKIT_URL, LIVEKIT_API_KEY, and LIVEKIT_API_SECRET from your Contabo VPS, or add a backup meeting link in Teacher Live Studio.',
        },
        200,
        corsHeaders
      );
    }

    if (path.endsWith('/release-escrow')) {
      const user = await getAuthenticatedUser(req, supabase);
      if (!user?.id) return json({ error: 'Authentication required.' }, 401, corsHeaders);

      const enrollmentId = cleanText(body.enrollmentId, 36);
      if (!enrollmentId) return json({ error: 'enrollmentId is required.' }, 400, corsHeaders);

      const { data, error } = await supabase.rpc('release_live_enrollment_to_wallet', {
        p_enrollment_id: enrollmentId,
        p_actor_id: user.id,
      });

      if (error) return json({ error: error.message }, 400, corsHeaders);
      return json(data || { success: true }, 200, corsHeaders);
    }

    if (path.endsWith('/rate')) {
      const enrollmentId = cleanText(body.enrollmentId, 36);
      const accessCode = cleanText(body.accessCode, 20).toUpperCase();
      const rating = Math.round(Number(body.rating));
      const review = cleanText(body.review, 500);

      if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
        return json({ error: 'Rating must be between 1 and 5.' }, 400, corsHeaders);
      }

      const caller = await getCallerProfileId(req, supabase);
      let targetEnrollmentId = '';

      if (accessCode) {
        const { data } = await supabase
          .from('live_class_enrollments')
          .select('id')
          .eq('access_code', accessCode)
          .eq('payment_status', 'PAID')
          .maybeSingle();
        targetEnrollmentId = data?.id || '';
      } else if (enrollmentId && caller.userId) {
        const { data } = await supabase
          .from('live_class_enrollments')
          .select('id')
          .eq('id', enrollmentId)
          .eq('student_profile_id', caller.userId)
          .eq('payment_status', 'PAID')
          .maybeSingle();
        targetEnrollmentId = data?.id || '';
      }

      if (!targetEnrollmentId) {
        return json({ error: 'Verified paid enrollment not found.' }, 403, corsHeaders);
      }

      const { data, error } = await supabase.rpc('submit_live_class_rating', {
        p_enrollment_id: targetEnrollmentId,
        p_rating: rating,
        p_review: review || null,
      });

      if (error) return json({ error: error.message }, 400, corsHeaders);
      return json(data || { success: true }, 200, corsHeaders);
    }

    if (path.endsWith('/lookup-enrollment')) {
      const programId = cleanText(body.programId, 36);
      const accessCode = cleanText(body.accessCode, 20).toUpperCase();
      const paymentReference = cleanText(body.paymentReference, 100);

      if (!accessCode && !paymentReference) {
        return json({ error: 'accessCode or paymentReference is required.' }, 400, corsHeaders);
      }

      let query = supabase
        .from('live_class_enrollments')
        .select('id, learner_name, payment_status, settlement_status, access_code, student_rating, student_review, sessions_attended');

      if (programId) query = query.eq('program_id', programId);
      if (accessCode) query = query.eq('access_code', accessCode);
      else query = query.eq('payment_reference', paymentReference);

      const { data, error } = await query.maybeSingle();
      if (error) throw error;
      if (!data) return json({ enrollment: null }, 200, corsHeaders);

      return json(
        {
          enrollment: {
            enrollmentId: data.id,
            learnerName: data.learner_name,
            paymentStatus: data.payment_status,
            settlementStatus: data.settlement_status,
            accessCode: data.access_code,
            studentRating: data.student_rating,
            studentReview: data.student_review,
            sessionsAttended: data.sessions_attended,
          },
        },
        200,
        corsHeaders
      );
    }

    return json({ error: 'Not found' }, 404, corsHeaders);
  } catch (error) {
    console.error('live-classes error:', error);
    return json(
      { error: error instanceof Error ? error.message : 'Live class request failed' },
      500,
      corsHeaders
    );
  }
});
