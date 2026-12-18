import type { Locale } from "@/i18n";
import type {
  AccountType,
  AdminOverview,
  CaseAdminStats,
  CaseAuthorStats,
  CaseCommentItem,
  CaseImage,
  CaseReportItem,
  CaseReviewerStats,
  CaseSettings,
  CaseSpecialty,
  CaseCategory,
  CaseTag,
  CaseHistoryEntry,
  ClinicalCase,
  ClinicalCaseDetail,
  Attempt,
  AuditLogItem,
  Category,
  Comment,
  ContentReport,
  Course,
  CourseDetail,
  DashboardData,
  Enrollment,
  InstructorStats,
  LessonDetail,
  ModerationAction,
  NotificationItem,
  PaginationMeta,
  Post,
  PublicProfile,
  QuizAdminStats,
  QuizDetail,
  QuizStudentStats,
  QuizSummary,
  RegisterPayload,
  RoleWithPermissions,
  UpdateProfilePayload,
  User,
} from "./types";

export class ApiError extends Error {
  status: number;
  code: string;
  errors: Record<string, string[]>;

  constructor(message: string, status = 0, code = "ERROR", errors: Record<string, string[]> = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.errors = errors;
  }
}

export interface ApiEnvelope<T> {
  success: boolean;
  message: string | null;
  data: T;
  meta: Record<string, unknown>;
}

function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

let csrfPromise: Promise<void> | null = null;

export async function ensureCsrf(): Promise<void> {
  if (!csrfPromise) {
    csrfPromise = fetch("/sanctum/csrf-cookie", {
      method: "GET",
      credentials: "include",
      headers: { Accept: "application/json", "X-Requested-With": "XMLHttpRequest" },
    })
      .then(() => undefined)
      .catch(() => undefined)
      .finally(() => {
        setTimeout(() => {
          csrfPromise = null;
        }, 100);
      });
  }
  return csrfPromise;
}

interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
  formData?: FormData;
  retryOnCsrf?: boolean;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<ApiEnvelope<T>> {
  const method = options.method ?? "GET";
  const headers: Record<string, string> = {
    Accept: "application/json",
    "X-Requested-With": "XMLHttpRequest",
  };

  let body: BodyInit | undefined;

  if (options.formData) {
    body = options.formData;
  } else if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(options.body);
  }

  if (method !== "GET") {
    const xsrf = readCookie("XSRF-TOKEN");
    if (xsrf) headers["X-XSRF-TOKEN"] = xsrf;
  }

  let response: Response;

  try {
    response = await fetch(path, {
      method,
      credentials: "include",
      headers,
      body,
    });
  } catch {
    throw new ApiError("Network request failed.", 0, "NETWORK");
  }

  if (response.status === 419 && options.retryOnCsrf !== false) {
    csrfPromise = null;
    await ensureCsrf();
    return apiRequest<T>(path, { ...options, retryOnCsrf: false });
  }

  let payload: Record<string, unknown> | null = null;
  try {
    payload = (await response.json()) as Record<string, unknown>;
  } catch {
    payload = null;
  }

  if (!response.ok || payload?.success === false) {
    const error = (payload?.error ?? {}) as { code?: string; details?: Record<string, string[]> };
    const errors = (payload?.errors as Record<string, string[]> | undefined) ?? error.details ?? {};
    const message = typeof payload?.message === "string" && payload.message ? payload.message : "Request failed.";
    throw new ApiError(message, response.status, error.code ?? `HTTP_${response.status}`, errors);
  }

  return (payload ?? { success: true, message: null, data: null, meta: {} }) as unknown as ApiEnvelope<T>;
}

// ----- Auth -----
export const authApi = {
  async register(payload: RegisterPayload): Promise<User> {
    await ensureCsrf();
    const res = await apiRequest<User>("/api/v1/auth/register", { method: "POST", body: payload });
    return res.data;
  },
  async login(email: string, password: string, remember: boolean): Promise<User> {
    await ensureCsrf();
    const res = await apiRequest<User>("/api/v1/auth/login", {
      method: "POST",
      body: { email, password, remember },
    });
    return res.data;
  },
  async me(): Promise<User | null> {
    try {
      const res = await apiRequest<User>("/api/v1/me");
      return res.data;
    } catch (error) {
      if (error instanceof ApiError && (error.status === 401 || error.status === 403)) return null;
      throw error;
    }
  },
  async logout(): Promise<void> {
    await ensureCsrf();
    await apiRequest<null>("/api/v1/auth/logout", { method: "POST" });
  },
  async forgotPassword(email: string): Promise<string | null> {
    await ensureCsrf();
    const res = await apiRequest<null>("/api/v1/auth/forgot-password", { method: "POST", body: { email } });
    return res.message;
  },
  async resetPassword(payload: { token: string; email: string; password: string; password_confirmation: string }) {
    await ensureCsrf();
    const res = await apiRequest<null>("/api/v1/auth/reset-password", { method: "POST", body: payload });
    return res.message;
  },
  async verifyEmail(id: string, hash: string, params: { expires?: string; signature?: string }) {
    await ensureCsrf();
    const query = new URLSearchParams();
    if (params.expires) query.set("expires", params.expires);
    if (params.signature) query.set("signature", params.signature);
    const res = await apiRequest<null>(`/api/v1/auth/email/verify/${encodeURIComponent(id)}/${encodeURIComponent(hash)}?${query.toString()}`);
    return res.message;
  },
  async resendVerification(): Promise<string | null> {
    await ensureCsrf();
    const res = await apiRequest<null>("/api/v1/auth/email/resend", { method: "POST" });
    return res.message;
  },
};

// ----- Profile -----
export const profileApi = {
  async update(payload: UpdateProfilePayload): Promise<User> {
    const res = await apiRequest<User>("/api/v1/profile", { method: "PATCH", body: payload });
    return res.data;
  },
  async uploadAvatar(file: File): Promise<User> {
    await ensureCsrf();
    const form = new FormData();
    form.append("avatar", file);
    const res = await apiRequest<User>("/api/v1/profile/avatar", { method: "POST", formData: form });
    return res.data;
  },
  async updateLanguage(locale: Locale): Promise<void> {
    await ensureCsrf();
    await apiRequest<{ locale: Locale }>("/api/v1/preferences/language", { method: "PATCH", body: { locale } });
  },
  async requestVerification(): Promise<User> {
    await ensureCsrf();
    const res = await apiRequest<User>("/api/v1/profile/request-verification", { method: "POST" });
    return res.data;
  },
};

