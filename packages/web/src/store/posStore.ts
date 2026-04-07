// store/posStore.ts — single source of truth for the POS screen

import { create } from "zustand";
import type { TableSummary, SessionDetail, MenuItem, OrderItem } from "@/types";
import { tablesService, sessionsService, itemsService, menuService } from "@/services/endpoints";

interface PosStore {
  // ── Data ──────────────────────────────────────────────────────
  tables:       TableSummary[];
  sessions:     Record<string, SessionDetail>;  // sessionId → detail
  menu:         Record<string, MenuItem[]>;     // category → items
  allItems:     MenuItem[];                     // flat list

  // ── POS UI state ──────────────────────────────────────────────
  activeTableId:   number | null;
  activeSessionId: string | null;
  pinnedTableNums: number[];
  freq:            Record<string, number>;      // itemName → total qty ordered

  // ── Loading / error ───────────────────────────────────────────
  tablesLoading:  boolean;
  menuLoading:    boolean;
  sessionLoading: Record<string, boolean>;
  error:          string | null;

  // ── Actions ───────────────────────────────────────────────────
  loadTables:      () => Promise<void>;
  loadMenu:        () => Promise<void>;
  loadSession:     (sessionId: string) => Promise<void>;

  selectTable:     (id: number) => void;
  deselectTable:   () => void;
  pinTable:        (num: number) => void;
  unpinTable:      (num: number) => void;

  seatTable:       (tableId: number) => Promise<void>;
  clearTable:      (sessionId: string) => Promise<void>;
  generateBill:    (sessionId: string, paymentMode: string, version: number, discountPaise?: number) => Promise<void>;

  addItem:         (menuItemId: number, tableId: number, qty?: number) => Promise<void>;
  changeQty:       (sessionId: string, itemId: string, delta: number, version: number) => Promise<void>;

  // WS event handlers
  wsTableUpdated:  (payload: TableSummary) => void;
  wsItemChanged:   (sessionId: string, item: OrderItem) => void;
  wsSessionBilled: (sessionId: string, tableId: number) => void;
  wsTableCleared:  (tableId: number, tableNumber: number) => void;

  setError:        (msg: string | null) => void;
}

