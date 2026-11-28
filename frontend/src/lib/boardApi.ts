import type { BoardData } from "@/lib/kanban";

export type BoardCredentials = {
  username: string;
  password: string;
};

const requestBoard = async (
  credentials: BoardCredentials,
  path: string,
  method = "GET",
  body?: object
): Promise<BoardData> => {
  const response = await fetch(path, {
    method,
    headers: {
      Authorization: `Basic ${btoa(`${credentials.username}:${credentials.password}`)}`,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const detail =
      typeof data.detail === "string"
        ? data.detail
        : `Board request failed (${response.status}).`;
    throw new Error(detail);
  }

  return data;
};

export const boardApi = {
  getBoard: (credentials: BoardCredentials) =>
    requestBoard(credentials, "/api/board"),
  renameColumn: (
    credentials: BoardCredentials,
    columnId: string,
    title: string
  ) =>
    requestBoard(
      credentials,
      `/api/board/columns/${encodeURIComponent(columnId)}`,
      "PATCH",
      { title }
    ),
  createCard: (
    credentials: BoardCredentials,
    columnId: string,
    title: string,
    details: string
  ) =>
    requestBoard(
      credentials,
      `/api/board/columns/${encodeURIComponent(columnId)}/cards`,
      "POST",
      { title, details }
    ),
  updateCard: (
    credentials: BoardCredentials,
    cardId: string,
    title: string,
    details: string
  ) =>
    requestBoard(
      credentials,
      `/api/board/cards/${encodeURIComponent(cardId)}`,
      "PATCH",
      { title, details }
    ),
  deleteCard: (credentials: BoardCredentials, cardId: string) =>
    requestBoard(
      credentials,
      `/api/board/cards/${encodeURIComponent(cardId)}`,
      "DELETE"
    ),
  moveCard: (
    credentials: BoardCredentials,
    cardId: string,
    columnId: string,
    position: number
  ) =>
    requestBoard(
      credentials,
      `/api/board/cards/${encodeURIComponent(cardId)}/position`,
      "PUT",
      { column_id: columnId, position }
    ),
};
