/**
 * packages/shared/src/validators.ts  — v2 (Production)
 *
 * Zod schemas for every API request + response shape.
 * Fully backward-compatible — all v1 exports still present.
 * New exports added at the bottom of each section.
 */

import { z } from "zod";

// ─── Money helpers ────────────────────────────────────────────────

export const formatINR = (paise: number): string =>
  "₹" + (paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 0 });

export const calcGST = (subtotalPaise: number) => Math.round(subtotalPaise * 0.05);

export const calcTotals = (subtotalPaise: number) => {
  const gst = calcGST(subtotalPaise);
  return { subtotalPaise, gstPaise: gst, grandTotalPaise: subtotalPaise + gst };
};

export const calcSplitGST = (subtotalPaise: number, cgstRate = 2.5, sgstRate = 2.5) => {
  const cgst  = Math.round(subtotalPaise * cgstRate / 100);
  const sgst  = Math.round(subtotalPaise * sgstRate / 100);
  return { subtotalPaise, cgstPaise: cgst, sgstPaise: sgst, grandTotalPaise: subtotalPaise + cgst + sgst };
};

// ─── Auth schemas ─────────────────────────────────────────────────

export const LoginSchema = z.object({
  email:    z.string().email(),
  password: z.string().min(6),
});

export const RefreshSchema = z.object({
  refreshToken: z.string().min(10),
});

export const UserSchema = z.object({
  id:          z.string().uuid(),
  email:       z.string().email(),
  name:        z.string(),
  role:        z.enum(["OWNER","MANAGER","OPERATOR"]),
  active:      z.boolean(),
  lastLoginAt: z.string().nullable(),
  createdAt:   z.string(),
});
export type User = z.infer<typeof UserSchema>;

export const AuthResponseSchema = z.object({
  accessToken:  z.string(),
  refreshToken: z.string(),
  user:         UserSchema.pick({ id:true, email:true, name:true, role:true }),
});
export type AuthResponse = z.infer<typeof AuthResponseSchema>;

// ─── Restaurant config schema ─────────────────────────────────────

export const RestaurantConfigSchema = z.object({
  id:             z.number(),
  name:           z.string(),
  address:        z.string().nullable(),
  phone:          z.string().nullable(),
  email:          z.string().nullable(),
  gstin:          z.string().nullable(),
  fssaiNumber:    z.string().nullable(),
  hsnCode:        z.string().nullable(),
  invoicePrefix:  z.string(),
  currentFy:      z.string(),
  invoiceCounter: z.number(),
  cgstRate:       z.number(),
  sgstRate:       z.number(),
  serviceCharge:  z.number(),
  logoUrl:        z.string().nullable(),
  updatedAt:      z.string(),
});
export type RestaurantConfig = z.infer<typeof RestaurantConfigSchema>;

// ─── Request validators (backward-compatible + new) ───────────────

export const SeatTableSchema = z.object({
  tableId:       z.number().int().min(1),
  customerPhone: z.string().max(15).optional(),
});

export const AddItemSchema = z.object({
  menuItemId:         z.number().int().positive(),
  qty:                z.number().int().min(1).max(99).default(1),
  modifierSelections: z.array(z.object({
    groupId:   z.number().int(),
    optionId:  z.number().int(),
    name:      z.string(),
    priceDelta: z.number().int(),
  })).optional(),
  note: z.string().max(200).optional(),
});

export const ChangeQtySchema = z.object({
  delta:   z.number().int().min(-99).max(99).refine(d => d !== 0),
  version: z.number().int().min(0),
});

export const BillSessionSchema = z.object({
  paymentMode:   z.enum(["cash","upi","card","other"]).default("cash"),
  version:       z.number().int().min(0),
  discountPaise: z.number().int().min(0).default(0),
  customerPhone: z.string().max(15).optional(),
});

export const ToggleAvailabilitySchema = z.object({
  available: z.boolean(),
});

// ─── Table summary ────────────────────────────────────────────────

export const TableSummarySchema = z.object({
  id:             z.number(),
  number:         z.number(),
  label:          z.string().nullable().optional(),
  section:        z.string().nullable().optional(),
  capacity:       z.number().optional(),
  posX:           z.number().optional(),
  posY:           z.number().optional(),
  status:         z.enum(["empty","occupied","billed"]),
  seatedAt:       z.string().nullable(),
  itemCount:      z.number(),
  grandTotalPaise: z.number(),
  sessionId:      z.string().uuid().nullable(),
});
export type TableSummary = z.infer<typeof TableSummarySchema>;

// ─── Modifier schemas ─────────────────────────────────────────────

export const ModifierOptionSchema = z.object({
  id:              z.number(),
  groupId:         z.number(),
  name:            z.string(),
  priceDeltaPaise: z.number(),
  sortOrder:       z.number(),
});
export type ModifierOption = z.infer<typeof ModifierOptionSchema>;

export const ModifierGroupSchema = z.object({
  id:            z.number(),
  menuItemId:    z.number(),
  name:          z.string(),
  required:      z.boolean(),
  maxSelections: z.number(),
  sortOrder:     z.number(),
  options:       z.array(ModifierOptionSchema),
});
export type ModifierGroup = z.infer<typeof ModifierGroupSchema>;

// ─── Order item ───────────────────────────────────────────────────