// ----- Admin -----
export interface AdminUsersQuery {
  q?: string;
  account_type?: string;
  verification_status?: string;
  role?: string;
  status?: string;
  page?: number;
  per_page?: number;
}

function toQuery(query: object): string {
  const params = new URLSearchParams();
  Object.entries(query as Record<string, string | number | boolean | undefined | null>).forEach(([key, value]) => {
    if (value !== undefined && value !== "" && value !== null) params.set(key, String(value));
  });
  const str = params.toString();
  return str ? `?${str}` : "";
}

export const adminApi = {
  async overview(): Promise<AdminOverview> {
    const res = await apiRequest<AdminOverview>("/api/v1/admin/overview");
    return res.data;
  },
  async users(query: AdminUsersQuery): Promise<{ users: User[]; meta: PaginationMeta }> {
    const params = new URLSearchParams();
    Object.entries(query).forEach(([key, value]) => {
      if (value !== undefined && value !== "" && value !== null) params.set(key, String(value));
    });
    const res = await apiRequest<User[]>(`/api/v1/admin/users?${params.toString()}`);
    return {
      users: res.data,
      meta: res.meta as unknown as PaginationMeta,
    };
  },
  async updateRole(userId: number, role: string): Promise<User> {
    await ensureCsrf();
    const res = await apiRequest<User>(`/api/v1/admin/users/${userId}/role`, { method: "PATCH", body: { role } });
    return res.data;
  },
  async updateVerification(userId: number, decision: "approved" | "rejected", note?: string): Promise<User> {
    await ensureCsrf();
    const res = await apiRequest<User>(`/api/v1/admin/users/${userId}/verification`, {
      method: "PATCH",
      body: { decision, note: note || null },
    });
    return res.data;
  },
  async roles(): Promise<RoleWithPermissions[]> {
    const res = await apiRequest<RoleWithPermissions[]>("/api/v1/admin/roles");
    return res.data;
  },
  async updateStatus(userId: number, status: "active" | "suspended"): Promise<User> {
    await ensureCsrf();
    const res = await apiRequest<User>(`/api/v1/admin/users/${userId}/status`, { method: "PATCH", body: { status } });
    return res.data;
  },
  async verifications(query: { status?: string; page?: number; per_page?: number }): Promise<{ users: User[]; meta: PaginationMeta }> {
    const res = await apiRequest<User[]>(`/api/v1/admin/verifications${toQuery(query)}`);
    return { users: res.data, meta: res.meta as unknown as PaginationMeta };
  },
  async auditLogs(query: { action?: string; page?: number; per_page?: number }): Promise<{ logs: AuditLogItem[]; meta: PaginationMeta }> {
    const params = new URLSearchParams();
    Object.entries(query).forEach(([key, value]) => {
      if (value !== undefined && value !== "" && value !== null) params.set(key, String(value));
    });
    const res = await apiRequest<AuditLogItem[]>(`/api/v1/admin/audit-logs?${params.toString()}`);
    return { logs: res.data, meta: res.meta as unknown as PaginationMeta };
  },
};

export const ACCOUNT_TYPES: AccountType[] = ["student", "dentist", "specialist", "instructor"];

// ----- Phase 02: Dashboard -----
export const dashboardApi = {
  async get(): Promise<DashboardData> {
    const res = await apiRequest<DashboardData>("/api/v1/dashboard");
    return res.data;
  },
};

// ----- Phase 02: Notifications -----
export const notificationsApi = {
  async list(query: { filter?: "all" | "unread"; page?: number; per_page?: number } = {}): Promise<{
    items: NotificationItem[];
    meta: PaginationMeta & { unread?: number };
  }> {
    const res = await apiRequest<NotificationItem[]>(`/api/v1/notifications${toQuery(query)}`);
    return { items: res.data, meta: res.meta as unknown as PaginationMeta & { unread?: number } };
  },
  async unreadCount(): Promise<number> {
    const res = await apiRequest<{ unread: number }>("/api/v1/notifications/unread-count");
    return res.data.unread;
  },
  async markRead(id: string): Promise<NotificationItem> {
    await ensureCsrf();
    const res = await apiRequest<NotificationItem>(`/api/v1/notifications/${encodeURIComponent(id)}/read`, { method: "POST" });
    return res.data;
  },
  async markAll(): Promise<number> {
    await ensureCsrf();
    const res = await apiRequest<{ updated: number }>("/api/v1/notifications/read-all", { method: "POST" });
    return res.data.updated;
  },
};

// ----- Phase 02: Public profile -----
export const publicProfileApi = {
  async get(username: string): Promise<PublicProfile> {
    const res = await apiRequest<PublicProfile>(`/api/v1/profiles/${encodeURIComponent(username)}`);
    return res.data;
  },
};

// ----- Phase 02: Academy (learner) -----
export const academyApi = {
  async categories(): Promise<Category[]> {
    const res = await apiRequest<Category[]>("/api/v1/academy/categories");
    return res.data;
  },
  async courses(query: { q?: string; category?: string; sort?: string; page?: number; per_page?: number } = {}): Promise<{
    courses: Course[];
    meta: PaginationMeta;
  }> {
    const res = await apiRequest<Course[]>(`/api/v1/academy/courses${toQuery(query)}`);
    return { courses: res.data, meta: res.meta as unknown as PaginationMeta };
  },
  async course(slug: string): Promise<CourseDetail> {
    const res = await apiRequest<CourseDetail>(`/api/v1/academy/courses/${encodeURIComponent(slug)}`);
    return res.data;
  },
  async enroll(slug: string): Promise<CourseDetail> {
    await ensureCsrf();
    const res = await apiRequest<CourseDetail>(`/api/v1/academy/courses/${encodeURIComponent(slug)}/enroll`, { method: "POST" });
    return res.data;
  },
  async myCourses(query: { page?: number; per_page?: number } = {}): Promise<{ enrollments: Enrollment[]; meta: PaginationMeta }> {
    const res = await apiRequest<Enrollment[]>(`/api/v1/academy/my/courses${toQuery(query)}`);
    return { enrollments: res.data, meta: res.meta as unknown as PaginationMeta };
  },
  async lesson(id: number): Promise<LessonDetail> {
    const res = await apiRequest<LessonDetail>(`/api/v1/academy/lessons/${id}`);
    return res.data;
  },
  async completeLesson(id: number): Promise<{ completed: boolean; progress: LessonDetail["progress"] }> {
    await ensureCsrf();
    const res = await apiRequest<{ completed: boolean; progress: LessonDetail["progress"] }>(`/api/v1/academy/lessons/${id}/complete`, { method: "POST" });
    return res.data;
  },
  async uncompleteLesson(id: number): Promise<{ completed: boolean; progress: LessonDetail["progress"] }> {
    await ensureCsrf();
    const res = await apiRequest<{ completed: boolean; progress: LessonDetail["progress"] }>(`/api/v1/academy/lessons/${id}/complete`, { method: "DELETE" });
    return res.data;
  },
};

