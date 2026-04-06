import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  useReportDaily, useReportMonthly, useReportYearly, useReportItems,
} from "@/hooks/useQueries";
import { StatCard, Badge, Spinner, EmptyState } from "@/components/ui";
import { fmt, fmtDate, today, monthStart, monthEnd } from "@/hooks/useMoney";

type View = "daily" | "monthly" | "yearly";

export default function ReportsPage() {
  const [view,  setView]  = useState<View>("daily");
  const [date,  setDate]  = useState(today());
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [year,  setYear]  = useState(String(new Date().getFullYear()));
  const navigate          = useNavigate();

  return (
    <div style={{ minHeight: "100vh", background: "var(--color-background-tertiary)", fontFamily: "var(--font-sans)" }}>
      {/* Header */}
      <div style={{ background: "var(--color-background-primary)", borderBottom: "0.5px solid var(--color-border-tertiary)",
        padding: "0 24px", display: "flex", alignItems: "center", height: 48, gap: 16 }}>
        <button onClick={() => navigate("/")} style={{ background: "none", border: "none", cursor: "pointer",
          fontSize: 13, color: "var(--color-text-secondary)", fontFamily: "inherit", padding: 0 }}>← POS</button>
        <span style={{ fontWeight: 600, fontSize: 15, color: "#1A56A0" }}>Reports</span>
        <span style={{ flex: 1 }} />
        {/* Date pickers */}
        {view === "daily"   && <input type="date" value={date}  onChange={e => setDate(e.target.value)}  style={dateInputStyle} />}
        {view === "monthly" && <input type="month" value={month} onChange={e => setMonth(e.target.value)} style={dateInputStyle} />}
        {view === "yearly"  && (
          <select value={year} onChange={e => setYear(e.target.value)} style={dateInputStyle}>
            {[0,1,2,3].map(i => { const y = String(new Date().getFullYear() - i); return <option key={y} value={y}>{y}</option>; })}
          </select>
        )}
        <button onClick={() => navigate("/admin")} style={{ fontSize: 12, padding: "3px 10px", borderRadius: 6,
          border: "0.5px solid var(--color-border-secondary)", background: "none", cursor: "pointer",
          color: "var(--color-text-secondary)", fontFamily: "inherit" }}>Admin</button>
      </div>

      {/* View tabs */}
      <div style={{ background: "var(--color-background-primary)", borderBottom: "0.5px solid var(--color-border-tertiary)",
        padding: "0 24px", display: "flex", gap: 0 }}>
        {(["daily","monthly","yearly"] as View[]).map(v => (
          <button key={v} onClick={() => setView(v)} style={{
            padding: "12px 18px", fontSize: 13, fontWeight: 500, fontFamily: "inherit",
            background: "none", border: "none", cursor: "pointer",
            borderBottom: view === v ? "2px solid #1A56A0" : "2px solid transparent",
            color: view === v ? "#1A56A0" : "var(--color-text-secondary)",
            textTransform: "capitalize",
          }}>{v}</button>
        ))}
      </div>

      <div style={{ padding: 24, maxWidth: 1100, margin: "0 auto" }}>
        {view === "daily"   && <DailyView date={date} />}
        {view === "monthly" && <MonthlyView month={month} />}
        {view === "yearly"  && <YearlyView year={year} />}
      </div>
    </div>
  );
}

