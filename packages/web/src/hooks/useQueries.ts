/**
 * hooks/useQueries.ts
 * All TanStack Query hooks — data fetching, mutations, optimistic updates
 */

import { useQuery, useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import {
  tablesApi, menuApi, sessionsApi, itemsApi, billsApi,
  adminUsersApi, adminTablesApi, adminMenuApi, adminConfigApi, adminAuditApi, reportsApi,
} from "@/api";
import type { TableSummary, SessionDetail, OrderItem } from "@/types";
import { ApiError } from "@/api/client";

// ── Query keys (stable references prevent duplicate requests) ──────
export const QK = {
  tables:       ["tables"]            as const,
  menu:         ["menu"]              as const,
  session:      (id: string)         => ["session", id] as const,
  bill:         (id: string)         => ["bill", id] as const,
  adminTables:  ["admin","tables"]    as const,
  adminUsers:   ["admin","users"]     as const,
  adminConfig:  ["admin","config"]    as const,
  auditLog:     (p?: object)         => ["audit", p]   as const,
  reportDaily:  (d?: string)         => ["report","daily",d]   as const,
  reportRange:  (f: string, t: string) => ["report","range",f,t] as const,
  reportMonthly:(m?: string)         => ["report","monthly",m] as const,
  reportYearly: (y?: string)         => ["report","yearly",y]  as const,
  reportItems:  (f: string, t: string) => ["report","items",f,t] as const,
};

// ── Tables ────────────────────────────────────────────────────────
export function useTables() {
  return useQuery({ queryKey: QK.tables, queryFn: tablesApi.list, staleTime: 2_000, refetchInterval: 10_000 });
}

// ── Menu ──────────────────────────────────────────────────────────
export function useMenu() {
  return useQuery({ queryKey: QK.menu, queryFn: menuApi.list, staleTime: 5 * 60_000 });
}

// ── Session ───────────────────────────────────────────────────────
export function useSession(id: string | null) {
  return useQuery({
    queryKey: QK.session(id ?? ""),
    queryFn:  () => sessionsApi.get(id!),
    enabled:  !!id,
    staleTime: 1_000,
  });
}

// ── Bill ──────────────────────────────────────────────────────────
export function useBill(id: string | null) {
  return useQuery({
    queryKey: QK.bill(id ?? ""),
    queryFn:  () => billsApi.get(id!),
    enabled:  !!id,
    staleTime: Infinity, // bills are immutable
  });
}

// ── Seat table ────────────────────────────────────────────────────
export function useSeatTable() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ tableId, phone }: { tableId: number; phone?: string }) =>
      sessionsApi.create(tableId, phone),
    onSuccess: () => qc.invalidateQueries({ queryKey: QK.tables }),
  });
}

// ── Add item (optimistic) ─────────────────────────────────────────
export function useAddItem(sessionId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ menuItemId, qty, note }: { menuItemId: number; qty?: number; note?: string }) =>
      itemsApi.add(sessionId, menuItemId, qty, note),

    onMutate: async ({ menuItemId, qty = 1 }) => {
      await qc.cancelQueries({ queryKey: QK.session(sessionId) });
      const prev = qc.getQueryData<SessionDetail>(QK.session(sessionId));
      // Optimistic: add placeholder with qty 0 (server returns real data)
      qc.setQueryData<SessionDetail>(QK.session(sessionId), (old) => {
        if (!old) return old;
        const existing = old.items.find(i => i.menuItemId === menuItemId);
        const items = existing
          ? old.items.map(i => i.menuItemId === menuItemId ? { ...i, qty: i.qty + qty } : i)
          : [...old.items, { id: "optimistic", sessionId, menuItemId, menuItemName: "...", qty, unitPricePaise: 0, lineTotalPaise: 0, version: 0, addedAt: new Date().toISOString() }];
        return { ...old, items };
      });
      return { prev };
    },

    onSuccess: (item) => {
      qc.setQueryData<SessionDetail>(QK.session(sessionId), (old) => {
        if (!old) return old;
        const exists = old.items.some(i => i.id === item.id);
        const items = exists
          ? old.items.map(i => i.id === item.id ? item : i)
          : old.items.map(i => i.id === "optimistic" && i.menuItemId === item.menuItemId ? item : i);
        return { ...old, items };
      });
      qc.invalidateQueries({ queryKey: QK.tables });
    },

    onError: (_err, _vars, ctx) => {
      if (ctx?.prev) qc.setQueryData(QK.session(sessionId), ctx.prev);
    },
  });
}

