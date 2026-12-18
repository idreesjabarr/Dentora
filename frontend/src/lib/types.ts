import type { Locale } from "@/i18n";

export type AccountType = "student" | "dentist" | "specialist" | "instructor";
export type VerificationStatus = "unverified" | "pending" | "verified" | "rejected" | "not_applicable";

export interface RoleInfo {
  slug: string;
  name: string;
  isAdministrative: boolean;
}

export interface UserProfile {
  fullName: string;
  username: string | null;
  bio: string | null;
  professionalTitle: string | null;
  university: string | null;
  academicYear: number | null;
  graduationYear: number | null;
  specialisation: string | null;
  qualifications: string | null;
  country: string | null;
  city: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  showContactEmail: boolean;
  showContactPhone: boolean;
  avatarUrl: string | null;
  verificationStatus: VerificationStatus;
  verificationNote: string | null;
  reviewedAt: string | null;
}

export interface ProfileCompletion {
  percent: number;
  completed: number;
  total: number;
  missing: string[];
}

export interface User {
  id: number;
  name: string;
  email: string;
  accountType: AccountType;
  status: string;
  emailVerified: boolean;
  emailVerifiedAt: string | null;
  locale: Locale;
  roles: RoleInfo[];
  permissions: string[];
  profile: UserProfile | null;
  profileCompletion: ProfileCompletion;
  verification: {
    emailStatus: string;
    professionalStatus: VerificationStatus;
  };
  lastLoginAt: string | null;
  createdAt: string | null;
}

export interface PaginationMeta {
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
}

export interface AdminOverview {
  users: { total: number; active: number; suspended: number; verified_email: number };
  account_types: Record<AccountType, number>;
  roles: Array<{ slug: string; name: string; users: number }>;
  verification: { pending: number; verified: number; unverified: number; rejected: number };
  academy: {
    courses_total: number;
    courses_published: number;
    courses_draft: number;
    lessons: number;
    enrollments: number;
    completed_enrollments: number;
  };
  quizzes: {
    total: number;
    published: number;
    submitted_attempts: number;
    average_percentage: number;
    pass_rate: number;
  };
  moderation: {
    open_reports: number;
    total_reports: number;
    hidden_posts: number;
    hidden_comments: number;
    posts: number;
    comments: number;
    actions_today: number;
  };
  recent_audit: Array<{
    id: number;
    action: string;
    description: string | null;
    actor: { id: number; name: string } | null;
    createdAt: string | null;
  }>;
  clinical?: CaseAdminOverview;
}

export interface RoleWithPermissions {
  id: number;
  slug: string;
  name: string;
  description: string | null;
  isAdministrative: boolean;
  permissions: Array<{ slug: string; name: string }>;
}

export interface AuditLogItem {
  id: number;
  action: string;
  description: string | null;
  auditableType: string | null;
  auditableId: string | null;
  actor: { id: number; name: string; email: string } | null;
  ipAddress: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string | null;
}

export interface RegisterPayload {
  full_name: string;
  email: string;
  password: string;
  password_confirmation: string;
  account_type: AccountType;
  university?: string;
  academic_year?: number;
  specialisation?: string;
  qualifications?: string;
  country: string;
  city: string;
  locale?: Locale;
}

export interface UpdateProfilePayload {
  full_name: string;
  username?: string | null;
  bio?: string | null;
  professional_title?: string | null;
  university?: string;
  academic_year?: number;
  graduation_year?: number | null;
  specialisation?: string;
  qualifications?: string;
  country: string;
  city: string;
  contact_email?: string | null;
  contact_phone?: string | null;
  show_contact_email?: boolean;
  show_contact_phone?: boolean;
}

// ----- Phase 02: shared -----
export interface Category {
  id: number;
  slug: string;
  name: string;
}

// ----- Academy -----
export type CourseLevel = "beginner" | "intermediate" | "advanced";
export type LessonContentType = "text" | "image" | "video" | "resource";

export interface CourseInstructor {
  id: number;
  name: string;
  professionalTitle: string | null;
  specialisation: string | null;
  avatarUrl: string | null;
  verified: boolean;
}

