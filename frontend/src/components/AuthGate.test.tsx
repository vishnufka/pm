import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AuthGate } from "@/components/AuthGate";
import { initialData } from "@/lib/kanban";

const validAuthorization = `Basic ${btoa("user:password")}`;

const boardApiMock = async (_input: RequestInfo | URL, init?: RequestInit) =>
  ((init?.headers as Record<string, string>).Authorization ===
  validAuthorization
    ? { ok: true, status: 200, json: async () => structuredClone(initialData) }
    : {
        ok: false,
        status: 401,
        json: async () => ({ detail: "Invalid username or password." }),
      }) as Response;

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn(boardApiMock));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("AuthGate", () => {
  it("does not render the board before sign-in", () => {
    render(<AuthGate />);

    expect(screen.getByRole("heading", { name: "Sign in" })).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Kanban Studio" })
    ).not.toBeInTheDocument();
  });

  it("shows inline errors for empty and incorrect credentials", async () => {
    render(<AuthGate />);

    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Enter both username and password."
    );

    await userEvent.type(screen.getByLabelText("Username"), "wrong");
    await userEvent.type(screen.getByLabelText("Password"), "credentials");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Invalid username or password."
    );
    expect(
      screen.queryByRole("heading", { name: "Kanban Studio" })
    ).not.toBeInTheDocument();
  });

  it("shows a fallback message when the server error is not JSON", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 500,
        json: async () => {
          throw new SyntaxError("Unexpected token");
        },
      } as unknown as Response)
    );
    render(<AuthGate />);

    await userEvent.type(screen.getByLabelText("Username"), "user");
    await userEvent.type(screen.getByLabelText("Password"), "password");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Board request failed (500)."
    );
  });

  it("loads the board with valid credentials and logs out", async () => {
    render(<AuthGate />);

    await userEvent.type(screen.getByLabelText("Username"), "user");
    await userEvent.type(screen.getByLabelText("Password"), "password");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByText("Align roadmap themes")).toBeInTheDocument();
    expect(screen.getAllByTestId(/column-/i)).toHaveLength(5);

    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledWith(
      "/api/board",
      expect.objectContaining({
        headers: { Authorization: validAuthorization },
      })
    );

    await userEvent.click(screen.getByRole("button", { name: "Log out" }));
    expect(screen.getByRole("heading", { name: "Sign in" })).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Kanban Studio" })
    ).not.toBeInTheDocument();
  });
});
