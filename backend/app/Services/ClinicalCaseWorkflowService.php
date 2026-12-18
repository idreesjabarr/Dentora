<?php

namespace App\Services;

use App\Models\ClinicalCase;
use App\Models\ClinicalCaseComment;
use App\Models\ClinicalCaseReport;
use App\Models\ClinicalCaseReview;
use App\Models\ClinicalSpecialty;
use App\Models\ModerationAction;
use App\Models\Permission;
use App\Models\User;
use App\Support\HtmlSanitizer;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException;

class ClinicalCaseWorkflowService
{
    public function __construct(
        private readonly AuditService $audit,
        private readonly NotificationService $notifications,
        private readonly ClinicalCaseService $cases,
    ) {}

    // ----- Author transitions -----

    public function submit(User $user, ClinicalCase $case): ClinicalCase
    {
        Gate::forUser($user)->authorize('submit', $case);

        $this->assertSubmittable($case);

        $from = $case->status;

        DB::transaction(function () use ($user, $case, $from) {
            $case->update([
                'status' => ClinicalCase::STATUS_SUBMITTED,
                'submitted_at' => now(),
            ]);

            ClinicalCaseReview::create([
                'clinical_case_id' => $case->id,
                'reviewer_id' => $user->id,
                'action' => $from === ClinicalCase::STATUS_DRAFT ? 'submitted' : 'resubmitted',
                'from_status' => $from,
                'to_status' => ClinicalCase::STATUS_SUBMITTED,
                'comment' => null,
                'is_internal' => false,
                'created_at' => now(),
            ]);

            $this->audit->log('clinical.case_submitted', $case, 'Clinical case submitted for review.', ['case_id' => $case->id, 'from' => $from], $user->id);
        });

        $this->notifyReviewers($case, 'New clinical case submission', 'A clinical case was submitted and is waiting for review.');

        return $case->fresh();
    }

    /**
     * Validate the content required before a case may be submitted.
     * Publication requirements are configurable per specialty (fallback global).
     */
    public function assertSubmittable(ClinicalCase $case): void
    {
        $errors = [];

        $hasTitle = false;
        foreach (['title_ku', 'title_ar', 'title_en'] as $field) {
            if (is_string($case->{$field}) && trim($case->{$field}) !== '') {
                $hasTitle = true;
                break;
            }
        }
        if (! $hasTitle) {
            $errors['title_en'][] = 'Add a case title in at least one language.';
        }
        if (! $case->specialty_id) {
            $errors['specialty_id'][] = 'Choose a dental specialty.';
        }
        if (! $case->consent_confirmed) {
            $errors['consent_confirmed'][] = 'Confirm the privacy and consent declaration before submitting.';
        }
        if (! in_array($case->language, ClinicalCase::LANGUAGES, true)) {
            $errors['language'][] = 'Choose the primary content language.';
        }

        $present = $case->presentSections();
        $required = $this->cases->requiredSectionsFor($case);

        foreach ($required as $section) {
            $satisfied = match ($section) {
                'diagnostics' => in_array('diagnostics', $present, true)
                    && (trim(strip_tags((string) ($case->diagnostics['final_diagnosis'] ?? ''))) !== ''
                        || trim(strip_tags((string) ($case->diagnostics['clinical_findings'] ?? ''))) !== ''
                        || trim(strip_tags((string) ($case->diagnostics['radiographic_findings'] ?? ''))) !== ''),
                'diagnosis' => trim((string) $case->diagnosis) !== '',
                'procedure' => $case->steps()->exists(),
                default => in_array($section, $present, true),
            };

            if (! $satisfied) {
                $errors['sections'][] = 'The required section "'.str_replace('_', ' ', $section).'" is missing or empty.';
            }
        }

        if ($errors !== []) {
            throw ValidationException::withMessages($errors);
        }
    }

    // ----- Reviewer transitions -----

    public function startReview(User $user, ClinicalCase $case): ClinicalCase
    {
        Gate::forUser($user)->authorize('review', $case);

        if ($case->status !== ClinicalCase::STATUS_SUBMITTED) {
            throw ValidationException::withMessages(['status' => ['Only a submitted case can be moved into review.']]);
        }

        $this->transition($user, $case, ClinicalCase::STATUS_UNDER_REVIEW, 'review_started', null);

        return $case->fresh();
    }