export interface Course {
  id: number;
  title: string;
  slug: string;
  summary: string | null;
  thumbnailUrl: string | null;
  level: CourseLevel;
  status: "draft" | "published";
  publishedAt: string | null;
  createdAt: string | null;
  category: Category | null;
  instructor: CourseInstructor | null;
  lessonsCount?: number;
  enrollmentsCount?: number;
  sectionsCount?: number;
}

export interface LessonItem {
  id: number;
  sectionId: number;
  title: string;
  contentType: LessonContentType;
  position: number;
  durationMinutes: number | null;
  locked: boolean;
  completed: boolean;
  body?: string | null;
  imageUrl?: string | null;
  videoUrl?: string | null;
  resourceName?: string | null;
  hasResource?: boolean;
  resourceDownloadUrl?: string | null;
}

export interface CourseSection {
  id: number;
  title: string;
  description: string | null;
  position: number;
  lessons: LessonItem[];
}

export interface CourseDetail {
  id: number;
  title: string;
  slug: string;
  summary: string | null;
  description: string | null;
  thumbnailUrl: string | null;
  level: CourseLevel;
  status: "draft" | "published";
  publishedAt: string | null;
  createdAt: string | null;
  category: Category | null;
  instructor: CourseInstructor | null;
  isEnrolled: boolean;
  canManage: boolean;
  enrollment: { id: number; status: string; enrolledAt: string | null; completedAt: string | null } | null;
  progress: { completedLessons: number; totalLessons: number; percent: number };
  announcements: Array<{ id: number; title: string; body: string; createdAt: string | null }>;
  sections: CourseSection[];
}

export interface Enrollment {
  id: number;
  status: string;
  enrolledAt: string | null;
  completedAt: string | null;
  progress: { completedLessons: number; totalLessons: number; percent: number } | null;
  course: Course | null;
}

export interface LessonDetail {
  id: number;
  courseId: number;
  sectionId: number;
  title: string;
  contentType: LessonContentType;
  body: string | null;
  imageUrl: string | null;
  videoUrl: string | null;
  resourceName: string | null;
  hasResource: boolean;
  resourceDownloadUrl: string | null;
  durationMinutes: number | null;
  position: number;
  completed: boolean;
  progress: { completedLessons: number; totalLessons: number; percent: number };
}

export interface InstructorStats {
  courses: number;
  publishedCourses: number;
  draftCourses: number;
  lessons: number;
  students: number;
  enrollments: number;
  completedEnrollments: number;
  quizzes: number;
  publishedQuizzes: number;
}

// ----- Quizzes -----
export type QuestionType = "single" | "multiple";

export interface QuizAnswerOption {
  id: number;
  optionText: string;
  position?: number;
  isCorrect?: boolean;
}

export interface QuizQuestion {
  id: number;
  question: string;
  type: QuestionType;
  points: number;
  position: number;
  explanation?: string | null;
  options: QuizAnswerOption[];
}

export interface QuizSummary {
  id: number;
  title: string;
  slug: string;
  description: string | null;
  timeLimitMinutes: number | null;
  passScore: number;
  maxAttempts: number | null;
  shuffleQuestions: boolean;
  status: "draft" | "published";
  availableFrom: string | null;
  availableUntil: string | null;
  publishedAt: string | null;
  createdAt: string | null;
  category: Category | null;
  creator: { id: number; name: string } | null;
  questionsCount?: number;
  submittedAttemptsCount?: number;
}

export interface QuizDetail extends QuizSummary {
  canManage: boolean;
  mySubmittedAttempts: number;
  isAvailable: boolean;
  availabilityState: "open" | "not_yet" | "closed";
  questions: QuizQuestion[];
}

export interface AttemptQuestion extends QuizQuestion {
  selectedOptionIds?: number[];
  isCorrect?: boolean;
  pointsAwarded?: number;
}

export interface Attempt {
  id: number;
  quizId: number;
  quiz: {
    id: number;
    title: string;
    slug: string;
    description: string | null;
    passScore: number;
    timeLimitMinutes: number | null;
  };
  status: "in_progress" | "submitted";
  startedAt: string | null;
  submittedAt: string | null;
  score: number | null;
  maxScore: number | null;
  percentage: number | null;
  passed: boolean | null;
  timedOut: boolean;
  timeSpentSeconds: number | null;
  expiresAt: string | null;
  remainingSeconds: number | null;
  questions: AttemptQuestion[];
}

