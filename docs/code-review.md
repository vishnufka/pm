# Code Review

Date: 2026-11-27. Scope: the whole repository at `ce750ac` plus the uncommitted changes to `backend/main.py` and `backend/tests/test_main.py`. This review did not change any code.

## Checks run

| Check | Result |
|---|---|
| `python -m pytest backend/tests` | 20 passed, with one warning: Starlette's TestClient on `httpx` is deprecated |
| `npm run lint` | passed |
| `npm run test:unit` | 10 passed |
| `npx tsc --noEmit` | **failed**: 59 errors, all in the three `*.test.ts(x)` files |
| `npm audit --omit=dev` | **critical/high**: `next` 16.1.6, `nanoid`, `baseline-browser-mapping` |
| SQLite thread check (scratch script; the uncommitted fix was disabled by a monkeypatch) | 33 of 40 concurrent `GET /api/board` requests returned 500 |

I did not run Playwright or the Docker build.

## Priority order

1. H1, H2: remove the committed dependencies and commit the SQLite fix.
2. M1 to M4: fix correctness and tooling.
3. M5 to M8: fix dependencies and packaging.
4. L items: simplify when convenient.

---

## High

### H1. Root `node_modules/` and test output are committed

- **Where:** `node_modules/` (191 files, about 366k lines), the root `package.json` and `package-lock.json`, and `frontend/test-results/.last-run.json`.
- **Problem:** The root `.gitignore` has no `node_modules` entry. The root `package.json` only declares `@playwright/test`, which `frontend/package.json` already has as a dev dependency. The root `node_modules` is also sent to Docker as build context, because `.dockerignore` excludes only `frontend/node_modules`.
- **Fix:**
  ```sh
  git rm -r --cached node_modules package.json package-lock.json frontend/test-results
  rm -rf node_modules package.json package-lock.json
  ```
  Add `node_modules/` to the root `.gitignore` and `/test-results/` to `frontend/.gitignore`. Then check that `npm --prefix frontend run test:e2e` still resolves Playwright from `frontend/node_modules`.

### H2. SQLite connections fail across threadpool threads (fix is uncommitted)

- **Where:** `backend/main.py:110-120`, `get_connection`.
- **Problem:** FastAPI runs the sync generator dependency and the sync endpoint in separate threadpool calls, which can land on different threads. With the default `check_same_thread=True`, SQLite then raises `ProgrammingError` and the request returns 500. Reproduced on the committed code: 33 of 40 concurrent requests failed. With the working-tree change (`check_same_thread=False`) all requests succeed. The new test `test_concurrent_board_requests_succeed` covers this. The change is safe because each connection belongs to one request and is never used by two threads at once.
- **Fix:** Commit the working-tree changes to `backend/main.py` and `backend/tests/test_main.py`. Commit the untracked `CLAUDE.md` too.

---

## Medium

### M1. The frontend checks credentials separately from the backend

- **Where:** `frontend/src/components/AuthGate.tsx:23`.
- **Problem:** The client compares the input to the hardcoded strings `"user"` and `"password"`. The real check is in `require_mvp_user`, `backend/main.py:123`. If the two ever differ, sign-in appears to succeed and the board then fails with a 401. The strings also ship in the static bundle.
- **Fix:** In `handleSubmit`, call `boardApi.getBoard({ username, password })`. On success, store the credentials and the board. On a 401, show "Username or password is incorrect." Delete the string comparison. Update `AuthGate.test.tsx` and the Playwright login tests to mock a 401 for bad credentials.

### M2. `tsc` fails on the test files

- **Where:** `frontend/src/test/vitest.d.ts:1`.
- **Problem:** `vitest.config.ts` sets `globals: true`, but the type reference is `vitest`, not `vitest/globals`, so `it`, `expect`, `describe` and `vi` have no types. Vitest does not type-check, so the tests pass anyway, and lint misses this too.
- **Fix:** Change line 1 to `/// <reference types="vitest/globals" />`. Run `npx tsc --noEmit` to confirm it reports 0 errors. Consider adding `"typecheck": "tsc --noEmit"` to `package.json` and to `test:all`.

