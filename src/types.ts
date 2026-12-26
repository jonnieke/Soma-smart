export enum UserRole {
  LEARNER = 'LEARNER',
  TEACHER = 'TEACHER',
  PARENT = 'PARENT',
  REVISION = 'REVISION',
  SCHOOL = 'SCHOOL',
  GUEST = 'GUEST',
  NONE = 'NONE'
}

export enum EducationLevel {
  JUNIOR = 'JUNIOR',   // PP1 – Grade 6
  SENIOR = 'SENIOR',   // Grade 7 – 12
  CAMPUS = 'CAMPUS',   // College / University
}

export enum ViewState {
  DASHBOARD = 'DASHBOARD',
  SCAN_EXPLAIN = 'SCAN_EXPLAIN',
  SCAN = 'SCAN',
  QUIZ = 'QUIZ',
  HISTORY = 'HISTORY',
  UPLOAD_CONVERT = 'UPLOAD_CONVERT',
  VOICE_NOTES = 'VOICE_NOTES',
  QUIZ_GENERATOR = 'QUIZ_GENERATOR',
  PARENT_OVERVIEW = 'PARENT_OVERVIEW',
  REVISION = 'REVISION',
  PRICING = 'PRICING',
  PROFILE = 'PROFILE'
}

export type SubscriptionTier = 'FREE' | 'PRO' | 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'TERMLY' | 'ANNUAL';
export type UserSegment = 'STUDENT' | 'TEACHER' | 'SCHOOL';

export interface SubtopicBlock {
  type: 'paragraph' | 'list';
  text?: string;
  items?: string[];
}

export interface Subtopic {
  title: string;
  content?: string; // Legacy markdown content
  blocks?: SubtopicBlock[]; // New structured content for readable formatting
}

export interface RecapNode {
  point: string;   // Short summary point
  details: string; // Detailed paragraph explaining the point
}

export interface ExplanationResult {
  practice?: {
    isProblem: boolean;
    originalQuestion: string;
    workedExample: string;
    yourTurnPrompt: string;
  };
  topic: string;
  explanation: string; // Markdown (Overview)
  subtopics?: Subtopic[]; // Deeper scrollable topics
  recapNodes?: RecapNode[]; // Interactive detailed checklists
  summaryPoints: string[]; // Keep for backward compatibility
  level: 'Simple' | 'Exam';
  relatedTopics?: string[];
  transcript?: string;
  flashcard?: { question: string; answer: string }; // Spaced Repetition AI Q&A Pair
  grounding?: {
    used: boolean;
    sources: string[];
  };
}

export interface QuizQuestion {
  id: number | string;
  type: 'MCQ' | 'SHORT';
  question: string;
  options?: string[];
  correctAnswer: string | number; // For MCQ: option text/index. For Short: key phrase.
  explanation: string;
  cognitiveLevel?: string;
  markingScheme?: string[];
}

export interface QuizData {
  topic: string;
  questions: QuizQuestion[];
}

export interface TeacherNote {
  id: string;
  topic: string;
  structuredNotes: string;
  simplifiedNotes: string;
  date: string;
  sourceGrounding?: {
    usable: boolean;
    summary: string;
    evidence: string[];
  };
}

export interface LearnerActivity {
  id: string;
  type: 'EXPLANATION' | 'QUIZ' | 'STUDY';
  topic: string;
  date: string;
  score?: number; // percentage
  details?: string;
  pendingSync?: boolean;
}

export interface GeoLocation {
  latitude: number;
  longitude: number;
}

export interface LearnerProfile {
  id?: string;
  name: string;
  code: string;
  subscriptionTier: SubscriptionTier;
  subscriptionExpiry: string | null;
  schoolId?: string;
  parentPhone?: string;
  parentWhatsAppConsentAt?: string | null; // Explicit consent timestamp for WhatsApp learning updates
  parentPin?: string; // 4-digit PIN set by parent to approve chat
  chatApproved?: boolean; // Whether parent has approved learner-teacher chat
  sessionId?: string; // For backward compatibility? Or primary current session?
  activeSessions?: string[]; // New: list of active session IDs (max 2)
  educationLevel?: EducationLevel; // Junior, Senior, or Campus
  institutionName?: string; // University/College name (Campus level)
}

