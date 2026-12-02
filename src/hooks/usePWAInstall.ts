import { useEffect, useState } from 'react';
import { detectPlatformInfo, type DevicePlatform } from '../utils/pwaHelpers';

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
  prompt(): Promise<void>;
}

function readRuntimePlatformInfo() {
  if (typeof window === 'undefined') {
    return detectPlatformInfo({ userAgent: '' });
  }
  return detectPlatformInfo({
    userAgent: window.navigator.userAgent,
    navigatorPlatform: window.navigator.platform,
    maxTouchPoints: window.navigator.maxTouchPoints,
    matchMediaStandalone: window.matchMedia('(display-mode: standalone)').matches,
    navigatorStandalone:
      (window.navigator as unknown as { standalone?: boolean }).standalone === true,
    referrer: document.referrer,
  });
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [platformInfo, setPlatformInfo] = useState(readRuntimePlatformInfo);
  const [appJustInstalled, setAppJustInstalled] = useState(false);

  useEffect(() => {
    const syncPlatform = () => {
      setPlatformInfo(readRuntimePlatformInfo());
    };
    syncPlatform();

    const mediaQuery = window.matchMedia('(display-mode: standalone)');
    const handleDisplayChange = () => syncPlatform();

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setAppJustInstalled(true);
      setDeferredPrompt(null);
      syncPlatform();
    };

    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', handleDisplayChange);
    }
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleAppInstalled);
    return () => {
      if (typeof mediaQuery.removeEventListener === 'function') {
        mediaQuery.removeEventListener('change', handleDisplayChange);
      }
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const promptInstall = async (): Promise<'accepted' | 'dismissed' | 'guide'> => {
    if (!deferredPrompt) {
      return 'guide';
    }
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setDeferredPrompt(null);
      setAppJustInstalled(true);
    }
    return outcome;
  };

  const isInstalled = appJustInstalled || platformInfo.isStandalone;
  const platform: DevicePlatform = platformInfo.platform;

  return {
    canInstallNatively: Boolean(deferredPrompt),
    isInstalled,
    isIOS: platformInfo.isIOS,
    isAndroid: platformInfo.isAndroid,
    isIosNonSafari: platformInfo.isIosNonSafari,
    platform,
    promptInstall,
  };
}
