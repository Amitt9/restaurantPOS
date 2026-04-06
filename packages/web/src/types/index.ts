// types/index.ts — mirrors backend validators exactly

export type TableStatus   = "empty" | "occupied" | "billed";
export type SessionStatus = "open" | "billed" | "cleared";
export type UserRole      = "OWNER" | "MANAGER" | "OPERATOR";
export type PaymentMode   = "cash" | "upi" | "card" | "other";

export interface User {
  id: string; email: string; name: string; role: UserRole;
  active?: boolean; lastLoginAt?: string | null; createdAt?: string;
}
export interface AuthTokens { accessToken: string; refreshToken: string }
export interface AuthResponse extends AuthTokens { user: User }

export interface TableSummary {
  id: number; number: number; label?: string | null; section?: string | null;
  capacity?: number; posX?: number; posY?: number; active?: boolean;
  status: TableStatus; seatedAt: string | null;
  itemCount: number; grandTotalPaise: number; sessionId: string | null;
  updatedAt?: string;
}

export interface ModifierOption {
  id: number; groupId: number; name: string;
  priceDeltaPaise: number; sortOrder: number;
}
export interface ModifierGroup {
  id: number; menuItemId: number; name: string;
  required: boolean; maxSelections: number; sortOrder: number;
  options: ModifierOption[];
}
export interface MenuItem {
  id: number; name: string; category: string; description?: string | null;
  pricePaise: number; imageUrl?: string | null; available: boolean;
  isSpecial?: boolean; specialPricePaise?: number | null;
  isVeg?: boolean; sortOrder: number;
  modifierGroups?: ModifierGroup[];
}

export interface OrderItem {
  id: string; sessionId: string; menuItemId: number; menuItemName: string;
  qty: number; unitPricePaise: number; lineTotalPaise: number;
  version: number; addedAt: string; note?: string | null;
  modifiers?: { groupId: number; optionId: number; name: string; priceDelta: number }[];
}
export interface SessionDetail {
  id: string; tableId: number; tableNumber: number;
  status: SessionStatus; version: number; openedAt: string;
  customerPhone?: string | null;
  items: OrderItem[];
  subtotalPaise: number; gstPaise: number; grandTotalPaise: number;
}

export interface Bill {
  id: string; sessionId: string; invoiceNumber: string | null;
  tableNumber: number; customerPhone?: string | null;
  subtotalPaise: number; discountPaise: number;
  cgstPaise: number; sgstPaise: number; serviceChargePaise: number;
  grandTotalPaise: number; paymentMode: string;
  createdAt: string; paidAt: string | null;
  restaurant?: {
    name: string; address: string | null; phone: string | null;
    gstin: string | null; hsnCode: string | null;
    cgstRate: number; sgstRate: number;
  };
  items?: { name: string; qty: number; unitPricePaise: number; lineTotalPaise: number }[];
}

export interface RestaurantConfig {
  id: number; name: string; address: string | null; phone: string | null;
  email: string | null; gstin: string | null; fssaiNumber: string | null;
  hsnCode: string | null; invoicePrefix: string; currentFy: string;
  invoiceCounter: number; cgstRate: number; sgstRate: number;
  serviceCharge: number; logoUrl: string | null; updatedAt: string;
}

export interface DailyReport {
  date: string; totalBills: number; totalCovers: number;
  subtotalPaise: number; gstPaise: number; grandTotalPaise: number;
  avgBillPaise: number;
  topItems:      { name: string; qty: number; revenuePaise: number }[];
  byHour:        { hour: number; bills: number; revenuePaise: number }[];
  byPaymentMode: { mode: string; count: number; revenuePaise: number }[];
  computedAt: string; cached?: boolean;
}
export interface RangeReport {
  from: string; to: string; totalBills: number; totalCovers: number;
  subtotalPaise: number; gstPaise: number; grandTotalPaise: number; avgBillPaise: number;
  daily: { date: string; bills: number; revenuePaise: number; covers: number }[];
  monthly?: { month: string; bills: number; revenuePaise: number; covers: number }[];
}
export interface ItemReport {
  menuItemId: number; name: string; category: string;
  totalQty: number; totalRevenue: number; orderCount: number;
}

export interface AuditLog {
  id: string; userId: string | null; userEmail: string | null; action: string;
  resourceType: string | null; resourceId: string | null;
  oldValue: unknown; newValue: unknown; ipAddress: string | null; createdAt: string;
}

export type WsEvent =
  | { type: "table_updated";  payload: TableSummary }
  | { type: "item_changed";   payload: { sessionId: string; item: OrderItem } }
  | { type: "session_billed"; payload: { sessionId: string; tableId: number } }
  | { type: "table_cleared";  payload: { tableId: number; tableNumber: number } };

// Zustand store shape
export interface PosState {
  activeTableNumber: number | null;
  pinnedTableNumbers: number[];
  freq: Record<string, number>;
}
