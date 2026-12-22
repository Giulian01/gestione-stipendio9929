import React from 'react';
import { useFinance } from '../../context/FinanceContext';
import { categoryLook } from '../../utils/categoryStyle';
import { CategoryIcon } from './CategoryIcon';
import { Meter } from './Meter';

/** Una categoria con la sua icona, la cifra e la barra nel suo colore. */
export const CategoryMeter: React.FC<{
  name: string;
  label: string;
  percent: number;
  over?: boolean;
  amount: React.ReactNode;
  children?: React.ReactNode;
}> = ({ name, label, percent, over, amount, children }) => {
  const { state } = useFinance();
  return (
    <li className="flex items-center gap-3">
      <CategoryIcon name={name} />
      <div className="min-w-0 flex-1">
        <div className="mb-1 flex items-baseline justify-between gap-3">
          <span className="min-w-0 truncate font-semibold">{name}</span>
          <span className="shrink-0 tabular-nums">{amount}</span>
        </div>
        <Meter
          label={label}
          percent={percent}
          over={over}
          color={categoryLook(state.categories, name).colore}
        />
        {children && <div className="mt-1 text-sm">{children}</div>}
      </div>
    </li>
  );
};
