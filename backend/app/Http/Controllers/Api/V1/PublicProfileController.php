<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\PublicProfileResource;
use App\Models\User;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;

class PublicProfileController extends Controller
{
    public function show(string $username): JsonResponse
    {
        $user = User::query()
            ->with(['profile'])
            ->whereHas('profile', fn ($query) => $query->where('username', strtolower($username)))
            ->firstOrFail();

        return ApiResponse::success(new PublicProfileResource($user));
    }
}
