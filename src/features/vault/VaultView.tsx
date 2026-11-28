import { useState } from 'react';
import { Coins, Scale, Wallet } from 'lucide-react';
import { FinanceView } from '../finance/FinanceView';
import { RatesView } from '../rates/RatesView';
import { StockView } from '../stock/StockView';

export function VaultView() {
  const [subTab, setSubTab] = useState<'stock' | 'finance' | 'rates'>('stock');

  return (
    <div className="space-y-3 sm:space-y-4">
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-xl w-full sm:w-fit overflow-x-auto no-scrollbar">
        <button
          type="button"
          onClick={() => setSubTab('stock')}
          className={`flex-1 sm:flex-initial justify-center min-h-[38px] px-3 rounded-lg text-xs sm:text-sm font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
            subTab === 'stock'
              ? 'bg-white dark:bg-slate-950 text-slate-950 dark:text-white'
              : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          <Scale className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          <span>Stock d&apos;or</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('finance')}
          className={`flex-1 sm:flex-initial justify-center min-h-[38px] px-3 rounded-lg text-xs sm:text-sm font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
            subTab === 'finance'
              ? 'bg-white dark:bg-slate-950 text-slate-950 dark:text-white'
              : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          <Wallet className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          <span>Caisse</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('rates')}
          className={`flex-1 sm:flex-initial justify-center min-h-[38px] px-3 rounded-lg text-xs sm:text-sm font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
            subTab === 'rates'
              ? 'bg-white dark:bg-slate-950 text-slate-950 dark:text-white'
              : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          <Coins className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          <span>Prix 24K</span>
        </button>
      </div>

      {subTab === 'stock' && <StockView />}
      {subTab === 'finance' && <FinanceView />}
      {subTab === 'rates' && <RatesView />}
    </div>
  );
}
