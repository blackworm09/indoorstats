import { useCallback, useEffect, useRef, useState } from 'react';
import type { TeamSide } from '../../contracts/lineup';
import { type DetailTarget, isPosition, type SectionId } from './detailTarget';

const OUTLINE_MS = 1600;

/** Team, marked player and the jump to a section. The section is outlined for a moment, then it is quiet again. */
export function useDetail(target: DetailTarget | undefined) {
  const [team, setTeam] = useState<TeamSide>(target?.team ?? 'own');
  const [marked, setMarked] = useState<string | null>(target?.player ?? null);
  const [outlined, setOutlined] = useState<{ section: SectionId } | null>(
    target ? { section: target.section } : null, // a new object for every jump, so the same section works twice
  );
  const page = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!outlined) return;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    page.current
      ?.querySelector(`[data-section="${outlined.section}"]`)
      ?.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
    const timer = setTimeout(() => setOutlined(null), OUTLINE_MS);
    return () => clearTimeout(timer);
  }, [outlined]);
  const jump = useCallback((section: SectionId) => setOutlined({ section }), []);
  const mark = useCallback((id: string) => setMarked((current) => (current === id ? null : id)), []);
  const showTeam = (next: TeamSide, section?: SectionId) => {
    // A position means the same on both sides, a player does not.
    if (next !== team) setMarked((current) => (current && isPosition(current) ? current : null));
    setTeam(next);
    if (section) jump(section);
  };
  return { page, team, showTeam, marked, mark, jump, outlined: outlined?.section ?? null };
}