    public function requestRevision(User $user, ClinicalCase $case, ?string $comment): ClinicalCase
    {
        Gate::forUser($user)->authorize('review', $case);
        $this->assertReviewableStatus($case);

        $comment = HtmlSanitizer::plain($comment ?? '', 4000);
        if ($comment === '') {
            throw ValidationException::withMessages(['comment' => ['Explain what the author should revise.']]);
        }

        $this->transition($user, $case, ClinicalCase::STATUS_REVISION_REQUESTED, 'revision_requested', $comment);
        $this->notifyAuthor($case, 'Revision requested', 'A reviewer requested changes on your clinical case: '.mb_substr($comment, 0, 240));

        return $case->fresh();
    }

    public function approve(User $user, ClinicalCase $case, ?string $comment): ClinicalCase
    {
        Gate::forUser($user)->authorize('review', $case);
        $this->assertReviewableStatus($case);

        $comment = $comment !== null ? HtmlSanitizer::plain($comment, 4000) : null;

        DB::transaction(function () use ($user, $case, $comment) {
            $from = $case->status;
            $case->update([
                'status' => ClinicalCase::STATUS_APPROVED,
                'approved_at' => now(),
            ]);
            ClinicalCaseReview::create([
                'clinical_case_id' => $case->id,
                'reviewer_id' => $user->id,
                'action' => 'approved',
                'from_status' => $from,
                'to_status' => ClinicalCase::STATUS_APPROVED,
                'comment' => $comment ?: null,
                'is_internal' => false,
                'created_at' => now(),
            ]);
            $this->audit->log('clinical.case_approved', $case, 'Clinical case approved.', ['case_id' => $case->id], $user->id);
        });

        $this->notifyAuthor($case, 'Clinical case approved', 'Your clinical case was approved and is waiting to be published.');

        return $case->fresh();
    }

    public function reject(User $user, ClinicalCase $case, ?string $reason): ClinicalCase
    {
        Gate::forUser($user)->authorize('review', $case);
        $this->assertReviewableStatus($case);

        $reason = HtmlSanitizer::plain($reason ?? '', 2000);
        if ($reason === '') {
            throw ValidationException::withMessages(['reason' => ['Give a reason for rejecting this submission.']]);
        }

        $this->transition($user, $case, ClinicalCase::STATUS_REJECTED, 'rejected', $reason);
        $this->notifyAuthor($case, 'Clinical case rejected', 'Your clinical case was not accepted: '.mb_substr($reason, 0, 240));

        return $case->fresh();
    }

    public function publish(User $user, ClinicalCase $case): ClinicalCase
    {
        Gate::forUser($user)->authorize('publish', $case);

        if ($case->status !== ClinicalCase::STATUS_APPROVED) {
            throw ValidationException::withMessages(['status' => ['Only an approved case can be published.']]);
        }

        // Re-validate publication requirements at publish time.
        $this->assertSubmittable($case);

        DB::transaction(function () use ($user, $case) {
            $from = $case->status;
            $case->update([
                'status' => ClinicalCase::STATUS_PUBLISHED,
                'published_at' => now(),
                'archived_at' => null,
            ]);
            ClinicalCaseReview::create([
                'clinical_case_id' => $case->id,
                'reviewer_id' => $user->id,
                'action' => 'published',
                'from_status' => $from,
                'to_status' => ClinicalCase::STATUS_PUBLISHED,
                'comment' => null,
                'is_internal' => false,
                'created_at' => now(),
            ]);
            $this->audit->log('clinical.case_published', $case, 'Clinical case published.', ['case_id' => $case->id], $user->id);
        });

        $this->notifyAuthor($case, 'Clinical case published', 'Your clinical case is now published in the library.');
        $this->notifyBookmarkers($case);

        return $case->fresh();
    }

