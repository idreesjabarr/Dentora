<?php

namespace App\Http\Middleware;

use App\Support\ApiResponse;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsurePermission
{
    public function handle(Request $request, Closure $next, string ...$permissions): Response
    {
        $user = $request->user();

        if (! $user) {
            return ApiResponse::error('Authentication required.', null, 'UNAUTHENTICATED', 401);
        }

        foreach ($permissions as $permission) {
            if (! $user->hasPermission($permission)) {
                return ApiResponse::error('You do not have permission to perform this action.', null, 'FORBIDDEN', 403);
            }
        }

        return $next($request);
    }
}
