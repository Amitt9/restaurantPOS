// pages/admin/DashboardPage.tsx

import React, { useEffect, useState } from "react";
import { reportsService } from "@/services/endpoints";
import { StatCard, Spinner, EmptyState } from "@/components/ui";
import { fmt, today } from "@/lib/money";
import type { DailyReport } from "@/types";

export default function DashboardPage() {
  const [report,  setReport]  = useState<DailyReport | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    reportsService.daily(today())
      .then(setReport)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="flex-1 flex items-center justify-center h-64"><Spinner size={28} className="text-brand" /></div>;

  return (
    <div className="p-6 max-w-5xl">
      <div className="mb-6">
        <h1 className="text-xl font-bold text-gray-900">Dashboard</h1>
        <p className="text-sm text-gray-500 mt-0.5">Today — {new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}</p>
      </div>

      {!report || report.totalBills === 0 ? (
        <EmptyState icon="📊" title="No sales today yet" sub="Bills will appear here once orders are placed" />
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
            <StatCard color="green"  label="Today's Revenue"  value={fmt(report.grandTotalPaise)} sub={`Subtotal ${fmt(report.subtotalPaise)}`} />
            <StatCard color="blue"   label="Bills"            value={String(report.totalBills)}   sub={`${report.totalCovers} covers`} />
            <StatCard color="amber"  label="Avg Bill"         value={fmt(report.avgBillPaise)} />
            <StatCard            label="GST Collected"    value={fmt(report.gstPaise)} />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
            {/* Hourly chart */}
            <div className="bg-white rounded-xl border border-gray-100 p-4">
              <h3 className="text-sm font-semibold text-gray-700 mb-4">Revenue by hour</h3>
              {report.byHour.length === 0
                ? <EmptyState icon="⏰" title="No hourly data" />
                : <MiniBarChart data={report.byHour.map(h => ({ label: `${h.hour}h`, value: h.revenuePaise }))} />
              }
            </div>

            {/* Payment mode */}
            <div className="bg-white rounded-xl border border-gray-100 p-4">
              <h3 className="text-sm font-semibold text-gray-700 mb-4">Payment breakdown</h3>
              <PaymentBreakdown data={report.byPaymentMode} />
            </div>
          </div>

          {/* Top items */}
          <div className="bg-white rounded-xl border border-gray-100 p-4">
            <h3 className="text-sm font-semibold text-gray-700 mb-4">Top items today</h3>
            <div className="space-y-2">
              {report.topItems.slice(0, 8).map((item, i) => (
                <div key={item.name} className="flex items-center gap-3">
                  <span className="text-xs text-gray-400 w-5 text-right">#{i + 1}</span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between mb-0.5">
                      <span className="text-sm font-medium text-gray-800 truncate">{item.name}</span>
                      <span className="text-sm font-semibold text-gray-700 ml-2">{fmt(item.revenuePaise)}</span>
                    </div>
                    <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full bg-brand transition-all"
                        style={{ width: `${(item.revenuePaise / report.topItems[0].revenuePaise) * 100}%` }}
                      />
                    </div>
                  </div>
                  <span className="text-xs text-gray-400 w-12 text-right">×{item.qty}</span>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function MiniBarChart({ data }: { data: { label: string; value: number }[] }) {
  const max = Math.max(...data.map(d => d.value), 1);
  return (
    <div className="flex items-end gap-1 h-32">
      {data.map((d, i) => (
        <div key={i} className="flex-1 flex flex-col items-center gap-1">
          <div
            title={fmt(d.value)}
            className="w-full rounded-t-sm transition-all"
            style={{
              height: `${Math.max(4, (d.value / max) * 100)}px`,
              background: d.value === max ? "#1A56A0" : "#B5D4F4",
            }}
          />
          <span className="text-[9px] text-gray-400">{d.label}</span>
        </div>
      ))}
    </div>
  );
}

function PaymentBreakdown({ data }: { data: { mode: string; count: number; revenuePaise: number }[] }) {
  const total = data.reduce((s, d) => s + d.revenuePaise, 0) || 1;
  const colors: Record<string, string> = { cash: "bg-green-500", upi: "bg-blue-500", card: "bg-purple-500", other: "bg-gray-400" };
  const icons: Record<string, string>  = { cash: "💵", upi: "📱", card: "💳", other: "💱" };
  return (
    <div className="space-y-3">
      {data.map(d => (
        <div key={d.mode}>
          <div className="flex items-center justify-between text-sm mb-1">
            <span className="font-medium capitalize">{icons[d.mode]} {d.mode}</span>
            <span className="text-gray-500">{fmt(d.revenuePaise)} · {d.count} bills · {Math.round(d.revenuePaise / total * 100)}%</span>
          </div>
          <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
            <div className={`h-full rounded-full ${colors[d.mode] ?? "bg-gray-400"} transition-all`}
              style={{ width: `${(d.revenuePaise / total) * 100}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}