export interface QuizStudentStats {
  totalAttempts: number;
  averagePercentage: number;
  bestPercentage: number;
  passedAttempts: number;
  passRate: number;
  quizzesTaken: number;
}

export interface QuizAdminStats {
  attempts: number;
  submittedAttempts: number;
  averagePercentage: number;
  highestPercentage: number;
  lowestPercentage: number;
  passedAttempts: number;
  passRate: number;
}

// ----- Community -----
export interface CommunityAuthor {
  id: number;
  name: string;
  username: string | null;
  avatarUrl: string | null;
  professionalTitle: string | null;
  specialisation?: string | null;
  accountType: AccountType;
  verified: boolean;
}

export interface Post {
  id: number;
  body: string;
  imageUrl: string | null;
  status: "published" | "hidden";
  likesCount: number;
  commentsCount: number;
  likedByMe: boolean;
  isOwner: boolean;
  canEdit: boolean;
  canDelete: boolean;
  editedAt: string | null;
  createdAt: string | null;
  author: CommunityAuthor | null;
  category: Category | null;
}

export interface Comment {
  id: number;
  postId: number;
  body: string;
  status: "published" | "hidden";
  isOwner: boolean;
  canEdit: boolean;
  canDelete: boolean;
  editedAt: string | null;
  createdAt: string | null;
  author: CommunityAuthor | null;
}

export interface ContentReport {
  id: number;
  reason: string;
  details: string | null;
  status: "open" | "reviewed" | "dismissed" | "actioned";
  resolutionNote: string | null;
  reviewedAt: string | null;
  createdAt: string | null;
  reporter: { id: number; name: string } | null;
  reviewer: { id: number; name: string } | null;
  target: {
    type: "post" | "comment";
    id: number;
    body: string;
    status: string;
    postId?: number;
    author: { id: number; name: string } | null;
  } | null;
}

export interface ModerationAction {
  id: number;
  action: string;
  targetType: string | null;
  targetId: number | null;
  reason: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string | null;
  moderator: { id: number; name: string } | null;
  targetUser: { id: number; name: string } | null;
}

// ----- Notifications -----
export interface NotificationItem {
  id: string;
  kind: string;
  title: string;
  body: string;
  url: string | null;
  params: Record<string, unknown>;
  read: boolean;
  readAt: string | null;
  createdAt: string | null;
}

// ----- Dashboard -----
export interface DashboardData {
  user: User;
  notifications: { unread: number; recent: NotificationItem[] };
  panels: {
    student?: {
      enrolledCourses: Array<{
        enrollmentId: number;
        status: string;
        enrolledAt: string | null;
        progress: { completedLessons: number; totalLessons: number; percent: number };
        course: Course;
      }>;
      recentQuizResults: Attempt[];
      communityActivity: {
        posts: Array<{ id: number; body: string; likesCount: number; commentsCount: number; createdAt: string | null }>;
        comments: Array<{ id: number; body: string; postId: number; createdAt: string | null }>;
      };
      clinical?: CaseDashboardSummary;
    };
    professional?: {
      availableCourses: Course[];
      quizHistory: Attempt[];
      communityActivity: {
        posts: Array<{ id: number; body: string; likesCount: number; commentsCount: number; createdAt: string | null }>;
        comments: Array<{ id: number; body: string; postId: number; createdAt: string | null }>;
      };
      clinical?: CaseDashboardSummary;
    };
    instructor?: {
      stats: InstructorStats;
      courses: Course[];
      quizzes: QuizSummary[];
      clinical?: CaseDashboardSummary;
    };
    admin?: AdminOverview;
  };
}

export interface PublicProfile {
  id: number;
  fullName: string;
  username: string | null;
  bio: string | null;
  professionalTitle: string | null;
  accountType: AccountType;
  specialisation: string | null;
  qualifications: string | null;
  university: string | null;
  graduationYear: number | null;
  academicYear: number | null;
  country: string | null;
  city: string | null;
  avatarUrl: string | null;
  verified: boolean;
  verificationStatus: VerificationStatus;
  contactEmail: string | null;
  contactPhone: string | null;
  joinedAt: string | null;
}

