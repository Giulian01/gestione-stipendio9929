import React, { useState } from 'react';
import { Check } from 'lucide-react';
import { ACCENTS, applyAccent, readAccent } from '../../utils/accent';

export const AccentPicker: React.FC = () => {
  const [accent, setAccent] = useState(readAccent);

  return (
    <fieldset>
      <legend className="mb-2 text-xs font-medium text-slate-500 dark:text-slate-400">
        Colore dell&apos;app
      </legend>
      <div className="flex flex-wrap gap-4">
        {ACCENTS.map(({ id, label, swatch }) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              applyAccent(id);
              setAccent(id);
            }}
            aria-pressed={accent === id}
            className="flex flex-col items-center gap-1 text-xs font-medium"
          >
            <span
              className="flex h-11 w-11 items-center justify-center rounded-full text-white"
              style={{ backgroundColor: swatch }}
            >
              {accent === id && <Check className="h-5 w-5" aria-hidden="true" />}
            </span>
            {label}
          </button>
        ))}
      </div>
    </fieldset>
  );
};
