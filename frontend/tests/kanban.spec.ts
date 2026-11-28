import { expect, test } from "@playwright/test";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { initialData, type BoardData } from "../src/lib/kanban";

const installBoardApi = async (page: import("@playwright/test").Page) => {
  const board: BoardData = structuredClone(initialData);
  let nextCardId = 1;

  await page.route("**/api/board**", async (route) => {
    const request = route.request();
    if (request.headers().authorization !== "Basic dXNlcjpwYXNzd29yZA==") {
      await route.fulfill({
        status: 401,
        contentType: "application/json",
        body: JSON.stringify({ detail: "Invalid username or password." }),
      });
      return;
    }

    const { pathname } = new URL(request.url());
    const method = request.method();
    const body = method === "GET" ? {} : request.postDataJSON();
    let status = 200;

    const columnMatch = pathname.match(/^\/api\/board\/columns\/([^/]+)$/);
    if (method === "PATCH" && columnMatch) {
      const column = board.columns.find(
        (item) => item.id === decodeURIComponent(columnMatch[1])
      );
      if (column) {
        column.title = body.title;
      } else {
        status = 404;
      }
    } else {
      const createMatch = pathname.match(
        /^\/api\/board\/columns\/([^/]+)\/cards$/
      );
      if (method === "POST" && createMatch) {
        const column = board.columns.find(
          (item) => item.id === decodeURIComponent(createMatch[1])
        );
        if (column) {
          const id = `playwright-card-${nextCardId++}`;
          board.cards[id] = {
            id,
            title: body.title,
            details: body.details,
          };
          column.cardIds.push(id);
          status = 201;
        } else {
          status = 404;
        }
      } else {
        const cardMatch = pathname.match(/^\/api\/board\/cards\/([^/]+)$/);
        const cardId = cardMatch
          ? decodeURIComponent(cardMatch[1])
          : undefined;
        if (cardId && method === "PATCH" && board.cards[cardId]) {
          board.cards[cardId] = { id: cardId, ...body };
        } else if (cardId && method === "DELETE" && board.cards[cardId]) {
          delete board.cards[cardId];
          for (const column of board.columns) {
            column.cardIds = column.cardIds.filter((id) => id !== cardId);
          }
        } else {
          const moveMatch = pathname.match(
            /^\/api\/board\/cards\/([^/]+)\/position$/
          );
          if (method === "PUT" && moveMatch) {
            const movedCardId = decodeURIComponent(moveMatch[1]);
            const targetColumn = board.columns.find(
              (column) => column.id === body.column_id
            );
            if (targetColumn && board.cards[movedCardId]) {
              for (const column of board.columns) {
                column.cardIds = column.cardIds.filter(
                  (id) => id !== movedCardId
                );
              }
              targetColumn.cardIds.splice(body.position, 0, movedCardId);
            } else {
              status = 404;
            }
          } else if (method !== "GET") {
            status = 404;
          }
        }
      }
    }

    await route.fulfill({
      status,
      contentType: "application/json",
      body: JSON.stringify(status === 404 ? { detail: "Not found." } : board),
    });
  });
};

const signIn = async (
  page: import("@playwright/test").Page,
  installApi = true
) => {
  if (installApi) {
    await installBoardApi(page);
  }
  await page.goto("/");
  await page.getByLabel("Username").fill("user");
  await page.getByLabel("Password").fill("password");
  await page.getByRole("button", { name: "Sign in" }).click();
};

test("requires sign-in before displaying the kanban board", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Kanban Studio" })
  ).toHaveCount(0);
});