export interface TeacherProfile {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  classes: string[]; // e.g. ["Grade 4", "Grade 5"]
  subjects: string[]; // e.g. ["Math", "Science"]
  schoolId?: string;
  sessionId?: string;
  activeSessions?: string[];
  isAvailable?: boolean;
  rating?: number;
  verifiedBadge?: boolean;
  walletBalance?: number;
}

export interface TeacherActivity {
  id: string;
  type: 'NOTE' | 'QUIZ';
  title: string;
  className: string;
  subject: string;
  date: string;
  content: any; // The full Note or Quiz object
  pendingSync?: boolean;
}

// ---------------------------------------------------------------------------
// Exam Rooms Types
// ---------------------------------------------------------------------------

export type ExamRoomType = 'EXAM_PREP' | 'SUBJECT_STUDY' | 'UNIVERSITY_COURSE' | 'GENERAL';

export interface ExamRoom {
  id: string;
  name: string;
  description?: string;
  room_type: ExamRoomType;
  education_level?: EducationLevel; // Which tier holds this room (Junior/Senior/Campus)
  subject?: string;                 // e.g. "Mathematics", "CS101"
  exam_target?: string;             // e.g. "KCSE 2024", "End of Semester"
  created_by: string;               // User ID of creator
  created_at: string;
  is_active: boolean;
  member_count: number;             // Cached count of participants
  tags?: string[];
  banner_url?: string;
  pinned_message_id?: string;
}

export type MessageType = 'TEXT' | 'IMAGE' | 'AI_EXPLANATION' | 'SYSTEM';

export interface ExamRoomMessage {
  id: string;
  room_id: string;
  user_id: string;           // Sender ID ('system' for AI/system)
  user_name: string;         // Cached sender name (for easy UI)
  user_role: UserRole;       // To show teacher/admin badges
  message_type: MessageType;
  content: string;           // The text message or AI response
  image_url?: string;        // If message_type is IMAGE
  parent_id?: string;        // For replying to specific messages
  created_at: string;
  upvotes: number;           // Cached vote count
  is_pinned?: boolean;
}

export interface ExamRoomMember {
  room_id: string;
  user_id: string;
  joined_at: string;
  role: 'MEMBER' | 'MODERATOR' | 'ADMIN';
  last_read_at?: string;
}

export interface ExamRoomVote {
  message_id: string;
  user_id: string;
  vote_type: 'UP' | 'DOWN';
  created_at: string;
}

export interface SchoolProfile {
  id: string;
  name: string;
  email: string;
  teacherLimit: number;
  studentLimit: number;
  subscriptionStatus: 'ACTIVE' | 'EXPIRED' | 'TRIAL';
  expiry: string;
  daysRemaining?: number;
  sessionId?: string;
  activeSessions?: string[];
}
// --- School Types ---
export interface SchoolStats {
  teachers: number;
  students: number;
  lessons: number;
  storageUsed: number; // in GB
  teacherTrend: string;
  studentTrend: string;
  lessonTrend: string;
}

export interface SchoolTeacher {
  id: string;
  name: string;
  subject: string;
  impact: string;
  lessons: number;
}

export interface SchoolMaterial {
  id: string;
  school_id: string;
  teacher_id: string;
  teacher_name?: string;
  title: string;
  description: string;
  file_url: string;
  category: 'NOTES' | 'EXAM' | 'ASSIGNMENT' | 'OTHER';
  target_grade: string;
  target_subject: string;
  is_public: boolean;
  created_at: string;
}

// --- REVISION ASSISTANT TYPES ---

export enum RevisionMode {
  LEARN = 'LEARN',
  EXAM = 'EXAM',
  WEAK_AREAS = 'WEAK_AREAS'
}

export enum TutoringStep {
  A_UNDERSTAND = 'A_UNDERSTAND',
  B_THINKING = 'B_THINKING',
  C_SOLUTION = 'C_SOLUTION',
  D_REFLECTION = 'D_REFLECTION'
}

