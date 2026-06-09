"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  TouchSensor,
  KeyboardSensor,
  closestCorners,
  useSensor,
  useSensors,
  useDroppable,
  type DragStartEvent,
  type DragOverEvent,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  arrayMove,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { cn } from "@/lib/utils";
import { MovePlayerControls, RemovePlayerButton } from "./RosterActions";
import { setRosterArrangement } from "../actions";

export type Tier = "CONFIRMED" | "ALTERNATE" | "WAITLIST";
export interface BoardPlayer {
  userId: string;
  name: string;
  skill: number | null;
}
type Columns = Record<Tier, BoardPlayer[]>;

const TIERS: Tier[] = ["CONFIRMED", "ALTERNATE", "WAITLIST"];
const TITLES: Record<Tier, string> = {
  CONFIRMED: "Confirmed",
  ALTERNATE: "Alternates",
  WAITLIST: "Waitlist",
};

export function RosterBoard({
  tournamentId,
  capacity,
  initial,
}: {
  tournamentId: string;
  capacity: number;
  initial: Columns;
}) {
  const router = useRouter();
  const [cols, setCols] = useState<Columns>(initial);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  // Resync to authoritative server data whenever it changes (after revalidation
  // or a live auto-refresh) — but never mid-drag, which would yank the card.
  useEffect(() => {
    if (!activeId) setCols(initial);
  }, [initial, activeId]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }),
    useSensor(KeyboardSensor),
  );

  const findTier = (id: string): Tier | null => {
    if (TIERS.includes(id as Tier)) return id as Tier;
    return TIERS.find((t) => cols[t].some((p) => p.userId === id)) ?? null;
  };
  const player = (id: string): BoardPlayer | undefined =>
    TIERS.flatMap((t) => cols[t]).find((p) => p.userId === id);

  function onDragStart(e: DragStartEvent) {
    setActiveId(String(e.active.id));
    setError(null);
  }

  // Live move between columns as you drag over them.
  function onDragOver(e: DragOverEvent) {
    const { active, over } = e;
    if (!over) return;
    const from = findTier(String(active.id));
    const to = findTier(String(over.id));
    if (!from || !to || from === to) return;
    if (to === "CONFIRMED" && cols.CONFIRMED.length >= capacity) return; // full

    setCols((prev) => {
      const moving = prev[from].find((p) => p.userId === active.id);
      if (!moving) return prev;
      const overItems = prev[to];
      const overIndex = overItems.findIndex((p) => p.userId === over.id);
      const insertAt = overIndex >= 0 ? overIndex : overItems.length;
      return {
        ...prev,
        [from]: prev[from].filter((p) => p.userId !== active.id),
        [to]: [...overItems.slice(0, insertAt), moving, ...overItems.slice(insertAt)],
      };
    });
  }

  function onDragEnd(e: DragEndEvent) {
    const { active, over } = e;
    setActiveId(null);
    if (!over) return;
    const id = String(active.id);
    const tier = findTier(id);
    if (!tier) return;

    // Reorder within the final column.
    let next = cols;
    const overTier = findTier(String(over.id));
    if (overTier === tier) {
      const items = cols[tier];
      const oldIndex = items.findIndex((p) => p.userId === id);
      const newIndex = items.findIndex((p) => p.userId === over.id);
      if (oldIndex !== -1 && newIndex !== -1 && oldIndex !== newIndex) {
        next = { ...cols, [tier]: arrayMove(items, oldIndex, newIndex) };
        setCols(next);
      }
    }

    // Persist the exact arrangement (tier membership + within-tier order).
    const sameAsInitial = TIERS.every(
      (t) =>
        next[t].length === initial[t].length &&
        next[t].every((p, i) => p.userId === initial[t][i].userId),
    );
    if (sameAsInitial) return;

    const snapshot = next;
    startTransition(async () => {
      try {
        const res = await setRosterArrangement(tournamentId, {
          confirmed: snapshot.CONFIRMED.map((p) => p.userId),
          alternate: snapshot.ALTERNATE.map((p) => p.userId),
          waitlist: snapshot.WAITLIST.map((p) => p.userId),
        });
        if (res?.error) {
          setError(res.error);
          setCols(initial); // revert
          return;
        }
        router.refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not save");
        setCols(initial);
      }
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs text-gray-400">
        Drag players between columns, or drag to reorder the confirmed list
        (rotation order). The buttons still work too.
      </p>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={onDragStart}
        onDragOver={onDragOver}
        onDragEnd={onDragEnd}
      >
        <div className="grid gap-4 md:grid-cols-3">
          {TIERS.map((tier) => (
            <Column
              key={tier}
              tier={tier}
              title={`${TITLES[tier]}${tier === "CONFIRMED" ? ` (${cols.CONFIRMED.length}/${capacity})` : ` (${cols[tier].length})`}`}
              players={cols[tier]}
              tournamentId={tournamentId}
              capacity={capacity}
              confirmedCount={cols.CONFIRMED.length}
            />
          ))}
        </div>
        <DragOverlay>
          {activeId ? <CardBody player={player(activeId)} dragging /> : null}
        </DragOverlay>
      </DndContext>
    </div>
  );
}

function Column({
  tier,
  title,
  players,
  tournamentId,
  capacity,
  confirmedCount,
}: {
  tier: Tier;
  title: string;
  players: BoardPlayer[];
  tournamentId: string;
  capacity: number;
  confirmedCount: number;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: tier });
  return (
    <div
      ref={setNodeRef}
      className={cn(
        "rounded-lg border border-gray-200 bg-white p-3 transition",
        isOver && "border-royal ring-1 ring-royal/30",
      )}
    >
      <h3 className="mb-2 text-sm font-semibold text-navy">{title}</h3>
      <SortableContext
        items={players.map((p) => p.userId)}
        strategy={verticalListSortingStrategy}
      >
        <div className="flex min-h-[2.5rem] flex-col gap-1">
          {players.length === 0 && (
            <p className="py-2 text-center text-xs text-gray-300">drop here</p>
          )}
          {players.map((p, i) => (
            <SortableCard
              key={p.userId}
              player={p}
              index={tier === "CONFIRMED" ? i + 1 : undefined}
              tier={tier}
              tournamentId={tournamentId}
              hasConfirmedVacancy={confirmedCount < capacity}
            />
          ))}
        </div>
      </SortableContext>
    </div>
  );
}

