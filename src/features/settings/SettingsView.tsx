import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  ImagePlus,
  Lock,
  Moon,
  Plus,
  ShieldCheck,
  Sun,
  Trash2,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { CompanyLogo } from '../../components/CompanyLogo';
import { PWAInstallButton } from '../../components/PWAInstallButton';
import { useAppStore } from '../../store/useAppStore';
import type { CurrencyCode, GoldUnit, Language, PrintFormat, UserRole } from '../../types/domain';
import { t } from '../../utils/i18n';
import {
  ASSIGNABLE_ROLES,
  getRoleDefinition,
  getRoleLabel,
  hasPermission,
  normalizeUserRole,
  requiresAdminPinToSwitch,
  ROLE_DEFINITIONS,
} from '../../utils/roles';
import { compressImageFile, parseLocaleNumber } from '../../utils/validation';
import { SyncSecurityView } from '../sync/SyncSecurityView';

export function SettingsView() {
  const shop = useAppStore((s) => s.shop);
  const profile = useAppStore((s) => s.profile);
  const updateShopSettings = useAppStore((s) => s.updateShopSettings);
  const setTheme = useAppStore((s) => s.setTheme);
  const setLanguage = useAppStore((s) => s.setLanguage);
  const setPinCode = useAppStore((s) => s.setPinCode);
  const unlockWithPin = useAppStore((s) => s.unlockWithPin);
  const lockApp = useAppStore((s) => s.lockApp);
  const setAdminPinCode = useAppStore((s) => s.setAdminPinCode);
  const verifyAdminPin = useAppStore((s) => s.verifyAdminPin);
  const setRolePreview = useAppStore((s) => s.setRolePreview);
  const setRoleModalOpen = useAppStore((s) => s.setRoleModalOpen);
  const switchActiveMember = useAppStore((s) => s.switchActiveMember);
  const addTeamMember = useAppStore((s) => s.addTeamMember);
  const toggleTeamMemberActive = useAppStore((s) => s.toggleTeamMemberActive);
  const removeTeamMember = useAppStore((s) => s.removeTeamMember);

  const lang = profile.preferredLang;
  const isAdmin = hasPermission(profile.role, 'canManageShop');
  const canManageTeam = hasPermission(profile.role, 'canManageTeamAndPins');
  const activeRoleDef = getRoleDefinition(profile.role);

  const [name, setName] = useState(shop.name);
  const [address, setAddress] = useState(shop.address);
  const [phone, setPhone] = useState(shop.phone);
  const [defaultCurrency, setDefaultCurrency] = useState<CurrencyCode>(shop.defaultCurrency);
  const [defaultUnit, setDefaultUnit] = useState<GoldUnit>(shop.defaultUnit);
  const [printFormat, setPrintFormat] = useState<PrintFormat>(shop.printFormat || 'a4');
  const [lossPercent, setLossPercent] = useState(String(shop.lossPercent));

  useEffect(() => {
    setName(shop.name);
    setAddress(shop.address);
    setPhone(shop.phone);
    setDefaultCurrency(shop.defaultCurrency);
    setDefaultUnit(shop.defaultUnit);
    setPrintFormat(shop.printFormat || 'a4');
    setLossPercent(String(shop.lossPercent));
  }, [
    shop.name,
    shop.address,
    shop.phone,
    shop.defaultCurrency,
    shop.defaultUnit,
    shop.printFormat,
    shop.lossPercent,
  ]);

  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [currentAdminPin, setCurrentAdminPin] = useState('');
  const [newAdminPin, setNewAdminPin] = useState('');
  const [adminPinManageError, setAdminPinManageError] = useState<string | null>(null);

  const [showAdminPinModal, setShowAdminPinModal] = useState(false);
  const [pendingMemberUid, setPendingMemberUid] = useState<string | null>(null);
  const [adminPinInput, setAdminPinInput] = useState('');
  const [adminPinError, setAdminPinError] = useState<string | null>(null);

  const [showAddMember, setShowAddMember] = useState(false);
  const [empName, setEmpName] = useState('');
  const [empPhone, setEmpPhone] = useState('');
  const [empRole, setEmpRole] = useState<UserRole | ''>('');
  const [saved, setSaved] = useState(false);
  const [shopError, setShopError] = useState<string | null>(null);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [settingsTab, setSettingsTab] = useState<'shop' | 'team' | 'sync'>('shop');
  const savedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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
    updateShopSettings({
      name: name.trim(),
      address: address.trim(),
      phone: phone.trim(),
      defaultCurrency,
      defaultUnit,
      printFormat,
      lossPercent: Math.min(50, Math.max(0, Number.isFinite(parsedLoss) ? parsedLoss : 0)),
    });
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

  const handleSetPin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setPinError(null);
    if (profile.pinEnabled && !unlockWithPin(currentPin)) {
      setPinError('Code PIN actuel incorrect.');
      return;
    }
    if (!/^\d{4}$/.test(newPin)) {
      setPinError('Entrez un nouveau code à 4 chiffres.');
      return;
    }
    setPinCode(newPin);
    setCurrentPin('');
    setNewPin('');
  };

  const handleRemovePin = () => {
    if (!isAdmin) return;
    setPinError(null);
    if (profile.pinEnabled && !unlockWithPin(currentPin)) {
      setPinError('Entrez votre code PIN actuel pour le retirer.');
      return;
    }
    setPinCode(null);
    setCurrentPin('');
    setNewPin('');
  };

  const handleSetAdminPin = (e: React.FormEvent) => {
    e.preventDefault();
    setAdminPinManageError(null);
    if (profile.adminPinEnabled && !verifyAdminPin(currentAdminPin)) {
      setAdminPinManageError('Code PIN Patron actuel incorrect.');
      return;
    }
    if (!/^\d{4}$/.test(newAdminPin)) {
      setAdminPinManageError('Entrez un nouveau code à 4 chiffres.');
      return;
    }
    setAdminPinCode(newAdminPin);
    setCurrentAdminPin('');
    setNewAdminPin('');
  };

  const handleRemoveAdminPin = () => {
    setAdminPinManageError(null);
    if (profile.adminPinEnabled && !verifyAdminPin(currentAdminPin)) {
      setAdminPinManageError('Entrez votre code PIN Patron actuel pour le retirer.');
      return;
    }
    setAdminPinCode(null);
    setCurrentAdminPin('');
    setNewAdminPin('');
  };

  const handleRoleChange = (nextRole: UserRole) => {
    if (requiresAdminPinToSwitch(profile.role, nextRole, profile.adminPinEnabled)) {
      setPendingMemberUid(null);
      setAdminPinInput('');
      setAdminPinError(null);
      setShowAdminPinModal(true);
      return;
    }
    setRolePreview(nextRole);
  };

  const handleSwitchMember = (memberUid: string, memberRole: UserRole) => {
    if (requiresAdminPinToSwitch(profile.role, memberRole, profile.adminPinEnabled)) {
      setPendingMemberUid(memberUid);
      setAdminPinInput('');
      setAdminPinError(null);
      setShowAdminPinModal(true);
      return;
    }
    switchActiveMember(memberUid);
  };

  const handleVerifyAdminPin = (e: React.FormEvent) => {
    e.preventDefault();
    if (verifyAdminPin(adminPinInput)) {
      if (pendingMemberUid) {
        switchActiveMember(pendingMemberUid);
      } else {
        setRolePreview('admin');
      }
      setPendingMemberUid(null);
      setShowAdminPinModal(false);
      setAdminPinInput('');
      setAdminPinError(null);
    } else {
      setAdminPinError('Code PIN Patron incorrect.');
    }
  };

  const handleAddEmployee = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageTeam || !empName.trim() || !empRole) return;
    addTeamMember(empName.trim(), empPhone.trim(), empRole);
    setEmpName('');
    setEmpPhone('');
    setEmpRole('');
    setShowAddMember(false);
  };

  return (
    <div className="space-y-3">
      {/* 3 Focused Sub-Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-xl w-full sm:w-fit overflow-x-auto no-scrollbar">
        <button
          type="button"
          onClick={() => setSettingsTab('shop')}
          className={`min-h-[36px] px-3.5 rounded-lg text-xs sm:text-sm font-bold whitespace-nowrap transition-colors ${
            settingsTab === 'shop'
              ? 'bg-white dark:bg-slate-950 text-slate-950 dark:text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          Comptoir &amp; Affichage
        </button>
        <button
          type="button"
          onClick={() => setSettingsTab('team')}
          className={`min-h-[36px] px-3.5 rounded-lg text-xs sm:text-sm font-bold whitespace-nowrap transition-colors ${
            settingsTab === 'team'
              ? 'bg-white dark:bg-slate-950 text-slate-950 dark:text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          Équipe, Rôles &amp; PIN
        </button>
        <button
          type="button"
          onClick={() => setSettingsTab('sync')}
          className={`min-h-[36px] px-3.5 rounded-lg text-xs sm:text-sm font-bold whitespace-nowrap transition-colors ${
            settingsTab === 'sync'
              ? 'bg-white dark:bg-slate-950 text-slate-950 dark:text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          {t(lang, 'settingsTabSync')}
        </button>
      </div>

      {settingsTab === 'sync' ? (
        <SyncSecurityView />
      ) : settingsTab === 'shop' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
          {/* Shop Info */}
          <form
            onSubmit={handleSaveShop}
            className="lg:col-span-7 p-3.5 sm:p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5"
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
                  <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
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
                  <ImagePlus className="w-4 h-4 text-amber-700 dark:text-amber-400" />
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

            {isAdmin && (
              <button
                type="submit"
                className="w-full min-h-[44px] rounded-xl bg-amber-700 hover:bg-amber-800 dark:bg-amber-500 dark:text-slate-950 text-white font-bold text-sm whitespace-nowrap"
              >
                Enregistrer les informations
              </button>
            )}
          </form>

          {/* Display, Language & App Install */}
          <div className="lg:col-span-5 p-3.5 sm:p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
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
                  className={`min-h-[42px] rounded-xl border text-xs sm:text-sm font-bold flex items-center justify-center gap-2 whitespace-nowrap ${
                    profile.theme === 'daylight'
                      ? 'bg-slate-950 text-white border-slate-950'
                      : 'border-slate-300 dark:border-slate-700'
                  }`}
                >
                  <Sun className="w-4 h-4" />
                  Jour (Clair)
                </button>
                <button
                  type="button"
                  onClick={() => setTheme('dark')}
                  className={`min-h-[42px] rounded-xl border text-xs sm:text-sm font-bold flex items-center justify-center gap-2 whitespace-nowrap ${
                    profile.theme === 'dark'
                      ? 'bg-amber-500 text-slate-950 border-amber-500'
                      : 'border-slate-300 dark:border-slate-700'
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
              <PWAInstallButton compact />
            </div>
          </div>
        </div>
      ) : (
        /* Team, Roles & PIN Security Tab */
        <div className="space-y-3">
          {/* Active Profile + PIN Controls */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
            <div className="lg:col-span-6 p-3.5 sm:p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="text-base font-bold text-slate-950 dark:text-white">
                    Profil actif : {profile.displayName}
                  </h2>
                  <p className="text-xs text-amber-800 dark:text-amber-400 font-semibold mt-0.5">
                    {getRoleLabel(profile.role, lang)} ·{' '}
                    <span className="font-normal text-slate-500">
                      {activeRoleDef.subtitles[lang] ?? activeRoleDef.subtitles.fr}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setRoleModalOpen(true)}
                  className="min-h-[40px] px-3.5 rounded-xl bg-slate-950 dark:bg-amber-500 text-white dark:text-slate-950 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <UserCheck className="w-4 h-4" />
                  <span>{t(lang, 'switchRoleBtn')}</span>
                </button>
              </div>

              {/* PIN Lock */}
              <form
                onSubmit={handleSetPin}
                className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-300">
                    Code PIN d&apos;ouverture (4 chiffres) ·{' '}
                    <span className={profile.pinEnabled ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500'}>
                      {profile.pinEnabled ? 'Activé' : 'Désactivé'}
                    </span>
                  </label>
                  {!isAdmin && (
                    <span className="flex items-center gap-1 text-xs font-semibold text-amber-800 dark:text-amber-400 shrink-0">
                      <Lock className="w-3.5 h-3.5" />
                      Patron requis
                    </span>
                  )}
                </div>
                {pinError && (
                  <p className="text-xs font-bold text-red-700 dark:text-red-400">{pinError}</p>
                )}
                <div className="flex flex-wrap gap-2">
                  {isAdmin && profile.pinEnabled && (
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      value={currentPin}
                      onChange={(e) => setCurrentPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      placeholder="PIN actuel"
                      aria-label="PIN actuel"
                      className="w-28 min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm"
                    />
                  )}
                  {isAdmin && (
                    <>
                      <input
                        type="password"
                        inputMode="numeric"
                        maxLength={4}
                        pattern="\d{4}"
                        value={newPin}
                        onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                        placeholder={profile.pinEnabled ? 'Nouveau PIN' : '4 chiffres'}
                        aria-label={profile.pinEnabled ? 'Nouveau PIN' : 'Nouveau code PIN'}
                        className="flex-1 min-w-[110px] min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm"
                      />
                      <button
                        type="submit"
                        className="min-h-[40px] px-3.5 rounded-xl bg-slate-950 dark:bg-amber-500 text-white dark:text-slate-950 text-xs font-bold whitespace-nowrap"
                      >
                        {profile.pinEnabled ? 'Modifier' : 'Activer'}
                      </button>
                    </>
                  )}
                  {profile.pinEnabled && (
                    <>
                      <button
                        type="button"
                        onClick={lockApp}
                        className="min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        Verrouiller
                      </button>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={handleRemovePin}
                          className="min-h-[40px] px-2.5 rounded-xl text-xs font-semibold text-red-700 dark:text-red-400 whitespace-nowrap"
                        >
                          Retirer
                        </button>
                      )}
                    </>
                  )}
                </div>
              </form>

              {/* PIN Patron */}
              {profile.role === 'admin' && (
                <form
                  onSubmit={handleSetAdminPin}
                  className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2"
                >
                  <label className="flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-300">
                    <ShieldCheck className="w-4 h-4 text-amber-700 dark:text-amber-400" />
                    <span>
                      {t(lang, 'adminPinTitle')} ·{' '}
                      {profile.adminPinEnabled ? 'Activé' : 'Désactivé'}
                    </span>
                  </label>
                  {!profile.adminPinEnabled && (
                    <p className="text-xs text-amber-800 dark:text-amber-400">
                      Protège le passage d&apos;un poste employé vers le mode Patron.
                    </p>
                  )}
                  {adminPinManageError && (
                    <p className="text-xs font-bold text-red-700 dark:text-red-400">
                      {adminPinManageError}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2">
                    {profile.adminPinEnabled && (
                      <input
                        type="password"
                        inputMode="numeric"
                        maxLength={4}
                        value={currentAdminPin}
                        onChange={(e) =>
                          setCurrentAdminPin(e.target.value.replace(/\D/g, '').slice(0, 4))
                        }
                        placeholder="PIN Patron actuel"
                        aria-label="PIN Patron actuel"
                        className="w-32 min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm"
                      />
                    )}
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      pattern="\d{4}"
                      value={newAdminPin}
                      onChange={(e) =>
                        setNewAdminPin(e.target.value.replace(/\D/g, '').slice(0, 4))
                      }
                      placeholder={profile.adminPinEnabled ? 'Nouveau PIN' : 'PIN Patron (4 chiffres)'}
                      aria-label="Nouveau PIN Patron"
                      className="flex-1 min-w-[120px] min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm"
                    />
                    <button
                      type="submit"
                      className="min-h-[40px] px-3.5 rounded-xl bg-amber-700 dark:bg-amber-500 text-white dark:text-slate-950 text-xs font-bold whitespace-nowrap"
                    >
                      {profile.adminPinEnabled ? 'Modifier' : 'Définir'}
                    </button>
                    {profile.adminPinEnabled && (
                      <button
                        type="button"
                        onClick={handleRemoveAdminPin}
                        className="min-h-[40px] px-2.5 rounded-xl text-xs font-semibold text-red-700 dark:text-red-400 whitespace-nowrap"
                      >
                        Retirer
                      </button>
                    )}
                  </div>
                </form>
              )}
            </div>

            {/* Team Members */}
            <div className="lg:col-span-6 p-3.5 sm:p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-bold text-slate-950 dark:text-white">
                  Équipe du comptoir
                </h3>
                {canManageTeam && (
                  <button
                    type="button"
                    onClick={() => setShowAddMember(!showAddMember)}
                    className="min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
                  >
                    {showAddMember ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                    <span>{showAddMember ? 'Fermer' : 'Ajouter un membre'}</span>
                  </button>
                )}
              </div>

              {canManageTeam && showAddMember && (
                <form
                  onSubmit={handleAddEmployee}
                  className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-2 gap-2"
                >
                  <input
                    type="text"
                    required
                    value={empName}
                    onChange={(e) => setEmpName(e.target.value)}
                    placeholder="Nom du membre"
                    className="min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  />
                  <input
                    type="tel"
                    value={empPhone}
                    onChange={(e) => setEmpPhone(e.target.value)}
                    placeholder="Téléphone (+223...)"
                    className="min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  />
                  <select
                    required
                    value={empRole}
                    onChange={(e) => setEmpRole(e.target.value as UserRole)}
                    className="min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  >
                    <option value="" disabled>
                      Choisir un rôle...
                    </option>
                    {ASSIGNABLE_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {getRoleLabel(r, lang)}
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    className="min-h-[40px] px-3.5 rounded-xl bg-slate-950 dark:bg-amber-500 text-white dark:text-slate-950 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    <UserPlus className="w-4 h-4" />
                    Ajouter
                  </button>
                </form>
              )}

              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {shop.teamMembers.map((m) => {
                  const isCurrentOperator = m.uid === profile.uid;
                  return (
                    <div key={m.uid} className="py-2.5 flex items-center justify-between gap-2 text-sm">
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 dark:text-white truncate flex items-center gap-1.5">
                          <span>{m.name}</span>
                          {isCurrentOperator && (
                            <span className="inline-flex items-center gap-0.5 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              En poste
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {getRoleLabel(m.role, lang)} · {m.phone || 'Compte local'}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {!isCurrentOperator && m.active && (
                          <button
                            type="button"
                            onClick={() => handleSwitchMember(m.uid, m.role)}
                            className="min-h-[36px] px-3 rounded-xl bg-slate-950 dark:bg-amber-500 text-white dark:text-slate-950 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            Prendre poste
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={!canManageTeam || isCurrentOperator}
                          onClick={() => toggleTeamMemberActive(m.uid)}
                          className="min-h-[36px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold disabled:opacity-40 whitespace-nowrap"
                        >
                          {m.active ? 'Actif' : 'Suspendu'}
                        </button>
                        {canManageTeam && !isCurrentOperator && (
                          <button
                            type="button"
                            onClick={() => removeTeamMember(m.uid)}
                            title="Supprimer ce membre"
                            aria-label={`Supprimer ${m.name}`}
                            className="min-h-[36px] min-w-[36px] rounded-xl border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 flex items-center justify-center hover:bg-red-50 dark:hover:bg-red-950/30"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Defined Roles & Permissions Overview */}
          <div className="p-3.5 sm:p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5">
            <div>
              <h3 className="text-base font-bold text-slate-950 dark:text-white">
                Rôles disponibles &amp; droits d&apos;accès
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Chaque poste n&apos;affiche que les écrans utiles à sa mission.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
              {ASSIGNABLE_ROLES.map((rId) => {
                const def = ROLE_DEFINITIONS[rId];
                const isCurrent = normalizeUserRole(profile.role) === rId;
                return (
                  <div
                    key={rId}
                    className={`p-3.5 rounded-xl border flex flex-col justify-between gap-2.5 ${
                      isCurrent
                        ? 'bg-amber-50/50 dark:bg-amber-950/20 border-amber-400 dark:border-amber-600'
                        : 'bg-slate-50/60 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-1.5">
                        <p className="text-sm font-bold text-slate-950 dark:text-white leading-tight">
                          {def.titles[lang] ?? def.titles.fr}
                        </p>
                        {isCurrent && (
                          <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400 shrink-0">
                            {t(lang, 'connectedBadge')}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 leading-snug">
                        {def.subtitles[lang] ?? def.subtitles.fr}
                      </p>
                      <div className="pt-2 border-t border-slate-200/70 dark:border-slate-700/70 space-y-1 text-xs text-slate-700 dark:text-slate-300">
                        {(def.allowed[lang] ?? def.allowed.fr).slice(0, 2).map((line, i) => (
                          <p key={i} className="leading-snug">
                            • {line}
                          </p>
                        ))}
                      </div>
                    </div>
                    {!isCurrent && (
                      <button
                        type="button"
                        onClick={() => handleRoleChange(rId)}
                        className="w-full min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                      >
                        {t(lang, 'connectAsRole')}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {showAdminPinModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handleVerifyAdminPin}
            className="w-full sm:max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-2xl sm:rounded-2xl p-4 sm:p-5 pb-[calc(1rem+env(safe-area-inset-bottom))] space-y-3"
          >
            <div className="w-10 h-1 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto sm:hidden" />
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-950 dark:text-white">
                {t(lang, 'adminPinTitle')}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setPendingMemberUid(null);
                  setShowAdminPinModal(false);
                }}
                className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-xl text-slate-500"
                aria-label={t(lang, 'close')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
              {t(lang, 'adminPinPrompt')}
            </p>
            {adminPinError && (
              <p className="text-xs font-bold text-red-700 dark:text-red-400">{adminPinError}</p>
            )}
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              autoFocus
              value={adminPinInput}
              onChange={(e) => setAdminPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="••••"
              className="w-full min-h-[46px] px-3 rounded-xl border-2 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-center font-mono text-xl font-bold tracking-[0.4em]"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setPendingMemberUid(null);
                  setShowAdminPinModal(false);
                }}
                className="flex-1 min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-semibold whitespace-nowrap"
              >
                {t(lang, 'cancel')}
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[42px] rounded-xl bg-amber-700 dark:bg-amber-500 text-white dark:text-slate-950 text-xs sm:text-sm font-bold whitespace-nowrap"
              >
                Valider
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
