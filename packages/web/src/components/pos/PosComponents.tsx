import { useState } from "react";
import type { TableSummary, SessionDetail, MenuItem } from "@/types";
import { fmt, fmtTime } from "@/hooks/useMoney";
import { Button, Badge, Modal, Select, Spinner, EmptyState } from "@/components/ui";
import { useSession, useAddItem, useChangeQty, useGenerateBill, useClearTable, useSeatTable } from "@/hooks/useQueries";

// ── Table Cell ─────────────────────────────────────────────────────
export function TableCell({ table, isActive, onClick }: {
  table: TableSummary; isActive: boolean; onClick: () => void;
}) {
  const bg     = table.status === "occupied" ? "#EAF3DE" : table.status === "billed" ? "#FAEEDA" : "var(--color-background-primary)";
  const color  = table.status === "occupied" ? "#27500A" : table.status === "billed" ? "#633806" : "var(--color-text-secondary)";
  const border = isActive ? "2px solid #378ADD" : `0.5px solid ${table.status === "occupied" ? "#C0DD97" : table.status === "billed" ? "#FAC775" : "var(--color-border-tertiary)"}`;

  return (
    <div onClick={onClick} title={table.status !== "empty" ? fmt(table.grandTotalPaise) : "Empty"}
      style={{
        height: 38, display: "flex", alignItems: "center", justifyContent: "center",
        borderRadius: 8, border, background: bg, color, fontWeight: 500, fontSize: 12,
        cursor: "pointer", position: "relative", transition: "transform .08s", userSelect: "none",
      }}
      onMouseDown={e => (e.currentTarget.style.transform = "scale(.9)")}
      onMouseUp={e => (e.currentTarget.style.transform = "scale(1)")}
      onMouseLeave={e => (e.currentTarget.style.transform = "scale(1)")}
    >
      {table.label ?? table.number}
      {table.itemCount > 0 && (
        <span style={{ position: "absolute", top: 2, right: 3, fontSize: 9, opacity: .75 }}>
          {table.itemCount}
        </span>
      )}
    </div>
  );
}

// ── Table Panel (left sidebar) ─────────────────────────────────────
export function TablePanel({ tables, activeTable, onSelect, pinnedTables }: {
  tables: TableSummary[]; activeTable: number | null;
  onSelect: (n: number) => void; pinnedTables: Set<number>;
}) {
  const occupied = tables.filter(t => t.status !== "empty").length;
  const revenue  = tables.reduce((s, t) => s + t.grandTotalPaise, 0);

  return (
    <div style={{ width: 196, borderRight: "0.5px solid var(--color-border-tertiary)", display: "flex", flexDirection: "column" }}>
      <div style={{ padding: "6px 10px", fontSize: 11, fontWeight: 500, color: "var(--color-text-secondary)",
        background: "var(--color-background-secondary)", borderBottom: "0.5px solid var(--color-border-tertiary)",
        display: "flex", justifyContent: "space-between" }}>
        <span>Tables</span>
        <span style={{ color: "#27500A" }}>{occupied}/{tables.length}</span>
      </div>
      <div style={{ flex: 1, overflowY: "auto" }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 5, padding: 8 }}>
          {tables.map(t => (
            <TableCell key={t.id} table={t} isActive={activeTable === t.number} onClick={() => onSelect(t.number)} />
          ))}
        </div>
        <div style={{ padding: "4px 10px 8px", fontSize: 11, color: "var(--color-text-tertiary)", lineHeight: 1.7 }}>
          <div>Occupied: {tables.filter(t => t.status === "occupied").length}</div>
          <div>Billed: {tables.filter(t => t.status === "billed").length}</div>
          <div>Empty: {tables.filter(t => t.status === "empty").length}</div>
          <div style={{ marginTop: 4, fontWeight: 500, fontSize: 13, color: "var(--color-text-primary)" }}>{fmt(revenue)}</div>
        </div>
      </div>
    </div>
  );
}

