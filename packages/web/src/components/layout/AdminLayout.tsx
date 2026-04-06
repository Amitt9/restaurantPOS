// components/layout/AdminLayout.tsx

import React, { memo } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { useAuthStore } from "@/store/authStore";
import { cn } from "@/lib/utils";

interface NavItem {
  to:    string;
  label: string;
  icon:  string;
  roles: string[];
}

const NAV: NavItem[] = [
  { to: "/admin",         label: "Dashboard",  icon: "📊", roles: ["OWNER","MANAGER"] },
  { to: "/admin/tables",  label: "Tables",     icon: "🪑", roles: ["OWNER","MANAGER"] },
  { to: "/admin/menu",    label: "Menu",       icon: "🍜", roles: ["OWNER","MANAGER"] },
  { to: "/admin/users",   label: "Users",      icon: "👥", roles: ["OWNER"] },
  { to: "/admin/config",  label: "Config",     icon: "⚙️", roles: ["OWNER"] },
  { to: "/admin/reports", label: "Reports",    icon: "📈", roles: ["OWNER","MANAGER"] },
  { to: "/admin/audit",   label: "Audit Log",  icon: "🔍", roles: ["OWNER","MANAGER"] },
];

export const AdminLayout = memo(({ children }: { children: React.ReactNode }) => {
  const { user } = useAuthStore();
  const navigate  = useNavigate();

  const allowedNav = NAV.filter(n => user && n.roles.includes(user.role));

  return (
    <div className="min-h-screen flex bg-gray-50">
      {/* ── Sidebar ─────────────────────────────────────────────── */}
      <aside className="w-56 bg-white border-r border-gray-200 flex flex-col flex-shrink-0">
        {/* Logo */}
        <div className="h-14 flex items-center px-4 border-b border-gray-100">
          <span className="font-bold text-brand text-base">🍽️ RestaurantOS</span>
        </div>

        {/* Nav items */}
        <nav className="flex-1 py-3 space-y-0.5 px-2">
          {allowedNav.map(item => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === "/admin"}
              className={({ isActive }) => cn(
                "flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-colors",
                isActive
                  ? "bg-brand text-white font-medium shadow-sm"
                  : "text-gray-600 hover:bg-gray-100 hover:text-gray-900"
              )}
            >
              <span>{item.icon}</span>
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>

        {/* Footer */}
        <div className="p-3 border-t border-gray-100 space-y-1">
          <button
            onClick={() => navigate("/")}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-gray-600 hover:bg-gray-100 transition-colors"
          >
            <span>← </span><span>Back to POS</span>
          </button>
          {user && (
            <div className="px-3 py-2 bg-gray-50 rounded-lg">
              <p className="text-xs font-medium text-gray-700 truncate">{user.name}</p>
              <p className="text-[10px] text-gray-400">{user.email}</p>
              <span className="inline-block mt-1 text-[10px] px-1.5 py-0.5 bg-brand/10 text-brand rounded font-medium">
                {user.role}
              </span>
            </div>
          )}
        </div>
      </aside>

      {/* ── Main content ─────────────────────────────────────────── */}
      <main className="flex-1 min-w-0 overflow-y-auto">
        {children}
      </main>
    </div>
  );
});
