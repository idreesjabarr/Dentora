<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\NotificationResource;
use App\Services\NotificationService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class NotificationController extends Controller
{
    public function __construct(private readonly NotificationService $notifications) {}

    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'filter' => ['nullable', 'string', 'in:all,unread'],
            'per_page' => ['nullable', 'integer', 'between:1,50'],
            'page' => ['nullable', 'integer', 'min:1'],
        ]);

        $paginator = $this->notifications->listFor($request->user(), $filters);

        return ApiResponse::success(
            NotificationResource::collection($paginator->items()),
            null,
            200,
            [
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
                'unread' => $this->notifications->unreadCount($request->user()),
            ]
        );
    }

    public function unreadCount(Request $request): JsonResponse
    {
        return ApiResponse::success(['unread' => $this->notifications->unreadCount($request->user())]);
    }

    public function read(Request $request, string $notification): JsonResponse
    {
        $updated = $this->notifications->markRead($request->user(), $notification);

        return ApiResponse::success(new NotificationResource($updated), 'Notification marked as read.');
    }

    public function readAll(Request $request): JsonResponse
    {
        $updated = $this->notifications->markAllRead($request->user());

        return ApiResponse::success(['updated' => $updated], 'All notifications marked as read.');
    }
}
