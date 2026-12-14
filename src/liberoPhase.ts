// IDS-146 A2.1: editor-only phase assignment; persisted lineup formats are unchanged.
export type LiberoPhase = 'rec' | 'def';

type Pair = { rec: string | null; def: string | null };

export function nextLiberoPhase(rec?: string | null, def?: string | null): LiberoPhase | null {
  return rec && !def ? 'def' : def && !rec ? 'rec' : null;
}

export function pickPhaseLibero(
  eligible: readonly string[], rec: string | null | undefined, def: string | null | undefined,
  phase: LiberoPhase, id: string,
): Pair | null {
  const pool = [...new Set(eligible.filter(Boolean))];
  if (pool.length < 2 || !pool.includes(id)) return null;
  const other = phase === 'rec' ? def : rec;
  // Exactly two eligible identities make the complementary role unambiguous.
  const complement = pool.length === 2 ? pool.find(p => p !== id)!
    : other && pool.includes(other) ? other : null;
  if (complement === id) return null;
  return phase === 'rec' ? { rec: id, def: complement } : { rec: complement, def: id };
}