// ----- Phase 03: Clinical Case Library -----

export type CaseStatus = "draft" | "submitted" | "under_review" | "revision_requested" | "approved" | "published" | "rejected" | "archived";
export type CaseDifficulty = "beginner" | "intermediate" | "advanced";
export type CaseLanguage = "ku" | "ar" | "en";

export interface CaseLabels {
  ku: string | null;
  ar: string | null;
  en: string | null;
}

export interface CaseSpecialty {
  id: number;
  slug: string;
  name: string;
  labels?: CaseLabels;
  descriptions?: CaseLabels;
  position?: number;
  isActive?: boolean;
  requiredSections?: string[] | null;
  casesCount?: number;
}

export interface CaseCategory {
  id: number;
  slug: string;
  name: string;
  labels?: CaseLabels;
  position?: number;
  isActive?: boolean;
  casesCount?: number;
}

export interface CaseTag {
  id: number;
  slug: string;
  name: string;
  labels?: CaseLabels;
  casesCount?: number;
}

export interface CaseAuthor {
  id: number;
  name: string;
  username: string | null;
  avatarUrl: string | null;
  professionalTitle: string | null;
  specialisation: string | null;
  accountType: AccountType;
  verified: boolean;
}

export interface CaseImage {
  id: number;
  caseId: number;
  stepId: number | null;
  mediaType: string;
  caption: string | null;
  description: string | null;
  stage: string | null;
  position: number;
  width: number | null;
  height: number | null;
  status: string;
  fileUrl: string;
  thumbnailUrl: string;
  removedAt?: string | null;
  createdAt: string | null;
  case?: { id: number; title: string; status: string; author: { id: number; name: string } | null } | null;
}

export interface CaseStep {
  id: number;
  title: string;
  description: string | null;
  position: number;
  imageIds: number[];
}

export interface CaseReference {
  label: string | null;
  citation: string | null;
  url: string | null;
}

export interface CasePermissions {
  canEdit: boolean;
  canDelete: boolean;
  canSubmit: boolean;
  canArchive: boolean;
  canManageMedia: boolean;
  canReview: boolean;
  canPublish: boolean;
  isOwner: boolean;
}

export interface ClinicalCase {
  id: number;
  status: CaseStatus;
  isFeatured: boolean;
  language: CaseLanguage;
  title: string;
  titles: { ku: string | null; ar: string | null; en: string | null };
  summary: string | null;
  summaries: { ku: string | null; ar: string | null; en: string | null };
  diagnosis: string | null;
  difficulty: CaseDifficulty;
  readingMinutes: number;
  viewsCount: number;
  bookmarksCount: number;
  commentsCount: number;
  bookmarkedByMe: boolean;
  imagesCount: number;
  coverImage: { id: number; thumbnailUrl: string; fileUrl: string; mediaType: string; width: number | null; height: number | null } | null;
  submittedAt: string | null;
  approvedAt: string | null;
  publishedAt: string | null;
  updatedAt: string | null;
  createdAt: string | null;
  author: CaseAuthor | null;
  specialty: CaseSpecialty | null;
  category: CaseCategory | null;
  tags: CaseTag[];
}

export interface ClinicalCaseDetail extends ClinicalCase {
  keywords: string | null;
  overview: string;
  chiefComplaint: string;
  history: string;
  examination: Record<string, string>;
  diagnostics: {
    clinical_findings: string;
    radiographic_findings: string;
    observations: string;
    final_diagnosis: string;
    differential: string[];
  };
  treatmentPlanning: Record<string, string>;
  outcome: Record<string, string>;
  discussion: string;
  learningPoints: string[];
  references: CaseReference[];
  consentConfirmed: boolean;
  consentConfirmedAt: string | null;
  presentSections: string[];
  steps: CaseStep[];
  images: CaseImage[];
  permissions: CasePermissions;
  reviewHistory?: CaseHistoryEntry[];
  assignedReviewers?: Array<{ id: number; name: string; email?: string }>;
}

export interface CaseHistoryEntry {
  id: number;
  action: string;
  fromStatus: string | null;
  toStatus: string | null;
  comment: string | null;
  isInternal: boolean;
  reviewer: { id: number; name: string } | null;
  createdAt: string | null;
}

