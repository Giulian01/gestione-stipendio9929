import React from 'react';
import { getCurrentMonthKey } from '../../utils/financeEngine';
import { addMonths } from '../../utils/recurrence';
import { CategoryCard } from '../CategoryCard';
import { CuriositaCard } from '../CuriositaCard';
import { HomeToday } from '../HomeToday';
import type { AppTab } from '../Layout';
import type { QuickAddEditTarget } from '../QuickAddModal';
import { RecentExpenses } from '../RecentExpenses';
import { RemindersCard } from '../RemindersCard';
import { YearSummary } from '../YearSummary';

interface DashboardViewProps {
  onNavigateTab: (tab: AppTab, monthKey?: string) => void;
  onEditExpense: (target: QuickAddEditTarget) => void;
  onOpenYearReview: (year: number) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  onNavigateTab,
  onEditExpense,
  onOpenYearReview,
}) => {
  const monthKey = getCurrentMonthKey();
  return (
    <div className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-x-4">
      <div>
        <HomeToday />
        <RemindersCard />
        <RecentExpenses
          onEditExpense={onEditExpense}
          onShowAll={() => onNavigateTab('month', monthKey)}
        />
      </div>
      <div>
        <CuriositaCard posto="home" monthKeys={[monthKey, addMonths(monthKey, -1)]} />
        <CategoryCard monthKey={monthKey} />
      </div>
      <div className="lg:col-span-2">
        <YearSummary onNavigateTab={onNavigateTab} onOpenYearReview={onOpenYearReview} />
      </div>
    </div>
  );
};
