import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuthStore } from "@/store/authStore";
import {
  useAdminUsers, useCreateUser, useUpdateUser,
  useAdminTables, useCreateTable, useUpdateTable,
  useMenu, useAdminMenuCreate, useAdminMenuUpdate, useAdminMenuDelete,
  useAdminConfig, useUpdateConfig,
  useAuditLog,
} from "@/hooks/useQueries";
import { Button, Badge, Card, Input, Select, Modal, StatCard, EmptyState, Spinner } from "@/components/ui";
import { fmt, fmtDate } from "@/hooks/useMoney";
import type { User, RestaurantConfig, MenuItem } from "@/types";

type Tab = "tables" | "menu" | "users" | "config" | "audit";

export default function AdminPage() {
  const [tab, setTab] = useState<Tab>("tables");
  const { user }      = useAuthStore();
  const navigate      = useNavigate();

  const isOwner = user?.role === "OWNER";

  return (
    <div style={{ minHeight: "100vh", background: "var(--color-background-tertiary)", fontFamily: "var(--font-sans)" }}>
      {/* Header */}
      <div style={{ background: "var(--color-background-primary)", borderBottom: "0.5px solid var(--color-border-tertiary)",
        padding: "0 24px", display: "flex", alignItems: "center", height: 48, gap: 16 }}>
        <button onClick={() => navigate("/")} style={{ background: "none", border: "none", cursor: "pointer",
          fontSize: 13, color: "var(--color-text-secondary)", fontFamily: "inherit", padding: 0 }}>← POS</button>
        <span style={{ fontWeight: 600, fontSize: 15, color: "#1A56A0" }}>Admin Panel</span>
        <span style={{ flex: 1 }} />
        <span style={{ fontSize: 12, color: "var(--color-text-secondary)" }}>{user?.name} · {user?.role}</span>
      </div>

      {/* Tabs */}
      <div style={{ background: "var(--color-background-primary)", borderBottom: "0.5px solid var(--color-border-tertiary)",
        padding: "0 24px", display: "flex", gap: 0 }}>
        {([
          { key: "tables", label: "Tables" },
          { key: "menu",   label: "Menu" },
          ...(isOwner ? [{ key: "users", label: "Users" }] : []),
          { key: "config", label: "Config" },
          { key: "audit",  label: "Audit Log" },
        ] as { key: Tab; label: string }[]).map(t => (
          <button key={t.key} onClick={() => setTab(t.key)}
            style={{
              padding: "12px 18px", fontSize: 13, fontWeight: 500, fontFamily: "inherit",
              background: "none", border: "none", cursor: "pointer",
              borderBottom: tab === t.key ? "2px solid #1A56A0" : "2px solid transparent",
              color: tab === t.key ? "#1A56A0" : "var(--color-text-secondary)",
            }}>{t.label}</button>
        ))}
      </div>

      {/* Tab content */}
      <div style={{ padding: 24, maxWidth: 1100, margin: "0 auto" }}>
        {tab === "tables" && <TablesTab />}
        {tab === "menu"   && <MenuTab />}
        {tab === "users"  && isOwner && <UsersTab />}
        {tab === "config" && <ConfigTab />}
        {tab === "audit"  && <AuditTab />}
      </div>
    </div>
  );
}

