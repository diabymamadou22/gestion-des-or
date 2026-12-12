import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Calculator,
  ChevronRight,
  History,
  LayoutDashboard,
  Lock,
  Menu,
  Scale,
  Settings,
  UserCheck,
  Users,
  Wallet,
  WifiOff,
  X,
} from 'lucide-react';
import { CompanyLogo } from './components/CompanyLogo';
import { ErrorBoundary } from './components/ErrorBoundary';
import { NewTransactionModal } from './components/NewTransactionModal';
import { PinLockOverlay } from './components/PinLockOverlay';
import { PrintReceiptSheet } from './components/PrintReceiptSheet';
import { RoleSwitcherModal } from './components/RoleSwitcherModal';
import { CalculatorView } from './features/calculator/CalculatorView';
import { ClientsView } from './features/clients/ClientsView';
import { DashboardView } from './features/dashboard/DashboardView';
import { FinanceView } from './features/finance/FinanceView';
import { HistoryView } from './features/history/HistoryView';
import { SettingsView } from './features/settings/SettingsView';
import { StockView } from './features/stock/StockView';
import { useNetworkSync } from './hooks/useNetworkSync';
import { useAppStore } from './store/useAppStore';
import type { NavTab } from './types/domain';
import { computeAppAlerts } from './utils/alerts';
import { computeStockAlertSummary } from './utils/financeMath';
import { t } from './utils/i18n';
import {
  detectPlatformInfo,
  parseAppLaunchParams,
  shouldUseDesktopShell,
} from './utils/pwaHelpers';
import { canAccessTab, getRoleLabel } from './utils/roles';

interface NavItemDef {
  id: NavTab;
  labelKey: string;
  shortKey?: string;
  icon: typeof Calculator;
  group: 'operations' | 'management';
}

const NAV_ITEMS: NavItemDef[] = [
  { id: 'dashboard', labelKey: 'navDashboard', shortKey: 'navDashboardShort', icon: LayoutDashboard, group: 'operations' },
  { id: 'calculator', labelKey: 'navCalculator', icon: Calculator, group: 'operations' },
  { id: 'history', labelKey: 'navHistory', shortKey: 'navHistoryShort', icon: History, group: 'operations' },
  { id: 'stock', labelKey: 'navStock', shortKey: 'navStockShort', icon: Scale, group: 'operations' },
  { id: 'cash', labelKey: 'navCash', icon: Wallet, group: 'management' },
  { id: 'clients', labelKey: 'navClients', icon: Users, group: 'management' },
  { id: 'settings', labelKey: 'navSettings', icon: Settings, group: 'management' },
];

const MOBILE_PRIMARY_IDS: NavTab[] = ['dashboard', 'calculator', 'history', 'stock'];

function readDesktopShellFlag(): boolean {
  if (typeof window === 'undefined') return true;
  const info = detectPlatformInfo({
    userAgent: window.navigator.userAgent,
    navigatorPlatform: window.navigator.platform,
    maxTouchPoints: window.navigator.maxTouchPoints,
  });
  return shouldUseDesktopShell({
    viewportWidth: window.innerWidth,
    platform: info.platform,
  });
}

