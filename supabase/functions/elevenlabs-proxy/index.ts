// Supabase Edge Function: Proxies ElevenLabs AI calls so the API key stays server-side.

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { verifyStudentToken } from '../_shared/studentSession.ts';

const BASE_CORS_HEADERS = {
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-student-code, x-student-token',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
};

const PREVIEW_ORIGINS = new Set(
    String(Deno.env.get('ALLOWED_PREVIEW_ORIGINS') || '')
        .split(',')
        .map(origin => origin.trim())
        .filter(Boolean)
);

const isAllowedOrigin = (origin: string | null) => {
    if (!origin) return true;
    if (origin === 'https://somaai.co.ke' || origin === 'https://www.somaai.co.ke') return true;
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

const DISABLE_AUDIO_GENERATION = String(Deno.env.get('DISABLE_AUDIO_GENERATION') || '').toLowerCase() === 'true';
const KES_PER_USD = 130;
const ELEVENLABS_USD_PER_1000_CHARS = 0.30;

// Margin-safe daily character caps ($0.30/1k chars * 130 KES/USD = KES 39 / 1k chars).
// FREE defaults to 0 so clients use free browser speechSynthesis unless spending learning credits.
// DAILY (KES 20 pass) worst case = 400 chars (~KES 15.60), strictly below pass price.
const VOICE_LIMITS: Record<string, Record<string, number>> = {
    FREE: { listen_and_learn_voice: 0, listen_and_learn_podcast: 0, conversational_voice: 0 },
    DAILY: { listen_and_learn_voice: 250, listen_and_learn_podcast: 0, conversational_voice: 150 },
    WEEKLY: { listen_and_learn_voice: 1200, listen_and_learn_podcast: 600, conversational_voice: 600 },
    MONTHLY: { listen_and_learn_voice: 3000, listen_and_learn_podcast: 1500, conversational_voice: 1500 },
    TERMLY: { listen_and_learn_voice: 3000, listen_and_learn_podcast: 1500, conversational_voice: 1500 },
    ANNUAL: { listen_and_learn_voice: 3000, listen_and_learn_podcast: 1500, conversational_voice: 1500 },
    PRO: { listen_and_learn_voice: 3000, listen_and_learn_podcast: 1500, conversational_voice: 1500 },
};

const getClientIp = (req: Request) => (
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    req.headers.get('cf-connecting-ip') ||
    req.headers.get('x-real-ip') ||
    'unknown'
);

const studentCodeVariants = (raw?: string | null): string[] => {
    const cleaned = String(raw || '').trim().toUpperCase().replace(/\s+/g, '');
    if (!cleaned) return [];
    const digits = cleaned.match(/\d+/)?.[0];
    const variants = new Set<string>([cleaned]);
    if (digits) {
        variants.add(`SOMA-${digits}`);
        variants.add(`SOM-${digits}`);
        variants.add(`SOMA${digits}`);
        variants.add(`SOM${digits}`);
    }
    return Array.from(variants);
};

const effectivePlanForProfile = (profile: any) => {
    const tier = String(profile?.subscription_tier || profile?.subscription_status || 'FREE').toUpperCase();
    if (!tier || tier === 'TRIAL') return 'FREE';
    if (tier !== 'FREE') {
        const expiry = profile?.subscription_expiry || profile?.expiry;
        if (!expiry || new Date(expiry).getTime() > Date.now()) return tier;
    }
    return 'FREE';
};

const getSupabaseAdmin = () => {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    if (!supabaseUrl || !serviceRoleKey) throw new Error('Supabase service credentials are not configured');
    return createClient(supabaseUrl, serviceRoleKey);
};

const resolveRequester = async (req: Request, supabase: any) => {
    const authHeader = req.headers.get('Authorization') || '';
    const rawToken = authHeader.replace(/^Bearer\s+/i, '').trim();
    const token = (rawToken && rawToken !== 'undefined' && rawToken !== 'null') ? rawToken : '';

    if (token) {
        const { data: userData } = await supabase.auth.getUser(token);
        if (userData?.user?.id) {
            const { data: profile } = await supabase
                .from('profiles')
                .select('id, role, subscription_tier, subscription_status, subscription_expiry, expiry, student_id')
                .eq('id', userData.user.id)
                .maybeSingle();
            return {
                userId: userData.user.id,
                studentCode: profile?.student_id || null,
                plan: profile ? effectivePlanForProfile(profile) : 'FREE',
                identifier: `user:${userData.user.id}`,
            };
        }
    }

    // Signed HMAC student token (never trust raw unsigned x-student-code header).
    const studentToken = req.headers.get('x-student-token')?.trim() || '';
    if (studentToken) {
        const verified = await verifyStudentToken(studentToken);
        if (verified?.uid) {
            const { data: profile } = await supabase
                .from('profiles')
                .select('id, role, subscription_tier, subscription_status, subscription_expiry, expiry, student_id')
                .eq('id', verified.uid)
                .maybeSingle();
            if (profile) {
                return {
                    userId: profile.id,
                    studentCode: profile.student_id || verified.code,
                    plan: effectivePlanForProfile(profile),
                    identifier: `user:${profile.id}`,
                };
            }
        }
    }

    return { userId: null, studentCode: null, plan: 'FREE', identifier: `ip:${getClientIp(req)}` };
};

const featureFromPayload = (payload: any) => {
    const hinted = String(payload?.feature || '').trim();
    if (hinted && VOICE_LIMITS.FREE[hinted] !== undefined) return hinted;
    const text = String(payload?.text || '').toLowerCase();
    if (text.includes('host:') || text.includes('guest:')) return 'listen_and_learn_podcast';
    return 'listen_and_learn_voice';
};

const estimateElevenLabsCostKes = (characters: number) => {
    return Number((((characters / 1000) * ELEVENLABS_USD_PER_1000_CHARS) * KES_PER_USD).toFixed(4));
};

const enforceVoiceLimit = async (supabase: any, requester: any, feature: string, characters: number, corsHeaders: Record<string, string>) => {
    const plan = requester.plan || 'FREE';
    const limit = VOICE_LIMITS[plan]?.[feature] ?? VOICE_LIMITS.FREE[feature] ?? 0;
    const creditsNeeded = Math.max(1, Math.ceil(characters / 1000));

    if (limit <= 0 || characters > limit) {
        if (requester.userId) {
            const { data: creditResult, error: creditError } = await supabase.rpc('consume_learning_credits', {
                p_profile_id: requester.userId,
                p_credits: creditsNeeded
            });
            const creditRow = Array.isArray(creditResult) ? creditResult[0] : creditResult;
            if (!creditError && creditRow?.allowed) {
                requester.usedCredit = true;
                requester.creditsRemaining = creditRow.credits_remaining;
                return;
            }
        }
        throw new Response(JSON.stringify({ error: `${feature.replace(/_/g, ' ')} is not included in this plan`, feature, plan, limit }), {
            status: 429,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
    }

    // Atomic EAT-timezone daily character quota — fail closed if RPC fails.
    const { data: quotaRows, error: quotaError } = await supabase.rpc('consume_ai_feature_quota', {
        p_identifier: requester.identifier,
        p_feature: feature,
        p_limit: limit,
        p_amount: Math.max(1, characters),
    });

    if (quotaError) {
        throw new Response(JSON.stringify({
            error: 'Could not verify voice allowance. Please try device speech or retry shortly.',
            code: 'LIMIT_VERIFICATION_UNAVAILABLE',
        }), {
            status: 503,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
    }

    const quotaRow = Array.isArray(quotaRows) ? quotaRows[0] : quotaRows;
    if (!quotaRow?.allowed) {
        if (requester.userId) {
            const { data: creditResult, error: creditError } = await supabase.rpc('consume_learning_credits', {
                p_profile_id: requester.userId,
                p_credits: creditsNeeded
            });
            const creditRow = Array.isArray(creditResult) ? creditResult[0] : creditResult;
            if (!creditError && creditRow?.allowed) {
                requester.usedCredit = true;
                requester.creditsRemaining = creditRow.credits_remaining;
                return;
            }
        }
        throw new Response(JSON.stringify({
            error: `${feature.replace(/_/g, ' ')} daily limit reached`,
            feature,
            plan,
            limit,
            usageCount: quotaRow?.usage_count ?? limit,
            canBuyCredits: true
        }), {
            status: 429,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
    }
};

serve(async (req) => {
    const corsHeaders = corsHeadersFor(req);
    const origin = req.headers.get('Origin');
    if (!isAllowedOrigin(origin)) {
        return new Response(JSON.stringify({ error: 'Origin not allowed' }), {
            status: 403,
            headers: { ...BASE_CORS_HEADERS, 'Content-Type': 'application/json' },
        });
    }

    // Handle CORS preflight
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: corsHeaders });
    }

    try {
        if (DISABLE_AUDIO_GENERATION) {
            return new Response(JSON.stringify({ error: 'Generated audio is temporarily unavailable' }), {
                status: 503,
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            });
        }

        const ELEVEN_LABS_API_KEY = Deno.env.get('ELEVEN_LABS_API_KEY');
        if (!ELEVEN_LABS_API_KEY) {
            console.error("ELEVEN_LABS_API_KEY is missing from environment");
            return new Response(
                JSON.stringify({ error: 'Server configuration error' }),
                { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
            );
        }

        const supabase = getSupabaseAdmin();
        const requester = await resolveRequester(req, supabase);
        if (!requester.userId && !requester.studentCode) {
            return new Response(
                JSON.stringify({ error: 'Unauthorized: Missing learner session' }),
                { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 401 }
            );
        }

        // Parse request body
        const reqBody = await req.json();
        const { voiceId, feature: featureHint, ...elevenLabsPayload } = reqBody;
        if (featureHint) elevenLabsPayload.feature = featureHint;
        const feature = featureFromPayload(elevenLabsPayload);
        delete elevenLabsPayload.feature;
        const characters = String(elevenLabsPayload.text || '').length;

        if (!voiceId || !elevenLabsPayload.text) {
             return new Response(
                 JSON.stringify({ error: 'Bad Request: Missing voiceId or text' }),
                 { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
             );
        }

        try {
            await enforceVoiceLimit(supabase, requester, feature, characters, corsHeaders);
        } catch (limitError) {
            if (limitError instanceof Response) return limitError;
            throw limitError;
        }

        // Forward to ElevenLabs
        const elevenLabsUrl = `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`;
        const elevenLabsRes = await fetch(elevenLabsUrl, {
            method: 'POST',
            headers: {
                'xi-api-key': ELEVEN_LABS_API_KEY,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(elevenLabsPayload)
        });

        if (!elevenLabsRes.ok) {
            const errText = await elevenLabsRes.text();
            console.error('ElevenLabs API Error:', elevenLabsRes.status, errText);
            return new Response(
                JSON.stringify({ error: 'ElevenLabs API request failed', details: errText }),
                { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: elevenLabsRes.status }
            );
        }

        await supabase.from('usage_cost_events').insert({
            user_id: requester.userId,
            student_code: requester.studentCode,
            plan: requester.plan,
            provider: 'elevenlabs',
            model: elevenLabsPayload.model_id || 'eleven_multilingual_v2',
            feature,
            input_tokens: characters,
            output_tokens: 0,
            estimated_cost_kes: estimateElevenLabsCostKes(characters),
            metadata: {
                identifier: requester.identifier,
                voice_id: voiceId,
                edge_enforced: true,
                used_credit: Boolean(requester.usedCredit),
                credits_remaining: requester.creditsRemaining ?? null,
            }
        });

        // Stream binary data back directly
        return new Response(elevenLabsRes.body, {
            status: 200,
            headers: {
                ...corsHeaders,
                'Content-Type': elevenLabsRes.headers.get('Content-Type') || 'audio/mpeg'
            }
        });

    } catch (error: any) {
        console.error('Edge Function Error:', error);
        return new Response(
            JSON.stringify({ error: error.message || 'Internal server error' }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
        );
    }
});
