# Backend Guide

## Overview

The backend is a FastAPI application that serves the static site at `/` and JSON API routes from `/api`.

## Structure

- `main.py` creates the FastAPI application and mounts static files.
- `database.py` initializes SQLite from the approved schema and contains board data helpers.
- `static/` contains files served at the site root.
- `tests/` contains backend pytest tests.
- `requirements.txt` contains pip dependencies.

## Conventions

- Use FastAPI idioms and Pydantic for request/response data.
- Keep API routes under `/api`.
- Protect board routes with the MVP HTTP Basic credentials.
- Use the approved `docs/kanban-schema.json` as the SQLite schema source.
- Keep static files out of Python modules.
- Do not expose secrets or environment variables to the frontend.
- Keep database connections scoped to requests and enable foreign keys on each connection.

## Commands

Run from the repository root:

```bash
python3 -m pip install -r backend/requirements.txt
python3 -m pytest backend/tests
python3 -m uvicorn backend.main:app --reload
```