// ── Daily View ─────────────────────────────────────────────────────
function DailyView({ date }: { date: string }) {
  const { data, isLoading } = useReportDaily(date);
  const { data: items }     = useReportItems(date, date);

  if (isLoading) return <Spinner />;
  if (!data || data.totalBills === 0) return <EmptyState title="No sales on this date" sub="Try a different date" />;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      {/* KPI row */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 12 }}>
        <StatCard label="Revenue" value={fmt(data.grandTotalPaise)} sub={`Subtotal ${fmt(data.subtotalPaise)}`} />
        <StatCard label="Bills"   value={String(data.totalBills)} sub={`${data.totalCovers} covers`} />
        <StatCard label="Avg Bill" value={fmt(data.avgBillPaise)} />
        <StatCard label="GST Collected" value={fmt(data.gstPaise)} />
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
        {/* Hourly chart */}
        <SectionCard title="Revenue by hour">
          {data.byHour.length === 0
            ? <EmptyState title="No hourly data" />
            : <BarChart
                data={data.byHour.map(h => ({ label: `${h.hour}:00`, value: h.revenuePaise / 100 }))}
                formatValue={v => `₹${v.toLocaleString("en-IN")}`}
              />
          }
        </SectionCard>

        {/* Payment mode */}
        <SectionCard title="Payment breakdown">
          {data.byPaymentMode.length === 0
            ? <EmptyState title="No payment data" />
            : <PaymentBreakdown data={data.byPaymentMode} />
          }
        </SectionCard>
      </div>

      {/* Top items */}
      <SectionCard title="Top items">
        <ItemsTable items={items ?? []} />
      </SectionCard>
    </div>
  );
}

// ── Monthly View ───────────────────────────────────────────────────
function MonthlyView({ month }: { month: string }) {
  const from = monthStart(month);
  const to   = monthEnd(month);
  const { data, isLoading } = useReportMonthly(month);
  const { data: items }     = useReportItems(from, to);

  if (isLoading) return <Spinner />;
  if (!data || data.totalBills === 0) return <EmptyState title="No sales this month" />;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 12 }}>
        <StatCard label="Monthly Revenue" value={fmt(data.grandTotalPaise)} sub={`GST: ${fmt(data.gstPaise)}`} />
        <StatCard label="Total Bills"     value={String(data.totalBills)} sub={`${data.totalCovers} covers`} />
        <StatCard label="Avg Bill"        value={fmt(data.avgBillPaise)} />
        <StatCard label="Daily Avg"       value={fmt(Math.round(data.grandTotalPaise / (data.daily?.length || 1)))} />
      </div>
      <SectionCard title="Daily revenue trend">
        {(data.daily?.length ?? 0) > 0
          ? <BarChart data={(data.daily ?? []).map(d => ({ label: d.date.slice(5), value: d.revenuePaise / 100 }))} formatValue={v => `₹${v.toLocaleString("en-IN")}`} />
          : <EmptyState title="No daily data" />
        }
      </SectionCard>
      <SectionCard title="Top items this month"><ItemsTable items={items ?? []} /></SectionCard>
    </div>
  );
}

// ── Yearly View ────────────────────────────────────────────────────
function YearlyView({ year }: { year: string }) {
  const { data, isLoading } = useReportYearly(year);
  const { data: items }     = useReportItems(`${year}-01-01`, `${year}-12-31`);

  if (isLoading) return <Spinner />;
  if (!data || data.totalBills === 0) return <EmptyState title="No sales this year" />;

  const monthly = (data as { monthly?: { month: string; bills: number; revenuePaise: number; covers: number }[] }).monthly ?? [];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 12 }}>
        <StatCard label="Annual Revenue" value={fmt(data.grandTotalPaise)} sub={`GST: ${fmt(data.gstPaise)}`} />
        <StatCard label="Total Bills"    value={String(data.totalBills)} sub={`${data.totalCovers} covers`} />
        <StatCard label="Avg Bill"       value={fmt(data.avgBillPaise)} />
        <StatCard label="Best Month"     value={monthly.length ? monthly.reduce((b,m) => m.revenuePaise > b.revenuePaise ? m : b, monthly[0]).month : "-"} />
      </div>
      <SectionCard title="Monthly revenue">
        {monthly.length > 0
          ? <BarChart data={monthly.map(m => ({ label: m.month.slice(5), value: m.revenuePaise / 100 }))} formatValue={v => `₹${v.toLocaleString("en-IN")}`} />
          : <EmptyState title="No monthly data" />
        }
      </SectionCard>
      <SectionCard title="Top items this year"><ItemsTable items={items ?? []} /></SectionCard>
    </div>
  );
}

// ── Shared chart components ────────────────────────────────────────
function SectionCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ background: "var(--color-background-primary)", border: "0.5px solid var(--color-border-tertiary)", borderRadius: 12, padding: 16 }}>
      <div style={{ fontWeight: 500, fontSize: 14, marginBottom: 14 }}>{title}</div>
      {children}
    </div>
  );
}

