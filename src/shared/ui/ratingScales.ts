import type { AttackCode, RatingCode, ScaleCode } from '../../contracts/events';

// Colour = quality of the action being rated: dark red worst … dark green best
export type Tone = 'poor' | 'rose' | 'low' | 'neu' | 'good' | 'mid' | 'top';
export const TONE_CLASS: Record<Tone, string> = {
  poor: 'bg-[#9F1239] text-white',
  rose: 'bg-[#F43F5E] text-background',
  low: 'bg-[#FDA4AF] text-background',
  neu: 'bg-[#262B33] text-[#F5F7FA]',
  good: 'bg-[#6EE7B7] text-background',
  mid: 'bg-[#10B981] text-background',
  top: 'bg-[#047857] text-white',
};
// Neutral dots need more contrast on the dark scouting panel.
export function dotClass(tone: Tone) {
  return tone === 'neu' ? 'bg-[#4A515C]' : TONE_CLASS[tone];
}
// Only tappable buttons get a border (lighter shade of the fill).
export const TONE_BORDER: Record<Tone, string> = {
  poor: 'border-2 border-[#C81E4E]',
  rose: 'border-2 border-[#FB7185]',
  low: 'border-2 border-[#FECDD3]',
  neu: 'border-2 border-[#4A515C]',
  good: 'border-2 border-[#A7F3D0]',
  mid: 'border-2 border-[#34D399]',
  top: 'border-2 border-[#10B981]',
};

export interface ScaleItem<C extends RatingCode> {
  code: C;
  sym: string;
  label: string;
  tone: Tone;
  info: string;
  dataCode?: string;
}

export const SERVE_SCALE: ScaleItem<ScaleCode>[] = [
  { code: '=', sym: '=', label: 'Error', tone: 'poor', info: 'Serve error. +1 them.' },
  { code: '-', sym: '−', label: 'Negative', tone: 'low', info: 'They pass # or +. All options for them.' },
  { code: '!', sym: '!', label: 'OK', tone: 'neu', info: 'They pass !. No quick for them.' },
  { code: '+', sym: '+', label: 'Positive', tone: 'good', info: 'They pass −. High ball only for them.' },
  {
    code: '/',
    sym: '/',
    label: 'Overpass',
    tone: 'mid',
    info: 'They send it straight back. Free ball: our attack next.',
  },
  { code: '#', sym: '#', label: 'Ace', tone: 'top', info: '+1 us.' },
];

export const PASS_SCALE: ScaleItem<ScaleCode>[] = [
  { code: '=', sym: '=', label: 'Error', tone: 'poor', info: 'Aced or reception error. +1 them.' },
  {
    code: '/',
    sym: '/',
    label: 'Overpass',
    tone: 'rose',
    info: "Straight back or can't be attacked. Free ball for them.",
  },
  {
    code: '-',
    sym: '−',
    label: 'Negative',
    tone: 'low',
    info: 'Far off the net or so low the setter must bump. High ball only.',
  },
  { code: '!', sym: '!', label: 'OK', tone: 'neu', info: 'High ball inside 3 m. No quick.' },
  { code: '+', sym: '+', label: 'Positive', tone: 'good', info: 'Setter moves a little. Quick still possible.' },
  { code: '#', sym: '#', label: 'Perfect', tone: 'top', info: 'Setter has every option.' },
];
// Our serve is rated by THEIR pass, on the same scale and colours as our own pass.
export const THEIR_PASS_SCALE: ScaleItem<ScaleCode>[] = [
  {
    code: '=',
    sym: '=',
    label: 'Error',
    tone: 'poor',
    info: 'They are aced or make a reception error. +1 us.',
    dataCode: '#',
  },
  {
    code: '/',
    sym: '/',
    label: 'Overpass',
    tone: 'rose',
    info: 'Straight back to us. Free ball: our attack next.',
    dataCode: '/',
  },
  {
    code: '-',
    sym: '−',
    label: 'Negative',
    tone: 'low',
    info: 'Far off the net. High ball only for them.',
    dataCode: '+',
  },
  { code: '!', sym: '!', label: 'OK', tone: 'neu', info: 'High ball inside 3 m. No quick for them.', dataCode: '!' },
  {
    code: '+',
    sym: '+',
    label: 'Positive',
    tone: 'good',
    info: 'Setter moves a little. Quick still possible.',
    dataCode: '-',
  },
  { code: '#', sym: '#', label: 'Perfect', tone: 'top', info: 'Their setter has every option.', dataCode: '-' },
];

export const ATTACK_SCALE: ScaleItem<AttackCode>[] = [
  { code: 'err', sym: '−', label: 'Error', tone: 'poor', info: 'Out or net. +1 them.' },
  { code: 'blk', sym: '■', label: 'Blocked', tone: 'rose', info: 'Blocked for a point. +1 them. Counts as an error.' },
  { code: 'play', sym: '0', label: 'In play', tone: 'neu', info: 'They defend it.' },
  { code: 'rec', sym: '↺', label: 'Recycle', tone: 'good', info: 'Covered or played back by us. We attack again.' },
  { code: 'kill', sym: '#', label: 'Kill', tone: 'top', info: '+1 us.' },
];

export const OPP_ATTACK_SCALE: ScaleItem<AttackCode>[] = [
  { code: 'err', sym: '−', label: 'Error', tone: 'poor', info: 'Their attack out or net. +1 us.' },
  { code: 'blk', sym: '■', label: 'We block', tone: 'rose', info: 'We block it for a point. +1 us.' },
  { code: 'play', sym: '0', label: 'We dig', tone: 'neu', info: 'We dig it. Our attack next.' },
  { code: 'rec', sym: '↺', label: 'Recycle', tone: 'good', info: 'They keep it alive and attack again.' },
  { code: 'kill', sym: '#', label: 'Kill', tone: 'top', info: 'Their kill. +1 them.' },
];
