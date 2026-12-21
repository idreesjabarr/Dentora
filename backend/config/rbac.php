<?php

return [
    /*
    | Role definitions used by the seeder and the admin foundation.
    | Super Admin implicitly holds every permission (see User::permissionSlugs()).
    */
    'permissions' => [
        'admin.dashboard.view' => 'View the admin dashboard',
        'users.view' => 'View user accounts',
        'users.manage_roles' => 'Assign roles to user accounts',
        'users.verify_professional' => 'Review professional verification requests',
        'roles.view' => 'View roles and permissions',
        'audit_logs.view' => 'View the audit log',
        'users.manage_status' => 'Suspend and reactivate user accounts',
        'academy.courses.manage' => 'Create and manage own academy courses',
        'academy.courses.manage_all' => 'Manage every academy course',
        'quizzes.manage' => 'Create and manage own quizzes',
        'quizzes.manage_all' => 'Manage every quiz',
        'community.moderate' => 'Review community reports and moderate content',
        'cases.author' => 'Author and submit clinical cases',
        'cases.review' => 'Review submitted clinical cases',
        'cases.publish' => 'Publish approved clinical cases',
        'cases.manage_all' => 'Manage all clinical cases, media and reviewers',
        'cases.moderate_comments' => 'Moderate clinical case comments and reports',
        'cases.manage_taxonomy' => 'Manage clinical specialties, categories, tags and settings',
        'ai.use' => 'Use the AI Dental Learning Assistant',
        'ai.manage' => 'Configure the AI assistant, its limits, usage and knowledge base',
    ],

    'roles' => [
        'super_admin' => [
            'name' => 'Super Admin',
            'description' => 'Full platform control, including administrative roles and security settings.',
            'is_administrative' => true,
            'permissions' => ['*'],
        ],
        'admin' => [
            'name' => 'Admin',
            'description' => 'Manages users, professional verification and platform content.',
            'is_administrative' => true,
            'permissions' => [
                'admin.dashboard.view', 'users.view', 'users.manage_roles',
                'users.verify_professional', 'roles.view', 'audit_logs.view',
                'users.manage_status', 'academy.courses.manage_all',
                'quizzes.manage_all', 'community.moderate',
                'cases.author', 'cases.review', 'cases.publish', 'cases.manage_all',
                'cases.moderate_comments', 'cases.manage_taxonomy',
                'ai.use', 'ai.manage',
            ],
        ],
        'moderator' => [
            'name' => 'Moderator',
            'description' => 'Reviews accounts and community content in later phases.',
            'is_administrative' => true,
            'permissions' => ['admin.dashboard.view', 'users.view', 'community.moderate', 'cases.moderate_comments', 'ai.use'],
        ],
        'instructor' => [
            'name' => 'Instructor',
            'description' => 'Dental educator and instructor.',
            'is_administrative' => false,
            'permissions' => ['academy.courses.manage', 'quizzes.manage', 'cases.author', 'cases.review', 'ai.use'],
        ],
        'student' => [
            'name' => 'Student',
            'description' => 'Dental student.',
            'is_administrative' => false,
            'permissions' => ['ai.use'],
        ],
        'dentist' => [
            'name' => 'Dentist',
            'description' => 'General dentist or dental specialist.',
            'is_administrative' => false,
            'permissions' => ['cases.author', 'ai.use'],
        ],
    ],

    /*
    | The registration account type maps to the RBAC role granted at sign-up.
    | "specialist" is a professional track on the dentist role.
    */
    'account_type_roles' => [
        'student' => 'student',
        'dentist' => 'dentist',
        'specialist' => 'dentist',
        'instructor' => 'instructor',
    ],

    'roles_requiring_verification' => ['dentist', 'specialist', 'instructor'],

    // Roles an Admin may assign. Only a Super Admin may assign Super Admin or Admin.
    'admin_assignable_roles' => ['moderator', 'instructor', 'student', 'dentist'],

    'supported_locales' => ['ku', 'ar', 'en'],
];
