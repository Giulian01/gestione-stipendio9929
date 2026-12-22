import React, { useMemo, useState } from 'react';
import { FinanceProvider, useFinance } from './context/FinanceContext';
import { Layout, type AppTab } from './components/Layout';
import { QuickAddModal, type QuickAddEditTarget } from './components/QuickAddModal';
import { AnalysisView } from './components/views/AnalysisView';
import { DashboardView } from './components/views/DashboardView';
import { MonthView } from './components/views/MonthView';
import { RecurringDebtsView } from './components/views/RecurringDebtsView';
import { SettingsView } from './components/views/SettingsView';
import { makeMonthKey } from './utils/financeEngine';

const AppContent: React.FC = () => {
  const { state, ensureMonthOpen } = useFinance();
  const [activeTab, setActiveTab] = useState<AppTab>('dashboard');

  const defaultMonth = useMemo(() => {
    const keys = Object.keys(state.months).sort();
    return keys[keys.length - 1] ?? makeMonthKey(state.settings.annoLavoro, new Date().getMonth() + 1);
  }, [state.months, state.settings.annoLavoro]);

  const [selectedMonthKey, setSelectedMonthKey] = useState<string>(defaultMonth);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<QuickAddEditTarget | null>(null);

  const handleNavigateTab = (tab: AppTab, monthKey?: string) => {
    if (monthKey) {
      const [y, m] = monthKey.split('-').map(Number);
      ensureMonthOpen(y, m);
      setSelectedMonthKey(monthKey);
    }
    setActiveTab(tab);
  };

  const handleOpenQuickAdd = () => {
    setEditTarget(null);
    setQuickAddOpen(true);
  };

  const handleEditExpense = (target: QuickAddEditTarget) => {
    setEditTarget(target);
    setQuickAddOpen(true);
  };

  return (
    <Layout
      activeTab={activeTab}
      onSelectTab={(t) => handleNavigateTab(t)}
      onOpenQuickAdd={handleOpenQuickAdd}
    >
      {activeTab === 'dashboard' && <DashboardView onNavigateTab={handleNavigateTab} />}
      {activeTab === 'month' && (
        <MonthView
          selectedMonthKey={selectedMonthKey}
          onSelectMonthKey={setSelectedMonthKey}
          onEditExpense={handleEditExpense}
          onOpenQuickAdd={handleOpenQuickAdd}
        />
      )}
      {activeTab === 'analysis' && <AnalysisView />}
      {activeTab === 'recurring' && <RecurringDebtsView />}
      {activeTab === 'settings' && <SettingsView />}

      <QuickAddModal
        open={quickAddOpen}
        onClose={() => {
          setQuickAddOpen(false);
          setEditTarget(null);
        }}
        defaultMonthKey={activeTab === 'month' ? selectedMonthKey : defaultMonth}
        editTarget={editTarget}
      />
    </Layout>
  );
};

export function App() {
  return (
    <FinanceProvider>
      <AppContent />
    </FinanceProvider>
  );
}

export default App;