// ── Change qty (optimistic + 409 auto-retry) ──────────────────────
export function useChangeQty(sessionId: string) {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: ({ itemId, delta, version }: { itemId: string; delta: number; version: number }) =>
      itemsApi.changeQty(sessionId, itemId, delta, version),

    onMutate: async ({ itemId, delta }) => {
      await qc.cancelQueries({ queryKey: QK.session(sessionId) });
      const prev = qc.getQueryData<SessionDetail>(QK.session(sessionId));
      qc.setQueryData<SessionDetail>(QK.session(sessionId), (old) => {
        if (!old) return old;
        const items = old.items
          .map(i => i.id === itemId ? { ...i, qty: i.qty + delta } : i)
          .filter(i => i.qty > 0);
        return { ...old, items };
      });
      return { prev };
    },

    onSuccess: (result, { itemId }) => {
      if (!result) {
        // 204 — item deleted
        qc.setQueryData<SessionDetail>(QK.session(sessionId), (old) =>
          old ? { ...old, items: old.items.filter(i => i.id !== itemId) } : old
        );
      } else {
        const item = result as OrderItem;
        qc.setQueryData<SessionDetail>(QK.session(sessionId), (old) =>
          old ? { ...old, items: old.items.map(i => i.id === item.id ? item : i) } : old
        );
      }
      qc.invalidateQueries({ queryKey: QK.tables });
    },

    onError: async (err, vars, ctx) => {
      if (ctx?.prev) qc.setQueryData(QK.session(sessionId), ctx.prev);
      // Auto-retry once on 409 with fresh version
      if (err instanceof ApiError && err.status === 409) {
        const fresh = await qc.fetchQuery<SessionDetail>({ queryKey: QK.session(sessionId) });
        const item = fresh.items.find(i => i.id === vars.itemId);
        if (item) {
          itemsApi.changeQty(sessionId, vars.itemId, vars.delta, item.version).catch(() => {});
        }
      }
    },
  });
}

// ── Generate bill ─────────────────────────────────────────────────
export function useGenerateBill() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ sessionId, paymentMode, version, discountPaise, customerPhone }:
      { sessionId: string; paymentMode: string; version: number; discountPaise?: number; customerPhone?: string }) =>
      sessionsApi.bill(sessionId, paymentMode, version, discountPaise, customerPhone),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: QK.tables });
    },
  });
}

// ── Clear table ───────────────────────────────────────────────────
export function useClearTable() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (sessionId: string) => sessionsApi.clear(sessionId),
    onSuccess:  () => qc.invalidateQueries({ queryKey: QK.tables }),
  });
}

// ── Toggle menu availability ──────────────────────────────────────
export function useToggleAvailability() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, available }: { id: number; available: boolean }) =>
      menuApi.toggleAvailability(id, available),
    onSuccess: () => qc.invalidateQueries({ queryKey: QK.menu }),
  });
}

// ── Admin: users ──────────────────────────────────────────────────
export function useAdminUsers() {
  return useQuery({ queryKey: QK.adminUsers, queryFn: adminUsersApi.list });
}
export function useCreateUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: adminUsersApi.create,
    onSuccess:  () => qc.invalidateQueries({ queryKey: QK.adminUsers }),
  });
}
export function useUpdateUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Parameters<typeof adminUsersApi.update>[1] }) =>
      adminUsersApi.update(id, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: QK.adminUsers }),
  });
}

// ── Admin: tables ─────────────────────────────────────────────────
export function useAdminTables() {
  return useQuery({ queryKey: QK.adminTables, queryFn: adminTablesApi.list });
}
export function useCreateTable() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: adminTablesApi.create,
    onSuccess:  () => { qc.invalidateQueries({ queryKey: QK.adminTables }); qc.invalidateQueries({ queryKey: QK.tables }); },
  });
}
export function useUpdateTable() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: Parameters<typeof adminTablesApi.update>[1] }) =>
      adminTablesApi.update(id, data),
    onSuccess: () => { qc.invalidateQueries({ queryKey: QK.adminTables }); qc.invalidateQueries({ queryKey: QK.tables }); },
  });
}

// ── Admin: menu ───────────────────────────────────────────────────
export function useAdminMenuCreate() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: adminMenuApi.create, onSuccess: () => qc.invalidateQueries({ queryKey: QK.menu }) });
}
export function useAdminMenuUpdate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: Parameters<typeof adminMenuApi.update>[1] }) =>
      adminMenuApi.update(id, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: QK.menu }),
  });
}
export function useAdminMenuDelete() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: adminMenuApi.remove,
    onSuccess:  () => qc.invalidateQueries({ queryKey: QK.menu }),
  });
}

// ── Admin: config ─────────────────────────────────────────────────
export function useAdminConfig() {
  return useQuery({ queryKey: QK.adminConfig, queryFn: adminConfigApi.get });
}
export function useUpdateConfig() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: adminConfigApi.update,
    onSuccess:  () => qc.invalidateQueries({ queryKey: QK.adminConfig }),
  });
}

// ── Admin: audit ──────────────────────────────────────────────────
export function useAuditLog(params?: Parameters<typeof adminAuditApi.list>[0]) {
  return useQuery({ queryKey: QK.auditLog(params), queryFn: () => adminAuditApi.list(params), staleTime: 30_000 });
}

// ── Reports ───────────────────────────────────────────────────────
export function useReportDaily(date?: string) {
  return useQuery({ queryKey: QK.reportDaily(date), queryFn: () => reportsApi.daily(date), staleTime: 60_000 });
}
export function useReportRange(from: string, to: string) {
  return useQuery({ queryKey: QK.reportRange(from, to), queryFn: () => reportsApi.range(from, to), enabled: !!from && !!to, staleTime: 60_000 });
}
export function useReportMonthly(month?: string) {
  return useQuery({ queryKey: QK.reportMonthly(month), queryFn: () => reportsApi.monthly(month), staleTime: 60_000 });
}
export function useReportYearly(year?: string) {
  return useQuery({ queryKey: QK.reportYearly(year), queryFn: () => reportsApi.yearly(year), staleTime: 60_000 });
}
export function useReportItems(from: string, to: string) {
  return useQuery({ queryKey: QK.reportItems(from, to), queryFn: () => reportsApi.items(from, to), enabled: !!from && !!to, staleTime: 60_000 });
}