    public function unpublish(User $user, ClinicalCase $case): ClinicalCase
    {
        Gate::forUser($user)->authorize('publish', $case);

        if ($case->status !== ClinicalCase::STATUS_PUBLISHED) {
            throw ValidationException::withMessages(['status' => ['Only a published case can be unpublished.']]);
        }

        $this->transition($user, $case, ClinicalCase::STATUS_APPROVED, 'unpublished', null, ['published_at' => null]);
        $this->notifyAuthor($case, 'Clinical case unpublished', 'Your clinical case was unpublished and returned to approved state.');

        return $case->fresh();
    }

    public function archive(User $user, ClinicalCase $case): ClinicalCase
    {
        Gate::forUser($user)->authorize('archive', $case);

        if ($case->status === ClinicalCase::STATUS_ARCHIVED) {
            throw ValidationException::withMessages(['status' => ['This case is already archived.']]);
        }

        $from = $case->status;
        DB::transaction(function () use ($user, $case, $from) {
            $case->update([
                'status' => ClinicalCase::STATUS_ARCHIVED,
                'archived_at' => now(),
                'is_featured' => false,
            ]);
            ClinicalCaseReview::create([
                'clinical_case_id' => $case->id,
                'reviewer_id' => $user->id,
                'action' => 'archived',
                'from_status' => $from,
                'to_status' => ClinicalCase::STATUS_ARCHIVED,
                'comment' => null,
                'is_internal' => false,
                'created_at' => now(),
            ]);
            $this->audit->log('clinical.case_archived', $case, 'Clinical case archived.', ['case_id' => $case->id], $user->id);
        });

        return $case->fresh();
    }

    public function restoreDraft(User $user, ClinicalCase $case): ClinicalCase
    {
        Gate::forUser($user)->authorize('archive', $case);

        if ($case->status !== ClinicalCase::STATUS_ARCHIVED) {
            throw ValidationException::withMessages(['status' => ['Only an archived case can be restored to draft.']]);
        }

        $this->transition($user, $case, ClinicalCase::STATUS_DRAFT, 'restored_to_draft', null, ['archived_at' => null]);

        return $case->fresh();
    }

    public function addNote(User $user, ClinicalCase $case, ?string $comment): ClinicalCaseReview
    {
        Gate::forUser($user)->authorize('review', $case);

        $comment = HtmlSanitizer::plain($comment ?? '', 4000);
        if ($comment === '') {
            throw ValidationException::withMessages(['comment' => ['Write a note before saving.']]);
        }

        $review = ClinicalCaseReview::create([
            'clinical_case_id' => $case->id,
            'reviewer_id' => $user->id,
            'action' => 'internal_note',
            'from_status' => $case->status,
            'to_status' => $case->status,
            'comment' => $comment,
            'is_internal' => true,
            'created_at' => now(),
        ]);

        $this->audit->log('clinical.case_note_added', $case, 'Internal review note added.', ['case_id' => $case->id], $user->id);

        return $review;
    }

    public function assignReviewer(User $user, ClinicalCase $case, int $reviewerId): ClinicalCase
    {
        Gate::forUser($user)->authorize('assignReviewer', $case);

        $reviewer = User::with(['roles.permissions', 'profile'])->findOrFail($reviewerId);
        if (! $reviewer->hasPermission('cases.review') && ! $reviewer->hasPermission('cases.manage_all')) {
            throw ValidationException::withMessages(['reviewer_id' => ['The selected user is not authorized to review clinical cases.']]);
        }
        if ((int) $reviewer->id === (int) $case->author_id) {
            throw ValidationException::withMessages(['reviewer_id' => ['Authors cannot be assigned as reviewers of their own case.']]);
        }

        $exists = $case->reviewerAssignments()->where('reviewer_id', $reviewer->id)->exists();
        if (! $exists) {
            $case->reviewerAssignments()->create([
                'reviewer_id' => $reviewer->id,
                'assigned_by' => $user->id,
            ]);

            ClinicalCaseReview::create([
                'clinical_case_id' => $case->id,
                'reviewer_id' => $user->id,
                'action' => 'reviewer_assigned',
                'from_status' => $case->status,
                'to_status' => $case->status,
                'comment' => 'Assigned to '.$reviewer->name,
                'is_internal' => false,
                'created_at' => now(),
            ]);

            $this->audit->log('clinical.case_reviewer_assigned', $case, 'Reviewer assigned to clinical case.', ['case_id' => $case->id, 'reviewer_id' => $reviewer->id], $user->id);
            $this->notifications->send($reviewer, 'clinical_case', 'Case assigned for review', 'You were assigned to review a clinical case.', '/dashboard/review/'.$case->id, ['caseId' => $case->id]);
        }

        return $case->fresh();
    }

