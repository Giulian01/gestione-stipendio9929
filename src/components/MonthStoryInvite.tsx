import React, { useMemo, useState } from 'react';
import { useFinance } from '../context/FinanceContext';
import { toLocalIsoDate } from '../utils/financeEngine';
import { isFirstUse, markSeen } from '../utils/firstUse';
import { MONTH_NAMES_IT } from '../utils/formatters';
import { buildMonthStory } from '../utils/monthStory';
import { addMonths } from '../utils/recurrence';
import { MonthStoryDialog } from './MonthStoryDialog';

const LAST_DAY = 7;

/** Nella prima settimana del mese invita a riguardare quello finito; una volta visto sparisce. */
export const MonthStoryInvite: React.FC = () => {
  const { state, timeline } = useFinance();
  const today = toLocalIsoDate(new Date());
  const monthKey = addMonths(today.slice(0, 7), -1);
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(() => !isFirstUse(`racconto-${monthKey}`));
  const soon = Number(today.slice(8)) <= LAST_DAY;
  const story = useMemo(
    () => (soon && !seen ? buildMonthStory(state, timeline, monthKey, today) : null),
    [soon, seen, state, timeline, monthKey, today],
  );
  if (!story) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mb-4 flex w-full items-center justify-between gap-4 rounded-[1.25rem] bg-[#ffd43b] px-5 py-4 text-left text-[#141515]"
      >
        <span className="ttl">{MONTH_NAMES_IT[Number(monthKey.slice(5)) - 1]} è finito</span>
        <span className="shrink-0 font-semibold underline underline-offset-4">
          Guarda com&apos;è andato
        </span>
      </button>
      {open && (
        <MonthStoryDialog
          story={story}
          onClose={() => {
            markSeen(`racconto-${monthKey}`);
            setOpen(false);
            setSeen(true);
          }}
        />
      )}
    </>
  );
};