function SortableCard({
  player,
  index,
  tier,
  tournamentId,
  hasConfirmedVacancy,
}: {
  player: BoardPlayer;
  index?: number;
  tier: Tier;
  tournamentId: string;
  hasConfirmedVacancy: boolean;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: player.userId });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        "flex items-center justify-between gap-1 rounded-md border border-gray-100 bg-white px-2 py-1.5",
        isDragging && "opacity-40",
      )}
    >
      <span className="flex items-center gap-1">
        <button
          {...attributes}
          {...listeners}
          aria-label="Drag"
          className="cursor-grab touch-none px-1 text-gray-300 hover:text-gray-500 active:cursor-grabbing"
        >
          ⠿
        </button>
        <span className="text-sm text-ink">
          {index != null && <span className="mr-1 text-xs text-gray-400">{index}.</span>}
          {player.name}
          {player.skill != null && (
            <span className="ml-1 text-xs text-gray-400">{player.skill.toFixed(1)}</span>
          )}
        </span>
      </span>
      <span className="flex items-center gap-0.5">
        <MovePlayerControls
          tournamentId={tournamentId}
          userId={player.userId}
          status={tier}
          hasConfirmedVacancy={hasConfirmedVacancy}
        />
        <RemovePlayerButton tournamentId={tournamentId} userId={player.userId} />
      </span>
    </div>
  );
}

function CardBody({ player, dragging }: { player?: BoardPlayer; dragging?: boolean }) {
  if (!player) return null;
  return (
    <div
      className={cn(
        "flex items-center gap-1 rounded-md border bg-white px-2 py-1.5 text-sm text-ink shadow-lg",
        dragging && "border-royal",
      )}
    >
      <span className="px-1 text-gray-300">⠿</span>
      {player.name}
      {player.skill != null && (
        <span className="ml-1 text-xs text-gray-400">{player.skill.toFixed(1)}</span>
      )}
    </div>
  );
}