export interface ExamQuestion {
  id: number | string;
  number: string; // "1a", "2", etc.
  orderIndex?: number;
  text: string;    // Extracted text
  topic: string;
  section?: string;
  questionType?: "numeric" | "fraction" | "algebraic" | "multiple_choice" | "short_text" | "structured_text" | "table" | "graph" | "construction" | "image_upload";
  options?: string[];
  diagramUrl?: string;
  diagramSvg?: string;
  hasDiagram?: boolean;
  diagramType?: string;
  answerFormat?: Record<string, unknown>;
  subStrand?: string;
  competency?: string;
  cognitiveLevel?: string;
  marks?: number;
  markingScheme?: string[];
  modelAnswer?: string;
  explanation?: string;
  commonMistakes?: string[];
}

export interface ExamAnalysis {
  subject: string;
  grade: string;
  examBody?: string;
  examType?: 'KCSE' | 'KPSEA' | 'KJSEA' | 'OTHER';
  year?: number;
  paperCode?: string;
  paperNumber?: string;
  durationMinutes?: number;
  totalMarks?: number;
  instructions?: string[];
  markingSchemeSource?: 'OFFICIAL' | 'AI_DRAFT';
  questions: ExamQuestion[];
}

export interface TutorResponse {
  text: string; // The main teaching text
  step: TutoringStep;

  nextStep: TutoringStep | 'COMPLETE';
  hint?: string; // Optional hint
}

export interface LessonRecap {
  topic: string;
  summary: string; // Brief overview
  keyPoints: string[]; // Bullet points
  examTips: string[]; // "This often comes in exams as..."
  definitions: { term: string; definition: string }[];
  teacherNotes?: string; // Teacher specific field
}

// --- EXAM PRACTICE TYPES ---

export enum ExamPracticeMode {
  TIMED_QUIZ = 'TIMED_QUIZ',
  PRACTICE_BY_TOPIC = 'PRACTICE_BY_TOPIC',
  FULL_PAPER = 'FULL_PAPER'
}

export interface AnswerAttempt {
  questionId: number | string;
  questionNumber: string;
  questionText: string;
  learnerAnswer: string;
  marksAwarded: number;
  marksAvailable: number;
  modelAnswer: string;
  feedback: string;       // Why marks were gained/lost
  examTip?: string;       // "In KCSE 2024, this topic appeared as..."
  isCorrect: boolean;
  topic: string;
  timeTakenSeconds?: number;
}

export interface ExamPracticeResult {
  id: string;
  date: string;
  subject: string;
  grade: string;
  paperTitle?: string;
  mode: ExamPracticeMode;
  totalMarks: number;
  marksObtained: number;
  percentage: number;
  timeLimitSeconds?: number;
  timeTakenSeconds: number;
  attempts: AnswerAttempt[];
  weakTopics: string[];
  strongTopics: string[];
}

export interface PerformanceRecord {
  id: string;
  date: string;
  subject: string;
  grade: string;
  score: number;          // percentage
  totalQuestions: number;
  correctAnswers: number;
  timeSpentSeconds: number;
  weakTopics: string[];
  mode: ExamPracticeMode;
}

export interface MarkingResult {
  marksAwarded: number;
  marksAvailable: number;
  isCorrect: boolean;
  modelAnswer: string;
  feedback: string;
  examTip: string;
}

export type StudyNoteSource = 'ai_answer' | 'manual' | 'teacher' | 'library' | 'audio';
export type StudyNoteMasteryStatus = 'new' | 'learning' | 'understood' | 'revise_again';

export interface StudyNote {
  id: string;
  userId?: string;
  studentCode?: string;
  title: string;
  content: string;
  subject: string;
  grade: string;
  topic?: string;
  source: StudyNoteSource;
  createdAt: string;
  updatedAt: string;
  masteryStatus: StudyNoteMasteryStatus;
  audioUrl?: string;
}
// --- AI STRUCTURED NOTES TYPES ---

export interface StudyTopic {
  id: number;
  title: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  examRelevance: 'Low' | 'Medium' | 'High' | 'Very High';
  keyConcepts: string[];
  content: string;          // Detailed markdown content
  examTips: string[];       // How this topic appears in exams
  commonMistakes: string[]; // What candidates get wrong
}

export interface StructuredStudyNotes {
  subject: string;
  grade: string;
  title: string;
  overview: string;         // 2-3 sentence summary
  topics: StudyTopic[];
  totalTopics: number;
}

