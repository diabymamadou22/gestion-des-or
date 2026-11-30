import React, { useEffect, useState } from 'react';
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
import { compressImageFile } from '../../utils/validation';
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
  const [settingsTab, setSettingsTab] = useState<'general' | 'sync'>('general');

  const handleSaveShop = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    if (!name.trim()) {
      setShopError('Le nom du comptoir est obligatoire.');
      return;
    }
    setShopError(null);
    updateShopSettings({
      name: name.trim(),
      address: address.trim(),
      phone: phone.trim(),
      defaultCurrency,
      defaultUnit,
      printFormat,
      lossPercent: Math.min(50, Math.max(0, Number.parseFloat(lossPercent) || 0)),
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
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
      setTimeout(() => setSaved(false), 2000);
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
    <div className="space-y-1.5">
      {/* Settings Section Sub-Tabs (Comptoir & Équipe | Sauvegarde, Cloud & Audit) */}
      <div className="flex items-center gap-0.5 p-0.5 bg-slate-200/70 dark:bg-slate-800 rounded-xl w-fit">
        <button
          type="button"
          onClick={() => setSettingsTab('general')}
          className={`min-h-[30px] px-2.5 rounded-lg text-xs font-bold whitespace-nowrap transition-colors ${
            settingsTab === 'general'
              ? 'bg-white dark:bg-slate-950 text-slate-950 dark:text-white'
              : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          {t(lang, 'settingsTabGeneral')}
        </button>
        <button
          type="button"
          onClick={() => setSettingsTab('sync')}
          className={`min-h-[30px] px-2.5 rounded-lg text-xs font-bold whitespace-nowrap transition-colors ${
            settingsTab === 'sync'
              ? 'bg-white dark:bg-slate-950 text-slate-950 dark:text-white'
              : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          {t(lang, 'settingsTabSync')}
        </button>
      </div>

      {settingsTab === 'sync' ? (
        <SyncSecurityView />
      ) : (
        <div className="space-y-1.5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-1.5 items-start">
            {/* Shop Info */}
            <form
              onSubmit={handleSaveShop}
              className="lg:col-span-6 p-2 sm:p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-slate-950 dark:text-white">
                  Informations du Comptoir (Factures &amp; Reçus)
                </h2>
                {!isAdmin ? (
                  <span className="flex items-center gap-1 text-xs font-semibold text-amber-800 dark:text-amber-400 shrink-0">
                    <Lock className="w-3.5 h-3.5" />
                    Patron requis
                  </span>
                ) : (
                  saved && (
                    <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                      Enregistré
                    </span>
                  )
                )}
              </div>

              {shopError && (
                <p className="text-[11px] font-bold text-red-700 dark:text-red-400">
                  {shopError}
                </p>
              )}

              {/* Company Logo Upload & Preview */}
              <div className="p-1.5 sm:p-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-1.5">
                <div className="flex items-center gap-2 min-w-0">
                  <CompanyLogo
                    name={name || shop.name}
                    logoDataUrl={shop.logoDataUrl}
                    size="md"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 dark:text-white leading-tight">
                      Logo de l&apos;entreprise
                    </p>
                    <p className="text-[11px] text-slate-500 leading-tight">
                      Affiché sur les factures et PDF
                    </p>
                    {logoError && (
                      <p className="text-[11px] font-semibold text-red-700 dark:text-red-400 mt-0.5">
                        {logoError}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <label
                    className={`min-h-[30px] px-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1 whitespace-nowrap ${
                      isAdmin
                        ? 'cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-700'
                        : 'opacity-50 pointer-events-none'
                    }`}
                  >
                    <ImagePlus className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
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
                      className="min-h-[30px] min-w-[30px] rounded-lg border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 flex items-center justify-center hover:bg-red-50 dark:hover:bg-red-950/30"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-0.5">
                  Nom du comptoir
                </label>
                <input
                  type="text"
                  required
                  disabled={!isAdmin}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full min-h-[34px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm disabled:opacity-60"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-0.5">
                    Ville / Adresse
                  </label>
                  <input
                    type="text"
                    disabled={!isAdmin}
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="w-full min-h-[34px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-0.5">
                    Téléphone
                  </label>
                  <input
                    type="tel"
                    disabled={!isAdmin}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full min-h-[34px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm disabled:opacity-60"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-0.5">
                    Devise
                  </label>
                  <select
                    disabled={!isAdmin}
                    value={defaultCurrency}
                    onChange={(e) => setDefaultCurrency(e.target.value as CurrencyCode)}
                    className="w-full min-h-[34px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm disabled:opacity-60"
                  >
                    <option value="XOF">FCFA</option>
                    <option value="USD">USD</option>
                    <option value="EUR">EUR</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-0.5">
                    Unité
                  </label>
                  <select
                    disabled={!isAdmin}
                    value={defaultUnit}
                    onChange={(e) => setDefaultUnit(e.target.value as GoldUnit)}
                    className="w-full min-h-[34px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm disabled:opacity-60"
                  >
                    <option value="g">Gramme (g)</option>
                    <option value="kg">Kg</option>
                    <option value="oz">Once</option>
                    <option value="tola">Tola</option>
                    <option value="mithqal">Mithqal</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-0.5">
                    Impression
                  </label>
                  <select
                    disabled={!isAdmin}
                    value={printFormat}
                    onChange={(e) => setPrintFormat(e.target.value as PrintFormat)}
                    className="w-full min-h-[34px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm disabled:opacity-60"
                  >
                    <option value="a4">{t(lang, 'printA4')}</option>
                    <option value="thermal">{t(lang, 'printThermal')}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-0.5">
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
                    className="w-full min-h-[34px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm disabled:opacity-60"
                  />
                </div>
              </div>
              {isAdmin && (
                <button
                  type="submit"
                  className="w-full min-h-[34px] rounded-lg bg-amber-700 hover:bg-amber-800 dark:bg-amber-500 dark:text-slate-950 text-white font-bold text-xs whitespace-nowrap"
                >
                  Enregistrer
                </button>
              )}
            </form>

            {/* Display, Language, PIN, Role */}
            <div className="lg:col-span-6 p-2 sm:p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5">
              <h2 className="text-sm font-bold text-slate-950 dark:text-white">
                Écran, Langue &amp; Code PIN
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-0.5">
                    Affichage
                  </label>
                  <div className="grid grid-cols-2 gap-1">
                    <button
                      type="button"
                      onClick={() => setTheme('daylight')}
                      className={`min-h-[34px] rounded-lg border text-xs font-bold flex items-center justify-center gap-1 whitespace-nowrap ${
                        profile.theme === 'daylight'
                          ? 'bg-slate-950 text-white border-slate-950'
                          : 'border-slate-300 dark:border-slate-700'
                      }`}
                    >
                      <Sun className="w-3.5 h-3.5" />
                      Soleil
                    </button>
                    <button
                      type="button"
                      onClick={() => setTheme('dark')}
                      className={`min-h-[34px] rounded-lg border text-xs font-bold flex items-center justify-center gap-1 whitespace-nowrap ${
                        profile.theme === 'dark'
                          ? 'bg-amber-500 text-slate-950 border-amber-500'
                          : 'border-slate-300 dark:border-slate-700'
                      }`}
                    >
                      <Moon className="w-3.5 h-3.5" />
                      Sombre
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-0.5">
                    Langue
                  </label>
                  <select
                    value={profile.preferredLang}
                    onChange={(e) => setLanguage(e.target.value as Language)}
                    className="w-full min-h-[34px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold"
                  >
                    <option value="fr">Français (Mali)</option>
                    <option value="bm">Bamanankan</option>
                    <option value="en">English</option>
                  </select>
                </div>
              </div>

              {/* PIN Lock */}
              <form
                onSubmit={handleSetPin}
                className="pt-1.5 border-t border-slate-100 dark:border-slate-800 space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Code PIN (4 chiffres) · {profile.pinEnabled ? 'Activé' : 'Désactivé'}
                  </label>
                  {!isAdmin && (
                    <span className="flex items-center gap-1 text-[11px] font-semibold text-amber-800 dark:text-amber-400 shrink-0">
                      <Lock className="w-3 h-3" />
                      Patron requis
                    </span>
                  )}
                </div>
                {pinError && (
                  <p className="text-[11px] font-bold text-red-700 dark:text-red-400">
                    {pinError}
                  </p>
                )}
                <div className="flex flex-wrap gap-1.5">
                  {isAdmin && profile.pinEnabled && (
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      value={currentPin}
                      onChange={(e) => setCurrentPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      placeholder="PIN actuel"
                      aria-label="PIN actuel"
                      className="w-28 min-h-[34px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm"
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
                        className="flex-1 min-w-[100px] min-h-[34px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm"
                      />
                      <button
                        type="submit"
                        className="min-h-[34px] px-3 rounded-lg bg-slate-950 dark:bg-amber-500 text-white dark:text-slate-950 text-xs font-bold whitespace-nowrap"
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
                        className="min-h-[34px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold flex items-center gap-1 whitespace-nowrap"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        Verrouiller
                      </button>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={handleRemovePin}
                          className="min-h-[34px] px-2 rounded-lg text-xs font-semibold text-red-700 dark:text-red-400 whitespace-nowrap"
                        >
                          Retirer
                        </button>
                      )}
                    </>
                  )}
                </div>
              </form>

              {/* PIN Patron (Protection passage en mode Admin) */}
              {profile.role === 'admin' && (
                <form
                  onSubmit={handleSetAdminPin}
                  className="pt-1.5 border-t border-slate-100 dark:border-slate-800 space-y-1"
                >
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                    <ShieldCheck className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                    <span>
                      {t(lang, 'adminPinTitle')} ·{' '}
                      {profile.adminPinEnabled ? 'Activé' : 'Désactivé'}
                    </span>
                  </label>
                  {!profile.adminPinEnabled && (
                    <p className="text-[11px] text-amber-800 dark:text-amber-400 leading-tight">
                      Définissez un code Patron pour protéger le retour depuis le mode Employé.
                    </p>
                  )}
                  {adminPinManageError && (
                    <p className="text-[11px] font-bold text-red-700 dark:text-red-400">
                      {adminPinManageError}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-1.5">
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
                        className="w-32 min-h-[34px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm"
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
                      className="flex-1 min-w-[100px] min-h-[34px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm"
                    />
                    <button
                      type="submit"
                      className="min-h-[34px] px-3 rounded-lg bg-amber-700 dark:bg-amber-500 text-white dark:text-slate-950 text-xs font-bold whitespace-nowrap"
                    >
                      {profile.adminPinEnabled ? 'Modifier' : 'Définir'}
                    </button>
                    {profile.adminPinEnabled && (
                      <button
                        type="button"
                        onClick={handleRemoveAdminPin}
                        className="min-h-[34px] px-2 rounded-lg text-xs font-semibold text-red-700 dark:text-red-400 whitespace-nowrap"
                      >
                        Retirer
                      </button>
                    )}
                  </div>
                </form>
              )}

              {/* Role Switcher + PWA Install */}
              <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 dark:text-white leading-tight">
                      Profil actif : {profile.displayName} ·{' '}
                      <span className="text-amber-800 dark:text-amber-400">
                        {getRoleLabel(profile.role, lang)}
                      </span>
                    </p>
                    <p className="text-[11px] text-slate-500 leading-tight mt-0.5">
                      {activeRoleDef.subtitles[lang] ?? activeRoleDef.subtitles.fr}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1 shrink-0">
                    <PWAInstallButton compact />
                    <select
                      aria-label="Profil actif"
                      value={normalizeUserRole(profile.role)}
                      onChange={(e) => handleRoleChange(e.target.value as UserRole)}
                      className="min-h-[34px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold"
                    >
                      {ASSIGNABLE_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {getRoleLabel(r, lang)}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => setRoleModalOpen(true)}
                      className="min-h-[34px] px-2.5 rounded-lg bg-slate-950 dark:bg-amber-500 text-white dark:text-slate-950 text-xs font-bold whitespace-nowrap shrink-0"
                    >
                      {t(lang, 'switchRoleBtn')}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Defined Roles & Permissions Overview */}
          <div className="p-2 sm:p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <div>
                <h3 className="text-sm font-bold text-slate-950 dark:text-white">
                  Rôles disponibles &amp; droits d&apos;accès
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Connectez-vous avec le profil adapté à votre poste au comptoir.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRoleModalOpen(true)}
                className="min-h-[30px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-bold flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <UserCheck className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                <span>{t(lang, 'switchRoleBtn')}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-1.5">
              {ASSIGNABLE_ROLES.map((rId) => {
                const def = ROLE_DEFINITIONS[rId];
                const isCurrent = normalizeUserRole(profile.role) === rId;
                return (
                  <div
                    key={rId}
                    className={`p-2 rounded-xl border flex flex-col justify-between gap-1.5 ${
                      isCurrent
                        ? 'bg-amber-50/50 dark:bg-amber-950/20 border-amber-400 dark:border-amber-600'
                        : 'bg-slate-50/60 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-start justify-between gap-1">
                        <p className="text-xs font-bold text-slate-950 dark:text-white leading-tight">
                          {def.titles[lang] ?? def.titles.fr}
                        </p>
                        {isCurrent && (
                          <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 shrink-0">
                            {t(lang, 'connectedBadge')}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight">
                        {def.subtitles[lang] ?? def.subtitles.fr}
                      </p>
                      <div className="pt-1 border-t border-slate-200/70 dark:border-slate-700/70 space-y-0.5 text-[11px] text-slate-700 dark:text-slate-300">
                        {(def.allowed[lang] ?? def.allowed.fr).slice(0, 2).map((line, i) => (
                          <p key={i} className="leading-tight">
                            • {line}
                          </p>
                        ))}
                      </div>
                    </div>
                    {!isCurrent && (
                      <button
                        type="button"
                        onClick={() => handleRoleChange(rId)}
                        className="w-full min-h-[28px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                      >
                        {t(lang, 'connectAsRole')}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Team Members */}
          <div className="p-2 sm:p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <h3 className="text-sm font-bold text-slate-950 dark:text-white">
                Équipe du Comptoir
              </h3>
              {canManageTeam && (
                <button
                  type="button"
                  onClick={() => setShowAddMember(!showAddMember)}
                  className="min-h-[30px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-bold flex items-center gap-1 whitespace-nowrap"
                >
                  {showAddMember ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                  <span>{showAddMember ? 'Fermer' : 'Ajouter un membre'}</span>
                </button>
              )}
            </div>

            {canManageTeam && showAddMember && (
              <form
                onSubmit={handleAddEmployee}
                className="grid grid-cols-1 sm:grid-cols-4 gap-1.5 pt-0.5"
              >
                <input
                  type="text"
                  required
                  value={empName}
                  onChange={(e) => setEmpName(e.target.value)}
                  placeholder="Nom du membre"
                  className="min-h-[34px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                />
                <input
                  type="tel"
                  value={empPhone}
                  onChange={(e) => setEmpPhone(e.target.value)}
                  placeholder="Téléphone (+223...)"
                  className="min-h-[34px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                />
                <select
                  required
                  value={empRole}
                  onChange={(e) => setEmpRole(e.target.value as UserRole)}
                  className="min-h-[34px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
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
                  className="min-h-[34px] px-2.5 rounded-lg bg-slate-950 dark:bg-amber-500 text-white dark:text-slate-950 font-bold text-xs flex items-center justify-center gap-1 whitespace-nowrap"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  Ajouter
                </button>
              </form>
            )}

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {shop.teamMembers.map((m) => {
                const isCurrentOperator = m.uid === profile.uid;
                return (
                  <div key={m.uid} className="py-1.5 flex items-center justify-between gap-2 text-sm">
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 dark:text-white leading-tight truncate text-xs sm:text-sm flex items-center gap-1.5">
                        <span>{m.name}</span>
                        {isCurrentOperator && (
                          <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="w-3 h-3" />
                            En poste
                          </span>
                        )}
                      </p>
                      <p className="text-[11px] text-slate-500 leading-tight">
                        {getRoleLabel(m.role, lang)} · {m.phone || 'Compte local'}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {!isCurrentOperator && m.active && (
                        <button
                          type="button"
                          onClick={() => handleSwitchMember(m.uid, m.role)}
                          className="min-h-[30px] px-2 rounded-lg bg-slate-950 dark:bg-amber-500 text-white dark:text-slate-950 text-xs font-bold flex items-center gap-1 whitespace-nowrap"
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                          Prendre poste
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={!canManageTeam || isCurrentOperator}
                        onClick={() => toggleTeamMemberActive(m.uid)}
                        className="min-h-[30px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold disabled:opacity-40 whitespace-nowrap"
                      >
                        {m.active ? 'Actif' : 'Suspendu'}
                      </button>
                      {canManageTeam && !isCurrentOperator && (
                        <button
                          type="button"
                          onClick={() => removeTeamMember(m.uid)}
                          title="Supprimer ce membre"
                          aria-label={`Supprimer ${m.name}`}
                          className="min-h-[30px] min-w-[30px] rounded-lg border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 flex items-center justify-center hover:bg-red-50 dark:hover:bg-red-950/30"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {showAdminPinModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-3">
          <form
            onSubmit={handleVerifyAdminPin}
            className="w-full sm:max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-2xl sm:rounded-2xl p-2.5 sm:p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] space-y-1.5"
          >
            <div className="w-10 h-1 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto sm:hidden" />
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-950 dark:text-white">
                {t(lang, 'adminPinTitle')}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setPendingMemberUid(null);
                  setShowAdminPinModal(false);
                }}
                className="min-h-[30px] min-w-[30px] flex items-center justify-center rounded-lg text-slate-500"
                aria-label={t(lang, 'close')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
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
              className="w-full min-h-[38px] px-2.5 rounded-lg border-2 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-center font-mono text-lg font-bold tracking-[0.4em]"
            />
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setPendingMemberUid(null);
                  setShowAdminPinModal(false);
                }}
                className="flex-1 min-h-[34px] rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold whitespace-nowrap"
              >
                {t(lang, 'cancel')}
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[34px] rounded-lg bg-amber-700 dark:bg-amber-500 text-white dark:text-slate-950 text-xs font-bold whitespace-nowrap"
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