// ----- Phase 02: Academy (instructor/admin management) -----
export interface CoursePayload {
  title?: string;
  summary?: string | null;
  description?: string | null;
  category_id?: number | null;
  level?: string;
}

export interface LessonPayload {
  title?: string;
  content_type?: string;
  body?: string | null;
  video_url?: string | null;
  resource_name?: string | null;
  duration_minutes?: number | null;
  position?: number;
  section_id?: number;
}

export const academyManageApi = {
  async stats(): Promise<InstructorStats> {
    const res = await apiRequest<InstructorStats>("/api/v1/academy/manage/stats");
    return res.data;
  },
  async list(query: { q?: string; status?: string; page?: number; per_page?: number } = {}): Promise<{
    courses: Course[];
    meta: PaginationMeta;
  }> {
    const res = await apiRequest<Course[]>(`/api/v1/academy/manage/courses${toQuery(query)}`);
    return { courses: res.data, meta: res.meta as unknown as PaginationMeta };
  },
  async create(payload: CoursePayload): Promise<CourseDetail> {
    await ensureCsrf();
    const res = await apiRequest<CourseDetail>("/api/v1/academy/manage/courses", { method: "POST", body: payload });
    return res.data;
  },
  async get(id: number): Promise<CourseDetail> {
    const res = await apiRequest<CourseDetail>(`/api/v1/academy/manage/courses/${id}`);
    return res.data;
  },
  async update(id: number, payload: CoursePayload): Promise<CourseDetail> {
    await ensureCsrf();
    const res = await apiRequest<CourseDetail>(`/api/v1/academy/manage/courses/${id}`, { method: "PATCH", body: payload });
    return res.data;
  },
  async remove(id: number): Promise<void> {
    await ensureCsrf();
    await apiRequest<null>(`/api/v1/academy/manage/courses/${id}`, { method: "DELETE" });
  },
  async publish(id: number): Promise<Course> {
    await ensureCsrf();
    const res = await apiRequest<Course>(`/api/v1/academy/manage/courses/${id}/publish`, { method: "POST" });
    return res.data;
  },
  async unpublish(id: number): Promise<Course> {
    await ensureCsrf();
    const res = await apiRequest<Course>(`/api/v1/academy/manage/courses/${id}/unpublish`, { method: "POST" });
    return res.data;
  },
  async uploadThumbnail(id: number, file: File): Promise<Course> {
    await ensureCsrf();
    const form = new FormData();
    form.append("image", file);
    const res = await apiRequest<Course>(`/api/v1/academy/manage/courses/${id}/thumbnail`, { method: "POST", formData: form });
    return res.data;
  },
  async createSection(courseId: number, payload: { title: string; description?: string | null }): Promise<{ id: number; title: string }> {
    await ensureCsrf();
    const res = await apiRequest<{ id: number; title: string }>(`/api/v1/academy/manage/courses/${courseId}/sections`, { method: "POST", body: payload });
    return res.data;
  },
  async updateSection(id: number, payload: { title?: string; description?: string | null; position?: number }): Promise<{ id: number }> {
    await ensureCsrf();
    const res = await apiRequest<{ id: number }>(`/api/v1/academy/manage/sections/${id}`, { method: "PATCH", body: payload });
    return res.data;
  },
  async deleteSection(id: number): Promise<void> {
    await ensureCsrf();
    await apiRequest<null>(`/api/v1/academy/manage/sections/${id}`, { method: "DELETE" });
  },
  async createLesson(sectionId: number, payload: LessonPayload, image?: File | null, resource?: File | null): Promise<LessonDetail> {
    await ensureCsrf();
    const form = new FormData();
    Object.entries(payload).forEach(([key, value]) => {
      if (value !== undefined && value !== null) form.append(key, String(value));
    });
    if (image) form.append("image", image);
    if (resource) form.append("resource", resource);
    const res = await apiRequest<LessonDetail>(`/api/v1/academy/manage/sections/${sectionId}/lessons`, { method: "POST", formData: form });
    return res.data;
  },
  async updateLesson(id: number, payload: LessonPayload): Promise<LessonDetail> {
    await ensureCsrf();
    const res = await apiRequest<LessonDetail>(`/api/v1/academy/manage/lessons/${id}`, { method: "PATCH", body: payload });
    return res.data;
  },
  async uploadLessonImage(id: number, file: File): Promise<LessonDetail> {
    await ensureCsrf();
    const form = new FormData();
    form.append("image", file);
    const res = await apiRequest<LessonDetail>(`/api/v1/academy/manage/lessons/${id}/image`, { method: "POST", formData: form });
    return res.data;
  },
  async uploadLessonResource(id: number, file: File): Promise<LessonDetail> {
    await ensureCsrf();
    const form = new FormData();
    form.append("resource", file);
    const res = await apiRequest<LessonDetail>(`/api/v1/academy/manage/lessons/${id}/resource`, { method: "POST", formData: form });
    return res.data;
  },
  async deleteLesson(id: number): Promise<void> {
    await ensureCsrf();
    await apiRequest<null>(`/api/v1/academy/manage/lessons/${id}`, { method: "DELETE" });
  },
  async announce(courseId: number, payload: { title: string; body: string }): Promise<void> {
    await ensureCsrf();
    await apiRequest<unknown>(`/api/v1/academy/manage/courses/${courseId}/announcements`, { method: "POST", body: payload });
  },
};