export default function App() {
  useNetworkSync();

  const activeTab = useAppStore((s) => s.activeTab);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const lang = useAppStore((s) => s.profile.preferredLang);
  const role = useAppStore((s) => s.profile.role);
  const displayName = useAppStore((s) => s.profile.displayName);
  const pinEnabled = useAppStore((s) => s.profile.pinEnabled);
  const autoLockMinutes = useAppStore((s) => s.profile.autoLockMinutes ?? 0);
  const isLocked = useAppStore((s) => s.isLocked);
  const lockApp = useAppStore((s) => s.lockApp);
  const shop = useAppStore((s) => s.shop);
  const shopName = shop.name;
  const logoDataUrl = shop.logoDataUrl;
  const transactions = useAppStore((s) => s.transactions);
  const stockMovements = useAppStore((s) => s.stockMovements);
  const minStockThresholds = shop.minStockThresholds;
  const supplyItems = useAppStore((s) => s.supplyItems);
  const smeltingLots = useAppStore((s) => s.smeltingLots);
  const isOnline = useAppStore((s) => s.isOnline);
  const setCalculatorLaunchMode = useAppStore((s) => s.setCalculatorLaunchMode);
  const setRoleModalOpen = useAppStore((s) => s.setRoleModalOpen);

  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [isDesktopShell, setIsDesktopShell] = useState<boolean>(readDesktopShellFlag);
  const lastActivityRef = useRef<number>(Date.now());

  useEffect(() => {
    if (!pinEnabled || autoLockMinutes <= 0 || isLocked) return;
    lastActivityRef.current = Date.now();
    const bumpActivity = () => {
      lastActivityRef.current = Date.now();
    };
    const events: Array<keyof WindowEventMap> = [
      'pointerdown',
      'keydown',
      'mousemove',
      'touchstart',
      'scroll',
    ];
    events.forEach((ev) => window.addEventListener(ev, bumpActivity, { passive: true }));
    const timer = window.setInterval(() => {
      if (Date.now() - lastActivityRef.current >= autoLockMinutes * 60_000) {
        lockApp();
      }
    }, 10_000);
    return () => {
      events.forEach((ev) => window.removeEventListener(ev, bumpActivity));
      window.clearInterval(timer);
    };
  }, [pinEnabled, autoLockMinutes, isLocked, lockApp]);

  useEffect(() => {
    const onResize = () => {
      const next = readDesktopShellFlag();
      setIsDesktopShell(next);
      if (next) setMoreMenuOpen(false);
    };
    onResize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    const launch = parseAppLaunchParams(window.location.search);
    if (!launch.initialTab && !launch.initialTransactionType) return;
    if (launch.initialTab) {
      setActiveTab(launch.initialTab);
    }
    if (launch.initialTransactionType) {
      setActiveTab('calculator');
      setCalculatorLaunchMode(launch.initialTransactionType);
    }
    window.history.replaceState({}, '', window.location.pathname);
  }, [setActiveTab, setCalculatorLaunchMode]);

  const visibleNavItems = useMemo(
    () => NAV_ITEMS.filter((item) => canAccessTab(role, item.id)),
    [role]
  );

  const operationItems = useMemo(
    () => visibleNavItems.filter((item) => item.group === 'operations'),
    [visibleNavItems]
  );

  const managementItems = useMemo(
    () => visibleNavItems.filter((item) => item.group === 'management'),
    [visibleNavItems]
  );

  const mobilePrimaryItems = useMemo(
    () => visibleNavItems.filter((item) => MOBILE_PRIMARY_IDS.includes(item.id)),
    [visibleNavItems]
  );

  const mobileSecondaryItems = useMemo(
    () => visibleNavItems.filter((item) => !MOBILE_PRIMARY_IDS.includes(item.id)),
    [visibleNavItems]
  );

  const isSecondaryTabActive = mobileSecondaryItems.some((item) => item.id === activeTab);

  const stockAlertCount = useMemo(
    () =>
      computeStockAlertSummary({
        stockMovements,
        minStockThresholds,
        supplyItems,
      }).totalAlertCount,
    [stockMovements, minStockThresholds, supplyItems]
  );

  const appAlerts = useMemo(
    () =>
      computeAppAlerts({
        transactions,
        stockMovements,
        supplyItems,
        smeltingLots,
        shop,
      }),
    [transactions, stockMovements, supplyItems, smeltingLots, shop]
  );

  const activeNavItem = NAV_ITEMS.find((n) => n.id === activeTab) || NAV_ITEMS[0];

  const renderNavButton = (item: NavItemDef) => {
    const Icon = item.icon;
    const active = activeTab === item.id;
    const showBadge = item.id === 'stock' && stockAlertCount > 0;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => setActiveTab(item.id)}
        className={`w-full min-h-[40px] px-3 rounded-xl flex items-center gap-2.5 text-sm font-semibold transition-all active:scale-[0.98] whitespace-nowrap ${
          active
            ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/20 dark:bg-amber-400 dark:text-slate-950 dark:shadow-amber-400/15 font-bold'
            : 'text-slate-600 dark:text-slate-300 hover:bg-indigo-50/70 hover:text-indigo-700 dark:hover:bg-slate-800/80 dark:hover:text-amber-300'
        }`}
      >
        <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-amber-300 dark:text-slate-950' : ''}`} />
        <span className="truncate">{t(lang, item.labelKey)}</span>
        {showBadge && (
          <span
            title={`${stockAlertCount} ${t(lang, 'stockAlertBannerDesc')}`}
            className="animate-pop-in ml-auto min-w-[20px] h-[20px] px-1.5 rounded-full bg-red-600 text-white text-[11px] font-mono tabular-nums font-bold inline-flex items-center justify-center shrink-0"
          >
            {stockAlertCount}
          </span>
        )}
      </button>
    );
  };

  return (
    <>
      <div
        id="app-shell"
        className={`min-h-dvh bg-slate-50 dark:bg-slate-950 text-slate-950 dark:text-slate-100 flex print:hidden ${
          isDesktopShell ? 'flex-row' : 'flex-col'
        }`}
      >
        {/* Desktop Sidebar */}
        {isDesktopShell && (
          <aside className="flex w-52 lg:w-56 flex-col fixed inset-y-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 no-print">
            <div className="px-3 h-14 flex items-center gap-2.5 border-b border-slate-200 dark:border-slate-800">
              <CompanyLogo name={shopName} logoDataUrl={logoDataUrl} size="sm" />
              <button
                type="button"
                onClick={() => setActiveTab('calculator')}
                className="text-base font-bold tracking-tight text-slate-950 dark:text-white truncate text-left"
              >
                {t(lang, 'appName')}
              </button>
            </div>

            <nav className="flex-1 px-2.5 py-3 space-y-4 overflow-y-auto">
              <div className="space-y-1">
                <p className="px-3 text-[11px] font-semibold text-slate-400 dark:text-slate-500">
                  {t(lang, 'operationsGroup')}
                </p>
                {operationItems.map(renderNavButton)}
              </div>

              <div className="space-y-1">
                <p className="px-3 text-[11px] font-semibold text-slate-400 dark:text-slate-500">
                  {t(lang, 'managementGroup')}
                </p>
                {managementItems.map(renderNavButton)}
              </div>
            </nav>

            {/* Desktop Sidebar Connected Role Footer */}
            <div className="p-2.5 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <button
                type="button"
                onClick={() => setRoleModalOpen(true)}
                className="w-full p-2.5 rounded-xl border border-indigo-100 dark:border-slate-800 bg-indigo-50/50 dark:bg-slate-800/60 hover:bg-indigo-50 dark:hover:bg-slate-800 text-left transition-colors"
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-xs font-bold text-indigo-700 dark:text-amber-400 truncate">
                    {getRoleLabel(role, lang, true)}
                  </span>
                  <UserCheck className="w-4 h-4 text-indigo-500 dark:text-amber-400/80 shrink-0" />
                </div>
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate mt-0.5 leading-tight">
                  {displayName}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight mt-0.5">
                  {t(lang, 'switchRoleBtn')}
                </p>
              </button>
            </div>
          </aside>
        )}

        {/* Main Column */}
        <div
          className={`flex-1 flex flex-col min-h-dvh min-w-0 ${
            isDesktopShell
              ? 'pl-52 lg:pl-56 pb-4'
              : 'pb-[calc(3.75rem+env(safe-area-inset-bottom))]'
          }`}
        >
          {/* Clean Top Bar */}
          <header className="sticky top-0 z-30 pt-safe px-safe bg-white/90 dark:bg-slate-900/90 backdrop-blur-xl border-b border-slate-200 dark:border-slate-800 no-print">
            <div className="h-12 sm:h-13 max-w-7xl mx-auto px-3 sm:px-5 flex items-center justify-between gap-2.5">
              <div className="min-w-0 flex items-center gap-2.5">
                {!isDesktopShell && (
                  <span className="shrink-0">
                    <CompanyLogo name={shopName} logoDataUrl={logoDataUrl} size="sm" />
                  </span>
                )}
                <h1 className="text-base sm:text-lg font-bold tracking-tight text-slate-950 dark:text-white truncate">
                  {t(lang, activeNavItem.labelKey)}
                </h1>
              </div>

              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 relative">
                <button
                  type="button"
                  onClick={() => setAlertsOpen((prev) => !prev)}
                  title={t(lang, 'alertsTitle')}
                  aria-label={t(lang, 'alertsTitle')}
                  className="relative min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-indigo-50 hover:text-indigo-700 hover:border-indigo-200 dark:hover:bg-slate-800 dark:hover:text-amber-400 active:scale-95 transition-all"
                >
                  <Bell className="w-4 h-4" />
                  {appAlerts.length > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-mono tabular-nums font-bold flex items-center justify-center leading-none">
                      {appAlerts.length}
                    </span>
                  )}
                </button>

                {pinEnabled && (
                  <button
                    type="button"
                    onClick={lockApp}
                    title={t(lang, 'lockApp')}
                    aria-label={t(lang, 'lockApp')}
                    className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-indigo-50 hover:text-indigo-700 hover:border-indigo-200 dark:hover:bg-slate-800 dark:hover:text-amber-400 active:scale-95 transition-all"
                  >
                    <Lock className="w-4 h-4" />
                  </button>
                )}

                {alertsOpen && (
                  <div className="animate-modal-panel origin-top-right fixed sm:absolute right-3 sm:right-0 top-14 sm:top-11 w-[calc(100vw-1.5rem)] sm:w-80 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl p-3 space-y-2 z-50">
                    <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-100 dark:border-slate-800">
                      <span className="text-xs sm:text-sm font-bold text-slate-950 dark:text-white flex items-center gap-1.5">
                        <Bell className="w-4 h-4 text-amber-700 dark:text-amber-400" />
                        <span>{t(lang, 'alertsTitle')} ({appAlerts.length})</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setAlertsOpen(false)}
                        className="p-1 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                        aria-label="Fermer alertes"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    {appAlerts.length === 0 ? (
                      <p className="text-xs text-slate-500 py-3 text-center">
                        {t(lang, 'noAlerts')}
                      </p>
                    ) : (
                      <div className="space-y-1.5 max-h-80 overflow-y-auto">
                        {appAlerts.map((alert) => {
                          const allowed = canAccessTab(role, alert.targetTab);
                          return (
                            <button
                              key={alert.id}
                              type="button"
                              onClick={() => {
                                if (allowed) setActiveTab(alert.targetTab);
                                setAlertsOpen(false);
                              }}
                              className={`w-full text-left p-2.5 rounded-xl border transition-colors ${
                                alert.severity === 'danger'
                                  ? 'bg-red-50/80 dark:bg-red-950/30 border-red-200 dark:border-red-900 text-red-900 dark:text-red-200'
                                  : alert.severity === 'warning'
                                  ? 'bg-amber-50/80 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900 text-amber-900 dark:text-amber-200'
                                  : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100'
                              }`}
                            >
                              <div className="flex items-start gap-2">
                                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                                <div className="min-w-0">
                                  <p className="text-xs font-bold leading-snug">{alert.title}</p>
                                  <p className="text-[11px] opacity-85 mt-0.5 leading-snug">
                                    {alert.detail}
                                  </p>
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </header>

          {/* Workspace Viewport */}
          <main className="flex-1 w-full max-w-7xl mx-auto px-safe px-3 sm:px-5 py-2.5 sm:py-3">
            {!isOnline && (
              <div className="mb-2.5 px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/80 text-amber-900 dark:text-amber-200 text-xs font-medium flex items-center gap-2 no-print">
                <WifiOff className="w-4 h-4 shrink-0 text-amber-700 dark:text-amber-400" />
                <span>
                  Mode hors ligne actif — Toutes vos pesées, achats, ventes et reçus restent enregistrés sur cet appareil.
                </span>
              </div>
            )}
            <div key={activeTab} className="animate-page-enter">
              <ErrorBoundary resetKey={activeTab} inline>
                {activeTab === 'dashboard' && <DashboardView />}
                {activeTab === 'calculator' && <CalculatorView />}
                {activeTab === 'history' && <HistoryView />}
                {activeTab === 'stock' && <StockView />}
                {activeTab === 'cash' && canAccessTab(role, 'cash') && <FinanceView />}
                {activeTab === 'clients' && <ClientsView />}
                {activeTab === 'settings' && <SettingsView />}
              </ErrorBoundary>
            </div>
          </main>
        </div>

        {/* Mobile Bottom Tab Bar (5 Comfortable Thumb Targets - Mobile Only) */}
        {!isDesktopShell && (
          <nav className="fixed bottom-0 left-0 right-0 z-40 pb-safe px-safe bg-white/90 dark:bg-slate-900/90 backdrop-blur-xl border-t border-slate-200 dark:border-slate-800 no-print">
            <div className="h-[56px] grid grid-cols-5 items-center">
              {mobilePrimaryItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id && !moreMenuOpen;
                const showBadge = item.id === 'stock' && stockAlertCount > 0;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      setActiveTab(item.id);
                    }}
                    className={`h-full px-1 flex flex-col items-center justify-center gap-0.5 active:scale-95 transition-all ${
                      active
                        ? 'text-indigo-600 dark:text-amber-400 font-bold'
                        : 'text-slate-500 dark:text-slate-400 font-medium'
                    }`}
                  >
                    <span className={`relative inline-flex items-center justify-center px-3 py-0.5 rounded-full transition-all duration-200 ${active ? 'bg-indigo-50 dark:bg-amber-400/15 scale-105' : ''}`}>
                      <Icon className="w-5 h-5" />
                      {showBadge && (
                        <span className="animate-pop-in absolute -top-1 right-0 min-w-[16px] h-[16px] px-1 rounded-full bg-red-600 text-white text-[10px] font-mono tabular-nums font-bold flex items-center justify-center leading-none">
                          {stockAlertCount}
                        </span>
                      )}
                    </span>
                    <span className="text-[11px] leading-tight tracking-tight truncate max-w-[72px]">
                      {t(lang, item.shortKey || item.labelKey)}
                    </span>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => setMoreMenuOpen((prev) => !prev)}
                className={`h-full px-1 flex flex-col items-center justify-center gap-0.5 active:scale-95 transition-all ${
                  moreMenuOpen || isSecondaryTabActive
                    ? 'text-indigo-600 dark:text-amber-400 font-bold'
                    : 'text-slate-500 dark:text-slate-400 font-medium'
                }`}
              >
                <span className={`inline-flex items-center justify-center px-3 py-0.5 rounded-full transition-all duration-200 ${moreMenuOpen || isSecondaryTabActive ? 'bg-indigo-50 dark:bg-amber-400/15 scale-105' : ''}`}>
                  <Menu className="w-5 h-5" />
                </span>
                <span className="text-[11px] leading-tight tracking-tight truncate max-w-[72px]">
                  {t(lang, 'navMore')}
                </span>
              </button>
            </div>
          </nav>
        )}

        {/* Mobile "Plus" Menu Sheet */}
        {!isDesktopShell && moreMenuOpen && (
          <div
            className="animate-backdrop-fade fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-end justify-center no-print"
            onClick={() => setMoreMenuOpen(false)}
          >
            <div
              className="animate-sheet-up w-full bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 rounded-t-3xl p-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-3"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto" />
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-slate-950 dark:text-white">
                    {t(lang, 'appName')}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {displayName} · {getRoleLabel(role, lang, true)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setMoreMenuOpen(false)}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                  aria-label="Fermer le menu"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="grid grid-cols-1 gap-2">
                {mobileSecondaryItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(item.id);
                        setMoreMenuOpen(false);
                      }}
                      className={`min-h-[48px] px-3.5 rounded-xl border flex items-center justify-between gap-3 text-sm font-semibold transition-colors ${
                        active
                          ? 'bg-indigo-600 text-white border-indigo-600 dark:bg-amber-400 dark:text-slate-950 dark:border-amber-400 font-bold'
                          : 'bg-slate-50/70 dark:bg-slate-800/50 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      <span className="flex items-center gap-3">
                        <Icon className="w-5 h-5 shrink-0" />
                        <span>{t(lang, item.labelKey)}</span>
                      </span>
                      <ChevronRight className="w-4 h-4 opacity-60 shrink-0" />
                    </button>
                  );
                })}
              </div>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    setRoleModalOpen(true);
                  }}
                  className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center justify-center gap-2"
                >
                  <UserCheck className="w-4 h-4 text-indigo-600 dark:text-amber-400" />
                  <span>{t(lang, 'switchRoleBtn')}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        <NewTransactionModal />
        <RoleSwitcherModal />
        <PinLockOverlay />
      </div>
      <PrintReceiptSheet />
    </>
  );
}
