# Project Management MVP Plan

## Delivery rules

- Complete one part at a time and stop for approval when the plan names an approval gate.
- Keep the MVP on one user, one board, and fixed column identities.
- Use hardcoded sign-in credentials for the MVP while storing the schema in a way that supports multiple future users.
- Run backend dependencies with pip and run the application locally in Docker.
- Use the project color scheme and existing frontend components unless a later step explicitly replaces them.
- Mark a checklist item complete only after its tests pass and the success criteria are met.

## Part 1: Plan

- [x] Review the existing root instructions and this plan.
- [x] Record the existing frontend structure, state model, and test setup in `frontend/AGENTS.md`.
- [x] Expand the remaining implementation phases below with implementation steps, tests, and success criteria.
- [x] Pause for user review and approval of the plan.

Tests and success criteria:

- [x] All planned parts have implementation steps, tests, and success criteria.
- [x] `frontend/AGENTS.md` accurately describes the current Next.js demo and commands.
- [x] There are no implementation changes outside planning documentation.

## Part 2: Docker and backend scaffolding

- [x] Create a minimal Python FastAPI application in `backend/`.
- [x] Add the Python dependencies and package configuration needed for FastAPI and HTTP/API testing.
- [x] Add a Docker build that packages the backend and a local static-site output.
- [x] Add a minimal static `hello world` page and serve it at `/`.
- [x] Add a health or hello API route and verify it through a real HTTP request.
- [x] Add start and stop scripts for macOS, Linux, and Windows in `scripts/`.
- [x] Document the local build and run commands in the root README, keeping it minimal.

Tests:

- [x] Backend unit tests cover the hello route and application startup.
- [x] A Docker build succeeds.
- [x] The container serves the static page at `/`.
- [x] The API route returns a successful JSON response.
- [x] macOS/Linux start and stop scripts complete successfully.
- [ ] Windows start and stop scripts complete successfully. Not executable in this macOS environment.

Verification result:

- `backend/tests/test_main.py`: 2 tests passed.
- Docker Compose built the image and started the container successfully.
- `curl` confirmed the static page and `/api/hello` response.
- `./scripts/start.sh` started the app at `http://localhost:8000`.
- `./scripts/stop.sh` removed the container and network.
- Windows `.bat` scripts exist but were not executed on Windows.

Success criteria:

- [x] The app starts in Docker.
- [x] `/` shows the static hello page.
- [x] A browser or HTTP client can call the API and receive the expected response.
- [x] Stopping through the macOS/Linux script stops the container.

## Part 3: Static frontend integration

- [x] Configure Next.js for static export.
- [x] Build the existing Kanban demo for static hosting.
- [x] Serve the static export from FastAPI at `/`.
- [x] Preserve the existing five-column board and its initial demo data.
- [x] Configure the Docker build to produce and copy the frontend export.

Tests:

- [x] Frontend unit tests cover column renaming, card creation, card removal, and card movement helpers.
- [x] Playwright tests cover board rendering, card creation, and drag-and-drop between columns.
- [x] Static-export build succeeds as part of the Docker build.
- [x] Container integration check loads `/`, confirms the five named columns and column elements, verifies a static Next.js asset, and calls `/api/hello`.

Verification result:

- Frontend unit tests: 6 passed.
- Frontend lint: passed.
- Backend tests: 2 passed.
- Playwright browser tests: 3 passed using installed system Chrome selected by the Playwright configuration.
- Explicitly set the Next.js Turbopack root and Playwright web-server working directory to `frontend/` so additional repository-root npm lockfiles do not redirect frontend module resolution.
- Docker multi-stage build produced the Next.js static export and started the combined app.
- HTTP checks confirmed the Kanban board, all five columns, a built CSS asset, and the hello API.

Success criteria:

- [x] `/` in Docker displays the complete demo Kanban board.
- [x] Existing unit and browser tests pass.
- [x] No frontend development server is required in the container.

## Part 4: Fake sign-in experience

- [x] Add a login view for the hardcoded credentials `user` and `password`.
- [x] Require authentication before rendering the Kanban board at `/`.
- [x] Reject incorrect or empty credentials with clear inline feedback.
- [x] Add a logout action that clears the in-memory or browser session.
- [x] Keep sign-in state isolated to the MVP session and avoid adding unnecessary authentication features.

Tests:

- [x] Unit tests cover valid login, invalid login, logout, and unauthenticated rendering.
- [x] Playwright tests cover login success, login failure, direct access behavior, and logout.

Verification result:

- Frontend unit tests: 9 passed.
- Frontend lint: passed.
- Static export build: passed.
- Playwright browser tests: 6 passed using installed system Chrome.
- Docker integration check confirmed `/` serves the sign-in view without rendering board columns, and `/api/hello` remains available.
- Authentication is intentionally in-memory; refreshing the page requires signing in again.

Success criteria:

- [x] Unauthenticated users see login and cannot see the board.
- [x] `user` / `password` grants access.
- [x] Logout returns the user to login.
- [x] Invalid credentials do not expose the board.

