import React, { useState } from 'react';
import type { CategoryDef } from '../types/finance';
import { CATEGORY_COLORS } from '../utils/categoryStyle';
import { normalizeKey } from '../utils/normalizer';
import { isFixedCategory } from '../utils/renaming';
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

/** Il nome si salva con il pulsante: durante la scrittura passerebbe da nomi a metà. */
const NameForm: React.FC<{
  category: CategoryDef;
  categories: CategoryDef[];
  onSave: (nome: string) => void;
}> = ({ category, categories, onSave }) => {
  const [name, setName] = useState(category.nome);
  const clean = name.trim();
  const taken = categories.some((c) => c.id !== category.id && normalizeKey(c.nome) === normalizeKey(clean));
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (clean && !taken) onSave(clean);
      }}
    >
      <label htmlFor="cat-name" className="hint block">
        Nome
      </label>
      <div className="mt-1 flex gap-2">
        <input
          id="cat-name"
          type="text"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          aria-invalid={taken}
          className="field min-w-0 flex-1"
        />
        {clean !== category.nome && (
          <button type="submit" disabled={!clean || taken} className="btn">
            Salva
          </button>
        )}
      </div>
      {taken && <p role="alert" className="hint mt-1">C&apos;è già una categoria con questo nome.</p>}
    </form>
  );
};

/** Nome, colore e icona di una categoria; colore e icona si salvano subito. */
export const CategoryLookDialog: React.FC<{
  category: CategoryDef | null;
  categories: CategoryDef[];
  onChange: (patch: Partial<Pick<CategoryDef, 'nome' | 'colore' | 'icona'>>) => void;
  onClose: () => void;
}> = ({ category, categories, onChange, onClose }) => (
  <ModalDialog open={category !== null} onClose={onClose} title={category?.nome ?? ''}>
    {category && (
      <div className="space-y-5">
        {isFixedCategory(category.nome) ? (
          <p className="hint">Il nome di questa categoria serve ai calcoli e non si può cambiare.</p>
        ) : (
          <NameForm
            key={category.nome}
            category={category}
            categories={categories}
            onSave={(nome) => onChange({ nome })}
          />
        )}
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
