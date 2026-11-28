# Frontend Guide

## Overview

This directory contains the Next.js 16 frontend, configured for static export. Sign-in remains in memory; the board is loaded from and saved to the FastAPI API.

## Technology

- Next.js 16 with the App Router
- React 19
- TypeScript
- Tailwind CSS 4
- `@dnd-kit/core`, `@dnd-kit/sortable`, and `@dnd-kit/utilities` for drag and drop
- Vitest and Testing Library for unit/component tests
- Playwright for browser tests

## Existing structure

- `src/app/page.tsx` renders `AuthGate`.
- `src/components/AuthGate.tsx` signs in by fetching the board with the entered credentials (the backend validates them) and passes it to `KanbanBoard` as `initialBoard`.
- `src/app/layout.tsx` defines the root layout, metadata, and local display/body fonts.
- `src/app/globals.css` defines Tailwind imports and the project CSS color variables.
- `src/components/KanbanBoard.tsx` loads the persisted board and sends rename, card CRUD, and move operations to the API.
- `src/components/KanbanColumn.tsx` renders a droppable column, saves its title on blur, and hosts card controls.
- `src/components/KanbanCard.tsx` renders a sortable card with edit and remove actions.
- `src/components/KanbanCardPreview.tsx` renders the drag overlay card.
- `src/components/NewCardForm.tsx` manages new-card form open state and submission.
- `src/lib/kanban.ts` defines board/card types, seed/demo data, and local drag-order calculation.
- `src/lib/boardApi.ts` sends authenticated same-origin requests and parses board responses.

## State and data model

The board uses a normalized shape:

- `BoardData` contains `columns` and a `cards` record.
- `Column` contains an ID, title, and ordered `cardIds`.
- `Card` contains an ID, title, and details string.
- `initialData` mirrors the backend's five fixed columns and eight seed cards for tests.
- Column IDs are fixed demo identifiers; column titles are editable.
- The backend response is the source of truth; React state changes only after successful API responses.
- Sign-in state also exists only in React state; reloading the page returns to the sign-in form.
- This client-side MVP sign-in is a UI gate, not a security boundary.
- Board requests send the entered credentials using HTTP Basic authentication and remain in memory.

Drag movement uses `moveCard()` in `src/lib/kanban.ts`. The helper handles card reordering, cross-column movement, and drops onto an empty column area.

## Styling

Use the CSS variables in `src/app/globals.css`:

- Accent yellow: `#ecad0a`
- Primary blue: `#209dd7`
- Secondary purple: `#753991`
- Dark navy: `#032147`
- Supporting gray: `#888888`

Prefer existing Tailwind utility and CSS-variable patterns. Use `font-display` for display text and the configured body font for normal text.

## Commands

Run commands from this directory:

- `npm install` installs dependencies.
- `npm run dev` starts the Next.js development server.
- `npm run build` builds the application.
- `npm run lint` runs ESLint.
- `npm run test:unit` runs Vitest unit/component tests.
- `npm run test:e2e` runs Playwright browser tests.
- `npm run test:all` runs unit and browser tests.
- `PM_E2E_REAL_API=1 npm run test:e2e -- --grep 'running FastAPI backend'` runs the live API browser test, starting and stopping Docker Compose if the app is not already running.

## Test conventions

- Vitest configuration is in `vitest.config.ts`.
- Unit/component test files use `src/**/*.test.ts` or `src/**/*.test.tsx`.
- Playwright configuration starts the frontend dev server on port 3000 and uses installed Google Chrome.
- Standard browser tests use an in-memory API route; the optional live API test forwards requests to the Docker app on port 8000 and restores its board data afterward.
- Google Chrome must be installed to run Playwright browser tests; no Playwright browser download is needed.
- Browser tests live in `tests/` and should use stable role or test-id selectors.

## Implementation guidelines

- Preserve existing drag-and-drop behavior and fixed five-column board.
- Keep IDs stable; add names or titles separately from identity.
- Test state transitions in `src/lib/kanban.ts` and user behavior in component or browser tests.
- Do not show a board mutation as successful until the backend returns the updated board.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
