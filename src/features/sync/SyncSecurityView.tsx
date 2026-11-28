import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Download,
  HardDrive,
  Shield,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';

export function SyncSecurityView() {
  const transactionsCount = useAppStore((s) => s.transactions.length);
  const clientsCount = useAppStore((s) => s.clients.length);
  const expensesCount = useAppStore((s) => s.expenses.length);
  const auditLogs = useAppStore((s) => s.auditLogs);
  const exportBackup = useAppStore((s) => s.exportBackup);
  const restoreBackup = useAppStore((s) => s.restoreBackup);
  const clearAllAddedData = useAppStore((s) => s.clearAllAddedData);

  const [showAudit, setShowAudit] = useState(false);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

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

  return (
    <div className="space-y-3 sm:space-y-4">
      {/* Local Storage & Backup Card */}
      <div className="p-3.5 sm:p-5 rounded-xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3.5">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 flex items-center justify-center shrink-0">
            <HardDrive className="w-4 h-4 text-amber-700 dark:text-amber-400" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-slate-950 dark:text-white">
              Stockage Local &amp; Sauvegarde
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Toutes vos données sont enregistrées directement sur cet appareil (sans envoi externe).
            </p>
            <p className="text-xs font-mono text-slate-600 dark:text-slate-300 mt-1.5">
              {transactionsCount} opérations · {clientsCount} clients · {expensesCount} dépenses
            </p>
          </div>
        </div>

        {notice && (
          <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold text-emerald-800 dark:text-emerald-200">
            {notice}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={handleDownloadBackup}
            className="min-h-[40px] px-3.5 rounded-xl bg-slate-950 dark:bg-amber-500 text-white dark:text-slate-950 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Exporter sauvegarde (JSON)
          </button>

          <label className="min-h-[40px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap hover:bg-slate-50 dark:hover:bg-slate-800">
            <Upload className="w-4 h-4" />
            Importer sauvegarde
            <input type="file" accept="application/json" onChange={handleRestoreFile} className="hidden" />
          </label>

          {confirmClearAll ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmClearAll(false)}
                className="min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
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
                className="min-h-[40px] px-3.5 rounded-xl bg-red-700 text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
              >
                <Trash2 className="w-4 h-4" />
                Confirmer tout effacer
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmClearAll(true)}
              className="min-h-[40px] px-3.5 rounded-xl border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap hover:bg-red-50 dark:hover:bg-red-950/30"
            >
              <Trash2 className="w-4 h-4" />
              Vider toutes les données
            </button>
          )}
        </div>
      </div>

      {/* Audit Log Toggle */}
      <div>
        <button
          type="button"
          onClick={() => setShowAudit(!showAudit)}
          className="min-h-[40px] px-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-semibold flex items-center gap-2 text-slate-700 dark:text-slate-200"
        >
          <Shield className="w-4 h-4 text-amber-700 dark:text-amber-400" />
          <span>Journal d&apos;audit local ({auditLogs.length})</span>
          {showAudit ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>
      </div>

      {showAudit && (
        <div className="p-3.5 sm:p-5 rounded-xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5">
          <h3 className="text-sm font-bold text-slate-950 dark:text-white">
            Historique des actions locales
          </h3>
          {auditLogs.length === 0 ? (
            <p className="text-xs text-slate-500 py-2">Aucune action enregistrée.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-72 overflow-y-auto">
              {auditLogs.slice(0, 40).map((log) => (
                <div
                  key={log.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-mono font-bold text-slate-900 dark:text-white">
                      {log.action}
                    </span>
                    <span className="text-slate-500"> · {log.actorName}</span>
                    <p className="text-slate-600 dark:text-slate-400 mt-0.5">{log.details}</p>
                  </div>
                  <span className="font-mono text-slate-500 shrink-0 tabular-nums">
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
