import React, { useEffect, useRef, useState } from 'react';
import {
  Banknote,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  CreditCard,
  FileDown,
  FileText,
  GitMerge,
  Lock,
  MapPin,
  MessageCircle,
  Pencil,
  Phone,
  Plus,
  Search,
  Trash2,
  User,
  UserCheck,
  UserPlus,
  X,
  ZoomIn,
} from 'lucide-react';
import { MoneyInput } from '../../components/MoneyInput';
import { useAppStore } from '../../store/useAppStore';
import type { ClientContact, ClientKind, PaymentMethod } from '../../types/domain';
import { evaluateClientDebtPayment } from '../../utils/financeMath';
import { formatGrams, formatXof } from '../../utils/goldMath';
import { labelClientKind, labelPaymentMethod, t } from '../../utils/i18n';
import {
  buildClientStatementWhatsappUrl,
  generateClientStatementPdf,
} from '../../utils/pdfExport';
import { hasPermission } from '../../utils/roles';
import { ClientInputSchema, compressImageFile, parseLocaleNumber } from '../../utils/validation';

const MALI_LOCALITIES = ['Bamako', 'Kangaba', 'Kéniéba', 'Yanfolila', 'Kayes', 'Sikasso'];

const CLIENT_KINDS: { value: ClientKind; label: string; short: string }[] = [
  { value: 'seller', label: 'Vendeur / Orpailleur', short: 'Orpailleur' },
  { value: 'buyer', label: 'Acheteur / Export', short: 'Acheteur' },
  { value: 'both', label: 'Vendeur & Acheteur', short: 'Mixte' },
];

function normalizePhoneForWhatsapp(raw?: string): string {
  let digits = (raw || '').replace(/[^0-9]/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.length === 8) digits = `223${digits}`;
  return digits;
}

function isClientTxMatch(
  client: ClientContact,
  tx: { clientId?: string; clientName: string }
): boolean {
  if (tx.clientId) return tx.clientId === client.id;
  return tx.clientName.trim().toLowerCase() === client.name.trim().toLowerCase();
}

