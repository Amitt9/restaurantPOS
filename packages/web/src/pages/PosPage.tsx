import { useState, useEffect, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { useTables, useMenu, useSeatTable, QK } from "@/hooks/useQueries";
import { useWebSocket } from "@/hooks/useWebSocket";
import { useAuthStore } from "@/store/authStore";
import { authApi, itemsApi } from "@/api";
import { CommandBar } from "@/components/pos/CommandBar";
import { TablePanel, OrdersPanel, QuickAddStrip } from "@/components/pos/PosComponents";
import { Spinner } from "@/components/ui";
import type { MenuItem, SessionDetail } from "@/types";

export default function PosPage() {
  const { data: tables = [], isLoading } = useTables();
  const { data: menuData = {} }          = useMenu();
  const { user, refreshToken, clearAuth } = useAuthStore();
  const navigate  = useNavigate();
  const qc        = useQueryClient();
  const seatTable = useSeatTable();

  const [activeTable,  setActiveTable]  = useState<number | null>(null);
  const [pinnedTables, setPinnedTables] = useState<Set<number>>(new Set());
  const [freq,         setFreq]         = useState<Record<string, number>>({});
  const [clock,        setClock]        = useState("");

  const inputRef = useRef<HTMLInputElement>(null);

  const allItems: MenuItem[] = Object.values(menuData).flat();
  useWebSocket();

  useEffect(() => {
    const tick = () => setClock(new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }));
    tick();
    const id = setInterval(tick, 10_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const n = parseInt(e.key, 10);
      if (!isNaN(n) && !e.shiftKey) { if (n === 0) selectTable(10); else selectTable(n); return; }
      if (e.shiftKey && !isNaN(n)) { selectTable(n === 0 ? 20 : 10 + n); return; }
      if (e.key === "Escape") { setActiveTable(null); return; }
      if (e.key === "/" || e.key === "f") { e.preventDefault(); document.querySelector<HTMLInputElement>("[data-cmd-bar]")?.focus(); }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  });

  function selectTable(n: number) {
    if (n < 1) return;
    setActiveTable(n);
    const t = tables.find(t => t.number === n);
    if (t && t.status !== "empty") setPinnedTables(prev => new Set([...prev, n]));
  }

  const addItemToTable = useCallback(async (menuItemId: number, tableNumber: number, qty = 1) => {
    let t = tables.find(t => t.number === tableNumber);
    if (!t) return;

    if (t.status === "empty") {
      const session = await seatTable.mutateAsync({ tableId: t.id });
      qc.setQueryData(QK.tables, (old: typeof tables) =>
        old?.map(row => row.number === tableNumber ? { ...row, status: "occupied" as const, sessionId: session.id } : row)
      );
      t = { ...t, status: "occupied", sessionId: session.id };
    }
    if (!t.sessionId) return;

    const sessionId = t.sessionId;
    const menuItem  = allItems.find(i => i.id === menuItemId);

    // Optimistic update
    qc.setQueryData<SessionDetail>(QK.session(sessionId), old => {
      if (!old) return old;
      const existing = old.items.find(i => i.menuItemId === menuItemId);
      const items = existing
        ? old.items.map(i => i.menuItemId === menuItemId ? { ...i, qty: i.qty + qty } : i)
        : [...old.items, {
            id: `opt-${Date.now()}`, sessionId, menuItemId,
            menuItemName: menuItem?.name ?? "...", qty,
            unitPricePaise: menuItem?.pricePaise ?? 0,
            lineTotalPaise: (menuItem?.pricePaise ?? 0) * qty,
            version: 0, addedAt: new Date().toISOString(),
          }];
      return { ...old, items };
    });

    setPinnedTables(prev => new Set([...prev, tableNumber]));
    setActiveTable(tableNumber);
    if (menuItem) setFreq(prev => ({ ...prev, [menuItem.name]: (prev[menuItem.name] ?? 0) + qty }));

    try {
      const result = await itemsApi.add(sessionId, menuItemId, qty);
      qc.setQueryData<SessionDetail>(QK.session(sessionId), old => {
        if (!old) return old;
        const items = old.items.map(i =>
          (i.id.startsWith("opt-") && i.menuItemId === menuItemId) || i.id === result.id ? result : i
        );
        return { ...old, items };
      });
      qc.invalidateQueries({ queryKey: QK.tables });
    } catch {
      qc.invalidateQueries({ queryKey: QK.session(sessionId) });
    }
  }, [tables, seatTable, qc, allItems]);

  const topFreq = Object.entries(freq).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([n]) => n);

  async function handleLogout() {
    if (refreshToken) await authApi.logout(refreshToken).catch(() => {});
    clearAuth(); navigate("/login", { replace: true });
  }

  if (isLoading) return (
    <div style={{ height: "100vh", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <Spinner size={32} />
    </div>
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100vh", fontFamily: "var(--font-sans)", fontSize: 13 }}>
      {/* Nav */}
      <div style={{ height: 40, display: "flex", alignItems: "center", padding: "0 14px",
        borderBottom: "0.5px solid var(--color-border-tertiary)", background: "var(--color-background-secondary)",
        gap: 10, flexShrink: 0 }}>
        <span style={{ fontWeight: 600, fontSize: 14, color: "#1A56A0" }}>🍽️ RestaurantOS</span>
        <span style={{ flex: 1 }} />
        {user && <span style={{ fontSize: 12, color: "var(--color-text-secondary)" }}>{user.name} · <b style={{ color: "#27500A" }}>{user.role}</b></span>}
        {(user?.role === "OWNER" || user?.role === "MANAGER") && (
          <><NavBtn onClick={() => navigate("/reports")}>Reports</NavBtn><NavBtn onClick={() => navigate("/admin")}>Admin</NavBtn></>
        )}
        <NavBtn onClick={handleLogout}>Logout</NavBtn>
      </div>
      {/* Command bar */}
      <CommandBar activeTable={activeTable} allItems={allItems} tables={tables} clock={clock} onAddItem={addItemToTable} inputRef={inputRef} />
      {/* Body */}
      <div style={{ flex: 1, display: "flex", minHeight: 0, borderBottom: "0.5px solid var(--color-border-tertiary)" }}>
        <TablePanel tables={tables} activeTable={activeTable} onSelect={selectTable} pinnedTables={pinnedTables} />
        <OrdersPanel
          tables={tables} activeTable={activeTable} pinnedTables={pinnedTables}
          onAddItem={addItemToTable}
          onUnpin={n => { setPinnedTables(prev => { const s = new Set(prev); s.delete(n); return s; }); if (activeTable === n) setActiveTable(null); }}
        />
      </div>
      {/* Quick-add */}
      <QuickAddStrip topFreq={topFreq} allItems={allItems} activeTable={activeTable}
        onAdd={menuItemId => { if (activeTable) addItemToTable(menuItemId, activeTable, 1); }} />
    </div>
  );
}

function NavBtn({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} style={{ fontSize: 12, padding: "3px 10px", borderRadius: 6,
      border: "0.5px solid var(--color-border-secondary)", background: "none",
      cursor: "pointer", color: "var(--color-text-secondary)", fontFamily: "inherit" }}>
      {children}
    </button>
  );
}