    // ----- Review queue & history -----

    public function queue(User $user, array $filters)
    {
        if (! $user->hasPermission('cases.review') && ! $user->hasPermission('cases.manage_all') && ! $user->hasPermission('cases.publish')) {
            throw new AccessDeniedHttpException('You are not authorized to review clinical cases.');
        }

        $broadAccess = $user->hasPermission('cases.manage_all') || $user->hasPermission('cases.publish');

        $query = ClinicalCase::query()
            ->with(['author.profile', 'specialty', 'category', 'tags', 'activeImages', 'reviewers:id,name'])
            ->withCount(['activeImages', 'reviews'])
            ->when(! $broadAccess, function ($q) use ($user) {
                $specialtyIds = $this->reviewableSpecialtyIds($user);
                $q->where(function ($inner) use ($user, $specialtyIds) {
                    $inner->whereHas('reviewerAssignments', fn ($a) => $a->where('reviewer_id', $user->id))
                        ->orWhere(function ($sub) use ($user, $specialtyIds) {
                            $sub->where('author_id', '!=', $user->id)
                                ->whereIn('specialty_id', $specialtyIds);
                        });
                });
                $q->where('author_id', '!=', $user->id);
            });

        $status = $filters['status'] ?? 'pending';
        if ($status === 'pending') {
            $query->whereIn('status', [ClinicalCase::STATUS_SUBMITTED, ClinicalCase::STATUS_UNDER_REVIEW]);
        } elseif ($status === 'all') {
            $query->whereNotIn('status', [ClinicalCase::STATUS_DRAFT]);
        } elseif (in_array($status, ClinicalCase::STATUSES, true)) {
            $query->where('status', $status);
        } else {
            $query->whereIn('status', [ClinicalCase::STATUS_SUBMITTED, ClinicalCase::STATUS_UNDER_REVIEW]);
        }

        $query
            ->when($filters['specialty'] ?? null, fn ($q, $slug) => $q->whereHas('specialty', fn ($s) => $s->where('slug', $slug)))
            ->when(($filters['assigned'] ?? null) === 'me', fn ($q) => $q->whereHas('reviewerAssignments', fn ($a) => $a->where('reviewer_id', $user->id)))
            ->when($filters['q'] ?? null, function ($q, $term) {
                $like = '%'.mb_strtolower(str_replace(['%', '_'], ['\\%', '\\_'], (string) $term)).'%';
                $q->where(function ($inner) use ($like) {
                    $inner->whereRaw('LOWER(title_ku) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(title_ar) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(title_en) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(diagnosis) LIKE ?', [$like])
                        ->orWhereHas('author', fn ($a) => $a->whereRaw('LOWER(name) LIKE ?', [$like]));
                });
            });

        return $query
            ->orderByRaw('submitted_at IS NULL')
            ->orderBy('submitted_at')
            ->orderBy('id')
            ->paginate(min((int) ($filters['per_page'] ?? 12), 50))
            ->withQueryString();
    }

    public function findForReview(User $user, int $id): ClinicalCase
    {
        $case = ClinicalCase::query()
            ->with([
                'author.profile', 'specialty', 'category', 'tags',
                'steps' => fn ($q) => $q->orderBy('position')->orderBy('id'),
                'images' => fn ($q) => $q->orderBy('position')->orderBy('id'),
                'reviewerAssignments.reviewer:id,name,email',
                'reviewers:id,name,email',
                'reviews.reviewer:id,name',
            ])
            ->findOrFail($id);

        $isAdmin = $user->hasPermission('cases.manage_all') || $user->hasPermission('cases.publish');
        if (! $isAdmin && ((int) $case->author_id === (int) $user->id || ! Gate::forUser($user)->allows('review', $case))) {
            abort(403);
        }

        return $case;
    }

