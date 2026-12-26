import React, { useState, useEffect } from 'react';
import {
  Headphones, X, Play, Pause, RotateCcw, Sparkles, Radio, Loader2
} from 'lucide-react';
import { TeacherMaterial } from '../features/teacher/TeacherMaterialUploadView';
import { teacherCompensationService } from '../services/teacherCompensationService';
import { speak, stopSpeech } from '../services/elevenLabsService';
import { narrationLanguageForSubject } from '../services/academicLanguagePolicy';
import { materialAudioScriptService } from '../services/materialAudioScriptService';

interface MaterialAudioPodcastModalProps {
  material: TeacherMaterial;
  onClose: () => void;
}

export const MaterialAudioPodcastModal: React.FC<MaterialAudioPodcastModalProps> = ({ material, onClose }) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [language, setLanguage] = useState<'EN' | 'SW'>(() => narrationLanguageForSubject(material.subject));
  const [progressPercent, setProgressPercent] = useState(0);
  const [activeScript, setActiveScript] = useState('');
  const [isCached, setIsCached] = useState(false);
  const [loadingScript, setLoadingScript] = useState(true);
  const [sourceError, setSourceError] = useState<string | null>(null);

  useEffect(() => {
    // Track audio learning session points for educator
    teacherCompensationService.recordUsageEvent(
      material.id,
      material.teacherId,
      'active_candidate',
      'STUDY_MINUTES',
      15
    );
  }, [material.id, material.teacherId]);

  useEffect(() => {
    let active = true;
    stopSpeech();
    setIsPlaying(false);
    setProgressPercent(0);
    setSourceError(null);
    setLoadingScript(true);
    setActiveScript('');

    void materialAudioScriptService
      .generateGroundedAudioScript(material, language)
      .then((res) => {
        if (!active) return;
        setActiveScript(res.script);
        setIsCached(res.cached);
      })
      .catch((error) => {
        if (active) {
          setSourceError(error instanceof Error ? error.message : 'This source could not be read reliably.');
        }
      })
      .finally(() => {
        if (active) setLoadingScript(false);
      });

    return () => {
      active = false;
      stopSpeech();
    };
  }, [material, language]);

  const handlePlayPause = () => {
    if (!activeScript || sourceError) return;
    if (isPlaying) {
      stopSpeech();
      setIsPlaying(false);
    } else {
      setIsPlaying(true);
      setProgressPercent(20);
      void speak(activeScript, language)
        .then(() => setProgressPercent(100))
        .finally(() => setIsPlaying(false));
    }
  };

  const handleRestart = () => {
    stopSpeech();
    setIsPlaying(false);
    setProgressPercent(0);
  };

  return (
    <div className="fixed inset-0 z-[100] bg-slate-950/80 flex items-center justify-center p-4 backdrop-blur-sm overflow-hidden">
      <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden flex flex-col border border-slate-200 dark:border-slate-800 animate-in fade-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="px-6 py-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-800/50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-indigo-600 flex items-center justify-center text-white shadow-md shadow-indigo-200 dark:shadow-none">
              <Headphones className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-black text-slate-900 dark:text-white">Darasa Audio Lesson</h3>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 flex items-center gap-1">
                  <Radio className="w-2.5 h-2.5 animate-pulse text-indigo-600" /> AI Voice Podcast
                </span>
              </div>
              <p className="text-xs text-slate-500 truncate max-w-[240px] mt-0.5">{material.title}</p>
            </div>
          </div>
          <button
            onClick={() => {
              stopSpeech();
              onClose();
            }}
            className="w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-slate-600 dark:hover:text-white flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Audio Visualizer / Player Body */}
        <div className="p-6 space-y-6">
          
          {/* Animated visualizer artwork */}
          <div className="w-full h-44 rounded-3xl bg-gradient-to-br from-indigo-600 via-purple-600 to-slate-900 p-6 flex flex-col justify-between text-white relative overflow-hidden shadow-lg">
            <div className="flex items-center justify-between text-xs text-indigo-200 font-bold">
              <span>{material.grade} · {material.subject}</span>
              <span className="bg-white/20 px-2.5 py-0.5 rounded-full backdrop-blur-md">
                {language === 'EN' ? '🇬🇧 English Narration' : '🇰🇪 Kiswahili Narration'}
              </span>
            </div>

            {/* Sound wave bars */}
            <div className="flex items-center justify-center gap-1.5 h-16">
              {[40, 70, 95, 60, 85, 100, 75, 45, 90, 65, 80, 50].map((h, i) => (
                <span
                  key={i}
                  style={{ height: isPlaying ? `${Math.max(20, (h * (i % 2 === 0 ? 1 : 0.8)))}%` : '20%' }}
                  className={`w-1.5 rounded-full bg-white transition-all duration-300 ${isPlaying ? 'opacity-100 animate-pulse' : 'opacity-40'}`}
                />
              ))}
            </div>

            <p className="text-xs font-bold text-center text-indigo-100 truncate px-4">
              {material.title}
            </p>
          </div>

          {/* Transcript Snippet */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 max-h-28 overflow-y-auto leading-relaxed">
            <div className="flex items-center justify-between mb-1">
              <p className="font-bold text-slate-900 dark:text-white flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 text-indigo-600" /> Audio Transcript:
              </p>
              {isCached && activeScript && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                  Cached
                </span>
              )}
            </div>
            {loadingScript ? (
              <span className="inline-flex items-center gap-2 text-slate-500">
                <Loader2 className="w-3.5 h-3.5 animate-spin" /> Generating grounded {language === 'SW' ? 'Kiswahili' : 'English'} lesson script…
              </span>
            ) : (
              sourceError || activeScript || 'Reading and verifying the uploaded source…'
            )}
          </div>

          {/* Progress Bar */}
          {progressPercent > 0 && (
            <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-indigo-600 transition-all duration-500"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          )}

          {/* Controls */}
          <div className="space-y-4">
            
            {/* Language switcher */}
            <div className="flex items-center justify-between text-xs gap-2 flex-wrap">
              <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => setLanguage('EN')}
                  className={`px-3 py-1.5 rounded-lg font-bold transition-colors ${
                    language === 'EN'
                      ? 'bg-white dark:bg-slate-900 text-indigo-600 shadow-sm'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  English
                </button>
                <button
                  type="button"
                  onClick={() => setLanguage('SW')}
                  className={`px-3 py-1.5 rounded-lg font-bold transition-colors ${
                    language === 'SW'
                      ? 'bg-white dark:bg-slate-900 text-indigo-600 shadow-sm'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Kiswahili
                </button>
              </div>
              <span className="text-[11px] font-semibold text-slate-400">
                Grounded in source notes
              </span>
            </div>

            {/* Play Button Row */}
            <div className="flex items-center justify-center gap-4 pt-2">
              <button
                onClick={handleRestart}
                className="w-10 h-10 rounded-2xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-center transition-colors"
                title="Restart Audio"
              >
                <RotateCcw className="w-4 h-4" />
              </button>

              <button
                onClick={handlePlayPause}
                disabled={!activeScript || Boolean(sourceError)}
                className="px-8 py-3.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-black text-xs shadow-lg shadow-indigo-200 dark:shadow-none flex items-center gap-2 transition-all transform hover:scale-105"
              >
                {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                <span>{isPlaying ? 'Pause Audio Lesson' : 'Play Audio Lesson'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
