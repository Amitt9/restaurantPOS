// pages/admin/UsersPage.tsx

import React, { useEffect, useState } from "react";
import { adminUsersService } from "@/services/endpoints";
import { Button, Badge, Card, Input, Select, Modal, Spinner, Toast } from "@/components/ui";
import { fmtDateTime } from "@/lib/money";
import type { User, UserRole } from "@/types";

const ROLES: UserRole[] = ["OWNER","MANAGER","OPERATOR"];
const roleBadge: Record<UserRole, "purple"|"blue"|"gray"> = { OWNER:"purple", MANAGER:"blue", OPERATOR:"gray" };

export default function UsersPage() {
  const [users,   setUsers]   = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [toast,   setToast]   = useState<string | null>(null);
  const [saving,  setSaving]  = useState(false);
  const [form, setForm] = useState({ name:"", email:"", password:"", role:"OPERATOR" });

  useEffect(() => { load(); }, []);

  async function load() {
    try { setUsers(await adminUsersService.list()); }
    finally { setLoading(false); }
  }

  async function handleCreate() {
    setSaving(true);
    try {
      await adminUsersService.create({ name: form.name, email: form.email, password: form.password, role: form.role });
      await load(); setShowAdd(false);
      setToast("User created"); setForm({ name:"", email:"", password:"", role:"OPERATOR" });
    } catch (e: unknown) {
      setToast((e as { response?: { data?: { error?: string } } })?.response?.data?.error ?? "Failed to create user");
    } finally { setSaving(false); }
  }

  async function toggleActive(u: User) {
    try { await adminUsersService.update(u.id, { active: !u.active }); await load(); }
    catch { setToast("Failed to update user"); }
  }

  async function changeRole(u: User, role: UserRole) {
    try { await adminUsersService.update(u.id, { role }); await load(); setToast("Role updated"); }
    catch { setToast("Failed to update role"); }
  }

  if (loading) return <div className="flex items-center justify-center h-64"><Spinner size={28} className="text-brand" /></div>;

  return (
    <div className="p-6 max-w-5xl">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Staff Accounts</h1>
          <p className="text-sm text-gray-500 mt-0.5">{users.filter(u => u.active !== false).length} active accounts</p>
        </div>
        <Button variant="primary" onClick={() => setShowAdd(true)} icon={<span>+</span>}>Add User</Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {users.map(u => (
          <Card key={u.id} className={u.active === false ? "opacity-60" : ""}>
            <div className="flex items-start justify-between mb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-brand/10 flex items-center justify-center text-brand font-bold text-sm">
                  {u.name.charAt(0).toUpperCase()}
                </div>
                <div>
                  <div className="font-semibold text-sm text-gray-900">{u.name}</div>
                  <div className="text-xs text-gray-400 truncate max-w-[140px]">{u.email}</div>
                </div>
              </div>
              <Badge color={roleBadge[u.role]}>{u.role}</Badge>
            </div>

            <div className="text-xs text-gray-400 mb-3">
              {u.lastLoginAt ? `Last login: ${fmtDateTime(u.lastLoginAt)}` : "Never logged in"}
            </div>

            {/* Role switcher */}
            <div className="flex gap-1 mb-3">
              {ROLES.map(r => (
                <button
                  key={r}
                  onClick={() => u.role !== r && changeRole(u, r)}
                  className={`flex-1 py-1 text-[10px] font-semibold rounded-md border transition-colors ${
                    u.role === r
                      ? "bg-brand text-white border-brand"
                      : "bg-white text-gray-500 border-gray-200 hover:border-brand/50"
                  }`}
                >
                  {r[0] + r.slice(1).toLowerCase()}
                </button>
              ))}
            </div>

            <Button
              size="sm"
              variant={u.active === false ? "success" : "warning"}
              className="w-full"
              onClick={() => toggleActive(u)}
            >
              {u.active === false ? "Enable Account" : "Disable Account"}
            </Button>
          </Card>
        ))}
      </div>

      {showAdd && (
        <Modal title="Create Staff Account" onClose={() => setShowAdd(false)}>
          <div className="space-y-4">
            <Input label="Full Name *"  value={form.name}     onChange={e => setForm(f => ({ ...f, name: e.target.value }))} />
            <Input label="Email *"      type="email" value={form.email}    onChange={e => setForm(f => ({ ...f, email: e.target.value }))} autoComplete="off" />
            <Input label="Password * (min 8 chars)" type="password" value={form.password} onChange={e => setForm(f => ({ ...f, password: e.target.value }))} autoComplete="new-password" />
            <Select label="Role" value={form.role} onChange={e => setForm(f => ({ ...f, role: e.target.value }))}
              options={[{value:"OPERATOR",label:"Operator"},{value:"MANAGER",label:"Manager"},{value:"OWNER",label:"Owner"}]} />
            <div className="flex gap-3 pt-1">
              <Button variant="outline" className="flex-1" onClick={() => setShowAdd(false)}>Cancel</Button>
              <Button variant="primary" className="flex-1" loading={saving} onClick={handleCreate}>Create Account</Button>
            </div>
          </div>
        </Modal>
      )}

      {toast && <Toast msg={toast} type={toast.includes("Failed") ? "error" : "success"} onDone={() => setToast(null)} />}
    </div>
  );
}
