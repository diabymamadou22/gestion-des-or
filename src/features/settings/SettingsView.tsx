import React, { useState } from 'react';
import { HardDrive, ImagePlus, Lock, Moon, Plus, Settings, Sun, Trash2, UserPlus, X } from 'lucide-react';
import { CompanyLogo } from '../../components/CompanyLogo';
import { useAppStore } from '../../store/useAppStore';
import type { CurrencyCode, GoldUnit, Language, UserRole } from '../../types/domain';
import { compressImageFile } from '../../utils/validation';
import { SyncSecurityView } from '../sync/SyncSecurityView';

export function SettingsView() {
  const shop = useAppStore((s) => s.shop);
  const profile = useAppStore((s) => s.profile);
  const updateShopSettings = useAppStore((s) => s.updateShopSettings);
  const setTheme = useAppStore((s) => s.setTheme);
  const setLanguage = useAppStore((s) => s.setLanguage);
  const setPinCode = useAppStore((s) => s.setPinCode);
  const lockApp = useAppStore((s) => s.lockApp);
  const setRolePreview = useAppStore((s) => s.setRolePreview);
  const addTeamMember = useAppStore((s) => s.addTeamMember);
  const toggleTeamMemberActive = useAppStore((s) => s.toggleTeamMemberActive);
  const removeTeamMember = useAppStore((s) => s.removeTeamMember);

  const [settingsTab, setSettingsTab] = useState<'general' | 'sync'>('general');
  const [name, setName] = useState(shop.name);
  const [address, setAddress] = useState(shop.address);
  const [phone, setPhone] = useState(shop.phone);
  const [defaultCurrency, setDefaultCurrency] = useState<CurrencyCode>(shop.defaultCurrency);
  const [defaultUnit, setDefaultUnit] = useState<GoldUnit>(shop.defaultUnit);
  const [lossPercent, setLossPercent] = useState(String(shop.lossPercent));
  const [newPin, setNewPin] = useState('');
  const [showAddMember, setShowAddMember] = useState(false);
  const [empName, setEmpName] = useState('');
  const [empPhone, setEmpPhone] = useState('');
  const [empRole, setEmpRole] = useState<UserRole>('employee');
  const [saved, setSaved] = useState(false);
  const [logoError, setLogoError] = useState<string | null>(null);

  const handleSaveShop = (e: React.FormEvent) => {
    e.preventDefault();
    updateShopSettings({
      name,
      address,
      phone,
      defaultCurrency,
      defaultUnit,
      lossPercent: Number.parseFloat(lossPercent) || 0,
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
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
    if (/^\d{4}$/.test(newPin)) {
      setPinCode(newPin);
      setNewPin('');
    }
  };

  const handleAddEmployee = (e: React.FormEvent) => {
    e.preventDefault();
    if (!empName.trim()) return;
    addTeamMember(empName.trim(), empPhone.trim(), empRole);
    setEmpName('');
    setEmpPhone('');
    setShowAddMember(false);
  };

  return (
    <div className="space-y-3 sm:space-y-4">
      <div className="grid grid-cols-2 sm:flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-xl w-full sm:w-fit">
        <button
          type="button"
          onClick={() => setSettingsTab('general')}
          className={`justify-center min-h-[38px] px-3.5 rounded-lg text-xs sm:text-sm font-bold flex items-center gap-1.5 whitespace-nowrap ${
            settingsTab === 'general'
              ? 'bg-white dark:bg-slate-950 text-slate-950 dark:text-white'
              : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          <Settings className="w-4 h-4" />
          <span>Mon Comptoir</span>
        </button>
        <button
          type="button"
          onClick={() => setSettingsTab('sync')}
          className={`justify-center min-h-[38px] px-3.5 rounded-lg text-xs sm:text-sm font-bold flex items-center gap-1.5 whitespace-nowrap ${
            settingsTab === 'sync'
              ? 'bg-white dark:bg-slate-950 text-slate-950 dark:text-white'
              : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          <HardDrive className="w-4 h-4" />
          <span>Sauvegarde Locale</span>
        </button>
      </div>

      {settingsTab === 'sync' ? (
        <SyncSecurityView />
      ) : (
        <div className="space-y-3 sm:space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-4 items-start">
            {/* Shop Info */}
            <form
              onSubmit={handleSaveShop}
              className="lg:col-span-6 p-3.5 sm:p-5 rounded-xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3"
            >
              <h2 className="text-lg font-bold text-slate-950 dark:text-white">
                Informations du Comptoir (Factures &amp; Reçus)
              </h2>
              {saved && (
                <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  Informations enregistrées.
                </p>
              )}

              {/* Company Logo Upload & Preview */}
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <CompanyLogo
                    name={name || shop.name}
                    logoDataUrl={shop.logoDataUrl}
                    size="lg"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 dark:text-white">
                      Logo de l&apos;entreprise
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Affiché sur les factures imprimées et PDF
                    </p>
                    {logoError && (
                      <p className="text-[11px] font-semibold text-red-700 dark:text-red-400 mt-0.5">
                        {logoError}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <label className="min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-700">
                    <ImagePlus className="w-4 h-4 text-amber-700 dark:text-amber-400" />
                    <span>{shop.logoDataUrl ? 'Changer' : 'Importer logo'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml"
                      onChange={handleLogoUpload}
                      className="hidden"
                    />
                  </label>
                  {shop.logoDataUrl && (
                    <button
                      type="button"
                      onClick={() => updateShopSettings({ logoDataUrl: '' })}
                      title="Revenir au monogramme par défaut"
                      className="min-h-[40px] min-w-[40px] rounded-xl border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 flex items-center justify-center hover:bg-red-50 dark:hover:bg-red-950/30"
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
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Ville / Adresse
                  </label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Téléphone
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Devise
                  </label>
                  <select
                    value={defaultCurrency}
                    onChange={(e) => setDefaultCurrency(e.target.value as CurrencyCode)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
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
                    value={defaultUnit}
                    onChange={(e) => setDefaultUnit(e.target.value as GoldUnit)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  >
                    <option value="g">Gramme (g)</option>
                    <option value="kg">Kg</option>
                    <option value="oz">Once</option>
                    <option value="mithqal">Mithqal</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Perte (%)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={lossPercent}
                    onChange={(e) => setLossPercent(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="w-full min-h-[46px] rounded-xl bg-amber-700 hover:bg-amber-800 dark:bg-amber-500 dark:text-slate-950 text-white font-bold text-sm"
              >
                Enregistrer
              </button>
            </form>

            {/* Display, Language, PIN, Role */}
            <div className="lg:col-span-6 p-3.5 sm:p-5 rounded-xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3.5">
              <h2 className="text-lg font-bold text-slate-950 dark:text-white">
                Écran, Langue &amp; Code PIN
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                    Affichage
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setTheme('daylight')}
                      className={`min-h-[44px] rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 ${
                        profile.theme === 'daylight'
                          ? 'bg-slate-950 text-white border-slate-950'
                          : 'border-slate-300 dark:border-slate-700'
                      }`}
                    >
                      <Sun className="w-4 h-4" />
                      Soleil
                    </button>
                    <button
                      type="button"
                      onClick={() => setTheme('dark')}
                      className={`min-h-[44px] rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 ${
                        profile.theme === 'dark'
                          ? 'bg-amber-500 text-slate-950 border-amber-500'
                          : 'border-slate-300 dark:border-slate-700'
                      }`}
                    >
                      <Moon className="w-4 h-4" />
                      Sombre
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                    Langue
                  </label>
                  <select
                    value={profile.preferredLang}
                    onChange={(e) => setLanguage(e.target.value as Language)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold"
                  >
                    <option value="fr">Français (Mali)</option>
                    <option value="bm">Bamanankan</option>
                    <option value="en">English</option>
                  </select>
                </div>
              </div>

              {/* PIN Lock */}
              <form onSubmit={handleSetPin} className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Code PIN (4 chiffres) · {profile.pinEnabled ? 'Activé' : 'Désactivé'}
                </label>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    pattern="\d{4}"
                    value={newPin}
                    onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="4 chiffres"
                    className="flex-1 min-w-[140px] min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm"
                  />
                  <button
                    type="submit"
                    className="min-h-[42px] px-4 rounded-xl bg-slate-950 dark:bg-amber-500 text-white dark:text-slate-950 text-xs font-bold"
                  >
                    Activer
                  </button>
                  {profile.pinEnabled && (
                    <>
                      <button
                        type="button"
                        onClick={lockApp}
                        className="min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold flex items-center gap-1"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        Verrouiller
                      </button>
                      <button
                        type="button"
                        onClick={() => setPinCode(null)}
                        className="min-h-[42px] px-3 rounded-xl text-xs font-semibold text-red-700 dark:text-red-400"
                      >
                        Retirer
                      </button>
                    </>
                  )}
                </div>
              </form>

              {/* Role Switcher */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                    Profil actif
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Employé : ne modifie ni les tarifs ni le stock.
                  </p>
                </div>
                <select
                  value={profile.role}
                  onChange={(e) => setRolePreview(e.target.value as UserRole)}
                  className="min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold"
                >
                  <option value="admin">Patron (Admin)</option>
                  <option value="employee">Employé</option>
                </select>
              </div>
            </div>
          </div>

          {/* Team Members */}
          <div className="p-3.5 sm:p-5 rounded-xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-base font-bold text-slate-950 dark:text-white">
                Équipe du Comptoir
              </h3>
              {profile.role === 'admin' && (
                <button
                  type="button"
                  onClick={() => setShowAddMember(!showAddMember)}
                  className="min-h-[40px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold flex items-center gap-1.5"
                >
                  {showAddMember ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                  <span>{showAddMember ? 'Fermer' : 'Ajouter un employé'}</span>
                </button>
              )}
            </div>

            {showAddMember && (
              <form
                onSubmit={handleAddEmployee}
                className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-2"
              >
                <input
                  type="text"
                  required
                  value={empName}
                  onChange={(e) => setEmpName(e.target.value)}
                  placeholder="Nom de l'employé"
                  className="min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                />
                <input
                  type="tel"
                  value={empPhone}
                  onChange={(e) => setEmpPhone(e.target.value)}
                  placeholder="Téléphone (+223...)"
                  className="min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                />
                <select
                  value={empRole}
                  onChange={(e) => setEmpRole(e.target.value as UserRole)}
                  className="min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                >
                  <option value="employee">Employé</option>
                  <option value="admin">Co-Patron</option>
                </select>
                <button
                  type="submit"
                  className="min-h-[44px] px-4 rounded-xl bg-slate-950 dark:bg-amber-500 text-white dark:text-slate-950 font-bold text-sm flex items-center justify-center gap-2"
                >
                  <UserPlus className="w-4 h-4" />
                  Ajouter
                </button>
              </form>
            )}

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {shop.teamMembers.map((m) => (
                <div key={m.uid} className="py-3 flex items-center justify-between gap-4 text-sm">
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">{m.name}</p>
                    <p className="text-xs text-slate-500">
                      {m.role === 'admin' ? 'Patron' : 'Employé'} · {m.phone || 'Compte local'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={profile.role !== 'admin' || m.uid === profile.uid}
                      onClick={() => toggleTeamMemberActive(m.uid)}
                      className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold disabled:opacity-40"
                    >
                      {m.active ? 'Actif' : 'Suspendu'}
                    </button>
                    {profile.role === 'admin' && m.uid !== profile.uid && (
                      <button
                        type="button"
                        onClick={() => removeTeamMember(m.uid)}
                        title="Supprimer ce membre"
                        aria-label="Supprimer membre"
                        className="min-h-[38px] min-w-[38px] rounded-xl border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 flex items-center justify-center hover:bg-red-50 dark:hover:bg-red-950/30"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
