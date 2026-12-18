<?php

namespace App\Support;

use Illuminate\Http\JsonResponse;

class ApiResponse
{
    public static function success(mixed $data = null, ?string $message = null, int $status = 200, array $meta = [], array $headers = []): JsonResponse
    {
        return response()->json([
            'success' => true,
            'message' => $message,
            'data' => $data,
            'meta' => (object) $meta,
        ], $status, $headers);
    }

    public static function error(string $message, ?array $errors = null, string $code = 'ERROR', int $status = 400, array $meta = [], array $headers = []): JsonResponse
    {
        return response()->json([
            'success' => false,
            'message' => $message,
            'errors' => (object) ($errors ?? []),
            'error' => [
                'code' => $code,
                'details' => (object) ($errors ?? []),
            ],
            'meta' => (object) $meta,
        ], $status, $headers);
    }
}