// ----- Phase 02: Quizzes (student) -----
export const quizApi = {
  async categories(): Promise<Category[]> {
    const res = await apiRequest<Category[]>("/api/v1/quizzes/categories");
    return res.data;
  },
  async list(query: { q?: string; category?: string; page?: number; per_page?: number } = {}): Promise<{
    quizzes: QuizSummary[];
    meta: PaginationMeta;
  }> {
    const res = await apiRequest<QuizSummary[]>(`/api/v1/quizzes${toQuery(query)}`);
    return { quizzes: res.data, meta: res.meta as unknown as PaginationMeta };
  },
  async get(slug: string): Promise<QuizDetail> {
    const res = await apiRequest<QuizDetail>(`/api/v1/quizzes/${encodeURIComponent(slug)}`);
    return res.data;
  },
  async start(slug: string): Promise<Attempt> {
    await ensureCsrf();
    const res = await apiRequest<Attempt>(`/api/v1/quizzes/${encodeURIComponent(slug)}/attempts`, { method: "POST" });
    return res.data;
  },
  async attempt(id: number): Promise<Attempt> {
    const res = await apiRequest<Attempt>(`/api/v1/quizzes/attempts/${id}`);
    return res.data;
  },
  async submit(id: number, answers: Array<{ question_id: number; option_ids: number[] }>): Promise<Attempt> {
    await ensureCsrf();
    const res = await apiRequest<Attempt>(`/api/v1/quizzes/attempts/${id}/submit`, { method: "POST", body: { answers } });
    return res.data;
  },
  async myAttempts(query: { page?: number; per_page?: number } = {}): Promise<{ attempts: Attempt[]; meta: PaginationMeta }> {
    const res = await apiRequest<Attempt[]>(`/api/v1/quizzes/my/attempts${toQuery(query)}`);
    return { attempts: res.data, meta: res.meta as unknown as PaginationMeta };
  },
  async myStats(): Promise<QuizStudentStats> {
    const res = await apiRequest<QuizStudentStats>("/api/v1/quizzes/my/stats");
    return res.data;
  },
};

// ----- Phase 02: Quizzes (management) -----
export interface QuizPayload {
  title?: string;
  description?: string | null;
  category_id?: number | null;
  time_limit_minutes?: number | null;
  pass_score?: number;
  max_attempts?: number | null;
  shuffle_questions?: boolean;
  available_from?: string | null;
  available_until?: string | null;
}

export interface QuestionPayload {
  question?: string;
  type?: "single" | "multiple";
  explanation?: string | null;
  points?: number;
  position?: number;
  options?: Array<{ id?: number; option_text: string; is_correct: boolean; position?: number }>;
}

export const quizManageApi = {
  async list(query: { q?: string; status?: string; page?: number; per_page?: number } = {}): Promise<{
    quizzes: QuizSummary[];
    meta: PaginationMeta;
  }> {
    const res = await apiRequest<QuizSummary[]>(`/api/v1/quizzes/manage/quizzes${toQuery(query)}`);
    return { quizzes: res.data, meta: res.meta as unknown as PaginationMeta };
  },
  async create(payload: QuizPayload): Promise<QuizDetail> {
    await ensureCsrf();
    const res = await apiRequest<QuizDetail>("/api/v1/quizzes/manage/quizzes", { method: "POST", body: payload });
    return res.data;
  },
  async get(id: number): Promise<QuizDetail> {
    const res = await apiRequest<QuizDetail>(`/api/v1/quizzes/manage/quizzes/${id}`);
    return res.data;
  },
  async update(id: number, payload: QuizPayload): Promise<QuizDetail> {
    await ensureCsrf();
    const res = await apiRequest<QuizDetail>(`/api/v1/quizzes/manage/quizzes/${id}`, { method: "PATCH", body: payload });
    return res.data;
  },
  async remove(id: number): Promise<void> {
    await ensureCsrf();
    await apiRequest<null>(`/api/v1/quizzes/manage/quizzes/${id}`, { method: "DELETE" });
  },
  async publish(id: number): Promise<QuizDetail> {
    await ensureCsrf();
    const res = await apiRequest<QuizDetail>(`/api/v1/quizzes/manage/quizzes/${id}/publish`, { method: "POST" });
    return res.data;
  },
  async unpublish(id: number): Promise<QuizDetail> {
    await ensureCsrf();
    const res = await apiRequest<QuizDetail>(`/api/v1/quizzes/manage/quizzes/${id}/unpublish`, { method: "POST" });
    return res.data;
  },
  async addQuestion(quizId: number, payload: QuestionPayload): Promise<QuizDetail> {
    await ensureCsrf();
    const res = await apiRequest<QuizDetail>(`/api/v1/quizzes/manage/quizzes/${quizId}/questions`, { method: "POST", body: payload });
    return res.data;
  },
  async updateQuestion(questionId: number, payload: QuestionPayload): Promise<QuizDetail> {
    await ensureCsrf();
    const res = await apiRequest<QuizDetail>(`/api/v1/quizzes/manage/questions/${questionId}`, { method: "PATCH", body: payload });
    return res.data;
  },
  async deleteQuestion(questionId: number): Promise<QuizDetail> {
    await ensureCsrf();
    const res = await apiRequest<QuizDetail>(`/api/v1/quizzes/manage/questions/${questionId}`, { method: "DELETE" });
    return res.data;
  },
  async stats(id: number): Promise<QuizAdminStats> {
    const res = await apiRequest<QuizAdminStats>(`/api/v1/quizzes/manage/quizzes/${id}/stats`);
    return res.data;
  },
};

// ----- Phase 02: Community -----
export interface PostPayload {
  body?: string;
  category_id?: number | null;
}

