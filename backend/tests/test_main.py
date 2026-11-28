import sqlite3
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Iterator

import pytest
from fastapi.testclient import TestClient

from backend.main import create_app


AUTH = ("user", "password")


@pytest.fixture
def database_path(tmp_path: Path) -> Path:
    return tmp_path / "data" / "kanban.sqlite3"


@pytest.fixture
def client(database_path: Path) -> Iterator[TestClient]:
    with TestClient(create_app(database_path)) as test_client:
        yield test_client


def test_index_serves_static_page(client: TestClient):
    response = client.get("/")

    assert response.status_code == 200
    assert "Project Management MVP" in response.text


def test_hello_api(client: TestClient):
    response = client.get("/api/hello")

    assert response.status_code == 200
    assert response.json() == {"message": "Hello from FastAPI"}


def test_concurrent_board_requests_succeed(client: TestClient):
    with ThreadPoolExecutor(10) as executor:
        codes = list(
            executor.map(
                lambda _: client.get("/api/board", auth=AUTH).status_code,
                range(20),
            )
        )

    assert codes == [200] * 20


def test_board_requires_valid_mvp_credentials(client: TestClient):
    assert client.get("/api/board").status_code == 401
    assert client.get("/api/board", auth=("user", "wrong")).status_code == 401
    assert (
        client.post(
            "/api/board/columns/col-backlog/cards",
            json={"title": "Unauthenticated"},
        ).status_code
        == 401
    )

    response = client.get("/api/board", auth=AUTH)
    assert response.status_code == 200


def test_board_is_seeded_from_the_demo(client: TestClient, database_path: Path):
    response = client.get("/api/board", auth=AUTH)

    assert response.status_code == 200
    board = response.json()
    assert [column["id"] for column in board["columns"]] == [
        "col-backlog",
        "col-discovery",
        "col-progress",
        "col-review",
        "col-done",
    ]
    assert board["columns"][0]["cardIds"] == ["card-1", "card-2"]
    assert len(board["cards"]) == 8
    assert database_path.exists()

    with sqlite3.connect(database_path) as connection:
        assert connection.execute("PRAGMA user_version").fetchone()[0] == 1


def test_rename_and_card_crud(client: TestClient):
    renamed = client.patch(
        "/api/board/columns/col-backlog",
        auth=AUTH,
        json={"title": "Planned"},
    )
    assert renamed.status_code == 200
    assert renamed.json()["columns"][0]["title"] == "Planned"

    created = client.post(
        "/api/board/columns/col-backlog/cards",
        auth=AUTH,
        json={"title": "  New card  ", "details": "Notes"},
    )
    assert created.status_code == 201
    board = created.json()
    card_id = board["columns"][0]["cardIds"][-1]
    assert board["cards"][card_id]["title"] == "New card"
    assert board["cards"][card_id]["details"] == "Notes"

    updated = client.patch(
        f"/api/board/cards/{card_id}",
        auth=AUTH,
        json={"title": "Edited card", "details": ""},
    )
    assert updated.status_code == 200
    assert updated.json()["cards"][card_id] == {
        "id": card_id,
        "title": "Edited card",
        "details": "",
    }

    deleted = client.delete(f"/api/board/cards/{card_id}", auth=AUTH)
    assert deleted.status_code == 200
    assert card_id not in deleted.json()["cards"]
    assert deleted.json()["columns"][0]["cardIds"] == ["card-1", "card-2"]


def test_card_moves_preserve_order(client: TestClient):
    moved = client.put(
        "/api/board/cards/card-2/position",
        auth=AUTH,
        json={"column_id": "col-discovery", "position": 0},
    )
    assert moved.status_code == 200
    board = moved.json()
    assert board["columns"][0]["cardIds"] == ["card-1"]
    assert board["columns"][1]["cardIds"] == ["card-2", "card-3"]

    reordered = client.put(
        "/api/board/cards/card-2/position",
        auth=AUTH,
        json={"column_id": "col-discovery", "position": 1},
    )
    assert reordered.status_code == 200
    assert reordered.json()["columns"][1]["cardIds"] == ["card-3", "card-2"]

    emptied = client.delete("/api/board/cards/card-6", auth=AUTH)
    assert emptied.status_code == 200
    assert emptied.json()["columns"][3]["cardIds"] == []

    moved_to_empty_column = client.put(
        "/api/board/cards/card-2/position",
        auth=AUTH,
        json={"column_id": "col-review", "position": 0},
    )
    assert moved_to_empty_column.status_code == 200
    assert moved_to_empty_column.json()["columns"][1]["cardIds"] == ["card-3"]
    assert moved_to_empty_column.json()["columns"][3]["cardIds"] == ["card-2"]


def test_invalid_ids_and_payloads_return_errors(client: TestClient):
    assert (
        client.patch(
            "/api/board/columns/missing",
            auth=AUTH,
            json={"title": "Unknown"},
        ).status_code
        == 404
    )
    assert (
        client.post(
            "/api/board/columns/missing/cards",
            auth=AUTH,
            json={"title": "Card"},
        ).status_code
        == 404
    )
    assert (
        client.post(
            "/api/board/columns/col-backlog/cards",
            auth=AUTH,
            json={"title": "   "},
        ).status_code
        == 422
    )
    assert (
        client.patch("/api/board/cards/card-1", auth=AUTH, json={}).status_code
        == 422
    )
    assert (
        client.patch(
            "/api/board/cards/missing",
            auth=AUTH,
            json={"title": "Unknown"},
        ).status_code
        == 404
    )
    assert (
        client.delete("/api/board/cards/missing", auth=AUTH).status_code == 404
    )
    assert (
        client.put(
            "/api/board/cards/card-1/position",
            auth=AUTH,
            json={"column_id": "missing", "position": 0},
        ).status_code
        == 404
    )
    assert (
        client.put(
            "/api/board/cards/card-1/position",
            auth=AUTH,
            json={"column_id": "col-done", "position": 100},
        ).status_code
        == 422
    )


def test_board_changes_persist_after_reinitialization(database_path: Path):
    with TestClient(create_app(database_path)) as first_client:
        first_client.patch(
            "/api/board/columns/col-backlog",
            auth=AUTH,
            json={"title": "Planned"},
        )

    with TestClient(create_app(database_path)) as second_client:
        response = second_client.get("/api/board", auth=AUTH)

    assert response.status_code == 200
    assert response.json()["columns"][0]["title"] == "Planned"


def test_create_after_deleting_a_middle_card_appends(client: TestClient):
    client.put(
        "/api/board/cards/card-3/position",
        auth=AUTH,
        json={"column_id": "col-backlog", "position": 1},
    )
    deleted = client.delete("/api/board/cards/card-3", auth=AUTH)
    assert deleted.json()["columns"][0]["cardIds"] == ["card-1", "card-2"]

    created = client.post(
        "/api/board/columns/col-backlog/cards",
        auth=AUTH,
        json={"title": "New card", "details": ""},
    )
    assert created.status_code == 201
    card_ids = created.json()["columns"][0]["cardIds"]
    assert card_ids[:2] == ["card-1", "card-2"]
    assert len(card_ids) == 3


def test_rejected_move_leaves_board_unchanged(client: TestClient):
    before = client.get("/api/board", auth=AUTH).json()
    rejected = client.put(
        "/api/board/cards/card-1/position",
        auth=AUTH,
        json={"column_id": "col-done", "position": 100},
    )
    assert rejected.status_code == 422
    assert client.get("/api/board", auth=AUTH).json() == before
