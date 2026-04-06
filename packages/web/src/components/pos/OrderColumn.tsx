// components/pos/OrderColumn.tsx

import React, { useState, memo } from "react";
import { usePosStore } from "@/store/posStore";
import { Button, Badge, Modal, Select, Spinner, EmptyState } from "@/components/ui";
import { fmt, fmtTime } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { TableSummary } from "@/types";

interface Props {
  tableNumber: number;
  tables:      TableSummary[];
  onUnpin:     (n: number) => void;
}

export const OrderColumn = memo(({ tableNumber, tables, onUnpin }: Props) => {
  const { sessions, sessionLoading, generateBill, clearTable, changeQty } = usePosStore();
  const [showBill,  setShowBill]  = useState(false);
  const [payMode,   setPayMode]   = useState("cash");
  const [discount,  setDiscount]  = useState(0);
  const [billLoading, setBillLoading] = useState(false);

  const table   = tables.find(t => t.number === tableNumber);
  const session = table?.sessionId ? sessions[table.sessionId] : null;
  const loading = table?.sessionId ? sessionLoading[table.sessionId] : false;

  const isActive = true; // column only exists when pinned or active

  const statusColor: Record<string, string> = {
    occupied: "bg-blue-50 border-blue-200",
    billed:   "bg-amber-50 border-amber-200",
    empty:    "bg-gray-50 border-gray-100",
  };

  if (loading && !session) {
    return (
      <div className="min-w-[220px] flex-1 flex items-center justify-center border-r border-gray-200">
        <Spinner size={24} className="text-gray-400" />
      </div>
    );
  }

  const items = session?.items ?? [];
  const sub   = session?.subtotalPaise ?? 0;
  const gst   = session?.gstPaise ?? 0;
  const grand = session?.grandTotalPaise ?? 0;
  const discountedGrand = Math.max(0, grand - discount * 100);

  async function handleBill() {
    if (!session) return;
    setBillLoading(true);
    try {
      await generateBill(session.id, payMode, session.version, discount * 100);
      setShowBill(false);
    } finally {
      setBillLoading(false);
    }
  }

  return (
    <div className="min-w-[220px] flex-1 flex flex-col border-r border-gray-200 last:border-r-0 bg-white">
      {/* Column header */}
      <div className={cn("flex items-center gap-2 px-3 py-2 border-b border-gray-100 text-sm", statusColor[table?.status ?? "empty"])}>
        <span className="font-bold text-gray-800">T{tableNumber}</span>
        {table?.label && <span className="text-xs text-gray-500">{table.label}</span>}
        <Badge color={table?.status === "billed" ? "amber" : table?.status === "occupied" ? "blue" : "gray"} className="text-[10px]">
          {table?.status === "billed" ? "Billed" : table?.status === "occupied" ? "Open" : "Empty"}
        </Badge>
        <span className="flex-1" />
        <span className="text-xs text-gray-400">{items.reduce((s, i) => s + i.qty, 0)} items</span>
        <button onClick={() => onUnpin(tableNumber)}
          className="w-5 h-5 flex items-center justify-center text-gray-400 hover:text-gray-600 hover:bg-gray-200 rounded text-base leading-none">×</button>
      </div>

      {/* Items list */}
      <div className="flex-1 overflow-y-auto">
        {items.length === 0 ? (
          <EmptyState icon="🍽️" title="No items yet" sub="Add from menu below" />
        ) : (
          <div className="divide-y divide-gray-50">
            {items.map(item => (
              <div key={item.id} className={cn(
                "flex items-center gap-1.5 px-3 py-2 text-xs group",
                item.id.startsWith("opt_") && "opacity-60 animate-pulse2"
              )}>
                <span className="text-gray-400 w-9 flex-shrink-0 font-mono">{fmtTime(item.addedAt)}</span>
                <span className="flex-1 font-medium text-gray-800 leading-tight min-w-0 truncate">{item.menuItemName}</span>
                {item.note && <span className="text-gray-400 text-[10px] truncate max-w-[60px]" title={item.note}>{item.note}</span>}
                <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                  <QtyBtn onClick={() => session && changeQty(session.id, item.id, -1, item.version)}>−</QtyBtn>
                  <span className="w-5 text-center font-semibold text-gray-800">{item.qty}</span>
                  <QtyBtn onClick={() => session && changeQty(session.id, item.id, +1, item.version)}>+</QtyBtn>
                </div>
                {/* Always show qty when not hovered */}
                <span className={cn("w-5 text-center font-semibold text-gray-800 group-hover:hidden")}>{item.qty}</span>
                <span className="font-medium text-gray-700 min-w-[44px] text-right">{fmt(item.lineTotalPaise)}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Totals */}
      {items.length > 0 && (
        <div className="px-3 py-2 border-t border-gray-100 bg-gray-50 space-y-0.5 text-xs">
          <div className="flex justify-between text-gray-500"><span>Subtotal</span><span>{fmt(sub)}</span></div>
          <div className="flex justify-between text-gray-500"><span>GST</span><span>{fmt(gst)}</span></div>
          <div className="flex justify-between font-bold text-gray-900 text-sm pt-1 border-t border-gray-200">
            <span>Total</span><span>{fmt(grand)}</span>
          </div>
        </div>
      )}

      {/* Action buttons */}
      <div className="flex gap-1.5 p-2 border-t border-gray-100">
        {table?.status === "occupied" && (
          <Button variant="warning" size="sm" className="flex-1" onClick={() => setShowBill(true)}>
            Generate Bill
          </Button>
        )}
        {(session?.status === "billed" || table?.status === "billed") && (
          <Button variant="danger" size="sm" className="flex-1"
            onClick={() => table?.sessionId && clearTable(table.sessionId)}>
            Clear
          </Button>
        )}
      </div>

      {/* Bill modal */}
      {showBill && session && (
        <Modal title={`Bill — Table ${tableNumber}`} onClose={() => setShowBill(false)}>
          <div className="space-y-4">
            <Select
              label="Payment Mode"
              value={payMode}
              onChange={e => setPayMode(e.target.value)}
              options={[
                { value: "cash",  label: "💵 Cash" },
                { value: "upi",   label: "📱 UPI" },
                { value: "card",  label: "💳 Card" },
                { value: "other", label: "Other" },
              ]}
            />

            <div>
              <label className="text-xs font-medium text-gray-600">Discount (₹)</label>
              <input
                type="number" min={0} value={discount}
                onChange={e => setDiscount(Math.max(0, +e.target.value))}
                className="mt-1 w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:border-brand outline-none"
              />
            </div>

            <div className="bg-gray-50 rounded-xl p-4 space-y-2 text-sm">
              {items.map(i => (
                <div key={i.id} className="flex justify-between text-gray-600">
                  <span>{i.menuItemName} ×{i.qty}</span>
                  <span>{fmt(i.lineTotalPaise)}</span>
                </div>
              ))}
              <div className="border-t border-gray-200 pt-2 space-y-1">
                <div className="flex justify-between text-gray-500 text-xs"><span>Subtotal</span><span>{fmt(sub)}</span></div>
                {discount > 0 && <div className="flex justify-between text-green-700 text-xs"><span>Discount</span><span>−{fmt(discount * 100)}</span></div>}
                <div className="flex justify-between text-gray-500 text-xs"><span>GST (CGST + SGST)</span><span>{fmt(gst)}</span></div>
                <div className="flex justify-between font-bold text-gray-900 text-base pt-1 border-t border-gray-200">
                  <span>Grand Total</span><span>{fmt(discountedGrand)}</span>
                </div>
              </div>
            </div>

            <div className="flex gap-3">
              <Button variant="outline" className="flex-1" onClick={() => setShowBill(false)}>Cancel</Button>
              <Button variant="primary" className="flex-1" loading={billLoading} onClick={handleBill}>
                Confirm & Bill
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
});

// ── Qty button ─────────────────────────────────────────────────────
function QtyBtn({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={e => { e.stopPropagation(); onClick(); }}
      className="w-5 h-5 flex items-center justify-center bg-white border border-gray-200 rounded text-sm font-bold text-gray-600 hover:border-brand hover:text-brand transition-colors active:scale-90">
      {children}
    </button>
  );
}
