import { useEffect } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { collection, doc, limit, onSnapshot, query, where } from 'firebase/firestore';
import { auth, db } from '../services/firebaseClient';
import { idbHydrationPromise, useAppStore } from '../store/useAppStore';
import type {
  CashAdjustment,
  CashExpense,
  ClientContact,
  GoldTransaction,
  ShopConfig,
  SmeltingLot,
  StockMovement,
  SupplyStockItem,
  TeamMember,
} from '../types/domain';
import { normalizeA4InvoiceDesign } from '../utils/invoiceDesigns';
import { normalizeUserRole } from '../utils/roles';

function stripServerTimestamps<T>(raw: Record<string, unknown>): T {
  const copy = { ...raw };
  delete copy.createdAt;
  delete copy.updatedAt;
  return copy as unknown as T;
}

/**
 * Suit la connectivité réseau, l'état d'authentification Firebase et les flux temps réel
 * pour synchroniser automatiquement le comptoir entre appareils.
 */
export function useNetworkSync(): void {
  const setOnlineStatus = useAppStore((s) => s.setOnlineStatus);
  const setAuthUser = useAppStore((s) => s.setAuthUser);
  const runSync = useAppStore((s) => s.runSync);
  const applyRealtimePull = useAppStore((s) => s.applyRealtimePull);
  const cloudUid = useAppStore((s) => s.cloudUid);
  const isOnline = useAppStore((s) => s.isOnline);
  const shopId = useAppStore((s) => s.shop.id);
  const shopOwnerId = useAppStore((s) => s.shop.ownerId);

  useEffect(() => {
    setOnlineStatus(typeof navigator !== 'undefined' ? navigator.onLine : true);

    const handleOnline = () => {
      setOnlineStatus(true);
      if (auth.currentUser) {
        void runSync();
      }
    };
    const handleOffline = () => setOnlineStatus(false);

    const handleVisibilityOrHide = () => {
      if (document.visibilityState === 'hidden' && navigator.onLine && auth.currentUser) {
        const queueLen = useAppStore.getState().syncQueue.length;
        if (queueLen > 0) {
          void runSync();
        }
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    document.addEventListener('visibilitychange', handleVisibilityOrHide);
    window.addEventListener('pagehide', handleVisibilityOrHide);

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
      document.removeEventListener('visibilitychange', handleVisibilityOrHide);
      window.removeEventListener('pagehide', handleVisibilityOrHide);
      unsubscribeAuth();
    };
  }, [setOnlineStatus, setAuthUser, runSync]);

  useEffect(() => {
    if (!cloudUid || !isOnline || !shopId || shopOwnerId === 'local_patron' || !auth.currentUser) {
      return;
    }

    let cancelled = false;
    const unsubscribers: Array<() => void> = [];

    void idbHydrationPromise.then(() => {
      if (cancelled || !auth.currentUser) return;

      const unsubShop = onSnapshot(
        doc(db, 'shops', shopId),
        (snap) => {
          if (snap.metadata.hasPendingWrites || !snap.exists()) return;
          const shopData = snap.data() as Record<string, unknown>;
          const parsedTeamMembers: TeamMember[] = Array.isArray(shopData.teamMembers)
            ? shopData.teamMembers
                .filter((raw): raw is Record<string, unknown> => Boolean(raw && typeof raw === 'object'))
                .map((m) => ({
                  uid: String(m.uid || ''),
                  name: String(m.name || ''),
                  ...(typeof m.phone === 'string' && m.phone ? { phone: m.phone } : {}),
                  role: normalizeUserRole(typeof m.role === 'string' ? m.role : undefined),
                  active: m.active !== false,
                  addedAt: typeof m.addedAt === 'string' ? m.addedAt : new Date().toISOString(),
                }))
                .filter((m) => m.uid && m.name)
            : [];
          const rawMinThresholds =
            shopData.minStockThresholds && typeof shopData.minStockThresholds === 'object'
              ? (shopData.minStockThresholds as Record<string, unknown>)
              : undefined;
          const minStockThresholds = rawMinThresholds
            ? {
                ...(typeof rawMinThresholds.nuggets === 'number' ? { nuggets: rawMinThresholds.nuggets } : {}),
                ...(typeof rawMinThresholds.powder === 'number' ? { powder: rawMinThresholds.powder } : {}),
                ...(typeof rawMinThresholds.ingot === 'number' ? { ingot: rawMinThresholds.ingot } : {}),
                ...(typeof rawMinThresholds.jewelry === 'number' ? { jewelry: rawMinThresholds.jewelry } : {}),
              }
            : undefined;
          const parsedShop: ShopConfig = {
            id: snap.id,
            name: String(shopData.name || 'Comptoir SanuGold'),
            address: String(shopData.address || ''),
            phone: String(shopData.phone || ''),
            logoDataUrl:
              typeof shopData.logoDataUrl === 'string' && shopData.logoDataUrl
                ? shopData.logoDataUrl
                : undefined,
            stampDataUrl:
              typeof shopData.stampDataUrl === 'string' && shopData.stampDataUrl
                ? shopData.stampDataUrl
                : undefined,
            ownerId: String(shopData.ownerId || cloudUid),
            memberUids: (shopData.memberUids as string[]) || [cloudUid],
            teamMembers: parsedTeamMembers,
            defaultCurrency: (shopData.defaultCurrency as ShopConfig['defaultCurrency']) || 'XOF',
            defaultUnit: (shopData.defaultUnit as ShopConfig['defaultUnit']) || 'g',
            printFormat: (shopData.printFormat as ShopConfig['printFormat']) || 'a4',
            a4InvoiceDesign: normalizeA4InvoiceDesign(
              typeof shopData.a4InvoiceDesign === 'string' ? shopData.a4InvoiceDesign : undefined
            ),
            lossPercent: Number(shopData.lossPercent ?? 0),
            buyPrice24kXof: Number(shopData.buyPrice24kXof ?? 0),
            sellPrice24kXof: Number(shopData.sellPrice24kXof ?? 0),
            worldGoldUsdOz: Number(shopData.worldGoldUsdOz ?? 0),
            usdToXof: Number(shopData.usdToXof ?? 608),
            eurToXof: Number(shopData.eurToXof ?? 655.957),
            marginPercent: Number(shopData.marginPercent ?? 3.5),
            alertThresholdXof: Number(shopData.alertThresholdXof ?? 0),
            creditAlertDays: Number(shopData.creditAlertDays ?? 7),
            minStockThresholds,
            nextReceiptSeq: Number(shopData.nextReceiptSeq ?? 1),
          };
          applyRealtimePull({ shop: parsedShop });
        },
        (err) => console.warn('Realtime shop listener skipped:', err.message)
      );
      unsubscribers.push(unsubShop);

      const subscribeSubCol = <T>(
        subName: string,
        mapKey:
          | 'transactions'
          | 'clients'
          | 'stockMovements'
          | 'smeltingLots'
          | 'supplyItems'
          | 'expenses'
          | 'cashAdjustments'
      ) => {
        const q = query(
          collection(db, 'shops', shopId, subName),
          where('memberUids', 'array-contains', cloudUid),
          limit(150)
        );
        const unsub = onSnapshot(
          q,
          (snap) => {
            if (snap.metadata.hasPendingWrites) return;
            const rows = snap.docs.map((d) => stripServerTimestamps<T>(d.data() as Record<string, unknown>));
            applyRealtimePull({ [mapKey]: rows });
          },
          (err) => console.warn(`Realtime ${subName} listener skipped:`, err.message)
        );
        unsubscribers.push(unsub);
      };

      subscribeSubCol<GoldTransaction>('transactions', 'transactions');
      subscribeSubCol<ClientContact>('clients', 'clients');
      subscribeSubCol<StockMovement>('stockMovements', 'stockMovements');
      subscribeSubCol<SmeltingLot>('smeltingLots', 'smeltingLots');
      subscribeSubCol<SupplyStockItem>('supplyItems', 'supplyItems');
      subscribeSubCol<CashExpense>('expenses', 'expenses');
      subscribeSubCol<CashAdjustment>('cashAdjustments', 'cashAdjustments');
    });

    return () => {
      cancelled = true;
      for (const fn of unsubscribers) fn();
    };
  }, [cloudUid, isOnline, shopId, shopOwnerId, applyRealtimePull]);
}
