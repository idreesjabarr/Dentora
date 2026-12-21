<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class SecurityHeaders
{
    public function handle(Request $request, Closure $next): Response
    {
        $response = $next($request);

        $response->headers->set('X-Content-Type-Options', 'nosniff');
        $response->headers->set('X-Frame-Options', 'DENY');
        $response->headers->set('Referrer-Policy', 'strict-origin-when-cross-origin');
        $response->headers->set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
        $response->headers->set('X-Permitted-Cross-Domain-Policies', 'none');

        if ($request->isSecure()) {
            $response->headers->set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
        }

        if ($request->is('api/*')) {
            // Streamed binary responses (clinical images) and server-sent events (the AI assistant
            // stream) keep their own content type.
            $currentType = (string) $response->headers->get('Content-Type', '');
            $isBinary = str_starts_with($currentType, 'image/') || str_starts_with($currentType, 'application/pdf')
                || str_starts_with($currentType, 'text/event-stream');
            if (! $isBinary) {
                $response->headers->set('Content-Type', 'application/json; charset=utf-8');
                $response->headers->set('Cache-Control', 'no-store, private');
            }
        }

        return $response;
    }
}
