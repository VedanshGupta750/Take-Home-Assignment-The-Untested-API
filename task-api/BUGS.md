# Bug Report

Bugs found while writing tests against the Task Manager API.

---

## 1. `getByStatus` does a substring match instead of exact match

**File:** `src/services/taskService.js`

```js
const getByStatus = (status) => tasks.filter((t) => t.status.includes(status));
```

- **Expected:** `GET /tasks?status=do` should return an empty list (no such
  status) or at least not return unrelated rows.
- **Actual:** `"todo".includes("do")` and `"done".includes("do")` are both
  true, so `?status=do` returns both `todo` and `done` tasks. Any
  substring of a valid status will leak rows.
- **How discovered:** Wrote a unit test that queried with `"do"` expecting
  an empty result — it came back with three rows. See
  `tests/taskService.test.js` (`test.failing('does not substring-match ...')`).
- **Fix:** Use strict equality.

  ```js
  const getByStatus = (status) => tasks.filter((t) => t.status === status);
  ```

---

## 2. `getPaginated` skips the first page entirely (FIXED)

**File:** `src/services/taskService.js`

```js
const getPaginated = (page, limit) => {
  const offset = page * limit;          // BUG
  return tasks.slice(offset, offset + limit);
};
```

- **Expected:** `GET /tasks?page=1&limit=10` returns the first 10 tasks.
- **Actual:** With `page=1, limit=10`, `offset = 10`, so the first 10
  items are skipped. `page=1` returns items 11–20, `page=0` is required
  to get the first page — which is not how the README documents it.
- **How discovered:** Integration test `GET /tasks?page=1&limit=10` after
  seeding 15 rows returned only 5 items (11–15) instead of 10.
- **Fix (applied in this branch):** Treat `page` as 1-indexed.

  ```js
  const offset = (page - 1) * limit;
  ```

  All pagination tests now pass against this fix. This is the bug I
  chose to fix for Part B of the assignment.

---

## 3. `completeTask` silently resets `priority` to `"medium"`

**File:** `src/services/taskService.js`

```js
const updated = {
  ...task,
  priority: 'medium',        // BUG: clobbers whatever priority was set
  status: 'done',
  completedAt: new Date().toISOString(),
};
```

- **Expected:** Completing a task should only change `status` and
  `completedAt`. Priority is orthogonal to completion state.
- **Actual:** Any task completed via `PATCH /tasks/:id/complete` loses
  its priority (e.g. a `high` task becomes `medium`). This silently
  corrupts data and would confuse any dashboard that groups completed
  tasks by priority.
- **How discovered:** Unit test for `completeTask` with a `high`-priority
  task — the returned object had `priority: 'medium'`.
- **Fix:**

  ```js
  const updated = {
    ...task,
    status: 'done',
    completedAt: new Date().toISOString(),
  };
  ```

---

## 4. `GET /tasks` ignores pagination when `status` is present

**File:** `src/routes/tasks.js`

```js
if (status) {
  const tasks = taskService.getByStatus(status);
  return res.json(tasks);
}
if (page !== undefined || limit !== undefined) { ... }
```

- **Expected:** `GET /tasks?status=todo&page=1&limit=10` returns the
  first 10 `todo` tasks.
- **Actual:** `status` short-circuits the handler and returns every
  matching row, ignoring `page` / `limit` entirely.
- **How discovered:** Reading the route while writing tests. Not a
  crash, but a surprising UX the README suggests should work.
- **Fix:** Filter first, then slice:

  ```js
  let result = taskService.getAll();
  if (status) result = result.filter((t) => t.status === status);
  if (page !== undefined || limit !== undefined) {
    const p = parseInt(page) || 1;
    const l = parseInt(limit) || 10;
    result = result.slice((p - 1) * l, (p - 1) * l + l);
  }
  res.json(result);
  ```

---

## 5. `validateCreateTask` treats falsy-but-present fields as unset

**File:** `src/utils/validators.js`

```js
if (body.status && !VALID_STATUSES.includes(body.status)) { ... }
```

- **Expected:** `POST /tasks` with `status: ""` should 400.
- **Actual:** `""` is falsy, so the check is skipped and the empty
  string flows into the stored task as its status.
- **How discovered:** Code review while writing validation tests.
- **Fix:** Check `body.status !== undefined` instead of truthiness
  (same for `priority` and `dueDate`).

---

## Bugs noted but not filed separately

- No global 404 handler — unknown routes return Express's default HTML
  response. Minor, but inconsistent with the JSON error shape used
  elsewhere.
- `findById` is exported but not used by the routes — dead code or a
  leftover from refactoring.