export const communityApi = {
  async categories(): Promise<Category[]> {
    const res = await apiRequest<Category[]>("/api/v1/community/categories");
    return res.data;
  },
  async posts(query: { q?: string; category?: string; sort?: string; status?: string; include_hidden?: boolean; page?: number; per_page?: number } = {}): Promise<{
    posts: Post[];
    meta: PaginationMeta;
  }> {
    const res = await apiRequest<Post[]>(`/api/v1/community/posts${toQuery(query)}`);
    return { posts: res.data, meta: res.meta as unknown as PaginationMeta };
  },
  async post(id: number): Promise<Post> {
    const res = await apiRequest<Post>(`/api/v1/community/posts/${id}`);
    return res.data;
  },
  async createPost(payload: PostPayload, image?: File | null): Promise<Post> {
    await ensureCsrf();
    if (image) {
      const form = new FormData();
      if (payload.body !== undefined) form.append("body", payload.body);
      if (payload.category_id != null) form.append("category_id", String(payload.category_id));
      form.append("image", image);
      const res = await apiRequest<Post>("/api/v1/community/posts", { method: "POST", formData: form });
      return res.data;
    }
    const res = await apiRequest<Post>("/api/v1/community/posts", { method: "POST", body: payload });
    return res.data;
  },
  async updatePost(id: number, payload: PostPayload): Promise<Post> {
    await ensureCsrf();
    const res = await apiRequest<Post>(`/api/v1/community/posts/${id}`, { method: "PATCH", body: payload });
    return res.data;
  },
  async uploadImage(id: number, file: File): Promise<Post> {
    await ensureCsrf();
    const form = new FormData();
    form.append("image", file);
    const res = await apiRequest<Post>(`/api/v1/community/posts/${id}/image`, { method: "POST", formData: form });
    return res.data;
  },
  async removeImage(id: number): Promise<Post> {
    await ensureCsrf();
    const res = await apiRequest<Post>(`/api/v1/community/posts/${id}/image`, { method: "DELETE" });
    return res.data;
  },
  async deletePost(id: number): Promise<void> {
    await ensureCsrf();
    await apiRequest<null>(`/api/v1/community/posts/${id}`, { method: "DELETE" });
  },
  async like(id: number): Promise<{ liked: boolean; likesCount: number }> {
    await ensureCsrf();
    const res = await apiRequest<{ liked: boolean; likesCount: number }>(`/api/v1/community/posts/${id}/like`, { method: "POST" });
    return res.data;
  },
  async unlike(id: number): Promise<{ liked: boolean; likesCount: number }> {
    await ensureCsrf();
    const res = await apiRequest<{ liked: boolean; likesCount: number }>(`/api/v1/community/posts/${id}/like`, { method: "DELETE" });
    return res.data;
  },
  async comments(postId: number, query: { page?: number; per_page?: number } = {}): Promise<{
    comments: Comment[];
    meta: PaginationMeta;
  }> {
    const res = await apiRequest<Comment[]>(`/api/v1/community/posts/${postId}/comments${toQuery(query)}`);
    return { comments: res.data, meta: res.meta as unknown as PaginationMeta };
  },
  async addComment(postId: number, body: string): Promise<Comment> {
    await ensureCsrf();
    const res = await apiRequest<Comment>(`/api/v1/community/posts/${postId}/comments`, { method: "POST", body: { body } });
    return res.data;
  },
  async updateComment(id: number, body: string): Promise<Comment> {
    await ensureCsrf();
    const res = await apiRequest<Comment>(`/api/v1/community/comments/${id}`, { method: "PATCH", body: { body } });
    return res.data;
  },
  async deleteComment(id: number): Promise<void> {
    await ensureCsrf();
    await apiRequest<null>(`/api/v1/community/comments/${id}`, { method: "DELETE" });
  },
  async report(payload: { reportable_type: "post" | "comment"; reportable_id: number; reason: string; details?: string }): Promise<void> {
    await ensureCsrf();
    await apiRequest<unknown>("/api/v1/community/reports", { method: "POST", body: payload });
  },
};

// ----- Phase 02: Moderation -----
export const moderationApi = {
  async reports(query: { status?: string; page?: number; per_page?: number } = {}): Promise<{
    reports: ContentReport[];
    meta: PaginationMeta;
  }> {
    const res = await apiRequest<ContentReport[]>(`/api/v1/admin/moderation/reports${toQuery(query)}`);
    return { reports: res.data, meta: res.meta as unknown as PaginationMeta };
  },
  async updateReport(id: number, payload: { status: "reviewed" | "dismissed" | "actioned"; resolution_note?: string | null }): Promise<ContentReport> {
    await ensureCsrf();
    const res = await apiRequest<ContentReport>(`/api/v1/admin/moderation/reports/${id}`, { method: "PATCH", body: payload });
    return res.data;
  },
  async hidePost(id: number, payload: { reason?: string; report_id?: number } = {}): Promise<Post> {
    await ensureCsrf();
    const res = await apiRequest<Post>(`/api/v1/admin/moderation/posts/${id}/hide`, { method: "POST", body: payload });
    return res.data;
  },
  async restorePost(id: number, payload: { reason?: string; report_id?: number } = {}): Promise<Post> {
    await ensureCsrf();
    const res = await apiRequest<Post>(`/api/v1/admin/moderation/posts/${id}/restore`, { method: "POST", body: payload });
    return res.data;
  },
  async hideComment(id: number, payload: { reason?: string; report_id?: number } = {}): Promise<Comment> {
    await ensureCsrf();
    const res = await apiRequest<Comment>(`/api/v1/admin/moderation/comments/${id}/hide`, { method: "POST", body: payload });
    return res.data;
  },
  async restoreComment(id: number, payload: { reason?: string; report_id?: number } = {}): Promise<Comment> {
    await ensureCsrf();
    const res = await apiRequest<Comment>(`/api/v1/admin/moderation/comments/${id}/restore`, { method: "POST", body: payload });
    return res.data;
  },
  async actions(query: { action?: string; page?: number; per_page?: number } = {}): Promise<{
    actions: ModerationAction[];
    meta: PaginationMeta;
  }> {
    const res = await apiRequest<ModerationAction[]>(`/api/v1/admin/moderation/actions${toQuery(query)}`);
    return { actions: res.data, meta: res.meta as unknown as PaginationMeta };
  },
};


// ----- Phase 03: Clinical Case Library (public) -----
export interface CaseListQuery {
  q?: string;
  specialty?: string;
  category?: string;
  difficulty?: string;
  language?: string;
  tag?: string;
  author?: string;
  date_from?: string;
  date_to?: string;
  status?: string;
  sort?: string;
  page?: number;
  per_page?: number;
}

export interface CasePayload {
  language?: string;
  title_ku?: string | null;
  title_ar?: string | null;
  title_en?: string | null;
  summary_ku?: string | null;
  summary_ar?: string | null;
  summary_en?: string | null;
  specialty_id?: number | null;
  category_id?: number | null;
  difficulty?: string;
  diagnosis?: string | null;
  keywords?: string | null;
  tag_ids?: number[];
  overview?: string | null;
  chief_complaint?: string | null;
  history?: string | null;
  examination?: Record<string, string>;
  diagnostics?: {
    clinical_findings?: string;
    radiographic_findings?: string;
    observations?: string;
    differential?: string[];
    final_diagnosis?: string;
  };
  treatment_planning?: Record<string, string>;
  outcome?: Record<string, string>;
  discussion?: string | null;
  learning_points?: string[];
  references?: Array<{ label?: string | null; citation?: string | null; url?: string | null }>;
  consent_confirmed?: boolean;
  is_featured?: boolean;
}

