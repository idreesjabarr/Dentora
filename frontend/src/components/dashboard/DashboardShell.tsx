"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "@/components/brand/Logo";
import { LanguageSwitcher } from "@/components/layout/LanguageSwitcher";
import { useAuth } from "@/components/providers/AuthProvider";
import { useI18n } from "@/components/providers/I18nProvider";
import { notificationsApi } from "@/lib/api";
import { cn } from "@/lib/cn";
import { ProfileMenu } from "./ProfileMenu";
import {
  ArrowIcon,
  BellIcon,
  BookIcon,
  CheckIcon,
  ChatIcon,
  ClipboardIcon,
  CloseIcon,
  FlagIcon,
  GridIcon,
  KeyIcon,
  ListIcon,
  LogoutIcon,
  MenuIcon,
  ShieldIcon,
  UserIcon,
  UsersIcon,
} from "./icons";

interface NavItem {
  href: string;
  label: string;
  icon: ReactNode;
  exact?: boolean;
}

function NavLink({ item, active, onClick }: { item: NavItem; active: boolean; onClick: () => void }) {
  return (
    <Link
      href={item.href}
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex items-center gap-3 rounded-lg px-3 py-2.5 text-[13.5px] transition-colors",
        active ? "bg-paper font-medium text-ink shadow-[0_1px_0_rgba(23,25,28,0.04)] ring-1 ring-hairline" : "text-charcoal/75 hover:bg-paper/70 hover:text-ink",
      )}
    >
      {item.icon}
      {item.label}
    </Link>
  );
}