function BarChart({ data, formatValue }: { data: { label: string; value: number }[]; formatValue: (v: number) => string }) {
  const max = Math.max(...data.map(d => d.value), 1);
  return (
    <div style={{ display: "flex", alignItems: "flex-end", gap: 4, height: 160, paddingBottom: 20, position: "relative" }}>
      {data.map((d, i) => (
        <div key={i} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 2 }}>
          <div title={formatValue(d.value)} style={{
            width: "100%", borderRadius: "4px 4px 0 0",
            background: d.value === max ? "#1A56A0" : "#B5D4F4",
            height: `${Math.max(4, (d.value / max) * 120)}px`,
            transition: "height .3s",
          }} />
          <span style={{ fontSize: 9, color: "var(--color-text-tertiary)", transform: "rotate(-45deg)", transformOrigin: "right", whiteSpace: "nowrap" }}>
            {d.label}
          </span>
        </div>
      ))}
    </div>
  );
}

function PaymentBreakdown({ data }: { data: { mode: string; count: number; revenuePaise: number }[] }) {
  const total = data.reduce((s, d) => s + d.revenuePaise, 0);
  const colors: Record<string, string> = { cash: "#27500A", upi: "#0C447C", card: "#633806", other: "#444441" };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10, paddingTop: 8 }}>
      {data.map(d => (
        <div key={d.mode}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 4 }}>
            <span style={{ fontWeight: 500, textTransform: "capitalize" }}>{d.mode}</span>
            <span style={{ color: "var(--color-text-secondary)" }}>{fmt(d.revenuePaise)} · {d.count} bills · {Math.round(d.revenuePaise / total * 100)}%</span>
          </div>
          <div style={{ height: 8, background: "var(--color-background-secondary)", borderRadius: 4, overflow: "hidden" }}>
            <div style={{ height: "100%", borderRadius: 4, background: colors[d.mode] ?? "#888",
              width: `${d.revenuePaise / total * 100}%`, transition: "width .4s" }} />
          </div>
        </div>
      ))}
    </div>
  );
}

function ItemsTable({ items }: { items: { name: string; category: string; totalQty: number; totalRevenue: number; orderCount: number }[] }) {
  if (!items.length) return <EmptyState title="No item data" />;
  return (
    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
      <thead>
        <tr>
          {["Item","Category","Qty Sold","Revenue","Orders"].map(h => (
            <th key={h} style={{ padding: "6px 10px", textAlign: "left", fontWeight: 500, color: "var(--color-text-secondary)",
              borderBottom: "0.5px solid var(--color-border-tertiary)", fontSize: 11 }}>{h}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {items.slice(0, 15).map((item, i) => (
          <tr key={item.name} style={{ background: i % 2 === 0 ? "transparent" : "var(--color-background-secondary)" }}>
            <td style={{ padding: "7px 10px", borderBottom: "0.5px solid var(--color-border-tertiary)", fontWeight: 500 }}>{item.name}</td>
            <td style={{ padding: "7px 10px", borderBottom: "0.5px solid var(--color-border-tertiary)", color: "var(--color-text-secondary)" }}>{item.category}</td>
            <td style={{ padding: "7px 10px", borderBottom: "0.5px solid var(--color-border-tertiary)" }}>{item.totalQty}</td>
            <td style={{ padding: "7px 10px", borderBottom: "0.5px solid var(--color-border-tertiary)", fontWeight: 500 }}>{fmt(item.totalRevenue)}</td>
            <td style={{ padding: "7px 10px", borderBottom: "0.5px solid var(--color-border-tertiary)", color: "var(--color-text-secondary)" }}>{item.orderCount}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const dateInputStyle: React.CSSProperties = {
  padding: "4px 10px", fontSize: 13, borderRadius: 6, fontFamily: "inherit",
  border: "0.5px solid var(--color-border-secondary)",
  background: "var(--color-background-primary)", color: "var(--color-text-primary)",
};
