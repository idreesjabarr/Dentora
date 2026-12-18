"use client";

import type { ReactNode } from "react";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { AdminGuard } from "@/components/guards/AdminGuard";
import { AuthGuard } from "@/components/guards/AuthGuard";

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <AuthGuard>
      <AdminGuard>
        <DashboardShell>{children}</DashboardShell>
      </AdminGuard>
    </AuthGuard>
  );
}