// ── Order Column ───────────────────────────────────────────────────
export function OrderColumn({ tableNumber, sessionId, tables, onUnpin }: {
  tableNumber: number; sessionId: string; tables: TableSummary[]; onUnpin: (n: number) => void;
}) {
  const { data: session, isLoading } = useSession(sessionId);
  const addItem    = useAddItem(sessionId);
  const changeQty  = useChangeQty(sessionId);
  const genBill    = useGenerateBill();
  const clearTable = useClearTable();
  const [showBill, setShowBill] = useState(false);
  const [payMode, setPayMode]   = useState("cash");
  const [discount, setDiscount] = useState(0);

  const table = tables.find(t => t.number === tableNumber);
  const isActive = table?.sessionId === sessionId;

  if (isLoading) return (
    <div style={{ minWidth: 210, flex: 1, display: "flex", alignItems: "center", justifyContent: "center",
      borderRight: "0.5px solid var(--color-border-tertiary)" }}>
      <Spinner />
    </div>
  );

  const sub   = session?.subtotalPaise ?? 0;
  const gst   = session?.gstPaise ?? 0;
  const grand = session?.grandTotalPaise ?? 0;
  const headerBg = session?.status === "billed" ? "#FAEEDA" : isActive ? "#E6F1FB" : "var(--color-background-secondary)";

  return (
    <div style={{ minWidth: 210, flex: 1, display: "flex", flexDirection: "column",
      borderRight: "0.5px solid var(--color-border-tertiary)" }}>

      {/* Header */}
      <div style={{ padding: "7px 10px", fontSize: 12, fontWeight: 500, background: headerBg,
        borderBottom: "0.5px solid var(--color-border-tertiary)", display: "flex", alignItems: "center", gap: 6 }}>
        <span>T{tableNumber}</span>
        <Badge color={session?.status === "billed" ? "amber" : isActive ? "blue" : "gray"}>
          {session?.status === "billed" ? "Billed" : isActive ? "Active" : "Open"}
        </Badge>
        <span style={{ flex: 1 }} />
        <span style={{ fontSize: 11, color: "var(--color-text-tertiary)" }}>
          {session?.items.reduce((s, i) => s + i.qty, 0) ?? 0} items
        </span>
        <button onClick={() => onUnpin(tableNumber)} title="Close"
          style={{ background: "none", border: "none", cursor: "pointer", fontSize: 16,
            color: "var(--color-text-tertiary)", padding: "0 2px", lineHeight: 1 }}>×</button>
      </div>

      {/* Items */}
      <div style={{ flex: 1, overflowY: "auto", padding: "4px 8px" }}>
        {!session?.items.length
          ? <EmptyState title="No items yet" sub="Add from menu or command bar" />
          : session.items.map(item => (
            <div key={item.id} style={{ display: "flex", alignItems: "center", gap: 4, padding: "5px 2px",
              borderBottom: "0.5px solid var(--color-border-tertiary)", fontSize: 12 }}>
              <span style={{ fontSize: 10, color: "var(--color-text-tertiary)", width: 32 }}>{fmtTime(item.addedAt)}</span>
              <span style={{ flex: 1, lineHeight: 1.3 }}>{item.menuItemName}</span>
              <button onClick={() => changeQty.mutate({ itemId: item.id, delta: -1, version: item.version })}
                style={qbStyle}>−</button>
              <span style={{ width: 20, textAlign: "center", fontWeight: 500 }}>{item.qty}</span>
              <button onClick={() => changeQty.mutate({ itemId: item.id, delta: 1, version: item.version })}
                style={qbStyle}>+</button>
              <span style={{ fontSize: 11, color: "var(--color-text-secondary)", minWidth: 40, textAlign: "right" }}>
                {fmt(item.lineTotalPaise)}
              </span>
            </div>
          ))
        }
      </div>

      {/* Totals */}
      {(session?.items.length ?? 0) > 0 && (
        <div style={{ padding: "7px 10px", borderTop: "0.5px solid var(--color-border-tertiary)",
          background: "var(--color-background-secondary)", fontSize: 11 }}>
          <div style={{ display: "flex", justifyContent: "space-between", color: "var(--color-text-secondary)", padding: "1px 0" }}>
            <span>Subtotal</span><span>{fmt(sub)}</span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", color: "var(--color-text-secondary)", padding: "1px 0" }}>
            <span>GST</span><span>{fmt(gst)}</span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 500, fontSize: 13,
            paddingTop: 5, marginTop: 3, borderTop: "0.5px solid var(--color-border-tertiary)" }}>
            <span>Total</span><span>{fmt(grand)}</span>
          </div>
        </div>
      )}

      {/* Actions */}
      <div style={{ display: "flex", gap: 5, padding: "6px 8px", borderTop: "0.5px solid var(--color-border-tertiary)" }}>
        {session?.status === "open" && (
          <Button variant="warning" size="sm" style={{ flex: 1 }} onClick={() => setShowBill(true)}>Bill</Button>
        )}
        {(session?.status === "billed" || session?.status === "open") && (
          <Button variant="danger" size="sm" style={{ flex: 1 }}
            loading={clearTable.isPending}
            onClick={() => clearTable.mutate(sessionId)}>Clear</Button>
        )}
      </div>

      {/* Bill modal */}
      {showBill && session && (
        <Modal title={`Bill — Table ${tableNumber}`} onClose={() => setShowBill(false)} width="max-w-md">
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <Select label="Payment mode" value={payMode} onChange={e => setPayMode(e.target.value)}
              options={[{value:"cash",label:"Cash"},{value:"upi",label:"UPI"},{value:"card",label:"Card"},{value:"other",label:"Other"}]} />
            <div>
              <label style={{ fontSize: 12, fontWeight: 500, color: "var(--color-text-secondary)" }}>Discount (₹)</label>
              <input type="number" min={0} value={discount}
                onChange={e => setDiscount(Number(e.target.value) * 100)}
                style={{ marginTop: 4, padding: "8px 12px", fontSize: 13, borderRadius: 8, fontFamily: "inherit",
                  border: "0.5px solid var(--color-border-secondary)", width: "100%", boxSizing: "border-box",
                  background: "var(--color-background-primary)", color: "var(--color-text-primary)" }} />
            </div>
            <div style={{ background: "var(--color-background-secondary)", borderRadius: 8, padding: "10px 12px", fontSize: 12 }}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                <span>Subtotal</span><span>{fmt(sub)}</span>
              </div>
              {discount > 0 && (
                <div style={{ display: "flex", justifyContent: "space-between", color: "#27500A", marginBottom: 4 }}>
                  <span>Discount</span><span>−{fmt(discount)}</span>
                </div>
              )}
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                <span>GST (CGST+SGST)</span><span>{fmt(gst)}</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 600, fontSize: 15, borderTop: "0.5px solid var(--color-border-tertiary)", paddingTop: 6, marginTop: 6 }}>
                <span>Grand Total</span><span>{fmt(Math.max(0, grand - discount))}</span>
              </div>
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <Button variant="secondary" style={{ flex: 1 }} onClick={() => setShowBill(false)}>Cancel</Button>
              <Button variant="primary" style={{ flex: 1 }} loading={genBill.isPending}
                onClick={async () => {
                  await genBill.mutateAsync({ sessionId, paymentMode: payMode, version: session.version, discountPaise: discount });
                  setShowBill(false);
                }}>
                Generate Bill
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

