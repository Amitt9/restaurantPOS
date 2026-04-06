// components/ui/index.tsx — reusable primitives

import React, { type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, memo } from "react";
import { cn } from "@/lib/utils";

// ── cn helper (inline to avoid extra file) ────────────────────────
// This re-exports from lib/utils which is written below

// ── Spinner ────────────────────────────────────────────────────────
export const Spinner = memo(({ size = 16, className = "" }: { size?: number; className?: string }) => (
  <svg
    width={size} height={size} viewBox="0 0 24 24" fill="none"
    className={`animate-spin ${className}`}
  >
    <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3"
      strokeDasharray="31.4" strokeDashoffset="10" strokeLinecap="round" />
  </svg>
));

// ── Button ─────────────────────────────────────────────────────────
type BtnVariant = "primary" | "secondary" | "success" | "warning" | "danger" | "ghost" | "outline";

const btnVariants: Record<BtnVariant, string> = {
  primary:   "bg-brand text-white border-brand hover:bg-brand-dark active:scale-95",
  secondary: "bg-gray-100 text-gray-700 border-gray-200 hover:bg-gray-200 active:scale-95",
  success:   "bg-green-50 text-green-800 border-green-200 hover:bg-green-100 active:scale-95",
  warning:   "bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100 active:scale-95",
  danger:    "bg-red-50 text-red-800 border-red-200 hover:bg-red-100 active:scale-95",
  ghost:     "bg-transparent text-gray-500 border-transparent hover:bg-gray-100 active:scale-95",
  outline:   "bg-white text-gray-700 border-gray-300 hover:bg-gray-50 active:scale-95",
};

const btnSizes: Record<string, string> = {
  xs: "px-2 py-1 text-xs rounded-md",
  sm: "px-3 py-1.5 text-xs rounded-lg",
  md: "px-4 py-2 text-sm rounded-lg",
  lg: "px-5 py-2.5 text-sm rounded-xl",
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: BtnVariant;
  size?: "xs" | "sm" | "md" | "lg";
  loading?: boolean;
  icon?: ReactNode;
}

export const Button = memo(({
  variant = "secondary", size = "md", loading, icon, children,
  className, disabled, ...props
}: ButtonProps) => (
  <button
    disabled={disabled || loading}
    className={cn(
      "inline-flex items-center justify-center gap-1.5 font-medium border transition-all duration-100 select-none",
      "disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none",
      btnVariants[variant], btnSizes[size], className
    )}
    {...props}
  >
    {loading ? <Spinner size={13} /> : icon}
    {children}
  </button>
));

// ── Badge ──────────────────────────────────────────────────────────
type BadgeColor = "blue" | "green" | "amber" | "red" | "gray" | "purple" | "teal";

const badgeColors: Record<BadgeColor, string> = {
  blue:   "bg-blue-50 text-blue-800 border-blue-200",
  green:  "bg-green-50 text-green-800 border-green-200",
  amber:  "bg-amber-50 text-amber-800 border-amber-200",
  red:    "bg-red-50 text-red-800 border-red-200",
  gray:   "bg-gray-100 text-gray-600 border-gray-200",
  purple: "bg-purple-50 text-purple-800 border-purple-200",
  teal:   "bg-teal-50 text-teal-800 border-teal-200",
};

export const Badge = memo(({ color = "gray", children, className = "" }: {
  color?: BadgeColor; children: ReactNode; className?: string;
}) => (
  <span className={cn(
    "inline-flex items-center px-2 py-0.5 text-xs font-medium border rounded-md",
    badgeColors[color], className
  )}>
    {children}
  </span>
));

// ── Input ──────────────────────────────────────────────────────────
interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string; error?: string;
}

export const Input = memo(({ label, error, className, ...props }: InputProps) => (
  <div className="flex flex-col gap-1">
    {label && <label className="text-xs font-medium text-gray-600">{label}</label>}
    <input
      className={cn(
        "w-full px-3 py-2 text-sm border rounded-lg bg-white text-gray-900 outline-none transition-colors",
        "focus:border-brand focus:ring-1 focus:ring-brand/20",
        error ? "border-red-300" : "border-gray-200",
        className
      )}
      {...props}
    />
    {error && <span className="text-xs text-red-600">{error}</span>}
  </div>
));

