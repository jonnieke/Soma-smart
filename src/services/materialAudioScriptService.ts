import { TeacherMaterial, teacherMaterialService } from '../features/teacher/TeacherMaterialUploadView';
import { callGeminiProxy, convertNotes } from './geminiService';
import { supabase } from '../lib/supabase';

const AUDIO_CACHE_KEY = 'soma_material_audio_scripts_v1';

type AudioScriptCache = Record<string, { EN?: string; SW?: string }>;

const readCache = (): AudioScriptCache => {
  try {
    const raw = localStorage.getItem(AUDIO_CACHE_KEY);
    return raw ? (JSON.parse(raw) as AudioScriptCache) : {};
  } catch {
    return {};
  }
};

const writeCache = (cache: AudioScriptCache) => {
  try {
    localStorage.setItem(AUDIO_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // ignore storage quota
  }
};

export const materialAudioScriptService = {
  getCachedScript(material: TeacherMaterial, language: 'EN' | 'SW'): string | null {
    const fromMaterial = language === 'EN' ? material.audioScriptEn : material.audioScriptSw;
    if (fromMaterial && fromMaterial.trim()) return fromMaterial.trim();

    const cache = readCache();
    const hit = cache[material.id]?.[language];
    return hit && hit.trim() ? hit.trim() : null;
  },

  cacheScript(materialId: string, language: 'EN' | 'SW', script: string): void {
    const cache = readCache();
    cache[materialId] = { ...(cache[materialId] || {}), [language]: script.trim() };
    writeCache(cache);
  },

  async generateGroundedAudioScript(
    material: TeacherMaterial,
    language: 'EN' | 'SW'
  ): Promise<{ script: string; cached: boolean }> {
    const existing = this.getCachedScript(material, language);
    if (existing) {
      return { script: existing, cached: true };
    }

    const source = await teacherMaterialService.resolveFileBase64(material);
    const notes = await convertNotes(
      source.base64,
      source.mimeType,
      material.subject,
      material.grade,
      language
    );

    const languageInstruction =
      language === 'SW'
        ? 'Write in natural, clear Kenyan Kiswahili suitable for spoken narration.'
        : 'Write in natural, clear British/Kenyan English suitable for spoken narration.';

    const systemInstruction = {
      parts: [
        {
          text: `You are Darasa AI Audio Tutor. Turn verified study notes into a warm, spoken 2-minute revision lesson (200 to 320 words).
${languageInstruction}
Use ONLY facts present in the verified source notes. No markdown symbols, no bullet characters, no headings, no emojis — write flowing paragraphs meant to be read aloud smoothly. Do not invent facts, formulas, or exam claims.`,
        },
      ],
    };

    const result = await callGeminiProxy(
      'gemini-2.0-flash',
      [
        {
          role: 'user',
          parts: [
            {
              text: `LESSON TITLE: ${material.title}\nSUBJECT: ${material.subject} (${material.grade})\nVERIFIED SOURCE NOTES:\n${notes.simplifiedNotes.slice(0, 6000)}`,
            },
          ],
        },
      ],
      { maxOutputTokens: 520, temperature: 0.25 },
      systemInstruction
    );

    const script = result.response.text().trim();
    if (!script) {
      throw new Error('Could not generate a grounded audio lesson script from this source.');
    }

    this.cacheScript(material.id, language, script);

    void (async () => {
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        if (!sessionData?.session?.user?.id) return;
        const patch =
          language === 'EN'
            ? { audio_script_en: script, updated_at: new Date().toISOString() }
            : { audio_script_sw: script, updated_at: new Date().toISOString() };
        await supabase.from('teacher_materials').update(patch).eq('id', material.id);
      } catch {
        // Cache remains local offline
      }
    })();

    return { script, cached: false };
  },
};
