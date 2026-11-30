import { useEffect } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from '../services/firebaseClient';
import { useAppStore } from '../store/useAppStore';

/**
 * Suit la connectivité réseau et l'état d'authentification Firebase
 * pour déclencher automatiquement la synchronisation offline-first lorsqu'un compte est connecté.
 */
export function useNetworkSync(): void {
  const setOnlineStatus = useAppStore((s) => s.setOnlineStatus);
  const setAuthUser = useAppStore((s) => s.setAuthUser);
  const runSync = useAppStore((s) => s.runSync);

  useEffect(() => {
    setOnlineStatus(typeof navigator !== 'undefined' ? navigator.onLine : true);

    const handleOnline = () => {
      setOnlineStatus(true);
      if (auth.currentUser) {
        void runSync();
      }
    };
    const handleOffline = () => setOnlineStatus(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      if (user) {
        setAuthUser(user.uid, user.displayName ?? undefined, user.email ?? undefined);
        if (navigator.onLine) {
          void runSync();
        }
      } else {
        setAuthUser(null);
      }
    });

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      unsubscribeAuth();
    };
  }, [setOnlineStatus, setAuthUser, runSync]);
}
