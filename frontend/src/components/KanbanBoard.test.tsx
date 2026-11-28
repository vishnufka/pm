import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { KanbanBoard } from "@/components/KanbanBoard";
import { initialData, type BoardData } from "@/lib/kanban";

const credentials = { username: "user", password: "password" };

const cloneBoard = (board: BoardData) => structuredClone(board);

const response = (board: BoardData, status = 200) =>
  ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => cloneBoard(board),
  }) as Response;

const errorResponse = (status: number, detail: string) =>
  ({
    ok: false,
    status,
    json: async () => ({ detail }),
  }) as Response;

const createApiMock = () => {
  const serverBoard = cloneBoard(initialData);
  let nextCardId = 1;
  const fetchMock = vi.fn(
    async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const { pathname } = new URL(String(input), "http://localhost");
      const method = init?.method ?? "GET";
      const body = init?.body
        ? (JSON.parse(String(init.body)) as Record<string, string | number>)
        : {};

      if (method === "GET" && pathname === "/api/board") {
        return response(serverBoard);
      }

      const columnMatch = pathname.match(/^\/api\/board\/columns\/([^/]+)$/);
      if (method === "PATCH" && columnMatch) {
        const column = serverBoard.columns.find(
          (item) => item.id === decodeURIComponent(columnMatch[1])
        );
        if (column) {
          column.title = String(body.title);
          return response(serverBoard);
        }
      }

      const createMatch = pathname.match(
        /^\/api\/board\/columns\/([^/]+)\/cards$/
      );
      if (method === "POST" && createMatch) {
        const column = serverBoard.columns.find(
          (item) => item.id === decodeURIComponent(createMatch[1])
        );
        if (column) {
          const id = `card-test-${nextCardId++}`;
          serverBoard.cards[id] = {
            id,
            title: String(body.title),
            details: String(body.details),
          };
          column.cardIds.push(id);
          return response(serverBoard, 201);
        }
      }

      const cardMatch = pathname.match(/^\/api\/board\/cards\/([^/]+)$/);
      if (cardMatch) {
        const cardId = decodeURIComponent(cardMatch[1]);
        const card = serverBoard.cards[cardId];
        if (method === "PATCH" && card) {
          card.title = String(body.title);
          card.details = String(body.details);
          return response(serverBoard);
        }
        if (method === "DELETE" && card) {
          delete serverBoard.cards[cardId];
          for (const column of serverBoard.columns) {
            column.cardIds = column.cardIds.filter((id) => id !== cardId);
          }
          return response(serverBoard);
        }
      }

      const moveMatch = pathname.match(
        /^\/api\/board\/cards\/([^/]+)\/position$/
      );
      if (method === "PUT" && moveMatch) {
        const cardId = decodeURIComponent(moveMatch[1]);
        const targetColumn = serverBoard.columns.find(
          (item) => item.id === body.column_id
        );
        if (targetColumn && serverBoard.cards[cardId]) {
          for (const column of serverBoard.columns) {
            column.cardIds = column.cardIds.filter((id) => id !== cardId);
          }
          targetColumn.cardIds.splice(Number(body.position), 0, cardId);
          return response(serverBoard);
        }
      }

      return errorResponse(404, "Not found.");
    }
  );
  vi.stubGlobal("fetch", fetchMock);
  return { fetchMock, serverBoard };
};

