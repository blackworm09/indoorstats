import type { ReactNode } from 'react';
import { COURT_LAYOUT } from '../../contracts/lineup';
import { courtRow, lineupTile, positionLabel } from './courtStyles';

interface CourtPosition {
  active: boolean;
  libero: boolean;
  occupied: boolean;
  onClick: (() => void) | undefined;
  content: ReactNode;
}

export function LineupCourt({
  team,
  editable,
  position,
}: {
  team: 'own' | 'opponent';
  editable: boolean;
  position: (pos: number) => CourtPosition;
}) {
  const Tile = editable ? 'button' : 'div';
  const own = team === 'own';
  return (
    <div className={own ? 'border-t-3 border-ink pt-4' : 'border-t-3 border-secondary pt-4'}>
      {COURT_LAYOUT.map((row, r) => (
        <div key={row.includes(3) ? 'front' : 'back'} className={courtRow(r, true)}>
          {row.map((pos) => {
            const { active, libero, occupied, onClick, content } = position(pos);
            return (
              <Tile
                key={pos}
                onClick={onClick}
                disabled={editable && own && !onClick ? true : undefined}
                data-pos={own ? pos : undefined}
                data-opp-pos={own ? undefined : pos}
                data-libero-replaced={libero ? '1' : '0'}
                className={lineupTile(team, active, libero, occupied)}
              >
                <span className={positionLabel}>P{pos}</span>
                {content ?? (
                  <span
                    className={`font-display text-2xl font-medium ${active ? (own ? 'text-primary' : 'text-secondary') : 'text-mute'}`}
                  >
                    +
                  </span>
                )}
              </Tile>
            );
          })}
        </div>
      ))}
    </div>
  );
}
