# Frontend Guide

## Overview

This directory contains the Next.js 16 frontend. It is currently a client-side MVP demo with an in-memory sign-in state and Kanban board, configured for static export. It does not yet call the backend API.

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
- `src/components/AuthGate.tsx` requires the MVP username and password before showing the board.
- `src/app/layout.tsx` defines the root layout, metadata, and local display/body fonts.
- `src/app/globals.css` defines Tailwind imports and the project CSS color variables.
- `src/components/KanbanBoard.tsx` owns in-memory board state and drag-end, rename, add, and delete handlers.
- `src/components/KanbanColumn.tsx` renders a droppable column, column title input, card list, and add-card form.
- `src/components/KanbanCard.tsx` renders a sortable card and remove action.
- `src/components/KanbanCardPreview.tsx` renders the drag overlay card.
- `src/components/NewCardForm.tsx` manages new-card form open state and submission.
- `src/lib/kanban.ts` defines board/card types, initial demo data, card movement, and ID creation.

## State and data model

The board uses a normalized shape:

- `BoardData` contains `columns` and a `cards` record.
- `Column` contains an ID, title, and ordered `cardIds`.
- `Card` contains an ID, title, and details string.
- `initialData` provides five fixed columns and eight demo cards.
- Column IDs are fixed demo identifiers; column titles are editable.
- Board mutations currently happen only in React state.
- Sign-in state also exists only in React state; reloading the page returns to the sign-in form.
- This client-side MVP sign-in is a UI gate, not a security boundary.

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

## Test conventions

- Vitest configuration is in `vitest.config.ts`.
- Unit/component test files use `src/**/*.test.ts` or `src/**/*.test.tsx`.
- Playwright configuration starts the frontend dev server on port 3000 and uses installed Google Chrome.
- Google Chrome must be installed to run Playwright browser tests; no Playwright browser download is needed.
- Browser tests live in `tests/` and should use stable role or test-id selectors.

## Implementation guidelines

- Preserve existing drag-and-drop behavior and fixed five-column board during backend integration.
- Keep IDs stable; add names or titles separately from identity.
- Test state transitions in `src/lib/kanban.ts` and user behavior in component or browser tests.
- Do not introduce a second state model when replacing the demo unless persistence requires it.
- Do not add authentication or API behavior to the frontend before the corresponding planned step.
