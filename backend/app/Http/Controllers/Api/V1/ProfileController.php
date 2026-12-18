<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Profile\AvatarRequest;
use App\Http\Requests\Profile\UpdateLanguageRequest;
use App\Http\Requests\Profile\UpdateProfileRequest;
use App\Http\Resources\UserResource;
use App\Services\ProfileService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ProfileController extends Controller
{
    public function __construct(private readonly ProfileService $profiles) {}

    public function update(UpdateProfileRequest $request): JsonResponse
    {
        $user = $this->profiles->update($request->user(), $request->validated());

        return ApiResponse::success(new UserResource($user), 'Profile updated successfully.');
    }

    public function avatar(AvatarRequest $request): JsonResponse
    {
        $user = $this->profiles->updateAvatar($request->user(), $request->file('avatar'));

        return ApiResponse::success(new UserResource($user), 'Profile photo updated successfully.');
    }

    public function updateLanguage(UpdateLanguageRequest $request): JsonResponse
    {
        $locale = $request->validated('locale');

        $request->user()->languagePreference()->updateOrCreate(
            ['user_id' => $request->user()->id],
            ['locale' => $locale]
        );

        return ApiResponse::success(['locale' => $locale], 'Language preference updated.');
    }

    public function requestVerification(Request $request): JsonResponse
    {
        $user = $this->profiles->requestVerification($request->user());

        return ApiResponse::success(new UserResource($user), 'Verification request submitted for review.');
    }
}
