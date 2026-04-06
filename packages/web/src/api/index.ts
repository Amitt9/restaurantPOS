import { api } from "./client";
import type {
  AuthResponse, TableSummary, SessionDetail, MenuItem, Bill,
  OrderItem, RestaurantConfig, DailyReport, RangeReport, ItemReport,
  AuditLog, User,
} from "@/types";

// ─── Auth ─────────────────────────────────────────────────────────
export const authApi = {
  login:          (email: string, password: string) =>
    api.post<AuthResponse>("/api/auth/login", { email, password }),
  logout:         (refreshToken: string) =>
    api.post<void>("/api/auth/logout", { refreshToken }),
  me:             () => api.get<User>("/api/auth/me"),
  changePassword: (currentPassword: string, newPassword: string) =>
    api.post<void>("/api/auth/change-password", { currentPassword, newPassword }),
};

// ─── Tables ───────────────────────────────────────────────────────
export const tablesApi = {
  list: () => api.get<TableSummary[]>("/api/tables"),
};

// ─── Menu ─────────────────────────────────────────────────────────
export const menuApi = {
  list: () => api.get<Record<string, MenuItem[]>>("/api/menu"),
  toggleAvailability: (id: number, available: boolean) =>
    api.patch<MenuItem>(`/api/menu/${id}/availability`, { available }),
};

// ─── Sessions ─────────────────────────────────────────────────────
export const sessionsApi = {
  create: (tableId: number, customerPhone?: string) =>
    api.post<SessionDetail>("/api/sessions", { tableId, customerPhone }),
  get:    (id: string) => api.get<SessionDetail>(`/api/sessions/${id}`),
  bill:   (id: string, paymentMode: string, version: number, discountPaise = 0, customerPhone?: string) =>
    api.patch<Bill>(`/api/sessions/${id}/bill`, { paymentMode, version, discountPaise, customerPhone }),
  clear:  (id: string) => api.delete(`/api/sessions/${id}`),
};

// ─── Order items ──────────────────────────────────────────────────
export const itemsApi = {
  add:       (sessionId: string, menuItemId: number, qty = 1, note?: string) =>
    api.post<OrderItem>(`/api/sessions/${sessionId}/items`, { menuItemId, qty, note }),
  changeQty: (sessionId: string, itemId: string, delta: number, version: number) =>
    api.patch<OrderItem | void>(`/api/sessions/${sessionId}/items/${itemId}`, { delta, version }),
  remove:    (sessionId: string, itemId: string) =>
    api.delete(`/api/sessions/${sessionId}/items/${itemId}`),
};

// ─── Bills ────────────────────────────────────────────────────────
export const billsApi = {
  get:     (id: string) => api.get<Bill>(`/api/bills/${id}`),
  reprint: (id: string) => api.post<{ ok: boolean }>(`/api/bills/${id}/reprint`),
};

// ─── Admin: Users ─────────────────────────────────────────────────
export const adminUsersApi = {
  list:   () => api.get<User[]>("/api/admin/users"),
  create: (data: { email: string; password: string; name: string; role: string }) =>
    api.post<User>("/api/admin/users", data),
  update: (id: string, data: Partial<{ name: string; role: string; active: boolean }>) =>
    api.patch<User>(`/api/admin/users/${id}`, data),
  remove: (id: string) => api.delete(`/api/admin/users/${id}`),
};

// ─── Admin: Tables ────────────────────────────────────────────────
export const adminTablesApi = {
  list:   () => api.get<TableSummary[]>("/api/admin/tables"),
  create: (data: { number: number; label?: string; section?: string; capacity?: number }) =>
    api.post<TableSummary>("/api/admin/tables", data),
  update: (id: number, data: Partial<{ label: string; section: string; capacity: number; active: boolean }>) =>
    api.patch<TableSummary>(`/api/admin/tables/${id}`, data),
  remove: (id: number) => api.delete(`/api/admin/tables/${id}`),
};

// ─── Admin: Menu ──────────────────────────────────────────────────
export const adminMenuApi = {
  create: (data: Partial<MenuItem>) => api.post<MenuItem>("/api/admin/menu", data),
  update: (id: number, data: Partial<MenuItem>) => api.patch<MenuItem>(`/api/admin/menu/${id}`, data),
  remove: (id: number) => api.delete(`/api/admin/menu/${id}`),
};

// ─── Admin: Config ────────────────────────────────────────────────
export const adminConfigApi = {
  get:    () => api.get<RestaurantConfig>("/api/admin/config"),
  update: (data: Partial<RestaurantConfig>) => api.patch<RestaurantConfig>("/api/admin/config", data),
};

// ─── Admin: Audit ─────────────────────────────────────────────────
export const adminAuditApi = {
  list: (params?: { userId?: string; action?: string; dateFrom?: string; dateTo?: string; limit?: number; offset?: number }) => {
    const q = new URLSearchParams();
    if (params?.userId)   q.set("userId", params.userId);
    if (params?.action)   q.set("action", params.action);
    if (params?.dateFrom) q.set("dateFrom", params.dateFrom);
    if (params?.dateTo)   q.set("dateTo", params.dateTo);
    if (params?.limit)    q.set("limit", String(params.limit));
    if (params?.offset)   q.set("offset", String(params.offset));
    return api.get<{ rows: AuditLog[]; total: number }>(`/api/admin/audit?${q}`);
  },
};

// ─── Reports ──────────────────────────────────────────────────────
export const reportsApi = {
  daily:   (date?: string) =>
    api.get<DailyReport>(`/api/reports/daily${date ? `?date=${date}` : ""}`),
  range:   (from: string, to: string) =>
    api.get<RangeReport>(`/api/reports/range?from=${from}&to=${to}`),
  monthly: (month?: string) =>
    api.get<RangeReport>(`/api/reports/monthly${month ? `?month=${month}` : ""}`),
  yearly:  (year?: string) =>
    api.get<RangeReport & { monthly: { month: string; bills: number; revenuePaise: number; covers: number }[] }>(
      `/api/reports/yearly${year ? `?year=${year}` : ""}`
    ),
  items:   (from: string, to: string) =>
    api.get<ItemReport[]>(`/api/reports/items?from=${from}&to=${to}`),
};
