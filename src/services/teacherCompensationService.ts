import { supabase } from '../lib/supabase';

export interface UsageEvent {
  id: string;
  materialId: string;
  teacherId: string;
  studentId: string;
  eventType: 'VIEW' | 'DOWNLOAD' | 'DOC_CHAT' | 'QUIZ_ATTEMPT' | 'FLASHCARD_SESSION' | 'STUDY_MINUTES';
  points: number;
  timestamp: string;
  monthKey: string; // e.g. "2026-08"
}

export interface TeacherMonthlySettlement {
  id: string;
  monthKey: string; // e.g. "2026-08"
  monthName: string; // e.g. "August 2026"
  teacherId: string;
  teacherName: string;
  phone: string;
  totalPlatformCollectionsKes: number;
  totalEducatorPoolKes: number; // 60% of total
  platformFeePoolKes: number; // 40% of total
  teacherUsagePoints: number;
  totalPlatformUsagePoints: number;
  earnedPercentage: number;
  earnedAmountKes: number;
  payoutStatus: 'ACCRUED' | 'SCHEDULED' | 'DISBURSED';
  mpesaReceiptNumber?: string;
  disbursedAt?: string;
}

export interface MaterialUsageStats {
  materialId: string;
  title: string;
  subject: string;
  grade: string;
  views: number;
  downloads: number;
  docChats: number;
  quizAttempts: number;
  totalPoints: number;
  estimatedEarningsKes: number;
  qualityMultiplier: number;
  averageRating: number | null;
}

export interface TeacherCompensationOverview {
  teacherId: string;
  teacherName: string;
  currentMonthKey: string;
  currentMonthName: string;
  currentGrossCollectionsKes: number;
  currentEducatorPoolKes: number; // 60%
  teacherCurrentPoints: number;
  totalPlatformPoints: number;
  estimatedCurrentEarningsKes: number;
  lifetimeEarningsKes: number;
  totalDownloads: number;
  totalViews: number;
  totalInteractiveSessions: number;
  materialBreakdowns: MaterialUsageStats[];
  settlementHistory: TeacherMonthlySettlement[];
  monthlyCollectionsSource?: 'CLOUD' | 'LOCAL_ESTIMATE';
}

const USAGE_EVENTS_KEY = 'soma_teacher_usage_events';
const MONTHLY_SETTLEMENTS_KEY = 'soma_teacher_monthly_settlements';
const MONTHLY_GROSS_COLLECTIONS_KEY = 'soma_platform_monthly_collections';
const MONTHLY_COLLECTIONS_SOURCE_KEY = 'soma_platform_monthly_collections_source';
const MATERIAL_RATINGS_STORAGE_KEY = 'soma_teacher_material_ratings';

const getMaterialRatingQuality = (
  materialId: string
): { averageRating: number | null; totalRatings: number; multiplier: number } => {
  try {
    const raw = localStorage.getItem(MATERIAL_RATINGS_STORAGE_KEY);
    if (!raw) return { averageRating: null, totalRatings: 0, multiplier: 1.0 };
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return { averageRating: null, totalRatings: 0, multiplier: 1.0 };
    const matching = parsed.filter((r: any) => r && r.materialId === materialId && Number.isFinite(Number(r.stars)));
    if (matching.length === 0) return { averageRating: null, totalRatings: 0, multiplier: 1.0 };
    const sum = matching.reduce((acc: number, r: any) => acc + Number(r.stars), 0);
    const averageRating = Number((sum / matching.length).toFixed(1));
    return {
      averageRating,
      totalRatings: matching.length,
      multiplier: averageRating >= 4.5 ? 1.25 : 1.0,
    };
  } catch {
    return { averageRating: null, totalRatings: 0, multiplier: 1.0 };
  }
};

