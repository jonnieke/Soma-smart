// Hardened Multimodal WhatsApp Homework Bot (Meta Cloud API v21.0)
// - Requires WHATSAPP_VERIFY_TOKEN env var (no hardcoded fallback)
// - Verifies Meta X-Hub-Signature-256 HMAC when WHATSAPP_APP_SECRET is set
// - Supports text AND homework photos (image messages downloaded via Graph API)
// - Enforces atomic EAT daily quota (4 free/day, 40 paid/day) with Pesapal KES 20 unlock link
// - Uses shared Postgres answer cache for repeated text questions
// - Only writes study_notes when a matched UUID profile exists
// - Responds naturally in English or Kiswahili matching the learner's message

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { encode as encodeBase64 } from 'https://deno.land/std@0.168.0/encoding/base64.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { normalizeKenyanPhoneVariants, sha256CacheKey } from '../_shared/studentSession.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-hub-signature-256',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });

const DEFAULT_GEMINI_MODEL = Deno.env.get('DEFAULT_GEMINI_MODEL') || 'gemini-2.5-flash';
const FREE_DAILY_LIMIT = Number(Deno.env.get('WHATSAPP_FREE_DAILY_LIMIT') || '4');
const PAID_DAILY_LIMIT = Number(Deno.env.get('WHATSAPP_PAID_DAILY_LIMIT') || '40');
const MAX_MEDIA_BYTES = 6 * 1024 * 1024;
const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const META_GRAPH_VERSION = 'v21.0';

const normalizePhone = (phone?: string | null) => {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('254')) return digits;
  if (digits.startsWith('0')) return `254${digits.slice(1)}`;
  if (digits.length === 9) return `254${digits}`;
  return digits;
};

const compactText = (value: string) =>
  value
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

const constantTimeEqual = (a: string, b: string) => {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
};