### M3. Placeholder text is saved into the database

- **Where:** `frontend/src/components/KanbanBoard.tsx:175`, `details || "No details yet."`.
- **Problem:** A card created without details is stored with the literal text "No details yet.", so it becomes real data. Editing the card shows that text in the textarea. The backend already accepts `details: ""`.
- **Fix:** Send `details` unchanged. In `KanbanCard.tsx:104-106`, render `card.details || "No details yet."` in the display view only. Update any test that expects the stored placeholder.

### M4. Error responses that are not JSON surface as parse errors

- **Where:** `frontend/src/lib/boardApi.ts:22`.
- **Problem:** `response.json()` runs before the status check. An unhandled backend exception returns the plain-text body `Internal Server Error`, so the user sees a JSON `SyntaxError` instead of "Board request failed (500)." One route to this is `get_board_id` raising `LookupError` (`backend/database.py:98`), which nothing converts to an HTTP error.
- **Fix:** Use `const data = await response.json().catch(() => ({}));` so the existing fallback message applies.

### M5. Python dependencies are unpinned and test tools ship in the image

- **Where:** `backend/requirements.txt`, `Dockerfile:15-16`.
- **Problem:** Unpinned dependencies make builds non-reproducible, and `pytest` is installed in the runtime image. The local venv runs Python 3.15 while the image uses `python:3.13-slim`, so local tests do not exercise the shipped interpreter. The test run also warns that `starlette.testclient` on `httpx` is deprecated.
- **Fix:** Pin exact versions in `requirements.txt`. Move `pytest` (and whatever the deprecation warning asks for) to a `backend/requirements-dev.txt`. Use the same Python minor version in the venv and the Dockerfile.

### M6. The app does not start without `.env`

- **Where:** `compose.yaml:8-9`.
- **Problem:** `env_file: [.env]` is required by default, so `./scripts/start.sh` fails on a fresh clone with no `.env`. Only the AI route needs the key, and it already returns a clear 503 when the key is missing.
- **Fix:**
  ```yaml
  env_file:
    - path: .env
      required: false
  ```

### M7. `next` has published advisories

- **Where:** `frontend/package.json`, `next` and `eslint-config-next` 16.1.6.
- **Problem:** `npm audit` reports critical and high advisories. The shipped app is a static export, so most of them (Server Actions, middleware, `next/image`, RSC) do not apply in production. They do apply to the `next dev` server that Playwright starts.
- **Fix:** Bump `next` and `eslint-config-next` to the latest 16.x patch, run `npm audit fix`, then rerun lint, the unit tests, the build and Playwright.

### M8. Cards cannot be dragged with the keyboard

- **Where:** `frontend/src/components/KanbanBoard.tsx:77-81`.
- **Problem:** Only `PointerSensor` is registered. `useSortable` attributes make each card focusable with `role="button"`, but the keyboard cannot move it.
- **Fix:** Add `useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })`. The imports come from `@dnd-kit/core` and `@dnd-kit/sortable`.

---

## Low

### L1. `.dockerignore` is incomplete

Add `node_modules`, `data`, `.env`, `frontend/out` and `backend/tests`. Today the root `node_modules` and the SQLite file go into the build context, and `COPY backend ./backend` puts the tests in the image.

### L2. Repeated code in the backend

- `UPDATE boards SET updated_at = CURRENT_TIMESTAMP ...` appears five times (`main.py:186`, `227`, `251`, `280`, `363`). Extract `touch_board(connection, board_id)` into `database.py`.
- The non-empty title validator is written twice (`main.py:38-44` and `55-63`). Define it once as `Title = Annotated[str, AfterValidator(strip_nonempty)]` and use `Title` and `Title | None`.
- `CardCreate(ColumnRename)` inherits only to reuse the validator. Once `Title` exists, declare `CardCreate` on its own.
- `require_mvp_user` builds the same 401 in two places (`main.py:128-146`). Merge them into one check: `if credentials is None or not (valid_username and valid_password)`.

