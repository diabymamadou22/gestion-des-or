import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Cloud,
  CloudOff,
  Copy,
  Database,
  Download,
  HardDrive,
  KeyRound,
  LogIn,
  LogOut,
  RefreshCw,
  Share2,
  Shield,
  Trash2,
  Upload,
  UserPlus,
  Users,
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
  const addAuthorizedCloudMember = useAppStore((s) => s.addAuthorizedCloudMember);
  const removeAuthorizedCloudMember = useAppStore((s) => s.removeAuthorizedCloudMember);
  const joinRemoteShop = useAppStore((s) => s.joinRemoteShop);
  const cloudUid = useAppStore((s) => s.cloudUid);
  const cloudEmail = useAppStore((s) => s.cloudEmail);

  const canManageTeam = hasPermission(profile.role, 'canManageTeamAndPins');
  const [showAudit, setShowAudit] = useState(false);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [confirmLoadDemo, setConfirmLoadDemo] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [connectingCloud, setConnectingCloud] = useState(false);
  const [copiedField, setCopiedField] = useState<'shop' | 'uid' | null>(null);
  const [newMemberUid, setNewMemberUid] = useState('');
  const [showJoinShop, setShowJoinShop] = useState(false);
  const [joinShopIdInput, setJoinShopIdInput] = useState('');
  const [joiningShop, setJoiningShop] = useState(false);

  const isCloudConnected = Boolean(cloudUid || auth.currentUser);
  const effectiveCloudUid = cloudUid || auth.currentUser?.uid || '';
  const cloudAccountLabel =
    cloudEmail || auth.currentUser?.email || effectiveCloudUid || '';
  const firebaseReady = isFirebaseConfigured();

  const handleCopyText = (val: string, field: 'shop' | 'uid') => {
    if (!val) return;
    void navigator.clipboard?.writeText(val).catch(() => undefined);
    setCopiedField(field);
    setTimeout(() => setCopiedField((prev) => (prev === field ? null : prev)), 2000);
  };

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
    <div className="space-y-3">
      {storageQuotaWarning && (
        <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
          <p className="text-xs sm:text-sm font-semibold text-amber-950 dark:text-amber-200 leading-snug">
            Mémoire rapide presque pleine : vos photos restent enregistrées sur cet appareil.
            Exportez une sauvegarde JSON par précaution.
          </p>
        </div>
      )}

      {needsBackupReminder && (
        <div className="p-3 sm:p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="min-w-0">
            <p className="text-xs sm:text-sm font-bold text-amber-950 dark:text-amber-200 leading-tight">
              {t(lang, 'backupReminderTitle')}
            </p>
            <p className="text-xs text-amber-800 dark:text-amber-300 mt-0.5 leading-snug">
              {t(lang, 'backupReminderBody')}
            </p>
          </div>
        </div>
      )}

      {/* Cloud Sync (Optional Firebase Multi-Device Sync) */}
      <div className="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 flex items-center justify-center shrink-0">
              {isCloudConnected ? (
                <Cloud className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
              ) : (
                <CloudOff className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-slate-950 dark:text-white leading-tight">
                Synchroniser plusieurs appareils (Google)
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1 leading-snug">
                {isCloudConnected
                  ? `Compte connecté : ${cloudAccountLabel}`
                  : 'Tout fonctionne déjà sans internet. Connectez un compte Google seulement si vous voulez partager les données entre plusieurs téléphones.'}
              </p>
              <p className="text-xs font-mono text-slate-600 dark:text-slate-300 mt-1.5">
                Réseau : {isOnline ? 'En ligne' : 'Hors ligne'} · En attente : {syncQueue.length}
                {lastSyncedAt
                  ? ` · Dernière sync : ${new Date(lastSyncedAt).toLocaleString('fr-FR')}`
                  : ''}
                {conflictsResolvedCount > 0
                  ? ` · Conflits réglés : ${conflictsResolvedCount}`
                  : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isCloudConnected ? (
              <>
                <button
                  type="button"
                  disabled={!isOnline || isSyncing}
                  onClick={() => runSync()}
                  className="min-h-[40px] px-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap"
                >
                  <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
                  {isSyncing ? 'Synchronisation...' : 'Synchroniser maintenant'}
                </button>
                <button
                  type="button"
                  onClick={handleDisconnectGoogle}
                  className="min-h-[40px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-semibold flex items-center gap-1.5 whitespace-nowrap"
                >
                  <LogOut className="w-4 h-4" />
                  Déconnexion
                </button>
              </>
            ) : (
              firebaseReady && (
                <button
                  type="button"
                  disabled={!isOnline || connectingCloud}
                  onClick={handleConnectGoogle}
                  className="min-h-[40px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-slate-950 text-xs sm:text-sm font-bold flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap transition-colors"
                >
                  <LogIn className="w-4 h-4" />
                  {connectingCloud ? 'Connexion...' : 'Connecter Google'}
                </button>
              )
            )}
          </div>
        </div>

        {(cloudError || lastSyncError) && (
          <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs sm:text-sm font-semibold text-red-700 dark:text-red-300">
            {cloudError || lastSyncError}
          </div>
        )}

        {/* Multi-device Team & Shop Linking */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-indigo-600 dark:text-amber-400" />
              <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                {t(lang, 'cloudTeamTitle')}
              </h3>
            </div>
            {isCloudConnected && (
              <button
                type="button"
                onClick={() => {
                  setCloudError(null);
                  setShowJoinShop((prev) => !prev);
                }}
                className="min-h-[34px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {t(lang, 'joinShopBtn')}
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-slate-500">Code Comptoir (Shop ID)</p>
                <p className="font-mono text-xs font-bold text-slate-900 dark:text-white truncate">
                  {shop.id}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleCopyText(shop.id, 'shop')}
                className="min-h-[32px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-semibold flex items-center gap-1 shrink-0"
              >
                {copiedField === 'shop' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedField === 'shop' ? 'Copié' : 'Copier'}</span>
              </button>
            </div>

            {effectiveCloudUid && (
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-slate-500">Mon identifiant (UID appareil)</p>
                  <p className="font-mono text-xs font-bold text-slate-900 dark:text-white truncate">
                    {effectiveCloudUid}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleCopyText(effectiveCloudUid, 'uid')}
                    className="min-h-[32px] px-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-semibold flex items-center gap-1"
                  >
                    {copiedField === 'uid' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(`Mon UID appareil SanuGold pour rejoindre le comptoir : ${effectiveCloudUid}`)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Envoyer mon UID au Patron par WhatsApp"
                    className="min-h-[32px] px-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400 flex items-center justify-center"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            )}
          </div>

          {showJoinShop && isCloudConnected && (
            <div className="animate-page-enter p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 space-y-2">
              <p className="text-xs text-amber-900 dark:text-amber-200">
                Demandez d&apos;abord au Patron d&apos;ajouter votre UID ci-dessus dans ses membres autorisés, puis collez son <strong>Code Comptoir</strong> :
              </p>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={joinShopIdInput}
                  onChange={(e) => setJoinShopIdInput(e.target.value)}
                  placeholder="Ex : shop_mali_123..."
                  className="flex-1 min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-xs sm:text-sm"
                />
                <button
                  type="button"
                  disabled={joiningShop || !joinShopIdInput.trim()}
                  onClick={async () => {
                    setCloudError(null);
                    setJoiningShop(true);
                    const res = await joinRemoteShop(joinShopIdInput);
                    setJoiningShop(false);
                    if (!res.ok) {
                      setCloudError(res.error || 'Impossible de rejoindre ce comptoir.');
                    } else {
                      setNotice('Comptoir relié et synchronisé avec succès !');
                      setShowJoinShop(false);
                      setJoinShopIdInput('');
                    }
                  }}
                  className="min-h-[38px] px-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-slate-950 text-xs font-bold whitespace-nowrap disabled:opacity-50 transition-colors"
                >
                  {joiningShop ? 'Connexion...' : 'Rejoindre'}
                </button>
              </div>
            </div>
          )}

          {canManageTeam && (
            <div className="space-y-2 pt-1">
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5" />
                <span>Appareils autorisés sur ce comptoir ({shop.memberUids.length})</span>
              </p>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newMemberUid}
                  onChange={(e) => setNewMemberUid(e.target.value)}
                  placeholder="Coller l'UID Google d'un employé / gérant..."
                  className="flex-1 min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-xs sm:text-sm"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newMemberUid.trim()) return;
                    addAuthorizedCloudMember(newMemberUid);
                    setNotice('Appareil autorisé et propagation cloud programmée.');
                    setNewMemberUid('');
                  }}
                  className="min-h-[38px] px-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shadow-xs transition-colors"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Autoriser</span>
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {shop.memberUids.map((uid) => (
                  <span
                    key={uid}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-[11px] text-slate-800 dark:text-slate-200"
                  >
                    <span className="truncate max-w-[180px]">{uid}</span>
                    {uid === shop.ownerId ? (
                      <span className="text-[10px] font-sans font-bold text-amber-700 dark:text-amber-400">
                        Patron
                      </span>
                    ) : (
                      uid !== profile.uid && (
                        <button
                          type="button"
                          onClick={() => removeAuthorizedCloudMember(uid)}
                          className="text-red-600 hover:text-red-800 font-bold"
                          title="Retirer l'accès"
                        >
                          ×
                        </button>
                      )
                    )}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Local Storage & Backup Card */}
      <div className="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 flex items-center justify-center shrink-0">
            <HardDrive className="w-5 h-5 text-amber-700 dark:text-amber-400" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-bold text-slate-950 dark:text-white leading-tight">
              Sauvegarde sur cet appareil (Hors ligne)
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1 leading-snug">
              Vos opérations, photos et clients sont gardés sur cet appareil. Pensez à exporter
              un fichier de sauvegarde de temps en temps.
            </p>
            <p className="text-xs font-mono text-slate-600 dark:text-slate-300 mt-1.5">
              {transactionsCount} opérations · {clientsCount} clients · {expensesCount} dépenses
              {shop.lastBackupExportAt
                ? ` · Dernier export : ${new Date(shop.lastBackupExportAt).toLocaleDateString('fr-FR')}`
                : ''}
            </p>
          </div>
        </div>

        {notice && (
          <div className="animate-pop-in p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs sm:text-sm font-semibold text-emerald-800 dark:text-emerald-200">
            {notice}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 pt-2.5 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={handleDownloadBackup}
            className="min-h-[40px] px-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-slate-950 text-xs sm:text-sm font-bold flex items-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <Download className="w-4 h-4" />
            Enregistrer une sauvegarde
          </button>

          {canManageSync && (
            <label className="min-h-[40px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap hover:bg-slate-50 dark:hover:bg-slate-800">
              <Upload className="w-4 h-4" />
              Restaurer un fichier
              <input type="file" accept="application/json" onChange={handleRestoreFile} className="hidden" />
            </label>
          )}

          {canManageSync &&
            (confirmLoadDemo ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmLoadDemo(false)}
                  className="min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-semibold whitespace-nowrap"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  onClick={() => {
                    loadMaliDemoData();
                    setConfirmLoadDemo(false);
                    setNotice('Jeu de démonstration Mali chargé.');
                  }}
                  className="min-h-[40px] px-3.5 rounded-xl bg-amber-600 text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Database className="w-4 h-4" />
                  Confirmer exemples
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (transactionsCount > 0 || clientsCount > 0 || expensesCount > 0) {
                    setConfirmLoadDemo(true);
                  } else {
                    loadMaliDemoData();
                    setNotice('Jeu de démonstration Mali chargé.');
                  }
                }}
                className="min-h-[40px] px-3.5 rounded-xl border border-indigo-200 dark:border-amber-400/40 bg-indigo-50/50 dark:bg-amber-400/10 text-indigo-800 dark:text-amber-300 text-xs sm:text-sm font-semibold flex items-center gap-1.5 whitespace-nowrap hover:bg-indigo-100/70 dark:hover:bg-amber-400/20"
              >
                <Database className="w-4 h-4" />
                Charger des exemples
              </button>
            ))}

          {canManageSync &&
            (confirmClearAll ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(false)}
                  className="min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-semibold whitespace-nowrap"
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
                  className="min-h-[40px] px-3.5 rounded-xl bg-red-700 text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Trash2 className="w-4 h-4" />
                  Confirmer tout effacer
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClearAll(true)}
                className="min-h-[40px] px-3.5 rounded-xl border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 text-xs sm:text-sm font-semibold flex items-center gap-1.5 whitespace-nowrap hover:bg-red-50 dark:hover:bg-red-950/30"
              >
                <Trash2 className="w-4 h-4" />
                Tout remettre à zéro
              </button>
            ))}
        </div>
      </div>

      {/* Audit Log Toggle */}
      <div>
        <button
          type="button"
          onClick={() => setShowAudit(!showAudit)}
          className="min-h-[40px] px-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm font-semibold flex items-center gap-2 text-slate-700 dark:text-slate-200 whitespace-nowrap"
        >
          <Shield className="w-4 h-4 text-indigo-600 dark:text-amber-400" />
          <span>Historique des actions ({auditLogs.length})</span>
          {showAudit ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>
      </div>

      {showAudit && (
        <div className="animate-page-enter p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
          <h3 className="text-sm font-bold text-slate-950 dark:text-white">
            Journal d&apos;activité sur cet appareil
          </h3>
          {auditLogs.length === 0 ? (
            <p className="text-xs sm:text-sm text-slate-500 py-2">Aucune action enregistrée.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-72 overflow-y-auto">
              {auditLogs.slice(0, 40).map((log) => (
                <div
                  key={log.id}
                  className="py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs sm:text-sm"
                >
                  <div className="min-w-0">
                    <span className="font-mono font-bold text-slate-900 dark:text-white">
                      {log.action}
                    </span>
                    <span className="text-slate-500"> · {log.actorName}</span>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-snug">
                      {log.details}
                    </p>
                  </div>
                  <span className="font-mono text-slate-500 shrink-0 tabular-nums text-xs">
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
