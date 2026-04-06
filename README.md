# RestaurantOS Backend — v2.0 (Production)

A production-ready restaurant POS backend. Hono.js + PostgreSQL 16 + Drizzle ORM + JWT auth in a TypeScript monorepo.

---

## What's new in v2

- **JWT Authentication** — access tokens (15 min) + refresh tokens (30 days)
- **RBAC** — OWNER / MANAGER / OPERATOR roles enforced per route
- **Dynamic table management** — add/edit/deactivate tables via API
- **Full menu CRUD** — create/update/delete items + modifier groups (spice level, size, etc.)
- **Item modifiers** — per-item option groups (required/optional, single/multi-select)
- **GST-compliant billing** — CGST + SGST split, sequential invoice numbers (RMS/24-25/0001)
- **Analytics dashboard** — daily/monthly/yearly reports with top items, hourly heatmap, payment breakdown
- **Audit log** — every write tracked with before/after values, user, and IP
- **Rate limiting** — 10/min on auth, 600/min on operational endpoints
- **Restaurant config** — GSTIN, FSSAI, logo, invoice prefix, tax rates — all editable

---

## Project structure

```
restaurant-os/
├── packages/
│   ├── shared/                     ← Types, schema, auth, DB connection
│   │   └── src/
│   │       ├── schema.ts           All 12 DB tables + enums + relations
│   │       ├── validators.ts       Zod schemas (shared with frontend)
│   │       ├── auth.ts             JWT sign/verify + PBKDF2 password hash
│   │       ├── db.ts               Write pool (25) + read pool (5)
│   │       └── seed.ts             Default owner + config + tables + menu
│   └── api/
│       └── src/
│           ├── index.ts            Server entry — all routes + rate limits
│           ├── middleware/
│           │   ├── auth.ts         requireAuth(roles?) middleware
│           │   ├── errors.ts       Typed errors + request logger
│           │   ├── rateLimit.ts    Sliding window rate limiter
│           │   └── audit.ts        Fire-and-forget audit writer
│           └── routes/
│               ├── auth.ts         /api/auth/*
│               ├── tables.ts       /api/tables
│               ├── sessions.ts     /api/sessions/*
│               ├── items.ts        /api/sessions/:id/items/*
│               ├── menu.ts         /api/menu/*
│               ├── bill.ts         /api/bills/*
│               ├── kot.ts          /api/sessions/:id/kot
│               ├── admin/
│               │   ├── users.ts    /api/admin/users
│               │   ├── tables.ts   /api/admin/tables
│               │   ├── menu.ts     /api/admin/menu
│               │   ├── config.ts   /api/admin/config
│               │   └── audit.ts    /api/admin/audit
│               └── reports/
│                   └── index.ts    /api/reports/*
```

---

## Quick start

### Docker (recommended — zero setup)

```bash
cp .env.example .env
# Edit .env — change JWT secrets before production!

docker compose up --build

# Seed database (in a second terminal)
npm install
npm run db:push
npm run db:seed
```

API: http://localhost:3001

### Local Node.js

```bash
npm install
cp .env.example .env
# Set DATABASE_URL to your Postgres instance

npm run db:push    # create all tables
npm run db:seed    # seed owner + menu

npm run dev        # hot-reload dev server
```

---

## First login

After seeding, log in with:

```bash
curl -X POST http://localhost:3001/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"owner@restaurant.com","password":"Admin@1234"}'
```

Response:
```json
{
  "accessToken": "eyJ...",
  "refreshToken": "eyJ...",
  "user": { "id": "...", "email": "owner@restaurant.com", "name": "Restaurant Owner", "role": "OWNER" }
}
```

Use `accessToken` in the `Authorization: Bearer <token>` header on all subsequent requests.

---

## API overview

### Auth
| Method | Path | Role | Description |
|--------|------|------|-------------|
| POST | /api/auth/login | Public | Email + password → tokens |
| POST | /api/auth/refresh | Public | Refresh token → new access token |
| POST | /api/auth/logout | Public | Revoke refresh token |
| GET | /api/auth/me | Any | Current user info |
| POST | /api/auth/change-password | Any | Change own password |

### Operations (all require auth)
| Method | Path | Role | Description |
|--------|------|------|-------------|
| GET | /api/tables | Any | All active tables with live totals |
| GET | /api/menu | Public | Menu with modifiers (cached 5min) |
| POST | /api/sessions | Any | Seat table |
| GET | /api/sessions/:id | Any | Full session with items |
| PATCH | /api/sessions/:id/bill | Any | Generate GST bill |
| DELETE | /api/sessions/:id | Any | Clear table |
| POST | /api/sessions/:id/items | Any | Add item (atomic upsert) |
| PATCH | /api/sessions/:id/items/:id | Any | Change qty (atomic increment) |
| DELETE | /api/sessions/:id/items/:id | Any | Remove item |
| GET | /api/bills/:id | Any | Full bill with line items |
| POST | /api/bills/:id/reprint | Any | Flag bill for reprint |