export interface QuestionExplanation {
  whatItTests: string;       // "This question tests your understanding of..."
  keyConcepts: string[];     // Concepts needed to answer
  approachStrategy: string;  // Step-by-step approach
  commonPitfalls: string[];  // What to avoid
  examContext: string;       // "This type of question appears in KCSE Paper 1..."
}

// --- DARASA MODE TYPES ---

export interface NoteSection {
  title: string;
  content: string;
}

export interface LessonResult {
  id: string;
  topic: string;
  date: string;
  simplifiedNotes: NoteSection[];
  quiz: QuizQuestion[];
  summary: string;
}

export interface School {
  id: string;
  name: string;
  teacherLimit: number;
  subscriptionStatus: 'ACTIVE' | 'EXPIRED' | 'TRIAL';
  expiry: string;
  createdAt: string;
}

export interface SubscriptionPlan {
  id: string;
  segment: UserSegment;
  name: string;
  price: number;
  duration: SubscriptionTier;
  savings?: string;
  teacherLimit?: number;
  studentLimit?: number;
  features?: string[];
  credits?: number;
  isCreditPack?: boolean;
  // School workspace billing
  aiCredits?: number;
  teacherSeatLimit?: number;
  isSchoolWorkspacePlan?: boolean;
  schoolTier?: 'SCHOOL_BASIC' | 'SCHOOL_PRO' | 'SCHOOL_ENTERPRISE';
}


// --- MONETIZATION TYPES ---

export interface TutoringRequest {
  id: string;
  studentId: string;
  studentName?: string;
  teacherId?: string;
  topic: string;
  description: string;
  grade?: string; // New
  subject?: string; // New
  status: 'PENDING' | 'ACCEPTED' | 'COMPLETED' | 'CANCELLED';
  price: number;
  pricingType: 'FREE' | 'FIXED' | 'RATE_ME'; // New
  response?: string;
  responseType?: 'TEXT' | 'VOICE' | 'VIDEO';
  attachments?: string[]; // New: URLs for video/files
  rating?: number; // New: Learner's rating
  feedback?: string; // New: Learner's feedback
  createdAt: string;
  completedAt?: string;
}

export interface TeacherWallet {
  balance: number;
  currency: string;
  lastWithdrawal?: string;
  transactions: Transaction[];
}

export interface Transaction {
  id: string;
  type: 'EARNING' | 'WITHDRAWAL';
  amount: number;
  description: string;
  date: string;
  status: 'COMPLETED' | 'PENDING';
}

export interface MaterialListing {
  id: string;
  teacherId: string;
  teacherName: string;
  title: string;
  description: string;
  price: number;
  grade: string;
  subject: string;
  category: 'NOTES' | 'REVISION_PAPER' | 'MARKING_SCHEME' | 'RECORDED_LESSON';
  downloadCount: number;
  rating: number;
  fileUrl: string;
  previewUrl?: string;
  createdAt: string;
  approvalStatus?: 'PENDING' | 'APPROVED' | 'REJECTED';
  approvedBy?: string;
  reviews?: { reviewerName: string; rating: number; accuracy: number; readability: number; engagement: number; comment: string; createdAt: string }[];
}

// Chat Message Types
export interface ChatMessage {
  id: string;
  requestId: string;
  senderId: string;
  senderRole: 'STUDENT' | 'TEACHER';
  messageType: 'TEXT' | 'VOICE' | 'VIDEO';
  content: string;
  mediaUrl?: string;
  createdAt: string;
}

// Podcast Types
export interface PodcastSegment {
  speaker: 'Host' | 'Guest';
  text: string;
}

export interface PodcastScript {
  title: string;
  script: PodcastSegment[];
}

// --- SUPER TEACHER PHASE 2: ADAPTIVE TUTORING TYPES ---

export type LearningStyle = 'Visual' | 'Analogical' | 'Technical';

export interface MasteryRecord {
  topic: string;
  subject?: string;
  subStrand?: string;
  grade?: string;
  masteryLevel: number;    // 0-100
  timesTested: number;
  lastTested: string;      // ISO date
}

