import json
import sqlite3
from pathlib import Path


PROJECT_ROOT = Path(__file__).resolve().parents[1]
SCHEMA_PATH = PROJECT_ROOT / "docs" / "kanban-schema.json"
DEFAULT_DATABASE_PATH = PROJECT_ROOT / "data" / "kanban.sqlite3"


def initialize_database(database_path: Path) -> None:
    schema = json.loads(SCHEMA_PATH.read_text(encoding="utf-8"))
    schema_version = schema["schema_version"]
    database_path.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(database_path)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")

    try:
        version = connection.execute("PRAGMA user_version").fetchone()[0]
        if version not in (0, schema_version):
            raise RuntimeError(
                f"Unsupported database schema version {version}; "
                f"expected {schema_version}."
            )

        with connection:
            for table in schema["tables"]:
                connection.execute(table["create_sql"])

            _seed_mvp_board(connection, schema["seed_data"])

            if version == 0:
                connection.execute(f"PRAGMA user_version = {schema_version}")
    finally:
        connection.close()


def _seed_mvp_board(
    connection: sqlite3.Connection, seed_data: dict[str, object]
) -> None:
    user = seed_data["user"]
    board = seed_data["board"]
    columns = seed_data["columns"]
    cards = seed_data["cards"]

    existing_user = connection.execute(
        "SELECT username FROM users WHERE id = ?", (user["id"],)
    ).fetchone()
    if existing_user is None:
        connection.execute(
            "INSERT INTO users (id, username) VALUES (?, ?)",
            (user["id"], user["username"]),
        )
    elif existing_user["username"] != user["username"]:
        raise RuntimeError("The MVP user ID is already assigned to another username.")

    existing_board = connection.execute(
        "SELECT id FROM boards WHERE user_id = ?", (user["id"],)
    ).fetchone()
    if existing_board is not None:
        return

    connection.execute(
        "INSERT INTO boards (id, user_id) VALUES (?, ?)",
        (board["id"], board["user_id"]),
    )
    connection.executemany(
        "INSERT INTO board_columns (board_id, id, title, position) "
        "VALUES (?, ?, ?, ?)",
        [
            (board["id"], column["id"], column["title"], column["position"])
            for column in columns
        ],
    )
    connection.executemany(
        "INSERT INTO cards (board_id, id, column_id, title, details, position) "
        "VALUES (?, ?, ?, ?, ?, ?)",
        [
            (
                board["id"],
                card["id"],
                card["column_id"],
                card["title"],
                card["details"],
                card["position"],
            )
            for card in cards
        ],
    )


def get_board_id(connection: sqlite3.Connection, user_id: str) -> str:
    row = connection.execute(
        "SELECT id FROM boards WHERE user_id = ?", (user_id,)
    ).fetchone()
    if row is None:
        raise LookupError("Board not found.")
    return row["id"]


def get_board_data(connection: sqlite3.Connection, board_id: str) -> dict:
    columns = connection.execute(
        "SELECT id, title FROM board_columns "
        "WHERE board_id = ? ORDER BY position",
        (board_id,),
    ).fetchall()
    cards = connection.execute(
        "SELECT id, column_id, title, details FROM cards "
        "WHERE board_id = ? ORDER BY column_id, position",
        (board_id,),
    ).fetchall()

    cards_by_id = {
        card["id"]: {
            "id": card["id"],
            "title": card["title"],
            "details": card["details"],
        }
        for card in cards
    }
    card_ids_by_column: dict[str, list[str]] = {
        column["id"]: [] for column in columns
    }
    for card in cards:
        card_ids_by_column[card["column_id"]].append(card["id"])

    return {
        "columns": [
            {
                "id": column["id"],
                "title": column["title"],
                "cardIds": card_ids_by_column[column["id"]],
            }
            for column in columns
        ],
        "cards": cards_by_id,
    }


def get_card_ids(
    connection: sqlite3.Connection, board_id: str, column_id: str
) -> list[str]:
    rows = connection.execute(
        "SELECT id FROM cards WHERE board_id = ? AND column_id = ? "
        "ORDER BY position",
        (board_id, column_id),
    ).fetchall()
    return [row["id"] for row in rows]


def shift_card_positions(
    connection: sqlite3.Connection, board_id: str, column_ids: list[str]
) -> None:
    for column_id in column_ids:
        maximum = connection.execute(
            "SELECT MAX(position) FROM cards "
            "WHERE board_id = ? AND column_id = ?",
            (board_id, column_id),
        ).fetchone()[0]
        if maximum is None:
            continue
        connection.execute(
            "UPDATE cards SET position = position + ? "
            "WHERE board_id = ? AND column_id = ?",
            (maximum + 1, board_id, column_id),
        )


def write_card_positions(
    connection: sqlite3.Connection,
    board_id: str,
    column_id: str,
    card_ids: list[str],
) -> None:
    connection.executemany(
        "UPDATE cards SET position = ? "
        "WHERE board_id = ? AND column_id = ? AND id = ?",
        [
            (position, board_id, column_id, card_id)
            for position, card_id in enumerate(card_ids)
        ],
    )
