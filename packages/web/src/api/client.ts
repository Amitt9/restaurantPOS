/**
 * api/client.ts
 *
 * Central fetch wrapper.
 * - Injects Authorization header automatically
 * - On 401: tries one silent token refresh, then redirects to /login
 * - All money values stay as paise — never converted here
 */

import { useAuthStore } from "@/store/authStore";
import type { AuthResponse } from "@/types";

const BASE = import.meta.env.VITE_API_URL ?? "";

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

let refreshPromise: Promise<string> | null = null;

async function refreshAccessToken(): Promise<string> {
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    const refreshToken = useAuthStore.getState().refreshToken;
    if (!refreshToken) throw new ApiError(401, "NO_REFRESH", "No refresh token");

    const res = await fetch(`${BASE}/api/auth/refresh`, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify({ refreshToken }),
    });

    if (!res.ok) {
      useAuthStore.getState().clearAuth();
      window.location.href = "/login";
      throw new ApiError(401, "REFRESH_FAILED", "Session expired");
    }

    const data: Pick<AuthResponse, "accessToken"> & { user: AuthResponse["user"] } = await res.json();
    useAuthStore.getState().setAccessToken(data.accessToken);
    return data.accessToken;
  })().finally(() => { refreshPromise = null; });

  return refreshPromise;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = useAuthStore.getState().accessToken;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(init.headers as Record<string, string> ?? {}),
  };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(`${BASE}${path}`, { ...init, headers });

  // Silent refresh on 401
  if (res.status === 401) {
    try {
      const newToken = await refreshAccessToken();
      headers["Authorization"] = `Bearer ${newToken}`;
      const retried = await fetch(`${BASE}${path}`, { ...init, headers });
      if (!retried.ok) {
        const err = await retried.json().catch(() => ({}));
        throw new ApiError(retried.status, err.code ?? "ERROR", err.error ?? "Request failed");
      }
      return retried.status === 204 ? undefined as T : retried.json();
    } catch {
      useAuthStore.getState().clearAuth();
      window.location.href = "/login";
      throw new ApiError(401, "UNAUTHORIZED", "Session expired");
    }
  }

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new ApiError(res.status, err.code ?? "ERROR", err.error ?? "Request failed");
  }

  return res.status === 204 ? undefined as T : res.json();
}

export const api = {
  get:    <T>(path: string)                          => request<T>(path),
  post:   <T>(path: string, body?: unknown)          => request<T>(path, { method: "POST",   body: JSON.stringify(body) }),
  patch:  <T>(path: string, body?: unknown)          => request<T>(path, { method: "PATCH",  body: JSON.stringify(body) }),
  delete: <T = void>(path: string)                   => request<T>(path, { method: "DELETE" }),
};
