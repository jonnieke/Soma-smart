import { supabase } from '../lib/supabase';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isUuid = (value: string | null | undefined): boolean =>
  Boolean(value && UUID_REGEX.test(value.trim()));

async function invokeSingleUserNotification(params: {
  targetUserId: string;
  sourceTable: string;
  sourceId: string;
  itemType: 'DOUBT_POSTED' | 'DOUBT_ANSWERED' | 'MATERIAL_MODERATED';
  title: string;
  body: string;
  actionUrl: string;
  channels?: Array<'IN_APP' | 'WHATSAPP'>;
}): Promise<boolean> {
  if (!isUuid(params.targetUserId)) return false;

  try {
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData?.session?.user?.id) return false;

    const { error } = await supabase.rpc('notify_single_user', {
      p_user_id: params.targetUserId,
      p_source_table: params.sourceTable,
      p_source_id: params.sourceId,
      p_item_type: params.itemType,
      p_title: params.title,
      p_body: params.body,
      p_action_url: params.actionUrl,
      p_channels: params.channels || ['IN_APP', 'WHATSAPP'],
    });
    return !error;
  } catch {
    return false;
  }
}

export const teacherNotificationService = {
  isUuid,

  async notifyTeacherOfDoubt(params: {
    teacherId: string;
    doubtId: string;
    studentName: string;
    materialTitle: string;
    question: string;
  }): Promise<boolean> {
    const snippet = params.question.trim().slice(0, 120);
    return invokeSingleUserNotification({
      targetUserId: params.teacherId,
      sourceTable: 'teacher_material_doubts',
      sourceId: params.doubtId,
      itemType: 'DOUBT_POSTED',
      title: `New doubt from ${params.studentName || 'a learner'}`,
      body: `On "${params.materialTitle}": ${snippet}${params.question.length > 120 ? '…' : ''}`,
      actionUrl: '/teacher',
      channels: ['IN_APP', 'WHATSAPP'],
    });
  },

  async notifyStudentOfDoubtReply(params: {
    studentId: string;
    doubtId: string;
    teacherName: string;
    materialTitle: string;
  }): Promise<boolean> {
    return invokeSingleUserNotification({
      targetUserId: params.studentId,
      sourceTable: 'teacher_material_doubts',
      sourceId: params.doubtId,
      itemType: 'DOUBT_ANSWERED',
      title: `${params.teacherName || 'Your teacher'} answered your doubt`,
      body: `Open "${params.materialTitle}" in the Revision Hub to read the explanation.`,
      actionUrl: '/revision',
      channels: ['IN_APP', 'WHATSAPP'],
    });
  },

  async notifyTeacherOfModeration(params: {
    teacherId: string;
    materialId: string;
    materialTitle: string;
    decision: 'APPROVED' | 'REJECTED';
    reason?: string;
  }): Promise<boolean> {
    const approved = params.decision === 'APPROVED';
    return invokeSingleUserNotification({
      targetUserId: params.teacherId,
      sourceTable: 'teacher_materials',
      sourceId: params.materialId,
      itemType: 'MATERIAL_MODERATED',
      title: approved
        ? `Material approved: ${params.materialTitle}`
        : `Material needs changes: ${params.materialTitle}`,
      body: approved
        ? 'Your resource is now live for learners in the Revision Hub and eligible for 60/40 usage earnings.'
        : params.reason?.trim() || 'Please review the moderator notes and re-submit an updated version.',
      actionUrl: '/teacher',
      channels: ['IN_APP', 'WHATSAPP'],
    });
  },
};