test("rejects incorrect credentials", async ({ page }) => {
  await installBoardApi(page);
  await page.goto("/");
  await page.getByLabel("Username").fill("wrong");
  await page.getByLabel("Password").fill("credentials");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(
    page.getByText("Invalid username or password.", { exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Kanban Studio" })
  ).toHaveCount(0);
});

test("allows sign-in and logout", async ({ page }) => {
  await signIn(page);
  await expect(page.getByRole("heading", { name: "Kanban Studio" })).toBeVisible();
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Kanban Studio" })
  ).toHaveCount(0);
});

test("loads the kanban board after sign-in", async ({ page }) => {
  await signIn(page);
  await expect(page.getByRole("heading", { name: "Kanban Studio" })).toBeVisible();
  await expect(page.locator('[data-testid^="column-"]')).toHaveCount(5);
  await expect(page.getByText("Align roadmap themes")).toBeVisible();
});

test("adds a card to a column", async ({ page }) => {
  await signIn(page);
  const firstColumn = page.locator('[data-testid^="column-"]').first();
  await firstColumn.getByRole("button", { name: /add a card/i }).click();
  await firstColumn.getByPlaceholder("Card title").fill("Playwright card");
  await firstColumn.getByPlaceholder("Details").fill("Added via e2e.");
  await firstColumn.getByRole("button", { name: /add card/i }).click();
  await expect(firstColumn.getByText("Playwright card")).toBeVisible();
  await page.reload();
  await signIn(page, false);
  await expect(page.getByText("Playwright card")).toBeVisible();
});

test("moves a card between columns", async ({ page }) => {
  await signIn(page);
  const card = page.getByTestId("card-card-1");
  const targetColumn = page.getByTestId("column-col-review");
  const cardBox = await card.boundingBox();
  const columnBox = await targetColumn.boundingBox();
  if (!cardBox || !columnBox) {
    throw new Error("Unable to resolve drag coordinates.");
  }

  await page.mouse.move(
    cardBox.x + cardBox.width / 2,
    cardBox.y + cardBox.height / 2
  );
  await page.mouse.down();
  await page.mouse.move(
    columnBox.x + columnBox.width / 2,
    columnBox.y + 120,
    { steps: 12 }
  );
  await page.mouse.up();
  await expect(targetColumn.getByTestId("card-card-1")).toBeVisible();
  await page.reload();
  await signIn(page, false);
  await expect(
    page.getByTestId("column-col-review").getByTestId("card-card-1")
  ).toBeVisible();
});

test("moves a card into an empty column", async ({ page }) => {
  await signIn(page);
  await page
    .getByTestId("card-card-6")
    .getByRole("button", { name: "Delete QA micro-interactions" })
    .click();
  const emptyColumn = page.getByTestId("column-col-review");
  await expect(emptyColumn.getByText("Drop a card here")).toBeVisible();

  const cardBox = await page.getByTestId("card-card-1").boundingBox();
  const dropBox = await emptyColumn.getByText("Drop a card here").boundingBox();
  if (!cardBox || !dropBox) {
    throw new Error("Unable to resolve drag coordinates.");
  }
  await page.mouse.move(
    cardBox.x + cardBox.width / 2,
    cardBox.y + cardBox.height / 2
  );
  await page.mouse.down();
  await page.mouse.move(
    dropBox.x + dropBox.width / 2,
    dropBox.y + dropBox.height / 2,
    { steps: 12 }
  );
  await page.mouse.up();

  await expect(emptyColumn.getByTestId("card-card-1")).toBeVisible();
  await page.reload();
  await signIn(page, false);
  await expect(
    page.getByTestId("column-col-review").getByTestId("card-card-1")
  ).toBeVisible();
});

test("moves a card with the keyboard", async ({ page }) => {
  await signIn(page);
  const column = page.getByTestId("column-col-backlog");
  const cards = column.locator('[data-testid^="card-"]');
  await expect(cards.first()).toHaveAttribute("data-testid", "card-card-1");

  // dnd-kit ignores arrow keys until its keydown listener (attached in a
  // setTimeout) and its measurements are ready, and an ignored key is not
  // replayed. Retry ArrowDown only while the card is still over itself, then
  // wait for the move before dropping, since the drop uses the current target.
  const announcement = page.locator('[id^="DndLiveRegion"]');
  await page.getByTestId("card-card-1").focus();
  await page.keyboard.press("Space");
  await expect(announcement).toHaveText(/moved over droppable area card-1\./);
  await expect(async () => {
    if (/area card-1\.$/.test((await announcement.textContent()) ?? "")) {
      await page.keyboard.press("ArrowDown");
    }
    await expect(announcement).toHaveText(/moved over droppable area card-2\./, {
      timeout: 2000,
    });
  }).toPass();
  await page.keyboard.press("Space");

  await expect(cards.first()).toHaveAttribute("data-testid", "card-card-2");
  await expect(cards.nth(1)).toHaveAttribute("data-testid", "card-card-1");
  await page.reload();
  await signIn(page, false);
  await expect(
    page.getByTestId("column-col-backlog").locator('[data-testid^="card-"]').nth(1)
  ).toHaveAttribute("data-testid", "card-card-1");
});

test("edits a card and keeps the change after reload", async ({ page }) => {
  await signIn(page);
  const card = page.getByTestId("card-card-1");
  await card.getByRole("button", { name: "Edit Align roadmap themes" }).click();
  await card.getByRole("textbox", { name: "Card title" }).fill("Updated roadmap");
  await card.getByRole("textbox", { name: "Card details" }).fill("Updated notes");
  await card.getByRole("button", { name: "Save" }).click();
  await expect(card.getByText("Updated roadmap")).toBeVisible();

  await page.reload();
  await signIn(page, false);
  await expect(page.getByText("Updated roadmap")).toBeVisible();
});

test("saves browser changes through the running FastAPI backend", async ({
  page,
}) => {
  test.skip(
    process.env.PM_E2E_REAL_API !== "1",
    "Set PM_E2E_REAL_API=1 to run this Docker-backed integration test."
  );
  const title = `Browser API card ${Date.now()}`;
  const composeFile = path.resolve(__dirname, "../../compose.yaml");
  let startedBackend = false;
  let originalBacklogTitle: string | undefined;

  try {
    if (!(await isBackendReady())) {
      execFileSync(
        "docker",
        ["compose", "-f", composeFile, "up", "--build", "-d", "--wait"],
        { stdio: "pipe" }
      );
      startedBackend = true;
    }
    await waitForBackend();

    await page.route("**/api/board**", async (route) => {
      const { pathname } = new URL(route.request().url());
      const response = await route.fetch({
        url: `http://127.0.0.1:8000${pathname}`,
      });
      await route.fulfill({ response });
    });

    await signIn(page, false);
    const backlog = page.getByTestId("column-col-backlog");
    originalBacklogTitle = await backlog.getByLabel("Column title").inputValue();
    await backlog.getByLabel("Column title").fill("API Backlog");
    await backlog.getByLabel("Column title").press("Enter");
    await expect(page.getByText("API Backlog", { exact: true })).toBeVisible();

    await backlog.getByRole("button", { name: /add a card/i }).click();
    await backlog.getByPlaceholder("Card title").fill(title);
    await backlog.getByPlaceholder("Details").fill("Created in the browser.");
    await backlog.getByRole("button", { name: /add card/i }).click();

    const card = page
      .locator('[data-testid^="card-"]')
      .filter({ hasText: title });
    await expect(card).toBeVisible();
    const cardTestId = await card.getAttribute("data-testid");
    if (!cardTestId) {
      throw new Error("The new card has no test identifier.");
    }

    const cardById = page.getByTestId(cardTestId);
    await cardById.getByRole("button", { name: `Edit ${title}` }).click();
    await cardById
      .getByRole("textbox", { name: "Card title" })
      .fill(`${title} edited`);
    await cardById.getByRole("button", { name: "Save" }).click();

    const updatedCard = page.getByTestId(cardTestId);
    const review = page.getByTestId("column-col-review");
    const cardBox = await updatedCard.boundingBox();
    const reviewBox = await review.boundingBox();
    if (!cardBox || !reviewBox) {
      throw new Error("Unable to resolve drag coordinates.");
    }
    await page.mouse.move(
      cardBox.x + cardBox.width / 2,
      cardBox.y + cardBox.height / 2
    );
    await page.mouse.down();
    await page.mouse.move(
      reviewBox.x + reviewBox.width / 2,
      reviewBox.y + 120,
      { steps: 12 }
    );
    await page.mouse.up();
    await expect(review.getByTestId(cardTestId)).toBeVisible();

    execFileSync(
      "docker",
      ["compose", "-f", composeFile, "restart", "app"],
      { stdio: "pipe" }
    );
    await waitForBackend();
    await page.reload();
    await signIn(page, false);
    await expect(page.getByText("API Backlog", { exact: true })).toBeVisible();
    const persistedCard = page
      .getByTestId("column-col-review")
      .getByTestId(cardTestId);
    await expect(persistedCard.getByText(`${title} edited`)).toBeVisible();
  } finally {
    try {
      if (originalBacklogTitle !== undefined) {
        await restoreLiveTestData(title, originalBacklogTitle);
      }
    } finally {
      if (startedBackend) {
        execFileSync("docker", ["compose", "-f", composeFile, "down"], {
          stdio: "pipe",
        });
      }
    }
  }
});

const isBackendReady = async () => {
  try {
    const response = await fetch("http://127.0.0.1:8000/api/hello");
    return response.ok;
  } catch (error) {
    if (!(error instanceof TypeError)) {
      throw error;
    }
    return false;
  }
};

const waitForBackend = async () => {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    if (await isBackendReady()) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error("The Docker API did not become ready after restart.");
};

const restoreLiveTestData = async (
  testCardTitle: string,
  backlogTitle: string
) => {
  const headers = {
    Authorization: `Basic ${Buffer.from("user:password").toString("base64")}`,
    "Content-Type": "application/json",
  };
  const boardResponse = await fetch("http://127.0.0.1:8000/api/board", {
    headers,
  });
  if (!boardResponse.ok) {
    throw new Error(`Could not read the board for test cleanup (${boardResponse.status}).`);
  }
  const board = (await boardResponse.json()) as BoardData;
  const testCard = Object.values(board.cards).find(
    (card) => card.title === testCardTitle || card.title === `${testCardTitle} edited`
  );
  if (testCard) {
    const deleteResponse = await fetch(
      `http://127.0.0.1:8000/api/board/cards/${encodeURIComponent(testCard.id)}`,
      { method: "DELETE", headers }
    );
    if (!deleteResponse.ok) {
      throw new Error(`Could not remove the test card (${deleteResponse.status}).`);
    }
  }

  const column = board.columns.find((item) => item.id === "col-backlog");
  if (column && column.title !== backlogTitle) {
    const renameResponse = await fetch(
      "http://127.0.0.1:8000/api/board/columns/col-backlog",
      {
        method: "PATCH",
        headers,
        body: JSON.stringify({ title: backlogTitle }),
      }
    );
    if (!renameResponse.ok) {
      throw new Error(`Could not restore the test column (${renameResponse.status}).`);
    }
  }
};