const verifyMetaSignature = async (rawBody: string, headerSig: string | null, appSecret?: string) => {
  if (!appSecret) return true;
  if (!headerSig || !headerSig.startsWith('sha256=')) return false;

  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(appSecret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const mac = await crypto.subtle.sign('HMAC', key, encoder.encode(rawBody));
  const hex = Array.from(new Uint8Array(mac))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return constantTimeEqual(`sha256=${hex}`, headerSig.trim().toLowerCase());
};

const fetchMetaImage = async (mediaId: string): Promise<{ bytes: Uint8Array; mimeType: string } | null> => {
  const token = Deno.env.get('WHATSAPP_API_TOKEN');
  if (!token || !mediaId) return null;

  const metaRes = await fetch(`https://graph.facebook.com/${META_GRAPH_VERSION}/${encodeURIComponent(mediaId)}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(10_000),
  });
  if (!metaRes.ok) return null;
  const metaJson = await metaRes.json();
  const downloadUrl = String(metaJson?.url || '');
  const mimeType = String(metaJson?.mime_type || 'image/jpeg').split(';')[0].trim().toLowerCase();
  if (!downloadUrl || !ALLOWED_IMAGE_MIMES.has(mimeType)) return null;

  const fileRes = await fetch(downloadUrl, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(15_000),
  });
  if (!fileRes.ok) return null;
  const contentLength = Number(fileRes.headers.get('content-length') || '0');
  if (contentLength > MAX_MEDIA_BYTES) return null;

  const bytes = new Uint8Array(await fileRes.arrayBuffer());
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_MEDIA_BYTES) return null;
  return { bytes, mimeType };
};

const isActivePaidProfile = (profile: Record<string, any> | null) => {
  if (!profile) return false;
  const tier = String(profile.subscription_tier || profile.subscription_status || 'FREE').toUpperCase();
  if (!tier || tier === 'FREE' || tier === 'TRIAL') return false;
  const expiry = profile.subscription_expiry || profile.expiry;
  if (!expiry) return true;
  return new Date(expiry).getTime() > Date.now();
};

const buildPrompt = (question: string, hasImage: boolean) => `You are Akili, the friendly AI study companion for Kenyan CBC, KPSEA, KJSEA, Grade 10 CBE, and KCSE learners.
Reply in the same language the learner used (English or Kiswahili).
Provide a clear, learner-friendly solution in short bullet points for the following ${hasImage ? 'homework photo and question' : 'homework question'}.
Rules:
1. Lead with the direct answer or step-by-step working first.
2. Include short, clear Key Points.
3. Include 1 practical Kenyan real-world example where helpful.
4. Include 1 KNEC / CBE Exam Tip.
5. End with a 1-sentence quick check question to test understanding.
6. Do NOT use markdown bold (**) or headers (#). Use plain text and bullet dots (•).

Question: ${question || 'Solve and explain the attached homework photo step by step.'}`;

const generateSomaAiSolution = async (params: {
  question: string;
  image?: { bytes: Uint8Array; mimeType: string } | null;
}) => {
  const apiKey = Deno.env.get('GEMINI_API_KEY');
  if (!apiKey) {
    return 'Karibu Soma AI! Visit https://www.somaai.co.ke/learner for instant CBC & KCSE homework help.';
  }

  const parts: Array<Record<string, unknown>> = [
    { text: buildPrompt(params.question, Boolean(params.image)) },
  ];
  if (params.image) {
    parts.push({
      inlineData: {
        mimeType: params.image.mimeType,
        data: encodeBase64(params.image.bytes),
      },
    });
  }

  const resp = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${DEFAULT_GEMINI_MODEL}:generateContent?key=${apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts }],
        generationConfig: { maxOutputTokens: 900, temperature: 0.2 },
      }),
      signal: AbortSignal.timeout(25_000),
    }
  );

  const data = await resp.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!resp.ok || !text) {
    throw new Error(data?.error?.message || `Gemini request failed (${resp.status})`);
  }

  return compactText(
    String(text)
      .replace(/\*\*(.*?)\*\*/g, '$1')
      .replace(/^[*-]\s/gm, '• ')
      .replace(/^#{1,6}\s*/gm, '')
      .replace(/\*(.*?)\*/g, '$1')
      .replace(/\*/g, '')
  );
};

const sendWhatsAppMessage = async (toPhone: string, text: string) => {
  const token = Deno.env.get('WHATSAPP_API_TOKEN');
  const phoneNumberId = Deno.env.get('WHATSAPP_PHONE_NUMBER_ID');

  if (!token || !phoneNumberId || !toPhone) {
    console.log(`[DRY-RUN WHATSAPP SEND] To: ${toPhone} | Len: ${text.length}`);
    return { success: true, dryRun: true };
  }

  const response = await fetch(
    `https://graph.facebook.com/${META_GRAPH_VERSION}/${phoneNumberId}/messages`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: toPhone,
        type: 'text',
        text: { preview_url: true, body: text },
      }),
    }
  );

  return { success: response.ok, status: response.status };
};

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  const url = new URL(req.url);

  // Meta Webhook Verification Handshake (GET) — fails closed if secret unset
  if (req.method === 'GET') {
    const mode = url.searchParams.get('hub.mode');
    const token = url.searchParams.get('hub.verify_token');
    const challenge = url.searchParams.get('hub.challenge');
    const expectedToken = Deno.env.get('WHATSAPP_VERIFY_TOKEN');

    if (!expectedToken) {
      return new Response('WHATSAPP_VERIFY_TOKEN not configured', { status: 500 });
    }
    if (mode === 'subscribe' && token && constantTimeEqual(token, expectedToken)) {
      return new Response(challenge || '', { status: 200 });
    }
    return new Response('Verification token mismatch', { status: 403 });
  }

  try {
    const rawBody = await req.text();
    const appSecret = Deno.env.get('WHATSAPP_APP_SECRET');
    const sigValid = await verifyMetaSignature(
      rawBody,
      req.headers.get('x-hub-signature-256'),
      appSecret
    );
    if (!sigValid) {
      return json({ error: 'Invalid webhook signature' }, 401);
    }

    const body = JSON.parse(rawBody || '{}');
    const entry = body?.entry?.[0];
    const change = entry?.changes?.[0]?.value;
    const message = change?.messages?.[0];
    const fromRaw = message?.from || body?.from;
    const from = normalizePhone(fromRaw);
    const msgType = String(message?.type || body?.type || 'text');

    let incomingText = String(
      message?.text?.body || message?.image?.caption || message?.caption || body?.text || body?.message || ''
    ).trim();
    const imageMediaId = msgType === 'image' ? String(message?.image?.id || '') : '';

    if (!from || (!incomingText && !imageMediaId)) {
      return json({ received: true, ignored: 'No phone, text, or image provided' });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    const supabase = supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;

    // Look up learner/parent profile by Kenyan phone number for paid access detection & note syncing
    let matchedProfile: Record<string, any> | null = null;
    if (supabase) {
      const variants = normalizeKenyanPhoneVariants(from);
      if (variants.length > 0) {
        const { data: byPhone } = await supabase
          .from('profiles')
          .select('id, subscription_tier, subscription_status, subscription_expiry, expiry, grade')
          .in('phone', variants)
          .limit(1)
          .maybeSingle();
        matchedProfile = byPhone || null;

        if (!matchedProfile) {
          const { data: byParent } = await supabase
            .from('profiles')
            .select('id, subscription_tier, subscription_status, subscription_expiry, expiry, grade')
            .in('parent_phone', variants)
            .limit(1)
            .maybeSingle();
          matchedProfile = byParent || null;
        }
      }
    }

    const isPaid = isActivePaidProfile(matchedProfile);
    const dailyLimit = isPaid ? PAID_DAILY_LIMIT : FREE_DAILY_LIMIT;

    // Atomic EAT-timezone daily quota check (fail closed on limit exceeded)
    if (supabase) {
      const { data: quotaRows, error: quotaErr } = await supabase.rpc('consume_ai_feature_quota', {
        p_identifier: `wa:${from}`,
        p_feature: 'whatsapp_homework',
        p_limit: dailyLimit,
        p_amount: 1,
      });
      if (!quotaErr) {
        const quotaRow = Array.isArray(quotaRows) ? quotaRows[0] : quotaRows;
        if (quotaRow && quotaRow.allowed === false) {
          const unlockUrl = `https://www.somaai.co.ke/pricing?source=whatsapp&phone=${encodeURIComponent(from)}`;
          const paywallMsg = [
            'You have used today’s free WhatsApp homework questions.',
            '',
            'Unlock 40 daily questions, full past papers & Ask Akili on web from KES 20/day via M-Pesa (Pesapal):',
            unlockUrl,
          ].join('\n');
          await sendWhatsAppMessage(from, paywallMsg);
          return json({ success: true, rateLimited: true, to: from });
        }
      }
    }

    let imagePayload: { bytes: Uint8Array; mimeType: string } | null = null;
    if (imageMediaId) {
      imagePayload = await fetchMetaImage(imageMediaId);
      if (!imagePayload && !incomingText) {
        await sendWhatsAppMessage(
          from,
          'Could not read that photo (please send a clear JPEG/PNG under 6 MB, or type your question).'
        );
        return json({ success: false, reason: 'media_fetch_failed' });
      }
    }

    let solution = '';
    let cacheHit = false;
    const textCacheKey =
      supabase && !imagePayload && incomingText.length <= 500
        ? await sha256CacheKey(`wa::${DEFAULT_GEMINI_MODEL}::${incomingText.toLowerCase()}`)
        : null;

    if (supabase && textCacheKey) {
      const { data: cached } = await supabase.rpc('get_ai_answer_cache', {
        p_cache_key: textCacheKey,
      });
      if (cached && typeof (cached as any).text === 'string') {
        solution = (cached as any).text;
        cacheHit = true;
      }
    }

    if (!solution) {
      try {
        solution = await generateSomaAiSolution({ question: incomingText, image: imagePayload });
        if (supabase && textCacheKey && solution) {
          void supabase.rpc('set_ai_answer_cache', {
            p_cache_key: textCacheKey,
            p_model: DEFAULT_GEMINI_MODEL,
            p_feature: 'whatsapp_homework',
            p_response_json: { text: solution },
            p_ttl_seconds: 86400,
          }).catch(() => undefined);
        }
      } catch (err) {
        console.error('Gemini call failed in WhatsApp bot:', err);
        solution = 'Akili is briefly busy. Please retry in a minute or open https://www.somaai.co.ke/learner';
      }
    }

    const headerLabel = incomingText
      ? `*Q:* ${incomingText.slice(0, 100)}${incomingText.length > 100 ? '...' : ''}`
      : '*Q:* Homework photo';

    const replyMessage = [
      'Soma AI Homework Bot',
      headerLabel,
      '',
      solution,
      '',
      'Save, listen & practise more: https://www.somaai.co.ke/learner',
    ].join('\n');

    await sendWhatsAppMessage(from, replyMessage);

    // Only persist to study_notes when a valid UUID profile matches (never pass phone string as owner_id)
    if (supabase && matchedProfile?.id && solution) {
      const { error: noteErr } = await supabase.from('study_notes').insert([
        {
          owner_id: matchedProfile.id,
          student_code: null,
          title: (incomingText || 'WhatsApp Homework Photo').slice(0, 80),
          content: solution,
          subject: 'General',
          grade: matchedProfile.grade || 'CBC/KCSE',
          topic: (incomingText || 'Homework Photo').slice(0, 80),
          source: 'ai_answer',
          mastery_status: 'new',
        },
      ]);
      if (noteErr) console.warn('study_notes insert skipped:', noteErr.message);
    }

    return json({
      success: true,
      to: from,
      mode: imagePayload ? 'image' : 'text',
      cacheHit,
      answerLength: solution.length,
    });
  } catch (err: any) {
    console.error('Error handling WhatsApp webhook:', err);
    return json({ error: err?.message || 'Internal server error' }, 500);
  }
});