export const casesApi = {
  async list(query: CaseListQuery = {}): Promise<{ cases: ClinicalCase[]; meta: PaginationMeta }> {
    const res = await apiRequest<ClinicalCase[]>(`/api/v1/cases${toQuery(query)}`);
    return { cases: res.data, meta: res.meta as unknown as PaginationMeta };
  },
  async featured(limit = 6): Promise<ClinicalCase[]> {
    const res = await apiRequest<ClinicalCase[]>(`/api/v1/cases/featured?limit=${limit}`);
    return res.data;
  },
  async popular(limit = 6): Promise<ClinicalCase[]> {
    const res = await apiRequest<ClinicalCase[]>(`/api/v1/cases/popular?limit=${limit}`);
    return res.data;
  },
  async recent(limit = 6): Promise<ClinicalCase[]> {
    const res = await apiRequest<ClinicalCase[]>(`/api/v1/cases/recent?limit=${limit}`);
    return res.data;
  },
  async specialties(): Promise<CaseSpecialty[]> {
    const res = await apiRequest<CaseSpecialty[]>("/api/v1/cases/specialties");
    return res.data;
  },
  async categories(): Promise<CaseCategory[]> {
    const res = await apiRequest<CaseCategory[]>("/api/v1/cases/categories");
    return res.data;
  },
  async tags(): Promise<CaseTag[]> {
    const res = await apiRequest<CaseTag[]>("/api/v1/cases/tags");
    return res.data;
  },
  async get(id: number): Promise<ClinicalCaseDetail> {
    const res = await apiRequest<ClinicalCaseDetail>(`/api/v1/cases/${id}`);
    return res.data;
  },
  async view(id: number): Promise<number> {
    await ensureCsrf();
    const res = await apiRequest<{ viewsCount: number }>(`/api/v1/cases/${id}/view`, { method: "POST" });
    return res.data.viewsCount;
  },
  async comments(caseId: number, query: { page?: number; per_page?: number } = {}): Promise<{ comments: CaseCommentItem[]; meta: PaginationMeta }> {
    const res = await apiRequest<CaseCommentItem[]>(`/api/v1/cases/${caseId}/comments${toQuery(query)}`);
    return { comments: res.data, meta: res.meta as unknown as PaginationMeta };
  },
  async addComment(caseId: number, body: string, parentId?: number | null): Promise<CaseCommentItem> {
    await ensureCsrf();
    const res = await apiRequest<CaseCommentItem>(`/api/v1/cases/${caseId}/comments`, {
      method: "POST",
      body: { body, parent_id: parentId ?? null },
    });
    return res.data;
  },
  async updateComment(commentId: number, body: string): Promise<CaseCommentItem> {
    await ensureCsrf();
    const res = await apiRequest<CaseCommentItem>(`/api/v1/cases/comments/${commentId}`, { method: "PATCH", body: { body } });
    return res.data;
  },
  async deleteComment(commentId: number): Promise<void> {
    await ensureCsrf();
    await apiRequest<null>(`/api/v1/cases/comments/${commentId}`, { method: "DELETE" });
  },
  async report(payload: { target_type: "case" | "comment"; target_id: number; reason: string; details?: string }): Promise<void> {
    await ensureCsrf();
    await apiRequest<unknown>("/api/v1/cases/reports", { method: "POST", body: payload });
  },
  async bookmark(caseId: number): Promise<{ bookmarked: boolean; bookmarksCount: number }> {
    await ensureCsrf();
    const res = await apiRequest<{ bookmarked: boolean; bookmarksCount: number }>(`/api/v1/cases/${caseId}/bookmark`, { method: "POST" });
    return res.data;
  },
  async unbookmark(caseId: number): Promise<{ bookmarked: boolean; bookmarksCount: number }> {
    await ensureCsrf();
    const res = await apiRequest<{ bookmarked: boolean; bookmarksCount: number }>(`/api/v1/cases/${caseId}/bookmark`, { method: "DELETE" });
    return res.data;
  },
  async history(caseId: number): Promise<CaseHistoryEntry[]> {
    const res = await apiRequest<CaseHistoryEntry[]>(`/api/v1/cases/${caseId}/history`);
    return res.data;
  },
};

// ----- Phase 03: Case authoring -----
export interface CaseImageMeta {
  media_type?: string;
  caption?: string | null;
  description?: string | null;
  stage?: string | null;
  step_id?: number | null;
  position?: number;
}

export const caseAuthoringApi = {
  async mine(query: { status?: string; specialty?: string; q?: string; page?: number; per_page?: number } = {}): Promise<{ cases: ClinicalCase[]; meta: PaginationMeta }> {
    const res = await apiRequest<ClinicalCase[]>(`/api/v1/cases/me/submissions${toQuery(query)}`);
    return { cases: res.data, meta: res.meta as unknown as PaginationMeta };
  },
  async stats(): Promise<CaseAuthorStats> {
    const res = await apiRequest<CaseAuthorStats>("/api/v1/cases/me/stats");
    return res.data;
  },
  async bookmarks(query: { specialty?: string; q?: string; page?: number; per_page?: number } = {}): Promise<{ cases: ClinicalCase[]; meta: PaginationMeta }> {
    const res = await apiRequest<ClinicalCase[]>(`/api/v1/cases/me/bookmarks${toQuery(query)}`);
    return { cases: res.data, meta: res.meta as unknown as PaginationMeta };
  },
  async recentlyViewed(limit = 6): Promise<ClinicalCase[]> {
    const res = await apiRequest<ClinicalCase[]>(`/api/v1/cases/me/recently-viewed?limit=${limit}`);
    return res.data;
  },
  async create(payload: CasePayload): Promise<ClinicalCaseDetail> {
    await ensureCsrf();
    const res = await apiRequest<ClinicalCaseDetail>("/api/v1/cases/manage", { method: "POST", body: payload });
    return res.data;
  },
  async get(id: number): Promise<ClinicalCaseDetail> {
    const res = await apiRequest<ClinicalCaseDetail>(`/api/v1/cases/manage/${id}`);
    return res.data;
  },
  async update(id: number, payload: CasePayload): Promise<ClinicalCaseDetail> {
    await ensureCsrf();
    const res = await apiRequest<ClinicalCaseDetail>(`/api/v1/cases/manage/${id}`, { method: "PATCH", body: payload });
    return res.data;
  },
  async remove(id: number): Promise<void> {
    await ensureCsrf();
    await apiRequest<null>(`/api/v1/cases/manage/${id}`, { method: "DELETE" });
  },
  async submit(id: number): Promise<ClinicalCaseDetail> {
    await ensureCsrf();
    const res = await apiRequest<ClinicalCaseDetail>(`/api/v1/cases/manage/${id}/submit`, { method: "POST" });
    return res.data;
  },
  async archive(id: number): Promise<ClinicalCaseDetail> {
    await ensureCsrf();
    const res = await apiRequest<ClinicalCaseDetail>(`/api/v1/cases/manage/${id}/archive`, { method: "POST" });
    return res.data;
  },
  async restore(id: number): Promise<ClinicalCaseDetail> {
    await ensureCsrf();
    const res = await apiRequest<ClinicalCaseDetail>(`/api/v1/cases/manage/${id}/restore`, { method: "POST" });
    return res.data;
  },
  async uploadImage(caseId: number, file: File, meta: CaseImageMeta = {}): Promise<CaseImage> {
    await ensureCsrf();
    const form = new FormData();
    form.append("image", file);
    Object.entries(meta).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== "") form.append(key, String(value));
    });
    const res = await apiRequest<CaseImage>(`/api/v1/cases/manage/${caseId}/images`, { method: "POST", formData: form });
    return res.data;
  },
  async updateImage(caseId: number, imageId: number, meta: CaseImageMeta): Promise<CaseImage> {
    await ensureCsrf();
    const res = await apiRequest<CaseImage>(`/api/v1/cases/manage/${caseId}/images/${imageId}`, { method: "PATCH", body: meta });
    return res.data;
  },
  async deleteImage(caseId: number, imageId: number): Promise<void> {
    await ensureCsrf();
    await apiRequest<null>(`/api/v1/cases/manage/${caseId}/images/${imageId}`, { method: "DELETE" });
  },
  async reorderImages(caseId: number, ids: number[]): Promise<void> {
    await ensureCsrf();
    await apiRequest<null>(`/api/v1/cases/manage/${caseId}/images/reorder`, { method: "POST", body: { ids } });
  },
  async createStep(caseId: number, payload: { title: string; description?: string | null }): Promise<{ id: number; title: string; description: string | null; position: number }> {
    await ensureCsrf();
    const res = await apiRequest<{ id: number; title: string; description: string | null; position: number }>(`/api/v1/cases/manage/${caseId}/steps`, { method: "POST", body: payload });
    return res.data;
  },
  async updateStep(caseId: number, stepId: number, payload: { title?: string; description?: string | null; position?: number }): Promise<{ id: number }> {
    await ensureCsrf();
    const res = await apiRequest<{ id: number }>(`/api/v1/cases/manage/${caseId}/steps/${stepId}`, { method: "PATCH", body: payload });
    return res.data;
  },
  async deleteStep(caseId: number, stepId: number): Promise<void> {
    await ensureCsrf();
    await apiRequest<null>(`/api/v1/cases/manage/${caseId}/steps/${stepId}`, { method: "DELETE" });
  },
  async reorderSteps(caseId: number, stepIds: number[]): Promise<void> {
    await ensureCsrf();
    await apiRequest<null>(`/api/v1/cases/manage/${caseId}/steps/reorder`, { method: "POST", body: { step_ids: stepIds } });
  },
};

