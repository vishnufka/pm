import os
import re
from pathlib import Path

import httpx
from dotenv import load_dotenv

PROJECT_ROOT = Path(__file__).resolve().parents[1]
OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions"
REQUEST_TIMEOUT_SECONDS = 20.0


class OpenRouterError(Exception):
    pass


class OpenRouterConfigurationError(OpenRouterError):
    pass


class OpenRouterTimeoutError(OpenRouterError):
    pass


def load_api_key(env_file: Path = PROJECT_ROOT / ".env") -> str:
    load_dotenv(env_file)
    api_key = os.getenv("OPENROUTER_API_KEY", "").strip()
    if not api_key:
        raise OpenRouterConfigurationError(
            "OPENROUTER_API_KEY is not configured."
        )
    return api_key


def chat_completion(prompt: str, api_key: str | None = None) -> str:
    key = api_key if api_key is not None else load_api_key()
    if not key.strip():
        raise OpenRouterConfigurationError(
            "OPENROUTER_API_KEY is not configured."
        )

    try:
        response = httpx.post(
            OPENROUTER_URL,
            headers={"Authorization": f"Bearer {key.strip()}"},
            json={
                "model": "openrouter/auto",
                "messages": [{"role": "user", "content": prompt}],
            },
            timeout=REQUEST_TIMEOUT_SECONDS,
        )
    except httpx.TimeoutException as error:
        raise OpenRouterTimeoutError("OpenRouter request timed out.") from error
    except httpx.RequestError as error:
        raise OpenRouterError("Could not reach OpenRouter.") from error

    if not response.is_success:
        raise OpenRouterError(_upstream_error_message(response, key.strip()))

    try:
        content = response.json()["choices"][0]["message"]["content"]
    except (IndexError, KeyError, TypeError, ValueError) as error:
        raise OpenRouterError("OpenRouter returned an invalid response.") from error

    if not isinstance(content, str) or not content.strip():
        raise OpenRouterError("OpenRouter returned an empty response.")

    return content.strip()


def _upstream_error_message(response: httpx.Response, api_key: str) -> str:
    fallback = f"OpenRouter returned HTTP {response.status_code}."
    try:
        payload = response.json()
    except ValueError:
        return fallback

    error = payload.get("error") if isinstance(payload, dict) else None
    message = error.get("message") if isinstance(error, dict) else None
    if not isinstance(message, str) or not message.strip():
        return fallback

    message = message.replace(api_key, "[redacted]")
    message = re.sub(r"\bsk-or-v1-[A-Za-z0-9_-]+\b", "[redacted]", message)
    message = " ".join(message.split())
    if len(message) > 300:
        message = f"{message[:297]}..."
    return f"{fallback} {message}"
