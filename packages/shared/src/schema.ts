/**
 * packages/shared/src/schema.ts  —  v2 (Production)
 *
 * Changes from v1:
 *  + user, user_session (auth)
 *  + restaurant_config (GST info, branding)
 *  + restaurant_table: added label, section, pos_x/y, capacity, active flag
 *  + menu_item: added image_url, description, is_special, special_price_paise
 *  + modifier_group, modifier_option (item variants/spice levels)
 *  + bill: added invoice_number, customer_phone, discount_paise
 *  + session: added opened_by_user_id, customer_phone
 *  + audit_log
 *  + daily_sales_cache (materialized summary for reports)
 */

import {
  pgTable, pgEnum, serial, uuid, integer, varchar,
  boolean, timestamp, jsonb, uniqueIndex, index, text, real,
} from "drizzle-orm/pg-core";
import { sql, relations } from "drizzle-orm";
import { primaryKey } from "drizzle-orm/pg-core";

// ─── Enums ────────────────────────────────────────────────────────

export const tableStatusEnum    = pgEnum("table_status",    ["empty","occupied","billed"]);
export const sessionStatusEnum  = pgEnum("session_status",  ["open","billed","cleared"]);
export const kotStatusEnum      = pgEnum("kot_status",      ["pending","printed","cancelled"]);
export const paymentModeEnum    = pgEnum("payment_mode",    ["cash","upi","card","other"]);
export const userRoleEnum       = pgEnum("user_role",       ["OWNER","MANAGER","OPERATOR"]);
export const auditActionEnum    = pgEnum("audit_action",    [
  "USER_LOGIN","USER_LOGOUT","USER_CREATED","USER_UPDATED",
  "TABLE_CREATED","TABLE_UPDATED","TABLE_DELETED",
  "MENU_ITEM_CREATED","MENU_ITEM_UPDATED","MENU_ITEM_DELETED",
  "SESSION_OPENED","SESSION_BILLED","SESSION_CLEARED",
  "ORDER_ITEM_ADDED","ORDER_ITEM_CHANGED","ORDER_ITEM_DELETED",
  "BILL_PRINTED","BILL_REPRINTED",
  "CONFIG_UPDATED",
]);

// ─── user ─────────────────────────────────────────────────────────

export const user = pgTable("user", {
  id:           uuid("id").primaryKey().defaultRandom(),
  email:        varchar("email", { length: 255 }).notNull().unique(),
  passwordHash: varchar("password_hash", { length: 255 }).notNull(),
  name:         varchar("name", { length: 120 }).notNull(),
  role:         userRoleEnum("role").notNull().default("OPERATOR"),
  active:       boolean("active").notNull().default(true),
  lastLoginAt:  timestamp("last_login_at"),
  createdAt:    timestamp("created_at").notNull().defaultNow(),
  updatedAt:    timestamp("updated_at").notNull().defaultNow(),
});

// ─── user_session (JWT refresh token store) ───────────────────────

