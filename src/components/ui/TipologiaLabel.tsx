import React from 'react';
import type { TipologiaSpesa } from '../../types/finance';

const TIPOLOGIA_LABEL: Record<TipologiaSpesa, string> = {
  ORDINARIA: 'Ordinaria',
  SI: 'Fissa',
  X: 'Imprevisto',
};

export const TipologiaLabel: React.FC<{ tipologia: TipologiaSpesa }> = ({ tipologia }) => (
  <span className="whitespace-nowrap">{TIPOLOGIA_LABEL[tipologia]}</span>
);
