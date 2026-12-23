import React from 'react';
import { brandImageUrl, resolveLogo } from '../../utils/brands';
import { CategoryIcon } from './CategoryIcon';

/** Logo del brand riconosciuto nel nome, o scelto a mano; se non c'è, l'icona della categoria. */
export const BrandIcon: React.FC<{
  name: string;
  logo?: string;
  category: string;
  className?: string;
}> = ({ name, logo, category, className = 'h-10 w-10' }) => {
  const found = resolveLogo(name, logo);
  if (!found) return <CategoryIcon name={category} className={className} />;
  const shape = `shrink-0 overflow-hidden rounded-full ring-1 ring-[var(--line)] ${className}`;
  if ('immagine' in found) {
    return <img src={found.immagine} alt="" className={`object-cover ${shape}`} />;
  }
  return (
    <span aria-hidden="true" className={`grid place-items-center ${shape}`} style={{ backgroundColor: found.sfondo }}>
      <img
        src={brandImageUrl(found)}
        alt=""
        className="object-contain"
        style={{ width: `${found.scala}%`, height: `${found.scala}%` }}
      />
    </span>
  );
};
