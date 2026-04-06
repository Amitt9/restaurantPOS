// pages/admin/TablesPage.tsx

import React, { useEffect, useState } from "react";
import { adminTablesService } from "@/services/endpoints";
import { Button, Badge, Card, Input, Select, Modal, Spinner, Confirm, Toast } from "@/components/ui";
import type { TableSummary } from "@/types";

export default function TablesPage() {
  const [tables,   setTables]   = useState<TableSummary[]>([]);
  const [loading,  setLoading]  = useState(true);
  const [showAdd,  setShowAdd]  = useState(false);
  const [editing,  setEditing]  = useState<TableSummary | null>(null);
  const [delId,    setDelId]    = useState<number | null>(null);
  const [toast,    setToast]    = useState<string | null>(null);
  const [saving,   setSaving]   = useState(false);

  const [form, setForm] = useState({ number: "", label: "", section: "", capacity: "4" });

  useEffect(() => { loadTables(); }, []);

  async function loadTables() {
    try {
      setTables(await adminTablesService.list());
    } finally { setLoading(false); }
  }

  function openAdd() {
    setForm({ number: "", label: "", section: "", capacity: "4" });
    setShowAdd(true);
  }

  function openEdit(t: TableSummary) {
    setForm({ number: String(t.number), label: t.label ?? "", section: t.section ?? "", capacity: String(t.capacity ?? 4) });
    setEditing(t);
  }

  async function handleSave() {
    setSaving(true);
    try {
      if (editing) {
        await adminTablesService.update(editing.id, {
          label: form.label || undefined, section: form.section || undefined, capacity: +form.capacity,
        });
      } else {
        await adminTablesService.create({
          number: +form.number, label: form.label || undefined,
          section: form.section || undefined, capacity: +form.capacity,
        });
      }
      await loadTables();
      setShowAdd(false); setEditing(null);
      setToast(editing ? "Table updated" : "Table added");
    } catch (e: unknown) {
      setToast((e as { response?: { data?: { error?: string } } })?.response?.data?.error ?? "Failed to save");
    } finally { setSaving(false); }
  }

  async function handleDelete() {
    if (!delId) return;
    try {
      await adminTablesService.remove(delId);
      await loadTables();
      setToast("Table deactivated");
    } catch { setToast("Cannot delete — table may have active session"); }
    finally { setDelId(null); }
  }

  const sections = [...new Set(tables.map(t => t.section).filter(Boolean))] as string[];

  if (loading) return <div className="flex items-center justify-center h-64"><Spinner size={28} className="text-brand" /></div>;

  return (
    <div className="p-6 max-w-5xl">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Tables</h1>
          <p className="text-sm text-gray-500 mt-0.5">{tables.filter(t => t.active !== false).length} active · {tables.filter(t => t.active === false).length} inactive</p>
        </div>
        <Button variant="primary" onClick={openAdd} icon={<span>+</span>}>Add Table</Button>
      </div>

      {/* Group by section */}
      {(sections.length > 0 ? sections : [null]).map(sec => {
        const group = tables.filter(t => (sec === null ? !t.section : t.section === sec));
        if (!group.length) return null;
        return (
          <div key={sec ?? "all"} className="mb-6">
            {sec && <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-3">{sec}</h2>}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
              {group.map(t => (
                <Card key={t.id} className={`${t.active === false ? "opacity-50" : ""}`}>
                  <div className="flex items-start justify-between mb-2">
                    <div>
                      <div className="font-bold text-lg text-gray-900">T{t.number}</div>
                      {t.label && <div className="text-xs text-gray-500">{t.label}</div>}
                    </div>
                    <Badge color={t.active === false ? "red" : t.status === "occupied" ? "green" : t.status === "billed" ? "amber" : "gray"}>
                      {t.active === false ? "Off" : t.status}
                    </Badge>
                  </div>
                  <div className="text-xs text-gray-400 mb-3">Capacity: {t.capacity ?? 4}</div>
                  <div className="flex gap-1.5">
                    <Button size="xs" variant="outline" onClick={() => openEdit(t)}>Edit</Button>
                    <Button size="xs" variant="danger" onClick={() => setDelId(t.id)}
                      disabled={t.status !== "empty"}>
                      {t.active === false ? "Deleted" : "Delete"}
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          </div>
        );
      })}

      {/* Add / Edit modal */}
      {(showAdd || editing) && (
        <Modal title={editing ? `Edit Table ${editing.number}` : "Add Table"} onClose={() => { setShowAdd(false); setEditing(null); }}>
          <div className="space-y-4">
            {!editing && (
              <Input label="Table Number *" type="number" min="1" value={form.number} onChange={e => setForm(f => ({ ...f, number: e.target.value }))} />
            )}
            <Input label="Label (optional)" placeholder="e.g. Window Seat" value={form.label} onChange={e => setForm(f => ({ ...f, label: e.target.value }))} />
            <Input label="Section (optional)" placeholder="e.g. Ground Floor, Rooftop" value={form.section} onChange={e => setForm(f => ({ ...f, section: e.target.value }))} />
            <Input label="Capacity" type="number" min="1" max="50" value={form.capacity} onChange={e => setForm(f => ({ ...f, capacity: e.target.value }))} />
            <div className="flex gap-3 pt-1">
              <Button variant="outline" className="flex-1" onClick={() => { setShowAdd(false); setEditing(null); }}>Cancel</Button>
              <Button variant="primary" className="flex-1" loading={saving} onClick={handleSave}>
                {editing ? "Update" : "Add Table"}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {delId && (
        <Confirm
          msg="Deactivate this table? It will no longer appear on the POS screen."
          onConfirm={handleDelete}
          onCancel={() => setDelId(null)}
        />
      )}

      {toast && <Toast msg={toast} type={toast.includes("Failed") || toast.includes("Cannot") ? "error" : "success"} onDone={() => setToast(null)} />}
    </div>
  );
}