// ----- Phase 03: Case review -----
export const caseReviewApi = {
  async queue(query: { status?: string; specialty?: string; assigned?: string; q?: string; page?: number; per_page?: number } = {}): Promise<{ cases: ClinicalCase[]; meta: PaginationMeta }> {
    const res = await apiRequest<ClinicalCase[]>(`/api/v1/cases/review${toQuery(query)}`);
    return { cases: res.data, meta: res.meta as unknown as PaginationMeta };
  },
  async stats(): Promise<CaseReviewerStats> {
    const res = await apiRequest<CaseReviewerStats>("/api/v1/cases/review/stats");
    return res.data;
  },
  async show(id: number): Promise<ClinicalCaseDetail> {
    const res = await apiRequest<ClinicalCaseDetail>(`/api/v1/cases/review/${id}`);
    return res.data;
  },
  async start(id: number): Promise<ClinicalCaseDetail> {
    await ensureCsrf();
    const res = await apiRequest<ClinicalCaseDetail>(`/api/v1/cases/review/${id}/start`, { method: "POST" });
    return res.data;
  },
  async requestRevision(id: number, comment: string): Promise<ClinicalCaseDetail> {
    await ensureCsrf();
    const res = await apiRequest<ClinicalCaseDetail>(`/api/v1/cases/review/${id}/request-revision`, { method: "POST", body: { comment } });
    return res.data;
  },
  async approve(id: number, comment?: string): Promise<ClinicalCaseDetail> {
    await ensureCsrf();
    const res = await apiRequest<ClinicalCaseDetail>(`/api/v1/cases/review/${id}/approve`, { method: "POST", body: { comment: comment || null } });
    return res.data;
  },
  async reject(id: number, reason: string): Promise<ClinicalCaseDetail> {
    await ensureCsrf();
    const res = await apiRequest<ClinicalCaseDetail>(`/api/v1/cases/review/${id}/reject`, { method: "POST", body: { reason } });
    return res.data;
  },
  async publish(id: number): Promise<ClinicalCaseDetail> {
    await ensureCsrf();
    const res = await apiRequest<ClinicalCaseDetail>(`/api/v1/cases/review/${id}/publish`, { method: "POST" });
    return res.data;
  },
  async unpublish(id: number): Promise<ClinicalCaseDetail> {
    await ensureCsrf();
    const res = await apiRequest<ClinicalCaseDetail>(`/api/v1/cases/review/${id}/unpublish`, { method: "POST" });
    return res.data;
  },
  async note(id: number, comment: string): Promise<void> {
    await ensureCsrf();
    await apiRequest<unknown>(`/api/v1/cases/review/${id}/note`, { method: "POST", body: { comment } });
  },
  async assign(id: number, reviewerId: number): Promise<void> {
    await ensureCsrf();
    await apiRequest<unknown>(`/api/v1/cases/review/${id}/assign`, { method: "POST", body: { reviewer_id: reviewerId } });
  },
};

// ----- Phase 03: Clinical moderation -----
export const caseModerationApi = {
  async reports(query: { status?: string; page?: number; per_page?: number } = {}): Promise<{ reports: CaseReportItem[]; meta: PaginationMeta }> {
    const res = await apiRequest<CaseReportItem[]>(`/api/v1/cases/moderation/reports${toQuery(query)}`);
    return { reports: res.data, meta: res.meta as unknown as PaginationMeta };
  },
  async updateReport(id: number, payload: { status: "reviewed" | "dismissed" | "actioned"; resolution_note?: string | null }): Promise<CaseReportItem> {
    await ensureCsrf();
    const res = await apiRequest<CaseReportItem>(`/api/v1/cases/moderation/reports/${id}`, { method: "PATCH", body: payload });
    return res.data;
  },
  async commentAction(commentId: number, action: "hide" | "restore" | "remove", payload: { reason?: string; report_id?: number } = {}): Promise<CaseCommentItem> {
    await ensureCsrf();
    const res = await apiRequest<CaseCommentItem>(`/api/v1/cases/moderation/comments/${commentId}/${action}`, { method: "POST", body: payload });
    return res.data;
  },
  async actions(query: { action?: string; page?: number; per_page?: number } = {}): Promise<{ actions: ModerationAction[]; meta: PaginationMeta }> {
    const res = await apiRequest<ModerationAction[]>(`/api/v1/cases/moderation/actions${toQuery(query)}`);
    return { actions: res.data, meta: res.meta as unknown as PaginationMeta };
  },
};