const renderBoard = () =>
  render(
    <KanbanBoard
      credentials={credentials}
      initialBoard={cloneBoard(initialData)}
      onLogout={() => undefined}
    />
  );

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("KanbanBoard", () => {
  it("renders the initial board without fetching it again", () => {
    const { fetchMock } = createApiMock();
    renderBoard();

    expect(screen.getByText("Align roadmap themes")).toBeInTheDocument();
    expect(screen.getAllByTestId(/column-/i)).toHaveLength(5);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("shows a placeholder for cards without details and saves empty details", async () => {
    const { fetchMock, serverBoard } = createApiMock();
    const user = userEvent.setup();
    renderBoard();

    const column = screen.getByTestId("column-col-backlog");
    await user.click(within(column).getByRole("button", { name: /add a card/i }));
    await user.type(within(column).getByPlaceholderText("Card title"), "Bare card");
    await user.click(within(column).getByRole("button", { name: /add card/i }));

    const card = await screen.findByTestId("card-card-test-1");
    expect(within(card).getByText("No details yet.")).toBeInTheDocument();
    expect(serverBoard.cards["card-test-1"].details).toBe("");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("renames columns and persists card create, edit, and delete actions", async () => {
    const { fetchMock } = createApiMock();
    const user = userEvent.setup();
    renderBoard();

    const firstColumn = screen.getByTestId("column-col-backlog");
    const titleInput = within(firstColumn).getByLabelText("Column title");
    await user.clear(titleInput);
    await user.type(titleInput, "Planned");
    await user.tab();
    await waitFor(() => expect(titleInput).toHaveValue("Planned"));

    const plannedColumn = screen.getByTestId("column-col-backlog");
    const addCardButton = within(plannedColumn).getByRole("button", {
      name: /add a card/i,
    });
    await waitFor(() => expect(addCardButton).toBeEnabled());
    await user.click(
      addCardButton
    );
    await user.type(
      within(plannedColumn).getByPlaceholderText("Card title"),
      "API card"
    );
    await user.type(
      within(plannedColumn).getByPlaceholderText("Details"),
      "Initial notes"
    );
    await user.click(
      within(plannedColumn).getByRole("button", { name: /add card/i })
    );

    await screen.findByTestId("card-card-test-1");
    const card = screen.getByTestId("card-card-test-1");
    await user.click(within(card).getByRole("button", { name: "Edit API card" }));
    await user.clear(within(card).getByRole("textbox", { name: "Card title" }));
    await user.type(
      within(card).getByRole("textbox", { name: "Card title" }),
      "Updated API card"
    );
    await user.clear(within(card).getByRole("textbox", { name: "Card details" }));
    await user.type(
      within(card).getByRole("textbox", { name: "Card details" }),
      "Updated notes"
    );
    await user.click(within(card).getByRole("button", { name: "Save" }));
    await screen.findByText("Updated API card");

    const updatedCard = screen.getByTestId("card-card-test-1");
    await user.click(
      within(updatedCard).getByRole("button", {
        name: "Delete Updated API card",
      })
    );
    await waitFor(() =>
      expect(screen.queryByTestId("card-card-test-1")).not.toBeInTheDocument()
    );

    const requests = fetchMock.mock.calls.map(([url, init]) => [
      String(url),
      init?.method ?? "GET",
    ]);
    expect(requests).toEqual(
      expect.arrayContaining([
        ["/api/board/columns/col-backlog", "PATCH"],
        ["/api/board/columns/col-backlog/cards", "POST"],
        ["/api/board/cards/card-test-1", "PATCH"],
        ["/api/board/cards/card-test-1", "DELETE"],
      ])
    );
  });

  it("keeps an unsaved card draft when its column is renamed", async () => {
    createApiMock();
    const user = userEvent.setup();
    renderBoard();

    const column = screen.getByTestId("column-col-backlog");
    await user.click(within(column).getByRole("button", { name: /add a card/i }));
    await user.type(within(column).getByPlaceholderText("Card title"), "Draft card");

    const titleInput = within(column).getByLabelText("Column title");
    await user.clear(titleInput);
    await user.type(titleInput, "  Planned  ");
    await user.tab();

    await waitFor(() => expect(titleInput).toHaveValue("Planned"));
    expect(
      within(screen.getByTestId("column-col-backlog")).getByPlaceholderText(
        "Card title"
      )
    ).toHaveValue("Draft card");
  });

  it("keeps the previous board visible when a mutation fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce(errorResponse(500, "Could not save column."))
    );
    const user = userEvent.setup();
    renderBoard();

    const titleInput = within(
      screen.getByTestId("column-col-backlog")
    ).getByLabelText("Column title");
    await user.clear(titleInput);
    await user.type(titleInput, "Unsaved title");
    fireEvent.blur(titleInput);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not save column."
    );
    expect(titleInput).toHaveValue("Backlog");
  });
});