    public function history(User $user, ClinicalCase $case): array
    {
        $isReviewer = Gate::forUser($user)->allows('review', $case)
            || $user->hasPermission('cases.manage_all')
            || $user->hasPermission('cases.publish');
        $isAuthor = (int) $case->author_id === (int) $user->id;

        if (! $isReviewer && ! $isAuthor) {
            abort(403);
        }

        $reviews = $case->reviews()->with('reviewer:id,name')->get();

        return $reviews
            ->filter(fn (ClinicalCaseReview $r) => $isReviewer || ! $r->is_internal)
            ->map(fn (ClinicalCaseReview $r) => [
                'id' => $r->id,
                'action' => $r->action,
                'fromStatus' => $r->from_status,
                'toStatus' => $r->to_status,
                'comment' => $r->comment,
                'isInternal' => $r->is_internal,
                'reviewer' => $r->reviewer ? ['id' => $r->reviewer->id, 'name' => $r->reviewer->name] : null,
                'createdAt' => $r->created_at?->toISOString(),
            ])->values()->all();
    }

    public function reviewStats(User $user): array
    {
        $broadAccess = $user->hasPermission('cases.manage_all') || $user->hasPermission('cases.publish');

        $scope = function ($q) use ($user, $broadAccess) {
            if (! $broadAccess) {
                $specialtyIds = $this->reviewableSpecialtyIds($user);
                $q->where(function ($inner) use ($user, $specialtyIds) {
                    $inner->whereHas('reviewerAssignments', fn ($a) => $a->where('reviewer_id', $user->id))
                        ->orWhere(fn ($sub) => $sub->whereIn('specialty_id', $specialtyIds)->where('author_id', '!=', $user->id));
                });
            }
        };

        $count = fn (array $statuses) => ClinicalCase::query()->whereIn('status', $statuses)->tap($scope)->count();

        $reviewedByMe = ClinicalCaseReview::where('reviewer_id', $user->id)
            ->whereIn('action', ['approved', 'rejected', 'revision_requested'])
            ->count();

        $turnaround = ClinicalCase::query()
            ->whereNotNull('submitted_at')
            ->whereNotNull('approved_at')
            ->tap($scope)
            ->selectRaw('AVG(EXTRACT(EPOCH FROM (approved_at - submitted_at)) / 3600) as avg_hours')
            ->value('avg_hours');

        return [
            'pending' => $count([ClinicalCase::STATUS_SUBMITTED, ClinicalCase::STATUS_UNDER_REVIEW]),
            'submitted' => $count([ClinicalCase::STATUS_SUBMITTED]),
            'underReview' => $count([ClinicalCase::STATUS_UNDER_REVIEW]),
            'approved' => $count([ClinicalCase::STATUS_APPROVED]),
            'published' => $count([ClinicalCase::STATUS_PUBLISHED]),
            'revisionRequested' => $count([ClinicalCase::STATUS_REVISION_REQUESTED]),
            'rejected' => $count([ClinicalCase::STATUS_REJECTED]),
            'reviewedByMe' => $reviewedByMe,
            'averageTurnaroundHours' => $turnaround !== null ? round((float) $turnaround, 1) : null,
            'canPublish' => $user->hasPermission('cases.publish'),
        ];
    }

    /**
     * Specialty ids whose labels match the reviewer's declared specialisation.
     */
    public function reviewableSpecialtyIds(User $user): array
    {
        $specialisation = trim((string) ($user->profile?->specialisation ?? ''));
        if ($specialisation === '') {
            return [];
        }
        $needle = mb_strtolower(str_replace(['-', '_'], ' ', $specialisation));

        return ClinicalSpecialty::query()->get()->filter(function ($specialty) use ($needle) {
            foreach ([$specialty->name_en, $specialty->name_ku, $specialty->name_ar, $specialty->slug] as $label) {
                if (! is_string($label) || trim($label) === '') {
                    continue;
                }
                $haystack = mb_strtolower(str_replace(['-', '_'], ' ', $label));
                if ($haystack === $needle || str_contains($haystack, $needle) || str_contains($needle, $haystack)) {
                    return true;
                }
            }

            return false;
        })->pluck('id')->map(fn ($id) => (int) $id)->values()->all();
    }

