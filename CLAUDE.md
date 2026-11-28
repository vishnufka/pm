# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Project requirements, coding standards, and color scheme live in AGENTS.md (imported below). `docs/PLAN.md` tracks delivery by part and must be reviewed before starting work. Parts 1-8 are done (Part 8's live OpenRouter check is blocked by insufficient credits), and the High/Medium findings in `docs/code-review.md` are fixed; Parts 9-10 (structured AI board updates, chat sidebar) are not started.

@AGENTS.md

Subdirectory guides with more detail: `backend/AGENTS.md`, `frontend/AGENTS.md`, `scripts/AGENTS.md`.

## Commands

Python uses the repo venv: `source .venv/bin/activate` (shell state does not persist between Bash calls, so activate in the same command or call `.venv/bin/python`). Install with `pip install -r backend/requirements-dev.txt`; `backend/requirements.txt` holds only the pinned runtime dependencies that ship in the image.

Run the full app (Docker, http://localhost:8000):

```sh
./scripts/start.sh      # docker compose up --build -d --wait
./scripts/stop.sh
```

Backend, from the repo root (imports are `backend.*`, so do not cd into `backend/`):

```sh
python -m pytest backend/tests
python -m pytest backend/tests/test_main.py::test_hello_api
python -m uvicorn backend.main:app --reload
```

Frontend, from `frontend/`:

```sh
npm run lint
npm run typecheck                  # tsc --noEmit, includes test files
npm run build                      # static export to frontend/out
npm run test:unit                  # Vitest
npx vitest run src/lib/kanban.test.ts
npm run test:e2e                   # Playwright, needs installed Google Chrome
npx playwright test -g "<test name>"
PM_E2E_REAL_API=1 npm run test:e2e -- --grep 'running FastAPI backend'   # against the Docker app
```

## Architecture

- **Single container, single origin.** The Dockerfile builds the Next.js app as a static export (`output: "export"`) and copies `frontend/out` into `backend/static`. FastAPI serves `/api/*` routes and mounts the static site at `/` last. The committed `backend/static/index.html` is only a placeholder for local backend runs and tests; the frontend has no Next.js server routes and calls `/api/...` same-origin.
- **Auth.** The frontend `AuthGate` signs in by fetching the board with the entered credentials, then passes that board to `KanbanBoard` as `initialBoard`; it has no credential check of its own. The credentials stay in React state only and go as HTTP Basic on every board request (`frontend/src/lib/boardApi.ts`). The backend validates them against the hardcoded `user`/`password` in `require_mvp_user` (`backend/main.py`), which returns the user ID that scopes the board lookup.
- **Board contract.** Every board mutation endpoint returns the full board in the normalized shape `{columns: [{id, title, cardIds}], cards: {id: {id, title, details}}}`. The frontend replaces its state with that response and makes no optimistic updates. Column IDs are fixed (`col-backlog`, ...); only titles change.
- **Database.** SQLite at `data/kanban.sqlite3`, mounted as a volume by `compose.yaml`. `docs/kanban-schema.json` is the source of truth for the schema DDL, the schema version (stored in `PRAGMA user_version`), and the seed user/board/cards. `initialize_database` runs in the FastAPI lifespan and creates and seeds the DB if it is missing. Changing the schema means editing that JSON and bumping its version; the Dockerfile copies it into the image. One connection per request, with `PRAGMA foreign_keys = ON`.
- **Card positions.** Cards have a unique position within each column, so reorders first move positions out of range (`shift_card_positions`) and then rewrite them densely (`write_card_positions`) inside one transaction. The frontend's `moveCard()` in `src/lib/kanban.ts` computes the target column and index for the drag; the backend `PUT /api/board/cards/{id}/position` is authoritative.
- **Testing seams.** Backend tests use `create_app(tmp_path / ...)` to get an isolated DB. Playwright tests intercept `**/api/board**` with an in-memory fake; the `PM_E2E_REAL_API` test forwards to the Docker app on port 8000 and restores the board afterward. `frontend/src/lib/kanban.ts` `initialData` mirrors the backend seed data.
- **OpenRouter.** `backend/openrouter.py` loads `OPENROUTER_API_KEY` from the root `.env` (passed into the container via `env_file`), uses model `openrouter/auto`, and redacts keys from upstream error messages. The only AI route is `POST /api/ai/connectivity`.