### L3. Defensive code the coding standards say to avoid

- `database.py:55-56`: the check that raises if the seed user's username differs cannot happen with the committed seed. Remove it.
- `openrouter.py:36-40`: `chat_completion` repeats the empty-key check that `load_api_key` already does, and `load_dotenv` runs on every call. Load `.env` once at import and check the key in one place.

### L4. The column `key` includes the title

- **Where:** `KanbanBoard.tsx:261`, `key={`${column.id}-${column.title}`}`.
- **Problem:** A rename remounts the column and its children, which discards any open "Add a card" draft in that column. The key trick is not needed: after a successful save, the draft already holds the new title, and `saveTitle` already resets the draft when a save fails.
- **Fix:** Use `key={column.id}`, and in `KanbanColumn.saveTitle` call `setTitleDraft(title)` after a successful save so the trimmed value shows. When Part 10 lets the AI rename columns, sync the draft from props at that point.

### L5. Unneeded memo

`KanbanBoard.tsx:82`: `cardsById` memoizes a property access. Use `board.cards[activeCardId]` directly, after the `!board` guard.

### L6. Card move logic is complex because of the position constraint

`move_card` (`main.py:289-367`) and `shift_card_positions` exist only because of the constraint `UNIQUE (board_id, column_id, position)`: SQLite checks it row by row during an update. You could drop that constraint and keep `write_card_positions`, which already rewrites positions densely. That would remove `shift_card_positions` and the temporary-position step, and cut `move_card` roughly in half. The cost is a schema version bump to 2 plus a small migration in `initialize_database`, which currently refuses any version other than 0 or the current one. Do this only if the move code needs to change, for example for AI moves in Part 9.

### L7. Frontend scripts and config

- `frontend/package.json` `"start": "next start"` does not work with `output: "export"`. Remove it.
- `playwright.config.ts` runs the tests against `next dev`, not the static export that ships. Because the API is mocked, a static server on `out/` would test the real artifact, for example `npm run build && python3 -m http.server 3000 -d out`.

### L8. Unused data in the schema

`boards.updated_at` and `cards.updated_at` are written but never read, and card moves do not update `cards.updated_at`. Either leave them as documented future-proofing or drop them in the next schema bump (see L6).

### L9. Container runs as root

The image has no `USER`, so on Linux hosts `data/kanban.sqlite3` is created as root in the bind mount. Add a non-root user in the Dockerfile if Linux hosts matter.

### L10. Heading levels

Card titles are `<h4>` directly under the page `<h1>` (`KanbanCard.tsx:101`, `KanbanCardPreview.tsx:11`). Use `<h3>`, or `<h2>` if columns stay inputs, so screen readers get a consistent outline.

---

## Test gaps

| Gap | Suggested test |
|---|---|
| Deleting a card from the middle of a column, then creating one. `create_card` uses `COUNT(*)` as the new position, so it depends on delete reindexing correctly. The current delete test removes the last card only. | Delete `card-1`, create a card in `col-backlog`, assert 201 and the order `["card-2", <new>]`. |
| A rejected move leaves the board unchanged. | After the 422 for `position: 100`, `GET /api/board` equals the seed. |
| The drag-to-position calculation in `KanbanBoard.handleDragEnd` has no unit test. Only Playwright covers one cross-column drag. | Extract the position calculation next to `moveCard` in `src/lib/kanban.ts` and unit test same-column, cross-column and drop-on-column cases. |
| Type checking does not run in CI or `test:all` (see M2). | Add `tsc --noEmit` to `test:all`. |

## Documentation

- `docs/PLAN.md` Part 8 says "19 passed"; there are now 20 tests. Update it when H2 is committed.
- `CLAUDE.md` is untracked. Commit it with H2.
