import React, { useEffect, useRef, useState } from 'react';
import { ImagePlus, Lock, Moon, Sun, Trash2 } from 'lucide-react';
import { CompanyLogo } from '../../components/CompanyLogo';
import { PWAInstallButton } from '../../components/PWAInstallButton';
import { SyncSecurityView } from '../sync/SyncSecurityView';
import { useAppStore } from '../../store/useAppStore';
import type { CurrencyCode, GoldUnit, Language, PrintFormat } from '../../types/domain';
import { t } from '../../utils/i18n';
import { hasPermission } from '../../utils/roles';
import { compressImageFile, parseLocaleNumber } from '../../utils/validation';

export function SettingsView() {
  const shop = useAppStore((s) => s.shop);
  const profile = useAppStore((s) => s.profile);
  const updateShopSettings = useAppStore((s) => s.updateShopSettings);
  const updateDailyRates = useAppStore((s) => s.updateDailyRates);
  const setTheme = useAppStore((s) => s.setTheme);
  const setLanguage = useAppStore((s) => s.setLanguage);

  const lang = profile.preferredLang;
  const isAdmin = hasPermission(profile.role, 'canManageShop');
  const canEditRates = hasPermission(profile.role, 'canEditRates');

  const [sectionTab, setSectionTab] = useState<'general' | 'sync'>('general');
  const [name, setName] = useState(shop.name);
  const [address, setAddress] = useState(shop.address);
  const [phone, setPhone] = useState(shop.phone);
  const [defaultCurrency, setDefaultCurrency] = useState<CurrencyCode>(shop.defaultCurrency);
  const [defaultUnit, setDefaultUnit] = useState<GoldUnit>(shop.defaultUnit);
  const [printFormat, setPrintFormat] = useState<PrintFormat>(shop.printFormat || 'a4');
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
    shop.lossPercent,
    shop.creditAlertDays,
    shop.buyPrice24kXof,
    shop.sellPrice24kXof,
    shop.alertThresholdXof,
  ]);

  const [saved, setSaved] = useState(false);
  const [shopError, setShopError] = useState<string | null>(null);
  const [logoError, setLogoError] = useState<string | null>(null);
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
    const parsedDays = parseLocaleNumber(creditAlertDays);
    updateShopSettings({
      name: name.trim(),
      address: address.trim(),
      phone: phone.trim(),
      defaultCurrency,
      defaultUnit,
      printFormat,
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

        {/* Display, Language & App Install */}
        <div className="md:col-span-5 p-3.5 sm:p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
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
      </div>
        </>
        )}
      </div>
    </div>
  );
}
