# OpenRouter connectivity

The backend reads `OPENROUTER_API_KEY` from the process environment or the repository-root `.env` file. Docker Compose passes `.env` values into the backend container. The key is never included in the static frontend or API responses.

The protected `POST /api/ai/connectivity` endpoint sends a short `2 + 2` prompt to OpenRouter using its `openrouter/auto` model router. It returns the model response in an `answer` field. Missing configuration, timeouts, and upstream errors return distinct HTTP errors without exposing the key. When OpenRouter supplies an error message, the backend includes a shortened, redacted diagnostic in the response.

## Test locally

Start the app:

```sh
./scripts/start.sh
```

Call the connectivity endpoint:

```sh
curl -i -u user:password -X POST http://localhost:8000/api/ai/connectivity
```

A successful response is `200` with an answer such as `{"answer":"4"}`. Stop the app with `./scripts/stop.sh`.

The live request depends on the OpenRouter account having available credits. The configured account returned HTTP 402 (insufficient credits); this project will not purchase credits, so a successful live response is not verified.

Backend tests mock OpenRouter and do not require a live API call:

```sh
backend/.venv/bin/python -m pytest backend/tests
```
