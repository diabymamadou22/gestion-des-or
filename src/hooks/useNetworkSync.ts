import { useEffect } from 'react';
import { useAppStore } from '../store/useAppStore';

/**
 * Mode 100% local : suit simplement la connectivité navigateur pour les options en ligne
 * (ex: actualisation manuelle du cours mondial ou partage WhatsApp), sans synchronisation cloud automatique.
 */
export function useNetworkSync(): void {
  const setOnlineStatus = useAppStore((s) => s.setOnlineStatus);

  useEffect(() => {
    setOnlineStatus(typeof navigator !== 'undefined' ? navigator.onLine : true);

    const handleOnline = () => setOnlineStatus(true);
    const handleOffline = () => setOnlineStatus(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [setOnlineStatus]);
}
