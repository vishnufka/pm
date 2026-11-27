from contextlib import asynccontextmanager
from pathlib import Path
import secrets
import sqlite3
from typing import Annotated
from uuid import uuid4

from fastapi import Depends, FastAPI, HTTPException, Request, status
from fastapi.security import HTTPBasic, HTTPBasicCredentials
from pydantic import BaseModel, field_validator, model_validator
from fastapi.staticfiles import StaticFiles

from backend.database import (
    DEFAULT_DATABASE_PATH,
    get_board_data,
    get_board_id,
    get_card_ids,
    initialize_database,
    shift_card_positions,
    write_card_positions,
)
from backend.openrouter import (
    OpenRouterConfigurationError,
    OpenRouterError,
    OpenRouterTimeoutError,
    chat_completion,
)

static_dir = Path(__file__).parent / "static"
MVP_USERNAME = "user"
MVP_PASSWORD = "password"
basic_auth = HTTPBasic(auto_error=False)


class ColumnRename(BaseModel):
    title: str

    @field_validator("title")
    @classmethod
    def require_nonempty_title(cls, value: str) -> str:
        title = value.strip()
        if not title:
            raise ValueError("Title cannot be empty.")
        return title


class CardCreate(ColumnRename):
    details: str = ""


class CardUpdate(BaseModel):
    title: str | None = None
    details: str | None = None

    @field_validator("title")
    @classmethod
    def require_nonempty_title(cls, value: str | None) -> str | None:
        if value is None:
            return value
        title = value.strip()
        if not title:
            raise ValueError("Title cannot be empty.")
        return title

    @model_validator(mode="after")
    def require_update_fields(self) -> "CardUpdate":
        if not self.model_fields_set:
            raise ValueError("At least one card field is required.")
        if any(
            getattr(self, field) is None
            for field in self.model_fields_set
        ):
            raise ValueError("Updated card fields cannot be null.")
        return self


class CardMove(BaseModel):
    column_id: str
    position: int

    @field_validator("position")
    @classmethod
    def require_nonnegative_position(cls, value: int) -> int:
        if value < 0:
            raise ValueError("Position must be nonnegative.")
        return value


class CardResponse(BaseModel):
    id: str
    title: str
    details: str


class ColumnResponse(BaseModel):
    id: str
    title: str
    cardIds: list[str]


class BoardResponse(BaseModel):
    columns: list[ColumnResponse]
    cards: dict[str, CardResponse]


class ConnectivityResponse(BaseModel):
    answer: str


def get_connection(request: Request):
    # FastAPI may run this dependency and the endpoint on different threadpool threads.
    connection = sqlite3.connect(
        request.app.state.database_path, check_same_thread=False
    )
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    try:
        yield connection
    finally:
        connection.close()


def require_mvp_user(
    credentials: Annotated[
        HTTPBasicCredentials | None, Depends(basic_auth)
    ],
) -> str:
    if credentials is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid username or password.",
            headers={"WWW-Authenticate": "Basic"},
        )

    valid_username = secrets.compare_digest(
        credentials.username.encode("utf-8"), MVP_USERNAME.encode("utf-8")
    )
    valid_password = secrets.compare_digest(
        credentials.password.encode("utf-8"), MVP_PASSWORD.encode("utf-8")
    )
    if not valid_username or not valid_password:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid username or password.",
            headers={"WWW-Authenticate": "Basic"},
        )
    return "user"


