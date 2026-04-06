// services/api.ts — Axios instance with JWT injection + silent 401 refresh

import axios, {
  type AxiosInstance,
  type AxiosRequestConfig,
  type InternalAxiosRequestConfig,
} from "axios";

const BASE_URL = import.meta.env.VITE_API_URL ?? "";

export const api: AxiosInstance = axios.create({
  baseURL: BASE_URL,
  headers: { "Content-Type": "application/json" },
  timeout: 10_000,
});

// ── Token helpers ─────────────────────────────────────────────────
// We read directly from localStorage to avoid circular Zustand imports
const getAccess  = () => localStorage.getItem("rms_access");
const getRefresh = () => localStorage.getItem("rms_refresh");
const setAccess  = (t: string) => localStorage.setItem("rms_access", t);
export const clearTokens = () => {
  localStorage.removeItem("rms_access");
  localStorage.removeItem("rms_refresh");
  localStorage.removeItem("rms_user");
};

// ── Request interceptor — attach Bearer token ─────────────────────
api.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = getAccess();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// ── Response interceptor — silent refresh on 401 ─────────────────
let refreshing: Promise<string> | null = null;

api.interceptors.response.use(
  res => res,
  async error => {
    const original: AxiosRequestConfig & { _retry?: boolean } = error.config;
    if (error.response?.status === 401 && !original._retry) {
      original._retry = true;
      try {
        if (!refreshing) {
          refreshing = axios
            .post<{ accessToken: string }>(`${BASE_URL}/api/auth/refresh`, {
              refreshToken: getRefresh(),
            })
            .then(r => {
              setAccess(r.data.accessToken);
              return r.data.accessToken;
            })
            .finally(() => { refreshing = null; });
        }
        const newToken = await refreshing;
        original.headers = { ...original.headers, Authorization: `Bearer ${newToken}` };
        return api(original);
      } catch {
        clearTokens();
        window.location.href = "/login";
        return Promise.reject(error);
      }
    }
    return Promise.reject(error);
  }
);

// ── Typed request helpers ─────────────────────────────────────────
export const get    = <T>(url: string, params?: Record<string, unknown>) =>
  api.get<T>(url, { params }).then(r => r.data);

export const post   = <T>(url: string, data?: unknown) =>
  api.post<T>(url, data).then(r => r.data);

export const patch  = <T>(url: string, data?: unknown) =>
  api.patch<T>(url, data).then(r => r.data);

export const del    = <T = void>(url: string) =>
  api.delete<T>(url).then(r => r.data);
