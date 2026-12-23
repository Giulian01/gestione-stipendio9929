import React, { useEffect, useState } from 'react';
import { FinanceProvider } from './context/FinanceContext';
import { Layout, type AppTab } from './components/Layout';
import { QuickAddModal, type QuickAddEditTarget } from './components/QuickAddModal';
import { AnalysisView } from './components/views/AnalysisView';
import { DashboardView } from './components/views/DashboardView';
import { MonthView } from './components/views/MonthView';
import { RecurringDebtsView } from './components/views/RecurringDebtsView';
import { SettingsView } from './components/views/SettingsView';
import { getCurrentMonthKey } from './utils/financeEngine';

const AppContent: React.FC = () => {
  const [activeTab, setActiveTab] = useState<AppTab>('dashboard');

  const [selectedMonthKey, setSelectedMonthKey] = useState<string>(getCurrentMonthKey);
  const [quickAddMonthKey, setQuickAddMonthKey] = useState<string>(getCurrentMonthKey);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [reviewYear, setReviewYear] = useState<number | null>(null);
  const [editTarget, setEditTarget] = useState<QuickAddEditTarget | null>(null);

  // Scorciatoia "Nuova spesa" dell'icona dell'app
  useEffect(() => {
    if (!new URLSearchParams(window.location.search).has('nuova-spesa')) return;
    window.history.replaceState(null, '', window.location.pathname);
    setQuickAddOpen(true);
  }, []);

  const handleNavigateTab = (tab: AppTab, monthKey?: string) => {
    if (monthKey) {
      setSelectedMonthKey(monthKey);
    }
    setReviewYear(null);
    setActiveTab(tab);
    window.scrollTo(0, 0);
  };

  const handleOpenYearReview = (year: number) => {
    setReviewYear(year);
    setActiveTab('analysis');
  };

  const handleOpenQuickAdd = () => {
    // Calcolato all'apertura: la PWA può restare aperta a cavallo di due mesi.
    setQuickAddMonthKey(activeTab === 'month' ? selectedMonthKey : getCurrentMonthKey());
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
      {activeTab === 'dashboard' && (
        <DashboardView
          onNavigateTab={handleNavigateTab}
          onEditExpense={handleEditExpense}
          onOpenYearReview={handleOpenYearReview}
        />
      )}
      {activeTab === 'month' && (
        <MonthView
          selectedMonthKey={selectedMonthKey}
          onSelectMonthKey={setSelectedMonthKey}
          onEditExpense={handleEditExpense}
          onOpenQuickAdd={handleOpenQuickAdd}
        />
      )}
      {activeTab === 'analysis' && (
        <AnalysisView reviewYear={reviewYear} onEditExpense={handleEditExpense} />
      )}
      {activeTab === 'recurring' && <RecurringDebtsView />}
      {activeTab === 'settings' && <SettingsView />}

      <QuickAddModal
        open={quickAddOpen}
        onClose={() => {
          setQuickAddOpen(false);
          setEditTarget(null);
        }}
        defaultMonthKey={quickAddMonthKey}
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
