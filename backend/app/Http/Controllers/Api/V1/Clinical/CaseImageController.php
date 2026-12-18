<?php

namespace App\Http\Controllers\Api\V1\Clinical;

use App\Http\Controllers\Controller;
use App\Services\ClinicalCaseService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

class CaseImageController extends Controller
{
    public function __construct(private readonly ClinicalCaseService $cases) {}

    public function file(Request $request, int $case, int $image): StreamedResponse
    {
        return $this->serve($request, $case, $image, false);
    }

    public function thumbnail(Request $request, int $case, int $image): StreamedResponse
    {
        return $this->serve($request, $case, $image, true);
    }

    private function serve(Request $request, int $case, int $image, bool $thumb): StreamedResponse
    {
        $resolved = $this->cases->resolveImageForUser($request->user(), $case, $image);
        $path = $thumb ? ($resolved['thumbPath'] ?: $resolved['path']) : $resolved['path'];
        $disk = Storage::disk($resolved['disk']);

        if (! $path || ! $disk->exists($path)) {
            abort(404);
        }

        $mime = $thumb && $resolved['thumbPath'] ? 'image/jpeg' : ($resolved['image']->mime ?: 'application/octet-stream');

        return $disk->response($path, basename($path), [
            'Content-Type' => $mime,
            'Cache-Control' => 'private, max-age=300',
            'X-Content-Type-Options' => 'nosniff',
            'Content-Disposition' => 'inline; filename="'.basename($path).'"',
        ]);
    }
}