// ── Tables Tab ─────────────────────────────────────────────────────
function TablesTab() {
  const { data: tables = [], isLoading } = useAdminTables();
  const createTable = useCreateTable();
  const updateTable = useUpdateTable();
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm]       = useState({ number: "", label: "", section: "", capacity: "4" });

  if (isLoading) return <Spinner />;

  const sections = [...new Set(tables.map(t => t.section).filter(Boolean))];

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 500 }}>Tables</h2>
          <p style={{ margin: "4px 0 0", fontSize: 13, color: "var(--color-text-secondary)" }}>
            {tables.filter(t => t.active !== false).length} active tables
          </p>
        </div>
        <Button variant="primary" onClick={() => setShowAdd(true)}>+ Add Table</Button>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 12 }}>
        {tables.map(t => (
          <Card key={t.id}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8 }}>
              <div>
                <div style={{ fontWeight: 500, fontSize: 15 }}>T{t.number} {t.label ? `· ${t.label}` : ""}</div>
                {t.section && <div style={{ fontSize: 12, color: "var(--color-text-secondary)" }}>{t.section}</div>}
              </div>
              <Badge color={t.active === false ? "red" : "green"}>
                {t.active === false ? "Inactive" : "Active"}
              </Badge>
            </div>
            <div style={{ fontSize: 12, color: "var(--color-text-secondary)", marginBottom: 10 }}>
              Capacity: {t.capacity ?? 4}
            </div>
            <div style={{ display: "flex", gap: 6 }}>
              <Button size="sm" variant="secondary"
                onClick={() => updateTable.mutate({ id: t.id, data: { active: !(t.active !== false) } })}>
                {t.active === false ? "Activate" : "Deactivate"}
              </Button>
            </div>
          </Card>
        ))}
      </div>

      {showAdd && (
        <Modal title="Add Table" onClose={() => setShowAdd(false)}>
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <Input label="Table Number" type="number" value={form.number} onChange={e => setForm(f => ({ ...f, number: e.target.value }))} />
            <Input label="Label (optional)" placeholder="e.g. VIP 1" value={form.label} onChange={e => setForm(f => ({ ...f, label: e.target.value }))} />
            <Input label="Section (optional)" placeholder="e.g. Ground Floor" value={form.section} onChange={e => setForm(f => ({ ...f, section: e.target.value }))} />
            <Input label="Capacity" type="number" value={form.capacity} onChange={e => setForm(f => ({ ...f, capacity: e.target.value }))} />
            <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
              <Button variant="secondary" style={{ flex: 1 }} onClick={() => setShowAdd(false)}>Cancel</Button>
              <Button variant="primary" style={{ flex: 1 }} loading={createTable.isPending}
                onClick={async () => {
                  await createTable.mutateAsync({ number: +form.number, label: form.label || undefined, section: form.section || undefined, capacity: +form.capacity });
                  setShowAdd(false); setForm({ number: "", label: "", section: "", capacity: "4" });
                }}>Add Table</Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

// ── Menu Tab ───────────────────────────────────────────────────────
function MenuTab() {
  const { data: menuData = {}, isLoading } = useMenu();
  const createItem = useAdminMenuCreate();
  const updateItem = useAdminMenuUpdate();
  const deleteItem = useAdminMenuDelete();
  const [showAdd,  setShowAdd]  = useState(false);
  const [editItem, setEditItem] = useState<MenuItem | null>(null);
  const [search,   setSearch]   = useState("");

  const allItems: MenuItem[] = Object.values(menuData).flat();
  const filtered = search ? allItems.filter(i => i.name.toLowerCase().includes(search.toLowerCase())) : allItems;

  const CATS = ["Starters","Main Course","Breads","Rice","Beverages","Desserts"];

  if (isLoading) return <Spinner />;

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 500 }}>Menu</h2>
          <p style={{ margin: "4px 0 0", fontSize: 13, color: "var(--color-text-secondary)" }}>
            {allItems.length} items · {allItems.filter(i => !i.available).length} unavailable
          </p>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <input placeholder="Search items..." value={search} onChange={e => setSearch(e.target.value)}
            style={{ padding: "6px 12px", fontSize: 13, borderRadius: 8, border: "0.5px solid var(--color-border-secondary)",
              background: "var(--color-background-primary)", color: "var(--color-text-primary)", fontFamily: "inherit" }} />
          <Button variant="primary" onClick={() => setShowAdd(true)}>+ Add Item</Button>
        </div>
      </div>

      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
        <thead>
          <tr style={{ background: "var(--color-background-secondary)" }}>
            {["Name","Category","Price","Veg","Status","Actions"].map(h => (
              <th key={h} style={{ padding: "8px 12px", textAlign: "left", fontWeight: 500, fontSize: 12,
                color: "var(--color-text-secondary)", borderBottom: "0.5px solid var(--color-border-tertiary)" }}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {filtered.map((item, i) => (
            <tr key={item.id} style={{ background: i % 2 === 0 ? "var(--color-background-primary)" : "var(--color-background-secondary)" }}>
              <td style={{ padding: "8px 12px", borderBottom: "0.5px solid var(--color-border-tertiary)" }}>
                <span style={{ fontWeight: 500 }}>{item.name}</span>
                {item.isSpecial && <Badge color="amber" >Special</Badge>}
              </td>
              <td style={{ padding: "8px 12px", borderBottom: "0.5px solid var(--color-border-tertiary)", color: "var(--color-text-secondary)" }}>{item.category}</td>
              <td style={{ padding: "8px 12px", borderBottom: "0.5px solid var(--color-border-tertiary)", fontWeight: 500 }}>{fmt(item.pricePaise)}</td>
              <td style={{ padding: "8px 12px", borderBottom: "0.5px solid var(--color-border-tertiary)" }}>
                <span style={{ fontSize: 14 }}>{item.isVeg !== false ? "🟢" : "🔴"}</span>
              </td>
              <td style={{ padding: "8px 12px", borderBottom: "0.5px solid var(--color-border-tertiary)" }}>
                <Badge color={item.available ? "green" : "red"}>{item.available ? "Available" : "86'd"}</Badge>
              </td>
              <td style={{ padding: "8px 12px", borderBottom: "0.5px solid var(--color-border-tertiary)" }}>
                <div style={{ display: "flex", gap: 4 }}>
                  <Button size="sm" variant="secondary" onClick={() => setEditItem(item)}>Edit</Button>
                  <Button size="sm" variant={item.available ? "warning" : "success"}
                    onClick={() => updateItem.mutate({ id: item.id, data: { available: !item.available } })}>
                    {item.available ? "86" : "Restore"}
                  </Button>
                  <Button size="sm" variant="danger"
                    onClick={() => { if (confirm(`Remove ${item.name}?`)) deleteItem.mutate(item.id); }}>Del</Button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {(showAdd || editItem) && (
        <ItemFormModal
          item={editItem}
          categories={CATS}
          onClose={() => { setShowAdd(false); setEditItem(null); }}
          onSave={async data => {
            if (editItem) await updateItem.mutateAsync({ id: editItem.id, data });
            else await createItem.mutateAsync(data);
            setShowAdd(false); setEditItem(null);
          }}
          loading={createItem.isPending || updateItem.isPending}
        />
      )}
    </div>
  );
}

function ItemFormModal({ item, categories, onClose, onSave, loading }: {
  item: MenuItem | null; categories: string[];
  onClose: () => void; onSave: (d: Partial<MenuItem>) => Promise<void>; loading: boolean;
}) {
  const [form, setForm] = useState({
    name:      item?.name ?? "",
    category:  item?.category ?? categories[0],
    price:     item ? String(item.pricePaise / 100) : "",
    isVeg:     item?.isVeg !== false,
    available: item?.available ?? true,
    description: item?.description ?? "",
    isSpecial: item?.isSpecial ?? false,
  });
  const f = (k: string, v: string | boolean) => setForm(p => ({ ...p, [k]: v }));

  return (
    <Modal title={item ? `Edit — ${item.name}` : "Add Menu Item"} onClose={onClose}>
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <Input label="Name *" value={form.name} onChange={e => f("name", e.target.value)} />
        <Select label="Category *" value={form.category} onChange={e => f("category", e.target.value)}
          options={categories.map(c => ({ value: c, label: c }))} />
        <Input label="Price (₹) *" type="number" value={form.price} onChange={e => f("price", e.target.value)} />
        <Input label="Description" value={form.description} onChange={e => f("description", e.target.value)} />
        <div style={{ display: "flex", gap: 16 }}>
          {([["isVeg","Vegetarian"],["available","Available"],["isSpecial","Today's Special"]] as [string,string][]).map(([key,lbl]) => (
            <label key={key} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, cursor: "pointer" }}>
              <input type="checkbox" checked={form[key as keyof typeof form] as boolean} onChange={e => f(key, e.target.checked)} />
              {lbl}
            </label>
          ))}
        </div>
        <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
          <Button variant="secondary" style={{ flex: 1 }} onClick={onClose}>Cancel</Button>
          <Button variant="primary" style={{ flex: 1 }} loading={loading}
            onClick={() => onSave({ name: form.name, category: form.category, pricePaise: Math.round(+form.price * 100),
              isVeg: form.isVeg, available: form.available, description: form.description || undefined, isSpecial: form.isSpecial })}>
            {item ? "Update" : "Add Item"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

// ── Users Tab ──────────────────────────────────────────────────────
function UsersTab() {
  const { data: users = [], isLoading } = useAdminUsers();
  const createUser = useCreateUser();
  const updateUser = useUpdateUser();
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm]       = useState({ email: "", password: "", name: "", role: "OPERATOR" });
  const f = (k: string, v: string) => setForm(p => ({ ...p, [k]: v }));

  if (isLoading) return <Spinner />;

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <h2 style={{ margin: 0, fontSize: 18, fontWeight: 500 }}>Staff Accounts</h2>
        <Button variant="primary" onClick={() => setShowAdd(true)}>+ Add User</Button>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: 12 }}>
        {users.map(u => (
          <Card key={u.id}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
              <div>
                <div style={{ fontWeight: 500 }}>{u.name}</div>
                <div style={{ fontSize: 12, color: "var(--color-text-secondary)" }}>{u.email}</div>
              </div>
              <Badge color={u.role === "OWNER" ? "purple" : u.role === "MANAGER" ? "blue" : "gray"}>{u.role}</Badge>
            </div>
            <div style={{ fontSize: 11, color: "var(--color-text-tertiary)", marginBottom: 10 }}>
              {u.lastLoginAt ? `Last login: ${fmtDate(u.lastLoginAt)}` : "Never logged in"}
            </div>
            <div style={{ display: "flex", gap: 6 }}>
              {(["OPERATOR","MANAGER","OWNER"] as const).map(r => (
                <Button key={r} size="sm" variant={u.role === r ? "primary" : "secondary"}
                  onClick={() => updateUser.mutate({ id: u.id, data: { role: r } })}>{r[0]}</Button>
              ))}
              <Button size="sm" variant={u.active ? "warning" : "success"}
                onClick={() => updateUser.mutate({ id: u.id, data: { active: !u.active } })}>
                {u.active ? "Disable" : "Enable"}
              </Button>
            </div>
          </Card>
        ))}
      </div>

      {showAdd && (
        <Modal title="Add Staff Account" onClose={() => setShowAdd(false)}>
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <Input label="Full Name" value={form.name} onChange={e => f("name", e.target.value)} />
            <Input label="Email" type="email" value={form.email} onChange={e => f("email", e.target.value)} />
            <Input label="Password (min 8 chars)" type="password" value={form.password} onChange={e => f("password", e.target.value)} />
            <Select label="Role" value={form.role} onChange={e => f("role", e.target.value)}
              options={[{value:"OPERATOR",label:"Operator"},{value:"MANAGER",label:"Manager"},{value:"OWNER",label:"Owner"}]} />
            <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
              <Button variant="secondary" style={{ flex: 1 }} onClick={() => setShowAdd(false)}>Cancel</Button>
              <Button variant="primary" style={{ flex: 1 }} loading={createUser.isPending}
                onClick={async () => {
                  await createUser.mutateAsync({ email: form.email, password: form.password, name: form.name, role: form.role });
                  setShowAdd(false); setForm({ email: "", password: "", name: "", role: "OPERATOR" });
                }}>Create Account</Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

// ── Config Tab ─────────────────────────────────────────────────────
function ConfigTab() {
  const { data: config, isLoading } = useAdminConfig();
  const updateConfig = useUpdateConfig();
  const [saved, setSaved] = useState(false);
  const [form, setForm]   = useState<Partial<RestaurantConfig>>({});
  const f = (k: keyof RestaurantConfig, v: string | number) => setForm(p => ({ ...p, [k]: v }));

  if (isLoading) return <Spinner />;
  const c = { ...config, ...form };

  return (
    <div style={{ maxWidth: 640 }}>
      <h2 style={{ margin: "0 0 20px", fontSize: 18, fontWeight: 500 }}>Restaurant Settings</h2>
      <Card>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
          <Input label="Restaurant Name" value={c.name ?? ""} onChange={e => f("name", e.target.value)} />
          <Input label="Phone" value={c.phone ?? ""} onChange={e => f("phone", e.target.value)} />
          <div style={{ gridColumn: "1/-1" }}>
            <Input label="Address" value={c.address ?? ""} onChange={e => f("address", e.target.value)} />
          </div>
          <Input label="Email" value={c.email ?? ""} onChange={e => f("email", e.target.value)} />
          <Input label="GSTIN" placeholder="22AAAAA0000A1Z5" value={c.gstin ?? ""} onChange={e => f("gstin", e.target.value)} />
          <Input label="FSSAI Number" value={c.fssaiNumber ?? ""} onChange={e => f("fssaiNumber", e.target.value)} />
          <Input label="HSN/SAC Code" value={c.hsnCode ?? "996331"} onChange={e => f("hsnCode", e.target.value)} />
          <Input label="Invoice Prefix" value={c.invoicePrefix ?? "RMS"} onChange={e => f("invoicePrefix", e.target.value)} />
          <Input label="Financial Year" placeholder="24-25" value={c.currentFy ?? ""} onChange={e => f("currentFy", e.target.value)} />
          <Input label="CGST Rate (%)" type="number" step="0.5" value={c.cgstRate ?? 2.5} onChange={e => f("cgstRate", +e.target.value)} />
          <Input label="SGST Rate (%)" type="number" step="0.5" value={c.sgstRate ?? 2.5} onChange={e => f("sgstRate", +e.target.value)} />
          <Input label="Service Charge (%)" type="number" step="0.5" value={c.serviceCharge ?? 0} onChange={e => f("serviceCharge", +e.target.value)} />
        </div>
        <div style={{ marginTop: 20, display: "flex", gap: 8, alignItems: "center" }}>
          <Button variant="primary" loading={updateConfig.isPending}
            onClick={async () => {
              await updateConfig.mutateAsync(form);
              setForm({}); setSaved(true); setTimeout(() => setSaved(false), 2000);
            }}>Save Changes</Button>
          {saved && <span style={{ fontSize: 12, color: "#27500A" }}>✓ Saved</span>}
        </div>
      </Card>

      {config && (
        <div style={{ marginTop: 16 }}>
          <Card>
            <div style={{ fontSize: 13, fontWeight: 500, marginBottom: 8 }}>Invoice counter</div>
            <div style={{ fontSize: 12, color: "var(--color-text-secondary)" }}>
              Next invoice: <b>{config.invoicePrefix}/{config.currentFy}/{String(config.invoiceCounter + 1).padStart(4,"0")}</b>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}

// ── Audit Tab ──────────────────────────────────────────────────────
function AuditTab() {
  const [page,    setPage]    = useState(0);
  const [action,  setAction]  = useState("");
  const { data, isLoading }   = useAuditLog({ action: action || undefined, limit: 50, offset: page * 50 });
  const rows = data?.rows ?? [];
  const total = data?.total ?? 0;

  const ACTION_COLORS: Record<string, "blue"|"green"|"amber"|"red"|"gray"> = {
    SESSION_OPENED: "green", SESSION_BILLED: "blue", SESSION_CLEARED: "amber",
    ORDER_ITEM_ADDED: "green", ORDER_ITEM_DELETED: "red", ORDER_ITEM_CHANGED: "amber",
    MENU_ITEM_CREATED: "green", MENU_ITEM_UPDATED: "blue", MENU_ITEM_DELETED: "red",
    USER_LOGIN: "blue", USER_CREATED: "green", USER_UPDATED: "amber",
    TABLE_CREATED: "green", TABLE_UPDATED: "blue", TABLE_DELETED: "red",
    CONFIG_UPDATED: "blue",
  };

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 500 }}>Audit Log</h2>
          <p style={{ margin: "4px 0 0", fontSize: 13, color: "var(--color-text-secondary)" }}>{total} events</p>
        </div>
        <select value={action} onChange={e => { setAction(e.target.value); setPage(0); }}
          style={{ padding: "6px 12px", fontSize: 13, borderRadius: 8, border: "0.5px solid var(--color-border-secondary)",
            background: "var(--color-background-primary)", color: "var(--color-text-primary)", fontFamily: "inherit" }}>
          <option value="">All actions</option>
          {Object.keys(ACTION_COLORS).map(a => <option key={a} value={a}>{a.replace(/_/g," ")}</option>)}
        </select>
      </div>

      {isLoading ? <Spinner /> : (
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
          <thead>
            <tr style={{ background: "var(--color-background-secondary)" }}>
              {["Time","User","Action","Resource","IP"].map(h => (
                <th key={h} style={{ padding: "8px 10px", textAlign: "left", fontWeight: 500,
                  color: "var(--color-text-secondary)", borderBottom: "0.5px solid var(--color-border-tertiary)" }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.id} style={{ background: i % 2 === 0 ? "var(--color-background-primary)" : "var(--color-background-secondary)" }}>
                <td style={{ padding: "7px 10px", borderBottom: "0.5px solid var(--color-border-tertiary)", color: "var(--color-text-secondary)", whiteSpace: "nowrap" }}>
                  {new Date(r.createdAt).toLocaleString("en-IN")}
                </td>
                <td style={{ padding: "7px 10px", borderBottom: "0.5px solid var(--color-border-tertiary)" }}>
                  {r.userEmail ?? <span style={{ color: "var(--color-text-tertiary)" }}>system</span>}
                </td>
                <td style={{ padding: "7px 10px", borderBottom: "0.5px solid var(--color-border-tertiary)" }}>
                  <Badge color={ACTION_COLORS[r.action] ?? "gray"}>{r.action.replace(/_/g," ")}</Badge>
                </td>
                <td style={{ padding: "7px 10px", borderBottom: "0.5px solid var(--color-border-tertiary)", color: "var(--color-text-secondary)" }}>
                  {r.resourceType} {r.resourceId ? `#${r.resourceId.slice(0,8)}` : ""}
                </td>
                <td style={{ padding: "7px 10px", borderBottom: "0.5px solid var(--color-border-tertiary)", color: "var(--color-text-tertiary)" }}>
                  {r.ipAddress ?? "-"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {total > 50 && (
        <div style={{ display: "flex", gap: 8, justifyContent: "center", marginTop: 16 }}>
          <Button size="sm" variant="secondary" disabled={page === 0} onClick={() => setPage(p => p - 1)}>← Prev</Button>
          <span style={{ fontSize: 13, color: "var(--color-text-secondary)", alignSelf: "center" }}>
            Page {page + 1} of {Math.ceil(total / 50)}
          </span>
          <Button size="sm" variant="secondary" disabled={(page + 1) * 50 >= total} onClick={() => setPage(p => p + 1)}>Next →</Button>
        </div>
      )}
    </div>
  );
}