## Part 5: Database modeling

- [x] Propose a SQLite schema that supports future users and one board per user.
- [x] Save a proposed schema in JSON under `docs/`.
- [x] Document table relationships, identifiers, column/card ordering, timestamps, and constraints.
- [x] Document SQLite initialization behavior for a missing database.
- [x] Keep the proposal limited to the required MVP entities and ordering data.

Tests and documentation checks:

- [x] JSON schema parses successfully.
- [x] The schema contains a user-to-board relationship with one board per user.
- [x] Fixed Kanban column identities and card ordering are represented or explicitly constrained.
- [x] The document explains migration or initialization behavior for the MVP.

Success criteria:

- [x] The database design is reviewed and approved by the user before backend persistence is implemented.

## Part 6: Backend Kanban API

- [x] Implement SQLite database creation and startup initialization.
- [x] Implement the agreed schema and seed one board for the hardcoded user.
- [x] Add routes to read and update the user's board.
- [x] Support column renaming, card create/edit/delete, and card movement in the API.
- [x] Add clear request validation and JSON error responses.
- [x] Ensure only the signed-in MVP user can access the board with HTTP Basic authentication.

Tests:

- [x] Backend unit tests cover database creation and seeding.
- [x] API tests cover board read, column rename, card create/edit/delete, and card moves.
- [x] Tests cover invalid IDs, missing fields, and repeated/malformed updates.
- [x] Persistence tests close and reopen the database.

Verification result:

- `backend/.venv/bin/python -m pytest backend/tests`: 8 passed.
- Docker build and startup succeeded; Compose waited until the API healthcheck passed.
- HTTP checks confirmed unauthenticated board access returns 401 and authenticated access returns the seeded five-column, eight-card board.
- Persistence was verified across container recreation; the database is stored in the mounted `./data` directory.
- Compose binds the service to `127.0.0.1:8000`.

Success criteria:

- [x] The database is created automatically when absent.
- [x] API operations persist and survive backend restarts.
- [x] Invalid operations return predictable errors.
- [x] Backend tests pass without external services.

## Part 7: Frontend and backend integration

- [x] Replace the frontend's in-memory initial state with board API reads.
- [x] Send column rename, card create/edit/delete, and drag-and-drop changes to the backend.
- [x] Add loading and error states for API operations.
- [x] Ensure the UI refreshes from persisted state after successful updates.
- [x] Preserve drag-and-drop and support card editing while persisting every change.

Tests:

- [x] Frontend unit tests cover API loading, mutation callbacks, success refresh, and failure states.
- [x] Playwright tests verify login followed by persisted board changes across page reloads.
- [x] Integration tests exercise frontend requests against the backend.

Verification result:

- `npm --prefix frontend run test:all`: 10 unit tests and 7 browser tests passed; the opt-in live-backend test is skipped by default.
- `PM_E2E_REAL_API=1 npm --prefix frontend run test:e2e -- --grep 'running FastAPI backend'`: passed with Docker initially stopped; the test started Compose, verified column rename and card create/edit/move/delete across reload and container restart, restored the board, and stopped the app it had started.
- `npm --prefix frontend run lint` and `npm --prefix frontend run build`: passed.
- `backend/.venv/bin/python -m pytest backend/tests`: 8 passed.
- `git diff --check`: passed.
- The live browser test restored the seed board; Docker was stopped and its generated test database was removed.

Success criteria:

- [x] Board changes survive reload and backend restart.
- [x] Every Kanban interaction updates the persisted board.
- [x] API failures are visible and do not falsely indicate a successful update.
- [x] Comprehensive frontend, backend, and integration tests pass.

## Part 8: OpenRouter connectivity

- [x] Configure the backend to load `OPENROUTER_API_KEY` from the project root `.env`.
- [x] Add a small OpenRouter client wrapper.
- [x] Add the protected `POST /api/ai/connectivity` route that asks `2 + 2`.
- [x] Keep the AI key on the backend and out of frontend code.
- [x] Add a timeout and concise error handling for AI failures.

Tests:

- [x] Unit tests mock OpenRouter and verify request construction, headers, response handling, and safe errors.
- [ ] A live connectivity test returns the answer to `2 + 2`. The user tested the endpoint; OpenRouter returned HTTP 402 (insufficient credits), so a successful live response was not verified. See [OPENROUTER.md](./OPENROUTER.md).

Verification result:

- `backend/.venv/bin/python -m pytest backend/tests`: 19 passed without external API calls.
- Docker built and started with the new dependency; an unauthenticated connectivity request returned 401.
- Confirmed `OPENROUTER_API_KEY` is configured in the root `.env` and is present in the container environment without displaying its value.
- An initial user-run live request returned HTTP 400 (`No models provided`). The backend now explicitly uses OpenRouter's `openrouter/auto` router.
- The user's subsequent live request reached OpenRouter but returned HTTP 402 (insufficient credits). The user does not want to purchase credits, so no successful live response will be pursued.
- Upstream error details are surfaced in a shortened, redacted form so future failures can be diagnosed without exposing the key.