    // ----- Moderation -----

    public function reports(array $filters)
    {
        return ClinicalCaseReport::query()
            ->with(['reporter:id,name,email', 'reviewer:id,name', 'clinicalCase:id,title_ku,title_ar,title_en,status,author_id', 'comment:id,body,user_id,status,clinical_case_id', 'comment.author:id,name'])
            ->when($filters['status'] ?? null, fn ($q, $status) => $q->where('status', $status))
            ->orderByDesc('id')
            ->paginate(min((int) ($filters['per_page'] ?? 15), 50))
            ->withQueryString();
    }

    public function updateReport(User $user, ClinicalCaseReport $report, string $status, ?string $note): ClinicalCaseReport
    {
        Gate::forUser($user)->authorize('moderateComments', ClinicalCase::class);

        if (! in_array($status, [ClinicalCaseReport::STATUS_REVIEWED, ClinicalCaseReport::STATUS_DISMISSED, ClinicalCaseReport::STATUS_ACTIONED], true)) {
            throw ValidationException::withMessages(['status' => ['Unsupported report status.']]);
        }

        $note = $note !== null ? HtmlSanitizer::plain($note, 2000) : null;

        $report->update([
            'status' => $status,
            'resolution_note' => $note,
            'reviewed_by' => $user->id,
            'reviewed_at' => now(),
        ]);

        $this->recordModerationAction($user, 'case_report_'.$status, 'clinical_case_report', $report->id, null, null, $note, ['case_report_id' => $report->id]);
        $this->audit->log('clinical.case_report_'.$status, $report, 'Clinical report marked '.$status.'.', ['report_id' => $report->id], $user->id);

        return $report->fresh(['reporter:id,name,email', 'reviewer:id,name', 'clinicalCase', 'comment']);
    }

    public function setCommentStatus(User $user, ClinicalCaseComment $comment, string $action, ?string $reason = null, ?int $reportId = null): ClinicalCaseComment
    {
        Gate::forUser($user)->authorize('moderateComments', ClinicalCase::class);

        $map = [
            'hide' => [ClinicalCaseComment::STATUS_HIDDEN, 'case_comment_hidden'],
            'restore' => [ClinicalCaseComment::STATUS_PUBLISHED, 'case_comment_restored'],
            'remove' => [ClinicalCaseComment::STATUS_REMOVED, 'case_comment_removed'],
        ];

        if (! isset($map[$action])) {
            throw ValidationException::withMessages(['action' => ['Unsupported moderation action.']]);
        }

        [$targetStatus, $actionName] = $map[$action];
        $reason = $reason !== null ? HtmlSanitizer::plain($reason, 500) : null;
        $case = $comment->clinicalCase;

        DB::transaction(function () use ($user, $comment, $targetStatus, $actionName, $reason, $reportId, $case, $action) {
            $updates = ['status' => $targetStatus];
            if ($action === 'remove') {
                $updates['body'] = '';
            }
            $comment->update($updates);

            $this->recordModerationAction($user, $actionName, 'clinical_case_comment', $comment->id, $comment->user_id, null, $reason, $reportId ? ['case_report_id' => $reportId] : []);
            $this->audit->log('clinical.'.$actionName, $comment, 'Clinical comment moderated: '.$action.'.', ['comment_id' => $comment->id], $user->id);

            if ($case) {
                ClinicalCase::whereKey($case->id)->update([
                    'comments_count' => ClinicalCaseComment::where('clinical_case_id', $case->id)
                        ->where('status', ClinicalCaseComment::STATUS_PUBLISHED)->count(),
                ]);
            }
        });

        if ((int) $comment->user_id !== (int) $user->id) {
            $author = User::find($comment->user_id);
            if ($author) {
                $title = match ($action) {
                    'hide' => 'Comment hidden by moderation',
                    'restore' => 'Comment restored by moderation',
                    default => 'Comment removed by moderation',
                };
                $body = match ($action) {
                    'hide' => 'One of your clinical case comments was hidden after a moderation review.',
                    'restore' => 'One of your clinical case comments was restored.',
                    default => 'One of your clinical case comments was removed after a moderation review.',
                };
                $this->notifications->send($author, 'moderation', $title, $body, '/cases/'.$comment->clinical_case_id, ['action' => $action, 'targetType' => 'clinical_case_comment', 'targetId' => $comment->id]);
            }
        }

        return $comment->fresh(['author.profile']);
    }

