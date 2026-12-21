<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\AiDocument;
use App\Services\Ai\DocumentService;
use App\Services\Ai\TextTools;
use App\Services\AuditService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class AiDocumentController extends Controller
{
    public function __construct(
        private readonly DocumentService $documents,
        private readonly AuditService $audit,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate(['q' => ['nullable', 'string', 'max:120']]);

        $items = AiDocument::query()
            ->with('uploader:id,name')
            ->when($filters['q'] ?? null, fn ($q, $term) => $q->where('title', 'ilike', '%'.str_replace(['%', '_'], ['\\%', '\\_'], $term).'%'))
            ->orderByDesc('id')
            ->limit(200)
            ->get()
            ->map(fn (AiDocument $d) => $this->present($d));

        return ApiResponse::success($items);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'title' => ['required', 'string', 'max:200'],
            'description' => ['nullable', 'string', 'max:1000'],
            'language' => ['nullable', Rule::in(config('ai.languages'))],
            'license_note' => ['nullable', 'string', 'max:300'],
            'visibility' => ['nullable', Rule::in(['all', 'staff'])],
            'rights_confirmed' => ['required', 'accepted'],
            'file' => ['required_without:text', 'nullable', 'file', 'max:'.(int) config('ai.knowledge.max_upload_kb'), 'extensions:txt,md,markdown,pdf'],
            'text' => ['required_without:file', 'nullable', 'string', 'max:'.(int) config('ai.knowledge.max_document_chars')],
        ]);

        $meta = [
            'title' => trim($data['title']),
            'description' => $data['description'] ?? null,
            'language' => $data['language'] ?? null,
            'license_note' => $data['license_note'] ?? null,
            'visibility' => $data['visibility'] ?? 'all',
        ];

        $document = $request->hasFile('file')
            ? $this->documents->createFromUpload($request->file('file'), $meta, $request->user())
            : $this->documents->createFromText($meta, TextTools::clean((string) $data['text']), 'text', $request->user());

        $this->audit->log('ai.document.created', $document, 'AI knowledge document added', ['title' => $document->title, 'visibility' => $document->visibility]);

        return ApiResponse::success($this->present($document->load('uploader:id,name')), 'Document added to the knowledge base.', 201);
    }

    public function show(int $document): JsonResponse
    {
        $model = AiDocument::with('uploader:id,name')->findOrFail($document);

        return ApiResponse::success($this->present($model) + [
            'preview' => $model->chunks()->limit(3)->get()->map(fn ($c) => ['position' => $c->position, 'excerpt' => TextTools::limit(preg_replace('/\s+/u', ' ', $c->content) ?? '', 300)])->values(),
        ]);
    }

    public function update(Request $request, int $document): JsonResponse
    {
        $model = AiDocument::findOrFail($document);
        $data = $request->validate([
            'title' => ['sometimes', 'string', 'min:1', 'max:200'],
            'description' => ['sometimes', 'nullable', 'string', 'max:1000'],
            'visibility' => ['sometimes', Rule::in(['all', 'staff'])],
            'license_note' => ['sometimes', 'nullable', 'string', 'max:300'],
            'status' => ['sometimes', Rule::in(['ready', 'disabled'])],
        ]);

        $model->update($data);
        $this->audit->log('ai.document.updated', $model, 'AI knowledge document updated', ['changed' => array_keys($data)]);

        return ApiResponse::success($this->present($model->load('uploader:id,name')));
    }

    public function destroy(int $document): JsonResponse
    {
        $model = AiDocument::findOrFail($document);
        $title = $model->title;
        $this->documents->delete($model);
        $this->audit->log('ai.document.deleted', null, 'AI knowledge document removed', ['title' => $title]);

        return ApiResponse::success(null, 'Document removed from the knowledge base.');
    }

    private function present(AiDocument $d): array
    {
        return [
            'id' => $d->id,
            'title' => $d->title,
            'description' => $d->description,
            'language' => $d->language,
            'source_type' => $d->source_type,
            'license_note' => $d->license_note,
            'visibility' => $d->visibility,
            'status' => $d->status,
            'char_count' => $d->char_count,
            'chunk_count' => $d->chunk_count,
            'error' => $d->error,
            'uploaded_by' => $d->uploader?->name,
            'created_at' => $d->created_at?->toIso8601String(),
        ];
    }
}
