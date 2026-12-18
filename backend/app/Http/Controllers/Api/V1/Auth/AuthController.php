<?php

namespace App\Http\Controllers\Api\V1\Auth;

use App\Http\Controllers\Controller;
use App\Http\Requests\Auth\ForgotPasswordRequest;
use App\Http\Requests\Auth\LoginRequest;
use App\Http\Requests\Auth\RegisterRequest;
use App\Http\Requests\Auth\ResetPasswordRequest;
use App\Http\Resources\UserResource;
use App\Services\AuthService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AuthController extends Controller
{
    public function __construct(private readonly AuthService $auth) {}

    public function register(RegisterRequest $request): JsonResponse
    {
        $user = $this->auth->register($request->validated());

        return ApiResponse::success(
            new UserResource($user),
            'Account created. A verification email has been sent.',
            201
        );
    }

    public function login(LoginRequest $request): JsonResponse
    {
        $data = $request->validated();
        $user = $this->auth->login($data['email'], $data['password'], (bool) ($data['remember'] ?? false));

        return ApiResponse::success(new UserResource($user), 'Signed in successfully.');
    }

    public function me(Request $request): JsonResponse
    {
        return ApiResponse::success(new UserResource($request->user()));
    }

    public function logout(Request $request): JsonResponse
    {
        $this->auth->logout();

        return ApiResponse::success(null, 'Signed out successfully.');
    }

    public function forgotPassword(ForgotPasswordRequest $request): JsonResponse
    {
        $this->auth->sendPasswordResetLink($request->validated('email'));

        return ApiResponse::success(null, 'If an account exists for that email, a password reset link has been sent.');
    }

    public function resetPassword(ResetPasswordRequest $request): JsonResponse
    {
        $data = $request->validated();
        $this->auth->resetPassword($data['email'], $data['token'], $data['password']);

        return ApiResponse::success(null, 'Your password has been reset. You can now sign in.');
    }

    public function verifyEmail(Request $request, int $id, string $hash): JsonResponse
    {
        $this->auth->verifyEmail($id, $hash);

        return ApiResponse::success(null, 'Your email address has been verified.');
    }

    public function resendVerification(Request $request): JsonResponse
    {
        $this->auth->resendVerification($request->user());

        return ApiResponse::success(null, 'If your email is not verified yet, a new verification link has been sent.');
    }
}