    public function moderationActions(array $filters)
    {
        return ModerationAction::query()
            ->with(['moderator:id,name,email', 'targetUser:id,name,email'])
            ->whereIn('target_type', ['clinical_case_comment', 'clinical_case_report', 'clinical_case_image', 'clinical_case'])
            ->when($filters['action'] ?? null, fn ($q, $action) => $q->where('action', $action))
            ->orderByDesc('id')
            ->paginate(min((int) ($filters['per_page'] ?? 20), 50))
            ->withQueryString();
    }

    // ----- Internals -----

    private function transition(User $user, ClinicalCase $case, string $to, string $action, ?string $comment, array $extra = []): void
    {
        $from = $case->status;

        DB::transaction(function () use ($user, $case, $from, $to, $action, $comment, $extra) {
            $case->update(array_merge(['status' => $to], $extra));

            ClinicalCaseReview::create([
                'clinical_case_id' => $case->id,
                'reviewer_id' => $user->id,
                'action' => $action,
                'from_status' => $from,
                'to_status' => $to,
                'comment' => $comment,
                'is_internal' => false,
                'created_at' => now(),
            ]);

            $this->audit->log('clinical.case_'.$action, $case, 'Clinical case moved from '.$from.' to '.$to.'.', ['case_id' => $case->id, 'from' => $from, 'to' => $to], $user->id);
        });
    }

    private function assertReviewableStatus(ClinicalCase $case): void
    {
        if (! in_array($case->status, [ClinicalCase::STATUS_SUBMITTED, ClinicalCase::STATUS_UNDER_REVIEW], true)) {
            throw ValidationException::withMessages(['status' => ['This case is not awaiting a review decision.']]);
        }
    }

    private function recordModerationAction(User $moderator, string $action, ?string $targetType, ?int $targetId, ?int $targetUserId, ?int $reportId, ?string $reason, array $metadata = []): void
    {
        ModerationAction::create([
            'moderator_id' => $moderator->id,
            'action' => $action,
            'target_type' => $targetType,
            'target_id' => $targetId,
            'target_user_id' => $targetUserId,
            'report_id' => $reportId,
            'reason' => $reason,
            'metadata' => $metadata ?: null,
            'created_at' => now(),
        ]);
    }

    private function notifyAuthor(ClinicalCase $case, string $title, string $body): void
    {
        $author = User::find($case->author_id);
        if ($author) {
            $this->notifications->send($author, 'clinical_case', $title, $body, '/dashboard/cases/'.$case->id.'/edit', ['caseId' => $case->id]);
        }
    }

    private function notifyBookmarkers(ClinicalCase $case): void
    {
        $ids = $case->bookmarks()->pluck('user_id');
        if ($ids->isEmpty()) {
            return;
        }
        User::whereIn('id', $ids)->get()->each(function (User $user) use ($case) {
            $this->notifications->send($user, 'clinical_case', 'Saved case updated', 'A clinical case you saved was updated.', '/cases/'.$case->id, ['caseId' => $case->id]);
        });
    }

    private function notifyReviewers(ClinicalCase $case, string $title, string $body): void
    {
        $assigned = $case->reviewers()->pluck('users.id')->all();

        $permissionIds = Permission::whereIn('slug', ['cases.review', 'cases.publish', 'cases.manage_all'])->pluck('id');
        $reviewers = User::query()
            ->where(function ($q) use ($permissionIds, $assigned) {
                $q->whereHas('roles.permissions', fn ($p) => $p->whereIn('permissions.id', $permissionIds))
                    ->orWhereIn('id', $assigned);
            })
            ->where('id', '!=', $case->author_id)
            ->where('status', 'active')
            ->limit(50)
            ->get();

        foreach ($reviewers as $reviewer) {
            $this->notifications->send($reviewer, 'clinical_case', $title, $body, '/dashboard/review/'.$case->id, ['caseId' => $case->id]);
        }
    }
}
