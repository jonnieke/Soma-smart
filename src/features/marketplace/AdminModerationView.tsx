import React, { useEffect, useState } from 'react';
import {
  Shield, CheckCircle, XCircle, Eye, AlertTriangle, BookOpen, User,
  Sparkles, Award, BarChart3, ChevronDown, ChevronUp, Download,
} from 'lucide-react';
import { paperBankMarketplaceService, MarketplaceListing } from '../../services/paperBankMarketplaceService';
import { teacherMaterialService, TeacherMaterial } from '../teacher/TeacherMaterialUploadView';
import {
  teacherCompensationService,
  TeacherMonthlySettlement,
} from '../../services/teacherCompensationService';

const MODERATOR_ID = 'platform_admin';

const StatusBadge: React.FC<{ status: string }> = ({ status }) => {
  const map: Record<string, string> = {
    PENDING: 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300',
    NEEDS_REVISION: 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300',
    APPROVED: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300',
    REJECTED: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300',
  };
  return (
    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${map[status] ?? 'bg-slate-100 text-slate-600'}`}>
      {status}
    </span>
  );
};

export const AdminModerationView: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'TEACHER_MATERIALS' | 'MARKETPLACE' | 'SETTLEMENTS'>('TEACHER_MATERIALS');
  const [pendingListings, setPendingListings] = useState<MarketplaceListing[]>([]);
  const [teacherMaterials, setTeacherMaterials] = useState<TeacherMaterial[]>([]);
  const [settlements, setSettlements] = useState<TeacherMonthlySettlement[]>([]);
  const [settlementResult, setSettlementResult] = useState<{ totalEducatorDisbursedKes: number; teacherCount: number; source: 'SERVER_RPC' | 'LOCAL_SIMULATION' } | null>(null);
  const [runningBatch, setRunningBatch] = useState(false);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState<Record<string, string>>({});
  const [showRejectInput, setShowRejectInput] = useState<Record<string, boolean>>({});
  const [expandedReportId, setExpandedReportId] = useState<string | null>(null);
  const [actionLog, setActionLog] = useState<{ id: string; action: string; at: string }[]>([]);

  useEffect(() => {
    setPendingListings(paperBankMarketplaceService.getPendingModerationListings());
    setTeacherMaterials(teacherMaterialService.getAll());
    setSettlements(teacherCompensationService.getSettlements());
    void teacherMaterialService.syncFromCloud().then((list) => setTeacherMaterials(list));
    void teacherCompensationService.syncFromCloud().then(() => {
      setSettlements(teacherCompensationService.getSettlements());
    });
  }, []);

  const triggerDownload = (content: string, filename: string, mimeType: string) => {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleExportCsv = () => {
    const dateStamp = new Date().toISOString().slice(0, 10);
    const csv = teacherCompensationService.exportSettlementsToCsv(settlements);
    triggerDownload(csv, `soma-60-40-settlements-${dateStamp}.csv`, 'text/csv;charset=utf-8;');
  };

  const handleExportJson = () => {
    const dateStamp = new Date().toISOString().slice(0, 10);
    const json = teacherCompensationService.exportSettlementsToJson(settlements);
    triggerDownload(json, `soma-60-40-settlements-${dateStamp}.json`, 'application/json;charset=utf-8;');
  };

  const handleRunBatchSettlement = async () => {
    setRunningBatch(true);
    try {
      const res = await teacherCompensationService.runServerMonthlySettlement();
      setSettlements(teacherCompensationService.getSettlements());
      setSettlementResult({
        totalEducatorDisbursedKes: res.totalEducatorDisbursedKes,
        teacherCount: res.teacherCount,
        source: res.source,
      });
      const label = res.source === 'SERVER_RPC' ? 'Server RPC Scheduled' : 'Local Preview';
      setActionLog((prev) => [
        { id: 'Batch Payout', action: `[${label}] KES ${res.totalEducatorDisbursedKes.toLocaleString()} across ${res.teacherCount} teachers`, at: new Date().toLocaleTimeString() },
        ...prev,
      ]);
    } finally {
      setRunningBatch(false);
    }
  };

  const handleModerateMarketplace = async (listingId: string, decision: 'APPROVED' | 'REJECTED') => {
    const reason = rejectReason[listingId];
    if (decision === 'REJECTED' && !reason?.trim()) {
      setShowRejectInput((prev) => ({ ...prev, [listingId]: true }));
      return;
    }
    setProcessingId(listingId);
    try {
      paperBankMarketplaceService.moderateListing(listingId, decision, MODERATOR_ID, reason);
      setPendingListings((prev) => prev.filter((l) => l.id !== listingId));
      setActionLog((prev) => [{ id: listingId, action: `Listing ${decision}`, at: new Date().toLocaleTimeString() }, ...prev]);
    } finally {
      setProcessingId(null);
    }
  };

  const handleModerateTeacherMaterial = async (materialId: string, decision: 'APPROVED' | 'REJECTED') => {
    const reason = rejectReason[materialId];
    if (decision === 'REJECTED' && !reason?.trim()) {
      setShowRejectInput((prev) => ({ ...prev, [materialId]: true }));
      return;
    }
    setProcessingId(materialId);
    try {
      teacherMaterialService.moderateMaterial(materialId, decision, MODERATOR_ID, reason);
      setTeacherMaterials(teacherMaterialService.getAll());
      setActionLog((prev) => [{ id: materialId, action: `Teacher Material ${decision}`, at: new Date().toLocaleTimeString() }, ...prev]);
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Shield className="w-5 h-5 text-indigo-600" /> Platform Moderation &amp; Quality Control
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Review educator resources and marketplace examination papers with AI curriculum grading.
          </p>
        </div>

        <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
          <button
            onClick={() => setActiveTab('TEACHER_MATERIALS')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              activeTab === 'TEACHER_MATERIALS'
                ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            Teacher Materials ({teacherMaterials.length})
          </button>
          <button
            onClick={() => setActiveTab('MARKETPLACE')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              activeTab === 'MARKETPLACE'
                ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            Marketplace Queue ({pendingListings.length})
          </button>
          <button
            onClick={() => setActiveTab('SETTLEMENTS')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              activeTab === 'SETTLEMENTS'
                ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            60/40 Settlements ({settlements.length})
          </button>
        </div>
      </div>

      {activeTab === 'TEACHER_MATERIALS' && (
        <div className="space-y-4">
          {teacherMaterials.length === 0 ? (
            <div className="text-center py-16 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
              <CheckCircle className="w-10 h-10 text-emerald-400 mx-auto mb-3" />
              <p className="font-bold text-slate-600 dark:text-slate-400">No teacher materials uploaded yet.</p>
            </div>
          ) : (
            teacherMaterials.map((mat) => {
              const isApproved = mat.moderationStatus === 'APPROVED';
              const report = mat.aiReport;
              const isExpanded = expandedReportId === mat.id;

              return (
                <div
                  key={mat.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4 shadow-sm"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1 flex-wrap">
                        <StatusBadge status={mat.moderationStatus} />
                        {report && (
                          <span className={`text-[10px] font-black px-2 py-0.5 rounded-full inline-flex items-center gap-1 ${
                            isApproved
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                              : 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                          }`}>
                            <Award className="w-3 h-3" /> AI Grade {report.grade} ({report.score}%)
                          </span>
                        )}
                        <span className="text-[10px] text-slate-400">
                          {new Date(mat.uploadedAt).toLocaleDateString()}
                        </span>
                      </div>

                      <h3 className="font-bold text-slate-900 dark:text-white text-sm leading-snug">{mat.title}</h3>
                      <div className="flex items-center gap-3 mt-1 text-xs text-slate-500 flex-wrap">
                        <span className="flex items-center gap-1">
                          <BookOpen className="w-3 h-3" /> {mat.grade} · {mat.subject}
                        </span>
                        <span className="flex items-center gap-1">
                          <User className="w-3 h-3" /> {mat.teacherName} ({mat.school})
                        </span>
                        <span>Visibility: <strong>{mat.visibility}</strong></span>
                        <span>{mat.downloads} views</span>
                      </div>
                    </div>

                    <button
                      onClick={() => setExpandedReportId(isExpanded ? null : mat.id)}
                      className="flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-900/20 transition-colors shrink-0"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      {isExpanded ? 'Hide AI Details' : 'Inspect AI Report'}
                      {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </button>
                  </div>

                  {mat.description && (
                    <p className="text-xs text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-800 rounded-xl p-3">
                      {mat.description}
                    </p>
                  )}

                  {isExpanded && report && (
                    <div className="p-4 bg-indigo-50/40 dark:bg-indigo-950/20 border border-indigo-100 dark:border-indigo-900/40 rounded-2xl space-y-4 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-black text-indigo-900 dark:text-indigo-300 flex items-center gap-1.5">
                          <Sparkles className="w-4 h-4 text-indigo-600" /> AI Source Preflight Summary
                        </span>
                        <span className="text-[11px] text-slate-500">Framework: {report.curriculumAlignment.framework}</span>
                      </div>
                      <p className="text-indigo-800 dark:text-indigo-200">{report.summary}</p>

                      <div className="divide-y divide-indigo-100 dark:divide-slate-800 bg-white dark:bg-slate-900 rounded-xl border border-indigo-100 dark:border-slate-800 p-3">
                        <p className="font-black text-slate-700 dark:text-slate-300 mb-2 flex items-center gap-1">
                          <BarChart3 className="w-3.5 h-3.5" /> Rubric Criterion Scores
                        </p>
                        {report.rubricBreakdown.map((r, i) => (
                          <div key={i} className="py-2 flex items-center justify-between">
                            <div>
                              <p className="font-bold text-slate-900 dark:text-white">{r.criterion}</p>
                              <p className="text-[11px] text-slate-500">{r.comment}</p>
                            </div>
                            <span className="font-black text-slate-900 dark:text-white shrink-0 ml-3">
                              {r.score} / {r.maxScore} pts
                            </span>
                          </div>
                        ))}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px]">
                        <div className="p-3 bg-emerald-50 dark:bg-emerald-950/20 rounded-xl border border-emerald-200 dark:border-emerald-800">
                          <p className="font-black text-emerald-800 dark:text-emerald-300">Strengths</p>
                          <ul className="mt-1 space-y-1 text-emerald-900 dark:text-emerald-200">
                            {report.strengths.map((s, idx) => <li key={idx}>• {s}</li>)}
                          </ul>
                        </div>
                        <div className="p-3 bg-amber-50 dark:bg-amber-950/20 rounded-xl border border-amber-200 dark:border-amber-800">
                          <p className="font-black text-amber-800 dark:text-amber-300">Suggested Improvements</p>
                          <ul className="mt-1 space-y-1 text-amber-900 dark:text-amber-200">
                            {report.improvements.map((imp, idx) => <li key={idx}>• {imp}</li>)}
                          </ul>
                        </div>
                      </div>
                    </div>
                  )}

                  {showRejectInput[mat.id] && (
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 text-xs text-amber-700 dark:text-amber-400">
                        <AlertTriangle className="w-3.5 h-3.5" /> Please provide feedback or a reason for the teacher.
                      </div>
                      <textarea
                        rows={2}
                        value={rejectReason[mat.id] ?? ''}
                        onChange={(e) => setRejectReason((prev) => ({ ...prev, [mat.id]: e.target.value }))}
                        placeholder="Enter feedback for the teacher regarding needed revisions..."
                        className="w-full px-3 py-2 rounded-xl border border-red-300 dark:border-red-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs outline-none focus:ring-2 focus:ring-red-500 resize-none"
                      />
                    </div>
                  )}

                  <div className="flex gap-3">
                    <button
                      onClick={() => handleModerateTeacherMaterial(mat.id, 'APPROVED')}
                      disabled={processingId === mat.id}
                      className="flex-1 flex items-center justify-center gap-2 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold rounded-xl transition-colors"
                    >
                      {processingId === mat.id ? (
                        <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      ) : (
                        <CheckCircle className="w-4 h-4" />
                      )}
                      {isApproved ? 'Approved (Click to Re-Approve)' : 'Approve & Release to Students'}
                    </button>
                    <button
                      onClick={() => {
                        setShowRejectInput((prev) => ({ ...prev, [mat.id]: true }));
                        if (rejectReason[mat.id]?.trim()) handleModerateTeacherMaterial(mat.id, 'REJECTED');
                      }}
                      disabled={processingId === mat.id}
                      className="flex-1 flex items-center justify-center gap-2 py-2.5 bg-red-50 dark:bg-red-900/20 hover:bg-red-100 dark:hover:bg-red-900/30 text-red-700 dark:text-red-400 disabled:opacity-60 text-xs font-bold rounded-xl transition-colors border border-red-200 dark:border-red-800"
                    >
                      <XCircle className="w-4 h-4" />
                      {mat.moderationStatus === 'REJECTED' ? 'Rejected' : 'Request Revision / Reject'}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {activeTab === 'MARKETPLACE' && (
        <div className="space-y-4">
          {pendingListings.length === 0 ? (
            <div className="text-center py-16 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
              <CheckCircle className="w-10 h-10 text-emerald-400 mx-auto mb-3" />
              <p className="font-bold text-slate-600 dark:text-slate-400">All clear! No pending marketplace submissions.</p>
            </div>
          ) : (
            pendingListings.map((listing) => (
              <div key={listing.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4 shadow-sm">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <StatusBadge status={listing.moderationStatus} />
                      <span className="text-[10px] text-slate-400">{new Date(listing.createdAt).toLocaleDateString()}</span>
                    </div>
                    <h3 className="font-bold text-slate-900 dark:text-white text-sm leading-snug">{listing.title}</h3>
                    <div className="flex items-center gap-3 mt-1 text-xs text-slate-500">
                      <span className="flex items-center gap-1"><BookOpen className="w-3 h-3" /> {listing.grade} · {listing.subject}</span>
                      <span className="flex items-center gap-1"><User className="w-3 h-3" /> {listing.sellerName}</span>
                      <span>KES {listing.priceKes}</span>
                    </div>
                  </div>
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed bg-slate-50 dark:bg-slate-800 rounded-xl p-3">
                  {listing.description}
                </p>

                <div className="grid grid-cols-3 gap-3 text-center text-xs bg-slate-50 dark:bg-slate-800 rounded-xl p-3">
                  <div><p className="text-slate-400">Type</p><p className="font-bold text-slate-900 dark:text-white">{listing.examType}</p></div>
                  <div><p className="text-slate-400">Marks</p><p className="font-bold text-slate-900 dark:text-white">{listing.totalMarks}</p></div>
                  <div><p className="text-slate-400">Duration</p><p className="font-bold text-slate-900 dark:text-white">{listing.durationMinutes} min</p></div>
                </div>

                {showRejectInput[listing.id] && (
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-xs text-amber-700 dark:text-amber-400">
                      <AlertTriangle className="w-3.5 h-3.5" /> Please provide a rejection reason before confirming.
                    </div>
                    <textarea
                      rows={2}
                      value={rejectReason[listing.id] ?? ''}
                      onChange={(e) => setRejectReason((prev) => ({ ...prev, [listing.id]: e.target.value }))}
                      placeholder="Enter rejection reason for the seller..."
                      className="w-full px-3 py-2 rounded-xl border border-red-300 dark:border-red-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs outline-none focus:ring-2 focus:ring-red-500 resize-none"
                    />
                  </div>
                )}

                <div className="flex gap-3">
                  <button
                    onClick={() => handleModerateMarketplace(listing.id, 'APPROVED')}
                    disabled={processingId === listing.id}
                    className="flex-1 flex items-center justify-center gap-2 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold rounded-xl transition-colors"
                  >
                    {processingId === listing.id ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <CheckCircle className="w-4 h-4" />}
                    Approve Listing
                  </button>
                  <button
                    onClick={() => {
                      setShowRejectInput((prev) => ({ ...prev, [listing.id]: true }));
                      if (rejectReason[listing.id]?.trim()) handleModerateMarketplace(listing.id, 'REJECTED');
                    }}
                    disabled={processingId === listing.id}
                    className="flex-1 flex items-center justify-center gap-2 py-2.5 bg-red-50 dark:bg-red-900/20 hover:bg-red-100 dark:hover:bg-red-900/30 text-red-700 dark:text-red-400 disabled:opacity-60 text-xs font-bold rounded-xl transition-colors border border-red-200 dark:border-red-800"
                  >
                    <XCircle className="w-4 h-4" /> Reject
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* ── 60/40 MONTHLY SETTLEMENTS TAB ── */}
      {activeTab === 'SETTLEMENTS' && (
        <div className="space-y-6">
          {/* Top Settlement Control Card */}
          <div className="p-6 rounded-3xl bg-gradient-to-r from-emerald-950 via-slate-900 to-indigo-950 border border-emerald-800 text-white shadow-xl flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="space-y-2">
              <span className="px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-black uppercase tracking-wider">
                Monthly 60/40 Revenue Share Engine
              </span>
              <h3 className="text-lg font-black">
                Automated Teacher Settlement &amp; M-Pesa Disbursal
              </h3>
              <p className="text-xs text-slate-300 max-w-xl leading-relaxed">
                Aggregates candidate usage points across all approved teacher notes, exam papers, and AI sessions. Allocates 60% of monthly platform collections to contributing educators and generates M-Pesa B2C batch disbursement codes.
              </p>
            </div>
            <button
              onClick={() => void handleRunBatchSettlement()}
              disabled={runningBatch}
              className="px-6 py-3.5 bg-emerald-500 hover:bg-emerald-600 disabled:opacity-60 text-slate-950 rounded-2xl text-xs font-black shadow-lg shadow-emerald-900/40 transition-all transform hover:scale-105 shrink-0"
            >
              {runningBatch ? 'Running Settlement…' : 'Run End-of-Month Settlement Batch'}
            </button>
          </div>

          {/* Result Alert */}
          {settlementResult && (
            <div className="p-4 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-2xl flex items-center gap-3 text-xs text-emerald-900 dark:text-emerald-200">
              <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0" />
              <span>
                {settlementResult.source === 'SERVER_RPC'
                  ? 'Server settlement scheduled from verified collections!'
                  : 'Local simulation completed (sign in as admin to run live RPC).'}
                {' '}Calculated <strong>KES {settlementResult.totalEducatorDisbursedKes.toLocaleString()}</strong> across <strong>{settlementResult.teacherCount}</strong> educators.
              </span>
            </div>
          )}

          {/* Settlements Table */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  Historical M-Pesa Disbursements ({settlements.length})
                </h3>
                <span className="text-xs text-slate-400">60% Pool Allocation</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportCsv}
                  disabled={settlements.length === 0}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" /> Export CSV
                </button>
                <button
                  type="button"
                  onClick={handleExportJson}
                  disabled={settlements.length === 0}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" /> Export JSON
                </button>
              </div>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {settlements.map((set) => (
                <div key={set.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-xs font-bold text-slate-900 dark:text-white">{set.teacherName}</p>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300">
                        {set.payoutStatus}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Phone: <strong>{set.phone}</strong> · Receipt: <strong>{set.mpesaReceiptNumber}</strong> · {set.monthName}
                    </p>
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
          </div>
        </div>
      )}

      {actionLog.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-2">
          <p className="text-xs font-bold text-slate-400 uppercase">Recent Moderation Actions</p>
          {actionLog.map((log, idx) => (
            <div key={idx} className="flex items-center justify-between text-xs text-slate-500">
              <span>Item {log.id}: <strong>{log.action}</strong></span>
              <span>{log.at}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default AdminModerationView;