export interface SpacedRepetitionItem {
  topic: string;
  subject?: string;
  grade?: string;
  nextReviewDate: string;  // ISO date
  intervalDays: number;
  easeFactor: number;      // SM-2 ease factor (default 2.5)
  lastScore: number;       // 0-100
  reviewCount: number;
  question?: string;       // AI generated Flashcard question
  answer?: string;         // AI generated Flashcard answer
}

export interface SuperTeacherMemory {
  masteryGraph: Record<string, number>;  // topic → 0-100% mastery
  preferredStyle: LearningStyle;
  recentHurdles: string[];               // topics student struggles with
  spacedRepetitionQueue: SpacedRepetitionItem[];
}

// --- SUPER TEACHER PHASE 3: EVOLUTIONARY EDUCATOR TYPES ---

export type TeachingPersona = 'Coach' | 'Professor' | 'Mentor' | 'DrillSergeant';

export interface TeachingStrategy {
  id: string;
  insight: string;
  rootCause: string;
  strategy: string;          // The actual prompt instruction text
  expectedImpact: string;
  targetGrade?: string;
  targetTopic?: string;
  targetSubject?: string;
  priority: 'HIGH' | 'MEDIUM' | 'LOW';
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'ACTIVE';
  effectivenessScore?: number;
  createdAt: string;
  approvedAt?: string;
}

export interface TopicAnalytics {
  topic: string;
  subject: string;
  grade: string;
  avgMastery: number;
  studentCount: number;
  avgAttempts: number;
}

export interface PedagogicalAnalytics {
  topicBreakdown: TopicAnalytics[];
  bottomTopics: TopicAnalytics[];     // Lowest mastery topics
  topTopics: TopicAnalytics[];        // Highest mastery topics
  totalStudentsAnalyzed: number;
  totalTopicsTracked: number;
  overallAvgMastery: number;
  computedAt: string;
}

export interface StrategyRefinement {
  strategyId: string;
  originalPrompt: string;
  refinedPrompt: string;
  appliedAt: string;
  rolledBackAt?: string;
}

// --- AUTOMATED EVALUATION TYPES ---
export interface Assignment {
  id: string;
  title: string;
  subject: string;
  className: string;
  totalMarks: number;
  rubric: string; // The correct answers/expectations
  createdAt: string;
}

export interface StudentSubmission {
  id: string;
  assignmentId: string;
  studentName: string;
  imageUrl: string; // the raw uploaded photo
  extractedText?: string;
  score?: number;
  feedback?: string;
  status: 'PENDING' | 'GRADED' | 'FAILED';
  gradedAt?: string;
}

// --- COMMUNITY FEATURE TYPES ---
export interface Post {
  id: string;
  authorId: string;
  authorName: string;
  educationLevel: EducationLevel;
  content: string;
  subject?: string;
  imageUrl?: string;
  createdAt: string;
  upvotes: number;
  commentCount: number;
  isPinned: boolean;
}

export interface Comment {
  id: string;
  postId: string;
  authorId: string;
  authorName: string;
  content: string;
  createdAt: string;
  upvotes: number;
}

// --- CLASSROOM SIMULATOR TYPES ---
export type SimulationPreset = 'STRUGGLING' | 'INQUISITIVE' | 'BALANCED' | 'HYPERACTIVE';

export interface SimulationTurn {
  id: string;
  role: 'teacher' | 'students';
  text: string;
  timestamp: number;
}

export interface SimulationScorecard {
  scorecard: {
    clarity: number;          // 0–100
    inquiryQuestions: number; // 0–100
    engagement: number;       // 0–100
    scaffolding: number;      // 0–100
    cbcValues: number;        // 0–100
  };
  overallScore: number;       // 0–100
  strengths: string[];
  recommendations: string[];
  understandingCurve: number[]; // per-turn score 0-100
  xpEarned: number;
}

export interface LearningResource {
  id: string;
  title: string;
  description?: string;
  subject: string;
  grade: string;
  curriculum: "CBC" | "KPSEA" | "KCSE" | "CAMPUS" | "GENERAL";
  type: "note" | "past_paper" | "syllabus" | "teacher_note" | "revision_guide";
  source: "official" | "teacher" | "soma" | "uploaded";
  contentUrl?: string;
  contentText?: string;
  fileUrl?: string;
  thumbnailUrl?: string;
  estimatedReadingMinutes?: number;
  createdAt: string;
  updatedAt: string;
}