const escapeCsvField = (value: string | number | null | undefined): string => {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

const toSettlementDbRow = (s: TeacherMonthlySettlement) => ({
  id: s.id,
  month_key: s.monthKey,
  month_name: s.monthName,
  teacher_id: s.teacherId,
  teacher_name: s.teacherName,
  phone: s.phone,
  total_platform_collections_kes: s.totalPlatformCollectionsKes,
  total_educator_pool_kes: s.totalEducatorPoolKes,
  platform_fee_pool_kes: s.platformFeePoolKes,
  teacher_usage_points: s.teacherUsagePoints,
  total_platform_usage_points: s.totalPlatformUsagePoints,
  earned_percentage: s.earnedPercentage,
  earned_amount_kes: s.earnedAmountKes,
  payout_status: s.payoutStatus,
  mpesa_receipt_number: s.mpesaReceiptNumber || null,
  disbursed_at: s.disbursedAt || null,
});

// Standard Point Weights
export const USAGE_POINTS = {
  VIEW: 5,
  DOWNLOAD: 15,
  DOC_CHAT: 10,
  QUIZ_ATTEMPT: 20,
  FLASHCARD_SESSION: 15,
  STUDY_MINUTES: 5, // Per 5 minutes
};

const SEED_MONTHLY_COLLECTIONS: Record<string, number> = {
  '2026-07': 350000,
  '2026-08': 420000,
};

const SEED_USAGE_EVENTS: UsageEvent[] = [
  { id: 'ue_1', materialId: 'mat_01', teacherId: 'teacher_kamau', studentId: 'stu_101', eventType: 'DOWNLOAD', points: 15, timestamp: '2026-08-10T10:00:00Z', monthKey: '2026-08' },
  { id: 'ue_2', materialId: 'mat_01', teacherId: 'teacher_kamau', studentId: 'stu_102', eventType: 'QUIZ_ATTEMPT', points: 20, timestamp: '2026-08-11T11:30:00Z', monthKey: '2026-08' },
  { id: 'ue_3', materialId: 'mat_01', teacherId: 'teacher_kamau', studentId: 'stu_103', eventType: 'DOC_CHAT', points: 10, timestamp: '2026-08-12T14:15:00Z', monthKey: '2026-08' },
  { id: 'ue_4', materialId: 'mat_02', teacherId: 'teacher_kamau', studentId: 'stu_104', eventType: 'VIEW', points: 5, timestamp: '2026-08-14T09:00:00Z', monthKey: '2026-08' },
  { id: 'ue_5', materialId: 'mat_02', teacherId: 'teacher_kamau', studentId: 'stu_105', eventType: 'FLASHCARD_SESSION', points: 15, timestamp: '2026-08-15T16:20:00Z', monthKey: '2026-08' },
  { id: 'ue_6', materialId: 'mat_ext', teacherId: 'teacher_other', studentId: 'stu_106', eventType: 'DOWNLOAD', points: 15, timestamp: '2026-08-15T18:00:00Z', monthKey: '2026-08' },
  { id: 'ue_7', materialId: 'mat_ext', teacherId: 'teacher_other', studentId: 'stu_107', eventType: 'QUIZ_ATTEMPT', points: 20, timestamp: '2026-08-16T12:00:00Z', monthKey: '2026-08' },
];

const SEED_SETTLEMENTS: TeacherMonthlySettlement[] = [
  {
    id: 'set_2026_07_kamau',
    monthKey: '2026-07',
    monthName: 'July 2026',
    teacherId: 'teacher_kamau',
    teacherName: 'Mwalimu Kamau',
    phone: '254712345678',
    totalPlatformCollectionsKes: 350000,
    totalEducatorPoolKes: 210000, // 60%
    platformFeePoolKes: 140000, // 40%
    teacherUsagePoints: 480,
    totalPlatformUsagePoints: 3200,
    earnedPercentage: 15.0,
    earnedAmountKes: 31500,
    payoutStatus: 'DISBURSED',
    mpesaReceiptNumber: 'QA98DF76MN',
    disbursedAt: '2026-08-02T10:15:00Z',
  },
];

export const teacherCompensationService = {
  getCurrentMonthKey(): string {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    return `${year}-${month}`;
  },

  getCurrentMonthName(): string {
    return new Date().toLocaleString('default', { month: 'long', year: 'numeric' });
  },

  getMonthlyGrossCollections(monthKey: string): number {
    try {
      const stored = localStorage.getItem(MONTHLY_GROSS_COLLECTIONS_KEY);
      const collections: Record<string, number> = stored ? JSON.parse(stored) : SEED_MONTHLY_COLLECTIONS;
      return collections[monthKey] ?? 450000;
    } catch {
      return 450000;
    }
  },

  getMonthlyCollectionsSource(monthKey: string): 'CLOUD' | 'LOCAL_ESTIMATE' {
    try {
      const stored = localStorage.getItem(MONTHLY_COLLECTIONS_SOURCE_KEY);
      const map: Record<string, 'CLOUD' | 'LOCAL_ESTIMATE'> = stored ? JSON.parse(stored) : {};
      return map[monthKey] === 'CLOUD' ? 'CLOUD' : 'LOCAL_ESTIMATE';
    } catch {
      return 'LOCAL_ESTIMATE';
    }
  },

  async fetchMonthlyGrossCollectionsFromCloud(monthKey?: string): Promise<{
    grossCollectionsKes: number;
    educatorPoolKes: number;
    platformFeeKes: number;
    paidTransactionCount: number;
    source: 'CLOUD' | 'LOCAL_ESTIMATE';
  }> {
    const key = monthKey || this.getCurrentMonthKey();
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      if (sessionData?.session?.user?.id) {
        const { data, error } = await supabase.rpc('get_monthly_platform_collections', {
          p_month_key: key,
        });
        const row = Array.isArray(data) ? data[0] : data;
        if (!error && row && row.gross_collections_kes !== undefined) {
          const gross = Number(row.gross_collections_kes || 0);
          try {
            const stored = localStorage.getItem(MONTHLY_GROSS_COLLECTIONS_KEY);
            const collections: Record<string, number> = stored ? JSON.parse(stored) : { ...SEED_MONTHLY_COLLECTIONS };
            collections[key] = gross;
            localStorage.setItem(MONTHLY_GROSS_COLLECTIONS_KEY, JSON.stringify(collections));

            const srcStored = localStorage.getItem(MONTHLY_COLLECTIONS_SOURCE_KEY);
            const srcMap: Record<string, 'CLOUD' | 'LOCAL_ESTIMATE'> = srcStored ? JSON.parse(srcStored) : {};
            srcMap[key] = 'CLOUD';
            localStorage.setItem(MONTHLY_COLLECTIONS_SOURCE_KEY, JSON.stringify(srcMap));
          } catch {
            // ignore storage quota
          }
          return {
            grossCollectionsKes: gross,
            educatorPoolKes: Number(row.educator_pool_kes ?? gross * 0.60),
            platformFeeKes: Number(row.platform_fee_kes ?? gross * 0.40),
            paidTransactionCount: Number(row.paid_transaction_count || 0),
            source: 'CLOUD',
          };
        }
      }
    } catch {
      // Fallback to local estimate below
    }

    const gross = this.getMonthlyGrossCollections(key);
    return {
      grossCollectionsKes: gross,
      educatorPoolKes: Math.round(gross * 0.60),
      platformFeeKes: Math.round(gross * 0.40),
      paidTransactionCount: 0,
      source: 'LOCAL_ESTIMATE',
    };
  },

  getAllUsageEvents(): UsageEvent[] {
    try {
      const stored = localStorage.getItem(USAGE_EVENTS_KEY);
      if (stored) return JSON.parse(stored);
      localStorage.setItem(USAGE_EVENTS_KEY, JSON.stringify(SEED_USAGE_EVENTS));
      return SEED_USAGE_EVENTS;
    } catch {
      return SEED_USAGE_EVENTS;
    }
  },

  recordUsageEvent(
    materialId: string,
    teacherId: string,
    studentId: string,
    eventType: UsageEvent['eventType'],
    customPoints?: number
  ): UsageEvent {
    const monthKey = this.getCurrentMonthKey();
    const points = customPoints ?? USAGE_POINTS[eventType] ?? 5;
    const newEvent: UsageEvent = {
      id: `ue_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
      materialId,
      teacherId,
      studentId: studentId || 'anonymous_student',
      eventType,
      points,
      timestamp: new Date().toISOString(),
      monthKey,
    };

    const events = this.getAllUsageEvents();
    events.push(newEvent);
    localStorage.setItem(USAGE_EVENTS_KEY, JSON.stringify(events));

    void (async () => {
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        if (!sessionData?.session?.user?.id) return;
        await supabase.from('teacher_material_usage_events').insert({
          id: newEvent.id,
          material_id: newEvent.materialId,
          teacher_id: newEvent.teacherId,
          student_id: newEvent.studentId,
          event_type: newEvent.eventType,
          points: newEvent.points,
          month_key: newEvent.monthKey,
          created_at: newEvent.timestamp,
        });
      } catch {
        // Offline / unauthenticated fallback handled by localStorage
      }
    })();

    return newEvent;
  },

  async syncFromCloud(teacherId?: string): Promise<void> {
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData?.session?.user?.id) return;

      let eventsQuery = supabase
        .from('teacher_material_usage_events')
        .select('*')
        .order('created_at', { ascending: false });
      if (teacherId) {
        eventsQuery = eventsQuery.eq('teacher_id', teacherId);
      }
      const { data: eventRows, error: eventsError } = await eventsQuery;
      if (!eventsError && Array.isArray(eventRows)) {
        const localEvents = this.getAllUsageEvents();
        const eventById = new Map<string, UsageEvent>();
        for (const e of localEvents) eventById.set(e.id, e);
        for (const row of eventRows) {
          eventById.set(row.id, {
            id: row.id,
            materialId: row.material_id,
            teacherId: row.teacher_id,
            studentId: row.student_id,
            eventType: row.event_type,
            points: Number(row.points),
            timestamp: row.created_at,
            monthKey: row.month_key,
          });
        }
        localStorage.setItem(USAGE_EVENTS_KEY, JSON.stringify(Array.from(eventById.values())));
      }

      let settlementsQuery = supabase
        .from('teacher_monthly_settlements')
        .select('*')
        .order('created_at', { ascending: false });
      if (teacherId) {
        settlementsQuery = settlementsQuery.eq('teacher_id', teacherId);
      }
      const { data: settlementRows, error: settlementsError } = await settlementsQuery;
      if (!settlementsError && Array.isArray(settlementRows)) {
        const localSettlements = this.getSettlements();
        const settlementById = new Map<string, TeacherMonthlySettlement>();
        for (const s of localSettlements) settlementById.set(s.id, s);
        for (const row of settlementRows) {
          settlementById.set(row.id, {
            id: row.id,
            monthKey: row.month_key,
            monthName: row.month_name,
            teacherId: row.teacher_id,
            teacherName: row.teacher_name,
            phone: row.phone,
            totalPlatformCollectionsKes: Number(row.total_platform_collections_kes),
            totalEducatorPoolKes: Number(row.total_educator_pool_kes),
            platformFeePoolKes: Number(row.platform_fee_pool_kes),
            teacherUsagePoints: Number(row.teacher_usage_points),
            totalPlatformUsagePoints: Number(row.total_platform_usage_points),
            earnedPercentage: Number(row.earned_percentage),
            earnedAmountKes: Number(row.earned_amount_kes),
            payoutStatus: row.payout_status,
            mpesaReceiptNumber: row.mpesa_receipt_number || undefined,
            disbursedAt: row.disbursed_at || undefined,
          });
        }
        localStorage.setItem(
          MONTHLY_SETTLEMENTS_KEY,
          JSON.stringify(Array.from(settlementById.values()))
        );
      }

      await this.fetchMonthlyGrossCollectionsFromCloud();
    } catch {
      // Retain localStorage snapshot when cloud sync is unavailable
    }
  },

  getSettlements(): TeacherMonthlySettlement[] {
    try {
      const stored = localStorage.getItem(MONTHLY_SETTLEMENTS_KEY);
      if (stored) return JSON.parse(stored);
      localStorage.setItem(MONTHLY_SETTLEMENTS_KEY, JSON.stringify(SEED_SETTLEMENTS));
      return SEED_SETTLEMENTS;
    } catch {
      return SEED_SETTLEMENTS;
    }
  },

  /**
   * Calculates comprehensive 60/40 usage pool breakdown for a specific teacher
   */
  getTeacherOverview(teacherId: string, teacherName = 'Educator'): TeacherCompensationOverview {
    const currentMonthKey = this.getCurrentMonthKey();
    const currentMonthName = this.getCurrentMonthName();
    const grossCollections = this.getMonthlyGrossCollections(currentMonthKey);
    const educatorPool = grossCollections * 0.60; // 60% to teachers

    const effectivePoints = (ev: UsageEvent) =>
      Math.round(ev.points * getMaterialRatingQuality(ev.materialId).multiplier);

    const allEvents = this.getAllUsageEvents();
    const currentMonthEvents = allEvents.filter(e => e.monthKey === currentMonthKey);
    const teacherEvents = currentMonthEvents.filter(e => e.teacherId === teacherId);

    const totalPlatformPoints = Math.max(1, currentMonthEvents.reduce((sum, e) => sum + effectivePoints(e), 0));
    const teacherCurrentPoints = teacherEvents.reduce((sum, e) => sum + effectivePoints(e), 0);

    const teacherSharePercent = teacherCurrentPoints / totalPlatformPoints;
    const estimatedCurrentEarningsKes = Math.round(educatorPool * teacherSharePercent);

    // Lifetime historical settlements
    const settlements = this.getSettlements().filter(s => s.teacherId === teacherId);
    const historicalDisbursed = settlements
      .filter(s => s.payoutStatus === 'DISBURSED')
      .reduce((sum, s) => sum + s.earnedAmountKes, 0);
    const lifetimeEarningsKes = historicalDisbursed + estimatedCurrentEarningsKes;

    // Aggregates
    const allTeacherEvents = allEvents.filter(e => e.teacherId === teacherId);
    const totalDownloads = allTeacherEvents.filter(e => e.eventType === 'DOWNLOAD').length;
    const totalViews = allTeacherEvents.filter(e => e.eventType === 'VIEW').length;
    const totalInteractiveSessions = allTeacherEvents.filter(
      e => e.eventType === 'DOC_CHAT' || e.eventType === 'QUIZ_ATTEMPT' || e.eventType === 'FLASHCARD_SESSION'
    ).length;

    // Per-material statistics
    const materialMap: Record<string, { views: number; downloads: number; docChats: number; quizAttempts: number; points: number }> = {};
    for (const ev of allTeacherEvents) {
      if (!materialMap[ev.materialId]) {
        materialMap[ev.materialId] = { views: 0, downloads: 0, docChats: 0, quizAttempts: 0, points: 0 };
      }
      if (ev.eventType === 'VIEW') materialMap[ev.materialId].views++;
      if (ev.eventType === 'DOWNLOAD') materialMap[ev.materialId].downloads++;
      if (ev.eventType === 'DOC_CHAT') materialMap[ev.materialId].docChats++;
      if (ev.eventType === 'QUIZ_ATTEMPT' || ev.eventType === 'FLASHCARD_SESSION') materialMap[ev.materialId].quizAttempts++;
      materialMap[ev.materialId].points += effectivePoints(ev);
    }

    const materialBreakdowns: MaterialUsageStats[] = Object.keys(materialMap).map(matId => {
      const stats = materialMap[matId];
      const quality = getMaterialRatingQuality(matId);
      const matShare = teacherCurrentPoints > 0 ? stats.points / teacherCurrentPoints : 0;
      return {
        materialId: matId,
        title: `Resource #${matId}`,
        subject: 'General',
        grade: 'Secondary',
        views: stats.views,
        downloads: stats.downloads,
        docChats: stats.docChats,
        quizAttempts: stats.quizAttempts,
        totalPoints: stats.points,
        estimatedEarningsKes: Math.round(estimatedCurrentEarningsKes * matShare),
        qualityMultiplier: quality.multiplier,
        averageRating: quality.averageRating,
      };
    });

    return {
      teacherId,
      teacherName,
      currentMonthKey,
      currentMonthName,
      currentGrossCollectionsKes: grossCollections,
      currentEducatorPoolKes: educatorPool,
      teacherCurrentPoints,
      totalPlatformPoints,
      estimatedCurrentEarningsKes,
      lifetimeEarningsKes,
      totalDownloads,
      totalViews,
      totalInteractiveSessions,
      materialBreakdowns,
      settlementHistory: settlements,
      monthlyCollectionsSource: this.getMonthlyCollectionsSource(currentMonthKey),
    };
  },

  /**
   * Triggers or simulates monthly settlement run (60% to teachers via M-Pesa)
   */
  processMonthlyPayout(teacherId: string, phone: string, teacherName = 'Educator'): TeacherMonthlySettlement {
    const currentMonthKey = this.getCurrentMonthKey();
    const overview = this.getTeacherOverview(teacherId, teacherName);

    const newSettlement: TeacherMonthlySettlement = {
      id: `set_${currentMonthKey}_${teacherId}_${Date.now()}`,
      monthKey: currentMonthKey,
      monthName: overview.currentMonthName,
      teacherId,
      teacherName,
      phone: phone || '254700000000',
      totalPlatformCollectionsKes: overview.currentGrossCollectionsKes,
      totalEducatorPoolKes: overview.currentEducatorPoolKes,
      platformFeePoolKes: overview.currentGrossCollectionsKes * 0.40,
      teacherUsagePoints: overview.teacherCurrentPoints,
      totalPlatformUsagePoints: overview.totalPlatformPoints,
      earnedPercentage: Number(((overview.teacherCurrentPoints / overview.totalPlatformPoints) * 100).toFixed(2)),
      earnedAmountKes: overview.estimatedCurrentEarningsKes,
      payoutStatus: 'DISBURSED',
      mpesaReceiptNumber: `SOMA${Math.floor(100000 + Math.random() * 900000)}KE`,
      disbursedAt: new Date().toISOString(),
    };

    const settlements = this.getSettlements();
    settlements.unshift(newSettlement);
    localStorage.setItem(MONTHLY_SETTLEMENTS_KEY, JSON.stringify(settlements));

    void (async () => {
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        if (!sessionData?.session?.user?.id) return;
        await supabase.from('teacher_monthly_settlements').upsert(toSettlementDbRow(newSettlement));
      } catch {
        // Offline / unauthenticated fallback handled by localStorage
      }
    })();

    return newSettlement;
  },

  /**
   * Executes platform-wide 60/40 monthly settlement across all active teachers
   */
  runPlatformMonthlySettlement(targetMonthKey?: string): {
    settlements: TeacherMonthlySettlement[];
    totalEducatorDisbursedKes: number;
    totalPlatformFeesKes: number;
    teacherCount: number;
  } {
    const monthKey = targetMonthKey || this.getCurrentMonthKey();
    const grossCollections = this.getMonthlyGrossCollections(monthKey);
    const educatorPool = grossCollections * 0.60;
    const platformFees = grossCollections * 0.40;

    const effectivePoints = (ev: UsageEvent) =>
      Math.round(ev.points * getMaterialRatingQuality(ev.materialId).multiplier);

    const allEvents = this.getAllUsageEvents().filter(e => e.monthKey === monthKey);
    const totalPlatformPoints = Math.max(1, allEvents.reduce((sum, e) => sum + effectivePoints(e), 0));

    // Group effective points by teacherId
    const teacherPointsMap: Record<string, number> = {};
    for (const ev of allEvents) {
      teacherPointsMap[ev.teacherId] = (teacherPointsMap[ev.teacherId] || 0) + effectivePoints(ev);
    }

    const uniqueTeachers = Object.keys(teacherPointsMap);
    const newSettlements: TeacherMonthlySettlement[] = uniqueTeachers.map(teacherId => {
      const pts = teacherPointsMap[teacherId];
      const share = pts / totalPlatformPoints;
      const amount = Math.round(educatorPool * share);

      return {
        id: `set_batch_${monthKey}_${teacherId}_${Date.now()}`,
        monthKey,
        monthName: this.getCurrentMonthName(),
        teacherId,
        teacherName: `Mwalimu (${teacherId.replace('teacher_', '')})`,
        phone: '2547' + Math.floor(10000000 + Math.random() * 90000000),
        totalPlatformCollectionsKes: grossCollections,
        totalEducatorPoolKes: educatorPool,
        platformFeePoolKes: platformFees,
        teacherUsagePoints: pts,
        totalPlatformUsagePoints: totalPlatformPoints,
        earnedPercentage: Number((share * 100).toFixed(2)),
        earnedAmountKes: amount,
        payoutStatus: 'DISBURSED',
        mpesaReceiptNumber: `SOMA${Math.floor(100000 + Math.random() * 900000)}KE`,
        disbursedAt: new Date().toISOString(),
      };
    });

    const existingSettlements = this.getSettlements();
    const combined = [...newSettlements, ...existingSettlements];
    localStorage.setItem(MONTHLY_SETTLEMENTS_KEY, JSON.stringify(combined));

    if (newSettlements.length > 0) {
      void (async () => {
        try {
          const { data: sessionData } = await supabase.auth.getSession();
          if (!sessionData?.session?.user?.id) return;
          await supabase
            .from('teacher_monthly_settlements')
            .upsert(newSettlements.map(toSettlementDbRow));
        } catch {
          // Offline / unauthenticated fallback handled by localStorage
        }
      })();
    }

    const totalEducatorDisbursedKes = newSettlements.reduce((sum, s) => sum + s.earnedAmountKes, 0);

    return {
      settlements: newSettlements,
      totalEducatorDisbursedKes,
      totalPlatformFeesKes: platformFees,
      teacherCount: newSettlements.length,
    };
  },

  /**
   * Attempts server-side 60/40 settlement via Supabase RPC (admin only),
   * falling back cleanly to local simulation when offline/unauthenticated.
   */
  async runServerMonthlySettlement(targetMonthKey?: string): Promise<{
    settlements: TeacherMonthlySettlement[];
    totalEducatorDisbursedKes: number;
    totalPlatformFeesKes: number;
    teacherCount: number;
    source: 'SERVER_RPC' | 'LOCAL_SIMULATION';
  }> {
    const monthKey = targetMonthKey || this.getCurrentMonthKey();
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      if (sessionData?.session?.user?.id) {
        const { data, error } = await supabase.rpc('run_monthly_teacher_settlement', {
          p_month_key: monthKey,
        });
        if (!error && Array.isArray(data)) {
          const mapped: TeacherMonthlySettlement[] = data.map((row: any) => ({
            id: row.id,
            monthKey: row.month_key,
            monthName: row.month_name,
            teacherId: row.teacher_id,
            teacherName: row.teacher_name,
            phone: row.phone,
            totalPlatformCollectionsKes: Number(row.total_platform_collections_kes),
            totalEducatorPoolKes: Number(row.total_educator_pool_kes),
            platformFeePoolKes: Number(row.platform_fee_pool_kes),
            teacherUsagePoints: Number(row.teacher_usage_points),
            totalPlatformUsagePoints: Number(row.total_platform_usage_points),
            earnedPercentage: Number(row.earned_percentage),
            earnedAmountKes: Number(row.earned_amount_kes),
            payoutStatus: row.payout_status,
            mpesaReceiptNumber: row.mpesa_receipt_number || undefined,
            disbursedAt: row.disbursed_at || undefined,
          }));

          const existing = this.getSettlements();
          const byId = new Map<string, TeacherMonthlySettlement>();
          for (const s of existing) byId.set(s.id, s);
          for (const s of mapped) byId.set(s.id, s);
          localStorage.setItem(MONTHLY_SETTLEMENTS_KEY, JSON.stringify(Array.from(byId.values())));

          return {
            settlements: mapped,
            totalEducatorDisbursedKes: mapped.reduce((sum, s) => sum + s.earnedAmountKes, 0),
            totalPlatformFeesKes: mapped[0]?.platformFeePoolKes || 0,
            teacherCount: mapped.length,
            source: 'SERVER_RPC',
          };
        }
      }
    } catch {
      // Fallback below
    }

    const local = this.runPlatformMonthlySettlement(monthKey);
    return { ...local, source: 'LOCAL_SIMULATION' };
  },

  exportSettlementsToCsv(settlements: TeacherMonthlySettlement[]): string {
    const headers = [
      'Settlement ID',
      'Month',
      'Teacher ID',
      'Teacher Name',
      'Phone',
      'Usage Points',
      'Platform Points',
      'Pool Share (%)',
      'Gross Collections (KES)',
      'Educator Pool 60% (KES)',
      'Platform Fee 40% (KES)',
      'Earned Amount (KES)',
      'Status',
      'M-Pesa Receipt',
      'Disbursed At',
    ];
    const rows = settlements.map(s => [
      s.id,
      s.monthName,
      s.teacherId,
      s.teacherName,
      s.phone,
      s.teacherUsagePoints,
      s.totalPlatformUsagePoints,
      s.earnedPercentage,
      s.totalPlatformCollectionsKes,
      s.totalEducatorPoolKes,
      s.platformFeePoolKes,
      s.earnedAmountKes,
      s.payoutStatus,
      s.mpesaReceiptNumber || '',
      s.disbursedAt || '',
    ].map(escapeCsvField).join(','));

    return [headers.map(escapeCsvField).join(','), ...rows].join('\n');
  },

  exportSettlementsToJson(settlements: TeacherMonthlySettlement[]): string {
    return JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        count: settlements.length,
        settlements,
      },
      null,
      2
    );
  },
};
