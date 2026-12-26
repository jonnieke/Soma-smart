import { TeacherMaterial } from '../features/teacher/TeacherMaterialUploadView';
import { callGeminiProxy, convertNotes } from './geminiService';
import { academicLanguageForSubject, academicLanguageInstruction } from './academicLanguagePolicy';

export interface DocumentChatMessage {
  id: string;
  sender: 'user' | 'akili';
  text: string;
  timestamp: string;
  suggestedFollowUps?: string[];
  referenceSnippet?: string;
}

const sourceCache = new Map<string, Promise<Awaited<ReturnType<typeof convertNotes>>>>();

const getGroundedSource = (material: TeacherMaterial) => {
  if (!material.fileData || !material.fileType) {
    throw new Error('This material has no readable source file. Upload it again before asking Akili.');
  }
  const cacheKey = `${material.id}:${material.fileSize}:${material.uploadedAt}`;
  let pending = sourceCache.get(cacheKey);
  if (!pending) {
    pending = convertNotes(
      material.fileData,
      material.fileType,
      material.subject,
      material.grade,
      academicLanguageForSubject(material.subject)
    );
    sourceCache.set(cacheKey, pending);
  }
  return pending;
};

export const documentChatService = {
  getInitialState(material: TeacherMaterial): { greeting: DocumentChatMessage; suggestedPrompts: string[] } {
    return {
      greeting: {
        id: `msg_init_${Date.now()}`,
        sender: 'akili',
        text: `I’m Akili. I’ll read “${material.title}” when you ask a question and answer only from content I can verify in that source.`,
        timestamp: new Date().toISOString(),
        suggestedFollowUps: [
          'Summarize the verified key points.',
          'Explain the main idea in simple terms.',
          'Create three source-based revision questions.',
        ],
      },
      suggestedPrompts: [
        'Summarize the verified key points',
        'Which definitions appear in the source?',
        'Create three source-based revision questions',
      ],
    };
  },

  async askAkiliOnDocument(material: TeacherMaterial, query: string): Promise<DocumentChatMessage> {
    const notes = await getGroundedSource(material);
    const systemInstruction = {
      parts: [{
        text: `You are Akili, a concise source-grounded Kenyan revision tutor.
${academicLanguageInstruction(material.subject)}
Answer ONLY from the supplied verified source notes. If the answer is not supported, say that it is not in the uploaded source. Never invent KICD/KNEC claims, formulas, examiner reports, or quotations. Use at most 120 words unless the learner explicitly asks for more.`
      }]
    };
    const result = await callGeminiProxy(
      'gemini-2.0-flash',
      [{ role: 'user', parts: [{ text: `SOURCE TITLE: ${material.title}\nSUBJECT: ${material.subject}\nVERIFIED SOURCE NOTES:\n${notes.simplifiedNotes.slice(0, 7000)}\n\nQUESTION: ${query}` }] }],
      { maxOutputTokens: 260, temperature: 0.1 },
      systemInstruction
    );
    const answer = result.response.text().trim();
    if (!answer) throw new Error('Akili could not produce a grounded answer from this source.');

    return {
      id: `msg_${Date.now()}`,
      sender: 'akili',
      text: answer,
      timestamp: new Date().toISOString(),
      suggestedFollowUps: ['Show the source points behind that answer.', 'Give me one quick check question.'],
      referenceSnippet: notes.sourceGrounding?.evidence.slice(0, 2).join(' · ') || `Verified source: ${material.title}`,
    };
  },
};
