import React, { useState } from 'react';
import { ACCENTS, applyAccent, readAccent } from '../../utils/accent';

export const AccentPicker: React.FC = () => {
  const [accent, setAccent] = useState(readAccent);

  return (
    <fieldset>
      <legend className="mb-2 text-xs font-medium text-slate-500 dark:text-slate-400">
        Colore dell&apos;app
      </legend>
      <div className="flex flex-wrap gap-5">
        {ACCENTS.map(({ id, label, swatch }) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              applyAccent(id);
              setAccent(id);
            }}
            aria-pressed={accent === id}
            className="flex flex-col items-center gap-2 pt-2 text-sm"
          >
            <span
              className={`h-8 w-8 rounded-full ${
                accent === id ? 'outline-2 outline-offset-3 outline-[var(--ink)]' : ''
              }`}
              style={{ backgroundColor: swatch }}
            />
            {label}
          </button>
        ))}
      </div>
    </fieldset>
  );
};
