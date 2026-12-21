<?php

namespace App\Services\Ai;

use App\Models\AiDocument;
use App\Models\AiDocumentChunk;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Symfony\Component\Process\Exception\ProcessTimedOutException;
use Symfony\Component\Process\Process;

/** Ingests approved educational text into the searchable knowledge base. */
class DocumentService
{
    public function createFromText(array $meta, string $text, string $sourceType, User $actor): AiDocument
    {
        $text = TextTools::clean($text);

        if ($text === '') {
            throw new AiException('DOC_EMPTY', 'The document has no readable text.', 422);
        }

        if (mb_strlen($text) > (int) config('ai.knowledge.max_document_chars')) {
            throw new AiException('DOC_TOO_LARGE', 'The document text is too long. Split it into smaller documents.', 422);
        }

        $hash = hash('sha256', $text);

        if (AiDocument::query()->where('content_hash', $hash)->exists()) {
            throw new AiException('DOC_DUPLICATE', 'This document has already been added.', 409);
        }

        $chunks = TextTools::chunk($text, (int) config('ai.knowledge.chunk_size'), (int) config('ai.knowledge.chunk_overlap'));

        return DB::transaction(function () use ($meta, $text, $sourceType, $actor, $hash, $chunks) {
            $document = AiDocument::create([
                'title' => TextTools::limit((string) $meta['title'], 200),
                'description' => $meta['description'] ?? null,
                'language' => $meta['language'] ?? null,
                'source_type' => $sourceType,
                'license_note' => $meta['license_note'] ?? null,
                'visibility' => $meta['visibility'] ?? 'all',
                'status' => 'ready',
                'char_count' => mb_strlen($text),
                'chunk_count' => count($chunks),
                'content_hash' => $hash,
                'uploaded_by' => $actor->id,
            ]);

            $now = now();
            $rows = [];

            foreach ($chunks as $position => $content) {
                $rows[] = [
                    'document_id' => $document->id,
                    'position' => $position + 1,
                    'content' => $content,
                    'search_text' => TextTools::normalizeForSearch($content),
                    'created_at' => $now,
                    'updated_at' => $now,
                ];
            }

            foreach (array_chunk($rows, 100) as $batch) {
                AiDocumentChunk::insert($batch);
            }

            return $document;
        });
    }

    public function createFromUpload(UploadedFile $file, array $meta, User $actor): AiDocument
    {
        $extension = strtolower($file->getClientOriginalExtension());
        $text = $this->extractText($file, $extension);

        return $this->createFromText($meta, $text, $extension === 'pdf' ? 'pdf' : ($extension === 'txt' ? 'text' : 'markdown'), $actor);
    }

    public function delete(AiDocument $document): void
    {
        $document->delete(); // chunks cascade
    }

    private function extractText(UploadedFile $file, string $extension): string
    {
        if (in_array($extension, ['txt', 'md', 'markdown'], true)) {
            return (string) file_get_contents($file->getRealPath());
        }

        if ($extension === 'pdf') {
            return $this->pdfToText($file->getRealPath());
        }

        throw new AiException('DOC_UNSUPPORTED', 'Only .txt, .md and .pdf files are supported.', 422);
    }

    private function pdfToText(string $path): string
    {
        $probe = new Process(['pdftotext', '-v']);
        $probe->run();

        // pdftotext prints its version to stderr and exits with 0 (poppler) when installed.
        if (! in_array($probe->getExitCode(), [0, 99], true)) {
            throw new AiException('DOC_PDF_UNAVAILABLE', 'PDF text extraction is not available on this server. Upload a .txt or .md file instead.', 422);
        }

        $process = new Process(['pdftotext', '-enc', 'UTF-8', '-nopgbrk', $path, '-'], null, null, null, 45);

        try {
            $process->run();
        } catch (ProcessTimedOutException $e) {
            throw new AiException('DOC_UNREADABLE', 'The PDF could not be read in time.', 422);
        }

        if (! $process->isSuccessful()) {
            throw new AiException('DOC_UNREADABLE', 'The PDF could not be read. It may be scanned or protected.', 422);
        }

        return $process->getOutput();
    }
}
