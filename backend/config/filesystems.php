<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Default Filesystem Disk
    |--------------------------------------------------------------------------
    |
    | Here you may specify the default filesystem disk that should be used
    | by the framework. The "local" disk, as well as a variety of cloud
    | based disks are available to your application for file storage.
    |
    */

    'default' => env('FILESYSTEM_DISK', 'local'),

    /*
    |--------------------------------------------------------------------------
    | Avatar Disk
    |--------------------------------------------------------------------------
    |
    | Disk used for user profile photos. "public" stores files on the local
    | filesystem (ephemeral on Render free instances, served through the
    | frontend /storage/* proxy). Set AVATAR_DISK=s3 for any S3-compatible
    | object storage (Cloudflare R2, Backblaze B2, AWS S3, ...).
    |
    */

    'avatars_disk' => env('AVATAR_DISK', 'public'),

    /*
    |--------------------------------------------------------------------------
    | Media Disk
    |--------------------------------------------------------------------------
    |
    | Disk used for public Phase 02 media (course thumbnails, lesson images,
    | community post images). It follows the same AVATAR_DISK convention so a
    | single S3-compatible bucket setting covers every public upload.
    |
    */

    'media_disk' => env('AVATAR_DISK', 'public'),

    /*
    |--------------------------------------------------------------------------
    | Private Resource Disk
    |--------------------------------------------------------------------------
    |
    | Disk for downloadable lesson resources. Files are never publicly served;
    | they are streamed through an authorised API endpoint.
    |
    */

    'resources_disk' => env('RESOURCES_DISK', 'local'),

    /*
    |--------------------------------------------------------------------------
    | Clinical Media Disk
    |--------------------------------------------------------------------------
    |
    | Disk for clinical case images. These files are PRIVATE: they are never
    | exposed through a public URL and are streamed only through the
    | authorised case-image endpoint. Set CLINICAL_MEDIA_DISK=s3 (or reuse the
    | RESOURCES_DISK setting) so clinical images survive ephemeral instances.
    |
    */

    'clinical_disk' => env('CLINICAL_MEDIA_DISK', env('RESOURCES_DISK', 'local')),

    /*
    |--------------------------------------------------------------------------
    | Filesystem Disks
    |--------------------------------------------------------------------------
    |
    | Below you may configure as many filesystem disks as necessary, and you
    | may even configure multiple disks for the same driver. Examples for
    | most supported storage drivers are configured here for reference.
    |
    | Supported drivers: "local", "ftp", "sftp", "s3"
    |
    */

    'disks' => [

        'local' => [
            'driver' => 'local',
            'root' => storage_path('app/private'),
            'serve' => true,
            'throw' => false,
            'report' => false,
        ],

        'public' => [
            'driver' => 'local',
            'root' => storage_path('app/public'),
            // Public URLs go through the frontend origin, whose /storage/* route
            // proxies to the API (same-origin and works without a custom domain).
            'url' => rtrim(env('FRONTEND_URL', env('APP_URL', 'http://localhost')), '/').'/storage',
            'visibility' => 'public',
            'throw' => false,
            'report' => false,
        ],

        's3' => [
            'driver' => 's3',
            'key' => env('AWS_ACCESS_KEY_ID'),
            'secret' => env('AWS_SECRET_ACCESS_KEY'),
            'region' => env('AWS_DEFAULT_REGION'),
            'bucket' => env('AWS_BUCKET'),
            'url' => env('AWS_URL'),
            'endpoint' => env('AWS_ENDPOINT'),
            'use_path_style_endpoint' => env('AWS_USE_PATH_STYLE_ENDPOINT', false),
            'visibility' => env('AVATAR_VISIBILITY', 'public'),
            'throw' => false,
            'report' => false,
        ],

    ],

    /*
    |--------------------------------------------------------------------------
    | Symbolic Links
    |--------------------------------------------------------------------------
    |
    | Here you may configure the symbolic links that will be created when the
    | `storage:link` Artisan command is executed. The array keys should be
    | the locations of the links and the values should be their targets.
    |
    */

    'links' => [
        public_path('storage') => storage_path('app/public'),
    ],

];
