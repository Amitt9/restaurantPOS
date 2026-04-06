// services/endpoints.ts — all API calls, grouped by domain

import { get, post, patch, del } from "./api";
import type {
  AuthResponse, User, TableSummary, SessionDetail, MenuItem,
  Bill, OrderItem, RestaurantConfig,
  DailyReport, RangeReport, ItemReport, AuditLog,
} from "@/types";

// ── Auth ──────────────────────────────────────────────────────────
export const authService = {
  login:    (email: string, password: string) =>
    post<AuthResponse>("/api/auth/login", { email, password }),
  refresh:  (refreshToken: string) =>
    post<{ accessToken: string; user: User }>("/api/auth/refresh", { refreshToken }),
  logout:   (refreshToken: string) =>
    post<void>("/api/auth/logout", { refreshToken }),
  me:       () => get<User>("/api/auth/me"),
  changePassword: (currentPassword: string, newPassword: string) =>
    post<void>("/api/auth/change-password", { currentPassword, newPassword }),
};

// ── Tables (POS) ──────────────────────────────────────────────────
export const tablesService = {
  list: () => get<TableSummary[]>("/api/tables"),
};

// ── Menu ──────────────────────────────────────────────────────────
export const menuService = {
  list: () => get<Record<string, MenuItem[]>>("/api/menu"),
  toggleAvailability: (id: number, available: boolean) =>
    patch<MenuItem>(`/api/menu/${id}/availability`, { available }),
};

// ── Sessions ──────────────────────────────────────────────────────
export const sessionsService = {
  create: (tableId: number, customerPhone?: string) =>
    post<SessionDetail>("/api/sessions", { tableId, customerPhone }),
  get:    (id: string) => get<SessionDetail>(`/api/sessions/${id}`),
  bill:   (id: string, paymentMode: string, version: number, discountPaise = 0, customerPhone?: string) =>
    patch<Bill>(`/api/sessions/${id}/bill`, { paymentMode, version, discountPaise, customerPhone }),
  clear:  (id: string) => del(`/api/sessions/${id}`),
};

// ── Order Items ───────────────────────────────────────────────────
export const itemsService = {
  add: (sessionId: string, menuItemId: number, qty = 1, note?: string) =>
    post<OrderItem>(`/api/sessions/${sessionId}/items`, { menuItemId, qty, ...(note ? { note } : {}) }),
  changeQty: (sessionId: string, itemId: string, delta: number, version: number) =>
    patch<OrderItem | "">(`/api/sessions/${sessionId}/items/${itemId}`, { delta, version }),
  remove: (sessionId: string, itemId: string) =>
    del(`/api/sessions/${sessionId}/items/${itemId}`),
};

// ── Bills ─────────────────────────────────────────────────────────
export const billsService = {
  get:     (id: string) => get<Bill>(`/api/bills/${id}`),
  reprint: (id: string) => post<{ ok: boolean }>(`/api/bills/${id}/reprint`),
};

// ── Admin: Users ──────────────────────────────────────────────────
export const adminUsersService = {
  list:   () => get<User[]>("/api/admin/users"),
  create: (data: { email: string; password: string; name: string; role: string }) =>
    post<User>("/api/admin/users", data),
  update: (id: string, data: Partial<{ name: string; role: string; active: boolean }>) =>
    patch<User>(`/api/admin/users/${id}`, data),
  remove: (id: string) => del(`/api/admin/users/${id}`),
};

// ── Admin: Tables ─────────────────────────────────────────────────
export const adminTablesService = {
  list:   () => get<TableSummary[]>("/api/admin/tables"),
  create: (data: { number: number; label?: string; section?: string; capacity?: number }) =>
    post<TableSummary>("/api/admin/tables", data),
  update: (id: number, data: Partial<{ label: string; section: string; capacity: number; active: boolean }>) =>
    patch<TableSummary>(`/api/admin/tables/${id}`, data),
  remove: (id: number) => del(`/api/admin/tables/${id}`),
};

// ── Admin: Menu ───────────────────────────────────────────────────
export const adminMenuService = {
  create: (data: Partial<MenuItem>) => post<MenuItem>("/api/admin/menu", data),
  update: (id: number, data: Partial<MenuItem>) => patch<MenuItem>(`/api/admin/menu/${id}`, data),
  remove: (id: number) => del(`/api/admin/menu/${id}`),
  createModifierGroup: (menuItemId: number, data: { name: string; required: boolean; maxSelections: number }) =>
    post(`/api/admin/menu/${menuItemId}/modifiers`, data),
  updateModifierGroup: (groupId: number, data: unknown) =>
    patch(`/api/admin/menu/modifiers/${groupId}`, data),
  deleteModifierGroup: (groupId: number) =>
    del(`/api/admin/menu/modifiers/${groupId}`),
  createModifierOption: (groupId: number, data: { name: string; priceDeltaPaise: number }) =>
    post(`/api/admin/menu/modifiers/${groupId}/options`, data),
  updateModifierOption: (optionId: number, data: unknown) =>
    patch(`/api/admin/menu/options/${optionId}`, data),
  deleteModifierOption: (optionId: number) =>
    del(`/api/admin/menu/options/${optionId}`),
};

// ── Admin: Config ─────────────────────────────────────────────────
export const adminConfigService = {
  get:    () => get<RestaurantConfig>("/api/admin/config"),
  update: (data: Partial<RestaurantConfig>) => patch<RestaurantConfig>("/api/admin/config", data),
};

// ── Admin: Audit ──────────────────────────────────────────────────
export const adminAuditService = {
  list: (params?: { userId?: string; action?: string; dateFrom?: string; dateTo?: string; limit?: number; offset?: number }) =>
    get<{ rows: AuditLog[]; total: number }>("/api/admin/audit", params as Record<string, unknown>),
};

// ── Reports ───────────────────────────────────────────────────────
export const reportsService = {
  daily:   (date?: string) =>
    get<DailyReport>("/api/reports/daily", date ? { date } : {}),
  range:   (from: string, to: string) =>
    get<RangeReport>("/api/reports/range", { from, to }),
  monthly: (month?: string) =>
    get<RangeReport>("/api/reports/monthly", month ? { month } : {}),
  yearly:  (year?: string) =>
    get<RangeReport & { monthly?: { month: string; bills: number; revenuePaise: number; covers: number }[] }>(
      "/api/reports/yearly", year ? { year } : {}
    ),
  items:   (from: string, to: string) =>
    get<ItemReport[]>("/api/reports/items", { from, to }),
  refresh: (date?: string) =>
    post<DailyReport>("/api/reports/refresh", date ? { date } : {}),
};
