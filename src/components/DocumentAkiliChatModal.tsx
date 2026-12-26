import React, { useState, useEffect, useRef } from 'react';
import {
  Sparkles, X, Send, Bot, User, BookOpen, AlertCircle,
  HelpCircle, CheckCircle2, FileText, ChevronRight, Loader2
} from 'lucide-react';
import { TeacherMaterial } from '../features/teacher/TeacherMaterialUploadView';
import { documentChatService, DocumentChatMessage } from '../services/documentChatService';
import { teacherCompensationService } from '../services/teacherCompensationService';

interface DocumentAkiliChatModalProps {
  material: TeacherMaterial;
  onClose: () => void;
}

export const DocumentAkiliChatModal: React.FC<DocumentAkiliChatModalProps> = ({ material, onClose }) => {
  const [messages, setMessages] = useState<DocumentChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [suggestedPrompts, setSuggestedPrompts] = useState<string[]>([]);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const init = documentChatService.getInitialState(material);
    setMessages([init.greeting]);
    setSuggestedPrompts(init.suggestedPrompts);

    // Track usage points for the teacher
    teacherCompensationService.recordUsageEvent(
      material.id,
      material.teacherId,
      'active_candidate',
      'DOC_CHAT'
    );
  }, [material]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const handleSend = async (queryText?: string) => {
    const textToSend = queryText || input.trim();
    if (!textToSend || loading) return;

    const userMsg: DocumentChatMessage = {
      id: `msg_u_${Date.now()}`,
      sender: 'user',
      text: textToSend,
      timestamp: new Date().toISOString(),
    };

    setMessages(prev => [...prev, userMsg]);
    if (!queryText) setInput('');
    setLoading(true);

    try {
      const akiliMsg = await documentChatService.askAkiliOnDocument(material, textToSend);
      setMessages(prev => [...prev, akiliMsg]);

      // Record interaction point
      teacherCompensationService.recordUsageEvent(
        material.id,
        material.teacherId,
        'active_candidate',
        'DOC_CHAT'
      );
    } catch (error) {
      setMessages(prev => [
        ...prev,
        {
          id: `msg_err_${Date.now()}`,
          sender: 'akili',
          text: error instanceof Error ? error.message : 'Akili could not verify an answer from this source. Please try again.',
          timestamp: new Date().toISOString(),
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] bg-slate-950/80 flex items-center justify-center p-4 backdrop-blur-sm overflow-hidden">
      <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl w-full max-w-2xl h-[85vh] max-h-[750px] flex flex-col border border-slate-200 dark:border-slate-800 animate-in fade-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-800/50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-indigo-600 flex items-center justify-center text-white shadow-md shadow-indigo-200 dark:shadow-none">
              <Bot className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-black text-slate-900 dark:text-white">Ask Akili on Document</h3>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 flex items-center gap-1">
                  <Sparkles className="w-2.5 h-2.5" /> AI Doc Tutor
                </span>
              </div>
              <p className="text-xs text-slate-500 truncate max-w-sm mt-0.5">
                {material.title} ({material.grade} · {material.subject})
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

        {/* Message stream */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {messages.map((m) => {
            const isAkili = m.sender === 'akili';
            return (
              <div
                key={m.id}
                className={`flex gap-3 ${isAkili ? 'items-start' : 'items-end justify-end'}`}
              >
                {isAkili && (
                  <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0 mt-0.5 shadow-sm">
                    <Sparkles className="w-4 h-4" />
                  </div>
                )}
                <div
                  className={`max-w-[82%] rounded-2xl p-4 text-xs leading-relaxed space-y-2 ${
                    isAkili
                      ? 'bg-slate-100 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 border border-slate-200/50 dark:border-slate-700/50'
                      : 'bg-indigo-600 text-white shadow-md shadow-indigo-200 dark:shadow-none'
                  }`}
                >
                  <div className="whitespace-pre-line font-medium">{m.text}</div>

                  {/* Follow up chips */}
                  {isAkili && m.suggestedFollowUps && m.suggestedFollowUps.length > 0 && (
                    <div className="pt-2 border-t border-slate-200 dark:border-slate-700 space-y-1.5 mt-2">
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Suggested Questions:</p>
                      <div className="flex flex-col gap-1">
                        {m.suggestedFollowUps.map((q, idx) => (
                          <button
                            key={idx}
                            onClick={() => handleSend(q)}
                            className="text-left text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1.5"
                          >
                            <ChevronRight className="w-3 h-3 shrink-0" />
                            <span>{q}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
                {!isAkili && (
                  <div className="w-8 h-8 rounded-xl bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 flex items-center justify-center shrink-0 mb-0.5">
                    <User className="w-4 h-4" />
                  </div>
                )}
              </div>
            );
          })}

          {loading && (
            <div className="flex gap-3 items-start">
              <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0 animate-pulse">
                <Sparkles className="w-4 h-4" />
              </div>
              <div className="bg-slate-100 dark:bg-slate-800 rounded-2xl px-4 py-3 text-xs text-slate-500 flex items-center gap-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-600" />
                <span>Akili is verifying &ldquo;{material.title}&rdquo;…</span>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Quick prompt suggestions */}
        {messages.length === 1 && suggestedPrompts.length > 0 && (
          <div className="px-6 py-2 bg-slate-50 dark:bg-slate-800/40 border-t border-slate-100 dark:border-slate-800 flex gap-2 overflow-x-auto text-xs scrollbar-none">
            {suggestedPrompts.map((prompt, idx) => (
              <button
                key={idx}
                onClick={() => handleSend(prompt)}
                className="whitespace-nowrap px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-[11px] font-semibold hover:border-indigo-400 hover:text-indigo-600 transition-colors"
              >
                {prompt}
              </button>
            ))}
          </div>
        )}

        {/* Input box */}
        <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-3">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSend()}
            placeholder={`Ask Akili anything about ${material.subject} in this document...`}
            className="flex-1 px-4 py-3 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <button
            onClick={() => handleSend()}
            disabled={!input.trim() || loading}
            className="px-5 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-black shadow-md shadow-indigo-200 dark:shadow-none transition-colors flex items-center gap-2"
          >
            <Send className="w-4 h-4" />
            <span>Ask</span>
          </button>
        </div>
      </div>
    </div>
  );
};
