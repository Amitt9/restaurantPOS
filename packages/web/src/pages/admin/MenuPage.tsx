// pages/admin/MenuPage.tsx

import React, { useEffect, useState, useMemo } from "react";
import { menuService, adminMenuService } from "@/services/endpoints";
import { Button, Badge, Input, Select, Modal, Spinner, Confirm, Toast, EmptyState } from "@/components/ui";
import { fmt } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { MenuItem, ModifierGroup } from "@/types";

const CATS = ["Starters","Main Course","Breads","Rice","Beverages","Desserts"];

export default function MenuPage() {
  const [menu,     setMenu]     = useState<Record<string, MenuItem[]>>({});
  const [loading,  setLoading]  = useState(true);
  const [search,   setSearch]   = useState("");
  const [catFilter,setCatFilter]= useState("All");
  const [showForm, setShowForm] = useState(false);
  const [editing,  setEditing]  = useState<MenuItem | null>(null);
  const [modItem,  setModItem]  = useState<MenuItem | null>(null);
  const [delId,    setDelId]    = useState<number | null>(null);
  const [toast,    setToast]    = useState<string | null>(null);
  const [saving,   setSaving]   = useState(false);

  const [form, setForm] = useState({
    name: "", category: CATS[0], price: "", isVeg: true,
    available: true, isSpecial: false, description: "",
  });

  useEffect(() => { load(); }, []);

  async function load() {
    try { setMenu(await menuService.list()); }
    finally { setLoading(false); }
  }

  const allItems = useMemo(() => Object.values(menu).flat(), [menu]);

  const filtered = useMemo(() => {
    let items = catFilter === "All" ? allItems : (menu[catFilter] ?? []);
    if (search) items = items.filter(i => i.name.toLowerCase().includes(search.toLowerCase()));
    return items;
  }, [allItems, menu, catFilter, search]);

  function openAdd() {
    setForm({ name:"", category:CATS[0], price:"", isVeg:true, available:true, isSpecial:false, description:"" });
    setEditing(null); setShowForm(true);
  }

  function openEdit(item: MenuItem) {
    setForm({
      name: item.name, category: item.category, price: String(item.pricePaise / 100),
      isVeg: item.isVeg !== false, available: item.available,
      isSpecial: item.isSpecial ?? false, description: item.description ?? "",
    });
    setEditing(item); setShowForm(true);
  }

  async function handleSave() {
    setSaving(true);
    try {
      const data: Partial<MenuItem> = {
        name: form.name, category: form.category,
        pricePaise: Math.round(+form.price * 100),
        isVeg: form.isVeg, available: form.available,
        isSpecial: form.isSpecial,
        description: form.description || undefined,
      };
      if (editing) await adminMenuService.update(editing.id, data);
      else await adminMenuService.create(data);
      await load(); setShowForm(false);
      setToast(editing ? "Item updated" : "Item added");
    } catch { setToast("Failed to save"); }
    finally { setSaving(false); }
  }

  async function handleDelete() {
    if (!delId) return;
    try { await adminMenuService.remove(delId); await load(); setToast("Item removed"); }
    catch { setToast("Failed to remove"); }
    finally { setDelId(null); }
  }

  async function toggleAvail(item: MenuItem) {
    try {
      await adminMenuService.update(item.id, { available: !item.available });
      await load();
    } catch { setToast("Failed to update"); }
  }

  if (loading) return <div className="flex items-center justify-center h-64"><Spinner size={28} className="text-brand" /></div>;

  return (
    <div className="p-6 max-w-6xl">
      {/* Header */}
      <div className="flex items-center justify-between mb-6 gap-4 flex-wrap">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Menu</h1>
          <p className="text-sm text-gray-500 mt-0.5">{allItems.length} items · {allItems.filter(i => !i.available).length} unavailable</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <input
            placeholder="Search items…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="px-3 py-1.5 text-sm border border-gray-200 rounded-lg bg-white outline-none focus:border-brand w-44"
          />
          <select value={catFilter} onChange={e => setCatFilter(e.target.value)}
            className="px-3 py-1.5 text-sm border border-gray-200 rounded-lg bg-white outline-none focus:border-brand">
            <option value="All">All Categories</option>
            {CATS.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
          <Button variant="primary" onClick={openAdd} icon={<span>+</span>}>Add Item</Button>
        </div>
      </div>

      {/* Table */}
      {filtered.length === 0 ? (
        <EmptyState icon="🍜" title="No items found" sub="Try a different search or category" />
      ) : (
        <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-100">
                {["","Name","Category","Price","Type","Status","Modifiers","Actions"].map(h => (
                  <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {filtered.map(item => (
                <tr key={item.id} className={cn("hover:bg-gray-50/50 transition-colors", !item.available && "opacity-50")}>
                  <td className="px-4 py-3">
                    <span className={`w-3 h-3 rounded-full block ${item.isVeg !== false ? "bg-green-500" : "bg-red-500"}`} />
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-gray-900">{item.name}</div>
                    {item.description && <div className="text-xs text-gray-400 truncate max-w-[200px]">{item.description}</div>}
                    {item.isSpecial && <Badge color="amber" className="mt-0.5 text-[10px]">Special</Badge>}
                  </td>
                  <td className="px-4 py-3 text-gray-500">{item.category}</td>
                  <td className="px-4 py-3 font-semibold text-gray-900">{fmt(item.pricePaise)}</td>
                  <td className="px-4 py-3">
                    <Badge color={item.isVeg !== false ? "green" : "red"}>{item.isVeg !== false ? "Veg" : "Non-veg"}</Badge>
                  </td>
                  <td className="px-4 py-3">
                    <Badge color={item.available ? "green" : "red"}>{item.available ? "Available" : "86'd"}</Badge>
                  </td>
                  <td className="px-4 py-3 text-gray-400 text-xs">
                    {item.modifierGroups?.length ?? 0} groups
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1.5">
                      <Button size="xs" variant="outline" onClick={() => openEdit(item)}>Edit</Button>
                      <Button size="xs" variant={item.available ? "warning" : "success"} onClick={() => toggleAvail(item)}>
                        {item.available ? "86" : "Restore"}
                      </Button>
                      <Button size="xs" variant="ghost" onClick={() => setModItem(item)} title="Modifiers">⚙</Button>
                      <Button size="xs" variant="danger" onClick={() => setDelId(item.id)}>×</Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Add/Edit modal */}
      {showForm && (
        <Modal title={editing ? `Edit — ${editing.name}` : "Add Menu Item"} onClose={() => setShowForm(false)} width="max-w-lg">
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2"><Input label="Item Name *" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} /></div>
            <Select label="Category *" value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))}
              options={CATS.map(c => ({ value: c, label: c }))} />
            <Input label="Price (₹) *" type="number" min="0" step="0.5" value={form.price} onChange={e => setForm(f => ({ ...f, price: e.target.value }))} />
            <div className="col-span-2">
              <Input label="Description (optional)" value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} />
            </div>
            <div className="col-span-2 flex gap-4">
              {([["isVeg","🟢 Vegetarian"],["available","✅ Available"],["isSpecial","⭐ Today's Special"]] as [string,string][]).map(([k,lbl]) => (
                <label key={k} className="flex items-center gap-2 text-sm cursor-pointer select-none">
                  <input type="checkbox" checked={form[k as keyof typeof form] as boolean}
                    onChange={e => setForm(f => ({ ...f, [k]: e.target.checked }))}
                    className="w-4 h-4 rounded border-gray-300 text-brand" />
                  {lbl}
                </label>
              ))}
            </div>
          </div>
          <div className="flex gap-3 mt-5">
            <Button variant="outline" className="flex-1" onClick={() => setShowForm(false)}>Cancel</Button>
            <Button variant="primary" className="flex-1" loading={saving} onClick={handleSave}>
              {editing ? "Update Item" : "Add Item"}
            </Button>
          </div>
        </Modal>
      )}

      {/* Modifier groups modal */}
      {modItem && <ModifiersModal item={modItem} onClose={() => { setModItem(null); load(); }} />}

      {delId && <Confirm msg={`Remove this item from the menu?`} onConfirm={handleDelete} onCancel={() => setDelId(null)} />}

      {toast && <Toast msg={toast} type={toast.includes("Failed") ? "error" : "success"} onDone={() => setToast(null)} />}
    </div>
  );
}

// ── Modifiers modal ────────────────────────────────────────────────
function ModifiersModal({ item, onClose }: { item: MenuItem; onClose: () => void }) {
  const [groups,    setGroups]    = useState<ModifierGroup[]>(item.modifierGroups ?? []);
  const [newGroup,  setNewGroup]  = useState({ name: "", required: false, maxSelections: 1 });
  const [newOpt,    setNewOpt]    = useState<Record<number, { name: string; priceDelta: string }>>({});
  const [loading,   setLoading]   = useState(false);

  async function addGroup() {
    if (!newGroup.name.trim()) return;
    setLoading(true);
    try {
      await adminMenuService.createModifierGroup(item.id, newGroup);
      const fresh = (await menuService.list());
      const freshItem = Object.values(fresh).flat().find(i => i.id === item.id);
      setGroups(freshItem?.modifierGroups ?? []);
      setNewGroup({ name: "", required: false, maxSelections: 1 });
    } finally { setLoading(false); }
  }

  async function deleteGroup(gid: number) {
    await adminMenuService.deleteModifierGroup(gid);
    setGroups(g => g.filter(x => x.id !== gid));
  }

  async function addOption(gid: number) {
    const o = newOpt[gid];
    if (!o?.name.trim()) return;
    await adminMenuService.createModifierOption(gid, { name: o.name, priceDeltaPaise: Math.round((+o.priceDelta || 0) * 100) });
    const fresh = (await menuService.list());
    const freshItem = Object.values(fresh).flat().find(i => i.id === item.id);
    setGroups(freshItem?.modifierGroups ?? []);
    setNewOpt(prev => ({ ...prev, [gid]: { name: "", priceDelta: "" } }));
  }

  async function deleteOption(oid: number) {
    await adminMenuService.deleteModifierOption(oid);
    setGroups(gs => gs.map(g => ({ ...g, options: g.options.filter(o => o.id !== oid) })));
  }

  return (
    <Modal title={`Modifiers — ${item.name}`} onClose={onClose} width="max-w-lg">
      <div className="space-y-4">
        {groups.map(group => (
          <div key={group.id} className="border border-gray-200 rounded-xl p-3">
            <div className="flex items-center justify-between mb-2">
              <div>
                <span className="font-medium text-sm">{group.name}</span>
                {group.required && <Badge color="blue" className="ml-2 text-[10px]">Required</Badge>}
              </div>
              <Button size="xs" variant="danger" onClick={() => deleteGroup(group.id)}>×</Button>
            </div>
            <div className="space-y-1 ml-2 mb-2">
              {group.options.map(opt => (
                <div key={opt.id} className="flex items-center justify-between text-xs text-gray-600">
                  <span>{opt.name}</span>
                  <div className="flex items-center gap-2">
                    <span className={opt.priceDeltaPaise > 0 ? "text-green-600" : "text-gray-400"}>
                      {opt.priceDeltaPaise > 0 ? `+${fmt(opt.priceDeltaPaise)}` : "Free"}
                    </span>
                    <button onClick={() => deleteOption(opt.id)} className="text-red-400 hover:text-red-600">×</button>
                  </div>
                </div>
              ))}
            </div>
            <div className="flex gap-1.5 mt-2">
              <input placeholder="Option name" value={newOpt[group.id]?.name ?? ""} onChange={e => setNewOpt(p => ({ ...p, [group.id]: { ...p[group.id], name: e.target.value } }))}
                className="flex-1 px-2 py-1 text-xs border border-gray-200 rounded-md outline-none focus:border-brand" />
              <input placeholder="+₹" type="number" value={newOpt[group.id]?.priceDelta ?? ""} onChange={e => setNewOpt(p => ({ ...p, [group.id]: { ...p[group.id], priceDelta: e.target.value } }))}
                className="w-16 px-2 py-1 text-xs border border-gray-200 rounded-md outline-none focus:border-brand" />
              <Button size="xs" variant="success" onClick={() => addOption(group.id)}>Add</Button>
            </div>
          </div>
        ))}

        {/* Add new group */}
        <div className="border border-dashed border-gray-300 rounded-xl p-3">
          <div className="text-xs font-semibold text-gray-500 mb-2">New modifier group</div>
          <div className="flex gap-2 mb-2">
            <input placeholder="Group name (e.g. Spice Level)" value={newGroup.name} onChange={e => setNewGroup(g => ({ ...g, name: e.target.value }))}
              className="flex-1 px-2 py-1 text-xs border border-gray-200 rounded-md outline-none focus:border-brand" />
            <label className="flex items-center gap-1.5 text-xs">
              <input type="checkbox" checked={newGroup.required} onChange={e => setNewGroup(g => ({ ...g, required: e.target.checked }))} />
              Required
            </label>
          </div>
          <Button size="sm" variant="primary" loading={loading} onClick={addGroup}>Add Group</Button>
        </div>

        <Button variant="outline" className="w-full" onClick={onClose}>Done</Button>
      </div>
    </Modal>
  );
}