// ── Orders Panel ───────────────────────────────────────────────────
export function OrdersPanel({ tables, pinnedTables, activeTable, onAddItem, onUnpin }: {
  tables: TableSummary[]; pinnedTables: Set<number>;
  activeTable: number | null;
  onAddItem: (menuItemId: number, tableNumber: number, qty: number) => void;
  onUnpin: (n: number) => void;
}) {
  const visible = [...new Set([...(activeTable ? [activeTable] : []), ...pinnedTables])]
    .filter(n => tables.find(t => t.number === n && t.status !== "empty" && t.sessionId));

  return (
    <div style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0 }}>
      <div style={{ padding: "6px 10px", fontSize: 11, fontWeight: 500, color: "var(--color-text-secondary)",
        background: "var(--color-background-secondary)", borderBottom: "0.5px solid var(--color-border-tertiary)",
        display: "flex", gap: 6, flexWrap: "wrap" }}>
        <span>Active Orders</span>
        {visible.map(n => {
          const t = tables.find(t => t.number === n);
          return (
            <span key={n} style={{
              display: "inline-flex", alignItems: "center", gap: 4, padding: "1px 8px", borderRadius: 6,
              background: "var(--color-background-info)", color: "var(--color-text-info)", fontSize: 11,
              border: activeTable === n ? "1.5px solid #378ADD" : "0.5px solid var(--color-border-info)", cursor: "pointer",
            }}>T{n}</span>
          );
        })}
      </div>
      <div style={{ flex: 1, display: "flex", overflowX: "auto", minHeight: 0 }}>
        {visible.length === 0
          ? <EmptyState title="No active orders" sub="Select a table or type in the command bar" />
          : visible.map(n => {
            const t = tables.find(t => t.number === n);
            if (!t?.sessionId) return null;
            return <OrderColumn key={n} tableNumber={n} sessionId={t.sessionId} tables={tables} onUnpin={onUnpin} />;
          })
        }
      </div>
    </div>
  );
}

