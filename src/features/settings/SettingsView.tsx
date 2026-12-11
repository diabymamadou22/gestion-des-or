import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  FileText,
  ImagePlus,
  KeyRound,
  Lock,
  Moon,
  Plus,
  ShieldCheck,
  Stamp,
  Sun,
  Trash2,
  UserCheck,
  Users,
  UserX,
} from 'lucide-react';
import { CompanyLogo } from '../../components/CompanyLogo';
import { PWAInstallButton } from '../../components/PWAInstallButton';
import { SyncSecurityView } from '../sync/SyncSecurityView';
import { useAppStore } from '../../store/useAppStore';
import type { A4InvoiceDesign, CurrencyCode, GoldUnit, Language, PrintFormat, UserRole } from '../../types/domain';
import { unsealPin } from '../../utils/cryptoPin';
import { t } from '../../utils/i18n';
import { A4_INVOICE_DESIGNS, normalizeA4InvoiceDesign } from '../../utils/invoiceDesigns';
import { getRoleLabel, hasPermission } from '../../utils/roles';
import { compressImageFile, parseLocaleNumber } from '../../utils/validation';

export function SettingsView() {
  const shop = useAppStore((s) => s.shop);
  const profile = useAppStore((s) => s.profile);
  const updateShopSettings = useAppStore((s) => s.updateShopSettings);
  const updateDailyRates = useAppStore((s) => s.updateDailyRates);
  const setA4InvoiceDesign = useAppStore((s) => s.setA4InvoiceDesign);
  const setTheme = useAppStore((s) => s.setTheme);
  const setLanguage = useAppStore((s) => s.setLanguage);
  const pinHash = useAppStore((s) => s.pinHash);
  const adminPinHash = useAppStore((s) => s.adminPinHash);
  const sealedPin = useAppStore((s) => s.sealedPin);
  const verifySecurityPin = useAppStore((s) => s.verifySecurityPin);
  const updateSecurityPin = useAppStore((s) => s.updateSecurityPin);
  const setAutoLockMinutes = useAppStore((s) => s.setAutoLockMinutes);
  const addTeamMember = useAppStore((s) => s.addTeamMember);
  const toggleTeamMemberActive = useAppStore((s) => s.toggleTeamMemberActive);
  const removeTeamMember = useAppStore((s) => s.removeTeamMember);
  const lockApp = useAppStore((s) => s.lockApp);

  const lang = profile.preferredLang;
  const isAdmin = hasPermission(profile.role, 'canManageShop');
  const canEditRates = hasPermission(profile.role, 'canEditRates');
  const canManagePins = hasPermission(profile.role, 'canManageTeamAndPins');
  const hasExistingPin = Boolean(pinHash || adminPinHash);
  const revealedPin = unsealPin(sealedPin);

  const [sectionTab, setSectionTab] = useState<'general' | 'sync'>('general');
  const [name, setName] = useState(shop.name);
  const [address, setAddress] = useState(shop.address);
  const [phone, setPhone] = useState(shop.phone);
  const [defaultCurrency, setDefaultCurrency] = useState<CurrencyCode>(shop.defaultCurrency);
  const [defaultUnit, setDefaultUnit] = useState<GoldUnit>(shop.defaultUnit);
  const [printFormat, setPrintFormat] = useState<PrintFormat>(shop.printFormat || 'a4');
  const [a4InvoiceDesign, setA4InvoiceDesignLocal] = useState<A4InvoiceDesign>(
    normalizeA4InvoiceDesign(shop.a4InvoiceDesign)
  );
  const [lossPercent, setLossPercent] = useState(String(shop.lossPercent));
  const [creditAlertDays, setCreditAlertDays] = useState(String(shop.creditAlertDays ?? 7));
  const [buy24kInput, setBuy24kInput] = useState(
    shop.buyPrice24kXof > 0 ? String(shop.buyPrice24kXof) : ''
  );
  const [sell24kInput, setSell24kInput] = useState(
    shop.sellPrice24kXof > 0 ? String(shop.sellPrice24kXof) : ''
  );
  const [alertThresholdInput, setAlertThresholdInput] = useState(
    shop.alertThresholdXof > 0 ? String(shop.alertThresholdXof) : ''
  );

  useEffect(() => {
    setName(shop.name);
    setAddress(shop.address);
    setPhone(shop.phone);
    setDefaultCurrency(shop.defaultCurrency);
    setDefaultUnit(shop.defaultUnit);
    setPrintFormat(shop.printFormat || 'a4');
    setA4InvoiceDesignLocal(normalizeA4InvoiceDesign(shop.a4InvoiceDesign));
    setLossPercent(String(shop.lossPercent));
    setCreditAlertDays(String(shop.creditAlertDays ?? 7));
    setBuy24kInput(shop.buyPrice24kXof > 0 ? String(shop.buyPrice24kXof) : '');
    setSell24kInput(shop.sellPrice24kXof > 0 ? String(shop.sellPrice24kXof) : '');
    setAlertThresholdInput(shop.alertThresholdXof > 0 ? String(shop.alertThresholdXof) : '');
  }, [
    shop.name,
    shop.address,
    shop.phone,
    shop.defaultCurrency,
    shop.defaultUnit,
    shop.printFormat,
    shop.a4InvoiceDesign,
    shop.lossPercent,
    shop.creditAlertDays,
    shop.buyPrice24kXof,
    shop.sellPrice24kXof,
    shop.alertThresholdXof,
  ]);

  const [saved, setSaved] = useState(false);
  const [shopError, setShopError] = useState<string | null>(null);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [stampError, setStampError] = useState<string | null>(null);
  const savedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [showActivePin, setShowActivePin] = useState(false);
  const [showCurrentPin, setShowCurrentPin] = useState(false);
  const [showNewPin, setShowNewPin] = useState(false);
  const [showConfirmPin, setShowConfirmPin] = useState(false);
  const [confirmDeletePin, setConfirmDeletePin] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);
  const [pinSuccess, setPinSuccess] = useState<string | null>(null);
  const currentPinInputRef = useRef<HTMLInputElement | null>(null);

  const [memberName, setMemberName] = useState('');
  const [memberPhone, setMemberPhone] = useState('');
  const [memberRole, setMemberRole] = useState<UserRole>('cashier');
  const [memberError, setMemberError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
    };
  }, []);

  const handleSaveShop = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    if (!name.trim()) {
      setShopError('Le nom du comptoir est obligatoire.');
      return;
    }
    setShopError(null);
    const parsedLoss = parseLocaleNumber(lossPercent);
    const parsedDays = parseLocaleNumber(creditAlertDays);
    updateShopSettings({
      name: name.trim(),
      address: address.trim(),
      phone: phone.trim(),
      defaultCurrency,
      defaultUnit,
      printFormat,
      a4InvoiceDesign,
      lossPercent: Math.min(50, Math.max(0, Number.isFinite(parsedLoss) ? parsedLoss : 0)),
      creditAlertDays: Math.min(365, Math.max(1, Math.round(Number.isFinite(parsedDays) ? parsedDays : 7))),
    });
    if (canEditRates) {
      const parsedBuy = parseLocaleNumber(buy24kInput);
      const parsedSell = parseLocaleNumber(sell24kInput);
      const parsedThreshold = parseLocaleNumber(alertThresholdInput);
      const nextBuy = Number.isFinite(parsedBuy) && parsedBuy >= 0 ? Math.round(parsedBuy) : shop.buyPrice24kXof;
      const nextSell = Number.isFinite(parsedSell) && parsedSell >= 0 ? Math.round(parsedSell) : shop.sellPrice24kXof;
      const nextThreshold = Number.isFinite(parsedThreshold) && parsedThreshold >= 0 ? Math.round(parsedThreshold) : 0;
      if (
        nextBuy !== shop.buyPrice24kXof ||
        nextSell !== shop.sellPrice24kXof ||
        nextThreshold !== shop.alertThresholdXof
      ) {
        updateDailyRates({
          buyPrice24kXof: nextBuy,
          sellPrice24kXof: nextSell,
          worldGoldUsdOz: shop.worldGoldUsdOz,
          usdToXof: shop.usdToXof,
          eurToXof: shop.eurToXof,
          marginPercent: shop.marginPercent,
          alertThresholdXof: nextThreshold,
        });
      }
    }
    setSaved(true);
    if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
    savedTimerRef.current = setTimeout(() => setSaved(false), 2000);
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !isAdmin) return;
    setLogoError(null);
    try {
      const compressed = await compressImageFile(file, 320, true);
      if (compressed.length > 340000) {
        const smaller = await compressImageFile(file, 220, false);
        if (smaller.length > 340000) {
          setLogoError('Logo trop volumineux. Choisissez une image plus légère.');
          return;
        }
        updateShopSettings({ logoDataUrl: smaller });
      } else {
        updateShopSettings({ logoDataUrl: compressed });
      }
      setSaved(true);
      if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
      savedTimerRef.current = setTimeout(() => setSaved(false), 2000);
    } catch {
      setLogoError('Impossible de charger ce logo.');
    }
  };

  const handleStampUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !isAdmin) return;
    setStampError(null);
    try {
      const compressed = await compressImageFile(file, 320, true);
      if (compressed.length > 340000) {
        const smaller = await compressImageFile(file, 220, false);
        if (smaller.length > 340000) {
          setStampError('Cachet trop volumineux. Choisissez une image plus légère.');
          return;
        }
        updateShopSettings({ stampDataUrl: smaller });
      } else {
        updateShopSettings({ stampDataUrl: compressed });
      }
      setSaved(true);
      if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
      savedTimerRef.current = setTimeout(() => setSaved(false), 2000);
    } catch {
      setStampError('Impossible de charger ce cachet.');
    }
  };

  const handleAddMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManagePins) return;
    const cleanName = memberName.trim();
    if (cleanName.length < 2) {
      setMemberError('Entrez au moins 2 caractères pour le nom.');
      return;
    }
    setMemberError(null);
    addTeamMember(cleanName, memberPhone.trim(), memberRole);
    setMemberName('');
    setMemberPhone('');
    setMemberRole('cashier');
  };

  const handleSelectA4Design = (design: A4InvoiceDesign) => {
    if (!isAdmin) return;
    setA4InvoiceDesignLocal(design);
    setA4InvoiceDesign(design);
    setSaved(true);
    if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
    savedTimerRef.current = setTimeout(() => setSaved(false), 2000);
  };

  const handleUpdateSecurityPin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManagePins) return;
    setPinError(null);
    setPinSuccess(null);

    if (hasExistingPin && !verifySecurityPin(currentPin)) {
      setPinError('Code actuel incorrect.');
      return;
    }
    if (!/^\d{4,8}$/.test(newPin)) {
      setPinError('Le nouveau code doit contenir 4 à 8 chiffres.');
      return;
    }
    if (newPin !== confirmPin) {
      setPinError('La confirmation ne correspond pas au nouveau code.');
      return;
    }

    const wasExisting = hasExistingPin;
    updateSecurityPin({ newPin });
    setCurrentPin('');
    setNewPin('');
    setConfirmPin('');
    setShowActivePin(false);
    setShowCurrentPin(false);
    setShowNewPin(false);
    setShowConfirmPin(false);
    setConfirmDeletePin(false);
    setPinSuccess(wasExisting ? 'Mot de passe modifié.' : 'Mot de passe créé et activé.');
  };

  const handleDeleteSecurityPin = () => {
    if (!canManagePins || !hasExistingPin) return;
    setPinError(null);
    setPinSuccess(null);

    if (currentPin.length > 0 && !verifySecurityPin(currentPin)) {
      setPinError('Code actuel incorrect.');
      setConfirmDeletePin(false);
      return;
    }

    updateSecurityPin({ newPin: null });
    setCurrentPin('');
    setNewPin('');
    setConfirmPin('');
    setShowActivePin(false);
    setShowCurrentPin(false);
    setShowNewPin(false);
    setShowConfirmPin(false);
    setConfirmDeletePin(false);
    setPinSuccess('Mot de passe supprimé.');
  };

  const handleToggleLock = (target: 'pinEnabled' | 'adminPinEnabled', nextValue: boolean) => {
    if (!canManagePins) return;
    setPinError(null);
    setPinSuccess(null);

    if (nextValue && !hasExistingPin) {
      setPinError('Définissez d’abord un code de sécurité à 4–8 chiffres ci-dessous.');
      return;
    }

    if (!nextValue && hasExistingPin) {
      if (!currentPin || !verifySecurityPin(currentPin)) {
        setPinError('Saisissez votre code actuel pour désactiver cette protection.');
        currentPinInputRef.current?.focus();
        return;
      }
      setCurrentPin('');
    }

    updateSecurityPin(
      target === 'pinEnabled' ? { pinEnabled: nextValue } : { adminPinEnabled: nextValue }
    );
    setPinSuccess(
      nextValue ? 'Protection activée.' : 'Protection désactivée.'
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-xl w-full sm:w-fit">
        <button
          type="button"
          onClick={() => setSectionTab('general')}
          className={`flex-1 sm:flex-initial min-h-[38px] px-4 rounded-lg text-xs sm:text-sm font-bold whitespace-nowrap transition-colors ${
            sectionTab === 'general'
              ? 'bg-indigo-600 text-white shadow-sm dark:bg-amber-400 dark:text-slate-950'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
          }`}
        >
          {t(lang, 'settingsTabGeneral')}
        </button>
        <button
          type="button"
          onClick={() => setSectionTab('sync')}
          className={`flex-1 sm:flex-initial min-h-[38px] px-4 rounded-lg text-xs sm:text-sm font-bold whitespace-nowrap transition-colors ${
            sectionTab === 'sync'
              ? 'bg-indigo-600 text-white shadow-sm dark:bg-amber-400 dark:text-slate-950'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
          }`}
        >
          {t(lang, 'settingsTabSync')}
        </button>
      </div>

      <div key={sectionTab} className="animate-page-enter">
        {sectionTab === 'sync' ? (
          <SyncSecurityView />
        ) : (
        <>
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-start">
        {/* Shop Info */}
        <form
          onSubmit={handleSaveShop}
          className="md:col-span-7 p-3.5 sm:p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-950 dark:text-white">
              Informations du comptoir (Factures &amp; Reçus)
            </h2>
            {!isAdmin ? (
              <span className="flex items-center gap-1 text-xs font-semibold text-amber-800 dark:text-amber-400 shrink-0">
                <Lock className="w-3.5 h-3.5" />
                Patron requis
              </span>
            ) : (
              saved && (
                <span className="animate-pop-in text-xs font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                  Enregistré
                </span>
              )
            )}
          </div>

          {shopError && (
            <p className="text-xs font-bold text-red-700 dark:text-red-400">{shopError}</p>
          )}

          {/* Company Logo Upload & Preview */}
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-3 min-w-0">
              <CompanyLogo
                name={name || shop.name}
                logoDataUrl={shop.logoDataUrl}
                size="md"
              />
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                  Logo de l&apos;entreprise
                </p>
                <p className="text-xs text-slate-500">
                  Affiché sur vos factures et PDF
                </p>
                {logoError && (
                  <p className="text-xs font-semibold text-red-700 dark:text-red-400 mt-0.5">
                    {logoError}
                  </p>
                )}
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <label
                className={`min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5 whitespace-nowrap ${
                  isAdmin
                    ? 'cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-700'
                    : 'opacity-50 pointer-events-none'
                }`}
              >
                <ImagePlus className="w-4 h-4 text-indigo-600 dark:text-amber-400" />
                <span>{shop.logoDataUrl ? 'Changer' : 'Importer logo'}</span>
                <input
                  type="file"
                  disabled={!isAdmin}
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  onChange={handleLogoUpload}
                  className="hidden"
                />
              </label>
              {isAdmin && shop.logoDataUrl && (
                <button
                  type="button"
                  onClick={() => updateShopSettings({ logoDataUrl: '' })}
                  title="Revenir au monogramme par défaut"
                  className="min-h-[38px] min-w-[38px] rounded-xl border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 flex items-center justify-center hover:bg-red-50 dark:hover:bg-red-950/30"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-12 h-12 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 flex items-center justify-center overflow-hidden shrink-0">
                {shop.stampDataUrl ? (
                  <img
                    src={shop.stampDataUrl}
                    alt={t(lang, 'stampLabel')}
                    className="w-full h-full object-contain p-1"
                  />
                ) : (
                  <Stamp className="w-5 h-5 text-slate-400" />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                  {t(lang, 'stampLabel')}
                </p>
                <p className="text-xs text-slate-500">
                  {t(lang, 'stampDesc')}
                </p>
                {stampError && (
                  <p className="text-xs font-semibold text-red-700 dark:text-red-400 mt-0.5">
                    {stampError}
                  </p>
                )}
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <label
                className={`min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5 whitespace-nowrap ${
                  isAdmin
                    ? 'cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-700'
                    : 'opacity-50 pointer-events-none'
                }`}
              >
                <Stamp className="w-4 h-4 text-indigo-600 dark:text-amber-400" />
                <span>{shop.stampDataUrl ? t(lang, 'lotPhotoChange') : t(lang, 'stampUploadBtn')}</span>
                <input
                  type="file"
                  disabled={!isAdmin}
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  onChange={handleStampUpload}
                  className="hidden"
                />
              </label>
              {isAdmin && shop.stampDataUrl && (
                <button
                  type="button"
                  onClick={() => updateShopSettings({ stampDataUrl: '' })}
                  title={t(lang, 'stampRemoveBtn')}
                  className="min-h-[38px] min-w-[38px] rounded-xl border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 flex items-center justify-center hover:bg-red-50 dark:hover:bg-red-950/30"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
              Nom du comptoir
            </label>
            <input
              type="text"
              required
              disabled={!isAdmin}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm disabled:opacity-60"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Ville / Adresse
              </label>
              <input
                type="text"
                disabled={!isAdmin}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm disabled:opacity-60"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Téléphone
              </label>
              <input
                type="tel"
                disabled={!isAdmin}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm disabled:opacity-60"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Devise
              </label>
              <select
                disabled={!isAdmin}
                value={defaultCurrency}
                onChange={(e) => setDefaultCurrency(e.target.value as CurrencyCode)}
                className="w-full min-h-[40px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm disabled:opacity-60"
              >
                <option value="XOF">FCFA</option>
                <option value="USD">USD</option>
                <option value="EUR">EUR</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Unité
              </label>
              <select
                disabled={!isAdmin}
                value={defaultUnit}
                onChange={(e) => setDefaultUnit(e.target.value as GoldUnit)}
                className="w-full min-h-[40px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm disabled:opacity-60"
              >
                <option value="g">Gramme (g)</option>
                <option value="kg">Kg</option>
                <option value="oz">Once</option>
                <option value="tola">Tola</option>
                <option value="mithqal">Mithqal</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Impression
              </label>
              <select
                disabled={!isAdmin}
                value={printFormat}
                onChange={(e) => setPrintFormat(e.target.value as PrintFormat)}
                className="w-full min-h-[40px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm disabled:opacity-60"
              >
                <option value="a4">{t(lang, 'printA4')}</option>
                <option value="thermal">{t(lang, 'printThermal')}</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Perte (%)
              </label>
              <input
                type="number"
                step="0.1"
                min="0"
                max="50"
                disabled={!isAdmin}
                value={lossPercent}
                onChange={(e) => setLossPercent(e.target.value)}
                className="w-full min-h-[40px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm disabled:opacity-60"
              />
            </div>
          </div>

          {/* A4 Invoice Design Picker */}
          <div className="pt-1 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                <FileText className="w-3.5 h-3.5 text-indigo-600 dark:text-amber-400" />
                <span>Modèle de facture A4 (Aperçu &amp; PDF)</span>
              </label>
              <span className="text-[11px] font-semibold text-slate-500">4 designs</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {A4_INVOICE_DESIGNS.map((design) => {
                const selected = a4InvoiceDesign === design.id;
                const accentBgClass =
                  design.id === 'classic'
                    ? 'bg-slate-900'
                    : design.id === 'royal_gold'
                    ? 'bg-amber-600'
                    : design.id === 'modern_minimal'
                    ? 'bg-indigo-600'
                    : 'bg-slate-800';
                const headerPreviewClass =
                  design.id === 'classic'
                    ? 'bg-white border-b border-slate-900'
                    : design.id === 'royal_gold'
                    ? 'bg-slate-950 border-b-2 border-amber-500'
                    : design.id === 'modern_minimal'
                    ? 'bg-indigo-50 border-b border-indigo-200'
                    : 'bg-slate-100 border-b-2 border-slate-900';
                const surfacePreviewClass =
                  design.id === 'classic'
                    ? 'bg-slate-100'
                    : design.id === 'royal_gold'
                    ? 'bg-amber-100'
                    : design.id === 'modern_minimal'
                    ? 'bg-indigo-100'
                    : 'bg-slate-200';
                return (
                  <button
                    key={design.id}
                    type="button"
                    disabled={!isAdmin}
                    onClick={() => handleSelectA4Design(design.id)}
                    className={`p-2.5 rounded-xl border text-left transition-all flex items-start gap-2.5 disabled:opacity-60 ${
                      selected
                        ? 'border-indigo-600 dark:border-amber-400 bg-indigo-50/70 dark:bg-amber-500/10 ring-1 ring-indigo-600/30 dark:ring-amber-400/30'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/50 hover:border-slate-300 dark:hover:border-slate-600'
                    }`}
                  >
                    {/* Mini A4 page wireframe preview */}
                    <div className="w-10 h-13 shrink-0 rounded border border-slate-300 bg-white overflow-hidden shadow-2xs flex flex-col">
                      <div className={`h-3.5 px-1 flex items-center justify-between ${headerPreviewClass}`}>
                        <span className={`w-2 h-2 rounded-xs ${accentBgClass}`} />
                        <span className={`w-3 h-1 rounded-xs ${accentBgClass}`} />
                      </div>
                      <div className="p-1 space-y-1 flex-1">
                        <div className={`h-1.5 w-full rounded-xs ${surfacePreviewClass}`} />
                        <div className="h-1 w-4/5 bg-slate-200 rounded-xs" />
                        <div className="h-1 w-3/5 bg-slate-200 rounded-xs" />
                      </div>
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-bold text-slate-950 dark:text-white truncate">
                          {design.labels[lang]}
                        </span>
                        {selected && (
                          <Check className="w-3.5 h-3.5 shrink-0 text-indigo-600 dark:text-amber-400" />
                        )}
                      </div>
                      <p className="text-[11px] leading-snug text-slate-500 dark:text-slate-400 mt-0.5">
                        {design.descriptions[lang]}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
              {t(lang, 'overdueCreditsLabel')}
            </label>
            <input
              type="number"
              min="1"
              max="365"
              disabled={!isAdmin}
              value={creditAlertDays}
              onChange={(e) => setCreditAlertDays(e.target.value)}
              className="w-full sm:w-48 min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm disabled:opacity-60"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Achat 24K (FCFA/g)
              </label>
              <input
                type="number"
                min="0"
                disabled={!isAdmin || !canEditRates}
                value={buy24kInput}
                onChange={(e) => setBuy24kInput(e.target.value)}
                placeholder="Ex: 52000"
                className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm disabled:opacity-60"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Vente 24K (FCFA/g)
              </label>
              <input
                type="number"
                min="0"
                disabled={!isAdmin || !canEditRates}
                value={sell24kInput}
                onChange={(e) => setSell24kInput(e.target.value)}
                placeholder="Ex: 55000"
                className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm disabled:opacity-60"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Seuil alerte 24K
              </label>
              <input
                type="number"
                min="0"
                disabled={!isAdmin || !canEditRates}
                value={alertThresholdInput}
                onChange={(e) => setAlertThresholdInput(e.target.value)}
                placeholder="0"
                className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm disabled:opacity-60"
              />
            </div>
          </div>

          {isAdmin && (
            <button
              type="submit"
              className="w-full min-h-[44px] rounded-xl bg-indigo-600 hover:bg-indigo-700 dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-slate-950 font-bold text-sm whitespace-nowrap shadow-xs transition-colors"
            >
              Enregistrer les informations
            </button>
          )}
        </form>

        {/* Right Column: Display, Language, Install & Security Code */}
        <div className="md:col-span-5 space-y-3">
          <div className="p-3.5 sm:p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
            <h2 className="text-base font-bold text-slate-950 dark:text-white">
              Écran, Langue &amp; Application
            </h2>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                Thème d&apos;affichage
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setTheme('daylight')}
                  className={`min-h-[42px] rounded-xl border text-xs sm:text-sm font-bold flex items-center justify-center gap-2 whitespace-nowrap transition-all active:scale-[0.97] ${
                    profile.theme === 'daylight'
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                      : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <Sun className="w-4 h-4" />
                  Jour (Clair)
                </button>
                <button
                  type="button"
                  onClick={() => setTheme('dark')}
                  className={`min-h-[42px] rounded-xl border text-xs sm:text-sm font-bold flex items-center justify-center gap-2 whitespace-nowrap transition-all active:scale-[0.97] ${
                    profile.theme === 'dark'
                      ? 'bg-amber-400 text-slate-950 border-amber-400 shadow-sm'
                      : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <Moon className="w-4 h-4" />
                  Nuit (Sombre)
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                Langue de l&apos;application
              </label>
              <select
                value={profile.preferredLang}
                onChange={(e) => setLanguage(e.target.value as Language)}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold"
              >
                <option value="fr">Français (Mali)</option>
                <option value="bm">Bamanankan</option>
                <option value="en">English</option>
              </select>
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
              <div>
                <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
                  Installer sur téléphone / PC
                </p>
                <p className="text-xs text-slate-500">
                  Fonctionne même sans connexion internet
                </p>
              </div>
              <PWAInstallButton showInstalledStatus />
            </div>
          </div>

          {/* Security & Masked PIN Settings Card */}
          <div className="p-3.5 sm:p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-amber-100 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-base font-bold text-slate-950 dark:text-white truncate">
                    Sécurité &amp; Code d&apos;accès
                  </h2>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <p className="text-[11px] text-slate-500">
                      Code actif :{' '}
                      <span className="font-mono tracking-widest text-slate-800 dark:text-slate-200 font-bold">
                        {hasExistingPin
                          ? showActivePin
                            ? revealedPin ?? 'Masqué (code personnalisé)'
                            : '•'.repeat(profile.pinLength || 5)
                          : 'Non défini'}
                      </span>
                    </p>
                    {hasExistingPin && canManagePins && (
                      <button
                        type="button"
                        onClick={() => setShowActivePin((prev) => !prev)}
                        aria-label={showActivePin ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                        title={showActivePin ? 'Masquer le mot de passe' : 'Voir le mot de passe'}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
                      >
                        {showActivePin ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                        <span>{showActivePin ? 'Masquer' : 'Voir'}</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {profile.pinEnabled && pinHash && (
                <button
                  type="button"
                  onClick={lockApp}
                  className="min-h-[34px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5 whitespace-nowrap hover:bg-slate-100 dark:hover:bg-slate-700"
                >
                  <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  <span>Verrouiller</span>
                </button>
              )}
            </div>

            {!canManagePins ? (
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 flex items-center gap-2 text-xs font-semibold text-amber-900 dark:text-amber-300">
                <Lock className="w-4 h-4 shrink-0" />
                <span>Seul le Patron (Admin) peut modifier le code de sécurité.</span>
              </div>
            ) : (
              <>
                <div className="space-y-2 pt-1">
                  <label className="flex items-center justify-between gap-3 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 cursor-pointer">
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      Verrouiller l&apos;application au démarrage
                    </span>
                    <input
                      type="checkbox"
                      checked={Boolean(profile.pinEnabled)}
                      onChange={(e) => handleToggleLock('pinEnabled', e.target.checked)}
                      className="w-4 h-4 accent-indigo-600 dark:accent-amber-400 rounded cursor-pointer"
                    />
                  </label>

                  <label className="flex items-center justify-between gap-3 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 cursor-pointer">
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      Protéger l&apos;accès Patron et les paramètres
                    </span>
                    <input
                      type="checkbox"
                      checked={Boolean(profile.adminPinEnabled)}
                      onChange={(e) => handleToggleLock('adminPinEnabled', e.target.checked)}
                      className="w-4 h-4 accent-indigo-600 dark:accent-amber-400 rounded cursor-pointer"
                    />
                  </label>

                  <div className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                        {t(lang, 'autoLockLabel')}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {t(lang, 'autoLockDesc')}
                      </p>
                    </div>
                    <select
                      aria-label={t(lang, 'autoLockLabel')}
                      value={profile.autoLockMinutes ?? 0}
                      onChange={(e) => setAutoLockMinutes(Number(e.target.value))}
                      className="min-h-[34px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold shrink-0"
                    >
                      <option value={0}>{t(lang, 'autoLockOff')}</option>
                      <option value={2}>2 {t(lang, 'autoLockMinutesSuffix')}</option>
                      <option value={5}>5 {t(lang, 'autoLockMinutesSuffix')}</option>
                      <option value={15}>15 {t(lang, 'autoLockMinutesSuffix')}</option>
                      <option value={30}>30 {t(lang, 'autoLockMinutesSuffix')}</option>
                    </select>
                  </div>
                </div>

                <form onSubmit={handleUpdateSecurityPin} className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                      <KeyRound className="w-3.5 h-3.5 text-indigo-600 dark:text-amber-400" />
                      {hasExistingPin ? 'Modifier le mot de passe' : 'Créer un mot de passe'}
                    </span>
                    <span className="text-[11px] text-slate-500">4 à 8 chiffres</span>
                  </div>

                  {hasExistingPin && (
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                        Code actuel
                      </label>
                      <div className="relative">
                        <input
                          ref={currentPinInputRef}
                          type={showCurrentPin ? 'text' : 'password'}
                          inputMode="numeric"
                          maxLength={8}
                          autoComplete="off"
                          value={currentPin}
                          onChange={(e) => {
                            setCurrentPin(e.target.value.replace(/\D/g, '').slice(0, 8));
                            setPinError(null);
                          }}
                          placeholder="•••••"
                          className="w-full min-h-[40px] pl-3 pr-10 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm tracking-[0.28em]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowCurrentPin((prev) => !prev)}
                          aria-label={showCurrentPin ? 'Masquer le code actuel' : 'Afficher le code actuel'}
                          className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white"
                        >
                          {showCurrentPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                        Nouveau code
                      </label>
                      <div className="relative">
                        <input
                          type={showNewPin ? 'text' : 'password'}
                          inputMode="numeric"
                          maxLength={8}
                          autoComplete="new-password"
                          value={newPin}
                          onChange={(e) => {
                            setNewPin(e.target.value.replace(/\D/g, '').slice(0, 8));
                            setPinError(null);
                          }}
                          placeholder="•••••"
                          className="w-full min-h-[40px] pl-3 pr-10 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm tracking-[0.28em]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowNewPin((prev) => !prev)}
                          aria-label={showNewPin ? 'Masquer le nouveau code' : 'Afficher le nouveau code'}
                          className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white"
                        >
                          {showNewPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                        Confirmer le code
                      </label>
                      <div className="relative">
                        <input
                          type={showConfirmPin ? 'text' : 'password'}
                          inputMode="numeric"
                          maxLength={8}
                          autoComplete="new-password"
                          value={confirmPin}
                          onChange={(e) => {
                            setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 8));
                            setPinError(null);
                          }}
                          placeholder="•••••"
                          className="w-full min-h-[40px] pl-3 pr-10 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm tracking-[0.28em]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmPin((prev) => !prev)}
                          aria-label={showConfirmPin ? 'Masquer la confirmation' : 'Afficher la confirmation'}
                          className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white"
                        >
                          {showConfirmPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                  </div>

                  {pinError && (
                    <p className="text-xs font-bold text-red-700 dark:text-red-400">{pinError}</p>
                  )}
                  {pinSuccess && (
                    <p className="flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>{pinSuccess}</span>
                    </p>
                  )}

                  <button
                    type="submit"
                    className="w-full min-h-[40px] rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-slate-950 font-bold text-xs sm:text-sm transition-colors"
                  >
                    {hasExistingPin ? 'Enregistrer le nouveau mot de passe' : 'Enregistrer le mot de passe'}
                  </button>

                  {hasExistingPin && (
                    !confirmDeletePin ? (
                      <button
                        type="button"
                        onClick={() => {
                          setPinError(null);
                          setPinSuccess(null);
                          setConfirmDeletePin(true);
                        }}
                        className="w-full min-h-[38px] rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/60 dark:bg-red-950/20 hover:bg-red-100/70 dark:hover:bg-red-950/40 text-red-700 dark:text-red-400 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Supprimer le mot de passe</span>
                      </button>
                    ) : (
                      <div className="p-2.5 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/80 dark:bg-red-950/30 space-y-2">
                        <p className="text-[11px] font-semibold text-red-800 dark:text-red-300">
                          Supprimer le mot de passe désactivera le verrouillage au démarrage et la protection Patron.
                        </p>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmDeletePin(false)}
                            className="min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-700"
                          >
                            Annuler
                          </button>
                          <button
                            type="button"
                            onClick={handleDeleteSecurityPin}
                            className="min-h-[36px] rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold"
                          >
                            Confirmer la suppression
                          </button>
                        </div>
                      </div>
                    )
                  )}
                </form>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Counter Team Members Management Card */}
      {canManagePins && (
        <div className="p-3.5 sm:p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                <Users className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-bold text-slate-950 dark:text-white truncate">
                  {t(lang, 'teamSectionTitle')} ({shop.teamMembers?.length ?? 0})
                </h2>
              </div>
            </div>
          </div>

          <form onSubmit={handleAddMember} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
            <input
              type="text"
              required
              value={memberName}
              onChange={(e) => {
                setMemberName(e.target.value);
                setMemberError(null);
              }}
              placeholder={t(lang, 'teamMemberNamePlaceholder')}
              className="sm:col-span-4 min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
            <input
              type="tel"
              value={memberPhone}
              onChange={(e) => setMemberPhone(e.target.value)}
              placeholder={t(lang, 'teamMemberPhonePlaceholder')}
              className="sm:col-span-3 min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono"
            />
            <select
              aria-label={t(lang, 'switchRoleBtn')}
              value={memberRole}
              onChange={(e) => setMemberRole(e.target.value as UserRole)}
              className="sm:col-span-3 min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs sm:text-sm font-semibold"
            >
              <option value="cashier">{getRoleLabel('cashier', lang, true)}</option>
              <option value="weigher">{getRoleLabel('weigher', lang, true)}</option>
              <option value="manager">{getRoleLabel('manager', lang, true)}</option>
              <option value="admin">{getRoleLabel('admin', lang, true)}</option>
            </select>
            <button
              type="submit"
              className="sm:col-span-2 min-h-[40px] px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-slate-950 text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>{t(lang, 'teamAddBtn')}</span>
            </button>
          </form>

          {memberError && (
            <p className="text-xs font-bold text-red-700 dark:text-red-400">{memberError}</p>
          )}

          {!shop.teamMembers || shop.teamMembers.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-1">
              {t(lang, 'teamEmptyHint')}
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {shop.teamMembers.map((member) => (
                <div
                  key={member.uid}
                  className="py-2 flex flex-wrap items-center justify-between gap-2 text-sm"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={`font-bold truncate ${
                          member.active
                            ? 'text-slate-950 dark:text-white'
                            : 'text-slate-400 line-through'
                        }`}
                      >
                        {member.name}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                        {getRoleLabel(member.role, lang, true)}
                      </span>
                    </div>
                    {member.phone && (
                      <p className="text-xs font-mono text-slate-500 mt-0.5">{member.phone}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleTeamMemberActive(member.uid)}
                      className={`min-h-[34px] px-2.5 rounded-lg border text-xs font-bold flex items-center gap-1 whitespace-nowrap ${
                        member.active
                          ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                          : 'border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {member.active ? (
                        <UserCheck className="w-3.5 h-3.5" />
                      ) : (
                        <UserX className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {member.active ? t(lang, 'teamActiveLabel') : t(lang, 'teamInactiveLabel')}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => removeTeamMember(member.uid)}
                      aria-label={t(lang, 'deleteLabel')}
                      title={t(lang, 'deleteLabel')}
                      className="min-h-[34px] min-w-[34px] rounded-lg border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 flex items-center justify-center"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
        </>
        )}
      </div>
    </div>
  );
}