export const userSession = pgTable("user_session", {
  id:           uuid("id").primaryKey().defaultRandom(),
  userId:       uuid("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  refreshToken: varchar("refresh_token", { length: 512 }).notNull().unique(),
  ipAddress:    varchar("ip_address", { length: 45 }),
  userAgent:    text("user_agent"),
  expiresAt:    timestamp("expires_at").notNull(),
  revokedAt:    timestamp("revoked_at"),
  createdAt:    timestamp("created_at").notNull().defaultNow(),
}, (t) => ({
  userIdx: index("user_session_user_idx").on(t.userId),
  tokenIdx: uniqueIndex("user_session_token_idx").on(t.refreshToken),
}));

// ─── restaurant_config ────────────────────────────────────────────

export const restaurantConfig = pgTable("restaurant_config", {
  id:              serial("id").primaryKey(),
  name:            varchar("name", { length: 120 }).notNull().default("My Restaurant"),
  address:         text("address"),
  phone:           varchar("phone", { length: 20 }),
  email:           varchar("email", { length: 255 }),
  gstin:           varchar("gstin", { length: 15 }),
  fssaiNumber:     varchar("fssai_number", { length: 20 }),
  hsnCode:         varchar("hsn_code", { length: 10 }).default("996331"),
  logoUrl:         varchar("logo_url", { length: 500 }),
  invoicePrefix:   varchar("invoice_prefix", { length: 20 }).default("RMS"),
  currentFy:       varchar("current_fy", { length: 10 }).default("24-25"),
  invoiceCounter:  integer("invoice_counter").notNull().default(0),
  cgstRate:        real("cgst_rate").notNull().default(2.5),
  sgstRate:        real("sgst_rate").notNull().default(2.5),
  serviceCharge:   real("service_charge").notNull().default(0),
  updatedAt:       timestamp("updated_at").notNull().defaultNow(),
});

// ─── restaurant_table ─────────────────────────────────────────────

export const restaurantTable = pgTable("restaurant_table", {
  id:        serial("id").primaryKey(),
  number:    integer("number").notNull().unique(),
  label:     varchar("label", { length: 30 }),           // e.g. "T1", "VIP 3"
  section:   varchar("section", { length: 60 }),          // "Ground Floor","Rooftop"
  capacity:  integer("capacity").notNull().default(4),
  posX:      integer("pos_x").notNull().default(0),       // floor plan X
  posY:      integer("pos_y").notNull().default(0),       // floor plan Y
  active:    boolean("active").notNull().default(true),   // soft-delete
  status:    tableStatusEnum("status").notNull().default("empty"),
  seatedAt:  timestamp("seated_at"),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

// ─── session ──────────────────────────────────────────────────────

export const session = pgTable("session", {
  id:              uuid("id").primaryKey().defaultRandom(),
  tableId:         integer("table_id").notNull().references(() => restaurantTable.id),
  openedByUserId:  uuid("opened_by_user_id").references(() => user.id),
  customerPhone:   varchar("customer_phone", { length: 15 }),
  status:          sessionStatusEnum("status").notNull().default("open"),
  version:         integer("version").notNull().default(0),
  openedAt:        timestamp("opened_at").notNull().defaultNow(),
  closedAt:        timestamp("closed_at"),
}, (t) => ({
  tableIdx:  index("session_table_idx").on(t.tableId),
  activeIdx: uniqueIndex("session_active_unique_idx").on(t.tableId).where(sql`status = 'open'`),
}));

// ─── menu_item ────────────────────────────────────────────────────

export const menuItem = pgTable("menu_item", {
  id:               serial("id").primaryKey(),
  name:             varchar("name", { length: 120 }).notNull(),
  category:         varchar("category", { length: 60 }).notNull(),
  description:      text("description"),
  pricePaise:       integer("price_paise").notNull(),
  imageUrl:         varchar("image_url", { length: 500 }),
  available:        boolean("available").notNull().default(true),
  isSpecial:        boolean("is_special").notNull().default(false),
  specialPricePaise: integer("special_price_paise"),
  isVeg:            boolean("is_veg").notNull().default(true),
  sortOrder:        integer("sort_order").notNull().default(0),
  createdAt:        timestamp("created_at").notNull().defaultNow(),
  updatedAt:        timestamp("updated_at").notNull().defaultNow(),
});

// ─── modifier_group ───────────────────────────────────────────────

export const modifierGroup = pgTable("modifier_group", {
  id:            serial("id").primaryKey(),
  menuItemId:    integer("menu_item_id").notNull().references(() => menuItem.id, { onDelete: "cascade" }),
  name:          varchar("name", { length: 60 }).notNull(),  // "Spice Level","Size"
  required:      boolean("required").notNull().default(false),
  maxSelections: integer("max_selections").notNull().default(1),
  sortOrder:     integer("sort_order").notNull().default(0),
});

export const modifierOption = pgTable("modifier_option", {
  id:             serial("id").primaryKey(),
  groupId:        integer("group_id").notNull().references(() => modifierGroup.id, { onDelete: "cascade" }),
  name:           varchar("name", { length: 60 }).notNull(),   // "Mild","Medium","Spicy"
  priceDeltaPaise: integer("price_delta_paise").notNull().default(0),
  sortOrder:      integer("sort_order").notNull().default(0),
});

// ─── order_item ───────────────────────────────────────────────────

export const orderItem = pgTable("order_item", {
  id:              uuid("id").primaryKey().defaultRandom(),
  sessionId:       uuid("session_id").notNull().references(() => session.id, { onDelete: "cascade" }),
  menuItemId:      integer("menu_item_id").notNull().references(() => menuItem.id),
  qty:             integer("qty").notNull().default(1),
  unitPricePaise:  integer("unit_price_paise").notNull(),
  modifierSelections: jsonb("modifier_selections").$type<{ groupId: number; optionId: number; name: string; priceDelta: number }[]>(),
  note:            varchar("note", { length: 200 }),
  version:         integer("version").notNull().default(0),
  addedAt:         timestamp("added_at").notNull().defaultNow(),
  updatedAt:       timestamp("updated_at").notNull().defaultNow(),
}, (t) => ({
  sessionItemUniq: uniqueIndex("order_item_session_menu_idx").on(t.sessionId, t.menuItemId),
  sessionIdx:      index("order_item_session_idx").on(t.sessionId),
}));

// ─── bill ─────────────────────────────────────────────────────────

export const bill = pgTable("bill", {
  id:             uuid("id").primaryKey().defaultRandom(),
  sessionId:      uuid("session_id").notNull().unique().references(() => session.id),
  invoiceNumber:  varchar("invoice_number", { length: 30 }),   // e.g. RMS/24-25/0042
  tableNumber:    integer("table_number").notNull(),
  customerPhone:  varchar("customer_phone", { length: 15 }),
  subtotalPaise:  integer("subtotal_paise").notNull(),
  discountPaise:  integer("discount_paise").notNull().default(0),
  cgstPaise:      integer("cgst_paise").notNull(),
  sgstPaise:      integer("sgst_paise").notNull(),
  serviceChargePaise: integer("service_charge_paise").notNull().default(0),
  grandTotalPaise: integer("grand_total_paise").notNull(),
  paymentMode:    paymentModeEnum("payment_mode").notNull().default("cash"),
  createdByUserId: uuid("created_by_user_id").references(() => user.id),
  createdAt:      timestamp("created_at").notNull().defaultNow(),
  paidAt:         timestamp("paid_at"),
}, (t) => ({
  invoiceIdx: index("bill_invoice_idx").on(t.invoiceNumber),
  dateIdx:    index("bill_created_at_idx").on(t.createdAt),
}));

// ─── kot ──────────────────────────────────────────────────────────

export type KotItem = { menuItemId: number; name: string; qty: number; unitPricePaise: number };

export const kot = pgTable("kot", {
  id:             uuid("id").primaryKey().defaultRandom(),
  sessionId:      uuid("session_id").notNull().references(() => session.id),
  tableNumber:    integer("table_number").notNull(),
  itemsSnapshot:  jsonb("items_snapshot").$type<KotItem[]>().notNull(),
  status:         kotStatusEnum("status").notNull().default("pending"),
  printedAt:      timestamp("printed_at"),
  createdAt:      timestamp("created_at").notNull().defaultNow(),
});

export const kotItem = pgTable("kot_item", {
  kotId:       uuid("kot_id").notNull().references(() => kot.id, { onDelete: "cascade" }),
  orderItemId: uuid("order_item_id").notNull().references(() => orderItem.id, { onDelete: "cascade" }),
}, (t) => ({
  pk: primaryKey({ columns: [t.kotId, t.orderItemId] }),
}));

// ─── audit_log ────────────────────────────────────────────────────

export const auditLog = pgTable("audit_log", {
  id:           uuid("id").primaryKey().defaultRandom(),
  userId:       uuid("user_id").references(() => user.id),
  userEmail:    varchar("user_email", { length: 255 }),  // denormalized snapshot
  action:       auditActionEnum("action").notNull(),
  resourceType: varchar("resource_type", { length: 60 }),
  resourceId:   varchar("resource_id", { length: 60 }),
  oldValue:     jsonb("old_value"),
  newValue:     jsonb("new_value"),
  ipAddress:    varchar("ip_address", { length: 45 }),
  createdAt:    timestamp("created_at").notNull().defaultNow(),
}, (t) => ({
  userIdx:   index("audit_user_idx").on(t.userId),
  actionIdx: index("audit_action_idx").on(t.action),
  dateIdx:   index("audit_date_idx").on(t.createdAt),
}));

// ─── daily_sales_cache ────────────────────────────────────────────
// Refreshed hourly by a cron job. Never queried on the write path.

export const dailySalesCache = pgTable("daily_sales_cache", {
  id:              uuid("id").primaryKey().defaultRandom(),
  date:            varchar("date", { length: 10 }).notNull().unique(), // YYYY-MM-DD
  totalBills:      integer("total_bills").notNull().default(0),
  totalCovers:     integer("total_covers").notNull().default(0),
  subtotalPaise:   integer("subtotal_paise").notNull().default(0),
  gstPaise:        integer("gst_paise").notNull().default(0),
  grandTotalPaise: integer("grand_total_paise").notNull().default(0),
  avgBillPaise:    integer("avg_bill_paise").notNull().default(0),
  topItems:        jsonb("top_items").$type<{ name: string; qty: number; revenuePaise: number }[]>(),
  byHour:          jsonb("by_hour").$type<{ hour: number; bills: number; revenuePaise: number }[]>(),
  byPaymentMode:   jsonb("by_payment_mode").$type<{ mode: string; count: number; revenuePaise: number }[]>(),
  computedAt:      timestamp("computed_at").notNull().defaultNow(),
});

// ─── Relations ────────────────────────────────────────────────────

export const userRelations = relations(user, ({ many }) => ({
  sessions: many(userSession),
  openedSessions: many(session),
  auditLogs: many(auditLog),
}));

export const tableRelations = relations(restaurantTable, ({ many }) => ({
  sessions: many(session),
}));

export const sessionRelations = relations(session, ({ one, many }) => ({
  table: one(restaurantTable, { fields: [session.tableId], references: [restaurantTable.id] }),
  openedBy: one(user, { fields: [session.openedByUserId], references: [user.id] }),
  items: many(orderItem),
  bill: one(bill, { fields: [session.id], references: [bill.sessionId] }),
  kots: many(kot),
}));

export const orderItemRelations = relations(orderItem, ({ one }) => ({
  session: one(session, { fields: [orderItem.sessionId], references: [session.id] }),
  menuItem: one(menuItem, { fields: [orderItem.menuItemId], references: [menuItem.id] }),
}));

export const menuItemRelations = relations(menuItem, ({ many }) => ({
  modifierGroups: many(modifierGroup),
  orderItems: many(orderItem),
}));

export const modifierGroupRelations = relations(modifierGroup, ({ one, many }) => ({
  menuItem: one(menuItem, { fields: [modifierGroup.menuItemId], references: [menuItem.id] }),
  options: many(modifierOption),
}));

export const modifierOptionRelations = relations(modifierOption, ({ one }) => ({
  group: one(modifierGroup, { fields: [modifierOption.groupId], references: [modifierGroup.id] }),
}));