export const usePosStore = create<PosStore>()((set, get) => ({
  tables:       [],
  sessions:     {},
  menu:         {},
  allItems:     [],
  activeTableId:   null,
  activeSessionId: null,
  pinnedTableNums: [],
  freq:            {},
  tablesLoading:  false,
  menuLoading:    false,
  sessionLoading: {},
  error:          null,

  // ── Loaders ───────────────────────────────────────────────────
  loadTables: async () => {
    set({ tablesLoading: true });
    try {
      const tables = await tablesService.list();
      set({ tables, tablesLoading: false });
    } catch {
      set({ error: "Failed to load tables", tablesLoading: false });
    }
  },

  loadMenu: async () => {
    set({ menuLoading: true });
    try {
      const menu = await menuService.list();
      const allItems = Object.values(menu).flat();
      set({ menu, allItems, menuLoading: false });
    } catch {
      set({ error: "Failed to load menu", menuLoading: false });
    }
  },

  loadSession: async (sessionId: string) => {
    set(s => ({ sessionLoading: { ...s.sessionLoading, [sessionId]: true } }));
    try {
      const session = await sessionsService.get(sessionId);
      set(s => ({
        sessions: { ...s.sessions, [sessionId]: session },
        sessionLoading: { ...s.sessionLoading, [sessionId]: false },
      }));
    } catch {
      set(s => ({ sessionLoading: { ...s.sessionLoading, [sessionId]: false } }));
    }
  },

  // ── Table selection ───────────────────────────────────────────
  selectTable: (id: number) => {
    const t = get().tables.find(t => t.id === id);
    if (!t) return;

    set({ activeTableId: id, activeSessionId: t.sessionId || null });

    // If table is empty, create session
    if (t.status === "empty") {
      get().seatTable(id);
      const updated = get().tables.find(t => t.id === id);
      if (updated?.sessionId) {
        set({ activeSessionId: updated.sessionId });
      }
    }

    if (t.sessionId && !get().pinnedTableNums.includes(t.number)) {
      set(s => ({ pinnedTableNums: [...s.pinnedTableNums, t.number] }));
      // Lazy-load session if not cached
      if (!get().sessions[t.sessionId]) {
        get().loadSession(t.sessionId);
      }
    }
  },

  deselectTable: () => set({ activeTableId: null, activeSessionId: null }),

  pinTable: (num) => {
    if (!get().pinnedTableNums.includes(num)) {
      set(s => ({ pinnedTableNums: [...s.pinnedTableNums, num] }));
    }
  },

  unpinTable: (num) => {
    set(s => ({
      pinnedTableNums: s.pinnedTableNums.filter(n => n !== num),
      activeTableId: s.activeTableId === s.tables.find(t => t.number === num)?.id ? null : s.activeTableId,
    }));
  },

  // ── Session ops ───────────────────────────────────────────────
  seatTable: async (tableId) => {
    try {
      const session = await sessionsService.create(tableId);
      const t = get().tables.find(t => t.id === tableId);
      set(s => ({
        tables: s.tables.map(tbl =>
          tbl.id === tableId ? { ...tbl, status: "occupied", sessionId: session.id } : tbl
        ),
        sessions: { ...s.sessions, [session.id]: session },
        ...(t ? { pinnedTableNums: s.pinnedTableNums.includes(t.number) ? s.pinnedTableNums : [...s.pinnedTableNums, t.number] } : {}),
      }));
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Failed to seat table";
      set({ error: msg });
      throw e;
    }
  },

  clearTable: async (sessionId) => {
    try {
      await sessionsService.clear(sessionId);
      set(s => ({
        tables: s.tables.map(t =>
          t.sessionId === sessionId
            ? { ...t, status: "empty", sessionId: null, itemCount: 0, grandTotalPaise: 0, seatedAt: null }
            : t
        ),
        sessions: Object.fromEntries(Object.entries(s.sessions).filter(([k]) => k !== sessionId)),
        pinnedTableNums: s.pinnedTableNums.filter(n =>
          s.tables.find(t => t.sessionId === sessionId)?.number !== n
        ),
      }));
    } catch {
      set({ error: "Failed to clear table" });
    }
  },

  generateBill: async (sessionId, paymentMode, version, discountPaise = 0) => {
    try {
      await sessionsService.bill(sessionId, paymentMode, version, discountPaise);
      set(s => ({
        tables: s.tables.map(t =>
          t.sessionId === sessionId ? { ...t, status: "billed" } : t
        ),
        sessions: s.sessions[sessionId]
          ? { ...s.sessions, [sessionId]: { ...s.sessions[sessionId], status: "billed" } }
          : s.sessions,
      }));
    } catch (e: unknown) {
      const msg = (e as { response?: { data?: { error?: string } } })?.response?.data?.error ?? "Failed to generate bill";
      set({ error: msg });
      throw e;
    }
  },

  // ── Item ops (optimistic) ─────────────────────────────────────
  addItem: async (menuItemId, tableId, qty = 1) => {
    const { tables, sessions, allItems } = get();
    let table = tables.find(t => t.id === tableId);
    if (!table) return;

    // Auto-seat if no session
    if (!table.sessionId) {
      await get().seatTable(tableId);
      table = get().tables.find(t => t.id === tableId);
      if (!table?.sessionId) return;
    }

    const sessionId = table.sessionId!;
    const menuItem  = allItems.find(i => i.id === menuItemId);
    if (!menuItem) return;

    // ── Optimistic update ─────────────────────────────────────
    const prevSession = sessions[sessionId];
    const existing = prevSession?.items.find(i => i.menuItemId === menuItemId);
    const optId = `opt_${Date.now()}`;

    set(s => {
      const current = s.sessions[sessionId];
      if (!current) return {};
      const items = existing
        ? current.items.map(i =>
            i.menuItemId === menuItemId ? { ...i, qty: i.qty + qty } : i
          )
        : [
            ...current.items,
            {
              id: optId, sessionId, menuItemId,
              menuItemName: menuItem.name, qty,
              unitPricePaise: menuItem.pricePaise,
              lineTotalPaise: menuItem.pricePaise * qty,
              version: 0, addedAt: new Date().toISOString(),
            },
          ];
      const sub = items.reduce((a, i) => a + i.lineTotalPaise, 0);
      return {
        sessions: {
          ...s.sessions,
          [sessionId]: {
            ...current, items,
            subtotalPaise: sub,
            gstPaise: Math.round(sub * 0.05),
            grandTotalPaise: Math.round(sub * 1.05),
          },
        },
        tables: s.tables.map(t =>
          t.sessionId === sessionId
            ? { ...t, itemCount: items.reduce((a, i) => a + i.qty, 0), grandTotalPaise: Math.round(sub * 1.05) }
            : t
        ),
        freq: { ...s.freq, [menuItem.name]: (s.freq[menuItem.name] ?? 0) + qty },
      };
    });

    // ── Pin + select ───────────────────────────────────────────
    set(s => ({
      activeTableId: tableId,
      activeSessionId: sessionId,
      pinnedTableNums: s.pinnedTableNums.includes(table.number)
        ? s.pinnedTableNums : [...s.pinnedTableNums, table.number],
    }));

    // ── Real API call ─────────────────────────────────────────
    try {
      const result = await itemsService.add(sessionId, menuItemId, qty);
      set(s => {
        const c = s.sessions[sessionId];
        if (!c) return {};
        const items = c.items.map(i =>
          (i.id === optId || i.id === result.id) ? result : i
        );
        const sub = items.reduce((a, i) => a + i.lineTotalPaise, 0);
        return {
          sessions: {
            ...s.sessions,
            [sessionId]: {
              ...c, items,
              subtotalPaise: sub,
              gstPaise: Math.round(sub * 0.05),
              grandTotalPaise: Math.round(sub * 1.05),
            },
          },
        };
      });
    } catch {
      // Rollback
      set(s => ({
        sessions: prevSession
          ? { ...s.sessions, [sessionId]: prevSession }
          : s.sessions,
      }));
    }
  },

  changeQty: async (sessionId, itemId, delta, version) => {
    const prevSession = get().sessions[sessionId];

    // Optimistic
    set(s => {
      const c = s.sessions[sessionId];
      if (!c) return {};
      const items = c.items
        .map(i => i.id === itemId ? { ...i, qty: i.qty + delta } : i)
        .filter(i => i.qty > 0);
      const sub = items.reduce((a, i) => a + i.lineTotalPaise, 0);
      return {
        sessions: {
          ...s.sessions,
          [sessionId]: {
            ...c, items,
            subtotalPaise: sub,
            gstPaise: Math.round(sub * 0.05),
            grandTotalPaise: Math.round(sub * 1.05),
          },
        },
        tables: s.tables.map(t =>
          t.sessionId === sessionId
            ? { ...t, itemCount: items.reduce((a, i) => a + i.qty, 0), grandTotalPaise: Math.round(sub * 1.05) }
            : t
        ),
      };
    });

    try {
      const result = await itemsService.changeQty(sessionId, itemId, delta, version);
      if (result) {
        // Server returned updated item — patch version
        set(s => {
          const c = s.sessions[sessionId];
          if (!c) return {};
          return {
            sessions: {
              ...s.sessions,
              [sessionId]: {
                ...c,
                items: c.items.map(i => i.id === itemId ? (result as OrderItem) : i),
              },
            },
          };
        });
      }
    } catch (e: unknown) {
      // 409 → refetch
      set(s => ({ sessions: prevSession ? { ...s.sessions, [sessionId]: prevSession } : s.sessions }));
      const status = (e as { response?: { status?: number } })?.response?.status;
      if (status === 409) {
        get().loadSession(sessionId);
      }
    }
  },

  // ── WebSocket handlers ────────────────────────────────────────
  wsTableUpdated: (payload) => {
    set(s => ({
      tables: s.tables.some(t => t.id === payload.id)
        ? s.tables.map(t => t.id === payload.id ? { ...t, ...payload } : t)
        : [...s.tables, payload],
    }));
  },

  wsItemChanged: (sessionId, item) => {
    set(s => {
      const c = s.sessions[sessionId];
      if (!c) return {};
      const exists = c.items.some(i => i.id === item.id);
      const items  = exists
        ? c.items.map(i => i.id === item.id ? item : i)
        : [...c.items.filter(i => !i.id.startsWith("opt_") || i.menuItemId !== item.menuItemId), item];
      const sub = items.reduce((a, i) => a + i.lineTotalPaise, 0);
      return {
        sessions: {
          ...s.sessions,
          [sessionId]: {
            ...c, items,
            subtotalPaise: sub, gstPaise: Math.round(sub * 0.05),
            grandTotalPaise: Math.round(sub * 1.05),
          },
        },
      };
    });
  },

  wsSessionBilled: (sessionId, tableId) => {
    set(s => ({
      tables: s.tables.map(t => t.id === tableId ? { ...t, status: "billed" } : t),
      sessions: s.sessions[sessionId]
        ? { ...s.sessions, [sessionId]: { ...s.sessions[sessionId], status: "billed" } }
        : s.sessions,
    }));
  },

  wsTableCleared: (tableId, tableNumber) => {
    set(s => {
      const table = s.tables.find(t => t.id === tableId);
      const newSessions = table?.sessionId
        ? Object.fromEntries(Object.entries(s.sessions).filter(([k]) => k !== table.sessionId))
        : s.sessions;
      return {
        tables: s.tables.map(t =>
          t.id === tableId
            ? { ...t, status: "empty", sessionId: null, itemCount: 0, grandTotalPaise: 0, seatedAt: null }
            : t
        ),
        sessions: newSessions,
        pinnedTableNums: s.pinnedTableNums.filter(n => n !== tableNumber),
        activeTableId: s.activeTableId === tableId ? null : s.activeTableId,
        activeSessionId: s.activeSessionId === table?.sessionId ? null : s.activeSessionId,
      };
    });
  },

  setError: (error) => set({ error }),
}));
