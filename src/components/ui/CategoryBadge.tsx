import React from 'react';
import {
  Activity,
  Car,
  Fuel,
  Gift,
  Heart,
  MoreHorizontal,
  Repeat,
  ShoppingBag,
  ShoppingCart,
  Tag,
  Train,
  TrendingUp,
  Utensils,
} from 'lucide-react';
import type { CategoryDef, TipologiaSpesa } from '../../types/finance';

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  Fuel,
  ShoppingCart,
  Train,
  Utensils,
  Repeat,
  ShoppingBag,
  Car,
  TrendingUp,
  Gift,
  Heart,
  Activity,
  MoreHorizontal,
  Tag,
};

export const CategoryIcon: React.FC<{ iconName?: string; className?: string }> = ({
  iconName,
  className = 'h-3.5 w-3.5',
}) => {
  const Icon = (iconName && ICON_MAP[iconName]) || Tag;
  return <Icon className={className} aria-hidden="true" />;
};

export const CategoryBadge: React.FC<{
  categoryName: string;
  categories: CategoryDef[];
  compact?: boolean;
}> = ({ categoryName, categories, compact = false }) => {
  const cat = categories.find((c) => c.nome === categoryName);
  const color = cat?.colore ?? '#64748b';
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap"
      style={{
        borderColor: `${color}40`,
        backgroundColor: `${color}18`,
        color,
      }}
    >
      <CategoryIcon iconName={cat?.icona} className="h-3 w-3 shrink-0" />
      <span>{compact && categoryName.length > 18 ? `${categoryName.slice(0, 16)}…` : categoryName}</span>
    </span>
  );
};

export const TipologiaBadge: React.FC<{ tipologia: TipologiaSpesa }> = ({ tipologia }) => {
  if (tipologia === 'SI') {
    return (
      <span className="inline-flex shrink-0 items-center rounded-md bg-violet-500/15 px-2 py-0.5 text-[11px] font-semibold text-violet-700 dark:text-violet-300">
        Fissa
      </span>
    );
  }
  if (tipologia === 'X') {
    return (
      <span className="inline-flex shrink-0 items-center rounded-md bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
        Imprevisto
      </span>
    );
  }
  return (
    <span className="inline-flex shrink-0 items-center rounded-md bg-slate-500/15 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
      Ordinaria
    </span>
  );
};
