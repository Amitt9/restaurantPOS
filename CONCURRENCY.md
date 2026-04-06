# Concurrency fixes — what broke and why

## The 6 failure points under 20 simultaneous table updates

---

### Bug 1 — Seat-table race condition
**File:** `routes/sessions.ts` → `POST /api/sessions`

**What broke:**
```
T1: SELECT status → 'empty'  ✓
T2: SELECT status → 'empty'  ✓   (reads before T1 commits)
T1: INSERT session, UPDATE table → 'occupied'  ✓
T2: INSERT session, UPDATE table → 'occupied'  ✓  (second open session on same table)
```
Two sessions open on the same table. Orders split across both. Bill misses half.

**Fix:** `pg_try_advisory_xact_lock(1000 + tableNumber)` — transaction-scoped,
non-blocking. The second request gets `false` and returns 409 immediately.
The partial unique index `(table_id) WHERE status='open'` is a belt-and-suspenders
backstop — if the advisory lock is somehow bypassed, Postgres fires a 23505 unique
violation which the route catches and converts to a clean 409.

---

### Bug 2 — PATCH qty: read-modify-write gap
**File:** `routes/items.ts` → `PATCH /api/sessions/:id/items/:itemId`

**What broke:**
```
T1: SELECT qty = 1, delta = -1 → decide to DELETE
T2: PATCH qty + 1 → version bumps to N+1
T1: DELETE WHERE version = N → 0 rows (version already changed)
T1: throws ConflictError — but item now has qty=2, not deleted
```

**Fix:** Single CTE:
```sql
WITH new_qty AS (
  UPDATE order_item SET qty = qty + delta, version = version + 1
  WHERE id = $id AND version = $expected
  RETURNING ...
),
del AS (
  DELETE FROM order_item WHERE id = (SELECT id FROM new_qty WHERE qty <= 0)
  RETURNING id
)
SELECT ..., (del.id IS NOT NULL) AS deleted FROM new_qty LEFT JOIN del ...
```
The decrement and the conditional delete happen in one atomic statement.

---

### Bug 3 — Connection pool starvation
**File:** `shared/src/db.ts`

**What broke:**
`GET /tables` runs a full aggregation JOIN across all sessions and order_items.
Under rush hour this query takes 20–80ms. With `max: 10` connections and 20
simultaneous writes + 1 polling client, the pool exhausts. Writes queue behind
a slow read query.

**Fix:** Two separate pools:
- `pool` (max: 25) — all writes
- `readPool` (max: 5) — `GET /tables` only

A slow read can never starve write connections.

---

### Bug 4 — Billing race condition
**File:** `routes/sessions.ts` → `PATCH /api/sessions/:id/bill`

**What broke:**
Two concurrent billing requests (double-click, two devices) both read
`version = N`, both pass `current.version !== clientVersion`, both insert a bill.
The second one gets a unique constraint violation on `session_id` — raw 500.

**Fix:** `SELECT … FOR UPDATE` on the session row. The second transaction blocks
at the lock, then reads `status = 'billed'` and returns a clean 400.

---

### Bug 5 — WebSocket render storm
**File:** `api/src/ws.ts`

**What broke:**
20 simultaneous writes → 20 `broadcast()` calls → 20 WebSocket messages → 20
React `setState` calls → 20 re-renders in a cascade. On a slow device the UI
stutters for ~300ms after every rush-hour burst.

**Fix:** 16ms batching window + per-key deduplication.
Events queued for one animation frame, then flushed as a single JSON array.
For each unique key (e.g. `item_changed:uuid-123`), only the latest event is kept.
20 writes → 1 WebSocket message → 1 React render.

**Frontend change required:**
```ts
// Before:
ws.onmessage = (e) => dispatch(JSON.parse(e.data));

// After:
ws.onmessage = (e) => {
  const events: WsEvent[] = JSON.parse(e.data);
  events.forEach(ev => dispatch(ev));
};
```

---

### Bug 6 — KOT diff clock skew
**File:** `routes/kot.ts`

**What broke:**
```sql
WHERE oi.updated_at > last_kot.created_at
```
If an item's `updated_at` timestamp equals `last_kot.created_at` to the
millisecond (common on fast hardware), the item is excluded from the KOT.
NTP clock adjustments can also push `updated_at` backwards, causing re-prints.

**Fix:** Junction table `kot_item (kot_id, order_item_id)`.
Diff query becomes:
```sql
WHERE oi.id NOT IN (
  SELECT ki.order_item_id FROM kot_item ki
  JOIN kot k ON k.id = ki.kot_id
  WHERE k.session_id = $sessionId
)
```
Zero clock dependency. Perfectly idempotent. Re-running the same KOT call
returns 400 "No new items" rather than re-printing stale items.

**Schema addition required:** Run `npm run db:push` after pulling this fix.

---

## Summary table

| # | Bug | Root cause | Fix |
|---|-----|-----------|-----|
| 1 | Double-seat race | Read-then-write gap | `pg_try_advisory_xact_lock` + partial unique index |
| 2 | Qty decrement race | Separate SELECT + DELETE | Single CTE: UPDATE + conditional DELETE |
| 3 | Pool starvation | 1 pool for reads + writes | Separate `readPool` (5) + `pool` (25) |
| 4 | Billing double-fire | Version check before lock | `SELECT FOR UPDATE` on session row |
| 5 | WS render storm | 1 message per write | 16ms batch + per-key dedup → 1 message |
| 6 | KOT clock skew | `updated_at` comparison | Junction table set-difference diff |
