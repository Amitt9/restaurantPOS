/**
 * packages/shared/src/seed.ts  — v2
 *
 * Creates:
 *  - Default OWNER user  (email: owner@restaurant.com / password: Admin@1234)
 *  - Default restaurant config
 *  - 20 tables
 *  - Full menu with 45 items
 *
 * Safe to re-run — all inserts use ON CONFLICT DO NOTHING.
 *
 * Run: npm run db:seed -w @rms/shared
 */

import { config } from "dotenv";
config(); // Load .env file

import { pool, db } from "./db.js";
import { restaurantTable, menuItem, user, restaurantConfig } from "./schema.js";
import { hashPassword } from "./auth.js";

const MENU = [
  // Starters
  { name:"Veg Soup",           category:"Starters",     pricePaise:8000,  sortOrder:1,  isVeg:true },
  { name:"Tomato Soup",        category:"Starters",     pricePaise:9000,  sortOrder:2,  isVeg:true },
  { name:"Paneer Tikka",       category:"Starters",     pricePaise:22000, sortOrder:3,  isVeg:true },
  { name:"Soya Chaap",         category:"Starters",     pricePaise:18000, sortOrder:4,  isVeg:true },
  { name:"Veg Seekh Kebab",    category:"Starters",     pricePaise:16000, sortOrder:5,  isVeg:true },
  { name:"Spring Roll",        category:"Starters",     pricePaise:14000, sortOrder:6,  isVeg:true },
  { name:"Mushroom Tikka",     category:"Starters",     pricePaise:20000, sortOrder:7,  isVeg:true },
  { name:"Aloo Tikki Chaat",   category:"Starters",     pricePaise:10000, sortOrder:8,  isVeg:true },
  // Main Course
  { name:"Dal Makhani",        category:"Main Course",  pricePaise:18000, sortOrder:10, isVeg:true },
  { name:"Dal Tadka",          category:"Main Course",  pricePaise:16000, sortOrder:11, isVeg:true },
  { name:"Paneer Butter Masala",category:"Main Course", pricePaise:24000, sortOrder:12, isVeg:true },
  { name:"Shahi Paneer",       category:"Main Course",  pricePaise:26000, sortOrder:13, isVeg:true },
  { name:"Kadai Paneer",       category:"Main Course",  pricePaise:24000, sortOrder:14, isVeg:true },
  { name:"Matar Paneer",       category:"Main Course",  pricePaise:22000, sortOrder:15, isVeg:true },
  { name:"Mix Veg",            category:"Main Course",  pricePaise:18000, sortOrder:16, isVeg:true },
  { name:"Palak Paneer",       category:"Main Course",  pricePaise:22000, sortOrder:17, isVeg:true },
  { name:"Chole Masala",       category:"Main Course",  pricePaise:16000, sortOrder:18, isVeg:true },
  { name:"Rajma Masala",       category:"Main Course",  pricePaise:16000, sortOrder:19, isVeg:true },
  { name:"Veg Handi",          category:"Main Course",  pricePaise:20000, sortOrder:20, isVeg:true },
  // Breads
  { name:"Roti (2)",           category:"Breads",       pricePaise:3000,  sortOrder:30, isVeg:true },
  { name:"Butter Roti",        category:"Breads",       pricePaise:4000,  sortOrder:31, isVeg:true },
  { name:"Naan",               category:"Breads",       pricePaise:5000,  sortOrder:32, isVeg:true },
  { name:"Butter Naan",        category:"Breads",       pricePaise:6000,  sortOrder:33, isVeg:true },
  { name:"Garlic Naan",        category:"Breads",       pricePaise:7000,  sortOrder:34, isVeg:true },
  { name:"Paratha",            category:"Breads",       pricePaise:6000,  sortOrder:35, isVeg:true },
  { name:"Lachha Paratha",     category:"Breads",       pricePaise:7000,  sortOrder:36, isVeg:true },
  { name:"Puri (2)",           category:"Breads",       pricePaise:4000,  sortOrder:37, isVeg:true },
  // Rice
  { name:"Steamed Rice",       category:"Rice",         pricePaise:10000, sortOrder:40, isVeg:true },
  { name:"Jeera Rice",         category:"Rice",         pricePaise:12000, sortOrder:41, isVeg:true },
  { name:"Veg Biryani",        category:"Rice",         pricePaise:20000, sortOrder:42, isVeg:true },
  { name:"Paneer Biryani",     category:"Rice",         pricePaise:24000, sortOrder:43, isVeg:true },
  { name:"Veg Pulao",          category:"Rice",         pricePaise:16000, sortOrder:44, isVeg:true },
  { name:"Mushroom Biryani",   category:"Rice",         pricePaise:22000, sortOrder:45, isVeg:true },
  // Beverages
  { name:"Sweet Lassi",        category:"Beverages",    pricePaise:8000,  sortOrder:50, isVeg:true },
  { name:"Salted Lassi",       category:"Beverages",    pricePaise:8000,  sortOrder:51, isVeg:true },
  { name:"Mango Lassi",        category:"Beverages",    pricePaise:10000, sortOrder:52, isVeg:true },
  { name:"Masala Chai",        category:"Beverages",    pricePaise:4000,  sortOrder:53, isVeg:true },
  { name:"Cold Coffee",        category:"Beverages",    pricePaise:10000, sortOrder:54, isVeg:true },
  { name:"Lime Soda",          category:"Beverages",    pricePaise:6000,  sortOrder:55, isVeg:true },
  { name:"Soft Drink",         category:"Beverages",    pricePaise:6000,  sortOrder:56, isVeg:true },
  { name:"Water",              category:"Beverages",    pricePaise:3000,  sortOrder:57, isVeg:true },
  // Desserts
  { name:"Gulab Jamun",        category:"Desserts",     pricePaise:8000,  sortOrder:60, isVeg:true },
  { name:"Kheer",              category:"Desserts",     pricePaise:10000, sortOrder:61, isVeg:true },
  { name:"Gajar Halwa",        category:"Desserts",     pricePaise:12000, sortOrder:62, isVeg:true },
  { name:"Ice Cream",          category:"Desserts",     pricePaise:10000, sortOrder:63, isVeg:true },
  { name:"Rasgulla",           category:"Desserts",     pricePaise:8000,  sortOrder:64, isVeg:true },
];

