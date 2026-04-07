// pages/pos/PosPage.tsx

import React, { useEffect, useRef, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { usePosStore } from "@/store/posStore";
import { useAuthStore } from "@/store/authStore";
import { useWebSocket } from "@/hooks/useWebSocket";
import { usePosKeyboard } from "@/hooks/useKeyboard";
import { authService } from "@/services/endpoints";
import { CommandBar } from "@/components/pos/CommandBar";
import { TablePanel } from "@/components/pos/TableGrid";
import { OrdersPanel } from "@/components/pos/OrdersPanel";
import { QuickAddStrip } from "@/components/pos/QuickAdd";
import { Spinner, Toast } from "@/components/ui";

export default function PosPage() {
  const navigate  = useNavigate();
  const cmdRef    = useRef<HTMLInputElement>(null);
  const [clock,   setClock]   = useState("");
  const [toast,   setToast]   = useState<{ msg: string; type: "success"|"error" } | null>(null);

  const { user, refreshToken, clearAuth } = useAuthStore();
  const {
    tables, allItems, freq,
    activeTableId, activeSessionId, pinnedTableNums,
    tablesLoading, menuLoading, error,
    loadTables, loadMenu,
    selectTable, addItem, setError,
  } = usePosStore();

  const activeTableNum = tables.find(t => t.id === activeTableId)?.number || null;

  // ── Boot ─────────────────────────────────────────────────────
  useEffect(() => {
    loadTables();
    loadMenu();
  }, [loadTables, loadMenu]);

  // ── Clock ────────────────────────────────────────────────────
  useEffect(() => {
    const tick = () =>
      setClock(new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }));
    tick();
    const id = setInterval(tick, 10_000);
    return () => clearInterval(id);
  }, []);

  // ── Poll tables every 10s (light poll, WS is primary) ────────
  useEffect(() => {
    const id = setInterval(loadTables, 10_000);
    return () => clearInterval(id);
  }, [loadTables]);

  // ── WebSocket ────────────────────────────────────────────────
  useWebSocket();

  // ── Keyboard shortcuts ───────────────────────────────────────
  usePosKeyboard(cmdRef);

  // ── Toast on error ───────────────────────────────────────────
  useEffect(() => {
    if (error) {
      setToast({ msg: error, type: "error" });
      setError(null);
    }
  }, [error, setError]);

  // ── Add item handler (passed to CommandBar + QuickAdd) ───────
  const handleAddItem = useCallback(async (menuItemId: number, tableId: number, qty = 1) => {
    try {
      await addItem(menuItemId, tableId, qty);
    } catch {
      // error already set in store
    }
  }, [addItem]);

  async function handleLogout() {
    if (refreshToken) await authService.logout(refreshToken).catch(() => {});
    clearAuth();
    navigate("/login", { replace: true });
  }

  if (tablesLoading && tables.length === 0) {
    return (
      <div className="h-screen flex flex-col items-center justify-center gap-3 bg-gray-50">
        <Spinner size={32} className="text-brand" />
        <p className="text-sm text-gray-500">Loading RestaurantOS…</p>
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col bg-white overflow-hidden select-none">

      {/* ── Top Nav — minimal, no distraction ──────────────────── */}
      <nav className="h-10 flex items-center px-3 gap-3 border-b border-gray-200 bg-white flex-shrink-0 z-10">
        <span className="font-bold text-brand text-sm">🍽️ RestaurantOS</span>

        {/* Status pills */}
        <div className="flex gap-1.5 ml-1">
          <span className="text-[10px] px-2 py-0.5 rounded-full bg-green-50 text-green-700 border border-green-200">
            {tables.filter(t => t.status === "occupied").length} active
          </span>
          <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
            {tables.filter(t => t.status === "billed").length} billed
          </span>
        </div>

        <span className="flex-1" />

        {user && (
          <span className="text-xs text-gray-500 hidden sm:block">
            <span className="font-medium text-gray-700">{user.name}</span>
            <span className="ml-1 px-1.5 py-0.5 text-[10px] rounded bg-gray-100 text-gray-500">{user.role}</span>
          </span>
        )}

        {/* Admin link — only OWNER/MANAGER, tucked away so it doesn't distract OPERATORs */}
        {(user?.role === "OWNER" || user?.role === "MANAGER") && (
          <button
            onClick={() => navigate("/admin")}
            className="text-xs px-2.5 py-1 rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-50 transition-colors"
          >
            Admin ↗
          </button>
        )}

        <button
          onClick={handleLogout}
          className="text-xs px-2.5 py-1 rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-50 transition-colors"
        >
          Logout
        </button>
      </nav>

      {/* ── Command bar ─────────────────────────────────────────── */}
      <CommandBar
        activeTable={activeTableNum}
        allItems={allItems}
        tables={tables}
        clock={clock}
        onAddItem={handleAddItem}
        inputRef={cmdRef}
      />

      {/* ── Main body ────────────────────────────────────────────── */}
      <div className="flex-1 flex min-h-0">
        <TablePanel
          tables={tables}
          activeNum={activeTableNum}
          pinnedNums={pinnedTableNums}
          onSelect={selectTable}
        />
        <OrdersPanel />
      </div>

      {/* ── Quick-add strip ──────────────────────────────────────── */}
      <QuickAddStrip
        allItems={allItems}
        freq={freq}
        activeTableId={activeTableId}
        onAdd={handleAddItem}
      />

      {/* ── Toast notifications ──────────────────────────────────── */}
      {toast && (
        <Toast msg={toast.msg} type={toast.type} onDone={() => setToast(null)} />
      )}
    </div>
  );
}
