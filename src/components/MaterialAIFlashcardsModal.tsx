import React, { useState, useEffect } from 'react';
import {
  Sparkles, X, ChevronLeft, ChevronRight, RotateCw, CheckCircle2,
  Bookmark, Award, HelpCircle
} from 'lucide-react';
import { TeacherMaterial } from '../features/teacher/TeacherMaterialUploadView';
import { materialAIGeneratorService, MaterialFlashcardDeck, Flashcard } from '../services/materialAIGeneratorService';
import { teacherCompensationService } from '../services/teacherCompensationService';

interface MaterialAIFlashcardsModalProps {
  material: TeacherMaterial;
  onClose: () => void;
}

export const MaterialAIFlashcardsModal: React.FC<MaterialAIFlashcardsModalProps> = ({ material, onClose }) => {
  const [deck, setDeck] = useState<MaterialFlashcardDeck | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [masteredIds, setMasteredIds] = useState<Record<string, boolean>>({});
  const [generationError, setGenerationError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setGenerationError(null);
    void materialAIGeneratorService.generateFlashcards(material)
      .then(generated => { if (active) setDeck(generated); })
      .catch(error => { if (active) setGenerationError(error instanceof Error ? error.message : 'Flashcard generation failed.'); });

    // Track flashcard study session points for educator
    teacherCompensationService.recordUsageEvent(
      material.id,
      material.teacherId,
      'active_candidate',
      'FLASHCARD_SESSION'
    );
    return () => { active = false; };
  }, [material]);

  const handleNext = () => {
    if (!deck) return;
    setIsFlipped(false);
    setCurrentIndex(prev => (prev + 1) % deck.cards.length);
  };

  const handlePrev = () => {
    if (!deck) return;
    setIsFlipped(false);
    setCurrentIndex(prev => (prev - 1 + deck.cards.length) % deck.cards.length);
  };

  const toggleMastered = (cardId: string) => {
    setMasteredIds(prev => ({ ...prev, [cardId]: !prev[cardId] }));
  };

  if (!deck || deck.cards.length === 0) return (
    <div className="fixed inset-0 z-[100] bg-slate-950/80 flex items-center justify-center p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-3xl bg-white p-8 text-center shadow-2xl dark:bg-slate-900">
        <Sparkles className="mx-auto mb-4 h-8 w-8 animate-pulse text-indigo-600" />
        <p className="font-black text-slate-900 dark:text-white">{generationError || 'Reading the source and building grounded flashcards…'}</p>
        {generationError && <button onClick={onClose} className="mt-5 rounded-xl bg-slate-900 px-5 py-2 text-xs font-black text-white">Close</button>}
      </div>
    </div>
  );

  const currentCard = deck.cards[currentIndex];
  const total = deck.cards.length;
  const masteredCount = Object.values(masteredIds).filter(Boolean).length;

  return (
    <div className="fixed inset-0 z-[100] bg-slate-950/80 flex items-center justify-center p-4 backdrop-blur-sm overflow-hidden">
      <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl w-full max-w-xl flex flex-col border border-slate-200 dark:border-slate-800 animate-in fade-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-800/50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-indigo-600 flex items-center justify-center text-white shadow-md shadow-indigo-200 dark:shadow-none">
              <Bookmark className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-white">Smart Flashcards</h3>
              <p className="text-xs text-slate-500 truncate max-w-xs mt-0.5">
                {material.title} ({material.subject})
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-slate-600 dark:hover:text-white flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Card Body */}
        <div className="p-6 space-y-5">
          
          {/* Progress & Category */}
          <div className="flex items-center justify-between text-xs text-slate-500 font-bold">
            <span className="px-2.5 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300">
              {currentCard.category}
            </span>
            <div className="flex items-center gap-2">
              <span>Card {currentIndex + 1} of {total}</span>
              <span className="text-emerald-600 font-bold">({masteredCount} Mastered)</span>
            </div>
          </div>

          {/* Interactive Flip Card */}
          <div
            onClick={() => setIsFlipped(!isFlipped)}
            className="w-full h-64 rounded-3xl p-6 cursor-pointer border-2 transition-all transform hover:scale-[1.01] active:scale-[0.99] flex flex-col justify-between shadow-lg relative bg-gradient-to-br from-indigo-50/50 via-white to-purple-50/40 dark:from-slate-800 dark:via-slate-850 dark:to-slate-900 border-indigo-100 dark:border-slate-700"
          >
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-400">
              <span className="flex items-center gap-1 uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                <Sparkles className="w-3 h-3" />
                {isFlipped ? 'Answer / Explanation' : 'Prompt / Concept'}
              </span>
              <span className="flex items-center gap-1 text-slate-400">
                <RotateCw className="w-3 h-3" /> Click to flip
              </span>
            </div>

            <div className="my-auto text-center px-4">
              <p className="text-base sm:text-lg font-black text-slate-900 dark:text-white leading-snug">
                {isFlipped ? currentCard.back : currentCard.front}
              </p>
            </div>

            <div className="flex items-center justify-center">
              <span className="text-[11px] font-semibold text-slate-400">
                {isFlipped ? '✅ Click to flip back' : '💡 Tap card to reveal explanation'}
              </span>
            </div>
          </div>

          {/* Mastery Button */}
          <button
            onClick={() => toggleMastered(currentCard.id)}
            className={`w-full py-2.5 rounded-2xl border text-xs font-bold transition-all flex items-center justify-center gap-2 ${
              masteredIds[currentCard.id]
                ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300 text-emerald-800 dark:text-emerald-300'
                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:border-emerald-300'
            }`}
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{masteredIds[currentCard.id] ? 'Marked as Mastered! 🎉' : 'Mark as Mastered'}</span>
          </button>
        </div>

        {/* Footer Navigation */}
        <div className="px-6 py-4 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between">
          <button
            onClick={handlePrev}
            className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 flex items-center gap-1.5"
          >
            <ChevronLeft className="w-4 h-4" /> Previous
          </button>
          <button
            onClick={handleNext}
            className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black shadow-md shadow-indigo-200 dark:shadow-none flex items-center gap-1.5"
          >
            <span>Next Card</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