export interface CaseCommentItem {
  id: number;
  caseId: number;
  parentId: number | null;
  body: string;
  status: string;
  editedAt: string | null;
  createdAt: string | null;
  canEdit: boolean;
  canDelete: boolean;
  canModerate: boolean;
  author: CaseAuthor | null;
  replies: CaseCommentItem[];
}

export interface CaseReportItem {
  id: number;
  reason: string;
  details: string | null;
  status: string;
  resolutionNote: string | null;
  reviewedAt: string | null;
  createdAt: string | null;
  reporter: { id: number; name: string; email?: string } | null;
  reviewer: { id: number; name: string } | null;
  clinicalCase: { id: number; title: string; status: string } | null;
  comment: { id: number; body: string; status: string; author: { id: number; name: string } | null } | null;
}

export interface CaseAuthorStats {
  total: number;
  byStatus: Record<CaseStatus, number>;
  published: number;
  drafts: number;
  pending: number;
  approved: number;
  revisionRequested: number;
  rejected: number;
  archived: number;
  totalViews: number;
  bookmarks: number;
}

export interface CaseReviewerStats {
  pending: number;
  submitted: number;
  underReview: number;
  approved: number;
  published: number;
  revisionRequested: number;
  rejected: number;
  reviewedByMe: number;
  averageTurnaroundHours: number | null;
  canPublish: boolean;
}

export interface CaseAdminStats {
  totals: {
    total: number;
    published: number;
    pendingSubmissions: number;
    underReview: number;
    approved: number;
    rejected: number;
    revisionRequested: number;
    draft: number;
    archived: number;
    bookmarks: number;
    comments: number;
    totalViews: number;
  };
  byStatus: Record<CaseStatus, number>;
  bySpecialty: Array<{ id: number; slug: string; name: string; labels: CaseLabels; publishedCases: number }>;
  publicationActivity: Array<{ month: string; count: number }>;
  submissionTrends: Array<{ month: string; count: number }>;
  averageReviewTurnaroundHours: number | null;
  averageSubmissionToPublishHours: number | null;
  mostViewed: Array<{ id: number; title: string; titles: { ku: string | null; ar: string | null; en: string | null }; viewsCount: number; commentsCount: number; publishedAt: string | null }>;
  topContributors: Array<{ userId: number; name: string; totalCases: number; publishedCases: number }>;
  moderation: {
    openReports: number;
    totalReports: number;
    hiddenComments: number;
    removedComments: number;
    removedImages: number;
    recentActions: Array<{
      id: number;
      action: string;
      targetType: string | null;
      targetId: number | null;
      moderator: { id: number; name: string } | null;
      targetUser: { id: number; name: string } | null;
      reason: string | null;
      createdAt: string | null;
    }>;
  };
}

export interface CaseSettings {
  allowStudentAuthoring: boolean;
  defaultRequiredSections: string[];
  availableSections: string[];
  availableDifficulties: string[];
  mediaTypes: string[];
}

export interface CaseDashboardSummary {
  savedCount: number;
  recentlyViewed: ClinicalCase[];
  specialties: CaseSpecialty[];
  discussionActivity: Array<{ id: number; body: string; status?: string; caseId: number; caseTitle: string | null; createdAt: string | null }>;
  myCases?: CaseAuthorStats;
  submittedCases?: ClinicalCase[];
  canAuthor?: boolean;
  review?: CaseReviewerStats | null;
  recentReviews?: Array<{ id: number; action: string; caseId: number; caseTitle: string | null; comment: string | null; createdAt: string | null }>;
  publishedCases?: ClinicalCase[];
}

export interface CaseAdminOverview {
  totals: CaseAdminStats["totals"];
  byStatus: CaseAdminStats["byStatus"];
  bySpecialty: CaseAdminStats["bySpecialty"];
  moderation: {
    openReports: number;
    hiddenComments: number;
    removedComments: number;
    removedImages: number;
    recentActions: CaseAdminStats["moderation"]["recentActions"];
  };
  submissionTrends: CaseAdminStats["submissionTrends"];
}

export interface CaseAdminOverviewExtension {
  clinical?: CaseAdminOverview;
}
