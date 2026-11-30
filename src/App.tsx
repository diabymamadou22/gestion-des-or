import {
  Calculator,
  Coins,
  FileDown,
  History,
  Lock,
  Plus,
  Scale,
  Settings,
  ShoppingBag,
  Users,
  Wallet,
} from 'lucide-react';
import { CompanyLogo } from './components/CompanyLogo';
import { NewTransactionModal } from './components/NewTransactionModal';
import { PinLockOverlay } from './components/PinLockOverlay';
import { PrintReceiptSheet } from './components/PrintReceiptSheet';
import { PWAInstallButton } from './components/PWAInstallButton';
import { BuyView } from './features/buy/BuyView';
import { CalculatorView } from './features/calculator/CalculatorView';
import { ClientsView } from './features/clients/ClientsView';
import { FinanceView } from './features/finance/FinanceView';
import { HistoryView } from './features/history/HistoryView';
import { RatesView } from './features/rates/RatesView';
import { SettingsView } from './features/settings/SettingsView';
import { StockView } from './features/stock/StockView';
import { useNetworkSync } from './hooks/useNetworkSync';
import { useAppStore } from './store/useAppStore';
import type { NavTab } from './types/domain';
import { computeBilanMetrics } from './utils/financeMath';
import { t } from './utils/i18n';
import { generateFinancialReportPdf } from './utils/pdfExport';

const NAV_ITEMS: { id: NavTab; labelKey: string; shortKey?: string; icon: typeof Calculator }[] = [
  { id: 'calculator', labelKey: 'navCalculator', icon: Calculator },
  { id: 'purchases', labelKey: 'navPurchases', icon: ShoppingBag },
  { id: 'history', labelKey: 'navHistory', shortKey: 'navHistoryShort', icon: History },
  { id: 'stock', labelKey: 'navStock', shortKey: 'navStockShort', icon: Scale },
  { id: 'cash', labelKey: 'navCash', icon: Wallet },
  { id: 'rates', labelKey: 'navRates', icon: Coins },
  { id: 'clients', labelKey: 'navClients', icon: Users },
  { id: 'settings', labelKey: 'navSettings', icon: Settings },
];

const MOBILE_NAV_ITEMS = NAV_ITEMS.filter((item) => item.id !== 'rates');

