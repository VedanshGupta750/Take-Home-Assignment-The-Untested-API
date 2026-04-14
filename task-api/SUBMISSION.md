# Submission Notes

## What I did

- **Day 1 — tests.** Added unit tests for `taskService` and integration
  tests for every route via Supertest. 42 tests, 94.63% statement
  coverage (`npm run coverage`). Two tests are marked `test.failing`
  because they document known bugs (#1 and #3 in `BUGS.md`) — they will
  start failing (i.e. the suite breaks) the moment those bugs are
  fixed, which is the behaviour I want.
- **Day 2A — bug report.** See `BUGS.md` for five bugs with expected
  vs. actual behaviour, how I found each, and a proposed fix.
- **Day 2B — fix.** Fixed the pagination off-by-one in
  `getPaginated` (bug #2). Pages are now 1-indexed as the README
  documents. Added tests covering page 1, page 2, and last-page
  remainder.
- **Day 2C — feature.** Added `PATCH /tasks/:id/assign`.
  - Accepts `{ assignee: string }`, trims whitespace, stores it on the
    task, returns the updated task.
  - 400 on missing / non-string / empty / whitespace-only assignee.
  - 404 when the task id does not exist.
  - Reassignment is allowed — overwriting an existing assignee is a
    common real-world action (handing work off), and the spec only
    asked me to "think about" what to do; rejecting it felt more
    surprising than useful. I documented this choice in the route
    comment.

## Coverage output

```
-----------------|---------|----------|---------|---------|
File             | % Stmts | % Branch | % Funcs | % Lines |
-----------------|---------|----------|---------|---------|
All files        |   94.63 |    85.88 |    93.1 |   94.07 |
 src/app.js      |   69.23 |       75 |       0 |   69.23 |
 src/routes      |     100 |    89.28 |     100 |     100 |
 src/services    |     100 |    94.73 |     100 |     100 |
 src/utils       |    82.6 |    79.41 |     100 |    82.6 |
-----------------|---------|----------|---------|---------|
Test Suites: 2 passed, 2 total
Tests:       42 passed, 42 total
```

`app.js` coverage is low because the `app.listen` block only runs when
the file is executed directly; under Jest it's imported, so those lines
are cold. Not worth faking.

## What I'd test next with more time

- **Concurrency / race conditions** on the in-memory store: two
  simultaneous `PATCH /complete` calls against the same id.
- **Boundary inputs** for pagination: `page=0`, negative values,
  `limit=0`, huge `limit`. Right now `parseInt("0") || 1` quietly
  rewrites 0 to 1, which is probably not intended.
- **Property-based tests** for the validator using fast-check —
  anything that's a non-string should bounce cleanly.
- **A stable ordering guarantee.** Tests rely on insertion order, which
  happens to hold for an array-backed store but isn't promised by the
  API. The contract should spell this out.

## Things that surprised me

- `getByStatus` using `.includes()` — this is a common footgun but I
  didn't expect it on a single-field enum filter.
- `completeTask` silently rewriting `priority`. There's no comment or
  test explaining why, so I'm treating it as a bug rather than a
  feature. Worth confirming with whoever wrote it.
- No `id` validation anywhere — the service accepts any string as a
  lookup key. Not dangerous with an in-memory store, but if this is
  swapped to a SQL backend, passing unvalidated ids straight through
  is how injection bugs happen.
- Pagination ignored when `status` is also passed — easy to miss until
  you actually read the handler.

## Questions I'd ask before shipping

1. **Is `priority` supposed to reset on complete?** If yes, the test I
   added is wrong; if no, that's bug #3 and my fix stands.
2. **What's the intended behaviour of `?status=X&page=1`?** Filter
   first then paginate, or is status-filter a separate "mode"?
3. **Is reassignment allowed?** I allowed it; the spec left it open.
4. **Auth / multi-tenancy.** Right now any caller can read/modify any
   task. Fine for a take-home, blocker for production.
5. **Persistence.** The README says "data resets on restart" — is
   there a plan for a real store, and if so, is the service layer the
   right seam to swap out, or does the route layer need to change too?
6. **Error shape.** Currently a mix of `{ error: string }` and
   Express's default HTML for 404s on unknown routes. Should there be
   a global JSON 404 handler?

## How to run

```bash
cd task-api
npm install
npm test          # 42 tests
npm run coverage  # + coverage report
npm start         # port 3000
```
