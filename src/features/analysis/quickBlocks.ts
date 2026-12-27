import { useState } from 'react';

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

const KEY = 'indoorstats_quick_blocks';
export function readChoices(raw: string | null): Choices {
  try {
    const saved: unknown = JSON.parse(raw ?? 'null');
    if (!saved || typeof saved !== 'object') return {};
    const known = new Set<string>(QUICK_BLOCKS.map(({ id }) => id));
    return Object.fromEntries(
      Object.entries(saved).filter(([id, shown]) => known.has(id) && typeof shown === 'boolean'),
    );
  } catch {
    return {};
  }
}

/** The choice belongs to this device, not to the match. */
export function useQuickBlocks(scouted: boolean) {
  const [choices, setChoices] = useState<Choices>(() => {
    try {
      return readChoices(localStorage.getItem(KEY));
    } catch {
      return {};
    }
  });
  const blocks = quickBlocks(scouted, choices);
  const toggle = (id: QuickBlockId) => {
    const next = { ...choices, [id]: !blocks.find((block) => block.id === id)?.shown };
    setChoices(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* The choice still holds for this visit. */
    }
  };
  return { blocks, toggle };
}
