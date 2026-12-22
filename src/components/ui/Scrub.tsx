import React, { useRef } from 'react';

interface ScrubProps {
  count: number;
  /** Punto da cui parte la tastiera. */
  value: number;
  label: string;
  valueText: string;
  /** Punto sotto il dito, dalla distanza dal bordo sinistro (0-1). */
  toIndex: (fraction: number) => number;
  onMove: (index: number) => void;
  /** Se presente, il grafico torna com'era quando si alza il dito. */
  onRelease?: () => void;
}

/** Cursore steso sopra un grafico: si trascina il dito e il grafico risponde. */
export const Scrub: React.FC<ScrubProps> = ({
  count,
  value,
  label,
  valueText,
  toIndex,
  onMove,
  onRelease,
}) => {
  const pointerDown = useRef(false);

  const move = (e: React.PointerEvent<HTMLInputElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const index = toIndex((e.clientX - box.left) / box.width);
    onMove(Math.max(0, Math.min(count - 1, index)));
  };
  const release = () => {
    pointerDown.current = false;
    onRelease?.();
  };

  return (
    <input
      type="range"
      min={0}
      max={count - 1}
      value={value}
      aria-label={label}
      aria-valuetext={valueText}
      className="scrub"
      onChange={(e) => {
        // Col puntatore decide la posizione del dito, non quella calcolata dal browser
        if (!pointerDown.current) onMove(Number(e.target.value));
      }}
      onPointerDown={(e) => {
        pointerDown.current = true;
        move(e);
      }}
      onPointerMove={(e) => {
        if (pointerDown.current || (onRelease && e.pointerType === 'mouse')) move(e);
      }}
      onPointerUp={(e) => {
        pointerDown.current = false;
        if (e.pointerType !== 'mouse') onRelease?.();
      }}
      onPointerCancel={release}
      onPointerLeave={release}
      onBlur={onRelease}
    />
  );
};
