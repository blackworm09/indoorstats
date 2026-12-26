import { useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, GripVertical } from 'lucide-react';
import { t } from './i18n';

type Preferences<Id extends string> = { order: readonly Id[]; wide: Partial<Record<Id, boolean>> };

export function useAnalysisLayout<Id extends string>(
  key: string,
  defaultOrder: readonly Id[],
  defaultWide: Partial<Record<Id, boolean>>,
) {
  const defaults: Preferences<Id> = { order: defaultOrder, wide: defaultWide };
  const [saved, setSaved] = useState<Preferences<Id>>(() => {
    try {
      const raw = JSON.parse(localStorage.getItem(key) || 'null');
      if (Array.isArray(raw?.order)) {
        const order = new Set<Id>(raw.order.filter((id: Id) => defaultOrder.includes(id)));
        defaultOrder.forEach((id) => order.add(id));
        const wide = { ...defaultWide };
        defaultOrder.forEach((id) => {
          if (typeof raw.wide?.[id] === 'boolean') wide[id] = raw.wide[id];
        });
        return { order: [...order], wide };
      }
    } catch {
      /* Storage can be unavailable or invalid. */
    }
    return defaults;
  });
  const [editing, setEditing] = useState(false);
  const [dragId, setDragId] = useState<Id | null>(null);
  const [overId, setOverId] = useState<Id | null>(null);

  const save = (next: Preferences<Id>) => {
    setSaved(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      /* Session state remains usable. */
    }
  };
  const finishDrag = () => {
    setDragId(null);
    setOverId(null);
  };
  const move = (id: Id, to: number) => {
    const order = saved.order.filter((item) => item !== id);
    order.splice(Math.max(0, Math.min(order.length, to)), 0, id);
    save({ ...saved, order });
  };
  return {
    ...saved,
    editing,
    dragId,
    overId,
    setDragId,
    setOverId,
    finishDrag,
    move,
    isDefault: defaultOrder.every((id, i) => saved.order[i] === id && !!saved.wide[id] === !!defaultWide[id]),
    toggle: () => {
      setEditing((value) => !value);
      finishDrag();
    },
    reset: () => {
      save(defaults);
      finishDrag();
    },
    resize: (id: Id) => save({ ...saved, wide: { ...saved.wide, [id]: !saved.wide[id] } }),
  };
}

type Layout<Id extends string> = ReturnType<typeof useAnalysisLayout<Id>>;

export function LayoutControls({ layout }: { layout: Pick<Layout<string>, 'editing' | 'reset' | 'toggle'> }) {
  return (
    <>
      {layout.editing && (
        <button
          onClick={layout.reset}
          className="h-9 px-3.5 rounded-md border border-line font-display text-sm font-bold tracking-widest uppercase text-mute"
        >
          {t('Reset')}
        </button>
      )}
      <button
        onClick={layout.toggle}
        data-layout-edit
        className={`h-9 px-3.5 rounded-md font-display text-sm font-bold tracking-widest uppercase mr-2 ${layout.editing ? 'bg-ink text-background border border-line' : 'border border-line text-ink'}`}
      >
        {layout.editing ? t('Done') : t('Edit layout')}
      </button>
    </>
  );
}

export function LayoutSlot<Id extends string>({
  id,
  index,
  layout,
  quickPlacement,
  children,
}: {
  id: Id;
  index: number;
  layout: Layout<Id>;
  quickPlacement?: string;
  children: ReactNode;
}) {
  const wide = !!layout.wide[id];
  const quick = quickPlacement !== undefined;
  const over = layout.overId === id && layout.dragId !== null && layout.dragId !== id;
  const btn =
    'w-10 h-10 rounded-lg border border-line-strong flex items-center justify-center text-ink disabled:opacity-40';
  const detailClasses = `self-start ${wide ? 'xl:col-span-2' : ''} ${layout.editing ? `rounded-xl p-3 cursor-grab outline-offset-0 ${over ? 'outline outline-2 outline-ink' : 'outline-dashed outline-1 outline-[#4A515C]'}` : ''}`;
  const quickClasses = `@container flex flex-col gap-3 rounded-xl border-2 p-4 ${over ? 'border-ink' : 'border-ink/25'} ${layout.editing ? 'cursor-grab' : ''} ${quickPlacement}`;
  return (
    <div
      data-card={id}
      draggable={layout.editing}
      onDragStart={(e) => {
        if (!layout.editing) return;
        try {
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', id);
        } catch {
          /* Buttons also allow moving. */
        }
        layout.setDragId(id);
      }}
      onDragOver={(e) => {
        if (!layout.dragId) return;
        e.preventDefault();
        if (layout.overId !== id) layout.setOverId(id);
      }}
      onDragLeave={
        quick
          ? (e) => {
              if (!(e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget)))
                layout.setOverId(null);
            }
          : undefined
      }
      onDrop={(e) => {
        e.preventDefault();
        if (layout.dragId && layout.dragId !== id) layout.move(layout.dragId, index);
        layout.finishDrag();
      }}
      onDragEnd={layout.finishDrag}
      className={`relative min-w-0 ${quick ? quickClasses : detailClasses} ${layout.dragId === id ? 'opacity-35' : ''}`}
    >
      {children}
      {layout.editing && (
        <div
          className={`flex items-center gap-1.5 p-1.5 rounded-xl bg-background/95 border border-line-strong ${quick ? 'order-first self-start max-w-full' : 'absolute top-2 right-2 z-10'}`}
        >
          <GripVertical className="w-4 h-4 text-mute mx-1" aria-hidden="true" />
          <button
            onClick={() => layout.move(id, index - 1)}
            disabled={quick && index === 0}
            aria-label={t('Move earlier')}
            className={btn}
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <button
            onClick={() => layout.move(id, index + 1)}
            disabled={quick && index === layout.order.length - 1}
            aria-label={t('Move later')}
            className={btn}
          >
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            onClick={() => layout.resize(id)}
            data-resize={id}
            className="h-10 px-3 rounded-lg border border-line-strong font-display font-bold text-xs tracking-label-wide uppercase"
          >
            {wide ? t('Narrow') : t('Wide')}
          </button>
        </div>
      )}
    </div>
  );
}
