import type { NavTab, ThemeMode } from '../types/domain';

export type DevicePlatform = 'ios' | 'android' | 'desktop';

export interface PlatformDetectionInput {
  userAgent: string;
  navigatorPlatform?: string;
  maxTouchPoints?: number;
  matchMediaStandalone?: boolean;
  navigatorStandalone?: boolean;
  referrer?: string;
}

export interface PlatformInfo {
  platform: DevicePlatform;
  isStandalone: boolean;
  isIOS: boolean;
  isAndroid: boolean;
  isIosNonSafari: boolean;
  isInAppBrowser: boolean;
}

const VALID_TABS: ReadonlySet<NavTab> = new Set([
  'dashboard',
  'calculator',
  'history',
  'stock',
  'cash',
  'clients',
  'settings',
]);

export function detectPlatformInfo(input: PlatformDetectionInput): PlatformInfo {
  const ua = input.userAgent || '';
  const navPlatform = input.navigatorPlatform || '';
  const touchPoints = input.maxTouchPoints ?? 0;

  const isIOS =
    /iPad|iPhone|iPod/i.test(ua) ||
    (navPlatform === 'MacIntel' && touchPoints > 1);

  const isAndroid = !isIOS && /Android/i.test(ua);
  const platform: DevicePlatform = isIOS ? 'ios' : isAndroid ? 'android' : 'desktop';

  const isTrustedWebActivity = (input.referrer || '').startsWith('android-app://');
  const isStandalone = Boolean(
    input.matchMediaStandalone || input.navigatorStandalone || isTrustedWebActivity
  );

  const isInAppBrowser =
    /(FBAN|FBAV|Instagram|WhatsApp|Line\/|MicroMessenger|Snapchat|BytedanceWebview|TikTok|Twitter)/i.test(
      ua
    );

  // On iOS, only Apple Safari allows "Sur l'écran d'accueil" cleanly (or iOS 16.4+ browsers, though Safari is safest).
  // Detect Chrome (CriOS), Firefox (FxiOS), Edge (EdgiOS), Opera (OPiOS), DuckDuckGo, or in-app webviews.
  const isThirdPartyIosBrowser = /(CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo)/i.test(ua);
  const isIosNonSafari = isIOS && (isThirdPartyIosBrowser || isInAppBrowser);

  return {
    platform,
    isStandalone,
    isIOS,
    isAndroid,
    isIosNonSafari,
    isInAppBrowser,
  };
}

export interface AppLaunchParams {
  initialTab?: NavTab;
  initialTransactionType?: 'buy' | 'sell';
}

export function parseAppLaunchParams(search: string): AppLaunchParams {
  if (!search) return {};
  const params = new URLSearchParams(search.startsWith('?') ? search : `?${search}`);
  const result: AppLaunchParams = {};

  const tab = params.get('tab') as NavTab | null;
  if (tab && VALID_TABS.has(tab)) {
    result.initialTab = tab;
  }

  const action = params.get('action');
  if (action === 'buy' || action === 'sell') {
    result.initialTransactionType = action;
  }

  return result;
}

export function getThemeColorHex(theme: ThemeMode): string {
  return theme === 'dark' ? '#0f172b' : '#ffffff';
}

export function getAppleStatusBarStyle(theme: ThemeMode): 'default' | 'black-translucent' {
  return theme === 'dark' ? 'black-translucent' : 'default';
}

export function shouldUseDesktopShell(input: {
  viewportWidth: number;
  platform: DevicePlatform;
}): boolean {
  if (input.viewportWidth >= 768) return true;
  return input.platform === 'desktop' && input.viewportWidth >= 520;
}
