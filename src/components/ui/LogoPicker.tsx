import React, { useState } from 'react';
import { BRAND_LOGOS } from '../../data/brandLogos';
import { imageToLogo, NO_LOGO, resolveLogo } from '../../utils/brands';
import { BrandIcon } from './BrandIcon';

/** Logo di una spesa fissa: di solito lo decide il nome, ma si può scegliere o caricare. */
export const LogoPicker: React.FC<{
  name: string;
  category: string;
  value: string | undefined;
  onChange: (logo: string | undefined) => void;
}> = ({ name, category, value, onChange }) => {
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState('');
  const [error, setError] = useState('');
  const found = resolveLogo(name, value);
  const label = !found ? 'Icona della categoria' : 'immagine' in found ? 'La tua immagine' : found.nome;
  const wanted = filter.trim().toLowerCase();
  const choices = BRAND_LOGOS.filter(
    (b) => b.nome.toLowerCase().includes(wanted) || b.parole.some((p) => p.includes(wanted))
  );

  const pick = (logo: string | undefined) => {
    setError('');
    setFilter('');
    setOpen(false);
    onChange(logo);
  };

  const upload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      pick(await imageToLogo(file));
    } catch {
      setError('Non riesco a leggere questa immagine. Prova con un file PNG o JPG.');
    }
  };

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="flex min-h-11 w-full items-center gap-3 text-left"
      >
        <BrandIcon name={name} logo={value} category={category} />
        <span className="min-w-0 flex-1">
          <span className="hint block">Logo</span>
          <span className="block truncate font-medium">{label}</span>
        </span>
        <span className="link">{open ? 'Chiudi' : 'Cambia'}</span>
      </button>

      {open && (
        <div className="mt-2 rounded-2xl bg-[var(--well)] p-3">
          <input
            type="search"
            aria-label="Cerca un logo"
            placeholder="Cerca un logo"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
            className="field w-full bg-[var(--card)]!"
          />
          <div className="mt-2 grid max-h-52 grid-cols-6 justify-items-center gap-y-1 overflow-y-auto sm:grid-cols-8">
            {choices.map((b) => (
              <button
                key={b.id}
                type="button"
                title={b.nome}
                aria-label={b.nome}
                aria-pressed={found !== null && 'id' in found && found.id === b.id}
                onClick={() => pick(b.id)}
                className="grid h-12 w-12 place-items-center rounded-full border-3 border-transparent aria-pressed:border-[var(--accent)]"
              >
                <BrandIcon name="" logo={b.id} category={category} className="h-9 w-9" />
              </button>
            ))}
          </div>
          {choices.length === 0 && <p className="hint">Questo logo non c&apos;è: puoi caricare tu l&apos;immagine.</p>}
          <div className="mt-1 flex flex-wrap items-center gap-x-5">
            <label className="link inline-flex min-h-11 cursor-pointer items-center focus-within:underline">
              Carica un&apos;immagine
              <input type="file" accept="image/*" onChange={upload} className="sr-only" />
            </label>
            {found && (
              <button type="button" onClick={() => pick(NO_LOGO)} className="link min-h-11">
                Usa l&apos;icona della categoria
              </button>
            )}
            {value !== undefined && (
              <button type="button" onClick={() => pick(undefined)} className="link min-h-11">
                Scegli dal nome
              </button>
            )}
          </div>
          {error && (
            <p role="alert" className="text-sm text-rose-600 dark:text-rose-400">
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  );
};