// ── Quick Add Strip ────────────────────────────────────────────────
const QUICK_CATS: Record<string, string[]> = {
  "STARTERS": ["Paneer Tikka","Soya Chaap","Veg Soup","Tomato Soup","Spring Roll"],
  "MAINS & BREADS": ["Dal Makhani","Paneer Butter Masala","Naan","Butter Naan","Garlic Naan","Roti (2)","Dal Tadka"],
  "RICE & DRINKS": ["Veg Biryani","Jeera Rice","Sweet Lassi","Mango Lassi","Masala Chai"],
};

export function QuickAddStrip({ topFreq, allItems, activeTable, onAdd }: {
  topFreq: string[]; allItems: MenuItem[]; activeTable: number | null;
  onAdd: (menuItemId: number) => void;
}) {
  const itemMap = Object.fromEntries(allItems.map(i => [i.name, i]));
  const freq = topFreq.length ? topFreq : ["Naan","Dal Makhani","Paneer Tikka","Butter Naan","Sweet Lassi","Jeera Rice"];

  function QBtn({ name, isFreq }: { name: string; isFreq: boolean }) {
    const item = itemMap[name];
    if (!item) return null;
    return (
      <button onClick={() => onAdd(item.id)}
        style={{
          padding: "5px 10px", borderRadius: 8, fontFamily: "inherit", fontSize: 12, fontWeight: 500,
          border: `0.5px solid ${isFreq ? "#C0DD97" : "var(--color-border-secondary)"}`,
          background: isFreq ? "#EAF3DE" : "var(--color-background-primary)",
          color: isFreq ? "#27500A" : "var(--color-text-primary)",
          cursor: "pointer", whiteSpace: "nowrap", transition: "transform .08s",
        }}
        onMouseDown={e => (e.currentTarget.style.transform = "scale(.92)")}
        onMouseUp={e => (e.currentTarget.style.transform = "scale(1)")}
      >+{name}</button>
    );
  }

  return (
    <div style={{ flexShrink: 0, borderTop: "0.5px solid var(--color-border-tertiary)",
      background: "var(--color-background-secondary)" }}>
      {/* Freq row */}
      <div style={{ padding: "5px 10px 3px", fontSize: 10, color: "var(--color-text-tertiary)", fontWeight: 500 }}>FREQUENT</div>
      <div style={{ display: "flex", gap: 5, flexWrap: "wrap", padding: "2px 10px 6px" }}>
        {freq.map(n => <QBtn key={n} name={n} isFreq />)}
      </div>
      {/* Category rows */}
      <div style={{ display: "flex", borderTop: "0.5px solid var(--color-border-tertiary)" }}>
        {Object.entries(QUICK_CATS).map(([label, names], idx) => (
          <div key={label} style={{ flex: 1, borderRight: idx < 2 ? "0.5px solid var(--color-border-tertiary)" : "none" }}>
            <div style={{ padding: "5px 10px 2px", fontSize: 10, color: "var(--color-text-tertiary)", fontWeight: 500 }}>{label}</div>
            <div style={{ display: "flex", gap: 5, flexWrap: "wrap", padding: "2px 10px 6px" }}>
              {names.map(n => <QBtn key={n} name={n} isFreq={false} />)}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

const qbStyle: React.CSSProperties = {
  width: 20, height: 20, borderRadius: 6, border: "0.5px solid var(--color-border-secondary)",
  background: "var(--color-background-primary)", cursor: "pointer", fontSize: 13,
  display: "flex", alignItems: "center", justifyContent: "center", padding: 0,
  color: "var(--color-text-primary)", flexShrink: 0,
};