export default function App() {
  useNetworkSync();

  const activeTab = useAppStore((s) => s.activeTab);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const lang = useAppStore((s) => s.profile.preferredLang);
  const pinEnabled = useAppStore((s) => s.profile.pinEnabled);
  const lockApp = useAppStore((s) => s.lockApp);
  const shopName = useAppStore((s) => s.shop.name);
  const logoDataUrl = useAppStore((s) => s.shop.logoDataUrl);
  const setNewTransactionModalOpen = useAppStore((s) => s.setNewTransactionModalOpen);

  const handleQuickDownloadBilan = () => {
    const state = useAppStore.getState();
    const bilan = computeBilanMetrics({
      transactions: state.transactions,
      expenses: state.expenses,
      cashAdjustments: state.cashAdjustments,
      clients: state.clients,
      stockMovements: state.stockMovements,
      buyPrice24kXof: state.shop.buyPrice24kXof,
      period: 'month',
    });
    generateFinancialReportPdf(
      state.shop,
      bilan.summary.periodTx,
      bilan.summary.periodExp,
      'Mois',
      {
        period: 'month',
        operatorName: state.profile.displayName,
        bilan,
      }
    );
  };

  return (
    <>
      <div
        id="app-shell"
        className="min-h-dvh bg-slate-50 dark:bg-slate-950 text-slate-950 dark:text-slate-100 flex flex-col lg:flex-row print:hidden"
      >
        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex lg:w-48 lg:flex-col lg:fixed lg:inset-y-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 no-print">
          <div className="px-2.5 h-10 flex items-center gap-2 border-b border-slate-200 dark:border-slate-800">
            <CompanyLogo name={shopName} logoDataUrl={logoDataUrl} size="sm" />
            <button
              type="button"
              onClick={() => setActiveTab('calculator')}
              className="text-sm font-bold tracking-tight text-slate-950 dark:text-white truncate text-left"
            >
              {t(lang, 'appName')}
            </button>
          </div>

          <nav className="flex-1 px-1.5 py-1.5 space-y-0.5 overflow-y-auto">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full min-h-[34px] px-2.5 rounded-lg flex items-center gap-2 text-xs sm:text-sm font-bold transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-slate-950 text-white dark:bg-amber-500 dark:text-slate-950'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{t(lang, item.labelKey)}</span>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Main Column */}
        <div className="flex-1 lg:pl-48 flex flex-col min-h-dvh pb-[calc(3rem+env(safe-area-inset-bottom))] lg:pb-2.5">
          {/* Clean Minimal Top Bar with iPhone Safe Area */}
          <header className="sticky top-0 z-30 pt-safe bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 no-print">
            <div className="h-10 max-w-7xl mx-auto px-2 sm:px-3 flex items-center justify-between gap-1.5">
              <div className="min-w-0 flex items-center gap-1.5">
                <span className="lg:hidden shrink-0">
                  <CompanyLogo name={shopName} logoDataUrl={logoDataUrl} size="sm" />
                </span>
                <span className="lg:hidden text-sm font-bold tracking-tight text-slate-950 dark:text-white truncate">
                  {t(lang, 'appName')}
                </span>
                <h1 className="hidden lg:block text-sm sm:text-base font-bold text-slate-950 dark:text-white whitespace-nowrap">
                  {t(lang, NAV_ITEMS.find((n) => n.id === activeTab)?.labelKey || 'navCalculator')}
                </h1>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <PWAInstallButton compact />

                <button
                  type="button"
                  onClick={() => setActiveTab('rates')}
                  title={t(lang, 'navRates')}
                  aria-label={t(lang, 'navRates')}
                  className={`lg:hidden min-h-[32px] min-w-[32px] px-2 flex items-center justify-center gap-1 rounded-lg border text-xs font-bold active:scale-95 transition-transform ${
                    activeTab === 'rates'
                      ? 'border-amber-600 bg-amber-50 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <Coins className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{t(lang, 'navRates')}</span>
                </button>

                {pinEnabled && (
                  <button
                    type="button"
                    onClick={lockApp}
                    title={t(lang, 'lockApp')}
                    aria-label={t(lang, 'lockApp')}
                    className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 active:scale-95 transition-transform"
                  >
                    <Lock className="w-3.5 h-3.5" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleQuickDownloadBilan}
                  title="Télécharger le bilan financier actuel (PDF A4)"
                  aria-label="Télécharger le bilan financier actuel (PDF A4)"
                  className="hidden sm:flex min-h-[32px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 text-xs font-bold items-center gap-1 whitespace-nowrap shrink-0 active:scale-95 transition-transform"
                >
                  <FileDown className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                  <span>Bilan PDF</span>
                </button>

                <button
                  type="button"
                  onClick={() => setNewTransactionModalOpen(true, 'sell')}
                  className="min-h-[32px] px-2.5 rounded-lg bg-amber-700 hover:bg-amber-800 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-slate-950 text-xs font-bold flex items-center gap-1 whitespace-nowrap shrink-0 active:scale-95 transition-transform"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{t(lang, 'newSale')}</span>
                </button>
              </div>
            </div>
          </header>

          {/* Workspace Viewport */}
          <main className="flex-1 w-full max-w-7xl mx-auto px-1.5 sm:px-2.5 py-1.5 sm:py-2">
            {activeTab === 'calculator' && <CalculatorView />}
            {activeTab === 'purchases' && <BuyView />}
            {activeTab === 'history' && <HistoryView />}
            {activeTab === 'stock' && <StockView />}
            {activeTab === 'cash' && <FinanceView />}
            {activeTab === 'rates' && <RatesView />}
            {activeTab === 'clients' && <ClientsView />}
            {activeTab === 'settings' && <SettingsView />}
          </main>
        </div>

        {/* Mobile & iPhone Bottom Tab Bar with Safe Area */}
        <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 pb-safe bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 no-print">
          <div className="h-[48px] grid grid-cols-7 items-center">
            {MOBILE_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`h-full px-0.5 flex flex-col items-center justify-center gap-0.5 active:scale-95 transition-transform ${
                    active
                      ? 'text-amber-700 dark:text-amber-400 font-bold'
                      : 'text-slate-600 dark:text-slate-400 font-medium'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span className="text-[10px] leading-tight tracking-tight truncate max-w-[68px]">
                    {t(lang, item.shortKey || item.labelKey)}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>

        <NewTransactionModal />
        <PinLockOverlay />
      </div>
      <PrintReceiptSheet />
    </>
  );
}