Success criteria:

- [ ] The backend's live call to OpenRouter using the project API key returns an answer; blocked by insufficient credits and intentionally not pursued.
- [x] Missing or invalid credentials produce a clear backend error without exposing the key.
- [x] No AI key is bundled or returned to the frontend.

## Project stopping decision

- Part 8's implementation, mocked tests, and documentation are complete.
- Live OpenRouter success is not verified because the configured account has insufficient credits. No credits will be purchased for this project.
- Parts 9 and 10 are intentionally not implemented. The project ends after Part 8.

## Code review fixes (2026-11-27)

The findings are in [code-review.md](./code-review.md). Fixed: H1, H2, M1-M8, L1, L4, and the backend test gaps.

- Removed the committed root `node_modules`, root `package.json`/`package-lock.json`, and `frontend/test-results`.
- Sign-in validates credentials by fetching the board; `KanbanBoard` receives it as `initialBoard`.
- Cards store empty details; the "No details yet." placeholder is display-only.
- Non-JSON error responses fall back to "Board request failed (status)."
- Pinned Python dependencies; test tools moved to `backend/requirements-dev.txt`; the image uses Python 3.15 to match the venv.
- `.env` is optional in `compose.yaml`; `.dockerignore` excludes `node_modules`, `data`, `.env`, `frontend/out`, and `backend/tests`.
- Upgraded `next` and `eslint-config-next` to 16.4.6; `npm audit --omit=dev` reports 0 vulnerabilities. Seven dev-only advisories remain through vitest 3.
- Added keyboard dragging, and fixed drops into empty columns: collision detection prefers the droppable under the pointer.
- Renaming a column no longer remounts it, so an open card draft survives.

Verification result:

- `python -m pytest backend/tests`: 22 passed.
- `npm run typecheck`, `npm run lint`, `npm run build`: passed.
- `npm run test:unit`: 12 passed.
- `npm run test:e2e`: 9 passed over five consecutive runs; the live-backend test passed against Docker.
- Docker started without `.env` (AI route returned 503) and, with `.env`, received the API key.

## Part 9: Structured board-aware AI backend

- [ ] Define a structured response containing the assistant's message and an optional complete or patch-style Kanban update.
- [ ] Send the current board JSON, user question, and conversation history to OpenRouter on each chat request.
- [ ] Validate structured AI output against the backend schema before applying updates.
- [ ] Apply an approved update atomically to the user's persisted board.
- [ ] Limit updates to valid column and card IDs and fixed board structure.
- [ ] Preserve conversation history for the current session.

Tests:

- [ ] Mock tests cover text-only responses and create/edit/move/delete board updates.
- [ ] Tests cover malformed JSON, invalid IDs, missing fields, and rejected operations.
- [ ] Tests verify board state is unchanged after a rejected update.
- [ ] Tests verify conversation history is included in the AI request.

Success criteria:

- [ ] The AI response is a validated structured output.
- [ ] The backend can apply supported board updates safely and atomically.
- [ ] Invalid AI output cannot corrupt the board or database.
- [ ] Relevant tests pass with mocked AI responses and the live basic connectivity check passes.

## Part 10: AI chat sidebar

- [ ] Add a responsive sidebar or chat panel to the authenticated UI.
- [ ] Add message history, text input, send action, loading state, and AI error state.
- [ ] Send user questions and receive the structured backend response.
- [ ] Apply no local state change until the backend confirms the board update.
- [ ] Refresh the Kanban board automatically after a confirmed AI update.
- [ ] Match the existing visual style and project color scheme.

Tests:

- [ ] Component tests cover chat rendering, sending, loading, AI text responses, board updates, and errors.
- [ ] Playwright tests cover the full chat flow with a mock backend.
- [ ] Integration tests cover AI update requests and automatic board refresh.
- [ ] Desktop and narrow viewport checks confirm the sidebar remains usable.

Success criteria:

- [ ] The user can chat from the authenticated board view.
- [ ] AI text responses appear in the sidebar.
- [ ] AI-created, edited, moved, or deleted cards update the board and UI automatically.
- [ ] The chat and board remain usable at desktop and narrow viewport widths.

## Verification matrix

| Part | Required checks |
|---|---|
| 1 | Plan review and frontend documentation |
| 2 | Docker build, container startup, static `/`, API call, start/stop scripts |
| 3 | Frontend unit tests, Playwright tests, static export, Docker integration |
| 4 | Login/logout unit and browser tests |
| 5 | Schema JSON validation and user approval |
| 6 | Backend unit/API/persistence tests |
| 7 | Frontend/backend integration and reload persistence tests |
| 8 | Mocked connectivity tests pass; live success blocked by HTTP 402 insufficient credits |
| 9 | Not implemented; project stopped after Part 8 |
| 10 | Not implemented; project stopped after Part 8 |
