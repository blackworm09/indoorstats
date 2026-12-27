import { useMemo, useState } from 'react';

type Group = 'US' | 'THEM' | 'Both';
const QUICK_BLOCKS = [
  { id: 'hitting', title: 'Hitting efficiency', group: 'US' },
  { id: 'serving', title: 'Serving pressure', group: 'US' },
  { id: 'setter', title: 'Setter distribution', group: 'THEM' },
  { id: 'reception', title: 'Reception', group: 'US' },
  { id: 'rotations', title: 'Rotations', group: 'US' },
  { id: 'history', title: 'Point history', group: 'Both' },
  { id: 'setting', title: 'Setting efficiency', group: 'US' },
  { id: 'theirs', title: 'Their attack', group: 'THEM' },
  { id: 'positions', title: 'By position', group: 'Both' },
  { id: 'points', title: 'Points distribution', group: 'Both' },
  { id: 'players', title: 'Players', group: 'US' },
  { id: 'team', title: 'Team performance', group: 'US' },
] as const satisfies readonly { id: string; title: string; group: Group }[];
export type QuickBlockId = (typeof QUICK_BLOCKS)[number]['id'];
export const blockInfo = (id: QuickBlockId) => QUICK_BLOCKS.find((block) => block.id === id)!;

const NEEDS_SCOUTING: readonly QuickBlockId[] = ['setter', 'theirs', 'positions'];
const ALWAYS: readonly QuickBlockId[] = ['hitting', 'serving', 'reception', 'history'];
type Choices = Partial<Record<QuickBlockId, boolean>>;

/** Blocks that make sense for this match. Without opponent scouting our rotations take the setter's place. */
export function quickBlocks(scouted: boolean, choices: Choices) {
  return QUICK_BLOCKS.filter(({ id }) => scouted || !NEEDS_SCOUTING.includes(id)).map((block) => ({
    ...block,
    shown: choices[block.id] ?? (ALWAYS.includes(block.id) || block.id === (scouted ? 'setter' : 'rotations')),
  }));
}

const IDS: readonly QuickBlockId[] = QUICK_BLOCKS.map(({ id }) => id);
const KEY = 'indoorstats_quick_blocks';
const ORDER_KEY = 'indoorstats_quick_order';

export function readChoices(raw: string | null): Choices {
  try {
    const saved: unknown = JSON.parse(raw ?? 'null');
    if (!saved || typeof saved !== 'object') return {};
    return Object.fromEntries(
      Object.entries(saved).filter(([id, shown]) => IDS.some((known) => known === id) && typeof shown === 'boolean'),
    );
  } catch {
    return {};
  }
}

/** The saved order. Unknown ids are dropped, missing blocks go to the end. */
export function readOrder(raw: string | null): QuickBlockId[] {
  try {
    const saved: unknown = JSON.parse(raw ?? 'null');
    if (!Array.isArray(saved)) return [...IDS];
    return [...new Set([...saved.flatMap((id) => IDS.filter((known) => known === id)), ...IDS])];
  } catch {
    return [...IDS];
  }
}

/** Puts a block where the target is now. Hidden blocks keep their place in between. */
export function moveBlock(order: readonly QuickBlockId[], id: QuickBlockId, target: QuickBlockId): QuickBlockId[] {
  const next = order.filter((item) => item !== id);
  next.splice(order.indexOf(target), 0, id);
  return next;
}

function load<T>(key: string, read: (raw: string | null) => T): T {
  try {
    return read(localStorage.getItem(key));
  } catch {
    return read(null);
  }
}
function store(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* It still holds for this visit. */
  }
}

/** Choice and order belong to this device, not to the match. */
export function useQuickBlocks(scouted: boolean) {
  const [choices, setChoices] = useState(() => load(KEY, readChoices));
  const [order, setOrder] = useState(() => load(ORDER_KEY, readOrder));
  const blocks = useMemo(() => quickBlocks(scouted, choices), [scouted, choices]);
  const visible = useMemo(
    () => order.filter((id) => blocks.some((block) => block.id === id && block.shown)),
    [order, blocks],
  );
  const toggle = (id: QuickBlockId) => {
    const next = { ...choices, [id]: !blocks.find((block) => block.id === id)?.shown };
    setChoices(next);
    store(KEY, next);
  };
  const move = (id: QuickBlockId, target: QuickBlockId) => {
    const next = moveBlock(order, id, target);
    setOrder(next);
    store(ORDER_KEY, next);
  };
  return { blocks, visible, toggle, move };
}
