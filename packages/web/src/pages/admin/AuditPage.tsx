// pages/admin/AuditPage.tsx

import React, { useEffect, useState, useCallback } from "react";
import { adminAuditService } from "@/services/endpoints";
import { Badge, Button, Spinner, EmptyState } from "@/components/ui";
import { fmtDateTime } from "@/lib/money";
import type { AuditLog } from "@/types";

const ACTION_COLOR: Record<string, "green"|"blue"|"amber"|"red"|"purple"|"gray"> = {
  SESSION_OPENED:"green", SESSION_BILLED:"blue", SESSION_CLEARED:"amber",
  ORDER_ITEM_ADDED:"green", ORDER_ITEM_DELETED:"red", ORDER_ITEM_CHANGED:"amber",
  MENU_ITEM_CREATED:"green", MENU_ITEM_UPDATED:"blue", MENU_ITEM_DELETED:"red",
  USER_LOGIN:"blue", USER_CREATED:"green", USER_UPDATED:"amber",
  TABLE_CREATED:"green", TABLE_UPDATED:"blue", TABLE_DELETED:"red",
  CONFIG_UPDATED:"purple", BILL_PRINTED:"blue", BILL_REPRINTED:"amber",
};

const LIMIT = 50;

export default function AuditPage() {
  const [rows,    setRows]    = useState<AuditLog[]>([]);
  const [total,   setTotal]   = useState(0);
  const [page,    setPage]    = useState(0);
  const [action,  setAction]  = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminAuditService.list({
        action: action || undefined, limit: LIMIT, offset: page * LIMIT,
      });
      setRows(res.rows); setTotal(res.total);
    } finally { setLoading(false); }
  }, [action, page]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { setPage(0); }, [action]);

  return (
    <div className="p-6 max-w-6xl">
      <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Audit Log</h1>
          <p className="text-sm text-gray-500 mt-0.5">{total.toLocaleString()} events recorded</p>
        </div>
        <div className="flex gap-2">
          <select value={action} onChange={e => setAction(e.target.value)}
            className="px-3 py-1.5 text-sm border border-gray-200 rounded-lg bg-white outline-none focus:border-brand">
            <option value="">All actions</option>
            {Object.keys(ACTION_COLOR).map(a => <option key={a} value={a}>{a.replace(/_/g, " ")}</option>)}
          </select>
          <Button size="sm" variant="outline" onClick={load}>↻ Refresh</Button>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center h-48"><Spinner size={24} className="text-brand" /></div>
      ) : rows.length === 0 ? (
        <EmptyState icon="🔍" title="No audit events found" />
      ) : (
        <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-100">
                {["Time","User","Action","Resource","IP"].map(h => (
                  <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {rows.map((r, i) => (
                <tr key={r.id} className="hover:bg-gray-50/50 transition-colors">
                  <td className="px-4 py-3 text-xs text-gray-500 whitespace-nowrap">{fmtDateTime(r.createdAt)}</td>
                  <td className="px-4 py-3">
                    {r.userEmail
                      ? <span className="text-xs font-medium text-gray-700">{r.userEmail}</span>
                      : <span className="text-xs text-gray-400 italic">system</span>
                    }
                  </td>
                  <td className="px-4 py-3">
                    <Badge color={ACTION_COLOR[r.action] ?? "gray"} className="text-[10px]">
                      {r.action.replace(/_/g, " ")}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-xs text-gray-500">
                    {r.resourceType && <span className="capitalize">{r.resourceType.replace(/_/g," ")}</span>}
                    {r.resourceId && <span className="ml-1 text-gray-400">#{r.resourceId.slice(0,8)}</span>}
                  </td>
                  <td className="px-4 py-3 text-xs text-gray-400 font-mono">{r.ipAddress ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination */}
      {total > LIMIT && (
        <div className="flex items-center justify-center gap-3 mt-4">
          <Button size="sm" variant="outline" disabled={page === 0} onClick={() => setPage(p => p - 1)}>← Prev</Button>
          <span className="text-sm text-gray-500">Page {page + 1} of {Math.ceil(total / LIMIT)}</span>
          <Button size="sm" variant="outline" disabled={(page + 1) * LIMIT >= total} onClick={() => setPage(p => p + 1)}>Next →</Button>
        </div>
      )}
    </div>
  );
}
