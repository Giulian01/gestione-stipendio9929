import React from 'react';
import { getCurrentMonthKey } from '../../utils/financeEngine';
import { addMonths } from '../../utils/recurrence';
import { CategoryCard } from '../CategoryCard';
import { CuriositaCard } from '../CuriositaCard';
import { ForcedDarkHelp } from '../ForcedDarkHelp';
import { HomeToday } from '../HomeToday';
import type { AppTab } from '../Layout';
import { MonthStoryInvite } from '../MonthStoryInvite';
import { MonthSpend } from '../MonthSpend';
import type { QuickAddEditTarget } from '../QuickAddModal';
import { RecentExpenses } from '../RecentExpenses';
import { RemindersCard } from '../RemindersCard';
import { SavingsSection } from '../SavingsSection';

interface DashboardViewProps {
  onNavigateTab: (tab: AppTab, monthKey?: string) => void;
  onEditExpense: (target: QuickAddEditTarget) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({ onNavigateTab, onEditExpense }) => {
  const monthKey = getCurrentMonthKey();
  return (
    <div className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-x-4">
      <div>
        <ForcedDarkHelp />
        <MonthStoryInvite />
        <MonthSpend monthKey={monthKey} onEditExpense={onEditExpense} />
        <HomeToday />
        <SavingsSection />
      </div>
      <div>
        <RemindersCard />
        <CategoryCard monthKey={monthKey} onlyBudgets />
        <RecentExpenses
          onEditExpense={onEditExpense}
          onShowAll={() => onNavigateTab('month', monthKey)}
        />
        <CuriositaCard posto="home" monthKeys={[monthKey, addMonths(monthKey, -1)]} />
      </div>
    </div>
  );
};
