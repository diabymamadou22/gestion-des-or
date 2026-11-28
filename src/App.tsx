import {
  BookOpen,
  Calculator,
  HardDrive,
  Lock,
  Plus,
  Scale,
  Settings,
  Users,
} from 'lucide-react';
import { CompanyLogo } from './components/CompanyLogo';
import { NewTransactionModal } from './components/NewTransactionModal';
import { PinLockOverlay } from './components/PinLockOverlay';
import { PrintReceiptSheet } from './components/PrintReceiptSheet';
import { CalculatorView } from './features/calculator/CalculatorView';
import { ClientsView } from './features/clients/ClientsView';
import { SettingsView } from './features/settings/SettingsView';
import { TransactionsView } from './features/transactions/TransactionsView';
import { VaultView } from './features/vault/VaultView';
import { useNetworkSync } from './hooks/useNetworkSync';
import { useAppStore } from './store/useAppStore';
import type { NavTab } from './types/domain';
import { t } from './utils/i18n';

const NAV_ITEMS: { id: NavTab; labelKey: string; icon: typeof Calculator }[] = [
  { id: 'calculator', labelKey: 'navCalculator', icon: Calculator },
  { id: 'ledger', labelKey: 'navLedger', icon: BookOpen },
  { id: 'vault', labelKey: 'navVault', icon: Scale },
  { id: 'clients', labelKey: 'navClients', icon: Users },
  { id: 'settings', labelKey: 'navSettings', icon: Settings },
];

export default function App() {
  useNetworkSync();

  const activeTab = useAppStore((s) => s.activeTab);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const lang = useAppStore((s) => s.profile.preferredLang);
  const role = useAppStore((s) => s.profile.role);
  const pinEnabled = useAppStore((s) => s.profile.pinEnabled);
  const lockApp = useAppStore((s) => s.lockApp);
  const shopName = useAppStore((s) => s.shop.name);
  const logoDataUrl = useAppStore((s) => s.shop.logoDataUrl);
  const setNewTransactionModalOpen = useAppStore((s) => s.setNewTransactionModalOpen);

  return (
    <>
      <div
        id="app-shell"
        className="min-h-dvh bg-slate-50 dark:bg-slate-950 text-slate-950 dark:text-slate-100 flex flex-col lg:flex-row print:hidden"
      >
        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex lg:w-60 lg:flex-col lg:fixed lg:inset-y-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 no-print">
          <div className="px-4 h-14 flex items-center gap-2.5 border-b border-slate-200 dark:border-slate-800">
            <CompanyLogo name={shopName} logoDataUrl={logoDataUrl} size="sm" />
            <button
              type="button"
              onClick={() => setActiveTab('calculator')}
              className="text-base font-bold tracking-tight text-slate-950 dark:text-white truncate text-left"
            >
              {t(lang, 'appName')}
            </button>
          </div>

          <nav className="flex-1 px-3 py-3 space-y-1 overflow-y-auto">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full min-h-[44px] px-3.5 rounded-xl flex items-center gap-2.5 text-sm font-bold transition-colors whitespace-nowrap ${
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

          <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 space-y-0.5 text-xs">
            <div className="flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-300">
              <HardDrive className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 shrink-0" />
              <span>Stockage local</span>
            </div>
            <p className="text-slate-500 truncate">
              {shopName} · {role === 'admin' ? t(lang, 'roleAdmin') : t(lang, 'roleEmployee')}
            </p>
          </div>
        </aside>

        {/* Main Column */}
        <div className="flex-1 lg:pl-60 flex flex-col min-h-dvh pb-[calc(3.75rem+env(safe-area-inset-bottom))] lg:pb-6">
          {/* Clean Minimal Top Bar with iPhone Safe Area */}
          <header className="sticky top-0 z-30 pt-safe bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 no-print">
            <div className="h-12 sm:h-14 max-w-7xl mx-auto px-3 sm:px-5 lg:px-6 flex items-center justify-between gap-2.5">
              <div className="min-w-0 flex items-center gap-2">
                <span className="lg:hidden shrink-0">
                  <CompanyLogo name={shopName} logoDataUrl={logoDataUrl} size="sm" />
                </span>
                <span className="lg:hidden text-sm font-bold tracking-tight text-slate-950 dark:text-white truncate">
                  {t(lang, 'appName')}
                </span>
                <h1 className="hidden lg:block text-base font-bold text-slate-950 dark:text-white whitespace-nowrap">
                  {t(lang, NAV_ITEMS.find((n) => n.id === activeTab)?.labelKey || 'navCalculator')}
                </h1>
              </div>

              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                {pinEnabled && (
                  <button
                    type="button"
                    onClick={lockApp}
                    title={t(lang, 'lockApp')}
                    aria-label={t(lang, 'lockApp')}
                    className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 active:scale-95 transition-transform"
                  >
                    <Lock className="w-4 h-4" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setNewTransactionModalOpen(true)}
                  className="min-h-[38px] px-3 sm:px-3.5 rounded-xl bg-amber-700 hover:bg-amber-800 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-slate-950 text-xs sm:text-sm font-bold flex items-center gap-1 whitespace-nowrap shrink-0 active:scale-95 transition-transform"
                >
                  <Plus className="w-4 h-4" />
                  <span>{t(lang, 'newTransaction')}</span>
                </button>
              </div>
            </div>
          </header>

          {/* Workspace Viewport */}
          <main className="flex-1 w-full max-w-7xl mx-auto px-2.5 sm:px-5 lg:px-6 py-2.5 sm:py-4">
            {activeTab === 'calculator' && <CalculatorView />}
            {activeTab === 'ledger' && <TransactionsView />}
            {activeTab === 'vault' && <VaultView />}
            {activeTab === 'clients' && <ClientsView />}
            {activeTab === 'settings' && <SettingsView />}
          </main>
        </div>

        {/* Mobile & iPhone Bottom Tab Bar with Safe Area */}
        <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 pb-safe bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 no-print">
          <div className="h-14 grid grid-cols-5 items-center">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`h-full flex flex-col items-center justify-center gap-0.5 active:scale-95 transition-transform ${
                    active
                      ? 'text-amber-700 dark:text-amber-400 font-bold'
                      : 'text-slate-600 dark:text-slate-400 font-medium'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  <span className="text-[10px] leading-tight tracking-tight truncate max-w-[68px]">
                    {t(lang, item.labelKey)}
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
