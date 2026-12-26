import { StudyNote } from '../types';
import { SUPPORT_WHATSAPP_PHONE } from '../config/supportConfig';
import { appendReferralParam } from './referralAttribution';

const WHATSAPP_MESSAGE_LIMIT = 1800;
const SOMO_LEARNER_URL = 'https://somaai.co.ke/learner';

const compactText = (value: string) => value
  .replace(/\r\n/g, '\n')
  .replace(/[ \t]+/g, ' ')
  .replace(/\n{3,}/g, '\n\n')
  .trim();

const cleanShareText = (value?: string | null) => compactText(String(value || '')
  .replace(/\[(.*?)\]\((.*?)\)/g, '$1')
  .replace(/\*\*(.*?)\*\*/g, '$1')
  .replace(/\*(.*?)\*/g, '$1')
  .replace(/^#{1,6}\s*/gm, '')
  .replace(/[`_~]/g, '')
  .replace(/\*/g, ''));

const trimToReadableLength = (value: string, maxChars: number) => {
  const text = cleanShareText(value);
  if (text.length <= maxChars) return text;
  const sliced = text.slice(0, Math.max(0, maxChars - 3)).trimEnd();
  const sentenceEnd = Math.max(sliced.lastIndexOf('. '), sliced.lastIndexOf('? '), sliced.lastIndexOf('! '));
  return `${(sentenceEnd > 220 ? sliced.slice(0, sentenceEnd + 1) : sliced).trimEnd()}...`;
};

const stripFinalPunctuation = (value: string) => value.replace(/[.!?]+$/g, '').trim();

const buildLearnerLevelFallbackExplanation = (topic: string, points: string[], grade?: string) => {
  const topicLower = topic.toLowerCase();
  const gradeLabel = grade ? cleanShareText(grade) : 'a learner';

  if (topicLower.includes('erosion')) {
    return `Erosion prevention means protecting soil so it is not carried away by water, wind, animals or human activity. For ${gradeLabel}, the key idea is that topsoil is valuable because crops and natural plants need it to grow well. When erosion is prevented, farms keep fertile soil, rivers and wells stay cleaner because less soil is washed into them, and habitats remain safer for plants, insects, birds and animals. A strong answer should connect erosion prevention to food production, clean water and environmental conservation.`;
  }

  if (points.length > 0) {
    const joinedPoints = points
      .slice(0, 3)
      .map(point => stripFinalPunctuation(cleanShareText(point)).toLowerCase())
      .join('; ');
    return `The main idea in ${topic} is that ${joinedPoints}. A learner should understand not only the points, but also why they matter in real life. A strong answer should state the idea clearly, explain its importance, and give one simple example from school, home or the community.`;
  }

  return `${topic} should be answered by giving the clear meaning, explaining the main idea in simple language, and adding one example that shows understanding.`;
};

export const normalizeWhatsAppPhone = (phone?: string | null) => {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('254')) return digits;
  if (digits.startsWith('0')) return `254${digits.slice(1)}`;
  if (digits.length === 9) return `254${digits}`;
  return digits;
};

export const buildWhatsAppUrl = (message: string, phone?: string | null) => {
  const normalizedPhone = normalizeWhatsAppPhone(phone);
  const recipient = normalizedPhone ? `/${normalizedPhone}` : '/';
  return `https://wa.me${recipient}?text=${encodeURIComponent(compactText(message))}`;
};

export const openWhatsAppShare = (message: string, phone?: string | null) => {
  const url = buildWhatsAppUrl(message, phone);
  const popup = window.open(url, '_blank', 'noopener,noreferrer');
  if (!popup) window.location.assign(url);
};

export const formatStudyNoteForWhatsApp = (note: StudyNote, referralCode?: string) => {
  const heading = [note.subject, note.grade].filter(Boolean).join(' | ');
  const availableForContent = Math.max(300, WHATSAPP_MESSAGE_LIMIT - heading.length - note.title.length - 180);
  const content = compactText(note.content);
  const trimmedContent = content.length > availableForContent
    ? `${content.slice(0, availableForContent).trimEnd()}...`
    : content;
  const targetUrl = appendReferralParam(SOMO_LEARNER_URL, referralCode);

  return [
    '*Soma AI Study Note*',
    `*${compactText(note.title)}*`,
    heading,
    '',
    trimmedContent,
    '',
    `Revise, listen and practise on Soma AI: ${targetUrl}`,
  ].filter((line, index, lines) => line || (index > 0 && lines[index - 1])).join('\n');
};

export const formatAkiliAnswerForWhatsApp = (answer: {
  topic: string;
  explanation: string;
  summaryPoints?: string[];
  subject?: string;
  grade?: string;
  referralCode?: string;
}) => {
  const topic = cleanShareText(answer.topic).slice(0, 120);
  const context = [answer.subject, answer.grade]
    .filter(Boolean)
    .map(value => cleanShareText(String(value)).slice(0, 60))
    .join(' | ');
  const rawSummaryPoints = (answer.summaryPoints || [])
    .filter(Boolean)
    .slice(0, 5)
    .map(point => cleanShareText(point).slice(0, 180));
  const summaryPoints = rawSummaryPoints.map(point => `- ${point}`);
  const footer = `Learn, listen and practise on Soma AI: ${appendReferralParam(SOMO_LEARNER_URL, answer.referralCode)}`;
  const cleanedExplanation = cleanShareText(answer.explanation);
  const baseExplanation = cleanedExplanation.length >= 180
    ? cleanedExplanation
    : buildLearnerLevelFallbackExplanation(topic, rawSummaryPoints, answer.grade);
  const practicePrompt = `Practice: Explain ${topic.toLowerCase()} in your own words and give one example from your class, home or community.`;
  const fixedLines = [
    'Akili explained it',
    topic,
    context,
    '',
    'Learner explanation',
    '',
    ...(summaryPoints.length > 0 ? ['Key points', ...summaryPoints, ''] : []),
    practicePrompt,
    '',
    footer,
  ].filter((line, index, lines) => line || (index > 0 && lines[index - 1]));
  const explanationLimit = Math.max(420, WHATSAPP_MESSAGE_LIMIT - fixedLines.join('\n').length - 12);
  const learnerExplanation = trimToReadableLength(baseExplanation, explanationLimit);

  return [
    'Akili explained it',
    topic,
    context,
    '',
    'Learner explanation',
    learnerExplanation,
    '',
    ...(summaryPoints.length > 0 ? ['Key points', ...summaryPoints, ''] : []),
    practicePrompt,
    '',
    footer,
  ]
    .filter((line, index, lines) => line || (index > 0 && lines[index - 1]))
    .join('\n')
    .replace(/\*/g, '')
    .trim();
};

export const formatWeeklyProgressForWhatsApp = (progress: {
  learnerName: string;
  grade?: string;
  streak: number;
  level: number;
  totalXP: number;
  sessionsThisWeek: number;
  quizAverage?: number;
  topSubjects?: string[];
  weakTopics?: string[];
}) => {
  const learnerName = compactText(progress.learnerName || 'Learner').slice(0, 80);
  const grade = progress.grade ? compactText(progress.grade).slice(0, 60) : 'Learner';
  const lines = [
    '*Soma AI Weekly Progress*',
    `*${learnerName}* | ${grade}`,
    '',
    `Study streak: *${Math.max(0, Math.round(progress.streak))} day${progress.streak === 1 ? '' : 's'}*`,
    `Level ${Math.max(1, Math.round(progress.level))} | ${Math.max(0, Math.round(progress.totalXP))} XP`,
    `Sessions this week: ${Math.max(0, Math.round(progress.sessionsThisWeek))}`,
    Number.isFinite(progress.quizAverage) ? `Quiz average: ${Math.max(0, Math.min(100, Math.round(progress.quizAverage!)))}%` : '',
    progress.topSubjects?.length ? `Strong subjects: ${progress.topSubjects.slice(0, 3).map(compactText).join(', ')}` : '',
    progress.weakTopics?.length ? `Revising next: ${progress.weakTopics.slice(0, 2).map(compactText).join(', ')}` : '',
    '',
    `Keep learning with Akili: ${SOMO_LEARNER_URL}`,
  ];

  return lines.filter((line, index) => line || (index > 0 && lines[index - 1])).join('\n');
};
export const formatParentConnectionForWhatsApp = (learnerName?: string) => {
  const learner = compactText(learnerName || 'Your learner').slice(0, 80);
  return [
    '*Soma AI parent connection*',
    '',
    `${learner} connected this number for learning updates.`,
    'Study notes and quiz progress can now be shared with you when the learner chooses. Nothing is sent automatically.',
    '',
    `Open Soma AI: ${SOMO_LEARNER_URL}`,
  ].join('\n');
};
export const formatQuizResultForWhatsApp = (result: {
  topic: string;
  score: number;
  grade?: string;
  referralCode?: string;
}) => {
  const score = Math.max(0, Math.min(100, Math.round(result.score)));
  const topic = compactText(result.topic).slice(0, 120);
  const grade = result.grade ? compactText(result.grade).slice(0, 60) : '';
  const encouragement = score >= 80
    ? 'Strong work - keep the momentum going!'
    : score >= 50
      ? 'Good progress - a little more practice will make it stick.'
      : 'A useful starting point - review the topic and try again.';

  return [
    '*Soma AI Learning Update*',
    `*${topic}*${grade ? ` | ${grade}` : ''}`,
    '',
    `Quiz score: *${score}%*`,
    encouragement,
    '',
    `Keep learning with Akili: ${appendReferralParam(SOMO_LEARNER_URL, result.referralCode)}`,
  ].join('\n');
};
export const formatStudyPackForWhatsApp = (notes: StudyNote[], grade?: string) => {
  const selectedNotes = notes.slice(0, 8);
  const packHeading = grade ? '*Daily Revision Pack | ' + compactText(grade) + '*' : '*Daily Revision Pack*';
  const fixedLength = packHeading.length + SOMO_LEARNER_URL.length + 120;
  const perNoteLimit = Math.max(120, Math.floor((WHATSAPP_MESSAGE_LIMIT - fixedLength) / Math.max(1, selectedNotes.length)));

  const noteSections = selectedNotes.map((note, index) => {
    const content = compactText(note.content);
    const shortened = content.length > perNoteLimit
      ? content.slice(0, perNoteLimit).trimEnd() + '...'
      : content;
    return (index + 1) + '. *' + compactText(note.title) + '* (' + compactText(note.subject || 'General') + ')\n' + shortened;
  });

  return [
    '*Soma AI*',
    packHeading,
    '',
    ...noteSections.flatMap(section => [section, '']),
    'Open Soma AI to listen, practise and test yourself: ' + SOMO_LEARNER_URL,
  ].join('\n').trim();
};

export const formatHomeworkQuestionForWhatsApp = (
  question: string,
  grade?: string,
  subject?: string
) => {
  const cleanQ = compactText(question);
  const gradeText = grade ? ` | ${compactText(grade)}` : '';
  const subjectText = subject ? ` (${compactText(subject)})` : '';

  return [
    '*Soma AI Homework Bot*',
    `*Question${subjectText}:* ${cleanQ}${gradeText}`,
    '',
    'Please reply with a step-by-step CBC / KPSEA / KCSE solution with explanation.',
    '',
    `Or solve online: ${SOMO_LEARNER_URL}`,
  ].join('\n');
};

export const buildDirectWhatsAppBotUrl = (
  question: string,
  grade?: string,
  subject?: string,
  targetPhone = SUPPORT_WHATSAPP_PHONE
) => {
  const message = formatHomeworkQuestionForWhatsApp(question, grade, subject);
  return buildWhatsAppUrl(message, targetPhone);
};

export const formatExamPaperPreviewForWhatsApp = (paper: {
  title: string;
  year?: number | string;
  subject?: string;
  grade?: string;
  paperId?: string | number;
}) => {
  const title = compactText(paper.title);
  const details = [paper.subject, paper.grade, paper.year ? `Year ${paper.year}` : null]
    .filter(Boolean)
    .join(' | ');

  const paperUrl = paper.paperId
    ? `https://somaai.co.ke/exam-papers?paper=${encodeURIComponent(String(paper.paperId))}`
    : 'https://somaai.co.ke/exam-papers';

  return [
    '*Soma AI Exam Paper Bank*',
    `*${title}*`,
    details,
    '',
    'Access full past paper, questions, and official KNEC marking scheme:',
    paperUrl,
  ].filter(Boolean).join('\n');
};

export const formatPracticeQuizForWhatsApp = (quiz: {
  topic: string;
  grade?: string;
  subject?: string;
  questions: Array<{ q: string; a: string; options?: string[] }>;
}) => {
  const header = `*Soma AI Quick Quiz: ${compactText(quiz.topic)}*`;
  const context = [quiz.subject, quiz.grade].filter(Boolean).join(' | ');

  const questionBlocks = quiz.questions.slice(0, 5).map((item, index) => {
    const opts = item.options?.length
      ? '\n' + item.options.map((opt, i) => `  ${String.fromCharCode(65 + i)}) ${opt}`).join('\n')
      : '';
    return `${index + 1}. *${compactText(item.q)}*${opts}\n   _Answer: ${compactText(item.a)}_`;
  });

  return [
    header,
    context,
    '',
    ...questionBlocks,
    '',
    `Practise interactively on Soma AI: ${SOMO_LEARNER_URL}`,
  ].filter(Boolean).join('\n');
};

export const formatCandidateRevisionProgressForWhatsApp = (data: {
  learnerName?: string;
  exam: string;
  grade?: string;
  subject?: string;
  daysLeft?: number | null;
  streakDays?: number;
  practisedCount?: number;
  weakTopics?: string[];
  recentTopic?: string;
}) => {
  const name = cleanShareText(data.learnerName || 'Candidate');
  const exam = cleanShareText(data.exam || 'National Exam');
  const daysText = typeof data.daysLeft === 'number'
    ? (data.daysLeft > 0 ? `${data.daysLeft} days to go` : data.daysLeft === 0 ? 'Starts today!' : 'Exam completed')
    : 'Upcoming';

  const lines = [
    `*Soma AI Candidate Study Update*`,
    `Learner: *${name}*`,
    `Exam Target: *${exam}* (${daysText})`,
    data.subject ? `Subject Focus: *${data.subject}*` : '',
    data.streakDays && data.streakDays > 0 ? `Study Streak: *${data.streakDays} days*` : '',
    data.practisedCount ? `Revision Sessions Completed: *${data.practisedCount}*` : '',
    data.weakTopics && data.weakTopics.length > 0 ? `Topics Being Strengthened: ${data.weakTopics.slice(0, 3).join(', ')}` : '',
    '',
    `"Practise with purpose. Walk into your exam prepared."`,
    `Review daily plan on Soma AI: https://www.somaai.co.ke/revision`,
  ].filter(Boolean);

  return lines.join('\n');
};

export interface InboundWhatsAppWebhookMessage {
  from: string;
  text?: string;
  messageId: string;
  type: 'text' | 'image' | 'audio' | 'document' | 'other';
  mediaUrl?: string;
  mimeType?: string;
  timestamp: string;
}

export const parseInboundWhatsAppMessage = (payload: any): InboundWhatsAppWebhookMessage | null => {
  try {
    // Standard Meta Cloud API format
    const entry = payload?.entry?.[0];
    const change = entry?.changes?.[0]?.value;
    const message = change?.messages?.[0];
    const contact = change?.contacts?.[0];

    if (message) {
      const from = message.from || contact?.wa_id || '';
      const type = message.type || 'text';
      const text = message.text?.body || message.caption || '';
      let mediaUrl = undefined;
      let mimeType = undefined;

      if (type === 'image') {
        mediaUrl = message.image?.id || message.image?.url;
        mimeType = message.image?.mime_type;
      } else if (type === 'audio') {
        mediaUrl = message.audio?.id || message.audio?.url;
        mimeType = message.audio?.mime_type;
      } else if (type === 'document') {
        mediaUrl = message.document?.id || message.document?.url;
        mimeType = message.document?.mime_type;
      }

      return {
        from: normalizeWhatsAppPhone(from),
        text,
        messageId: message.id || `msg-${Date.now()}`,
        type: type === 'image' || type === 'audio' || type === 'document' ? type : 'text',
        mediaUrl,
        mimeType,
        timestamp: message.timestamp ? new Date(parseInt(message.timestamp, 10) * 1000).toISOString() : new Date().toISOString(),
      };
    }

    // Direct JSON payload format (e.g., from custom aggregator/Twilio/Infobip)
    if (payload?.from && (payload?.text || payload?.body || payload?.message)) {
      return {
        from: normalizeWhatsAppPhone(payload.from),
        text: payload.text || payload.body || payload.message || '',
        messageId: payload.messageId || payload.id || `msg-${Date.now()}`,
        type: payload.type || 'text',
        mediaUrl: payload.mediaUrl || payload.media_url,
        mimeType: payload.mimeType || payload.mime_type,
        timestamp: payload.timestamp || new Date().toISOString(),
      };
    }

    return null;
  } catch {
    return null;
  }
};

export const formatPooledMaterialForWhatsApp = (item: {
  id?: string;
  topic: string;
  subject: string;
  grade: string;
  itemType: string;
  summaryPreview: string;
  reuseCount?: number;
}) => {
  const label = item.itemType === 'PRACTICE_DRILL' ? 'Free Practice Drill' : 'Free Study Note';
  const topic = compactText(item.topic || 'Revision Material').slice(0, 120);
  const preview = trimToReadableLength(item.summaryPreview || '', 380);
  const deepLink = item.id
    ? `https://www.somaai.co.ke/revision?grade=${encodeURIComponent(item.grade || '')}&subject=${encodeURIComponent(item.subject || '')}&pool=${encodeURIComponent(item.id)}`
    : 'https://www.somaai.co.ke/revision';
  return [
    `*Soma AI Learner’s Revision Pool (${label})*`,
    `Topic: *${topic}*`,
    `Level: *${compactText(item.grade)} · ${compactText(item.subject)}*`,
    item.reuseCount && item.reuseCount > 1 ? `Studied by *${item.reuseCount} candidates* across Kenya` : '',
    '',
    preview,
    '',
    `Read the full note & practise for free on Soma AI: ${deepLink}`,
  ]
    .filter(Boolean)
    .join('\n');
};


