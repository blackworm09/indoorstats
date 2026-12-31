import type { LiberoPhase } from '../../contracts/resume';

type Pair = { rec: string | null; def: string | null };

export function nextLiberoPhase(rec?: string | null, def?: string | null): LiberoPhase | null {
  return rec && !def ? 'def' : def && !rec ? 'rec' : null;
}

export function pickPhaseLibero(
  eligible: readonly string[],
  rec: string | null | undefined,
  def: string | null | undefined,
  phase: LiberoPhase,
  id: string,
): Pair | null {
  const pool = [...new Set(eligible.filter(Boolean))];
  if (pool.length < 2 || !pool.includes(id)) return null;
  const other = phase === 'rec' ? def : rec;
  // Exactly two eligible identities make the complementary role unambiguous.
  const complement = pool.length === 2 ? pool.find((p) => p !== id)! : other && pool.includes(other) ? other : null;
  if (complement === id) return null;
  return phase === 'rec' ? { rec: id, def: complement } : { rec: complement, def: id };
}

type LiberoAction = { kind: 'pair'; pair: Pair; clearPhase?: boolean } | { kind: 'pending'; id: string | null } | null;

function phaseAction(pair: Pair, id: string, phase: LiberoPhase | null, eligible: string[]): LiberoAction {
  const { rec, def } = pair;
  if (phase) {
    const next = pickPhaseLibero(eligible, rec, def, phase, id);
    return next ? { kind: 'pair', pair: next, clearPhase: true } : null;
  }
  if (rec === id) return { kind: 'pair', pair: { rec: null, def } };
  if (def === id) return { kind: 'pair', pair: { rec, def: null } };
  return null;
}
export function ownLiberoTap(
  pair: Pair,
  id: string,
  single: boolean,
  pending: string | null,
  phase: LiberoPhase | null,
  eligible: string[],
): LiberoAction {
  const { rec, def } = pair;
  if (single) return { kind: 'pair', pair: { rec: rec === id ? null : id, def: null } };
  if (pending) return { kind: 'pending', id: null };
  const change = phaseAction(pair, id, phase, eligible);
  if (phase || change) return change;
  return rec && def ? { kind: 'pending', id } : null;
}

export function opponentLiberoTap(
  pair: Pair,
  id: string,
  pending: string | null,
  phaseFirst: boolean,
  phase: LiberoPhase | null,
  eligible: string[],
): LiberoAction {
  const { rec, def } = pair;
  const selectingPhase = phaseFirst && !pending;
  const change = phaseAction(pair, id, selectingPhase ? phase : null, eligible);
  if (selectingPhase || change) return change;
  if (pending === id) return { kind: 'pending', id: null };
  if (rec && def) return null;
  if (rec) return { kind: 'pair', pair: { rec, def: id } };
  if (def) return { kind: 'pair', pair: { rec: id, def } };
  return { kind: 'pending', id };
}