def create_app(database_path: Path = DEFAULT_DATABASE_PATH) -> FastAPI:
    @asynccontextmanager
    async def lifespan(_: FastAPI):
        initialize_database(database_path)
        yield

    application = FastAPI(title="Project Management MVP", lifespan=lifespan)
    application.state.database_path = database_path

    @application.get("/api/hello")
    def hello():
        return {"message": "Hello from FastAPI"}

    @application.get("/api/board", response_model=BoardResponse)
    def read_board(
        user_id: Annotated[str, Depends(require_mvp_user)],
        connection: Annotated[sqlite3.Connection, Depends(get_connection)],
    ):
        return get_board_data(connection, get_board_id(connection, user_id))

    @application.patch("/api/board/columns/{column_id}", response_model=BoardResponse)
    def rename_column(
        column_id: str,
        payload: ColumnRename,
        user_id: Annotated[str, Depends(require_mvp_user)],
        connection: Annotated[sqlite3.Connection, Depends(get_connection)],
    ):
        board_id = get_board_id(connection, user_id)
        with connection:
            result = connection.execute(
                "UPDATE board_columns SET title = ? "
                "WHERE board_id = ? AND id = ?",
                (payload.title, board_id, column_id),
            )
            if result.rowcount == 0:
                raise HTTPException(status_code=404, detail="Column not found.")
            connection.execute(
                "UPDATE boards SET updated_at = CURRENT_TIMESTAMP WHERE id = ?",
                (board_id,),
            )
        return get_board_data(connection, board_id)

    @application.post(
        "/api/board/columns/{column_id}/cards",
        response_model=BoardResponse,
        status_code=status.HTTP_201_CREATED,
    )
    def create_card(
        column_id: str,
        payload: CardCreate,
        user_id: Annotated[str, Depends(require_mvp_user)],
        connection: Annotated[sqlite3.Connection, Depends(get_connection)],
    ):
        board_id = get_board_id(connection, user_id)
        with connection:
            column = connection.execute(
                "SELECT id FROM board_columns WHERE board_id = ? AND id = ?",
                (board_id, column_id),
            ).fetchone()
            if column is None:
                raise HTTPException(status_code=404, detail="Column not found.")
            position = connection.execute(
                "SELECT COUNT(*) FROM cards WHERE board_id = ? AND column_id = ?",
                (board_id, column_id),
            ).fetchone()[0]
            connection.execute(
                "INSERT INTO cards (board_id, id, column_id, title, details, position) "
                "VALUES (?, ?, ?, ?, ?, ?)",
                (
                    board_id,
                    f"card-{uuid4().hex}",
                    column_id,
                    payload.title,
                    payload.details,
                    position,
                ),
            )
            connection.execute(
                "UPDATE boards SET updated_at = CURRENT_TIMESTAMP WHERE id = ?",
                (board_id,),
            )
        return get_board_data(connection, board_id)

    @application.patch("/api/board/cards/{card_id}", response_model=BoardResponse)
    def update_card(
        card_id: str,
        payload: CardUpdate,
        user_id: Annotated[str, Depends(require_mvp_user)],
        connection: Annotated[sqlite3.Connection, Depends(get_connection)],
    ):
        board_id = get_board_id(connection, user_id)
        updates = payload.model_dump(exclude_unset=True)
        assignments = ", ".join(f"{field} = ?" for field in updates)
        with connection:
            result = connection.execute(
                f"UPDATE cards SET {assignments}, updated_at = CURRENT_TIMESTAMP "
                "WHERE board_id = ? AND id = ?",
                [*updates.values(), board_id, card_id],
            )
            if result.rowcount == 0:
                raise HTTPException(status_code=404, detail="Card not found.")
            connection.execute(
                "UPDATE boards SET updated_at = CURRENT_TIMESTAMP WHERE id = ?",
                (board_id,),
            )
        return get_board_data(connection, board_id)

    @application.delete("/api/board/cards/{card_id}", response_model=BoardResponse)
    def delete_card(
        card_id: str,
        user_id: Annotated[str, Depends(require_mvp_user)],
        connection: Annotated[sqlite3.Connection, Depends(get_connection)],
    ):
        board_id = get_board_id(connection, user_id)
        with connection:
            card = connection.execute(
                "SELECT column_id FROM cards WHERE board_id = ? AND id = ?",
                (board_id, card_id),
            ).fetchone()
            if card is None:
                raise HTTPException(status_code=404, detail="Card not found.")
            connection.execute(
                "DELETE FROM cards WHERE board_id = ? AND id = ?",
                (board_id, card_id),
            )
            card_ids = get_card_ids(connection, board_id, card["column_id"])
            shift_card_positions(connection, board_id, [card["column_id"]])
            write_card_positions(
                connection, board_id, card["column_id"], card_ids
            )
            connection.execute(
                "UPDATE boards SET updated_at = CURRENT_TIMESTAMP WHERE id = ?",
                (board_id,),
            )
        return get_board_data(connection, board_id)

    @application.put(
        "/api/board/cards/{card_id}/position", response_model=BoardResponse
    )
    def move_card(
        card_id: str,
        payload: CardMove,
        user_id: Annotated[str, Depends(require_mvp_user)],
        connection: Annotated[sqlite3.Connection, Depends(get_connection)],
    ):
        board_id = get_board_id(connection, user_id)
        with connection:
            card = connection.execute(
                "SELECT column_id FROM cards WHERE board_id = ? AND id = ?",
                (board_id, card_id),
            ).fetchone()
            if card is None:
                raise HTTPException(status_code=404, detail="Card not found.")

            target_column = connection.execute(
                "SELECT id FROM board_columns WHERE board_id = ? AND id = ?",
                (board_id, payload.column_id),
            ).fetchone()
            if target_column is None:
                raise HTTPException(status_code=404, detail="Column not found.")

            source_column_id = card["column_id"]
            source_card_ids = get_card_ids(
                connection, board_id, source_column_id
            )
            source_card_ids.remove(card_id)

            if source_column_id == payload.column_id:
                if payload.position > len(source_card_ids):
                    raise HTTPException(
                        status_code=422, detail="Position is outside the column."
                    )
                source_card_ids.insert(payload.position, card_id)
                shift_card_positions(
                    connection, board_id, [source_column_id]
                )
                write_card_positions(
                    connection, board_id, source_column_id, source_card_ids
                )
            else:
                target_card_ids = get_card_ids(
                    connection, board_id, payload.column_id
                )
                if payload.position > len(target_card_ids):
                    raise HTTPException(
                        status_code=422, detail="Position is outside the column."
                    )
                target_card_ids.insert(payload.position, card_id)
                shift_card_positions(
                    connection,
                    board_id,
                    [source_column_id, payload.column_id],
                )
                target_maximum = connection.execute(
                    "SELECT MAX(position) FROM cards "
                    "WHERE board_id = ? AND column_id = ?",
                    (board_id, payload.column_id),
                ).fetchone()[0]
                temporary_position = (
                    target_maximum + 1 if target_maximum is not None else 0
                )
                connection.execute(
                    "UPDATE cards SET column_id = ?, position = ? "
                    "WHERE board_id = ? AND id = ?",
                    (payload.column_id, temporary_position, board_id, card_id),
                )
                write_card_positions(
                    connection, board_id, source_column_id, source_card_ids
                )
                write_card_positions(
                    connection, board_id, payload.column_id, target_card_ids
                )

            connection.execute(
                "UPDATE boards SET updated_at = CURRENT_TIMESTAMP WHERE id = ?",
                (board_id,),
            )
        return get_board_data(connection, board_id)

    @application.post(
        "/api/ai/connectivity", response_model=ConnectivityResponse
    )
    def openrouter_connectivity(
        _: Annotated[str, Depends(require_mvp_user)],
    ):
        try:
            answer = chat_completion(
                "What is 2 + 2? Reply with only the answer."
            )
        except OpenRouterConfigurationError as error:
            raise HTTPException(
                status_code=503, detail=str(error)
            ) from None
        except OpenRouterTimeoutError as error:
            raise HTTPException(
                status_code=504, detail=str(error)
            ) from None
        except OpenRouterError as error:
            raise HTTPException(
                status_code=502, detail=str(error)
            ) from None
        return {"answer": answer}

    application.mount(
        "/", StaticFiles(directory=static_dir, html=True), name="frontend"
    )
    return application


app = create_app()
