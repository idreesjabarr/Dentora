<?php

namespace App\Services\Ai;

use RuntimeException;

/**
 * A safe, user-presentable AI failure. The message never contains provider secrets or raw
 * provider payloads; the stable $errorCode lets the frontend show a localized message.
 */
class AiException extends RuntimeException
{
    public function __construct(
        public readonly string $errorCode,
        string $message,
        public readonly int $status = 502,
        public readonly array $meta = [],
    ) {
        parent::__construct($message);
    }
}
