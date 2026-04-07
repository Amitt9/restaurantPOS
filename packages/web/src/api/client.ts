/**
 * api/client.ts
 *
 * Central fetch wrapper.
 * - Injects Authorization header automatically
 * - On 401: tries one silent token refresh, then redirects to /login
 * - All money values stay as paise — never converted here
 */

import axios, { AxiosInstance, AxiosResponse } from "axios";
import { useAuthStore } from "@/store/authStore";
import type { AuthResponse } from "@/types";

const BASE = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:3001";

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

const apiClient: AxiosInstance = axios.create({
  baseURL: BASE,
  headers: { "Content-Type": "application/json" },
});

// Request interceptor to add auth header
apiClient.interceptors.request.use((config) => {
  const token = useAuthStore.getState().accessToken;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Response interceptor for auth refresh
let refreshPromise: Promise<string> | null = null;

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (error.response?.status === 401) {
      try {
        const newToken = await refreshAccessToken();
        error.config.headers.Authorization = `Bearer ${newToken}`;
        return apiClient.request(error.config);
      } catch {
        useAuthStore.getState().clearAuth();
        window.location.href = "/login";
        throw new ApiError(401, "UNAUTHORIZED", "Session expired");
      }
    }
    const err = error.response?.data;
    throw new ApiError(error.response?.status ?? 500, err?.code ?? "ERROR", err?.error ?? "Request failed");
  }
);

async function refreshAccessToken(): Promise<string> {
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    const refreshToken = useAuthStore.getState().refreshToken;
    if (!refreshToken) throw new ApiError(401, "NO_REFRESH", "No refresh token");

    const res = await axios.post<{ accessToken: string; user: AuthResponse["user"] }>(`${BASE}/api/auth/refresh`, { refreshToken });
    useAuthStore.getState().setAccessToken(res.data.accessToken);
    return res.data.accessToken;
  })().finally(() => { refreshPromise = null; });

  return refreshPromise;
}

export const api = {
  get:    <T>(path: string) => apiClient.get<T>(path).then(r => r.data),
  post:   <T>(path: string, body?: unknown) => apiClient.post<T>(path, body).then(r => r.data),
  patch:  <T>(path: string, body?: unknown) => apiClient.patch<T>(path, body).then(r => r.data),
  delete: <T = void>(path: string) => apiClient.delete<T>(path).then(r => r.data),
};
