"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/components/providers/AuthProvider";
import { useI18n } from "@/components/providers/I18nProvider";
import { cn } from "@/lib/cn";
import { ChevronIcon, LogoutIcon, ShieldIcon, UserIcon } from "./icons";

export function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
}

export function ProfileMenu() {
  const { user, logout } = useAuth();
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onClick = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!user) return null;

  const isAdmin = user.permissions.includes("admin.dashboard.view");

  async function handleSignOut() {
    setSigningOut(true);
    await logout();
    setOpen(false);
    setSigningOut(false);
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t.profileMenu.openMenu}
        className="flex items-center gap-2 rounded-full border border-hairline bg-paper py-1 ps-1 pe-2 transition-colors hover:border-charcoal/35"
      >
        {user.profile?.avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={user.profile.avatarUrl} alt="" className="h-8 w-8 rounded-full object-cover" />
        ) : (
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-ink text-[11px] font-medium text-paper">
            {initials(user.name)}
          </span>
        )}
        <span className="hidden max-w-[9rem] truncate text-[13px] font-medium text-ink sm:block">{user.name}</span>
        <ChevronIcon className={cn("h-3.5 w-3.5 text-muted transition-transform", open && "rotate-180")} />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute end-0 top-full z-50 mt-2 w-60 overflow-hidden rounded-2xl border border-hairline bg-paper shadow-[0_18px_60px_-24px_rgba(23,25,28,0.28)]"
        >
          <div className="border-b border-hairline px-4 py-3">
            <p className="truncate text-[13px] font-medium text-ink">{user.name}</p>
            <p className="mt-0.5 truncate text-[11.5px] text-muted">{user.email}</p>
          </div>
          <div className="p-1.5">
            <Link
              href="/dashboard/profile"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] text-charcoal transition-colors hover:bg-soft"
            >
              <UserIcon className="h-4 w-4" />
              {t.profileMenu.profile}
            </Link>
            {isAdmin && (
              <Link
                href="/admin"
                role="menuitem"
                onClick={() => setOpen(false)}
                className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] text-charcoal transition-colors hover:bg-soft"
              >
                <ShieldIcon className="h-4 w-4" />
                {t.profileMenu.admin}
              </Link>
            )}
            <button
              type="button"
              role="menuitem"
              onClick={handleSignOut}
              disabled={signingOut}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-start text-[13px] text-charcoal transition-colors hover:bg-soft disabled:opacity-50"
            >
              <LogoutIcon className="h-4 w-4" />
              {t.profileMenu.signOut}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