export const OrderItemSchema = z.object({
  id:             z.string().uuid(),
  sessionId:      z.string().uuid(),
  menuItemId:     z.number(),
  menuItemName:   z.string(),
  qty:            z.number(),
  unitPricePaise: z.number(),
  lineTotalPaise: z.number(),
  version:        z.number(),
  addedAt:        z.string(),
  modifiers:      z.array(z.object({
    groupId:    z.number(),
    optionId:   z.number(),
    name:       z.string(),
    priceDelta: z.number(),
  })).optional(),
  note: z.string().nullable().optional(),
});
export type OrderItem = z.infer<typeof OrderItemSchema>;

// ─── Session detail ───────────────────────────────────────────────

export const SessionDetailSchema = z.object({
  id:              z.string().uuid(),
  tableId:         z.number(),
  tableNumber:     z.number(),
  status:          z.enum(["open","billed","cleared"]),
  version:         z.number(),
  openedAt:        z.string(),
  customerPhone:   z.string().nullable().optional(),
  items:           z.array(OrderItemSchema),
  subtotalPaise:   z.number(),
  gstPaise:        z.number(),
  grandTotalPaise: z.number(),
});
export type SessionDetail = z.infer<typeof SessionDetailSchema>;

// ─── Menu item (with modifiers) ───────────────────────────────────

export const MenuItemSchema = z.object({
  id:               z.number(),
  name:             z.string(),
  category:         z.string(),
  description:      z.string().nullable().optional(),
  pricePaise:       z.number(),
  imageUrl:         z.string().nullable().optional(),
  available:        z.boolean(),
  isSpecial:        z.boolean().optional(),
  specialPricePaise: z.number().nullable().optional(),
  isVeg:            z.boolean().optional(),
  sortOrder:        z.number(),
  modifierGroups:   z.array(ModifierGroupSchema).optional(),
});
export type MenuItem = z.infer<typeof MenuItemSchema>;

// ─── Bill (GST-split) ─────────────────────────────────────────────

export const BillSchema = z.object({
  id:                  z.string().uuid(),
  sessionId:           z.string().uuid(),
  invoiceNumber:       z.string().nullable(),
  tableNumber:         z.number(),
  customerPhone:       z.string().nullable().optional(),
  subtotalPaise:       z.number(),
  discountPaise:       z.number(),
  cgstPaise:           z.number(),
  sgstPaise:           z.number(),
  serviceChargePaise:  z.number(),
  grandTotalPaise:     z.number(),
  paymentMode:         z.string(),
  createdAt:           z.string(),
  paidAt:              z.string().nullable(),
  restaurant: z.object({
    name:     z.string(),
    address:  z.string().nullable(),
    phone:    z.string().nullable(),
    gstin:    z.string().nullable(),
    hsnCode:  z.string().nullable(),
    cgstRate: z.number(),
    sgstRate: z.number(),
  }).optional(),
  items: z.array(z.object({
    name:           z.string(),
    qty:            z.number(),
    unitPricePaise: z.number(),
    lineTotalPaise: z.number(),
  })).optional(),
});
export type Bill = z.infer<typeof BillSchema>;

// ─── KOT schema ───────────────────────────────────────────────────

export const KotSchema = z.object({
  id:          z.string().uuid(),
  sessionId:   z.string().uuid(),
  tableNumber: z.number(),
  items:       z.array(z.object({ name:z.string(), qty:z.number(), unitPricePaise:z.number() })),
  status:      z.enum(["pending","printed","cancelled"]),
  createdAt:   z.string(),
});
export type Kot = z.infer<typeof KotSchema>;

// ─── Report schemas ───────────────────────────────────────────────

export const DailyReportSchema = z.object({
  date:            z.string(),
  totalBills:      z.number(),
  totalCovers:     z.number(),
  subtotalPaise:   z.number(),
  gstPaise:        z.number(),
  grandTotalPaise: z.number(),
  avgBillPaise:    z.number(),
  topItems:        z.array(z.object({ name:z.string(), qty:z.number(), revenuePaise:z.number() })),
  byHour:          z.array(z.object({ hour:z.number(), bills:z.number(), revenuePaise:z.number() })),
  byPaymentMode:   z.array(z.object({ mode:z.string(), count:z.number(), revenuePaise:z.number() })),
  computedAt:      z.string(),
  cached:          z.boolean().optional(),
});
export type DailyReport = z.infer<typeof DailyReportSchema>;

// ─── Audit log schema ─────────────────────────────────────────────

export const AuditLogSchema = z.object({
  id:           z.string().uuid(),
  userId:       z.string().nullable(),
  userEmail:    z.string().nullable(),
  action:       z.string(),
  resourceType: z.string().nullable(),
  resourceId:   z.string().nullable(),
  oldValue:     z.unknown().nullable(),
  newValue:     z.unknown().nullable(),
  ipAddress:    z.string().nullable(),
  createdAt:    z.string(),
});
export type AuditLog = z.infer<typeof AuditLogSchema>;

// ─── WebSocket events ─────────────────────────────────────────────

export const WsEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("table_updated"),  payload: TableSummarySchema }),
  z.object({ type: z.literal("item_changed"),   payload: z.object({ sessionId:z.string().uuid(), item:OrderItemSchema }) }),
  z.object({ type: z.literal("session_billed"), payload: z.object({ sessionId:z.string().uuid(), tableId:z.number() }) }),
  z.object({ type: z.literal("table_cleared"),  payload: z.object({ tableId:z.number(), tableNumber:z.number() }) }),
]);
export type WsEvent = z.infer<typeof WsEventSchema>;

export const WsBatchSchema = z.array(WsEventSchema);
export type WsBatch = z.infer<typeof WsBatchSchema>;