export function ClientsView() {
  const clients = useAppStore((s) => s.clients);
  const transactions = useAppStore((s) => s.transactions);
  const cashAdjustments = useAppStore((s) => s.cashAdjustments);
  const shop = useAppStore((s) => s.shop);
  const role = useAppStore((s) => s.profile.role);
  const isOnline = useAppStore((s) => s.isOnline);
  const canSettleClients = hasPermission(role, 'canSettleClients');
  const canDeleteRecords = hasPermission(role, 'canDeleteRecords');
  const lang = useAppStore((s) => s.profile.preferredLang);
  const upsertClient = useAppStore((s) => s.upsertClient);
  const deleteClient = useAppStore((s) => s.deleteClient);
  const mergeClients = useAppStore((s) => s.mergeClients);
  const recordClientSettlement = useAppStore((s) => s.recordClientSettlement);
  const recordClientAdvance = useAppStore((s) => s.recordClientAdvance);
  const recordTransactionPayment = useAppStore((s) => s.recordTransactionPayment);

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'debts' | 'seller' | 'buyer'>('all');
  const [showAdd, setShowAdd] = useState(false);
  const [showOptionalFields, setShowOptionalFields] = useState(false);
  const [editingClientId, setEditingClientId] = useState<string | null>(null);
  const [editingBalanceXof, setEditingBalanceXof] = useState<number>(0);
  const [selectedClient, setSelectedClient] = useState<ClientContact | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [showMergeModal, setShowMergeModal] = useState(false);
  const [mergeSourceId, setMergeSourceId] = useState<string>('');
  const [mergeTargetId, setMergeTargetId] = useState<string>('');

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [kind, setKind] = useState<ClientKind>('seller');
  const [idNumber, setIdNumber] = useState('');
  const [idPhotoDataUrl, setIdPhotoDataUrl] = useState<string | undefined>(undefined);
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);
  const [settleAmount, setSettleAmount] = useState('');
  const [settleMethod, setSettleMethod] = useState<PaymentMethod>('cash');
  const [settleError, setSettleError] = useState<string | null>(null);
  const [settleConfirmNotice, setSettleConfirmNotice] = useState<string | null>(null);
  const [showManualAdjust, setShowManualAdjust] = useState(false);
  const [manualSign, setManualSign] = useState<'add' | 'reduce'>('add');
  const [manualAmount, setManualAmount] = useState('');
  const [manualError, setManualError] = useState<string | null>(null);
  const [txPayTargetId, setTxPayTargetId] = useState<string | null>(null);
  const [txPayAmount, setTxPayAmount] = useState('');
  const [txPayError, setTxPayError] = useState<string | null>(null);
  const [advanceAmount, setAdvanceAmount] = useState('');
  const [advanceNote, setAdvanceNote] = useState('');
  const [advanceError, setAdvanceError] = useState<string | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const savedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
    };
  }, []);

  const activeSelectedClient = selectedClient
    ? clients.find((c) => c.id === selectedClient.id) ?? null
    : null;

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
        (c.address ?? '').toLowerCase().includes(q) ||
        (c.idNumber ?? '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const duplicateMatch =
    !editingClientId && name.trim().length >= 3
      ? clients.find((c) => c.name.trim().toLowerCase() === name.trim().toLowerCase())
      : undefined;

  const handlePhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setFormError(null);
    try {
      const compressed = await compressImageFile(file, 520);
      setIdPhotoDataUrl(compressed);
    } catch {
      setFormError('Photo invalide.');
    }
  };

  const resetClientForm = () => {
    setEditingClientId(null);
    setEditingBalanceXof(0);
    setName('');
    setPhone('');
    setAddress('');
    setKind('seller');
    setIdNumber('');
    setIdPhotoDataUrl(undefined);
    setNotes('');
    setShowOptionalFields(false);
    setFormError(null);
  };

  const openNewClientForm = () => {
    resetClientForm();
    setShowAdd(true);
  };

  const openEditClient = (c: ClientContact) => {
    setEditingClientId(c.id);
    setEditingBalanceXof(c.balanceXof);
    setName(c.name);
    setPhone(c.phone || '');
    setAddress(c.address || '');
    setKind(c.kind);
    setIdNumber(c.idNumber || '');
    setIdPhotoDataUrl(c.idPhotoDataUrl);
    setNotes(c.notes || '');
    setShowOptionalFields(Boolean(c.idNumber || c.idPhotoDataUrl || c.notes));
    setFormError(null);
    setSelectedClient(null);
    setShowAdd(true);
  };

  const saveClientRecord = (keepOpenForNext: boolean) => {
    setFormError(null);
    const parsed = ClientInputSchema.safeParse({
      name,
      phone: phone || undefined,
      address: address || undefined,
      kind,
      idNumber: idNumber || undefined,
      idPhotoDataUrl,
      balanceXof: editingClientId ? editingBalanceXof : 0,
      notes: notes || undefined,
    });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message || 'Données invalides.');
      return;
    }
    const savedName = parsed.data.name;
    upsertClient({
      ...parsed.data,
      ...(editingClientId ? { id: editingClientId } : {}),
    });
    setSavedBanner(
      editingClientId
        ? `Fiche mise à jour : ${savedName}`
        : `Contact ajouté : ${savedName}`
    );
    if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
    savedTimerRef.current = setTimeout(() => setSavedBanner(null), 3500);
    resetClientForm();
    if (!keepOpenForNext) {
      setShowAdd(false);
    }
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    saveClientRecord(false);
  };

  const buildReminderUrl = (c: ClientContact) => {
    const msg =
      c.balanceXof > 0
        ? `Bonjour ${c.name}, rappel aimable de ${shop.name} concernant le solde restant de ${formatXof(c.balanceXof)}. Merci.`
        : `Bonjour ${c.name}, message de ${shop.name} concernant votre crédit en cours de ${formatXof(Math.abs(c.balanceXof))}.`;
    const cleanPhone = normalizePhoneForWhatsapp(c.phone);
    return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`;
  };

  const handleWhatsappReminderClick = (
    e: React.MouseEvent<HTMLAnchorElement>,
    c: ClientContact
  ) => {
    if (!isOnline) {
      e.preventDefault();
      const msg =
        c.balanceXof > 0
          ? `Bonjour ${c.name}, rappel aimable de ${shop.name} concernant le solde restant de ${formatXof(c.balanceXof)}. Merci.`
          : `Bonjour ${c.name}, message de ${shop.name} concernant votre crédit en cours de ${formatXof(Math.abs(c.balanceXof))}.`;
      void navigator.clipboard?.writeText(msg).catch(() => undefined);
      setSavedBanner(`Hors ligne : message de rappel pour ${c.name} copié.`);
      if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
      savedTimerRef.current = setTimeout(() => setSavedBanner(null), 3500);
    }
  };

  const selectedClientTxs = activeSelectedClient
    ? transactions.filter((tx) => isClientTxMatch(activeSelectedClient, tx))
    : [];

  const selectedClientAdjustments = activeSelectedClient
    ? cashAdjustments.filter((a) => a.clientId === activeSelectedClient.id)
    : [];

  return (
    <div className="space-y-3">
      {/* Debt Summary */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="card-hover-lift p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
          <span className="text-xs font-semibold text-slate-500">Clients nous doivent</span>
          <span className="font-mono font-bold text-base tabular-nums text-emerald-700 dark:text-emerald-400">
            {formatXof(totalReceivable)}
          </span>
        </div>
        <div className="card-hover-lift p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
          <span className="text-xs font-semibold text-slate-500">Nous devons</span>
          <span className="font-mono font-bold text-base tabular-nums text-red-700 dark:text-red-400">
            {formatXof(totalPayable)}
          </span>
        </div>
      </div>

      {/* Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-xl w-full sm:w-fit overflow-x-auto no-scrollbar">
          {(
            [
              ['all', 'Tous'],
              ['debts', 'Crédits / Dettes'],
              ['seller', 'Orpailleurs'],
              ['buyer', 'Acheteurs'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={`flex-1 sm:flex-initial min-h-[36px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                filter === id
                  ? 'bg-indigo-600 text-white shadow-sm dark:bg-amber-400 dark:text-slate-950'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 min-w-0 sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Nom, téléphone, ville..."
              className="w-full min-h-[42px] pl-9 pr-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 dark:focus:ring-amber-400/20 dark:focus:border-amber-400"
            />
          </div>
          {(canDeleteRecords || canSettleClients) && clients.length >= 2 && (
            <button
              type="button"
              onClick={() => {
                const first = clients[0];
                const second = clients[1];
                setMergeSourceId(first?.id ?? '');
                setMergeTargetId(second?.id ?? '');
                setShowMergeModal(true);
              }}
              title={t(lang, 'clientMergeBtn')}
              className="min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 font-semibold text-xs sm:text-sm flex items-center gap-1.5 whitespace-nowrap shrink-0 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              <GitMerge className="w-4 h-4 text-indigo-600 dark:text-amber-400" />
              <span className="hidden sm:inline">{t(lang, 'clientMergeBtn')}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (showAdd) {
                setShowAdd(false);
                resetClientForm();
              } else {
                openNewClientForm();
              }
            }}
            className="btn-gold-shine min-h-[42px] px-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs sm:text-sm flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-xs transition-all active:scale-[0.97]"
          >
            {showAdd ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            <span>{showAdd ? 'Fermer' : 'Nouveau client'}</span>
          </button>
        </div>
      </div>

      {savedBanner && (
        <div className="animate-pop-in px-3.5 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 flex items-center justify-between gap-2 text-xs sm:text-sm font-semibold text-emerald-800 dark:text-emerald-300">
          <span className="flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" />
            {savedBanner}
          </span>
          <button
            type="button"
            onClick={() => setSavedBanner(null)}
            className="text-emerald-700 dark:text-emerald-400 p-1"
            aria-label="Fermer confirmation"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {showAdd && (
        <form
          onSubmit={handleCreate}
          className="animate-page-enter p-3.5 sm:p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5"
        >
          {/* Form Header */}
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-950 dark:text-white leading-tight">
                {editingClientId ? 'Modifier la fiche client' : 'Nouveau client / contact'}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Seul le nom complet est obligatoire.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowAdd(false);
                resetClientForm();
              }}
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white"
              aria-label="Fermer le formulaire"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {formError && (
            <p className="px-3 py-2 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs sm:text-sm font-semibold text-red-700 dark:text-red-400">
              {formError}
            </p>
          )}

          {/* 1-Tap Contact Type Selector */}
          <div>
            <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Type de contact
            </span>
            <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-xl">
              {CLIENT_KINDS.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => setKind(item.value)}
                  className={`min-h-[38px] px-2 rounded-lg text-xs font-semibold whitespace-nowrap truncate transition-colors ${
                    kind === item.value
                      ? 'bg-indigo-600 text-white shadow-sm dark:bg-amber-400 dark:text-slate-950'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                  }`}
                >
                  <span className="sm:hidden">{item.short}</span>
                  <span className="hidden sm:inline">{item.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Essential Fields */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Nom complet <span className="text-red-600">*</span>
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  required
                  autoFocus
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex : Moussa Diallo"
                  className="w-full min-h-[42px] pl-9 pr-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 dark:focus:ring-amber-400/20 dark:focus:border-amber-400"
                />
              </div>
              {duplicateMatch && (
                <p className="text-xs font-medium text-amber-700 dark:text-amber-400 mt-1">
                  Un contact nommé « {duplicateMatch.name} » existe déjà.
                </p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Téléphone / WhatsApp
                </label>
                {!phone.trim() && (
                  <button
                    type="button"
                    onClick={() => setPhone('+223 ')}
                    className="text-xs font-bold text-indigo-600 dark:text-amber-400 hover:underline"
                  >
                    +223 Mali
                  </button>
                )}
              </div>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="tel"
                  inputMode="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+223 76 00 00 00"
                  className="w-full min-h-[42px] pl-9 pr-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 dark:focus:ring-amber-400/20 dark:focus:border-amber-400"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Ville / Zone
              </label>
              <div className="relative">
                <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Bamako, Kangaba, Kéniéba..."
                  className="w-full min-h-[42px] pl-9 pr-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 dark:focus:ring-amber-400/20 dark:focus:border-amber-400"
                />
              </div>
            </div>
          </div>

          {/* 1-Tap Mali Zone Shortcuts */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-medium text-slate-500 mr-0.5">Villes rapides :</span>
            {MALI_LOCALITIES.map((city) => {
              const active = address.trim().toLowerCase() === city.toLowerCase();
              return (
                <button
                  key={city}
                  type="button"
                  onClick={() => setAddress(active ? '' : city)}
                  className={`min-h-[32px] px-2.5 rounded-lg border text-xs font-semibold whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-indigo-600 dark:bg-amber-400 text-white dark:text-slate-950 border-indigo-600 dark:border-amber-400'
                      : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600'
                  }`}
                >
                  {city}
                </button>
              );
            })}
          </div>

          {/* Collapsible Optional Identification & Notes */}
          <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setShowOptionalFields(!showOptionalFields)}
              className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white"
            >
              {showOptionalFields ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              <span>Pièce d&apos;identité &amp; notes (optionnel)</span>
            </button>

            {showOptionalFields && (
              <div className="mt-3 grid grid-cols-1 md:grid-cols-3 gap-3 items-start">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    N° Pièce ID / NINA / Passeport
                  </label>
                  <div className="relative">
                    <CreditCard className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={idNumber}
                      onChange={(e) => setIdNumber(e.target.value)}
                      placeholder="Ex : NINA 1045..."
                      className="w-full min-h-[40px] pl-9 pr-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 dark:focus:ring-amber-400/20 dark:focus:border-amber-400"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Photo pièce d&apos;identité
                  </label>
                  {idPhotoDataUrl ? (
                    <div className="min-h-[40px] px-2.5 py-1 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <img
                          src={idPhotoDataUrl}
                          alt="Aperçu pièce d'identité"
                          referrerPolicy="no-referrer"
                          className="w-7 h-7 rounded object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                        />
                        <span className="text-xs font-semibold text-emerald-800 dark:text-emerald-300 truncate">
                          Pièce jointe
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <label className="px-2 py-1 rounded text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 cursor-pointer">
                          Changer
                          <input type="file" accept="image/*" onChange={handlePhoto} className="hidden" />
                        </label>
                        <button
                          type="button"
                          onClick={() => setIdPhotoDataUrl(undefined)}
                          className="p-1 rounded text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                          aria-label="Retirer la photo"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <label className="min-h-[40px] px-3 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/40 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer transition-colors">
                      <Camera className="w-4 h-4 text-indigo-600 dark:text-amber-400" />
                      <span>Ajouter photo</span>
                      <input type="file" accept="image/*" onChange={handlePhoto} className="hidden" />
                    </label>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Notes internes
                  </label>
                  <div className="relative">
                    <FileText className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Remarque..."
                      className="w-full min-h-[40px] pl-9 pr-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 dark:focus:ring-amber-400/20 dark:focus:border-amber-400"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Actions */}
          <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2">
            <div>
              {!editingClientId && (
                <button
                  type="button"
                  onClick={() => saveClientRecord(true)}
                  className="w-full sm:w-auto min-h-[40px] px-3.5 rounded-xl border border-indigo-200 dark:border-amber-400/40 bg-indigo-50/70 dark:bg-amber-400/10 text-indigo-800 dark:text-amber-300 text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap hover:bg-indigo-100 dark:hover:bg-amber-400/20 transition-colors"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Enregistrer + Ajouter un autre</span>
                </button>
              )}
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowAdd(false);
                  resetClientForm();
                }}
                className="flex-1 sm:flex-initial min-h-[40px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="flex-1 sm:flex-initial min-h-[40px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-slate-950 text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
              >
                <Check className="w-4 h-4" />
                <span>{editingClientId ? 'Mettre à jour' : 'Enregistrer'}</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Directory */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
        {filtered.length === 0 ? (
          <div className="md:col-span-2 xl:col-span-3 p-5 text-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-2.5">
            <p className="text-sm text-slate-500">Aucun contact trouvé.</p>
            {!showAdd && (
              <button
                type="button"
                onClick={openNewClientForm}
                className="min-h-[40px] px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 shadow-xs transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>Ajouter un client</span>
              </button>
            )}
          </div>
        ) : (
          filtered.map((c, idx) => {
            const clientTxCount = transactions.filter((tx) => isClientTxMatch(c, tx)).length;
            return (
              <div
                key={c.id}
                style={{ '--sg-stagger': Math.min(idx, 8) } as React.CSSProperties}
                className="animate-stagger-item card-hover-lift p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-2"
              >
                <div className="space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-950 dark:text-white truncate">{c.name}</h3>
                    <span className="text-xs font-medium text-slate-500 shrink-0">
                      {labelClientKind(c.kind, lang)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 truncate">
                    {c.phone || 'Sans téléphone'} · {c.address || 'Mali'} · {clientTxCount} opération{clientTxCount > 1 ? 's' : ''}
                  </p>
                </div>

                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs text-slate-500 leading-tight">
                      {c.balanceXof > 0
                        ? 'Client nous doit'
                        : c.balanceXof < 0
                        ? 'Nous devons'
                        : 'Compte soldé'}
                    </p>
                    <p
                      className={`font-mono font-bold tabular-nums text-sm mt-0.5 ${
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
                  <div className="flex items-center gap-1.5 shrink-0">
                    {c.balanceXof !== 0 && c.phone && (
                      <a
                        href={buildReminderUrl(c)}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => handleWhatsappReminderClick(e, c)}
                        title="Rappel WhatsApp"
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400"
                      >
                        <MessageCircle className="w-4 h-4" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => openEditClient(c)}
                      title="Modifier ce contact"
                      aria-label="Modifier ce contact"
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmDeleteId(null);
                        setSettleError(null);
                        setSettleConfirmNotice(null);
                        setSettleAmount('');
                        setShowManualAdjust(false);
                        setManualAmount('');
                        setManualError(null);
                        setTxPayTargetId(null);
                        setTxPayAmount('');
                        setTxPayError(null);
                        setSelectedClient(c);
                      }}
                      className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold transition-colors ${
                        c.balanceXof !== 0 && canSettleClients
                          ? 'bg-emerald-700 hover:bg-emerald-800 text-white font-bold shadow-xs'
                          : 'border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200'
                      }`}
                    >
                      {c.balanceXof !== 0 && canSettleClients ? 'Régler / Fiche' : 'Fiche'}
                    </button>
                    {canDeleteRecords &&
                      (confirmDeleteId === c.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              deleteClient(c.id);
                              setConfirmDeleteId(null);
                            }}
                            className="min-h-[36px] px-2.5 rounded-xl bg-red-700 text-white text-xs font-bold"
                          >
                            {t(lang, 'confirm')}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-[36px] px-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300"
                          >
                            {t(lang, 'cancel')}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(c.id)}
                          aria-label={t(lang, 'deleteLabel')}
                          title="Supprimer fiche client"
                          className="min-h-[36px] px-2.5 flex items-center justify-center gap-1 rounded-xl border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 text-xs font-semibold"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>{t(lang, 'deleteLabel')}</span>
                        </button>
                      ))}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Client Detail Modal */}
      {activeSelectedClient && (
        <div className="animate-backdrop-fade fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="animate-sheet-up sm:animate-modal-panel w-full sm:max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-2xl sm:rounded-2xl p-4 sm:p-5 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:pb-5 space-y-3 max-h-[90dvh] overflow-y-auto">
            <div className="w-10 h-1 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto sm:hidden" />
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-slate-950 dark:text-white truncate">
                {activeSelectedClient.name}
              </h3>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => openEditClient(activeSelectedClient)}
                  className="min-h-[36px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Modifier
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedClient(null)}
                  className="min-h-[36px] px-3 rounded-xl text-xs font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Fermer
                </button>
              </div>
            </div>

            {activeSelectedClient.idPhotoDataUrl && (
              <button
                type="button"
                onClick={() => setPhotoPreviewUrl(activeSelectedClient.idPhotoDataUrl!)}
                className="relative group w-full rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 block"
                title="Agrandir la photo"
              >
                <img
                  src={activeSelectedClient.idPhotoDataUrl}
                  alt={`Pièce d'identité ${activeSelectedClient.name}`}
                  referrerPolicy="no-referrer"
                  className="w-full max-h-40 object-cover"
                />
                <span className="absolute bottom-2 right-2 px-2 py-1 rounded-lg bg-slate-950/75 text-white text-[11px] font-semibold inline-flex items-center gap-1">
                  <ZoomIn className="w-3.5 h-3.5" />
                  Agrandir
                </span>
              </button>
            )}

            {/* Statement Actions (PDF + WhatsApp) */}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  generateClientStatementPdf(
                    activeSelectedClient,
                    selectedClientTxs,
                    selectedClientAdjustments,
                    shop,
                    lang
                  )
                }
                className="flex-1 min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <FileDown className="w-4 h-4" />
                <span>{t(lang, 'clientStatementPdf')}</span>
              </button>
              <a
                href={buildClientStatementWhatsappUrl(activeSelectedClient, selectedClientTxs, shop)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 min-h-[38px] px-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs font-bold text-emerald-800 dark:text-emerald-300 flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <MessageCircle className="w-4 h-4" />
                <span>{t(lang, 'sendStatementWhatsapp')}</span>
              </a>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              <div className="py-2 flex justify-between gap-2">
                <span className="text-slate-500">Téléphone</span>
                <span className="font-semibold">{activeSelectedClient.phone || '—'}</span>
              </div>
              <div className="py-2 flex justify-between gap-2">
                <span className="text-slate-500">Localité</span>
                <span className="font-semibold">{activeSelectedClient.address || '—'}</span>
              </div>
              <div className="py-2 flex justify-between gap-2">
                <span className="text-slate-500">N° Pièce</span>
                <span className="font-mono font-semibold">{activeSelectedClient.idNumber || '—'}</span>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-300">
                  {activeSelectedClient.balanceXof > 0 ? (
                    <>
                      Client nous doit :{' '}
                      <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                        {formatXof(activeSelectedClient.balanceXof)}
                      </span>
                    </>
                  ) : activeSelectedClient.balanceXof < 0 ? (
                    <>
                      Nous devons :{' '}
                      <span className="font-mono font-bold text-red-700 dark:text-red-400">
                        {formatXof(Math.abs(activeSelectedClient.balanceXof))}
                      </span>
                    </>
                  ) : (
                    <>
                      Compte soldé : <span className="font-mono font-bold">0 FCFA</span>
                    </>
                  )}
                </p>
                {canSettleClients && activeSelectedClient.balanceXof !== 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const fullAbs = Math.round(Math.abs(activeSelectedClient.balanceXof));
                      recordClientSettlement(
                        activeSelectedClient.id,
                        -activeSelectedClient.balanceXof,
                        'Solde complet',
                        settleMethod
                      );
                      setSettleError(null);
                      setSettleAmount('');
                      setSettleConfirmNotice(
                        `Solde complet de ${formatXof(fullAbs)} enregistré. Compte à 0 FCFA.`
                      );
                    }}
                    className="text-xs font-bold text-emerald-700 dark:text-emerald-400 underline shrink-0"
                  >
                    Tout solder (0 FCFA)
                  </button>
                )}
              </div>

              {settleConfirmNotice && (
                <div className="px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex items-center justify-between gap-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                  <span className="flex items-center gap-1.5">
                    <Check className="w-4 h-4 shrink-0" />
                    <span>{settleConfirmNotice}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setSettleConfirmNotice(null)}
                    className="p-0.5 text-emerald-700 dark:text-emerald-400"
                    aria-label="Fermer confirmation"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {canSettleClients ? (
                <div className="space-y-2.5">
                  {activeSelectedClient.balanceXof !== 0 && (() => {
                    const isReceivable = activeSelectedClient.balanceXof > 0;
                    const debtAbs = Math.max(0, Math.round(Math.abs(activeSelectedClient.balanceXof)));
                    const debtEval = evaluateClientDebtPayment({
                      clientBalanceXof: activeSelectedClient.balanceXof,
                      paidInput: settleAmount,
                    });
                    const hasTypedAmount = settleAmount.trim() !== '';

                    return (
                      <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900 dark:text-white">
                            {isReceivable
                              ? 'Encaisser une partie ou tout le crédit'
                              : 'Payer une partie ou toute la dette'}
                          </span>
                          <div className="flex items-center gap-1">
                            {[0.25, 0.5, 0.75, 1].map((ratio) => {
                              const presetAmt =
                                ratio === 1 ? debtAbs : Math.max(1, Math.round(debtAbs * ratio));
                              return (
                                <button
                                  key={ratio}
                                  type="button"
                                  onClick={() => {
                                    setSettleError(null);
                                    setSettleConfirmNotice(null);
                                    setSettleAmount(String(presetAmt));
                                  }}
                                  className="min-h-[26px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 tabular-nums transition-colors"
                                >
                                  {ratio === 1 ? 'Max' : `${Math.round(ratio * 100)}%`}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {(settleError || debtEval.exceedsDebt) && (
                          <div className="flex items-center justify-between gap-2 text-xs font-semibold text-red-700 dark:text-red-400">
                            <span>{settleError || debtEval.errorMessage}</span>
                            {debtEval.exceedsDebt && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSettleError(null);
                                  setSettleAmount(String(debtEval.maxPayableXof));
                                }}
                                className="underline text-emerald-700 dark:text-emerald-400 shrink-0"
                              >
                                Mettre max
                              </button>
                            )}
                          </div>
                        )}

                        <div className="flex flex-wrap gap-2">
                          <select
                            aria-label="Canal de règlement"
                            value={settleMethod}
                            onChange={(e) => setSettleMethod(e.target.value as PaymentMethod)}
                            className="min-h-[40px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs sm:text-sm font-semibold"
                          >
                            {(['cash', 'orange_money', 'moov_money', 'bank'] as PaymentMethod[]).map((m) => (
                              <option key={m} value={m}>
                                {labelPaymentMethod(m, lang)}
                              </option>
                            ))}
                          </select>
                          <MoneyInput
                            value={settleAmount}
                            onValueChange={(val) => {
                              setSettleError(null);
                              setSettleConfirmNotice(null);
                              setSettleAmount(val);
                            }}
                            placeholder="Montant payé (FCFA)"
                            className={`flex-1 min-w-[130px] min-h-[40px] px-3 rounded-xl border font-mono text-sm font-semibold focus:outline-none transition-colors ${
                              debtEval.exceedsDebt
                                ? 'border-red-500 bg-red-50/70 dark:bg-red-950/30 text-red-900 dark:text-red-200'
                                : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-950 dark:text-white'
                            }`}
                          />
                          <button
                            type="button"
                            disabled={debtEval.exceedsDebt}
                            onClick={() => {
                              if (!debtEval.valid) {
                                setSettleError(
                                  debtEval.errorMessage || 'Veuillez saisir un montant valide.'
                                );
                                return;
                              }
                              setSettleError(null);
                              const isPartial = debtEval.remainingDebtXof > 0;
                              recordClientSettlement(
                                activeSelectedClient.id,
                                debtEval.signedDeltaXof,
                                isPartial
                                  ? `Règlement partiel (${formatXof(debtEval.paidAmountXof)})`
                                  : 'Solde complet',
                                settleMethod
                              );
                              setSettleAmount('');
                              setSettleConfirmNotice(
                                isPartial
                                  ? `Paiement partiel de ${formatXof(debtEval.paidAmountXof)} enregistré · Reste : ${formatXof(debtEval.remainingDebtXof)}.`
                                  : `Règlement de ${formatXof(debtEval.paidAmountXof)} enregistré · Compte soldé.`
                              );
                            }}
                            className="min-h-[40px] px-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-40 text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 whitespace-nowrap transition-colors"
                          >
                            <UserCheck className="w-4 h-4" />
                            <span>{isReceivable ? 'Encaisser' : 'Payer'}</span>
                          </button>
                        </div>

                        {hasTypedAmount && debtEval.valid && (
                          <p className="text-xs font-medium text-slate-600 dark:text-slate-300 font-mono tabular-nums">
                            {debtEval.remainingDebtXof > 0
                              ? `Reste après règlement : ${formatXof(debtEval.remainingDebtXof)}`
                              : 'Soldera entièrement la dette (0 FCFA restant)'}
                          </p>
                        )}
                      </div>
                    );
                  })()}

                  {/* Discrete Manual Balance Adjustment (without needing '-' key on mobile) */}
                  <div>
                    <button
                      type="button"
                      onClick={() => {
                        setShowManualAdjust(!showManualAdjust);
                        setManualError(null);
                      }}
                      className="text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 underline"
                    >
                      {showManualAdjust
                        ? 'Masquer ajustement manuel'
                        : 'Ajuster manuellement le solde (+/-)'}
                    </button>

                    {showManualAdjust && (
                      <div className="mt-2 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 space-y-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setManualSign('add')}
                            className={`min-h-[32px] px-2.5 rounded-lg text-xs font-bold border transition-colors ${
                              manualSign === 'add'
                                ? 'bg-indigo-600 text-white border-indigo-600 dark:bg-amber-400 dark:text-slate-950 dark:border-amber-400'
                                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            + Ajouter au solde client
                          </button>
                          <button
                            type="button"
                            onClick={() => setManualSign('reduce')}
                            className={`min-h-[32px] px-2.5 rounded-lg text-xs font-bold border transition-colors ${
                              manualSign === 'reduce'
                                ? 'bg-indigo-600 text-white border-indigo-600 dark:bg-amber-400 dark:text-slate-950 dark:border-amber-400'
                                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            - Déduire du solde client
                          </button>
                        </div>
                        {manualError && (
                          <p className="text-xs font-semibold text-red-700 dark:text-red-400">
                            {manualError}
                          </p>
                        )}
                        <div className="flex flex-wrap gap-2">
                          <MoneyInput
                            value={manualAmount}
                            onValueChange={(val) => {
                              setManualError(null);
                              setManualAmount(val);
                            }}
                            placeholder="Montant (FCFA)"
                            className="flex-1 min-w-[130px] min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const amt = parseLocaleNumber(manualAmount);
                              if (!Number.isFinite(amt) || amt <= 0) {
                                setManualError('Montant positif requis.');
                                return;
                              }
                              const signedAmt = manualSign === 'add' ? Math.round(amt) : -Math.round(amt);
                              setManualError(null);
                              recordClientSettlement(
                                activeSelectedClient.id,
                                signedAmt,
                                'Ajustement manuel',
                                settleMethod
                              );
                              setManualAmount('');
                              setShowManualAdjust(false);
                              setSettleConfirmNotice(
                                `Ajustement de ${signedAmt > 0 ? '+' : '-'}${formatXof(Math.abs(signedAmt))} appliqué.`
                              );
                            }}
                            className="min-h-[38px] px-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-slate-950 text-xs font-bold whitespace-nowrap"
                          >
                            Appliquer
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Give Field Advance (Avance terrain) */}
                  <div className="pt-2.5 mt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                    <p className="text-xs font-bold text-amber-800 dark:text-amber-400 flex items-center gap-1.5">
                      <Banknote className="w-3.5 h-3.5" />
                      <span>{t(lang, 'advanceGiveBtn')} (sortie caisse déductible au prochain achat)</span>
                    </p>
                    {advanceError && (
                      <p className="text-xs font-semibold text-red-700 dark:text-red-400">
                        {advanceError}
                      </p>
                    )}
                    <div className="flex flex-wrap gap-2">
                      <MoneyInput
                        value={advanceAmount}
                        onValueChange={(val) => {
                          setAdvanceError(null);
                          setAdvanceAmount(val);
                        }}
                        placeholder="Montant avance (FCFA)"
                        className="flex-1 min-w-[140px] min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm"
                      />
                      <input
                        type="text"
                        value={advanceNote}
                        onChange={(e) => setAdvanceNote(e.target.value)}
                        placeholder="Site / motif (ex : Kangaba)..."
                        className="flex-1 min-w-[130px] min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs sm:text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const amt = parseLocaleNumber(advanceAmount);
                          if (!Number.isFinite(amt) || amt <= 0) {
                            setAdvanceError('Montant d’avance positif requis.');
                            return;
                          }
                          setAdvanceError(null);
                          recordClientAdvance(
                            activeSelectedClient.id,
                            amt,
                            advanceNote.trim() || 'Avance terrain',
                            settleMethod
                          );
                          setAdvanceAmount('');
                          setAdvanceNote('');
                        }}
                        className="min-h-[38px] px-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold flex items-center gap-1 whitespace-nowrap shadow-xs transition-colors"
                      >
                        <Banknote className="w-3.5 h-3.5" />
                        <span>{t(lang, 'advanceGiveBtn')}</span>
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-400">
                  <Lock className="w-3.5 h-3.5" />
                  {t(lang, 'adminRequired')}
                </p>
              )}
            </div>

            {selectedClientAdjustments.length > 0 && (
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
                <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  Avances &amp; règlements directs
                </p>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-32 overflow-y-auto text-xs sm:text-sm">
                  {selectedClientAdjustments.slice(0, 8).map((adj) => (
                    <div key={adj.id} className="py-1.5 flex items-center justify-between gap-2">
                      <span className="truncate text-slate-700 dark:text-slate-300">
                        {adj.entryDate} · {adj.description}
                      </span>
                      <span className="font-mono font-bold tabular-nums shrink-0 text-amber-800 dark:text-amber-400">
                        {formatXof(adj.amountXof)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {selectedClientTxs.length > 0 && (
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
                <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  Dernières opérations
                </p>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-48 overflow-y-auto text-xs sm:text-sm">
                  {selectedClientTxs.slice(0, 8).map((tx) => {
                    const hasRemaining = tx.status === 'active' && tx.remainingXof > 0;
                    const isInlineOpen = txPayTargetId === tx.id;
                    const parsedInline = parseLocaleNumber(txPayAmount);
                    const isInlineOver =
                      txPayAmount.trim() !== '' &&
                      Number.isFinite(parsedInline) &&
                      parsedInline > tx.remainingXof;

                    return (
                      <div key={tx.id} className="py-2 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <span className="block truncate">
                              {tx.receiptNumber} · {tx.type === 'buy' ? 'Achat' : 'Vente'} ·{' '}
                              {formatGrams(tx.grossWeightGrams)}
                            </span>
                            {hasRemaining && (
                              <span className="block text-[11px] font-mono font-bold text-red-700 dark:text-red-400 tabular-nums">
                                Reste dû : {formatXof(tx.remainingXof)}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-mono font-bold tabular-nums">
                              {formatXof(tx.totalXof)}
                            </span>
                            {canSettleClients && hasRemaining && (
                              <button
                                type="button"
                                onClick={() => {
                                  setTxPayError(null);
                                  if (isInlineOpen) {
                                    setTxPayTargetId(null);
                                    setTxPayAmount('');
                                  } else {
                                    setTxPayTargetId(tx.id);
                                    setTxPayAmount('');
                                  }
                                }}
                                className="min-h-[28px] px-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold"
                              >
                                {isInlineOpen ? 'Fermer' : 'Régler'}
                              </button>
                            )}
                          </div>
                        </div>

                        {isInlineOpen && hasRemaining && (
                          <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-1.5">
                            {(txPayError || isInlineOver) && (
                              <p className="text-[11px] font-semibold text-red-700 dark:text-red-400">
                                {txPayError ||
                                  `Maximum : ${formatXof(tx.remainingXof)}.`}
                              </p>
                            )}
                            <div className="flex flex-wrap items-center gap-1.5">
                              <MoneyInput
                                value={txPayAmount}
                                onValueChange={(val) => {
                                  setTxPayError(null);
                                  setTxPayAmount(val);
                                }}
                                placeholder={`Partiel (max ${formatXof(tx.remainingXof)})`}
                                className="flex-1 min-w-[120px] min-h-[34px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-xs"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  setTxPayError(null);
                                  setTxPayAmount(String(Math.round(tx.remainingXof)));
                                }}
                                className="min-h-[34px] px-2 rounded-lg border border-slate-300 dark:border-slate-600 text-[11px] font-bold text-slate-700 dark:text-slate-200"
                              >
                                Max
                              </button>
                              <button
                                type="button"
                                disabled={isInlineOver}
                                onClick={() => {
                                  if (!Number.isFinite(parsedInline) || parsedInline <= 0) {
                                    setTxPayError('Montant positif requis.');
                                    return;
                                  }
                                  if (parsedInline > tx.remainingXof) {
                                    setTxPayError(`Maximum : ${formatXof(tx.remainingXof)}.`);
                                    return;
                                  }
                                  const applied = Math.round(parsedInline);
                                  recordTransactionPayment(tx.id, applied);
                                  setTxPayTargetId(null);
                                  setTxPayAmount('');
                                  setTxPayError(null);
                                  setSettleConfirmNotice(
                                    `Règlement de ${formatXof(applied)} enregistré sur ${tx.receiptNumber}.`
                                  );
                                }}
                                className="min-h-[34px] px-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-40 text-white text-[11px] font-bold"
                              >
                                Valider
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {canDeleteRecords && (
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
                {confirmDeleteId === activeSelectedClient.id ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="min-h-[36px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                    >
                      Garder
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        deleteClient(activeSelectedClient.id);
                        setConfirmDeleteId(null);
                        setSelectedClient(null);
                      }}
                      className="min-h-[36px] px-3 rounded-xl bg-red-700 text-white text-xs font-bold flex items-center gap-1.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Confirmer
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(activeSelectedClient.id)}
                    className="min-h-[36px] px-3 rounded-xl border border-red-200 dark:border-red-900 text-red-700 dark:text-red-400 text-xs font-bold flex items-center gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Supprimer fiche
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}
      {/* Full-size Photo Lightbox */}
      {photoPreviewUrl && (
        <div
          className="animate-backdrop-fade fixed inset-0 z-[60] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPhotoPreviewUrl(null)}
        >
          <div
            className="animate-modal-panel relative max-w-3xl max-h-[88dvh] flex flex-col items-end gap-2"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setPhotoPreviewUrl(null)}
              className="min-h-[38px] px-3 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold flex items-center gap-1.5"
              aria-label="Fermer l'image"
            >
              <X className="w-4 h-4" />
              <span>{t(lang, 'close')}</span>
            </button>
            <img
              src={photoPreviewUrl}
              alt="Aperçu pièce d'identité"
              referrerPolicy="no-referrer"
              className="max-w-full max-h-[80dvh] rounded-2xl object-contain border border-white/20 bg-slate-900"
            />
          </div>
        </div>
      )}
      {/* Duplicate Client Merge Modal */}
      {showMergeModal && (canDeleteRecords || canSettleClients) && (
        <div
          className="animate-backdrop-fade fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setShowMergeModal(false)}
        >
          <div
            className="animate-sheet-up sm:animate-modal-panel w-full sm:max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-2xl sm:rounded-2xl p-4 sm:p-5 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:pb-5 space-y-3.5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto sm:hidden" />
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <GitMerge className="w-5 h-5 text-indigo-600 dark:text-amber-400" />
                <h3 className="text-base font-bold text-slate-950 dark:text-white">
                  {t(lang, 'clientMergeTitle')}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowMergeModal(false)}
                aria-label={t(lang, 'close')}
                className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              {t(lang, 'clientMergeDesc')}
            </p>

            <div className="space-y-2.5">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Fiche doublon à absorber (supprimée)
                </label>
                <select
                  value={mergeSourceId}
                  onChange={(e) => {
                    const nextSrc = e.target.value;
                    setMergeSourceId(nextSrc);
                    if (nextSrc === mergeTargetId) {
                      const alt = clients.find((c) => c.id !== nextSrc);
                      if (alt) setMergeTargetId(alt.id);
                    }
                  }}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs sm:text-sm font-semibold"
                >
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({formatXof(c.balanceXof)})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  {t(lang, 'clientMergeTargetLabel')}
                </label>
                <select
                  value={mergeTargetId}
                  onChange={(e) => setMergeTargetId(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs sm:text-sm font-semibold"
                >
                  {clients
                    .filter((c) => c.id !== mergeSourceId)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({formatXof(c.balanceXof)})
                      </option>
                    ))}
                </select>
              </div>
            </div>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowMergeModal(false)}
                className="flex-1 min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-semibold"
              >
                {t(lang, 'cancel')}
              </button>
              <button
                type="button"
                disabled={!mergeSourceId || !mergeTargetId || mergeSourceId === mergeTargetId}
                onClick={() => {
                  if (!mergeSourceId || !mergeTargetId || mergeSourceId === mergeTargetId) return;
                  const target = clients.find((c) => c.id === mergeTargetId);
                  mergeClients(mergeSourceId, mergeTargetId);
                  setShowMergeModal(false);
                  setSelectedClient(null);
                  setSavedBanner(`Fusion effectuée vers ${target?.name || 'le contact conservé'}.`);
                  if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
                  savedTimerRef.current = setTimeout(() => setSavedBanner(null), 3500);
                }}
                className="flex-1 min-h-[42px] rounded-xl bg-indigo-600 hover:bg-indigo-700 dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-slate-950 text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 disabled:opacity-40"
              >
                <GitMerge className="w-4 h-4" />
                <span>{t(lang, 'clientMergeConfirmBtn')}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
