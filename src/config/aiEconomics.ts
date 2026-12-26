/**
 * Margin-safe AI & voice fair-use limits kept in sync with Edge Functions:
 * - supabase/functions/gemini-proxy/index.ts
 * - supabase/functions/elevenlabs-proxy/index.ts
 * - supabase/functions/whatsapp-homework-bot/index.ts
 */

export const ELEVENLABS_USD_PER_1000_CHARS = 0.3;
export const KES_PER_USD = 130;

export const estimateElevenLabsKes = (chars: number): number =>
  Number((((chars / 1000) * ELEVENLABS_USD_PER_1000_CHARS) * KES_PER_USD).toFixed(2));

export const AI_FAIR_USE_LIMITS = {
  GUEST: {
    ai_generation: 8,
    exam_guru: 3,
    exam_marking: 1,
    quiz_generation: 3,
    practice_generation: 3,
    notes_generation: 3,
    notebook_generation: 3,
    listen_and_learn: 3,
    talk_and_learn: 2,
    grounded_library_help: 3,
    deep_document_analysis: 0,
    teacher_ai: 2,
  },
  FREE: {
    ai_generation: 20,
    exam_guru: 8,
    exam_marking: 3,
    quiz_generation: 8,
    practice_generation: 8,
    notes_generation: 8,
    notebook_generation: 8,
    listen_and_learn: 6,
    talk_and_learn: 3,
    grounded_library_help: 6,
    deep_document_analysis: 1,
    teacher_ai: 8,
  },
  DAILY: {
    ai_generation: 60,
    exam_guru: 25,
    exam_marking: 8,
    quiz_generation: 25,
    practice_generation: 25,
    notes_generation: 25,
    notebook_generation: 25,
    listen_and_learn: 20,
    talk_and_learn: 6,
    grounded_library_help: 20,
    deep_document_analysis: 3,
    teacher_ai: 25,
  },
  WEEKLY: {
    ai_generation: 120,
    exam_guru: 50,
    exam_marking: 15,
    quiz_generation: 50,
    practice_generation: 50,
    notes_generation: 50,
    notebook_generation: 50,
    listen_and_learn: 40,
    talk_and_learn: 12,
    grounded_library_help: 40,
    deep_document_analysis: 8,
    teacher_ai: 50,
  },
  MONTHLY: {
    ai_generation: 200,
    exam_guru: 80,
    exam_marking: 25,
    quiz_generation: 80,
    practice_generation: 80,
    notes_generation: 80,
    notebook_generation: 80,
    listen_and_learn: 60,
    talk_and_learn: 20,
    grounded_library_help: 60,
    deep_document_analysis: 15,
    teacher_ai: 100,
  },
} as const;

export const ELEVENLABS_SAFE_CHAR_LIMITS = {
  // FREE uses browser speechSynthesis (KES 0) by default or purchased learning credits.
  FREE: {
    listen_and_learn_voice: 0,
    listen_and_learn_podcast: 0,
    conversational_voice: 0,
  },
  // DAILY (KES 20 pass): total worst-case ~300 chars keeps TTS cost safely under KES 20.
  DAILY: {
    listen_and_learn_voice: 250,
    listen_and_learn_podcast: 0,
    conversational_voice: 150,
  },
  WEEKLY: {
    listen_and_learn_voice: 1200,
    listen_and_learn_podcast: 600,
    conversational_voice: 600,
  },
  MONTHLY: {
    listen_and_learn_voice: 3000,
    listen_and_learn_podcast: 1500,
    conversational_voice: 1500,
  },
} as const;

export const WHATSAPP_DAILY_LIMITS = {
  FREE: 4,
  PAID: 40,
} as const;
