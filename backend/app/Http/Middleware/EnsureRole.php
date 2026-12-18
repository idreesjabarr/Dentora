<?php

namespace App\Http\Middleware;

use App\Support\ApiResponse;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureRole
{
    public function handle(Request $request, Closure $next, string ...$roles): Response
    {
        $user = $request->user();

        if (! $user) {
            return ApiResponse::error('Authentication required.', null, 'UNAUTHENTICATED', 401);
        }

        if (! $user->hasAnyRole($roles)) {
            return ApiResponse::error('You do not have the required role for this action.', null, 'FORBIDDEN', 403);
        }

        return $next($request);
    }
}
