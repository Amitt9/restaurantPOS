// components/pos/CommandBar.tsx

import React, { useState, useRef, useCallback, memo, type KeyboardEvent } from "react";
import type { MenuItem, TableSummary } from "@/types";
import { fmt } from "@/lib/money";

const ALIASES: Record<string, string> = {
  pb: "Paneer Butter Masala", pbm: "Paneer Butter Masala", dm: "Dal Makhani",
  bn: "Butter Naan", gn: "Garlic Naan", vb: "Veg Biryani",
  sl: "Sweet Lassi", ml: "Mango Lassi", tea: "Masala Chai", chai: "Masala Chai",
  roti: "Roti (2)", rice: "Steamed Rice", tikka: "Paneer Tikka",
  soup: "Veg Soup", dal: "Dal Makhani", paneer: "Paneer Butter Masala",
};

function fuzzyScore(q: string, name: string): number {
  const n = name.toLowerCase();
  if (n === q) return 20;
  if (n.includes(q)) return 10 - n.indexOf(q) * 0.01;
  const words = n.split(/\s+/);
  for (const w of words) if (w.startsWith(q)) return 8;
  if (q.length >= 3) {
    const hits = [...q].filter(c => n.includes(c)).length;
    if (hits >= q.length * 0.7) return (hits / q.length) * 4;
  }
  return 0;
}

function parseInput(raw: string, activeTable: number | null): { tbl: number | null; itemQ: string; qty: number } {
  let rest = raw.trim(); let tbl = activeTable; let qty = 1;
  const tm = rest.match(/^t?(\d{1,2})\s+/i);
  if (tm && +tm[1] >= 1 && +tm[1] <= 99) { tbl = +tm[1]; rest = rest.slice(tm[0].length); }
  const trailing = rest.match(/\s+(\d+)$/);
  if (trailing) { qty = +trailing[1]; rest = rest.slice(0, -trailing[0].length); }
  const leading = rest.match(/^(\d+)\s+/);
  if (leading) { qty = +leading[1]; rest = rest.slice(leading[0].length); }
  return { tbl, itemQ: rest.trim().toLowerCase(), qty };
}

interface Suggestion { item: MenuItem; id: number; qty: number }

interface Props {
  activeTable: number | null;
  allItems: MenuItem[];
  tables: TableSummary[];
  clock: string;
  onAddItem: (menuItemId: number, tableId: number, qty: number) => void;
  inputRef: React.RefObject<HTMLInputElement>;
}

