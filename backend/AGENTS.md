# Backend Guide

## Overview

The backend is a FastAPI application that serves the static site at `/` and JSON API routes from `/api`.

## Structure

- `main.py` creates the FastAPI application and mounts static files.
- `database.py` initializes SQLite from the approved schema and contains board data helpers.
- `openrouter.py` loads the backend API key from the repository root `.env` and calls OpenRouter.
- `static/` contains files served at the site root.
- `tests/` contains backend pytest tests.
- `requirements.txt` contains pinned runtime pip dependencies; `requirements-dev.txt` adds test tools.

## Conventions

- Use FastAPI idioms and Pydantic for request/response data.
- Keep API routes under `/api`.
- Protect board routes with the MVP HTTP Basic credentials.
- Keep OpenRouter credentials on the backend; `/api/ai/connectivity` is a protected connectivity check.
- Use the approved `docs/kanban-schema.json` as the SQLite schema source.
- Keep static files out of Python modules.
- Do not expose secrets or environment variables to the frontend.
- Keep database connections scoped to requests and enable foreign keys on each connection.

## Commands

Run from the repository root:

```bash
python3 -m pip install -r backend/requirements-dev.txt
python3 -m pytest backend/tests
python3 -m uvicorn backend.main:app --reload
```

With the app running and `OPENROUTER_API_KEY` set in the repository root `.env`, test OpenRouter using:

```bash
curl -u user:password -X POST http://localhost:8000/api/ai/connectivity
```