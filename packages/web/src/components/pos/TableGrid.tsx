// components/pos/TableGrid.tsx

import React, { memo } from "react";
import type { TableSummary } from "@/types";
import { fmt } from "@/lib/money";
import { cn } from "@/lib/utils";

// ── Single table cell ──────────────────────────────────────────────
interface TableCellProps {
  table:    TableSummary;
  isActive: boolean;
  isPinned: boolean;
  onSelect: () => void;
}

export const TableCell = memo(({ table, isActive, isPinned, onSelect }: TableCellProps) => {
  const stateStyles = {
    empty:    "bg-white border-gray-200 text-gray-500 hover:border-brand/40 hover:bg-blue-50/30",
    occupied: "bg-green-50 border-green-300 text-green-800 hover:bg-green-100",
    billed:   "bg-amber-50 border-amber-300 text-amber-800 hover:bg-amber-100",
  };

  const dotColors = {
    empty:    "",
    occupied: "bg-green-500",
    billed:   "bg-amber-500",
  };

  return (
    <button
      onClick={onSelect}
      title={table.status !== "empty" ? `${table.label ?? `T${table.number}`} · ${fmt(table.grandTotalPaise)}` : `Table ${table.number}`}
      className={cn(
        "relative h-10 w-full flex items-center justify-center rounded-lg border-2 font-semibold text-xs",
        "transition-all duration-100 active:scale-90 select-none",
        stateStyles[table.status],
        isActive  && "ring-2 ring-brand ring-offset-1 border-brand",
        isPinned && !isActive && "border-brand/50",
      )}
    >
      <span>{table.label ?? table.number}</span>

      {/* item count badge */}
      {table.itemCount > 0 && (
        <span className="absolute top-0.5 right-0.5 text-[9px] font-bold leading-none opacity-70">
          {table.itemCount}
        </span>
      )}

      {/* status dot */}
      {table.status !== "empty" && (
        <span className={cn("absolute bottom-0.5 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full", dotColors[table.status])} />
      )}
    </button>
  );
});

// ── Table panel (left sidebar) ─────────────────────────────────────
interface TablePanelProps {
  tables:       TableSummary[];
  activeNum:    number | null;
  pinnedNums:   number[];
  onSelect:     (id: number) => void;
}

export const TablePanel = memo(({ tables, activeNum, pinnedNums, onSelect }: TablePanelProps) => {
  const occupied = tables.filter(t => t.status === "occupied").length;
  const billed   = tables.filter(t => t.status === "billed").length;
  const revenue  = tables.reduce((s, t) => s + t.grandTotalPaise, 0);

  // Group by section
  const sections: Record<string, TableSummary[]> = {};
  tables.filter(t => t.active !== false).forEach(t => {
    const sec = t.section ?? "Tables";
    if (!sections[sec]) sections[sec] = [];
    sections[sec].push(t);
  });

  return (
    <div className="w-48 flex-shrink-0 border-r border-gray-200 bg-white flex flex-col">
      {/* Stats header */}
      <div className="px-3 py-2 border-b border-gray-100 bg-gray-50">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-gray-600">Tables</span>
          <span className="text-xs font-bold text-green-700">{occupied + billed}/{tables.filter(t => t.active !== false).length}</span>
        </div>
        <div className="flex gap-2 mt-1 text-[10px] text-gray-400">
          <span className="text-green-600">{occupied} active</span>
          <span className="text-amber-600">{billed} billed</span>
        </div>
        <div className="mt-1 text-xs font-semibold text-gray-700">{fmt(revenue)}</div>
      </div>

      {/* Table grid */}
      <div className="flex-1 overflow-y-auto p-2 space-y-3">
        {Object.entries(sections).map(([section, sectionTables]) => (
          <div key={section}>
            {Object.keys(sections).length > 1 && (
              <div className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider mb-1.5 px-0.5">{section}</div>
            )}
            <div className="grid grid-cols-4 gap-1.5">
              {sectionTables.map(t => (
                <TableCell
                  key={t.id} table={t}
                  isActive={activeNum === t.number}
                  isPinned={pinnedNums.includes(t.number)}
                  onSelect={() => onSelect(t.id)}
                />
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Keyboard hint */}
      <div className="px-2 py-2 border-t border-gray-100 bg-gray-50 text-[10px] text-gray-400 leading-relaxed">
        1–9 → T1–9 · Shift+1–0 → T11–20 · Esc deselect
      </div>
    </div>
  );
});
