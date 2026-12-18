<?php

namespace App\Http\Middleware;

use App\Support\ApiResponse;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureActive
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if ($user && $user->status !== 'active') {
            return ApiResponse::error('This account is not active. Please contact support.', null, 'ACCOUNT_SUSPENDED', 403);
        }

        return $next($request);
    }
}