// ----- Phase 03: Clinical administration -----
export interface SpecialtyPayload {
  name_en?: string;
  name_ku?: string | null;
  name_ar?: string | null;
  description_en?: string | null;
  description_ku?: string | null;
  description_ar?: string | null;
  slug?: string | null;
  position?: number;
  is_active?: boolean;
  required_sections?: string[] | null;
}

export interface TagPayload {
  name_en?: string;
  name_ku?: string | null;
  name_ar?: string | null;
  slug?: string | null;
}

export const caseAdminApi = {
  async stats(): Promise<CaseAdminStats> {
    const res = await apiRequest<CaseAdminStats>("/api/v1/cases/admin/stats");
    return res.data;
  },
  async cases(query: { status?: string; specialty?: string; author?: string; featured?: string; q?: string; page?: number; per_page?: number } = {}): Promise<{ cases: ClinicalCase[]; meta: PaginationMeta }> {
    const res = await apiRequest<ClinicalCase[]>(`/api/v1/cases/admin/cases${toQuery(query)}`);
    return { cases: res.data, meta: res.meta as unknown as PaginationMeta };
  },
  async feature(id: number, isFeatured: boolean): Promise<ClinicalCase> {
    await ensureCsrf();
    const res = await apiRequest<ClinicalCase>(`/api/v1/cases/admin/cases/${id}/feature`, { method: "POST", body: { is_featured: isFeatured } });
    return res.data;
  },
  async media(query: { status?: string; case_id?: number; media_type?: string; page?: number; per_page?: number } = {}): Promise<{ media: CaseImage[]; meta: PaginationMeta }> {
    const res = await apiRequest<CaseImage[]>(`/api/v1/cases/admin/media${toQuery(query)}`);
    return { media: res.data, meta: res.meta as unknown as PaginationMeta };
  },
  async removeMedia(id: number, reason?: string): Promise<CaseImage> {
    await ensureCsrf();
    const res = await apiRequest<CaseImage>(`/api/v1/cases/admin/media/${id}`, { method: "DELETE", body: { reason: reason || null } });
    return res.data;
  },
  async reviewers(): Promise<Array<{ id: number; name: string; email: string; accountType: string; specialisation: string | null; roles: string[] }>> {
    const res = await apiRequest<Array<{ id: number; name: string; email: string; accountType: string; specialisation: string | null; roles: string[] }>>("/api/v1/cases/admin/reviewers");
    return res.data;
  },
  async specialties(): Promise<CaseSpecialty[]> {
    const res = await apiRequest<CaseSpecialty[]>("/api/v1/cases/admin/specialties");
    return res.data;
  },
  async createSpecialty(payload: SpecialtyPayload): Promise<CaseSpecialty> {
    await ensureCsrf();
    const res = await apiRequest<CaseSpecialty>("/api/v1/cases/admin/specialties", { method: "POST", body: payload });
    return res.data;
  },
  async updateSpecialty(id: number, payload: SpecialtyPayload): Promise<CaseSpecialty> {
    await ensureCsrf();
    const res = await apiRequest<CaseSpecialty>(`/api/v1/cases/admin/specialties/${id}`, { method: "PATCH", body: payload });
    return res.data;
  },
  async deleteSpecialty(id: number): Promise<void> {
    await ensureCsrf();
    await apiRequest<null>(`/api/v1/cases/admin/specialties/${id}`, { method: "DELETE" });
  },
  async reorderSpecialties(ids: number[]): Promise<void> {
    await ensureCsrf();
    await apiRequest<null>("/api/v1/cases/admin/specialties/reorder", { method: "POST", body: { ids } });
  },
  async categories(): Promise<CaseCategory[]> {
    const res = await apiRequest<CaseCategory[]>("/api/v1/cases/admin/categories");
    return res.data;
  },
  async createCategory(payload: SpecialtyPayload): Promise<CaseCategory> {
    await ensureCsrf();
    const res = await apiRequest<CaseCategory>("/api/v1/cases/admin/categories", { method: "POST", body: payload });
    return res.data;
  },
  async updateCategory(id: number, payload: SpecialtyPayload): Promise<CaseCategory> {
    await ensureCsrf();
    const res = await apiRequest<CaseCategory>(`/api/v1/cases/admin/categories/${id}`, { method: "PATCH", body: payload });
    return res.data;
  },
  async deleteCategory(id: number): Promise<void> {
    await ensureCsrf();
    await apiRequest<null>(`/api/v1/cases/admin/categories/${id}`, { method: "DELETE" });
  },
  async reorderCategories(ids: number[]): Promise<void> {
    await ensureCsrf();
    await apiRequest<null>("/api/v1/cases/admin/categories/reorder", { method: "POST", body: { ids } });
  },
  async tags(): Promise<CaseTag[]> {
    const res = await apiRequest<CaseTag[]>("/api/v1/cases/admin/tags");
    return res.data;
  },
  async createTag(payload: TagPayload): Promise<CaseTag> {
    await ensureCsrf();
    const res = await apiRequest<CaseTag>("/api/v1/cases/admin/tags", { method: "POST", body: payload });
    return res.data;
  },
  async updateTag(id: number, payload: TagPayload): Promise<CaseTag> {
    await ensureCsrf();
    const res = await apiRequest<CaseTag>(`/api/v1/cases/admin/tags/${id}`, { method: "PATCH", body: payload });
    return res.data;
  },
  async deleteTag(id: number): Promise<void> {
    await ensureCsrf();
    await apiRequest<null>(`/api/v1/cases/admin/tags/${id}`, { method: "DELETE" });
  },
  async settings(): Promise<CaseSettings> {
    const res = await apiRequest<CaseSettings>("/api/v1/cases/admin/settings");
    return res.data;
  },
  async updateSettings(payload: { allow_student_authoring?: boolean; default_required_sections?: string[] }): Promise<CaseSettings> {
    await ensureCsrf();
    const res = await apiRequest<CaseSettings>("/api/v1/cases/admin/settings", { method: "PATCH", body: payload });
    return res.data;
  },
};
