import React, { useState } from 'react';
import { formatAmountInput, parseAmount } from '../../utils/amount';

interface AmountInputProps {
  id: string;
  value: number;
  onChange: (value: number) => void;
  className?: string;
}

/** Campo importo salvato mentre si scrive; accetta virgola e punto delle migliaia. */
export const AmountInput: React.FC<AmountInputProps> = ({ id, value, onChange, className }) => {
  const [draft, setDraft] = useState<string | null>(null);
  const invalid = draft !== null && draft.trim() !== '' && Number.isNaN(parseAmount(draft));

  return (
    <input
      id={id}
      type="text"
      inputMode="decimal"
      value={draft ?? formatAmountInput(value)}
      aria-invalid={invalid}
      onFocus={(e) => e.target.select()}
      onChange={(e) => {
        const text = e.target.value;
        setDraft(text);
        const parsed = text.trim() === '' ? 0 : parseAmount(text);
        if (!Number.isNaN(parsed)) onChange(parsed);
      }}
      onBlur={() => setDraft(null)}
      className={className}
    />
  );
};
