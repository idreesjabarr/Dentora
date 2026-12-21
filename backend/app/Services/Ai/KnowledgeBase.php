<?php

namespace App\Services\Ai;

use App\Models\User;
use Illuminate\Support\Facades\DB;

/**
 * Retrieval over DENTORA's approved documents using PostgreSQL full-text search.
 * Only chunks of "ready" documents the requesting user may see are ever returned.
 */
class KnowledgeBase
{
    /**
     * @return array<int, array{id: string, document_id: int, title: string, position: int, content: string, excerpt: string}>
     */
    public function search(string $query, ?User $user, ?int $limit = null): array
    {
        if (DB::connection()->getDriverName() !== 'pgsql' || ! AiSettings::get('knowledge_enabled')) {
            return [];
        }

        $tokens = TextTools::searchTokens($query);

        if ($tokens === []) {
            return [];
        }

        $limit ??= (int) config('ai.knowledge.max_chunks', 5);
        $tsQuery = implode(' | ', array_map(fn (string $token) => "'".str_replace("'", "''", $token)."'", $tokens));
        $visibility = $this->canSeeStaffDocuments($user) ? ['all', 'staff'] : ['all'];
        $placeholders = implode(',', array_fill(0, count($visibility), '?'));

        $rows = DB::select(
            "select c.document_id, c.position, c.content, d.title,
                    ts_rank_cd(c.search_vector, q.query) as rank
               from ai_document_chunks c
               join ai_documents d on d.id = c.document_id
               cross join (select to_tsquery('simple', ?) as query) q
              where d.status = 'ready'
                and d.visibility in ($placeholders)
                and c.search_vector @@ q.query
              order by rank desc, c.id asc
              limit ?",
            array_merge([$tsQuery], $visibility, [$limit])
        );

        $excerptLength = (int) config('ai.knowledge.excerpt_chars', 260);
        $sources = [];

        foreach ($rows as $index => $row) {
            $sources[] = [
                'id' => 'S'.($index + 1),
                'document_id' => (int) $row->document_id,
                'title' => (string) $row->title,
                'position' => (int) $row->position,
                'content' => (string) $row->content,
                'excerpt' => TextTools::limit(preg_replace('/\s+/u', ' ', (string) $row->content) ?? '', $excerptLength),
            ];
        }

        return $sources;
    }

    /** Public form of sources: titles and short excerpts only, never the full private text. */
    public function publicSources(array $sources): array
    {
        return array_map(fn (array $source) => [
            'id' => $source['id'],
            'document_id' => $source['document_id'],
            'title' => $source['title'],
            'position' => $source['position'],
            'excerpt' => $source['excerpt'],
        ], $sources);
    }

    public function canSeeStaffDocuments(?User $user): bool
    {
        return $user !== null && ($user->isAdministrative() || $user->hasRole('instructor') || $user->hasPermission('ai.manage'));
    }
}
