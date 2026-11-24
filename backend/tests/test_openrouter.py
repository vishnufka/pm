import httpx
import pytest
from fastapi.testclient import TestClient

from backend import openrouter
from backend.main import create_app
from backend.openrouter import (
    OpenRouterConfigurationError,
    OpenRouterError,
    OpenRouterTimeoutError,
)


def test_load_api_key_from_env_file(tmp_path, monkeypatch):
    env_file = tmp_path / ".env"
    env_file.write_text("OPENROUTER_API_KEY=test-key\n", encoding="utf-8")
    monkeypatch.delenv("OPENROUTER_API_KEY", raising=False)

    assert openrouter.load_api_key(env_file) == "test-key"


def test_load_api_key_reports_missing_configuration(tmp_path, monkeypatch):
    monkeypatch.delenv("OPENROUTER_API_KEY", raising=False)

    with pytest.raises(
        OpenRouterConfigurationError,
        match="OPENROUTER_API_KEY is not configured",
    ):
        openrouter.load_api_key(tmp_path / "missing.env")


def test_chat_completion_sends_auth_and_parses_answer(monkeypatch):
    captured = {}

    def fake_post(url, *, headers, json, timeout):
        captured.update(
            url=url, headers=headers, json=json, timeout=timeout
        )
        return httpx.Response(
            200,
            json={"choices": [{"message": {"content": " 4 \n"}}]},
        )

    monkeypatch.setattr(openrouter.httpx, "post", fake_post)

    answer = openrouter.chat_completion("What is 2 + 2?", "test-key")

    assert answer == "4"
    assert captured == {
        "url": openrouter.OPENROUTER_URL,
        "headers": {"Authorization": "Bearer test-key"},
        "json": {
            "model": "openrouter/auto",
            "messages": [
                {"role": "user", "content": "What is 2 + 2?"}
            ]
        },
        "timeout": openrouter.REQUEST_TIMEOUT_SECONDS,
    }


def test_chat_completion_handles_timeout(monkeypatch):
    def timeout(*args, **kwargs):
        raise httpx.ReadTimeout("timed out")

    monkeypatch.setattr(openrouter.httpx, "post", timeout)

    with pytest.raises(OpenRouterTimeoutError, match="timed out"):
        openrouter.chat_completion("What is 2 + 2?", "test-key")


def test_chat_completion_does_not_expose_upstream_error_body(monkeypatch):
    def unauthorized(*args, **kwargs):
        return httpx.Response(
            401, json={"error": {"message": "invalid test-key"}}
        )

    monkeypatch.setattr(openrouter.httpx, "post", unauthorized)

    with pytest.raises(OpenRouterError, match="HTTP 401") as error:
        openrouter.chat_completion("What is 2 + 2?", "test-key")
    assert "test-key" not in str(error.value)


def test_chat_completion_includes_sanitized_upstream_diagnostic(monkeypatch):
    monkeypatch.setattr(
        openrouter.httpx,
        "post",
        lambda *args, **kwargs: httpx.Response(
            400,
            json={
                "error": {
                    "message": "No default model configured for test-key"
                }
            },
        ),
    )

    with pytest.raises(
        OpenRouterError, match="No default model configured"
    ) as error:
        openrouter.chat_completion("What is 2 + 2?", "test-key")

    assert "test-key" not in str(error.value)


def test_chat_completion_rejects_malformed_response(monkeypatch):
    monkeypatch.setattr(
        openrouter.httpx,
        "post",
        lambda *args, **kwargs: httpx.Response(200, content=b"not-json"),
    )

    with pytest.raises(OpenRouterError, match="invalid response"):
        openrouter.chat_completion("What is 2 + 2?", "test-key")


def test_connectivity_route_requires_auth_and_returns_answer(
    tmp_path, monkeypatch
):
    monkeypatch.setattr(
        "backend.main.chat_completion", lambda prompt: "4"
    )
    with TestClient(create_app(tmp_path / "kanban.sqlite3")) as client:
        assert client.post("/api/ai/connectivity").status_code == 401
        response = client.post(
            "/api/ai/connectivity", auth=("user", "password")
        )

    assert response.status_code == 200
    assert response.json() == {"answer": "4"}


@pytest.mark.parametrize(
    ("error", "status_code", "message"),
    [
        (
            OpenRouterConfigurationError("OPENROUTER_API_KEY is not configured."),
            503,
            "OPENROUTER_API_KEY is not configured.",
        ),
        (
            OpenRouterTimeoutError("OpenRouter request timed out."),
            504,
            "OpenRouter request timed out.",
        ),
        (OpenRouterError("OpenRouter returned HTTP 401."), 502, "HTTP 401"),
    ],
)
def test_connectivity_route_returns_safe_upstream_errors(
    tmp_path, monkeypatch, error, status_code, message
):
    def fail_request(prompt):
        raise error

    monkeypatch.setattr("backend.main.chat_completion", fail_request)
    with TestClient(create_app(tmp_path / "kanban.sqlite3")) as client:
        response = client.post(
            "/api/ai/connectivity", auth=("user", "password")
        )

    assert response.status_code == status_code
    assert message in response.json()["detail"]
