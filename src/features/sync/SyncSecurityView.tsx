import React, { useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Cloud,
  CloudOff,
  Database,
  Download,
  HardDrive,
  LogIn,
  LogOut,
  RefreshCw,
  Shield,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  auth,
  isFirebaseConfigured,
  signInWithGooglePopup,
  signOutFirebase,
} from '../../services/firebaseClient';
import { useAppStore } from '../../store/useAppStore';
import { t } from '../../utils/i18n';
import { hasPermission } from '../../utils/roles';

export function SyncSecurityView() {
  const transactionsCount = useAppStore((s) => s.transactions.length);
  const clientsCount = useAppStore((s) => s.clients.length);
  const expensesCount = useAppStore((s) => s.expenses.length);
  const shop = useAppStore((s) => s.shop);
  const profile = useAppStore((s) => s.profile);
  const lang = profile.preferredLang;
  const canManageSync = hasPermission(profile.role, 'canManageSyncAndBackup');
  const auditLogs = useAppStore((s) => s.auditLogs);
  const syncQueue = useAppStore((s) => s.syncQueue);
  const isOnline = useAppStore((s) => s.isOnline);
  const isSyncing = useAppStore((s) => s.isSyncing);
  const lastSyncedAt = useAppStore((s) => s.lastSyncedAt);
  const lastSyncError = useAppStore((s) => s.lastSyncError);
  const conflictsResolvedCount = useAppStore((s) => s.conflictsResolvedCount);
  const storageQuotaWarning = useAppStore((s) => s.storageQuotaWarning);
  const exportBackup = useAppStore((s) => s.exportBackup);
  const restoreBackup = useAppStore((s) => s.restoreBackup);
  const clearAllAddedData = useAppStore((s) => s.clearAllAddedData);
  const loadMaliDemoData = useAppStore((s) => s.loadMaliDemoData);
  const runSync = useAppStore((s) => s.runSync);
  const cloudUid = useAppStore((s) => s.cloudUid);
  const cloudEmail = useAppStore((s) => s.cloudEmail);

  const [showAudit, setShowAudit] = useState(false);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [connectingCloud, setConnectingCloud] = useState(false);

  const isCloudConnected = Boolean(cloudUid || auth.currentUser);
  const cloudAccountLabel =
    cloudEmail || auth.currentUser?.email || cloudUid || auth.currentUser?.uid || '';
  const firebaseReady = isFirebaseConfigured();

  const daysSinceBackup = shop.lastBackupExportAt
    ? Math.floor((Date.now() - new Date(shop.lastBackupExportAt).getTime()) / 86400000)
    : null;
  const needsBackupReminder =
    transactionsCount > 0 && (daysSinceBackup === null || daysSinceBackup >= 7);

  const handleDownloadBackup = () => {
    const json = exportBackup();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SanuGold_Sauvegarde_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setNotice('Sauvegarde téléchargée sur votre appareil.');
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      restoreBackup(text);
      setNotice('Sauvegarde locale restaurée avec succès.');
    } catch {
      setNotice('Fichier JSON invalide.');
    }
  };

  const handleConnectGoogle = async () => {
    setCloudError(null);
    setConnectingCloud(true);
    try {
      await signInWithGooglePopup();
      setNotice('Compte Google connecté pour la synchronisation multi-appareils.');
    } catch (err) {
      setCloudError(
        err instanceof Error ? err.message : 'Impossible de se connecter à Google.'
      );
    } finally {
      setConnectingCloud(false);
    }
  };

  const handleDisconnectGoogle = async () => {
    setCloudError(null);
    try {
      await signOutFirebase();
      setNotice('Déconnecté du cloud. Le mode local reste actif.');
    } catch (err) {
      setCloudError(
        err instanceof Error ? err.message : 'Erreur lors de la déconnexion.'
      );
    }
  };

  return (
    <div className="space-y-1.5">
      {storageQuotaWarning && (
        <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
          <p className="text-xs font-semibold text-amber-950 dark:text-amber-200 leading-tight">
            Espace navigateur saturé pour le cache rapide : vos photos restent conservées
            localement dans IndexedDB. Pensez à exporter une sauvegarde JSON régulièrement.
          </p>
        </div>
      )}

      {needsBackupReminder && (
        <div className="p-2 sm:p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-start gap-2 min-w-0 flex-1">
            <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-xs font-bold text-amber-950 dark:text-amber-200 leading-tight">
                {t(lang, 'backupReminderTitle')}
              </p>
              <p className="text-[11px] text-amber-800 dark:text-amber-300 mt-0.5 leading-tight">
                {t(lang, 'backupReminderBody')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleDownloadBackup}
            className="min-h-[34px] px-2.5 rounded-lg bg-amber-700 dark:bg-amber-500 text-white dark:text-slate-950 text-xs font-bold flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            {t(lang, 'backupJson')}
          </button>
        </div>
      )}

      {/* Cloud Sync (Optional Firebase Multi-Device Sync) */}
      <div className="p-2 sm:p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-start gap-2 min-w-0 flex-1">
            <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0">
              {isCloudConnected ? (
                <Cloud className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              ) : (
                <CloudOff className="w-4 h-4 text-slate-500" />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-slate-950 dark:text-white leading-tight">
                Synchronisation Cloud Multi-Appareils
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-tight">
                {isCloudConnected
                  ? `Connecté : ${cloudAccountLabel}`
                  : 'Mode local actif (aucune connexion requise). Connectez un compte Google pour sauvegarder et synchroniser plusieurs appareils.'}
              </p>
              <p className="text-[11px] font-mono text-slate-600 dark:text-slate-300 mt-1">
                Réseau : {isOnline ? 'En ligne' : 'Hors ligne'} · File en attente :{' '}
                {syncQueue.length}
                {lastSyncedAt
                  ? ` · Dernière sync : ${new Date(lastSyncedAt).toLocaleString('fr-FR')}`
                  : ''}
                {conflictsResolvedCount > 0
                  ? ` · Conflits résolus : ${conflictsResolvedCount}`
                  : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            {isCloudConnected ? (
              <>
                <button
                  type="button"
                  disabled={!isOnline || isSyncing}
                  onClick={() => runSync()}
                  className="min-h-[34px] px-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                  {isSyncing ? 'Synchronisation...' : 'Synchroniser maintenant'}
                </button>
                <button
                  type="button"
                  onClick={handleDisconnectGoogle}
                  className="min-h-[34px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold flex items-center gap-1 whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Déconnexion
                </button>
              </>
            ) : (
              firebaseReady && (
                <button
                  type="button"
                  disabled={!isOnline || connectingCloud}
                  onClick={handleConnectGoogle}
                  className="min-h-[34px] px-3 rounded-lg bg-slate-950 dark:bg-amber-500 text-white dark:text-slate-950 text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  {connectingCloud ? 'Connexion...' : 'Connecter Google (Sync)'}
                </button>
              )
            )}
          </div>
        </div>

        {(cloudError || lastSyncError) && (
          <div className="p-2 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs font-semibold text-red-700 dark:text-red-300">
            {cloudError || lastSyncError}
          </div>
        )}
      </div>

      {/* Local Storage & Backup Card */}
      <div className="p-2 sm:p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
        <div className="flex items-start gap-2">
          <div className="w-8 h-8 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 flex items-center justify-center shrink-0">
            <HardDrive className="w-4 h-4 text-amber-700 dark:text-amber-400" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-bold text-slate-950 dark:text-white leading-tight">
              Stockage Local Haute Capacité (IndexedDB)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-tight">
              Vos opérations, photos et fiches clients sont conservées localement sur cet
              appareil pour fonctionner même sans connexion internet.
            </p>
            <p className="text-xs font-mono text-slate-600 dark:text-slate-300 mt-1">
              {transactionsCount} opérations · {clientsCount} clients · {expensesCount} dépenses
              {shop.lastBackupExportAt
                ? ` · Dernier export : ${new Date(shop.lastBackupExportAt).toLocaleDateString('fr-FR')}`
                : ''}
            </p>
          </div>
        </div>

        {notice && (
          <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold text-emerald-800 dark:text-emerald-200">
            {notice}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={handleDownloadBackup}
            className="min-h-[34px] px-3 rounded-lg bg-slate-950 dark:bg-amber-500 text-white dark:text-slate-950 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Exporter sauvegarde (JSON)
          </button>

          {canManageSync && (
            <label className="min-h-[34px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap hover:bg-slate-50 dark:hover:bg-slate-800">
              <Upload className="w-3.5 h-3.5" />
              Importer sauvegarde
              <input type="file" accept="application/json" onChange={handleRestoreFile} className="hidden" />
            </label>
          )}

          {canManageSync && (
            <button
              type="button"
              onClick={() => {
                loadMaliDemoData();
                setNotice('Jeu de démonstration Mali chargé.');
              }}
              className="min-h-[34px] px-3 rounded-lg border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-300 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap hover:bg-amber-50 dark:hover:bg-amber-950/30"
            >
              <Database className="w-3.5 h-3.5" />
              Charger données de démo
            </button>
          )}

          {canManageSync &&
            (confirmClearAll ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(false)}
                  className="min-h-[34px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold whitespace-nowrap"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  onClick={() => {
                    clearAllAddedData();
                    setConfirmClearAll(false);
                    setNotice('Toutes les données ajoutées ont été supprimées.');
                  }}
                  className="min-h-[34px] px-3 rounded-lg bg-red-700 text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Confirmer tout effacer
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClearAll(true)}
                className="min-h-[34px] px-3 rounded-lg border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap hover:bg-red-50 dark:hover:bg-red-950/30"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Vider toutes les données
              </button>
            ))}
        </div>
      </div>

      {/* Audit Log Toggle */}
      <div>
        <button
          type="button"
          onClick={() => setShowAudit(!showAudit)}
          className="min-h-[34px] px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-semibold flex items-center gap-1.5 text-slate-700 dark:text-slate-200 whitespace-nowrap"
        >
          <Shield className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
          <span>Journal d&apos;audit local ({auditLogs.length})</span>
          {showAudit ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>

      {showAudit && (
        <div className="p-2 sm:p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5">
          <h3 className="text-xs font-bold text-slate-950 dark:text-white">
            Historique des actions locales
          </h3>
          {auditLogs.length === 0 ? (
            <p className="text-xs text-slate-500 py-1.5">Aucune action enregistrée.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-72 overflow-y-auto">
              {auditLogs.slice(0, 40).map((log) => (
                <div
                  key={log.id}
                  className="py-1.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-mono font-bold text-slate-900 dark:text-white">
                      {log.action}
                    </span>
                    <span className="text-slate-500"> · {log.actorName}</span>
                    <p className="text-slate-600 dark:text-slate-400 leading-tight">{log.details}</p>
                  </div>
                  <span className="font-mono text-slate-500 shrink-0 tabular-nums text-[11px]">
                    {new Date(log.timestamp).toLocaleString('fr-FR')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
