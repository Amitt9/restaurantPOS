// pages/admin/ReportsPage.tsx

import React, { useEffect, useState, useCallback } from "react";
import { reportsService } from "@/services/endpoints";
import { StatCard, Button, Spinner, EmptyState } from "@/components/ui";
import { fmt, today, thisMonth, monthRange } from "@/lib/money";
import type { DailyReport, RangeReport, ItemReport } from "@/types";

type View = "daily" | "monthly" | "yearly";

export default function ReportsPage() {
  const [view,    setView]    = useState<View>("daily");
  const [date,    setDate]    = useState(today());
  const [month,   setMonth]   = useState(thisMonth());
  const [year,    setYear]    = useState(String(new Date().getFullYear()));
  const [loading, setLoading] = useState(false);

  const [dailyData,   setDailyData]   = useState<DailyReport | null>(null);
  const [rangeData,   setRangeData]   = useState<RangeReport | null>(null);
  const [yearlyData,  setYearlyData]  = useState<(RangeReport & { monthly?: { month: string; bills: number; revenuePaise: number; covers: number }[] }) | null>(null);
  const [itemsData,   setItemsData]   = useState<ItemReport[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      if (view === "daily") {
        const [d, items] = await Promise.all([
          reportsService.daily(date),
          reportsService.items(date, date),
        ]);
        setDailyData(d); setItemsData(items);
      } else if (view === "monthly") {
        const { from, to } = monthRange(month);
        const [r, items] = await Promise.all([
          reportsService.monthly(month),
          reportsService.items(from, to),
        ]);
        setRangeData(r); setItemsData(items);
      } else {
        const [r, items] = await Promise.all([
          reportsService.yearly(year),
          reportsService.items(`${year}-01-01`, `${year}-12-31`),
        ]);
        setYearlyData(r); setItemsData(items);
      }
    } catch { } finally { setLoading(false); }
  }, [view, date, month, year]);

  useEffect(() => { load(); }, [load]);

  return (
    <div className="p-6 max-w-6xl">
      {/* Header */}
      <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
        <h1 className="text-xl font-bold text-gray-900">Reports & Analytics</h1>
        <div className="flex items-center gap-2 flex-wrap">
          {/* View tabs */}
          {(["daily","monthly","yearly"] as View[]).map(v => (
            <button key={v} onClick={() => setView(v)}
              className={`px-4 py-1.5 text-sm rounded-lg border transition-colors capitalize font-medium ${
                view === v ? "bg-brand text-white border-brand" : "bg-white text-gray-600 border-gray-200 hover:border-brand/50"
              }`}>{v}</button>
          ))}

          {/* Date pickers */}
          {view === "daily"   && <input type="date" value={date}  onChange={e => setDate(e.target.value)}  className="px-3 py-1.5 text-sm border border-gray-200 rounded-lg outline-none focus:border-brand" />}
          {view === "monthly" && <input type="month" value={month} onChange={e => setMonth(e.target.value)} className="px-3 py-1.5 text-sm border border-gray-200 rounded-lg outline-none focus:border-brand" />}
          {view === "yearly"  && (
            <select value={year} onChange={e => setYear(e.target.value)} className="px-3 py-1.5 text-sm border border-gray-200 rounded-lg outline-none focus:border-brand">
              {[0,1,2].map(i => { const y = String(new Date().getFullYear() - i); return <option key={y} value={y}>{y}</option>; })}
            </select>
          )}
          <Button size="sm" variant="outline" onClick={load} loading={loading}>↻</Button>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center h-48"><Spinner size={28} className="text-brand" /></div>
      ) : (
        <>
          {view === "daily"   && dailyData  && <DailyView  data={dailyData}  items={itemsData} />}
          {view === "monthly" && rangeData  && <RangeView  data={rangeData}  items={itemsData} label="Monthly" />}
          {view === "yearly"  && yearlyData && <YearlyView data={yearlyData} items={itemsData} />}
          {((view === "daily" && (!dailyData || dailyData.totalBills === 0)) ||
            (view === "monthly" && (!rangeData || rangeData.totalBills === 0)) ||
            (view === "yearly"  && (!yearlyData || yearlyData.totalBills === 0))) && (
            <EmptyState icon="📊" title="No sales data for this period" sub="Try selecting a different date range" />
          )}
        </>
      )}
    </div>
  );
}

// ── Daily view ─────────────────────────────────────────────────────
function DailyView({ data, items }: { data: DailyReport; items: ItemReport[] }) {
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard color="green" label="Revenue"   value={fmt(data.grandTotalPaise)} sub={`Subtotal ${fmt(data.subtotalPaise)}`} />
        <StatCard color="blue"  label="Bills"     value={String(data.totalBills)}   sub={`${data.totalCovers} covers`} />
        <StatCard color="amber" label="Avg Bill"  value={fmt(data.avgBillPaise)} />
        <StatCard              label="GST"        value={fmt(data.gstPaise)} />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <ChartCard title="Revenue by hour" data={data.byHour.map(h => ({ label: `${h.hour}h`, value: h.revenuePaise }))} />
        <PaymentCard data={data.byPaymentMode} />
      </div>
      {items.length > 0 && <ItemsCard items={items} />}
    </div>
  );
}

