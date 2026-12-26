import React, { useState, useRef, useCallback } from "react";
import {
  Upload, X, FileText, BookOpen, ClipboardList, StickyNote, CheckCircle,
  AlertCircle, Eye, Globe, Users, CloudUpload, Trash2, Loader2, ChevronDown, File,
  Shield, Award, Sparkles, CheckCircle2, XCircle, AlertTriangle, Lock, BarChart3,
} from "lucide-react";
import { useApp } from "../../context/AppContext";
import { UserRole } from "../../types";
import { LoginModal } from "../../components/LoginModal";
import { RegistrationModal } from "../../components/RegistrationModal";
import {
  materialModerationEngineService,
  AIModerationReport,
} from "../../services/materialModerationEngineService";
import { supabase } from "../../lib/supabase";
import { teacherNotificationService } from "../../services/teacherNotificationService";

// ── Types ──
export interface TeacherMaterial {
  id: string;
  teacherId: string;
  teacherName: string;
  teacherEmail?: string;
  school: string;
  title: string;
  description: string;
  subject: string;
  grade: string;
  materialType: "notes" | "exam_paper" | "revision_notes" | "worksheet" | "marking_scheme" | "other";
  visibility: "class_only" | "school" | "public";
  fileName: string;
  fileType: string;
  fileSize: number;
  fileData: string;
  storagePath?: string;
  audioScriptEn?: string;
  audioScriptSw?: string;
  uploadedAt: string;
  downloads: number;
  tags: string[];

  // Moderation & AI Grading
  moderationStatus: "PENDING" | "APPROVED" | "NEEDS_REVISION" | "REJECTED";
  aiReport?: AIModerationReport;
}

// ── Helpers for cloud mapping & base64 conversion ──
const STORAGE_BUCKET = "teacher-materials";
const STORAGE_KEY = "soma_teacher_materials";

const mapDbRowToMaterial = (row: any, existing?: TeacherMaterial): TeacherMaterial => ({
  id: String(row.id),
  teacherId: String(row.teacher_id),
  teacherName: String(row.teacher_name || "Educator"),
  teacherEmail: row.teacher_email || undefined,
  school: String(row.school || ""),
  title: String(row.title || ""),
  description: String(row.description || ""),
  subject: String(row.subject || "General"),
  grade: String(row.grade || ""),
  materialType: (row.material_type || "notes") as TeacherMaterial["materialType"],
  visibility: (row.visibility || "school") as TeacherMaterial["visibility"],
  fileName: String(row.file_name || "document"),
  fileType: String(row.file_type || "application/octet-stream"),
  fileSize: Number(row.file_size || 0),
  fileData: existing?.fileData || "",
  storagePath: row.storage_path || existing?.storagePath || undefined,
  audioScriptEn: row.audio_script_en || existing?.audioScriptEn || undefined,
  audioScriptSw: row.audio_script_sw || existing?.audioScriptSw || undefined,
  uploadedAt: row.uploaded_at || new Date().toISOString(),
  downloads: Number(row.downloads || 0),
  tags: Array.isArray(row.tags) ? row.tags : [],
  moderationStatus: (row.moderation_status || "PENDING") as TeacherMaterial["moderationStatus"],
  aiReport: row.ai_report || existing?.aiReport || undefined,
});

const sanitizeStorageFileName = (name: string) =>
  String(name || "document")
    .replace(/[^a-zA-Z0-9._-]+/g, "_")
    .replace(/_+/g, "_")
    .slice(0, 100);

const toMaterialDbRow = (m: TeacherMaterial) => ({
  id: m.id,
  teacher_id: m.teacherId,
  teacher_name: m.teacherName,
  teacher_email: m.teacherEmail || null,
  school: m.school || "",
  title: m.title,
  description: m.description || "",
  subject: m.subject,
  grade: m.grade,
  material_type: m.materialType,
  visibility: m.visibility,
  file_name: m.fileName,
  file_type: m.fileType,
  file_size: m.fileSize,
  storage_path: m.storagePath || null,
  downloads: m.downloads || 0,
  tags: m.tags || [],
  moderation_status: m.moderationStatus,
  ai_report: m.aiReport || null,
  audio_script_en: m.audioScriptEn || null,
  audio_script_sw: m.audioScriptSw || null,
  uploaded_at: m.uploadedAt,
  updated_at: new Date().toISOString(),
});

const arrayBufferToBase64 = (buffer: ArrayBuffer): string => {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
};