export function DashboardShell({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const { t } = useI18n();
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    document.body.style.overflow = mobileOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileOpen]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    notificationsApi
      .unreadCount()
      .then((count) => {
        if (!cancelled) setUnread(count);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [user, pathname]);

  if (!user) return null;

  const can = (permission: string) => user.permissions.includes(permission);

  const mainNav: NavItem[] = [
    { href: "/dashboard", label: t.sidebar.overview, icon: <GridIcon className="h-[18px] w-[18px]" />, exact: true },
    { href: "/academy", label: t.sidebar.academy, icon: <BookIcon className="h-[18px] w-[18px]" />, exact: true },
    { href: "/academy/my", label: t.sidebar.myCourses, icon: <ClipboardIcon className="h-[18px] w-[18px]" /> },
    { href: "/quizzes", label: t.sidebar.quizzes, icon: <CheckIcon className="h-[18px] w-[18px]" />, exact: true },
    { href: "/quizzes/history", label: t.sidebar.quizHistory, icon: <ListIcon className="h-[18px] w-[18px]" /> },
    { href: "/community", label: t.sidebar.community, icon: <ChatIcon className="h-[18px] w-[18px]" /> },
    ...(can("ai.use")
      ? [
          { href: "/assistant", label: t.ai.nav.assistant, icon: <ChatIcon className="h-[18px] w-[18px]" />, exact: true },
          { href: "/assistant/study", label: t.ai.nav.study, icon: <ClipboardIcon className="h-[18px] w-[18px]" /> },
        ]
      : []),
    { href: "/cases", label: t.cases.navTitle, icon: <BookIcon className="h-[18px] w-[18px]" /> },
    { href: "/dashboard/cases", label: t.cases.authoring.title, icon: <ClipboardIcon className="h-[18px] w-[18px]" /> },
    { href: "/dashboard/saved-cases", label: t.cases.panels.savedCases, icon: <ListIcon className="h-[18px] w-[18px]" /> },
    { href: "/dashboard/profile", label: t.sidebar.profile, icon: <UserIcon className="h-[18px] w-[18px]" /> },
    { href: "/dashboard/notifications", label: t.sidebar.notifications, icon: <BellIcon className="h-[18px] w-[18px]" /> },
  ];

  const teachingNav: NavItem[] = [];
  if (can("academy.courses.manage") || can("academy.courses.manage_all")) {
    teachingNav.push({ href: "/academy/manage", label: t.academy.manage.title, icon: <BookIcon className="h-[18px] w-[18px]" /> });
  }
  if (can("quizzes.manage") || can("quizzes.manage_all")) {
    teachingNav.push({ href: "/quizzes/manage", label: t.quiz.manage.title, icon: <ClipboardIcon className="h-[18px] w-[18px]" /> });
  }
  if (can("cases.review") || can("cases.manage_all") || can("cases.publish")) {
    teachingNav.push({ href: "/dashboard/review", label: t.cases.review.title, icon: <CheckIcon className="h-[18px] w-[18px]" /> });
  }

  const adminNav: NavItem[] = [];
  if (can("admin.dashboard.view")) adminNav.push({ href: "/admin", label: t.sidebar.adminOverview, icon: <ShieldIcon className="h-[18px] w-[18px]" />, exact: true });
  if (can("users.view")) adminNav.push({ href: "/admin/users", label: t.sidebar.adminUsers, icon: <UsersIcon className="h-[18px] w-[18px]" /> });
  if (can("users.verify_professional")) adminNav.push({ href: "/admin/verifications", label: t.sidebar.adminVerifications, icon: <CheckIcon className="h-[18px] w-[18px]" /> });
  if (can("community.moderate")) adminNav.push({ href: "/admin/moderation", label: t.sidebar.adminModeration, icon: <FlagIcon className="h-[18px] w-[18px]" /> });
  if (can("cases.manage_taxonomy") || can("cases.manage_all")) {
    adminNav.push({ href: "/admin/cases", label: t.cases.admin.cases, icon: <BookIcon className="h-[18px] w-[18px]" /> });
    adminNav.push({ href: "/admin/cases/specialties", label: t.cases.admin.specialties, icon: <GridIcon className="h-[18px] w-[18px]" /> });
    adminNav.push({ href: "/admin/cases/tags", label: t.cases.admin.tags, icon: <ListIcon className="h-[18px] w-[18px]" /> });
    adminNav.push({ href: "/admin/cases/media", label: t.cases.admin.media, icon: <ShieldIcon className="h-[18px] w-[18px]" /> });
    adminNav.push({ href: "/admin/cases/analytics", label: t.cases.admin.analytics, icon: <ClipboardIcon className="h-[18px] w-[18px]" /> });
    adminNav.push({ href: "/admin/cases/settings", label: t.cases.admin.settings, icon: <KeyIcon className="h-[18px] w-[18px]" /> });
  }
  if (can("cases.moderate_comments") || can("cases.manage_all")) {
    adminNav.push({ href: "/admin/cases/moderation", label: t.cases.moderation.title, icon: <FlagIcon className="h-[18px] w-[18px]" /> });
  }
  if (can("ai.manage")) {
    adminNav.push({ href: "/admin/ai", label: t.ai.nav.adminSettings, icon: <KeyIcon className="h-[18px] w-[18px]" />, exact: true });
    adminNav.push({ href: "/admin/ai/documents", label: t.ai.nav.adminKnowledge, icon: <BookIcon className="h-[18px] w-[18px]" /> });
  }
  if (can("roles.view")) adminNav.push({ href: "/admin/roles", label: t.sidebar.adminRoles, icon: <KeyIcon className="h-[18px] w-[18px]" /> });
  if (can("audit_logs.view")) adminNav.push({ href: "/admin/audit-logs", label: t.sidebar.adminAudit, icon: <ListIcon className="h-[18px] w-[18px]" /> });

  const titleRules: Array<[string, string]> = [
    ["/assistant/study", t.ai.study.title],
    ["/assistant", t.ai.chat.title],
    ["/admin/ai/documents", t.ai.admin.knowledgeTitle],
    ["/admin/ai", t.ai.admin.settingsTitle],
    ["/dashboard/cases/new", t.cases.authoring.newCase],
    ["/dashboard/cases", t.cases.authoring.title],
    ["/dashboard/saved-cases", t.cases.saved.title],
    ["/dashboard/review", t.cases.review.title],
    ["/cases/browse", t.cases.browse.title],
    ["/cases/specialties", t.cases.library.specialtiesTitle],
    ["/cases", t.cases.navTitle],
    ["/admin/cases/specialties", t.cases.admin.specialties],
    ["/admin/cases/tags", t.cases.admin.tags],
    ["/admin/cases/media", t.cases.admin.media],
    ["/admin/cases/moderation", t.cases.moderation.title],
    ["/admin/cases/analytics", t.cases.admin.analytics],
    ["/admin/cases/settings", t.cases.admin.settings],
    ["/admin/cases", t.cases.admin.cases],
    ["/dashboard/notifications", t.dashboard.notificationsTitle],
    ["/dashboard/profile", t.profile.title],
    ["/academy/manage", t.academy.manage.title],
    ["/academy/learn", t.academy.learn.title],
    ["/academy/my", t.sidebar.myCourses],
    ["/academy/courses", t.academy.catalog.title],
    ["/academy", t.academy.title],
    ["/quizzes/manage", t.quiz.manage.title],
    ["/quizzes/attempts", t.quiz.attempt.title],
    ["/quizzes/history", t.quiz.history.title],
    ["/quizzes", t.quiz.title],
    ["/community", t.community.title],
    ["/admin/users", t.admin.users.title],
    ["/admin/verifications", t.adminVerifications.title],
    ["/admin/moderation", t.adminModeration.title],
    ["/admin/roles", t.admin.roles.title],
    ["/admin/audit-logs", t.admin.audit.title],
    ["/admin", t.admin.overview.title],
  ];
  const matched = titleRules.find(([prefix]) => pathname === prefix || pathname.startsWith(`${prefix}/`));
  const pageTitle = matched?.[1] ?? t.dashboard.title;

  const isActive = (item: NavItem) => (item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`));

  async function handleSignOut() {
    await logout();
  }

  const professionalStatus = user.profile?.verificationStatus;
  const statusLabel = professionalStatus
    ? professionalStatus === "verified"
      ? t.profile.statusVerified
      : professionalStatus === "pending"
        ? t.profile.statusPending
        : professionalStatus === "rejected"
          ? t.profile.statusRejected
          : professionalStatus === "not_applicable"
            ? t.profile.statusNotApplicable
            : t.profile.statusUnverified
    : t.profile.statusNotApplicable;

  const navContent = (
    <div className="flex h-full flex-col">
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-hairline px-5">
        <Logo href="/" size="sm" />
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label={t.sidebar.closeMenu}
          className="inline-flex h-8 w-8 items-center justify-center rounded-full text-charcoal hover:bg-mist lg:hidden"
        >
          <CloseIcon className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-5">
        <p className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">{t.sidebar.workspace}</p>
        <nav aria-label={t.sidebar.workspace} className="flex flex-col gap-0.5">
          {mainNav.map((item) => (
            <NavLink key={item.href} item={item} active={isActive(item)} onClick={() => setMobileOpen(false)} />
          ))}
        </nav>

        {teachingNav.length > 0 && (
          <>
            <p className="mt-7 px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">{t.sidebar.management}</p>
            <nav aria-label={t.sidebar.management} className="flex flex-col gap-0.5">
              {teachingNav.map((item) => (
                <NavLink key={item.href} item={item} active={isActive(item)} onClick={() => setMobileOpen(false)} />
              ))}
            </nav>
          </>
        )}

        {adminNav.length > 0 && (
          <>
            <p className="mt-7 px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">{t.sidebar.administration}</p>
            <nav aria-label={t.sidebar.administration} className="flex flex-col gap-0.5">
              {adminNav.map((item) => (
                <NavLink key={item.href} item={item} active={isActive(item)} onClick={() => setMobileOpen(false)} />
              ))}
            </nav>
          </>
        )}

        <div className="mt-8 rounded-xl border border-hairline bg-paper p-4">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">{t.profile.verificationStatus}</p>
          <div className="mt-2.5 flex flex-col gap-2 text-[12.5px]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-charcoal/70">{t.auth.common.email}</span>
              <span className={cn("font-medium", user.emailVerified ? "text-ink" : "text-muted")}>
                {user.emailVerified ? t.profile.emailVerified : t.profile.emailNotVerified}
              </span>
            </div>
            {user.accountType !== "student" && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-charcoal/70">{t.profile.verificationStatus}</span>
                <span className="font-medium text-ink">{statusLabel}</span>
              </div>
            )}
          </div>
          <Link href="/dashboard/profile" className="mt-3 inline-flex text-[12px] font-medium text-charcoal underline-offset-4 hover:underline">
            {t.profile.title}
          </Link>
        </div>
      </div>

      <div className="shrink-0 border-t border-hairline p-3">
        <Link
          href="/"
          className="flex items-center gap-3 rounded-lg px-3 py-2 text-[13px] text-charcoal/75 transition-colors hover:bg-paper hover:text-ink"
        >
          <ArrowIcon className="h-4 w-4" />
          {t.sidebar.backToSite}
        </Link>
        <button
          type="button"
          onClick={handleSignOut}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-start text-[13px] text-charcoal/75 transition-colors hover:bg-paper hover:text-ink"
        >
          <LogoutIcon className="h-4 w-4" />
          {t.sidebar.signOut}
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-dvh bg-soft/60">
      <aside className="sticky top-0 hidden h-dvh w-[17rem] shrink-0 border-e border-hairline bg-soft lg:block">{navContent}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-ink/25 backdrop-blur-[2px]" onClick={() => setMobileOpen(false)} aria-hidden="true" />
          <div className="absolute inset-y-0 start-0 w-[86%] max-w-[19rem] border-e border-hairline bg-soft shadow-2xl">{navContent}</div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-hairline bg-paper/90 px-4 backdrop-blur-xl sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label={t.sidebar.openMenu}
              aria-expanded={mobileOpen}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-hairline text-ink lg:hidden"
            >
              <MenuIcon className="h-4 w-4" />
            </button>
            <h1 className="truncate text-[15px] font-medium tracking-tight text-ink">{pageTitle}</h1>
          </div>
          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <LanguageSwitcher compact />
            <Link
              href="/dashboard/notifications"
              aria-label={t.sidebar.notifications}
              className="relative inline-flex h-9 w-9 items-center justify-center rounded-full border border-hairline text-charcoal transition-colors hover:bg-mist"
            >
              <BellIcon className="h-4 w-4" />
              {unread > 0 && (
                <span className="absolute -end-1 -top-1 inline-flex min-w-4 items-center justify-center rounded-full border border-paper bg-ink px-1 text-[9px] font-medium leading-4 text-paper ltr-numeric">
                  {unread > 99 ? "99+" : unread}
                </span>
              )}
            </Link>
            <ProfileMenu />
          </div>
        </header>

        <main id="main-content" className="mx-auto w-full max-w-[70rem] flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-10">
          {children}
        </main>
      </div>
    </div>
  );
}
