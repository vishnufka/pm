# Backend Guide

## Overview

The backend is a FastAPI application that serves the static site at `/` and JSON API routes from `/api`.

## Structure

- `main.py` creates the FastAPI application and mounts static files.
- `static/` contains files served at the site root.
- `tests/` contains backend pytest tests.
- `requirements.txt` contains pip dependencies.

## Conventions

- Use FastAPI idioms and Pydantic for request/response data.
- Keep API routes under `/api`.
- Keep static files out of Python modules.
- Do not expose secrets or environment variables to the frontend.
- Create database initialization in this package during the database phase.

## Commands

Run from this directory:

```bash
python3 -m pip install -r requirements.txt
python3 -m pytest
python3 -m uvicorn main:app --reload
```