// ── Service ──
export const teacherMaterialService = {
  getAll(): TeacherMaterial[] {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]") as TeacherMaterial[]; } catch { return []; }
  },
  save(material: TeacherMaterial): void {
    const all = this.getAll();
    const idx = all.findIndex(m => m.id === material.id);
    // Avoid exceeding localStorage quota when file is already stored in Supabase Storage
    const cached: TeacherMaterial =
      material.storagePath && material.fileData && material.fileData.length > 512 * 1024
        ? { ...material, fileData: "" }
        : material;
    if (idx >= 0) all[idx] = cached; else all.unshift(cached);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(all)); } catch { /* quota */ }
  },
  delete(id: string): void {
    const target = this.getAll().find(m => m.id === id);
    const all = this.getAll().filter(m => m.id !== id);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(all)); } catch { /* quota */ }

    void (async () => {
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        if (!sessionData?.session?.user?.id) return;
        if (target?.storagePath) {
          await supabase.storage.from(STORAGE_BUCKET).remove([target.storagePath]);
        }
        await supabase.from("teacher_materials").delete().eq("id", id);
      } catch {
        // Offline / unauthenticated fallback stays local
      }
    })();
  },
  getPublic(): TeacherMaterial[] {
    return this.getAll().filter(m =>
      m.moderationStatus === "APPROVED" &&
      (m.visibility === "public" || m.visibility === "school")
    );
  },
  getPendingModeration(): TeacherMaterial[] {
    return this.getAll().filter(m => m.moderationStatus === "PENDING" || m.moderationStatus === "NEEDS_REVISION");
  },
  moderateMaterial(id: string, decision: "APPROVED" | "REJECTED", moderatorId = "admin", reason = ""): void {
    const all = this.getAll();
    const m = all.find(x => x.id === id);
    if (m) {
      m.moderationStatus = decision;
      if (m.aiReport) {
        m.aiReport.moderatorOverride = {
          overriddenBy: moderatorId,
          decision,
          comment: reason,
          overriddenAt: new Date().toISOString(),
        };
      }
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(all)); } catch { /* quota */ }

      void (async () => {
        try {
          const { data: sessionData } = await supabase.auth.getSession();
          if (!sessionData?.session?.user?.id) return;
          await supabase
            .from("teacher_materials")
            .update({
              moderation_status: decision,
              ai_report: m.aiReport || null,
              updated_at: new Date().toISOString(),
            })
            .eq("id", id);
          await teacherNotificationService.notifyTeacherOfModeration({
            teacherId: m.teacherId,
            materialId: m.id,
            materialTitle: m.title,
            decision,
            reason,
          });
        } catch {
          // Offline fallback handled locally
        }
      })();
    }
  },
  incrementDownloads(id: string): void {
    const all = this.getAll();
    const m = all.find(x => x.id === id);
    if (m) { m.downloads = (m.downloads || 0) + 1; try { localStorage.setItem(STORAGE_KEY, JSON.stringify(all)); } catch { /* quota */ } }

    void (async () => {
      try {
        await supabase.rpc("increment_teacher_material_downloads", { p_material_id: id });
      } catch {
        // Offline / non-cloud material fallback
      }
    })();
  },

  async uploadToCloud(file: File, material: TeacherMaterial): Promise<TeacherMaterial> {
    let enriched: TeacherMaterial = { ...material };
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const sessionUserId = sessionData?.session?.user?.id;
      if (sessionUserId) {
        const safeName = sanitizeStorageFileName(file.name);
        const path = `${sessionUserId}/${material.id}/${safeName}`;
        const { error: uploadError } = await supabase.storage
          .from(STORAGE_BUCKET)
          .upload(path, file, {
            upsert: true,
            contentType: file.type || "application/octet-stream",
          });
        if (!uploadError) {
          enriched = {
            ...material,
            teacherId: sessionUserId,
            storagePath: path,
          };
          await supabase
            .from("teacher_materials")
            .upsert(toMaterialDbRow(enriched));
        }
      }
    } catch {
      // Gracefully fall back to local persistence when offline
    }
    this.save(enriched);
    return enriched;
  },

  async syncFromCloud(filter?: { teacherId?: string; publicOnly?: boolean }): Promise<TeacherMaterial[]> {
    const local = this.getAll();
    const applyFilter = (list: TeacherMaterial[]) => {
      if (filter?.publicOnly) {
        return list.filter(m =>
          m.moderationStatus === "APPROVED" &&
          (m.visibility === "public" || m.visibility === "school")
        );
      }
      if (filter?.teacherId) {
        return list.filter(m => m.teacherId === filter.teacherId);
      }
      return list;
    };

    try {
      let query = supabase
        .from("teacher_materials")
        .select("*")
        .order("uploaded_at", { ascending: false });
      if (filter?.publicOnly) {
        query = query
          .eq("moderation_status", "APPROVED")
          .in("visibility", ["public", "school"]);
      } else if (filter?.teacherId) {
        query = query.eq("teacher_id", filter.teacherId);
      }

      const { data, error } = await query;
      if (error || !Array.isArray(data)) return applyFilter(local);

      const byId = new Map<string, TeacherMaterial>();
      for (const item of local) byId.set(item.id, item);
      for (const row of data) {
        const existing = byId.get(String(row.id));
        byId.set(String(row.id), mapDbRowToMaterial(row, existing));
      }

      const merged = Array.from(byId.values()).sort(
        (a, b) => new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime()
      );
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(merged)); } catch { /* quota */ }
      return applyFilter(merged);
    } catch {
      return applyFilter(local);
    }
  },

  async getDownloadUrl(material: TeacherMaterial): Promise<string | null> {
    if (material.storagePath) {
      try {
        const { data, error } = await supabase.storage
          .from(STORAGE_BUCKET)
          .createSignedUrl(material.storagePath, 3600);
        if (!error && data?.signedUrl) return data.signedUrl;
      } catch {
        // Fall through to inline base64 if available
      }
    }
    if (material.fileData) {
      const mimeType = material.fileType || "application/octet-stream";
      const byteCharacters = atob(material.fileData);
      const bytes = new Uint8Array(byteCharacters.length);
      for (let i = 0; i < byteCharacters.length; i++) bytes[i] = byteCharacters.charCodeAt(i);
      const blob = new Blob([bytes], { type: mimeType });
      return URL.createObjectURL(blob);
    }
    return null;
  },

  async resolveFileBase64(material: TeacherMaterial): Promise<{ base64: string; mimeType: string }> {
    const mimeType = material.fileType || "application/octet-stream";
    if (material.fileData) {
      return { base64: material.fileData, mimeType };
    }
    if (material.storagePath) {
      const signedUrl = await this.getDownloadUrl(material);
      if (signedUrl) {
        const response = await fetch(signedUrl);
        if (!response.ok) {
          throw new Error(`Could not download source file (${response.status}).`);
        }
        const buffer = await response.arrayBuffer();
        const base64 = arrayBufferToBase64(buffer);
        return { base64, mimeType: response.headers.get("content-type")?.split(";")[0] || mimeType };
      }
    }
    throw new Error("This material has no readable source file. Upload it again before using AI study tools.");
  },
};

