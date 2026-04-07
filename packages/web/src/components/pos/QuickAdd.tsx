// components/pos/QuickAdd.tsx

import React, { memo, useMemo } from "react";
import type { MenuItem } from "@/types";
import { cn } from "@/lib/utils";
import { fmt } from "@/lib/money";

const QUICK_CATS: Record<string, string[]> = {
  "STARTERS":       ["Paneer Tikka","Soya Chaap","Veg Soup","Tomato Soup","Spring Roll","Aloo Tikki Chaat"],
  "MAINS & BREADS": ["Dal Makhani","Paneer Butter Masala","Naan","Butter Naan","Garlic Naan","Roti (2)","Dal Tadka","Chole Masala"],
  "RICE & DRINKS":  ["Veg Biryani","Jeera Rice","Sweet Lassi","Mango Lassi","Masala Chai","Steamed Rice"],
};

interface Props {
  allItems:    MenuItem[];
  freq:        Record<string, number>;
  activeTableId: number | null;
  onAdd:       (menuItemId: number, tableId: number) => void;
}

export const QuickAddStrip = memo(({ allItems, freq, activeTableId, onAdd }: Props) => {
  const itemMap = useMemo(
    () => Object.fromEntries(allItems.map(i => [i.name, i])),
    [allItems]
  );

  const topFreq = useMemo(
    () =>
      Object.entries(freq)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .map(([name]) => name)
        .filter(name => itemMap[name]),
    [freq, itemMap]
  );

  const defaultFreq = ["Naan", "Dal Makhani", "Paneer Tikka", "Butter Naan", "Sweet Lassi", "Jeera Rice", "Roti (2)", "Masala Chai"];
  const freqList    = topFreq.length >= 4 ? topFreq : defaultFreq.filter(n => itemMap[n]);

  function QBtn({ name, highlight }: { name: string; highlight?: boolean }) {
    const item = itemMap[name];
    if (!item) return null;
    return (
      <button
        onClick={() => activeTableId && onAdd(item.id, activeTableId)}
        disabled={!activeTableId || !item.available}
        title={`${item.name} — ${fmt(item.pricePaise)}`}
        className={cn(
          "flex-shrink-0 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-all active:scale-90",
          "disabled:opacity-40 disabled:cursor-not-allowed",
          highlight
            ? "bg-green-50 border-green-200 text-green-800 hover:bg-green-100"
            : "bg-white border-gray-200 text-gray-700 hover:border-brand/40 hover:bg-blue-50/50",
          !item.available && "line-through opacity-40"
        )}
      >
        +{name}
      </button>
    );
  }

  return (
    <div className="flex-shrink-0 border-t border-gray-200 bg-gray-50">
      {/* Freq row */}
      <div className="flex items-center gap-2 px-3 py-1.5 border-b border-gray-100">
        <span className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider flex-shrink-0">FREQUENT</span>
        <div className="flex flex-wrap gap-1.5">
          {freqList.map(n => <QBtn key={n} name={n} highlight />)}
        </div>
      </div>

      {/* Category rows */}
      <div className="flex divide-x divide-gray-200">
        {Object.entries(QUICK_CATS).map(([label, names]) => (
          <div key={label} className="flex-1 min-w-0 px-2 py-1.5">
            <div className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider mb-1">{label}</div>
            <div className="flex flex-wrap gap-1">
              {names.map(n => <QBtn key={n} name={n} />)}
            </div>
          </div>
        ))}
      </div>

      {!activeTableId && (
        <div className="text-center text-xs text-gray-400 py-1">
          Select a table to enable quick-add
        </div>
      )}
    </div>
  );
});
