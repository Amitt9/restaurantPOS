// store/authStore.ts

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { User } from "@/types";

interface AuthStore {
  user:         User | null;
  accessToken:  string | null;
  refreshToken: string | null;
  isAuth:       boolean;

  setAuth:        (user: User, access: string, refresh: string) => void;
  setAccessToken: (token: string) => void;
  clearAuth:      () => void;
}

export const useAuthStore = create<AuthStore>()(
  persist(
    (set) => ({
      user:         null,
      accessToken:  null,
      refreshToken: null,
      isAuth:       false,

      setAuth: (user, accessToken, refreshToken) => {
        // Also sync to localStorage for Axios interceptor (no Zustand circular dep)
        localStorage.setItem("rms_access",  accessToken);
        localStorage.setItem("rms_refresh", refreshToken);
        localStorage.setItem("rms_user",    JSON.stringify(user));
        set({ user, accessToken, refreshToken, isAuth: true });
      },

      setAccessToken: (accessToken) => {
        localStorage.setItem("rms_access", accessToken);
        set({ accessToken });
      },

      clearAuth: () => {
        localStorage.removeItem("rms_access");
        localStorage.removeItem("rms_refresh");
        localStorage.removeItem("rms_user");
        set({ user: null, accessToken: null, refreshToken: null, isAuth: false });
      },
    }),
    {
      name: "rms-auth-v2",
      partialize: (s) => ({
        user: s.user,
        accessToken: s.accessToken,
        refreshToken: s.refreshToken,
        isAuth: s.isAuth,
      }),
      onRehydrateStorage: () => (state) => {
        // Sync persisted tokens back to localStorage on page load
        if (state?.accessToken)  localStorage.setItem("rms_access",  state.accessToken);
        if (state?.refreshToken) localStorage.setItem("rms_refresh", state.refreshToken);
      },
    }
  )
);
