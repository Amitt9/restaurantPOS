// App.tsx

import React, { lazy, Suspense } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import { useAuthStore } from "@/store/authStore";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { Spinner } from "@/components/ui";
import type { UserRole } from "@/types";

// ── Lazy-loaded pages ─────────────────────────────────────────────
const LoginPage     = lazy(() => import("@/pages/LoginPage"));
const PosPage       = lazy(() => import("@/pages/pos/PosPage"));
const DashboardPage = lazy(() => import("@/pages/admin/DashboardPage"));
const TablesPage    = lazy(() => import("@/pages/admin/TablesPage"));
const MenuPage      = lazy(() => import("@/pages/admin/MenuPage"));
const UsersPage     = lazy(() => import("@/pages/admin/UsersPage"));
const ConfigPage    = lazy(() => import("@/pages/admin/ConfigPage"));
const ReportsPage   = lazy(() => import("@/pages/admin/ReportsPage"));
const AuditPage     = lazy(() => import("@/pages/admin/AuditPage"));

// ── Loading fallback ──────────────────────────────────────────────
function PageLoader() {
  return (
    <div className="flex items-center justify-center min-h-screen">
      <Spinner size={28} className="text-brand" />
    </div>
  );
}

// ── Protected route ───────────────────────────────────────────────
function Protected({ element, roles }: { element: React.ReactNode; roles?: UserRole[] }) {
  const { isAuth, user } = useAuthStore();
  if (!isAuth) return <Navigate to="/login" replace />;
  if (roles && user && !roles.includes(user.role)) return <Navigate to="/" replace />;
  return <>{element}</>;
}

export default function App() {
  const { isAuth } = useAuthStore();

  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        {/* Public */}
        <Route path="/login" element={isAuth ? <Navigate to="/" replace /> : <LoginPage />} />

        {/* POS — operator screen, fullscreen, no layout wrapper */}
        <Route path="/" element={<Protected element={<PosPage />} />} />

        {/* Admin — wrapped in sidebar layout, OWNER + MANAGER only */}
        <Route path="/admin" element={
          <Protected element={<AdminLayout><DashboardPage /></AdminLayout>} roles={["OWNER","MANAGER"]} />
        } />
        <Route path="/admin/tables" element={
          <Protected element={<AdminLayout><TablesPage /></AdminLayout>} roles={["OWNER","MANAGER"]} />
        } />
        <Route path="/admin/menu" element={
          <Protected element={<AdminLayout><MenuPage /></AdminLayout>} roles={["OWNER","MANAGER"]} />
        } />
        <Route path="/admin/users" element={
          <Protected element={<AdminLayout><UsersPage /></AdminLayout>} roles={["OWNER"]} />
        } />
        <Route path="/admin/config" element={
          <Protected element={<AdminLayout><ConfigPage /></AdminLayout>} roles={["OWNER"]} />
        } />
        <Route path="/admin/reports" element={
          <Protected element={<AdminLayout><ReportsPage /></AdminLayout>} roles={["OWNER","MANAGER"]} />
        } />
        <Route path="/admin/audit" element={
          <Protected element={<AdminLayout><AuditPage /></AdminLayout>} roles={["OWNER","MANAGER"]} />
        } />

        {/* Fallback */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