async function seed() {
  console.log("🌱  Seeding database (v2)...\n");

  try {
    await pool`CREATE EXTENSION IF NOT EXISTS pgcrypto`;
    console.log("✓ pgcrypto extension is available");
  } catch (err) {
    console.warn("⚠️ pgcrypto extension could not be ensured. If your database uses UUID functions, install pgcrypto manually or run CREATE EXTENSION pgcrypto.");
  }

  // 1. Default owner user
  const ownerEmail = process.env.SEED_OWNER_EMAIL ?? "owner@restaurant.com";
  const ownerPass  = process.env.SEED_OWNER_PASSWORD ?? "Admin@1234";
  const hash = await hashPassword(ownerPass);

  await db.insert(user).values({
    email: ownerEmail,
    passwordHash: hash,
    name: "Restaurant Owner",
    role: "OWNER",
    active: true,
  }).onConflictDoNothing();
  console.log(`✓  Owner user: ${ownerEmail} / ${ownerPass}`);

  // 2. Default restaurant config
  const [existing] = await db.select({ id: restaurantConfig.id }).from(restaurantConfig).limit(1);
  if (!existing) {
    await db.insert(restaurantConfig).values({
      name: "My Restaurant",
      invoicePrefix: "RMS",
      currentFy: "24-25",
      cgstRate: 2.5,
      sgstRate: 2.5,
      serviceCharge: 0,
    });
    console.log("✓  Default restaurant config created");
  } else {
    console.log("✓  Restaurant config already exists");
  }

  // 3. Tables 1–20
  await db.insert(restaurantTable).values(
    Array.from({ length: 20 }, (_, i) => ({
      number: i + 1,
      label: `T${i + 1}`,
      capacity: 4,
      active: true,
    }))
  ).onConflictDoNothing();
  console.log("✓  Tables 1–20 seeded");

  // 4. Menu items
  await db.insert(menuItem).values(MENU).onConflictDoNothing();
  console.log(`✓  ${MENU.length} menu items seeded`);

  console.log("\n✅  Seed complete!\n");
  console.log("   Login: POST /api/auth/login");
  console.log(`   Email:    ${ownerEmail}`);
  console.log(`   Password: ${ownerPass}\n`);

  await pool.end();
}

seed().catch(err => { console.error(err); process.exit(1); });
