import React, { useState } from 'react';
import { Star, X, CheckCircle2, MessageSquare, ThumbsUp, Sparkles, Award } from 'lucide-react';
import { TeacherMaterial } from '../features/teacher/TeacherMaterialUploadView';
import { materialRatingService } from '../services/materialRatingService';

interface MaterialRatingModalProps {
  material: TeacherMaterial;
  onClose: () => void;
  onRated?: () => void;
}

const REVIEW_TAGS = [
  'Very Clear Notes',
  'Accurate Working',
  'Exam Ready',
  'Helpful Diagrams',
  'Good Marking Scheme',
  'Syllabus Aligned',
  'Top Revision Resource',
];

export const MaterialRatingModal: React.FC<MaterialRatingModalProps> = ({ material, onClose, onRated }) => {
  const [stars, setStars] = useState(5);
  const [hoverStars, setHoverStars] = useState(0);
  const [selectedTags, setSelectedTags] = useState<string[]>(['Very Clear Notes', 'Exam Ready']);
  const [comment, setComment] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const toggleTag = (tag: string) => {
    setSelectedTags(prev =>
      prev.includes(tag) ? prev.filter(t => t !== tag) : [...prev, tag]
    );
  };

  const handleSubmit = () => {
    materialRatingService.submitRating(
      material.id,
      material.teacherId,
      'candidate_learner',
      'Candidate Learner',
      stars,
      selectedTags,
      comment
    );
    setSubmitted(true);
    if (onRated) onRated();
  };

  return (
    <div className="fixed inset-0 z-[100] bg-slate-950/80 flex items-center justify-center p-4 backdrop-blur-sm overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl w-full max-w-md overflow-hidden flex flex-col border border-slate-200 dark:border-slate-800 animate-in fade-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="px-6 py-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-800/50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-500 flex items-center justify-center text-white shadow-md shadow-amber-200 dark:shadow-none">
              <Star className="w-5 h-5 fill-white" />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-white">Rate Teacher Material</h3>
              <p className="text-xs text-slate-500 truncate max-w-[220px] mt-0.5">{material.title}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-slate-600 dark:hover:text-white flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {submitted ? (
          <div className="p-8 text-center space-y-4">
            <div className="w-14 h-14 rounded-full bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 mx-auto flex items-center justify-center">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <h4 className="text-base font-black text-slate-900 dark:text-white">Thank You for Your Feedback!</h4>
            <p className="text-xs text-slate-500 max-w-xs mx-auto leading-relaxed">
              Your star rating directly motivates {material.teacherName} and boosts their educator quality share in the 60/40 pool!
            </p>
            <button
              onClick={onClose}
              className="mt-4 px-6 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-black"
            >
              Close
            </button>
          </div>
        ) : (
          <div className="p-6 space-y-5">
            {/* Star selector */}
            <div className="text-center space-y-2">
              <p className="text-xs font-bold text-slate-500">How helpful were these teaching notes?</p>
              <div className="flex items-center justify-center gap-2 pt-1">
                {[1, 2, 3, 4, 5].map((starVal) => {
                  const isFilled = (hoverStars || stars) >= starVal;
                  return (
                    <button
                      key={starVal}
                      type="button"
                      onMouseEnter={() => setHoverStars(starVal)}
                      onMouseLeave={() => setHoverStars(0)}
                      onClick={() => setStars(starVal)}
                      className="p-1 text-2xl transition-transform hover:scale-125 focus:outline-none"
                    >
                      <Star
                        className={`w-7 h-7 transition-colors ${
                          isFilled ? 'text-amber-400 fill-amber-400' : 'text-slate-300 dark:text-slate-700'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
              <span className="text-xs font-black text-amber-600 block">
                {stars === 5 ? '⭐⭐⭐⭐⭐ Exceptional Quality!' : stars === 4 ? '⭐⭐⭐⭐ Very Good!' : stars === 3 ? '⭐⭐⭐ Good Resource' : 'Needs Polish'}
              </span>
            </div>

            {/* Quick tags */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                What did you like most? <span className="font-normal text-slate-400">(select all that apply)</span>
              </label>
              <div className="flex flex-wrap gap-1.5">
                {REVIEW_TAGS.map((tag) => {
                  const active = selectedTags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleTag(tag)}
                      className={`px-3 py-1.5 rounded-xl border text-[11px] font-bold transition-all ${
                        active
                          ? 'border-amber-400 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:border-slate-300'
                      }`}
                    >
                      {active ? '✓ ' : '+ '}{tag}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Optional comment */}
            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                Feedback for {material.teacherName} <span className="font-normal text-slate-400">(optional)</span>
              </label>
              <textarea
                rows={3}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Share how this material helped your revision or suggested additions..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-amber-500 resize-none"
              />
            </div>

            <button
              onClick={handleSubmit}
              className="w-full py-3 bg-amber-500 hover:bg-amber-600 text-slate-950 rounded-2xl text-xs font-black shadow-lg shadow-amber-200 dark:shadow-none transition-colors"
            >
              Submit Star Rating &amp; Review
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