// ── Monthly / Range view ───────────────────────────────────────────
function RangeView({ data, items, label }: { data: RangeReport; items: ItemReport[]; label: string }) {
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard color="green" label={`${label} Revenue`} value={fmt(data.grandTotalPaise)} sub={`GST: ${fmt(data.gstPaise)}`} />
        <StatCard color="blue"  label="Bills"              value={String(data.totalBills)}   sub={`${data.totalCovers} covers`} />
        <StatCard color="amber" label="Avg Bill"           value={fmt(data.avgBillPaise)} />
        <StatCard              label="Daily Avg"           value={fmt(Math.round(data.grandTotalPaise / Math.max(data.daily?.length ?? 1, 1)))} />
      </div>
      {(data.daily?.length ?? 0) > 0 && (
        <ChartCard title="Daily revenue" data={(data.daily ?? []).map(d => ({ label: d.date.slice(5), value: d.revenuePaise }))} />
      )}
      {items.length > 0 && <ItemsCard items={items} />}
    </div>
  );
}

// ── Yearly view ────────────────────────────────────────────────────
function YearlyView({ data, items }: { data: RangeReport & { monthly?: { month: string; bills: number; revenuePaise: number }[] }; items: ItemReport[] }) {
  const monthly = data.monthly ?? [];
  const best = monthly.length ? monthly.reduce((b, m) => m.revenuePaise > b.revenuePaise ? m : b, monthly[0]) : null;
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard color="green" label="Annual Revenue" value={fmt(data.grandTotalPaise)} sub={`GST: ${fmt(data.gstPaise)}`} />
        <StatCard color="blue"  label="Total Bills"    value={String(data.totalBills)}  sub={`${data.totalCovers} covers`} />
        <StatCard color="amber" label="Avg Bill"       value={fmt(data.avgBillPaise)} />
        <StatCard              label="Best Month"      value={best ? best.month.slice(5) : "—"} sub={best ? fmt(best.revenuePaise) : ""} />
      </div>
      {monthly.length > 0 && (
        <ChartCard title="Monthly revenue" data={monthly.map(m => ({ label: m.month.slice(5), value: m.revenuePaise }))} />
      )}
      {items.length > 0 && <ItemsCard items={items} />}
    </div>
  );
}

// ── Shared chart sub-components ────────────────────────────────────
function ChartCard({ title, data }: { title: string; data: { label: string; value: number }[] }) {
  const max = Math.max(...data.map(d => d.value), 1);
  return (
    <div className="bg-white rounded-xl border border-gray-100 p-4">
      <h3 className="text-sm font-semibold text-gray-700 mb-4">{title}</h3>
      <div className="flex items-end gap-1" style={{ height: 120 }}>
        {data.map((d, i) => (
          <div key={i} className="flex-1 flex flex-col items-center gap-1">
            <div title={fmt(d.value)} className="w-full rounded-t-sm transition-all duration-300"
              style={{ height: `${Math.max(4, (d.value / max) * 96)}px`, background: d.value === max ? "#1A56A0" : "#BFDBFE" }} />
            <span className="text-[9px] text-gray-400 truncate w-full text-center">{d.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function PaymentCard({ data }: { data: { mode: string; count: number; revenuePaise: number }[] }) {
  const total = data.reduce((s, d) => s + d.revenuePaise, 0) || 1;
  const colors: Record<string, string> = { cash: "bg-green-500", upi: "bg-blue-500", card: "bg-purple-500", other: "bg-gray-400" };
  const icons:  Record<string, string> = { cash: "💵", upi: "📱", card: "💳", other: "💱" };
  return (
    <div className="bg-white rounded-xl border border-gray-100 p-4">
      <h3 className="text-sm font-semibold text-gray-700 mb-4">Payment breakdown</h3>
      <div className="space-y-3">
        {data.map(d => (
          <div key={d.mode}>
            <div className="flex justify-between text-sm mb-1">
              <span className="font-medium capitalize">{icons[d.mode]} {d.mode}</span>
              <span className="text-gray-500">{fmt(d.revenuePaise)} · {d.count} · {Math.round(d.revenuePaise / total * 100)}%</span>
            </div>
            <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
              <div className={`h-full rounded-full ${colors[d.mode] ?? "bg-gray-400"} transition-all`}
                style={{ width: `${(d.revenuePaise / total) * 100}%` }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ItemsCard({ items }: { items: ItemReport[] }) {
  return (
    <div className="bg-white rounded-xl border border-gray-100 p-4">
      <h3 className="text-sm font-semibold text-gray-700 mb-4">Top items by revenue</h3>
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-gray-100">
            {["#","Item","Category","Qty","Revenue","Orders"].map(h => (
              <th key={h} className="pb-2 text-left text-xs font-semibold text-gray-400">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-50">
          {items.slice(0, 12).map((item, i) => (
            <tr key={item.menuItemId} className="hover:bg-gray-50/50">
              <td className="py-2 text-xs text-gray-400">#{i + 1}</td>
              <td className="py-2 font-medium text-gray-800">{item.name}</td>
              <td className="py-2 text-xs text-gray-500">{item.category}</td>
              <td className="py-2">{item.totalQty}</td>
              <td className="py-2 font-semibold text-gray-800">{fmt(item.totalRevenue)}</td>
              <td className="py-2 text-gray-500">{item.orderCount}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