// ── Select ─────────────────────────────────────────────────────────
interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string; options: { value: string; label: string }[];
}

export const Select = memo(({ label, options, className, ...props }: SelectProps) => (
  <div className="flex flex-col gap-1">
    {label && <label className="text-xs font-medium text-gray-600">{label}</label>}
    <select
      className={cn(
        "w-full px-3 py-2 text-sm border border-gray-200 rounded-lg bg-white text-gray-900",
        "outline-none focus:border-brand focus:ring-1 focus:ring-brand/20",
        className
      )}
      {...props}
    >
      {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  </div>
));

// ── Card ───────────────────────────────────────────────────────────
export const Card = memo(({ children, className = "" }: { children: ReactNode; className?: string }) => (
  <div className={cn("bg-white border border-gray-100 rounded-xl p-4 shadow-sm", className)}>
    {children}
  </div>
));

// ── Modal ──────────────────────────────────────────────────────────
export const Modal = memo(({ title, children, onClose, width = "max-w-md" }: {
  title: string; children: ReactNode; onClose: () => void; width?: string;
}) => (
  <div
    className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4 animate-fadeIn"
    onClick={e => e.target === e.currentTarget && onClose()}
  >
    <div className={cn("bg-white rounded-2xl shadow-2xl w-full overflow-hidden", width)}>
      <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
        <h3 className="font-semibold text-gray-900 text-sm">{title}</h3>
        <button onClick={onClose}
          className="text-gray-400 hover:text-gray-600 text-xl leading-none w-6 h-6 flex items-center justify-center rounded">×</button>
      </div>
      <div className="p-5">{children}</div>
    </div>
  </div>
));

// ── Stat card ──────────────────────────────────────────────────────
export const StatCard = memo(({ label, value, sub, color = "default" }: {
  label: string; value: string; sub?: string;
  color?: "default" | "green" | "blue" | "amber";
}) => {
  const colors = {
    default: "bg-gray-50 border-gray-100",
    green:   "bg-green-50 border-green-100",
    blue:    "bg-blue-50 border-blue-100",
    amber:   "bg-amber-50 border-amber-100",
  };
  return (
    <div className={cn("border rounded-xl p-4", colors[color])}>
      <p className="text-xs text-gray-500 mb-1">{label}</p>
      <p className="text-2xl font-semibold text-gray-900">{value}</p>
      {sub && <p className="text-xs text-gray-400 mt-0.5">{sub}</p>}
    </div>
  );
});

// ── Empty state ────────────────────────────────────────────────────
export const EmptyState = memo(({ icon = "📋", title, sub }: {
  icon?: string; title: string; sub?: string;
}) => (
  <div className="flex flex-col items-center justify-center py-12 text-gray-400">
    <span className="text-4xl mb-3">{icon}</span>
    <p className="text-sm font-medium text-gray-500">{title}</p>
    {sub && <p className="text-xs mt-1">{sub}</p>}
  </div>
));

// ── Toast ──────────────────────────────────────────────────────────
export const Toast = memo(({ msg, type = "success", onDone }: {
  msg: string; type?: "success" | "error" | "info"; onDone: () => void;
}) => {
  React.useEffect(() => { const t = setTimeout(onDone, 2500); return () => clearTimeout(t); }, [onDone]);
  const styles = {
    success: "bg-green-50 border-green-200 text-green-800",
    error:   "bg-red-50 border-red-200 text-red-800",
    info:    "bg-blue-50 border-blue-200 text-blue-800",
  };
  return (
    <div className={cn(
      "fixed bottom-4 right-4 z-[200] px-4 py-3 rounded-xl border text-sm font-medium shadow-lg animate-fadeIn",
      styles[type]
    )}>
      {msg}
    </div>
  );
});

// ── Confirm dialog ─────────────────────────────────────────────────
export const Confirm = memo(({ msg, onConfirm, onCancel }: {
  msg: string; onConfirm: () => void; onCancel: () => void;
}) => (
  <Modal title="Confirm" onClose={onCancel}>
    <p className="text-sm text-gray-600 mb-5">{msg}</p>
    <div className="flex gap-3">
      <Button variant="outline" className="flex-1" onClick={onCancel}>Cancel</Button>
      <Button variant="danger" className="flex-1" onClick={onConfirm}>Confirm</Button>
    </div>
  </Modal>
));