### Admin (OWNER / MANAGER)
| Method | Path | Role | Description |
|--------|------|------|-------------|
| GET/POST/PATCH/DELETE | /api/admin/users | OWNER | User management |
| GET/POST/PATCH/DELETE | /api/admin/tables | OWNER, MANAGER | Table management |
| POST/PATCH/DELETE | /api/admin/menu | OWNER, MANAGER | Menu CRUD |
| POST/PATCH/DELETE | /api/admin/menu/:id/modifiers | OWNER, MANAGER | Modifier groups |
| GET/PATCH | /api/admin/config | OWNER | Restaurant config + GSTIN |
| GET | /api/admin/audit | OWNER, MANAGER | Audit log viewer |

### Reports (OWNER / MANAGER)
| Method | Path | Description |
|--------|------|-------------|
| GET | /api/reports/daily?date=YYYY-MM-DD | Daily summary |
| GET | /api/reports/range?from=&to= | Date range summary + daily breakdown |
| GET | /api/reports/monthly?month=YYYY-MM | Monthly summary |
| GET | /api/reports/yearly?year=YYYY | Yearly with monthly breakdown |
| GET | /api/reports/items?from=&to= | Item performance (revenue, qty) |
| POST | /api/reports/refresh | Recompute daily cache for a date |

---

## Frontend integration notes

### Authentication flow
```ts
// 1. Login
const { accessToken, refreshToken } = await login(email, password);
localStorage.setItem("refresh_token", refreshToken);

// 2. All requests
fetch("/api/...", { headers: { Authorization: `Bearer ${accessToken}` } })

// 3. On 401 — refresh and retry
const { accessToken: newToken } = await refresh(refreshToken);

// 4. WebSocket — same format as before (WsEvent[] array)
ws.onmessage = (e) => JSON.parse(e.data).forEach(handleEvent);
```

### What changed in responses (backward-compatible additions)
- `GET /api/tables` — now includes `label`, `section`, `capacity`, `posX`, `posY` fields
- `GET /api/menu` — now includes `modifierGroups` array per item; `isVeg`, `description`, `imageUrl` fields
- `GET /api/sessions/:id` — unchanged
- Bill responses now have `invoiceNumber`, `cgstPaise`, `sgstPaise` instead of single `gstPaise`

---

## Environment variables

| Variable | Default | Description |
|----------|---------|-------------|
| DATABASE_URL | postgres://rms:rms_dev@localhost:5432/restaurant_os | Postgres connection |
| PORT | 3001 | HTTP port |
| NODE_ENV | development | Environment |
| CORS_ORIGIN | http://localhost:5173 | Frontend URL |
| JWT_ACCESS_SECRET | (change me) | Min 32 chars |
| JWT_REFRESH_SECRET | (change me) | Min 32 chars |
| SEED_OWNER_EMAIL | owner@restaurant.com | Default owner email |
| SEED_OWNER_PASSWORD | Admin@1234 | Default owner password |

---

## Database commands

```bash
npm run db:push     # Apply schema (dev — use migrations in production)
npm run db:studio   # Visual DB browser at localhost:4983
npm run db:seed     # Seed owner + config + tables + menu
```

---

## Frontend (packages/web)

React + Vite + TypeScript + TanStack Query.

### Start

```bash
npm install
npm run dev          # starts API (port 3001) + web (port 5173) concurrently
# or separately:
npm run dev:api
npm run dev:web
```

Open http://localhost:5173 and log in with the seeded credentials.

### Pages

| Route | Role | Description |
|-------|------|-------------|
| `/login` | Public | Login form |
| `/` | Any | POS — table grid, order columns, command bar, quick-add |
| `/admin` | OWNER, MANAGER | Tables, menu, users, config, audit log |
| `/reports` | OWNER, MANAGER | Daily / monthly / yearly analytics |

### Architecture

```
src/
├── api/
│   ├── client.ts        fetch wrapper — auto token injection + silent 401 refresh
│   └── index.ts         all API functions grouped by domain
├── store/
│   └── authStore.ts     Zustand — persists user + tokens across page refresh
├── hooks/
│   ├── useQueries.ts    all TanStack Query hooks + query keys
│   ├── useWebSocket.ts  WS connection → writes directly into query cache
│   └── useMoney.ts      fmt(), fmtTime(), today() helpers
├── types/
│   └── index.ts         TypeScript interfaces mirroring backend validators
├── components/
│   ├── ui/              Button, Badge, Card, Input, Select, Modal, StatCard, Spinner
│   └── pos/             CommandBar, TablePanel, OrderColumn, QuickAddStrip
└── pages/
    ├── LoginPage.tsx
    ├── PosPage.tsx       main POS — lifts addItem mutation to parent
    ├── AdminPage.tsx     tabbed admin panel
    └── ReportsPage.tsx   daily/monthly/yearly dashboards
```

### Key behaviours

- **Auto token refresh** — on 401, silently refreshes the access token and retries. User never sees a flash.
- **Optimistic updates** — adding items appears instantly in the UI; server confirms in background.
- **409 auto-retry** — stale version errors refetch and retry once automatically.
- **WebSocket cache sync** — `useWebSocket` writes `table_updated` and `item_changed` events directly into TanStack Query cache, no extra renders.
- **Keyboard shortcuts** — `1–9` = T1–T9, `Shift+1–0` = T11–T20, `/` = focus command bar, `Esc` = deselect table.
