import React, { useRef, useState } from 'react';
import { tapFeedback } from '../../utils/haptics';

const TRIGGER_PX = 90;
const START_PX = 10;

/** Con il dito: a destra modifica, a sinistra elimina. Il resto della riga funziona come sempre. */
export const SwipeRow: React.FC<{
  onEdit: () => void;
  onDelete: () => void;
  children: React.ReactNode;
}> = ({ onEdit, onDelete, children }) => {
  const [offset, setOffset] = useState(0);
  const start = useRef<{ id: number; x: number } | null>(null);
  const moved = useRef(false);

  const reset = () => {
    start.current = null;
    setOffset(0);
  };

  return (
    <div className="relative overflow-hidden">
      {offset !== 0 && (
        <div
          aria-hidden="true"
          className={`absolute inset-0 flex items-center transition-colors ${
            offset > 0 ? '' : 'justify-end'
          } ${
            Math.abs(offset) < TRIGGER_PX
              ? 'text-slate-400'
              : offset > 0
                ? 'text-[var(--accent)]'
                : 'text-rose-600 dark:text-rose-400'
          }`}
        >
          {offset > 0 ? 'Modifica' : 'Elimina'}
        </div>
      )}
      <div
        className={`relative touch-pan-y bg-[var(--card)] ${
          offset === 0 ? 'transition-transform duration-200' : ''
        }`}
        style={offset === 0 ? undefined : { transform: `translateX(${offset}px)` }}
        onPointerDown={(e) => {
          moved.current = false;
          if (e.pointerType === 'mouse' || !e.isPrimary) return;
          start.current = { id: e.pointerId, x: e.clientX };
        }}
        onPointerMove={(e) => {
          if (start.current?.id !== e.pointerId) return;
          const dx = e.clientX - start.current.x;
          if (!moved.current && Math.abs(dx) < START_PX) return;
          moved.current = true;
          // Il colpetto avvisa che alzando il dito l'azione parte
          if (Math.abs(offset) < TRIGGER_PX && Math.abs(dx) >= TRIGGER_PX) tapFeedback();
          setOffset(dx);
        }}
        onPointerUp={(e) => {
          if (start.current?.id !== e.pointerId) return;
          const dx = e.clientX - start.current.x;
          reset();
          if (dx >= TRIGGER_PX) onEdit();
          else if (dx <= -TRIGGER_PX) onDelete();
        }}
        onPointerCancel={reset}
        onClickCapture={(e) => {
          // Il tocco che chiude lo scorrimento non deve anche aprire la modifica
          if (!moved.current) return;
          moved.current = false;
          e.preventDefault();
          e.stopPropagation();
        }}
      >
        {children}
      </div>
    </div>
  );
};
