// components/pos/OrdersPanel.tsx

import React, { memo } from "react";
import { usePosStore } from "@/store/posStore";
import { OrderColumn } from "./OrderColumn";
import { EmptyState } from "@/components/ui";
import { cn } from "@/lib/utils";

export const OrdersPanel = memo(() => {
  const { tables, activeTableId, pinnedTableNums, selectTable, unpinTable } = usePosStore();

  const activeTableNum = tables.find(t => t.id === activeTableId)?.number || null;

  // Tables to show: active first, then rest of pinned, all deduplicated, only non-empty
  const visible = [...new Set([
    ...(activeTableNum ? [activeTableNum] : []),
    ...pinnedTableNums,
  ])].filter(n => {
    const t = tables.find(t => t.number === n);
    return t && t.status !== "empty" && t.sessionId;
  });

  return (
    <div className="flex-1 flex flex-col min-w-0 bg-white">
      {/* Header with pinned chips */}
      <div className="flex items-center gap-1.5 px-3 py-2 border-b border-gray-200 bg-gray-50 flex-wrap">
        <span className="text-xs font-semibold text-gray-500 flex-shrink-0">Active Orders</span>
        {visible.map(n => {
          const t = tables.find(t => t.number === n);
          return (
            <button
              key={n}
              onClick={() => { const t = tables.find(t => t.number === n); if (t) selectTable(t.id); }}
              className={cn(
                "inline-flex items-center gap-1 px-2 py-0.5 text-xs rounded-full border transition-colors",
                activeTableNum === n
                  ? "bg-brand text-white border-brand"
                  : t?.status === "billed"
                    ? "bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100"
                    : "bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100"
              )}
            >
              T{n}
            </button>
          );
        })}
      </div>

      {/* Order columns */}
      <div className="flex-1 flex overflow-x-auto min-h-0">
        {visible.length === 0 ? (
          <div className="flex-1 flex items-center justify-center">
            <EmptyState
              icon="👈"
              title="No active orders"
              sub="Select a table from the left, or type in the command bar above"
            />
          </div>
        ) : (
          visible.map(n => (
            <OrderColumn
              key={n}
              tableNumber={n}
              tables={tables}
              onUnpin={unpinTable}
            />
          ))
        )}
      </div>
    </div>
  );
});
