import type { ComponentProps } from 'react';
import { SetBreak, type SetBreakProps } from './features/setBreak/SetBreak';
import { PreparedLineups } from './PreparedLineups';

type Props = Omit<ComponentProps<typeof PreparedLineups>, 'onComplete' | 'onRoster' | 'state'> & SetBreakProps;

/** Before the first set the match setup leads here. From the second set on it is the set break (IDS-213). */
export const SetPreparation = ({ onPause, onClose, report, onSaveOpponentRoster, onStart, ...shared }: Props) =>
  shared.state.setHistory.length ? (
    <SetBreak {...shared} report={report} onSaveOpponentRoster={onSaveOpponentRoster} onStart={onStart} />
  ) : (
    <PreparedLineups {...shared} onPause={onPause} onClose={onClose} onComplete={onStart} />
  );
