"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useSensor,
  useSensors,
  closestCorners,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { KanbanColumn } from "@/components/KanbanColumn";
import { KanbanCardPreview } from "@/components/KanbanCardPreview";
import { moveCard as moveCardLocally, type BoardData } from "@/lib/kanban";
import { boardApi, type BoardCredentials } from "@/lib/boardApi";

type KanbanBoardProps = {
  credentials: BoardCredentials;
  onLogout: () => void;
};

const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : "The board request failed.";

export const KanbanBoard = ({
  credentials,
  onLogout,
}: KanbanBoardProps) => {
  const [board, setBoard] = useState<BoardData | null>(null);
  const [activeCardId, setActiveCardId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const mutationInProgress = useRef(false);

  const loadBoard = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      setBoard(await boardApi.getBoard(credentials));
    } catch (error) {
      setLoadError(errorMessage(error));
    } finally {
      setIsLoading(false);
    }
  }, [credentials]);

  useEffect(() => {
    void loadBoard();
  }, [loadBoard]);

  const saveBoard = async (
    request: () => Promise<BoardData>
  ): Promise<boolean> => {
    if (mutationInProgress.current) {
      return false;
    }

    mutationInProgress.current = true;
    setIsSaving(true);
    setApiError(null);
    try {
      setBoard(await request());
      return true;
    } catch (error) {
      setApiError(errorMessage(error));
      return false;
    } finally {
      mutationInProgress.current = false;
      setIsSaving(false);
    }
  };

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    })
  );
  const cardsById = useMemo(() => board?.cards ?? {}, [board?.cards]);

  if (!board) {
    return (
      <main className="flex min-h-screen items-center justify-center px-6 py-12">
        <section className="w-full max-w-md rounded-[32px] border border-[var(--stroke)] bg-white/90 p-8 shadow-[var(--shadow)]">
          <h1 className="font-display text-2xl font-semibold text-[var(--navy-dark)]">
            Kanban Studio
          </h1>
          {isLoading ? (
            <p className="mt-4 text-sm text-[var(--gray-text)]" role="status">
              Loading your board...
            </p>
          ) : (
            <>
              <p className="mt-4 text-sm text-red-700" role="alert">
                {loadError}
              </p>
              <button
                type="button"
                onClick={() => void loadBoard()}
                className="mt-5 rounded-full bg-[var(--secondary-purple)] px-5 py-3 text-sm font-semibold uppercase tracking-wide text-white transition hover:brightness-110"
              >
                Try again
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onLogout}
            className="ml-3 rounded-full border border-[var(--stroke)] px-5 py-3 text-sm font-semibold uppercase tracking-wide text-[var(--navy-dark)]"
          >
            Log out
          </button>
        </section>
      </main>
    );
  }

  const handleDragStart = (event: DragStartEvent) => {
    setActiveCardId(String(event.active.id));
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveCardId(null);

    if (!over || active.id === over.id) {
      return;
    }

    const cardId = String(active.id);
    const nextColumns = moveCardLocally(
      board.columns,
      cardId,
      String(over.id)
    );
    const sourceColumn = board.columns.find((column) =>
      column.cardIds.includes(cardId)
    );
    const targetColumn = nextColumns.find((column) =>
      column.cardIds.includes(cardId)
    );
    if (!targetColumn) {
      return;
    }

    const position = targetColumn.cardIds.indexOf(cardId);
    if (
      sourceColumn?.id === targetColumn.id &&
      sourceColumn.cardIds.indexOf(cardId) === position
    ) {
      return;
    }

    void saveBoard(() =>
      boardApi.moveCard(credentials, cardId, targetColumn.id, position)
    );
  };

  const handleRenameColumn = (columnId: string, title: string) =>
    saveBoard(() => boardApi.renameColumn(credentials, columnId, title));

  const handleAddCard = (
    columnId: string,
    title: string,
    details: string
  ) =>
    saveBoard(() =>
      boardApi.createCard(
        credentials,
        columnId,
        title,
        details || "No details yet."
      )
    );

  const handleUpdateCard = (
    cardId: string,
    title: string,
    details: string
  ) =>
    saveBoard(() => boardApi.updateCard(credentials, cardId, title, details));

  const handleDeleteCard = (cardId: string) =>
    saveBoard(() => boardApi.deleteCard(credentials, cardId));

  const activeCard = activeCardId ? cardsById[activeCardId] : null;

  return (
    <div className="relative overflow-hidden">
      <div className="pointer-events-none absolute left-0 top-0 h-[420px] w-[420px] -translate-x-1/3 -translate-y-1/3 rounded-full bg-[radial-gradient(circle,_rgba(32,157,215,0.25)_0%,_rgba(32,157,215,0.05)_55%,_transparent_70%)]" />
      <div className="pointer-events-none absolute bottom-0 right-0 h-[520px] w-[520px] translate-x-1/4 translate-y-1/4 rounded-full bg-[radial-gradient(circle,_rgba(117,57,145,0.18)_0%,_rgba(117,57,145,0.05)_55%,_transparent_75%)]" />

      <main className="relative mx-auto flex min-h-screen max-w-[1500px] flex-col gap-10 px-6 pb-16 pt-12">
        <header className="flex flex-col gap-6 rounded-[32px] border border-[var(--stroke)] bg-white/80 p-8 shadow-[var(--shadow)] backdrop-blur">
          <div className="flex flex-wrap items-start justify-between gap-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.35em] text-[var(--gray-text)]">
                Single Board Kanban
              </p>
              <h1 className="mt-3 font-display text-4xl font-semibold text-[var(--navy-dark)]">
                Kanban Studio
              </h1>
              <p className="mt-3 max-w-xl text-sm leading-6 text-[var(--gray-text)]">
                Keep momentum visible. Rename columns, drag cards between stages,
                and capture quick notes without getting buried in settings.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="rounded-2xl border border-[var(--stroke)] bg-[var(--surface)] px-5 py-4">
                <p className="text-xs font-semibold uppercase tracking-[0.25em] text-[var(--gray-text)]">
                  Focus
                </p>
                <p className="mt-2 text-lg font-semibold text-[var(--primary-blue)]">
                  One board. Five columns. Zero clutter.
                </p>
              </div>
              <button
                type="button"
                onClick={onLogout}
                className="rounded-full border border-[var(--stroke)] bg-white px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[var(--navy-dark)] transition hover:border-[var(--primary-blue)] hover:text-[var(--primary-blue)]"
              >
                Log out
              </button>
            </div>
          </div>
          {apiError && (
            <p className="text-sm font-medium text-red-700" role="alert">
              {apiError}
            </p>
          )}
          {isSaving && (
            <p className="text-sm text-[var(--gray-text)]" role="status">
              Saving board...
            </p>
          )}
          <div className="flex flex-wrap items-center gap-4">
            {board.columns.map((column) => (
              <div
                key={column.id}
                className="flex items-center gap-2 rounded-full border border-[var(--stroke)] px-4 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-[var(--navy-dark)]"
              >
                <span className="h-2 w-2 rounded-full bg-[var(--accent-yellow)]" />
                {column.title}
              </div>
            ))}
          </div>
        </header>

        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
        >
          <section className="grid gap-6 lg:grid-cols-5">
            {board.columns.map((column) => (
              <KanbanColumn
                key={`${column.id}-${column.title}`}
                column={column}
                cards={column.cardIds.map((cardId) => board.cards[cardId])}
                onRename={handleRenameColumn}
                onAddCard={handleAddCard}
                onUpdateCard={handleUpdateCard}
                onDeleteCard={handleDeleteCard}
                disabled={isSaving}
              />
            ))}
          </section>
          <DragOverlay>
            {activeCard ? (
              <div className="w-[260px]">
                <KanbanCardPreview card={activeCard} />
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
      </main>
    </div>
  );
};
