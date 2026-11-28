import React, { useState } from 'react';
import { Camera, MessageCircle, Plus, Search, Trash2, UserCheck } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import type { ClientContact, ClientKind } from '../../types/domain';
import { formatGrams, formatXof } from '../../utils/goldMath';
import { ClientInputSchema, compressImageFile } from '../../utils/validation';

export function ClientsView() {
  const clients = useAppStore((s) => s.clients);
  const transactions = useAppStore((s) => s.transactions);
  const shop = useAppStore((s) => s.shop);
  const upsertClient = useAppStore((s) => s.upsertClient);
  const deleteClient = useAppStore((s) => s.deleteClient);
  const recordClientSettlement = useAppStore((s) => s.recordClientSettlement);

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'debts' | 'seller' | 'buyer'>('all');
  const [showAdd, setShowAdd] = useState(false);
  const [selectedClient, setSelectedClient] = useState<ClientContact | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [kind, setKind] = useState<ClientKind>('seller');
  const [idNumber, setIdNumber] = useState('');
  const [idPhotoDataUrl, setIdPhotoDataUrl] = useState<string | undefined>(undefined);
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [settleAmount, setSettleAmount] = useState('');

  const totalReceivable = clients
    .filter((c) => c.balanceXof > 0)
    .reduce((sum, c) => sum + c.balanceXof, 0);
  const totalPayable = clients
    .filter((c) => c.balanceXof < 0)
    .reduce((sum, c) => sum + Math.abs(c.balanceXof), 0);

  const filtered = clients.filter((c) => {
    if (filter === 'debts' && c.balanceXof === 0) return false;
    if (filter === 'seller' && c.kind !== 'seller' && c.kind !== 'both') return false;
    if (filter === 'buyer' && c.kind !== 'buyer' && c.kind !== 'both') return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        c.name.toLowerCase().includes(q) ||
        (c.phone ?? '').toLowerCase().includes(q) ||
        (c.address ?? '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handlePhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 520);
      setIdPhotoDataUrl(compressed);
    } catch {
      setFormError('Photo invalide.');
    }
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const parsed = ClientInputSchema.safeParse({
      name,
      phone: phone || undefined,
      address: address || undefined,
      kind,
      idNumber: idNumber || undefined,
      idPhotoDataUrl,
      balanceXof: 0,
      notes: notes || undefined,
    });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message || 'Données invalides.');
      return;
    }
    upsertClient(parsed.data);
    setName('');
    setPhone('');
    setAddress('');
    setIdNumber('');
    setIdPhotoDataUrl(undefined);
    setNotes('');
    setShowAdd(false);
  };

  const buildReminderUrl = (c: ClientContact) => {
    const msg =
      c.balanceXof > 0
        ? `Bonjour ${c.name}, rappel aimable de ${shop.name} concernant le solde restant de ${formatXof(c.balanceXof)}. Merci.`
        : `Bonjour ${c.name}, message de ${shop.name} concernant votre crédit en cours de ${formatXof(Math.abs(c.balanceXof))}.`;
    const cleanPhone = (c.phone || '').replace(/[^0-9]/g, '');
    return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`;
  };

  const selectedClientTxs = selectedClient
    ? transactions.filter(
        (tx) => tx.clientId === selectedClient.id || tx.clientName === selectedClient.name
      )
    : [];

  return (
    <div className="space-y-3 sm:space-y-4">
      {/* Compact Debt Summary */}
      <div className="grid grid-cols-2 gap-2 sm:gap-3">
        <div className="p-3 sm:p-4 rounded-xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-0.5">
          <span className="text-[11px] font-semibold text-slate-500">Clients nous doivent</span>
          <span className="font-mono font-bold text-sm sm:text-base tabular-nums text-emerald-700 dark:text-emerald-400">
            {formatXof(totalReceivable)}
          </span>
        </div>
        <div className="p-3 sm:p-4 rounded-xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-0.5">
          <span className="text-[11px] font-semibold text-slate-500">Dû fournisseurs</span>
          <span className="font-mono font-bold text-sm sm:text-base tabular-nums text-red-700 dark:text-red-400">
            {formatXof(totalPayable)}
          </span>
        </div>
      </div>

      {/* Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-xl w-full sm:w-fit overflow-x-auto no-scrollbar">
          {(
            [
              ['all', 'Tous'],
              ['debts', 'Dettes'],
              ['seller', 'Orpailleurs'],
              ['buyer', 'Acheteurs'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={`flex-1 sm:flex-initial min-h-[36px] px-3 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 ${
                filter === id
                  ? 'bg-white dark:bg-slate-950 text-slate-950 dark:text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <div className="relative flex-1 min-w-0 sm:w-60">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Nom, téléphone, ville..."
              className="w-full min-h-[40px] pl-9 pr-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            />
          </div>
          <button
            type="button"
            onClick={() => setShowAdd(!showAdd)}
            className="min-h-[40px] px-3.5 rounded-xl bg-amber-700 hover:bg-amber-800 dark:bg-amber-500 dark:text-slate-950 text-white font-bold text-xs sm:text-sm flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Nouveau</span>
          </button>
        </div>
      </div>

      {showAdd && (
        <form
          onSubmit={handleCreate}
          className="p-3.5 sm:p-5 rounded-xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3"
        >
          <h3 className="text-base font-bold text-slate-950 dark:text-white">
            Ajouter un contact
          </h3>
          {formError && (
            <p className="text-sm font-medium text-red-700 dark:text-red-400">{formError}</p>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nom complet *"
              className="min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Téléphone (+223 ...)"
              className="min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value as ClientKind)}
              className="min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            >
              <option value="seller">Vendeur / Orpailleur</option>
              <option value="buyer">Acheteur / Export</option>
              <option value="both">Les deux</option>
            </select>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Localité (Kangaba, Kéniéba...)"
              className="min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
            <input
              type="text"
              value={idNumber}
              onChange={(e) => setIdNumber(e.target.value)}
              placeholder="N° Pièce ID / NINA"
              className="min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
            <label className="min-h-[44px] px-3 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 flex items-center justify-center gap-2 text-sm cursor-pointer">
              <Camera className="w-4 h-4" />
              <span>{idPhotoDataUrl ? 'Pièce ID jointe' : 'Photo pièce ID'}</span>
              <input type="file" accept="image/*" onChange={handlePhoto} className="hidden" />
            </label>
          </div>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Notes..."
            className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold"
            >
              Annuler
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-5 rounded-xl bg-slate-950 dark:bg-amber-500 text-white dark:text-slate-950 text-sm font-bold"
            >
              Enregistrer
            </button>
          </div>
        </form>
      )}

      {/* Directory */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5 sm:gap-3.5">
        {filtered.length === 0 ? (
          <div className="md:col-span-2 lg:col-span-3 p-6 text-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-2xl text-sm text-slate-500">
            Aucun contact trouvé.
          </div>
        ) : (
          filtered.map((c) => {
            const clientTxCount = transactions.filter(
              (tx) => tx.clientId === c.id || tx.clientName === c.name
            ).length;
            return (
              <div
                key={c.id}
                className="p-3.5 sm:p-4 rounded-xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-2.5"
              >
                <div className="space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-bold text-slate-950 dark:text-white">{c.name}</h3>
                    <span className="text-xs font-medium text-slate-500">
                      {c.kind === 'seller'
                        ? 'Orpailleur'
                        : c.kind === 'buyer'
                        ? 'Acheteur'
                        : 'Mixte'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    {c.phone || 'Sans téléphone'} · {c.address || 'Mali'} · {clientTxCount} op.
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] text-slate-500">
                      {c.balanceXof > 0
                        ? 'Client nous doit'
                        : c.balanceXof < 0
                        ? 'Nous devons'
                        : 'Compte soldé'}
                    </p>
                    <p
                      className={`font-mono font-bold tabular-nums text-base ${
                        c.balanceXof > 0
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : c.balanceXof < 0
                          ? 'text-red-700 dark:text-red-400'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {formatXof(Math.abs(c.balanceXof))}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {c.balanceXof !== 0 && c.phone && (
                      <a
                        href={buildReminderUrl(c)}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Rappel WhatsApp"
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400"
                      >
                        <MessageCircle className="w-4 h-4" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmDeleteId(null);
                        setSelectedClient(c);
                      }}
                      className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200"
                    >
                      Fiche
                    </button>
                    {confirmDeleteId === c.id ? (
                      <button
                        type="button"
                        onClick={() => {
                          deleteClient(c.id);
                          setConfirmDeleteId(null);
                        }}
                        className="min-h-[40px] px-2.5 rounded-xl bg-red-700 text-white text-xs font-bold"
                      >
                        Confirmer
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(c.id)}
                        aria-label="Supprimer client"
                        title="Supprimer fiche client"
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Client Detail Modal */}
      {selectedClient && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full sm:max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-2xl sm:rounded-2xl p-4 sm:p-5 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:pb-5 space-y-3 max-h-[90dvh] overflow-y-auto">
            <div className="w-10 h-1 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto sm:hidden" />
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base sm:text-lg font-bold text-slate-950 dark:text-white truncate">
                {selectedClient.name}
              </h3>
              <button
                type="button"
                onClick={() => setSelectedClient(null)}
                className="min-h-[36px] px-3 rounded-lg text-xs sm:text-sm font-semibold text-slate-500 shrink-0"
              >
                Fermer
              </button>
            </div>

            {selectedClient.idPhotoDataUrl && (
              <img
                src={selectedClient.idPhotoDataUrl}
                alt={`Pièce d'identité ${selectedClient.name}`}
                referrerPolicy="no-referrer"
                className="w-full max-h-48 object-cover rounded-xl border border-slate-200 dark:border-slate-800"
              />
            )}

            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              <div className="py-2 flex justify-between">
                <span className="text-slate-500">Téléphone</span>
                <span className="font-semibold">{selectedClient.phone || '—'}</span>
              </div>
              <div className="py-2 flex justify-between">
                <span className="text-slate-500">Localité</span>
                <span className="font-semibold">{selectedClient.address || '—'}</span>
              </div>
              <div className="py-2 flex justify-between">
                <span className="text-slate-500">N° Pièce</span>
                <span className="font-mono font-semibold">{selectedClient.idNumber || '—'}</span>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Solde actuel :{' '}
                  <span className="font-mono font-bold">{formatXof(selectedClient.balanceXof)}</span>
                </p>
                {selectedClient.balanceXof !== 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      recordClientSettlement(
                        selectedClient.id,
                        -selectedClient.balanceXof,
                        'Solde complet'
                      );
                      setSelectedClient(null);
                    }}
                    className="text-xs font-bold text-emerald-700 dark:text-emerald-400 underline"
                  >
                    Mettre à 0 FCFA
                  </button>
                )}
              </div>
              <div className="flex gap-2">
                <input
                  type="number"
                  value={settleAmount}
                  onChange={(e) => setSettleAmount(e.target.value)}
                  placeholder="Ajustement (+/- FCFA)"
                  className="flex-1 min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm"
                />
                <button
                  type="button"
                  onClick={() => {
                    const amt = Number.parseFloat(settleAmount);
                    if (!Number.isFinite(amt) || amt === 0) return;
                    recordClientSettlement(selectedClient.id, amt, 'Règlement manuel');
                    setSettleAmount('');
                    setSelectedClient(null);
                  }}
                  className="min-h-[42px] px-4 rounded-xl bg-slate-950 dark:bg-amber-500 text-white dark:text-slate-950 text-sm font-semibold flex items-center gap-1.5"
                >
                  <UserCheck className="w-4 h-4" />
                  Appliquer
                </button>
              </div>
            </div>

            {selectedClientTxs.length > 0 && (
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  Dernières opérations
                </p>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-40 overflow-y-auto text-xs">
                  {selectedClientTxs.slice(0, 6).map((tx) => (
                    <div key={tx.id} className="py-2 flex items-center justify-between gap-2">
                      <span>
                        {tx.receiptNumber} · {tx.type === 'buy' ? 'Achat' : 'Vente'} ·{' '}
                        {formatGrams(tx.grossWeightGrams)}
                      </span>
                      <span className="font-mono font-bold tabular-nums">
                        {formatXof(tx.totalXof)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <span className="text-xs text-slate-500">Supprimer ce contact du répertoire</span>
              {confirmDeleteId === selectedClient.id ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(null)}
                    className="min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                  >
                    Garder
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      deleteClient(selectedClient.id);
                      setConfirmDeleteId(null);
                      setSelectedClient(null);
                    }}
                    className="min-h-[38px] px-3 rounded-xl bg-red-700 text-white text-xs font-bold flex items-center gap-1.5"
                  >
                    <Trash2 className="w-4 h-4" />
                    Confirmer
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(selectedClient.id)}
                  className="min-h-[38px] px-3 rounded-xl border border-red-200 dark:border-red-900 text-red-700 dark:text-red-400 text-xs font-bold flex items-center gap-1.5"
                >
                  <Trash2 className="w-4 h-4" />
                  Supprimer fiche
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
