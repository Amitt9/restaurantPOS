// pages/admin/ConfigPage.tsx

import React, { useEffect, useState } from "react";
import { adminConfigService } from "@/services/endpoints";
import { Button, Input, Spinner, Toast, Card } from "@/components/ui";
import type { RestaurantConfig } from "@/types";

export default function ConfigPage() {
  const [config,  setConfig]  = useState<RestaurantConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving,  setSaving]  = useState(false);
  const [toast,   setToast]   = useState<string | null>(null);
  const [form,    setForm]    = useState<Partial<RestaurantConfig>>({});

  useEffect(() => {
    adminConfigService.get()
      .then(c => { setConfig(c); setForm(c); })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const f = (k: keyof RestaurantConfig, v: string | number) => setForm(p => ({ ...p, [k]: v }));

  async function handleSave() {
    setSaving(true);
    try {
      const updated = await adminConfigService.update(form);
      setConfig(updated); setForm(updated);
      setToast("Settings saved");
    } catch { setToast("Failed to save"); }
    finally { setSaving(false); }
  }

  if (loading) return <div className="flex items-center justify-center h-64"><Spinner size={28} className="text-brand" /></div>;

  const c = form;

  return (
    <div className="p-6 max-w-3xl">
      <h1 className="text-xl font-bold text-gray-900 mb-6">Restaurant Settings</h1>

      <div className="space-y-6">
        {/* Basic info */}
        <Card>
          <h2 className="text-sm font-semibold text-gray-700 mb-4">Basic Information</h2>
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2"><Input label="Restaurant Name *" value={c.name ?? ""} onChange={e => f("name", e.target.value)} /></div>
            <div className="col-span-2"><Input label="Address" value={c.address ?? ""} onChange={e => f("address", e.target.value)} /></div>
            <Input label="Phone" value={c.phone ?? ""} onChange={e => f("phone", e.target.value)} />
            <Input label="Email" type="email" value={c.email ?? ""} onChange={e => f("email", e.target.value)} />
          </div>
        </Card>

        {/* GST / Legal */}
        <Card>
          <h2 className="text-sm font-semibold text-gray-700 mb-4">GST & Legal</h2>
          <div className="grid grid-cols-2 gap-4">
            <Input label="GSTIN" placeholder="22AAAAA0000A1Z5" value={c.gstin ?? ""} onChange={e => f("gstin", e.target.value)} />
            <Input label="FSSAI Number" value={c.fssaiNumber ?? ""} onChange={e => f("fssaiNumber", e.target.value)} />
            <Input label="HSN/SAC Code" value={c.hsnCode ?? "996331"} onChange={e => f("hsnCode", e.target.value)} />
            <Input label="Financial Year" placeholder="24-25" value={c.currentFy ?? ""} onChange={e => f("currentFy", e.target.value)} />
            <Input label="Invoice Prefix" value={c.invoicePrefix ?? "RMS"} onChange={e => f("invoicePrefix", e.target.value)} />
            <Input label="CGST Rate (%)" type="number" step="0.5" min="0" max="14" value={c.cgstRate ?? 2.5} onChange={e => f("cgstRate", +e.target.value)} />
            <Input label="SGST Rate (%)" type="number" step="0.5" min="0" max="14" value={c.sgstRate ?? 2.5} onChange={e => f("sgstRate", +e.target.value)} />
            <Input label="Service Charge (%)" type="number" step="0.5" min="0" max="20" value={c.serviceCharge ?? 0} onChange={e => f("serviceCharge", +e.target.value)} />
          </div>
        </Card>

        {/* Invoice counter preview */}
        {config && (
          <Card>
            <h2 className="text-sm font-semibold text-gray-700 mb-3">Invoice Numbering</h2>
            <div className="flex items-center gap-2 text-sm text-gray-600">
              <span>Next invoice:</span>
              <code className="bg-gray-100 px-2 py-0.5 rounded font-mono text-brand font-semibold">
                {config.invoicePrefix}/{config.currentFy}/{String(config.invoiceCounter + 1).padStart(4,"0")}
              </code>
            </div>
          </Card>
        )}

        <div className="flex gap-3">
          <Button variant="primary" loading={saving} onClick={handleSave}>Save Changes</Button>
        </div>
      </div>

      {toast && <Toast msg={toast} type={toast.includes("Failed") ? "error" : "success"} onDone={() => setToast(null)} />}
    </div>
  );
}