export const CommandBar = memo(({ activeTable, allItems, tables, clock, onAddItem, inputRef }: Props) => {
  const [value, setValue]  = useState("");
  const [sugs,  setSugs]   = useState<Suggestion[]>([]);
  const [idx,   setIdx]    = useState(-1);

  const getSugs = useCallback((raw: string): Suggestion[] => {
    if (!raw.trim()) return [];
    const { tbl, itemQ, qty } = parseInput(raw, activeTable);
    if (!itemQ) return [];
    const resolvedTbl = tbl ?? activeTable;
    if (!resolvedTbl) return [];
    const resolvedId = tables.find(t => t.number === resolvedTbl)?.id;
    if (!resolvedId) return [];
    const aliasName = ALIASES[itemQ];
    const scored = allItems
      .map(i => ({ i, score: fuzzyScore(itemQ, i.name) }))
      .filter(x => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 6);
    if (aliasName && !scored.find(x => x.i.name === aliasName)) {
      const found = allItems.find(i => i.name === aliasName);
      if (found) scored.unshift({ i: found, score: 99 });
    }
    return scored.map(x => ({ item: x.i, id: resolvedId, qty }));
  }, [activeTable, allItems, tables]);

  function onChange(v: string) {
    setValue(v);
    setSugs(getSugs(v));
    setIdx(-1);
  }

  function commit(sug: Suggestion) {
    onAddItem(sug.item.id, sug.id, sug.qty);
    setValue(""); setSugs([]); setIdx(-1);
    inputRef.current?.focus();
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") { e.preventDefault(); setIdx(i => Math.min(i + 1, sugs.length - 1)); return; }
    if (e.key === "ArrowUp")   { e.preventDefault(); setIdx(i => Math.max(i - 1, -1)); return; }
    if (e.key === "Tab" && sugs.length) { e.preventDefault(); commit(sugs[idx >= 0 ? idx : 0]); return; }
    if (e.key === "Enter") {
      if (idx >= 0 && sugs[idx]) { commit(sugs[idx]); return; }
      if (sugs.length === 1) { commit(sugs[0]); return; }
      const { tbl, itemQ, qty } = parseInput(value, activeTable);
      const resolvedTbl = tbl ?? activeTable;
      if (!resolvedTbl) return;
      const resolvedId = tables.find(t => t.number === resolvedTbl)?.id;
      if (!resolvedId) return;
      const alias = ALIASES[itemQ];
      const best =
        allItems.find(i => i.name.toLowerCase() === itemQ) ??
        (alias ? allItems.find(i => i.name === alias) : undefined) ??
        allItems.find(i => i.name.toLowerCase().includes(itemQ));
      if (best) { commit({ item: best, id: resolvedId, qty }); }
      return;
    }
    if (e.key === "Escape") { setSugs([]); setValue(""); inputRef.current?.blur(); }
  }

  return (
    <div className="flex items-center gap-2 px-3 py-2 bg-gray-50 border-b border-gray-200">
      <svg className="w-4 h-4 text-gray-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <circle cx="11" cy="11" r="7" strokeWidth="2"/><path d="m21 21-4.35-4.35" strokeWidth="2" strokeLinecap="round"/>
      </svg>

      <div className="flex-1 relative">
        <input
          ref={inputRef}
          data-cmd-bar
          value={value}
          onChange={e => onChange(e.target.value)}
          onKeyDown={onKeyDown}
          onBlur={() => setTimeout(() => setSugs([]), 160)}
          placeholder={activeTable ? `Add to T${activeTable}: type item name, "3 naan 2", or alias like "dm"` : 'Select table first, or type "T3 naan"'}
          autoComplete="off"
          className="w-full px-3 py-1.5 text-sm border-2 border-brand/30 focus:border-brand rounded-lg bg-white outline-none transition-colors placeholder:text-gray-400"
        />
        {sugs.length > 0 && (
          <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-gray-200 rounded-xl shadow-xl z-50 overflow-hidden">
            {sugs.map((s, i) => (
              <div
                key={s.item.id}
                onMouseDown={() => commit(s)}
                className={`flex items-center justify-between px-4 py-2.5 cursor-pointer text-sm transition-colors ${i === idx ? "bg-blue-50 text-blue-800" : "hover:bg-gray-50"}`}
              >
                <div className="flex items-center gap-2">
                  <span className={`w-4 h-4 rounded-full flex-shrink-0 ${s.item.isVeg !== false ? "bg-green-500" : "bg-red-500"}`} />
                  <span className="font-medium">{s.item.name}</span>
                  {s.item.isSpecial && <span className="text-xs bg-amber-50 text-amber-700 px-1.5 py-0.5 rounded-md border border-amber-200">Special</span>}
                </div>
                <span className="text-xs text-gray-400">{fmt(s.item.pricePaise)} → T{tables.find(t => t.id === s.id)?.number ?? s.id} ×{s.qty}</span>
              </div>
            ))}
            <div className="px-4 py-1.5 text-xs text-gray-400 bg-gray-50 border-t border-gray-100">
              ↑↓ navigate · Tab/Enter to add · Esc to close
            </div>
          </div>
        )}
      </div>

      <div className="hidden lg:flex items-center gap-1 text-xs text-gray-400">
        <kbd className="px-1.5 py-0.5 bg-gray-100 rounded text-gray-500 border border-gray-200">1-9</kbd>T1-9
        <kbd className="px-1.5 py-0.5 bg-gray-100 rounded text-gray-500 border border-gray-200">⇧1-0</kbd>T11-20
        <kbd className="px-1.5 py-0.5 bg-gray-100 rounded text-gray-500 border border-gray-200">/</kbd>focus
      </div>

      <span className="text-sm font-mono text-gray-500 min-w-[3rem] text-right">{clock}</span>
    </div>
  );
});
