import type { ComponentProps } from 'react';
import { FirstLineup } from './features/setBreak/FirstLineup';
import { SetBreak, type SetBreakProps } from './features/setBreak/SetBreak';

type Props = SetBreakProps & Pick<ComponentProps<typeof FirstLineup>, 'onHome'>;

/** The first set starts with its lineup, every later set with the set break (IDS-213). */
export const SetPreparation = ({ onHome, report, onReopen, ...shared }: Props) =>
  shared.state.setHistory.length ? (
    <SetBreak {...shared} report={report} onReopen={onReopen} />
  ) : (
    <FirstLineup {...shared} onHome={onHome} />
  );
