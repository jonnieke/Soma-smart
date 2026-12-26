import { TeacherMaterial } from '../features/teacher/TeacherMaterialUploadView';
import { convertNotes, generateQuickQuiz } from './geminiService';
import { academicLanguageForSubject } from './academicLanguagePolicy';

export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  topic: string;
  difficulty: 'Foundation' | 'Intermediate' | 'KCSE Master';
  marks: number;
}

export interface MaterialQuiz {
  materialId: string;
  title: string;
  subject: string;
  grade: string;
  questions: QuizQuestion[];
  generatedAt: string;
  totalMarks: number;
}

export interface Flashcard {
  id: string;
  front: string;
  back: string;
  category: string;
  masteryLevel?: 'learning' | 'reviewing' | 'mastered';
}

export interface MaterialFlashcardDeck {
  materialId: string;
  title: string;
  subject: string;
  grade: string;
  cards: Flashcard[];
  generatedAt: string;
}

const readGroundedNotes = (material: TeacherMaterial) => {
  if (!material.fileData || !material.fileType) {
    throw new Error('This material has no readable source file. Upload it again before using AI study tools.');
  }
  return convertNotes(
    material.fileData,
    material.fileType,
    material.subject,
    material.grade,
    academicLanguageForSubject(material.subject)
  );
};

const extractGroundedCards = (content: string, material: TeacherMaterial): Flashcard[] => {
  const candidates = content
    .split(/\n+/)
    .map(line => line.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').replace(/^#{1,6}\s*/, '').trim())
    .filter(line => line.length >= 30 && line.length <= 320)
    .slice(0, 8);

  if (candidates.length < 3) {
    throw new Error('The source did not contain enough distinct readable points for reliable flashcards.');
  }

  return candidates.map((point, index) => {
    const separator = point.match(/^(.{3,80}?)(?:\s*[:–—-]\s+)(.+)$/);
    return {
      id: `fc_${material.id}_${index + 1}`,
      front: separator?.[1] || `Explain source point ${index + 1}`,
      back: separator?.[2] || point,
      category: material.subject || 'Source notes',
      masteryLevel: 'learning' as const,
    };
  });
};

export const materialAIGeneratorService = {
  async generateQuiz(material: TeacherMaterial): Promise<MaterialQuiz> {
    const notes = await readGroundedNotes(material);
    const generated = await generateQuickQuiz(
      notes.simplifiedNotes,
      material.subject,
      academicLanguageForSubject(material.subject)
    );

    const questions: QuizQuestion[] = generated.questions.map((question, index) => {
      const options = question.options || [];
      const answerIndex = typeof question.correctAnswer === 'number'
        ? question.correctAnswer
        : Math.max(0, options.findIndex(option => option.trim() === String(question.correctAnswer).trim()));
      return {
        id: String(question.id || index + 1),
        question: question.question,
        options,
        correctIndex: answerIndex,
        explanation: question.explanation,
        topic: notes.topic,
        difficulty: 'Foundation',
        marks: 1,
      };
    });

    if (questions.length === 0 || questions.some(question => question.options.length < 2)) {
      throw new Error('A reliable quiz could not be produced from this source.');
    }

    return {
      materialId: material.id,
      title: material.title,
      subject: material.subject || 'General',
      grade: material.grade || 'Secondary',
      questions,
      generatedAt: new Date().toISOString(),
      totalMarks: questions.length,
    };
  },

  async generateFlashcards(material: TeacherMaterial): Promise<MaterialFlashcardDeck> {
    const notes = await readGroundedNotes(material);
    return {
      materialId: material.id,
      title: material.title,
      subject: material.subject || 'General',
      grade: material.grade || 'Secondary',
      cards: extractGroundedCards(notes.simplifiedNotes, material),
      generatedAt: new Date().toISOString(),
    };
  },
};
