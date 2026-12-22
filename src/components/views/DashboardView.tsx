import React from 'react';
import { getCurrentMonthKey } from '../../utils/financeEngine';
import { BudgetCard } from '../BudgetCard';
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
}) => (
  <div className="lg:grid lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-x-16">
    <div>
      <HomeToday />
    </div>
    <div className="col-first">
      <RemindersCard />
      <RecentExpenses
        onEditExpense={onEditExpense}
        onShowAll={() => onNavigateTab('month', getCurrentMonthKey())}
      />
      <BudgetCard />
    </div>
    <div className="lg:col-span-2">
      <YearSummary onNavigateTab={onNavigateTab} onOpenYearReview={onOpenYearReview} />
    </div>
  </div>
);