// ── Constants ──
const MATERIAL_TYPES = [
  { value: "notes", label: "Class Notes", icon: StickyNote, color: "bg-blue-100 text-blue-700" },
  { value: "exam_paper", label: "Exam Paper", icon: ClipboardList, color: "bg-red-100 text-red-700" },
  { value: "revision_notes", label: "Revision Notes", icon: BookOpen, color: "bg-emerald-100 text-emerald-700" },
  { value: "worksheet", label: "Worksheet", icon: FileText, color: "bg-amber-100 text-amber-700" },
  { value: "marking_scheme", label: "Marking Scheme", icon: CheckCircle, color: "bg-purple-100 text-purple-700" },
  { value: "other", label: "Other", icon: File, color: "bg-slate-100 text-slate-700" },
] as const;

const SUBJECTS = [
  "Mathematics","English","Kiswahili","Science & Technology","Integrated Science",
  "Biology","Chemistry","Physics","History","Geography","CRE","IRE",
  "Social Studies","Business Studies","Agriculture","Home Science",
  "Computer Studies","Art & Craft","Music","Physical Education",
];

const GRADES = [
  "PP1","PP2","Grade 1","Grade 2","Grade 3","Grade 4","Grade 5","Grade 6",
  "Grade 7","Grade 8","Grade 9","Form 1","Form 2","Form 3","Form 4",
];

const VISIBILITY_OPTIONS = [
  { value: "class_only", label: "My Class Only", icon: Users, desc: "Only students in your assigned class" },
  { value: "school", label: "Whole School", icon: Eye, desc: "All students at your school" },
  { value: "public", label: "Public", icon: Globe, desc: "Any student on the platform" },
] as const;

const MAX_FILE_MB = 20;

const formatFileSize = (bytes: number) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const fileToBase64 = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve((reader.result as string).split(",")[1]);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

const getFileEmoji = (ft: string) => {
  if (ft.includes("pdf")) return "📄";
  if (ft.includes("word") || ft.includes("document")) return "📝";
  if (ft.includes("presentation") || ft.includes("powerpoint")) return "📊";
  if (ft.startsWith("image/")) return "🖼️";
  return "📁";
};

