import React, { useState, useEffect } from 'react';
import {
  DollarSign, TrendingUp, Users, Download, BookOpen, Sparkles,
  Award, Shield, Smartphone, CheckCircle, Clock, BarChart3,
  HelpCircle, ArrowUpRight, CheckCircle2, ChevronRight, RefreshCw, Hourglass
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  teacherCompensationService,
  TeacherCompensationOverview,
  TeacherMonthlySettlement,
} from '../../services/teacherCompensationService';
import { launchFeatures } from '../../config/launchFeatures';

export const TeacherUsageCompensationDashboard: React.FC = () => {
  const { teacherProfile } = useApp();
  const activeTeacherId = teacherProfile?.id || 'teacher_kamau';
  const activeTeacherName = teacherProfile?.name || 'Mwalimu Educator';

  const [overview, setOverview] = useState<TeacherCompensationOverview | null>(null);
  const [phoneNumber, setPhoneNumber] = useState(teacherProfile?.phone || '254712345678');
  const [payoutSuccess, setPayoutSuccess] = useState<TeacherMonthlySettlement | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const loadData = () => {
    const data = teacherCompensationService.getTeacherOverview(activeTeacherId, activeTeacherName);
    setOverview(data);
  };

  useEffect(() => {
    loadData();
    void teacherCompensationService.syncFromCloud(activeTeacherId).then(() => loadData());
  }, [activeTeacherId, activeTeacherName]);

  const handleClaimMonthlyPayout = () => {
    if (!overview || overview.estimatedCurrentEarningsKes <= 0) return;
    setIsProcessing(true);
    setTimeout(() => {
      const settlement = teacherCompensationService.processMonthlyPayout(
        activeTeacherId,
        phoneNumber,
        activeTeacherName
      );
      setPayoutSuccess(settlement);
      setIsProcessing(false);
      loadData();
    }, 1200);
  };

  if (!overview) return null;

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <DollarSign className="w-5 h-5 text-emerald-600" /> Educator Usage &amp; Monthly Earnings Dashboard
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Fair compensation: <strong>60% of all monthly learner collections</strong> are distributed directly to educators based on student material usage points.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={loadData}
            className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-bold hover:bg-slate-50 flex items-center gap-1.5 shadow-sm"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Refresh Analytics
          </button>
        </div>
      </div>

      {/* Payout Success Notice */}
      {payoutSuccess && (
        <div className="p-5 bg-emerald-50 dark:bg-emerald-950/30 border-2 border-emerald-200 dark:border-emerald-800 rounded-3xl flex items-start gap-4 animate-in fade-in">
          <div className="w-10 h-10 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div className="flex-1 min-w-0">
            <h4 className="text-sm font-black text-emerald-900 dark:text-emerald-200">
              M-Pesa Monthly Settlement Disbursed!
            </h4>
            <p className="text-xs text-emerald-700 dark:text-emerald-300 mt-0.5">
              KES {payoutSuccess.earnedAmountKes.toLocaleString()} has been sent to M-Pesa phone <strong>{payoutSuccess.phone}</strong>. (Receipt: <strong>{payoutSuccess.mpesaReceiptNumber}</strong>)
            </p>
            <button
              onClick={() => setPayoutSuccess(null)}
              className="mt-2 text-xs font-bold text-emerald-800 underline"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* 4 Main Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">

        {/* Accrued Current Month */}
        <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              {overview.currentMonthName} Accrued
            </span>
            <div className="w-8 h-8 rounded-xl bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 flex items-center justify-center">
              <DollarSign className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-black text-slate-900 dark:text-white mt-3">
            KES {overview.estimatedCurrentEarningsKes.toLocaleString()}
          </p>
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-600 mt-2">
            <TrendingUp className="w-3.5 h-3.5" />
            <span>60% Pool Share (Accruing)</span>
          </div>
        </div>

        {/* Lifetime Earnings */}
        <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Lifetime Earnings</span>
            <div className="w-8 h-8 rounded-xl bg-indigo-100 dark:bg-indigo-900/30 text-indigo-600 flex items-center justify-center">
              <Award className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-black text-slate-900 dark:text-white mt-3">
            KES {overview.lifetimeEarningsKes.toLocaleString()}
          </p>
          <p className="text-[11px] text-slate-400 mt-2">Disbursed via M-Pesa</p>
        </div>

        {/* Usage Points */}
        <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">My Usage Points</span>
            <div className="w-8 h-8 rounded-xl bg-purple-100 dark:bg-purple-900/30 text-purple-600 flex items-center justify-center">
              <BarChart3 className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-black text-slate-900 dark:text-white mt-3">
            {overview.teacherCurrentPoints.toLocaleString()} <span className="text-xs font-normal text-slate-400">/ {overview.totalPlatformPoints.toLocaleString()} pts</span>
          </p>
          <p className="text-[11px] text-purple-600 font-bold mt-2">
            {((overview.teacherCurrentPoints / overview.totalPlatformPoints) * 100).toFixed(1)}% of Platform Consumption
          </p>
        </div>

        {/* Total Interactions */}
        <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Student Engagement</span>
            <div className="w-8 h-8 rounded-xl bg-amber-100 dark:bg-amber-900/30 text-amber-600 flex items-center justify-center">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-black text-slate-900 dark:text-white mt-3">
            {(overview.totalDownloads + overview.totalViews + overview.totalInteractiveSessions).toLocaleString()}
          </p>
          <p className="text-[11px] text-slate-400 mt-2">
            {overview.totalDownloads} downloads · {overview.totalInteractiveSessions} AI sessions
          </p>
        </div>
      </div>

      {/* 60/40 Pool Architecture Card */}
      <div className="p-6 rounded-3xl bg-gradient-to-r from-indigo-900 via-slate-900 to-purple-900 text-white shadow-xl relative overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-center">
          <div className="lg:col-span-2 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-3 py-1 rounded-full bg-indigo-500/30 text-indigo-300 text-xs font-black uppercase tracking-wider inline-flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5" /> 60/40 Transparent Compensation Model
              </span>
              <span
                className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider ${
                  overview.monthlyCollectionsSource === 'CLOUD'
                    ? 'bg-emerald-500/25 text-emerald-300'
                    : 'bg-amber-500/20 text-amber-300'
                }`}
              >
                {overview.monthlyCollectionsSource === 'CLOUD'
                  ? 'Live Verified Collections'
                  : 'Local Estimate'}
              </span>
            </div>
            <h3 className="text-lg font-black leading-tight">
              Monthly Platform Pool: KES {overview.currentGrossCollectionsKes.toLocaleString()}
            </h3>
            <p className="text-xs text-indigo-200 leading-relaxed max-w-xl">
              • <strong>60% Educator Pool (KES {overview.currentEducatorPoolKes.toLocaleString()}):</strong> Distributed exclusively among contributing teachers according to candidate revision usage points.<br />
              • <strong>40% Platform Infrastructure:</strong> Powers high-speed server hosting, AI inference, and KICD curriculum moderation.
            </p>
          </div>

          <div className="bg-white/10 backdrop-blur-md rounded-2xl p-4 border border-white/10 space-y-3">
            <div className="flex items-center justify-between text-xs font-bold text-indigo-200">
              <span>Next Payout Cycle:</span>
              <span className="text-emerald-400">End of {overview.currentMonthName}</span>
            </div>
            <div>
              <label className="block text-[11px] text-slate-300 font-bold mb-1">M-Pesa Disbursal Phone:</label>
              <input
                type="text"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder="2547XXXXXXXX"
                className="w-full px-3 py-2 rounded-xl bg-slate-800/80 border border-slate-600 text-white text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-400"
              />
            </div>
            {launchFeatures.sellerWithdrawalsEnabled ? (
              <button
                onClick={handleClaimMonthlyPayout}
                disabled={isProcessing || overview.estimatedCurrentEarningsKes <= 0}
                className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 text-slate-950 text-xs font-black transition-colors flex items-center justify-center gap-2 shadow-lg"
              >
                {isProcessing ? 'Processing Disbursement…' : `Request Early Settlement (KES ${overview.estimatedCurrentEarningsKes.toLocaleString()})`}
              </button>
            ) : (
              <div className="w-full py-2.5 rounded-xl bg-slate-700/60 border border-slate-500/40 text-slate-300 text-xs font-black flex items-center justify-center gap-2 cursor-not-allowed">
                <Hourglass className="w-3.5 h-3.5 text-amber-400" />
                M-Pesa Payouts — Coming Soon
              </div>
            )}
            {!launchFeatures.sellerWithdrawalsEnabled && (
              <p className="text-[10px] text-slate-400 text-center mt-1">
                Your earnings are accruing. Disbursements launch in Q1 2027 — we&apos;ll notify you.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Per-Material Usage Breakdown */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-black text-slate-900 dark:text-white">Material Usage &amp; Earnings Breakdown</h3>
            <p className="text-xs text-slate-400 mt-0.5">Points accrued per uploaded teaching resource</p>
          </div>
          <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
            {overview.materialBreakdowns.length} Active Materials
          </span>
        </div>

        {overview.materialBreakdowns.length === 0 ? (
          <div className="p-12 text-center text-slate-400 text-xs">
            No material usage events recorded yet this month. Once students view or revise your materials, usage points appear here automatically.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500 font-bold border-b border-slate-100 dark:border-slate-800">
                <tr>
                  <th className="py-3.5 px-6">Material Resource</th>
                  <th className="py-3.5 px-4 text-center">Views (5 pts)</th>
                  <th className="py-3.5 px-4 text-center">Downloads (15 pts)</th>
                  <th className="py-3.5 px-4 text-center">Doc Chats (10 pts)</th>
                  <th className="py-3.5 px-4 text-center">Quizzes / Flashcards (20 pts)</th>
                  <th className="py-3.5 px-4 text-center">Total Points</th>
                  <th className="py-3.5 px-6 text-right">Estimated Earnings</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {overview.materialBreakdowns.map((mat) => (
                  <tr key={mat.materialId} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors">
                    <td className="py-3.5 px-6 font-bold text-slate-900 dark:text-white">
                      <div className="flex items-center gap-2 flex-wrap">
                        <BookOpen className="w-4 h-4 text-indigo-600 shrink-0" />
                        <span className="truncate max-w-xs">{mat.title}</span>
                        {mat.qualityMultiplier > 1 && mat.averageRating !== null && (
                          <span
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 text-[10px] font-black"
                            title="4.5★+ quality bonus multiplier applied to 60/40 usage points"
                          >
                            ★ {mat.averageRating} · 1.25×
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-center font-medium text-slate-600 dark:text-slate-300">{mat.views}</td>
                    <td className="py-3.5 px-4 text-center font-medium text-slate-600 dark:text-slate-300">{mat.downloads}</td>
                    <td className="py-3.5 px-4 text-center font-medium text-slate-600 dark:text-slate-300">{mat.docChats}</td>
                    <td className="py-3.5 px-4 text-center font-medium text-slate-600 dark:text-slate-300">{mat.quizAttempts}</td>
                    <td className="py-3.5 px-4 text-center font-black text-purple-600 dark:text-purple-400">{mat.totalPoints}</td>
                    <td className="py-3.5 px-6 text-right font-black text-emerald-600 dark:text-emerald-400">
                      KES {mat.estimatedEarningsKes.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Monthly Settlement & Payout History */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <h3 className="text-sm font-black text-slate-900 dark:text-white">Monthly Settlement &amp; Disbursement History</h3>
          <span className="text-xs text-slate-400">60% Revenue Share Settlements</span>
        </div>

        {overview.settlementHistory.length === 0 ? (
          <div className="p-12 text-center text-slate-400 text-xs">
            No historical settlements yet. Settlements finalize at the end of each calendar month.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {overview.settlementHistory.map((set) => (
              <div key={set.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 flex items-center justify-center shrink-0">
                    <Smartphone className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-xs font-bold text-slate-900 dark:text-white">{set.monthName}</p>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-300">
                        {set.payoutStatus}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Receipt: <strong>{set.mpesaReceiptNumber || 'PENDING'}</strong> · Phone: {set.phone}
                    </p>
                  </div>
                </div>

                <div className="text-right">
                  <p className="text-sm font-black text-emerald-600 dark:text-emerald-400">
                    KES {set.earnedAmountKes.toLocaleString()}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {set.teacherUsagePoints} pts ({set.earnedPercentage}% of educator pool)
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default TeacherUsageCompensationDashboard;
