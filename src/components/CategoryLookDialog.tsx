import React from 'react';
import type { CategoryDef } from '../types/finance';
import { CATEGORY_COLORS } from '../utils/categoryStyle';
import { CATEGORY_ICONS } from './ui/CategoryIcon';
import { ModalDialog } from './ui/ModalDialog';

const COLOR_NAMES = [
  'Arancione',
  'Ambra',
  'Giallo',
  'Verde acido',
  'Verde',
  'Verde acqua',
  'Turchese',
  'Blu',
  'Viola',
  'Rosa',
  'Rosso',
  'Grigio',
];

/** Colore e icona di una categoria; la scelta si salva subito. */
export const CategoryLookDialog: React.FC<{
  category: CategoryDef | null;
  onChange: (patch: Partial<Pick<CategoryDef, 'colore' | 'icona'>>) => void;
  onClose: () => void;
}> = ({ category, onChange, onClose }) => (
  <ModalDialog open={category !== null} onClose={onClose} title={category?.nome ?? ''}>
    {category && (
      <div className="space-y-5">
        <fieldset>
          <legend className="hint mb-2">Colore</legend>
          <div className="grid grid-cols-6 justify-items-center gap-y-2">
            {CATEGORY_COLORS.map((color, i) => (
              <button
                key={color}
                type="button"
                aria-label={COLOR_NAMES[i]}
                aria-pressed={category.colore === color}
                onClick={() => onChange({ colore: color })}
                className="grid h-12 w-12 place-items-center rounded-full border-3 border-transparent aria-pressed:border-[var(--ink)]"
              >
                <span className="h-9 w-9 rounded-full" style={{ backgroundColor: color }} />
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="hint mb-2">Icona</legend>
          <div className="grid grid-cols-6 justify-items-center gap-y-2">
            {Object.entries(CATEGORY_ICONS).map(([id, { Icon, label }]) => (
              <button
                key={id}
                type="button"
                aria-label={label}
                aria-pressed={category.icona === id}
                onClick={() => onChange({ icona: id })}
                className="grid h-12 w-12 place-items-center rounded-2xl hover:bg-[var(--well)] aria-pressed:bg-[var(--accent)] aria-pressed:text-[var(--on-accent)]"
              >
                <Icon className="h-5.5 w-5.5" aria-hidden="true" />
              </button>
            ))}
          </div>
        </fieldset>
        <button type="button" onClick={onClose} className="btn w-full">
          Fatto
        </button>
      </div>
    )}
  </ModalDialog>
);