// ── AI Moderation Modal Component (Visible to Teacher and Moderator Only) ──
const AIModerationReportModal: React.FC<{
  material: TeacherMaterial;
  onClose: () => void;
}> = ({ material, onClose }) => {
  const report = material.aiReport;
  if (!report) return null;

  const isApproved = material.moderationStatus === "APPROVED";
  const isPending = material.moderationStatus === "PENDING" || material.moderationStatus === "NEEDS_REVISION";

  return (
    <div className="fixed inset-0 z-[100] bg-slate-950/80 flex items-center justify-center p-4 backdrop-blur-sm overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col border border-slate-200 dark:border-slate-800 animate-in fade-in zoom-in-95 duration-200">
        <div className="px-6 py-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-800/50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-indigo-600 flex items-center justify-center text-white shadow-md shadow-indigo-200 dark:shadow-none">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-black uppercase tracking-widest text-indigo-600 dark:text-indigo-400">
                  Confidential AI Quality & Moderation Report
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300">
                  Teacher & Admin Only
                </span>
              </div>
              <h3 className="text-base font-black text-slate-900 dark:text-white truncate max-w-md mt-0.5">
                {material.title}
              </h3>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-9 h-9 flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-6 overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className={`p-4 rounded-2xl border flex flex-col items-center justify-center text-center ${
              isApproved
                ? "bg-emerald-50/70 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800"
                : isPending
                ? "bg-amber-50/70 dark:bg-amber-950/20 border-amber-200 dark:border-amber-800"
                : "bg-red-50/70 dark:bg-red-950/20 border-red-200 dark:border-red-800"
            }`}>
              <span className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">Overall Grade</span>
              <span className={`text-4xl font-black mt-1 ${
                isApproved ? "text-emerald-600" : isPending ? "text-amber-600" : "text-red-600"
              }`}>
                Grade {report.grade}
              </span>
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300 mt-1">{report.score}% Quality Score</span>
            </div>

            <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex flex-col justify-center">
              <span className="text-xs font-black uppercase tracking-wider text-slate-400">Moderation Status</span>
              <div className="flex items-center gap-2 mt-2">
                {isApproved ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300 rounded-full text-xs font-black">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Approved
                  </span>
                ) : isPending ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 rounded-full text-xs font-black">
                    <AlertTriangle className="w-3.5 h-3.5" /> Needs Revision
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300 rounded-full text-xs font-black">
                    <XCircle className="w-3.5 h-3.5" /> Rejected
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 mt-2">
                {isApproved ? "Live & accessible to students in Revision Hub" : "Held in draft — visible only to you"}
              </p>
            </div>

            <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex flex-col justify-center">
              <span className="text-xs font-black uppercase tracking-wider text-slate-400">Curriculum Target</span>
              <p className="text-sm font-bold text-slate-800 dark:text-white mt-1">
                {material.grade} · {material.subject}
              </p>
              <p className="text-[11px] text-indigo-600 dark:text-indigo-400 font-bold mt-1">
                {report.curriculumAlignment.framework} Framework ({report.curriculumAlignment.syllabusMatch} match)
              </p>
            </div>
          </div>

          <div className="p-4 bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800/60 rounded-2xl space-y-1">
            <p className="text-xs font-black text-indigo-900 dark:text-indigo-200 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-indigo-600" /> AI Pedagogical Assessment
            </p>
            <p className="text-xs text-indigo-800 dark:text-indigo-300 leading-relaxed">
              {report.summary}
            </p>
          </div>

          <div className="space-y-3">
            <h4 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-indigo-600" /> Source Readability & Quality Preflight
            </h4>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden bg-white dark:bg-slate-900">
              {report.rubricBreakdown.map((r, i) => (
                <div key={i} className="p-3.5 flex items-center justify-between text-xs gap-4">
                  <div className="flex-1">
                    <p className="font-bold text-slate-900 dark:text-white">{r.criterion}</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">{r.comment}</p>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <span className="font-black text-slate-900 dark:text-white">{r.score}</span>
                    <span className="text-slate-400">/{r.maxScore} pts</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="p-4 bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800 rounded-2xl space-y-2">
              <p className="font-black text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Pedagogical Strengths
              </p>
              <ul className="space-y-1.5 text-emerald-900 dark:text-emerald-200">
                {report.strengths.map((s, idx) => (
                  <li key={idx} className="flex items-start gap-1.5">
                    <span className="text-emerald-500 font-bold">•</span>
                    <span>{s}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="p-4 bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800 rounded-2xl space-y-2">
              <p className="font-black text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600" /> Actionable Improvements
              </p>
              <ul className="space-y-1.5 text-amber-900 dark:text-amber-200">
                {report.improvements.map((imp, idx) => (
                  <li key={idx} className="flex items-start gap-1.5">
                    <span className="text-amber-500 font-bold">•</span>
                    <span>{imp}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="text-[11px] text-slate-400 border-t border-slate-100 dark:border-slate-800 pt-3 flex items-center justify-between">
            <span>Evaluated by: {report.evaluatedBy}</span>
            <span>{new Date(report.evaluatedAt).toLocaleDateString()}</span>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/50 flex justify-end">
          <button
            onClick={onClose}
            className="px-5 py-2.5 bg-slate-900 dark:bg-white text-white dark:text-slate-900 rounded-xl text-xs font-black hover:opacity-90 transition-opacity"
          >
            Close Report
          </button>
        </div>
      </div>
    </div>
  );
};

// ── Component ──
interface Props {
  teacherName?: string;
  teacherId?: string;
  school?: string;
  onClose?: () => void;
}

export const TeacherMaterialUploadView: React.FC<Props> = ({
  teacherName = "Mwalimu",
  teacherId = "teacher_001",
  school = "My School",
  onClose,
}) => {
  const { isRegistered, role, teacherProfile } = useApp();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [droppedFile, setDroppedFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);

  // Auth Modals
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [showRegisterModal, setShowRegisterModal] = useState(false);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [subject, setSubject] = useState("");
  const [grade, setGrade] = useState("");
  const [materialType, setMaterialType] = useState<TeacherMaterial["materialType"]>("notes");
  const [visibility, setVisibility] = useState<TeacherMaterial["visibility"]>("school");
  const [tags, setTags] = useState("");

  const [uploading, setUploading] = useState(false);
  const [moderationStep, setModerationStep] = useState<string>("");
  const [uploadedMaterial, setUploadedMaterial] = useState<TeacherMaterial | null>(null);
  const [selectedReportMaterial, setSelectedReportMaterial] = useState<TeacherMaterial | null>(null);

  const activeTeacherId = teacherProfile?.id || teacherId;
  const activeTeacherName = teacherProfile?.name || teacherName;
  const activeSchool = teacherProfile?.schoolId || school;

  const [myMaterials, setMyMaterials] = useState<TeacherMaterial[]>(() =>
    teacherMaterialService.getAll().filter(m => m.teacherId === activeTeacherId)
  );

  React.useEffect(() => {
    let active = true;
    void teacherMaterialService.syncFromCloud({ teacherId: activeTeacherId }).then(list => {
      if (active) setMyMaterials(list);
    });
    return () => { active = false; };
  }, [activeTeacherId]);

  const isAuthenticatedTeacher = isRegistered && (role === UserRole.TEACHER || Boolean(teacherProfile?.id));

  const validateFile = (file: File): string | null => {
    const allowed = ["application/pdf","application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "application/vnd.ms-powerpoint",
      "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      "image/jpeg","image/png","image/webp","text/plain","application/zip"];
    if (!allowed.includes(file.type) && !file.name.endsWith(".pdf") && !file.name.endsWith(".docx")) {
      return "Unsupported file type. Please upload PDF, Word, PowerPoint, or image files.";
    }
    if (file.size > MAX_FILE_MB * 1024 * 1024) return `File too large. Maximum size is ${MAX_FILE_MB} MB.`;
    return null;
  };

  const acceptFile = useCallback((file: File) => {
    const err = validateFile(file);
    if (err) { setFileError(err); return; }
    setFileError(null);
    setDroppedFile(file);
    setTitle(prev => prev || file.name.replace(/\.[^.]+$/, "").replace(/[-_]/g, " "));
  }, []);

  const onDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault(); setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) acceptFile(file);
  };

  const handleUpload = async () => {
    if (!isAuthenticatedTeacher) {
      setShowLoginModal(true);
      return;
    }
    if (!droppedFile || !title.trim() || !subject || !grade) return;

    setUploading(true);
    setModerationStep("Scanning file and extracting metadata...");

    try {
      const base64 = await fileToBase64(droppedFile);

      setModerationStep("Checking source readability and academic relevance...");
      const report = await materialModerationEngineService.evaluateMaterial({
        title: title.trim(),
        description: description.trim(),
        subject,
        grade,
        materialType,
        fileName: droppedFile.name,
        fileSize: droppedFile.size,
        fileData: base64,
        fileType: droppedFile.type,
        tags: tags.split(",").map(t => t.trim()).filter(Boolean),
      });

      const material: TeacherMaterial = {
        id: `mat_${Date.now()}`,
        teacherId: activeTeacherId,
        teacherName: activeTeacherName,
        teacherEmail: teacherProfile?.email,
        school: activeSchool,
        title: title.trim(),
        description: description.trim(),
        subject,
        grade,
        materialType,
        visibility,
        fileName: droppedFile.name,
        fileType: droppedFile.type,
        fileSize: droppedFile.size,
        fileData: base64,
        uploadedAt: new Date().toISOString(),
        downloads: 0,
        tags: tags.split(",").map(t => t.trim()).filter(Boolean),
        moderationStatus: report.status,
        aiReport: report,
      };

      const saved = await teacherMaterialService.uploadToCloud(droppedFile, material);
      setUploadedMaterial(saved);
      setMyMaterials(teacherMaterialService.getAll().filter(m => m.teacherId === activeTeacherId));

      setDroppedFile(null);
      setTitle("");
      setDescription("");
      setSubject("");
      setGrade("");
      setTags("");
    } catch {
      setFileError("Upload and moderation failed. Please try again.");
    } finally {
      setUploading(false);
      setModerationStep("");
    }
  };

  const handleRegradeMaterial = async (mat: TeacherMaterial) => {
    try {
      const source = await teacherMaterialService.resolveFileBase64(mat);
      const report = await materialModerationEngineService.evaluateMaterial({
        title: mat.title,
        description: mat.description || "Comprehensive syllabus aligned notes with complete working and past questions.",
        subject: mat.subject,
        grade: mat.grade,
        materialType: mat.materialType,
        fileName: mat.fileName,
        fileSize: mat.fileSize,
        fileData: source.base64,
        fileType: source.mimeType,
        tags: mat.tags,
      });

      const updated: TeacherMaterial = {
        ...mat,
        moderationStatus: report.status,
        aiReport: report,
      };

      teacherMaterialService.save(updated);
      void (async () => {
        try {
          const { data: sessionData } = await supabase.auth.getSession();
          if (!sessionData?.session?.user?.id) return;
          await supabase
            .from("teacher_materials")
            .update({
              moderation_status: updated.moderationStatus,
              ai_report: updated.aiReport || null,
              updated_at: new Date().toISOString(),
            })
            .eq("id", updated.id);
        } catch {
          // Local copy updated above
        }
      })();
      setMyMaterials(teacherMaterialService.getAll().filter(m => m.teacherId === activeTeacherId));
      setSelectedReportMaterial(updated);
    } catch (e) {
      console.error("Re-grading failed:", e);
    }
  };

  const handleDelete = (id: string) => {
    if (!window.confirm("Remove this material from the platform?")) return;
    teacherMaterialService.delete(id);
    setMyMaterials(prev => prev.filter(m => m.id !== id));
  };

  const canSubmit = droppedFile && title.trim() && subject && grade && !uploading;

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <CloudUpload className="w-5 h-5 text-indigo-600" /> Upload Teaching Materials
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Share notes, past papers, and revision resources. AI checks source readability first; public materials still require human moderation.
          </p>
        </div>
        {onClose && (
          <button onClick={onClose} className="w-9 h-9 flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors">
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* ── AUTHENTICATION GATE IF NOT SIGNED IN AS A TEACHER ── */}
      {!isAuthenticatedTeacher && (
        <div className="p-6 bg-gradient-to-r from-indigo-50 to-purple-50 dark:from-indigo-950/40 dark:to-purple-950/30 border-2 border-indigo-200 dark:border-indigo-800 rounded-3xl flex flex-col md:flex-row items-center justify-between gap-6 shadow-sm">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl bg-indigo-600 flex items-center justify-center text-white shrink-0 shadow-md shadow-indigo-200 dark:shadow-none">
              <Lock className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                Teacher Sign In &amp; Registration Required
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 max-w-xl leading-relaxed">
                To safeguard curriculum quality and manage educator materials, all contributors must be logged in. New teachers can register for a free account in less than a minute.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 w-full md:w-auto shrink-0">
            <button
              onClick={() => setShowLoginModal(true)}
              className="flex-1 md:flex-initial px-5 py-2.5 rounded-xl bg-white dark:bg-slate-800 border-2 border-indigo-200 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300 text-xs font-black hover:bg-indigo-50 transition-colors"
            >
              Teacher Login
            </button>
            <button
              onClick={() => setShowRegisterModal(true)}
              className="flex-1 md:flex-initial px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black shadow-md shadow-indigo-200 dark:shadow-none transition-colors"
            >
              Register Account
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-8">
        {/* LEFT: Upload Form */}
        <div className="space-y-5">
          {/* Post-Upload AI Moderation Result Banner */}
          {uploadedMaterial && uploadedMaterial.aiReport && (
            <div className={`p-5 rounded-2xl border flex flex-col gap-3 animate-in fade-in duration-200 ${
              uploadedMaterial.moderationStatus === "APPROVED"
                ? "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800"
                : "bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800"
            }`}>
              <div className="flex items-start gap-3">
                {uploadedMaterial.moderationStatus === "APPROVED" ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                )}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-black text-slate-900 dark:text-white">
                      {uploadedMaterial.moderationStatus === "APPROVED"
                        ? "Human Moderation Approved: Grade " + uploadedMaterial.aiReport.grade + " (" + uploadedMaterial.aiReport.score + "%)"
                        : "AI Moderation Notice: Grade " + uploadedMaterial.aiReport.grade + " (" + uploadedMaterial.aiReport.score + "%)"}
                    </p>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      uploadedMaterial.moderationStatus === "APPROVED"
                        ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300"
                        : "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300"
                    }`}>
                      {uploadedMaterial.moderationStatus}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                    {uploadedMaterial.aiReport.summary}
                  </p>
                  <div className="flex items-center gap-3 mt-3">
                    <button
                      onClick={() => setSelectedReportMaterial(uploadedMaterial)}
                      className="text-xs font-black text-indigo-600 hover:text-indigo-800 dark:text-indigo-400 flex items-center gap-1 underline"
                    >
                      <Shield className="w-3.5 h-3.5" /> View Confidential AI Quality Report
                    </button>
                    <button
                      onClick={() => setUploadedMaterial(null)}
                      className="text-xs font-bold text-slate-400 hover:text-slate-600"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Drop zone */}
          <div
            onDrop={onDrop}
            onDragOver={e => { e.preventDefault(); setIsDragging(true); }}
            onDragLeave={() => setIsDragging(false)}
            onClick={() => !droppedFile && fileInputRef.current?.click()}
            className={`relative border-2 border-dashed rounded-2xl transition-all ${
              droppedFile
                ? "cursor-default border-emerald-400 bg-emerald-50/50 dark:bg-emerald-950/10"
                : "cursor-pointer " + (isDragging ? "border-indigo-500 bg-indigo-50 dark:bg-indigo-950/20 scale-[1.01]" : "border-slate-300 dark:border-slate-700 hover:border-indigo-400 hover:bg-indigo-50/30")
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              className="hidden"
              accept=".pdf,.doc,.docx,.ppt,.pptx,.jpg,.jpeg,.png,.webp,.txt"
              onChange={e => { const f = e.target.files?.[0]; if (f) acceptFile(f); }}
            />
            {droppedFile ? (
              <div className="p-5">
                <div className="flex items-center gap-3 p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl">
                  <span className="text-2xl">{getFileEmoji(droppedFile.type)}</span>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{droppedFile.name}</p>
                    <p className="text-[11px] text-slate-500">{formatFileSize(droppedFile.size)}</p>
                  </div>
                  <button
                    onClick={e => { e.stopPropagation(); setDroppedFile(null); setFileError(null); }}
                    className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-red-100 text-slate-400 hover:text-red-500 transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ) : (
              <div className="py-12 px-6 flex flex-col items-center gap-3 text-center">
                <div className="w-14 h-14 rounded-2xl bg-indigo-100 dark:bg-indigo-900/30 flex items-center justify-center">
                  <Upload className="w-6 h-6 text-indigo-600" />
                </div>
                <div>
                  <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
                    Drop notes or exam paper here, or <span className="text-indigo-600">browse</span>
                  </p>
                  <p className="text-xs text-slate-400 mt-1">PDF, Word, PowerPoint, Images — max {MAX_FILE_MB} MB</p>
                </div>
              </div>
            )}
          </div>

          {fileError && (
            <div className="flex items-center gap-2 p-3 bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-800 rounded-xl text-xs text-red-600 font-medium">
              <AlertCircle className="w-4 h-4 flex-shrink-0" /> {fileError}
            </div>
          )}

          {/* Details Card */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4 shadow-sm">
            <h3 className="text-sm font-black text-slate-900 dark:text-white">Material Details &amp; Curriculum Alignment</h3>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Title *</label>
              <input
                value={title}
                onChange={e => setTitle(e.target.value)}
                placeholder="e.g. Form 4 Biology — Genetics &amp; Heredity Complete Notes"
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Description</label>
              <textarea
                value={description}
                onChange={e => setDescription(e.target.value)}
                rows={2}
                placeholder="Key sub-topics covered, practical experiments, or student revision hints…"
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Subject *</label>
                <div className="relative">
                  <select
                    value={subject}
                    onChange={e => setSubject(e.target.value)}
                    className="w-full appearance-none px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="">Select subject</option>
                    {SUBJECTS.map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                  <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Grade / Form *</label>
                <div className="relative">
                  <select
                    value={grade}
                    onChange={e => setGrade(e.target.value)}
                    className="w-full appearance-none px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="">Select grade</option>
                    {GRADES.map(g => <option key={g} value={g}>{g}</option>)}
                  </select>
                  <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">Material Type</label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {MATERIAL_TYPES.map(type => {
                  const Icon = type.icon;
                  const isSelected = materialType === type.value;
                  return (
                    <button
                      key={type.value}
                      onClick={() => setMaterialType(type.value as TeacherMaterial["materialType"])}
                      className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-bold transition-all ${
                        isSelected
                          ? "border-indigo-500 bg-indigo-50 dark:bg-indigo-950/30 text-indigo-700 dark:text-indigo-300"
                          : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:border-indigo-300"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 flex-shrink-0" />
                      <span className="truncate">{type.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Tags <span className="font-normal text-slate-400">(comma-separated)</span>
              </label>
              <input
                value={tags}
                onChange={e => setTags(e.target.value)}
                placeholder="e.g. KCSE, 2024, Paper 2, Mendelian Genetics"
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          {/* Visibility */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3 shadow-sm">
            <h3 className="text-sm font-black text-slate-900 dark:text-white">Audience Visibility</h3>
            {VISIBILITY_OPTIONS.map(opt => {
              const Icon = opt.icon;
              return (
                <label
                  key={opt.value}
                  className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                    visibility === opt.value
                      ? "border-indigo-500 bg-indigo-50 dark:bg-indigo-950/20"
                      : "border-slate-200 dark:border-slate-700 hover:border-indigo-300"
                  }`}
                >
                  <input
                    type="radio"
                    name="visibility"
                    value={opt.value}
                    checked={visibility === opt.value}
                    onChange={() => setVisibility(opt.value)}
                    className="mt-0.5 accent-indigo-600"
                  />
                  <Icon className={`w-4 h-4 flex-shrink-0 mt-0.5 ${visibility === opt.value ? "text-indigo-600" : "text-slate-400"}`} />
                  <div>
                    <p className={`text-xs font-bold ${visibility === opt.value ? "text-indigo-700 dark:text-indigo-300" : "text-slate-700 dark:text-slate-300"}`}>{opt.label}</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">{opt.desc}</p>
                  </div>
                </label>
              );
            })}
          </div>

          {/* Submit Button */}
          <button
            onClick={handleUpload}
            disabled={!canSubmit}
            className="w-full py-3.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-2xl text-sm font-black transition-colors flex items-center justify-center gap-2 shadow-lg shadow-indigo-200 dark:shadow-none"
          >
            {uploading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{moderationStep || "Evaluating source…"}</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>Run AI Review &amp; Publish Material</span>
              </>
            )}
          </button>
          {!droppedFile && <p className="text-center text-xs text-slate-400">Select file above to start AI review</p>}
        </div>

        {/* RIGHT: My Uploads & AI Quality Badges */}
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                My Materials &amp; AI Grades
              </h3>
              <span className="px-2.5 py-0.5 bg-indigo-100 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300 text-xs font-bold rounded-full">
                {myMaterials.length}
              </span>
            </div>
            {myMaterials.length === 0 ? (
              <div className="py-14 flex flex-col items-center gap-3 text-center px-6">
                <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                  <CloudUpload className="w-5 h-5 text-slate-400" />
                </div>
                <p className="text-xs font-bold text-slate-500">Nothing uploaded yet</p>
                <p className="text-[11px] text-slate-400">
                  Approved materials are published directly to students in the Revision Hub.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[600px] overflow-y-auto">
                {myMaterials.map(mat => {
                  const typeInfo = MATERIAL_TYPES.find(t => t.value === mat.materialType);
                  const Icon = typeInfo?.icon || File;
                  const isApproved = mat.moderationStatus === "APPROVED";
                  const report = mat.aiReport;

                  return (
                    <div key={mat.id} className="p-4 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors group">
                      <div className="flex items-start gap-3">
                        <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${typeInfo?.color || "bg-slate-100 text-slate-600"}`}>
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{mat.title}</p>
                          <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                            <span className="text-[10px] text-slate-400">{mat.subject} · {mat.grade}</span>

                            {/* AI Grade Badge */}
                            {report ? (
                              <button
                                onClick={() => setSelectedReportMaterial(mat)}
                                className={`text-[10px] font-black px-2 py-0.5 rounded-full inline-flex items-center gap-1 transition-transform hover:scale-105 ${
                                  isApproved
                                    ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300"
                                    : "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300"
                                }`}
                              >
                                <Award className="w-3 h-3" />
                                Grade {report.grade} ({report.score}%)
                              </button>
                            ) : (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                                {mat.moderationStatus}
                              </span>
                            )}

                            <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${
                              mat.visibility === "public" ? "bg-emerald-100 text-emerald-700" :
                              mat.visibility === "school" ? "bg-blue-100 text-blue-700" :
                              "bg-slate-100 text-slate-600"
                            }`}>
                              {mat.visibility === "public" ? "🌍 Public" : mat.visibility === "school" ? "🏫 School" : "👥 Class"}
                            </span>
                          </div>

                          <div className="flex items-center gap-3 mt-2 flex-wrap">
                            {report && (
                              <button
                                onClick={() => setSelectedReportMaterial(mat)}
                                className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1"
                              >
                                <Shield className="w-3.5 h-3.5" /> View AI Report
                              </button>
                            )}
                            {!isApproved && (
                              <button
                                onClick={() => handleRegradeMaterial(mat)}
                                className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-1 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded-md"
                              >
                                <Sparkles className="w-3 h-3" /> Re-Grade with AI
                              </button>
                            )}
                          </div>
                        </div>
                        <button
                          onClick={() => handleDelete(mat.id)}
                          className="opacity-0 group-hover:opacity-100 w-7 h-7 flex items-center justify-center rounded-lg hover:bg-red-50 dark:hover:bg-red-900/20 text-slate-300 hover:text-red-500 transition-all"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* AI Moderation Information Card */}
          <div className="bg-gradient-to-br from-indigo-600 to-purple-700 rounded-2xl p-5 text-white space-y-3 shadow-sm">
            <p className="text-xs font-black uppercase tracking-widest text-indigo-200 flex items-center gap-1.5">
              <Shield className="w-4 h-4" /> AI Quality Standards
            </p>
            <ul className="space-y-2 text-xs text-indigo-100">
              {[
                "Every upload is source-checked, then held for human moderation",
                "Quality score >= 70% automatically unlocks student visibility",
                "Detailed rubric feedback helps you polish study materials",
                "Results are strictly private to you and platform moderators",
              ].map((tip, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="text-indigo-300 flex-shrink-0">›</span>
                  <span>{tip}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* AI Moderation Report Modal for Teacher */}
      {selectedReportMaterial && (
        <AIModerationReportModal
          material={selectedReportMaterial}
          onClose={() => setSelectedReportMaterial(null)}
        />
      )}

      {/* Auth Modals for Teacher Login / Registration */}
      <LoginModal
        isOpen={showLoginModal}
        onClose={() => setShowLoginModal(false)}
        onSuccess={() => setShowLoginModal(false)}
        onSwitchToRegister={() => {
          setShowLoginModal(false);
          setShowRegisterModal(true);
        }}
      />
      <RegistrationModal
        isOpen={showRegisterModal}
        onClose={() => setShowRegisterModal(false)}
        onSuccess={() => setShowRegisterModal(false)}
        onSwitchToLogin={() => {
          setShowRegisterModal(false);
          setShowLoginModal(true);
        }}
        initialRole="TEACHER"
      />
    </div>
  );
};

export default TeacherMaterialUploadView;
