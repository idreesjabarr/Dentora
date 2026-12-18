# Folder structure

```
dentora/
├── README.md
├── .gitignore
├── netlify.toml                          Netlify config (base frontend, Next.js runtime, Node 22, headers)
├── render.yaml                           Render Blueprint (Docker web service for the API)
├── docs/
│   ├── ARCHITECTURE.md
│   ├── DATABASE.md
│   ├── API.md
│   ├── FEATURES.md
│   ├── ENVIRONMENT.md
│   ├── WINDOWS_SETUP.md
│   ├── DEPLOYMENT.md
│   ├── FREE_HOSTING.md                   beginner Windows guide: Netlify + Render + Neon
│   ├── SANCTUM_PROXY.md                  same-origin proxy design and evidence
│   ├── SUPER_ADMIN.md                    first Super Admin setup (Shell / no-shell)
│   ├── ROLLBACK.md                       rollback and secret rotation
│   ├── CHANGES_PHASE_01_1.md             Phase 01.1 plan and change log
│   ├── TEST_RESULTS.md
│   ├── KNOWN_LIMITATIONS.md
│   ├── PHASE_02.md
│   └── FOLDER_STRUCTURE.md
├── frontend/
│   ├── .env.example / .env.production.example
│   │   ├── next.config.ts
│   ├── package.json / package-lock.json
│   ├── tsconfig.json / eslint.config.mjs
│   ├── e2e/
│   │   ├── run.mjs                       Playwright-core E2E suite (through the proxy)
│   │   └── proxy-tests.mjs               same-origin proxy + Sanctum integration suite
│   └── src/
│       ├── app/
│       │   ├── layout.tsx                root layout: fonts, lang/dir from cookie, providers
│       │   ├── globals.css               design tokens, base styles, RTL typography
│       │   ├── icon.svg                  favicon (brand mark)
│       │   ├── page.tsx                  landing page
│       │   ├── not-found.tsx
│       │   ├── api/[...path]/route.ts    same-origin proxy for /api/*
│       │   ├── sanctum/csrf-cookie/route.ts  CSRF cookie proxy
│       │   ├── storage/[...path]/route.ts    public storage (avatars) proxy
│       │   ├── healthz/route.ts          frontend health
│       │   ├── healthz/proxy/route.ts    proxy → API → DB health
│       │   ├── (auth)/
│       │   │   ├── sign-in/page.tsx
│       │   │   ├── sign-up/page.tsx
│       │   │   ├── forgot-password/page.tsx
│       │   │   ├── reset-password/page.tsx
│       │   │   └── verify-email/page.tsx
│       │   ├── dashboard/
│       │   │   ├── layout.tsx            AuthGuard + DashboardShell
│       │   │   ├── page.tsx              overview
│       │   │   ├── profile/page.tsx
│       │   │   └── notifications/page.tsx
│       │   └── admin/
│       │       ├── layout.tsx            AuthGuard + AdminGuard + DashboardShell
│       │       ├── page.tsx              admin overview
│       │       ├── users/page.tsx
│       │       ├── roles/page.tsx
│       │       └── audit-logs/page.tsx
│       ├── components/
│       │   ├── brand/                    BrandMark (SVG symbol), Logo (wordmark)
│       │   ├── ui/                       Button, Input, Select, Textarea, Field, PasswordInput, Alert, Badge, Spinner
│       │   ├── layout/                   LanguageSwitcher, SkipLink
│       │   ├── marketing/                Header, Hero, HeroVisual, PlatformSection, AudienceSections, CapabilitiesSection, CtaSection, Footer
│       │   ├── auth/                     AuthShell, SignInForm, SignUpForm, ForgotPasswordForm, ResetPasswordForm, VerifyEmailView
│       │   ├── dashboard/                DashboardShell, ProfileMenu, icons
│       │   ├── guards/                   AuthGuard, AdminGuard
│       │   └── providers/                I18nProvider, AuthProvider
│       ├── i18n/
│       │   ├── index.ts                  locale helpers, directionOf()
│       │   ├── en.ts / ku.ts / ar.ts     complete dictionaries (en defines the shape)
│       └── lib/
│           ├── api.ts                    reusable API client (relative URLs, CSRF, sessions, error normalisation)
│           ├── proxy.ts                  same-origin proxy implementation (fixed origin, header/Set-Cookie handling)
│           ├── types.ts                  shared API types
│           ├── validation.ts             client-side validation rules
│           ├── errors.ts                 API error → localized message
│           ├── format.ts                 date/number formatting
│           ├── constants.ts
│           └── cn.ts
└── backend/
    ├── .env.example / .env.production.example
    ├── Dockerfile                        PHP 8.3 + Apache production image for Render
    ├── .dockerignore
    ├── docker/
    │   ├── start.sh                      entrypoint: Apache port, caches, migrate (locked), seed
    │   └── php.ini                       upload limits, expose_php=Off, OPcache
    ├── composer.json / composer.lock
    ├── phpunit.xml
    ├── routes/
    │   ├── api.php                       /api/v1 routes
    │   └── web.php                       service info at /
    ├── config/
    │   ├── rbac.php                      roles, permissions, account-type mapping
    │   ├── cors.php                      origin allow-list (credentials enabled)
    │   ├── sanctum.php                   stateful SPA domains
    │   └── ...                           Laravel core config
    ├── app/
    │   ├── Console/Commands/SetupSuperAdmin.php
    │   ├── Http/
    │   │   ├── Controllers/Api/V1/       Auth, Profile, Health, Admin/*
    │   │   ├── Middleware/               EnsureRole, EnsurePermission, SecurityHeaders
    │   │   ├── Requests/                 Form Request validation (Auth, Profile, Admin)
    │   │   └── Resources/UserResource.php
    │   ├── Models/                       User, Role, Permission, UserProfile, UserLanguagePreference,
    │   │                                 AccountVerificationState, AuthEvent, AuditLog
    │   ├── Notifications/                DentoraVerifyEmail, DentoraResetPassword
    │   ├── Providers/AppServiceProvider.php  rate limiters
    │   ├── Services/                     AuthService, ProfileService, AdminService, AuditService
    │   └── Support/ApiResponse.php       consistent JSON envelope
    ├── database/
    │   ├── migrations/                   10 migrations (schema below)
    │   ├── seeders/DatabaseSeeder.php    idempotent roles + permissions
    │   └── factories/UserFactory.php
    ├── tests/
    │   ├── Feature/Auth/                 Registration, Login, PasswordReset, EmailVerification
    │   ├── Feature/Admin/AdminAccessTest.php
    │   ├── Feature/ProfileTest.php
    │   ├── Feature/HealthTest.php
    │   ├── Feature/DeploymentConfigTest.php  health shape, avatar disk/URL, email link, Super Admin
    │   └── TestCase.php
    └── public/                           web server document root
```
