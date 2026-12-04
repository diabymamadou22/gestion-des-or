import React, { useEffect, useRef, useState } from 'react';
import { Bell, ChevronDown, ChevronUp, Globe, Lock, RefreshCw, Trash2 } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import {
  computeWorldGramPriceXof,
  formatXof,
  INTERNATIONAL_GOLD_DENSITY_BAREME,
} from '../../utils/goldMath';
import { t } from '../../utils/i18n';
import { hasPermission } from '../../utils/roles';
import { parseLocaleNumber } from '../../utils/validation';

export function RatesView() {
  const shop = useAppStore((s) => s.shop);
  const rateHistory = useAppStore((s) => s.rateHistory);
  const role = useAppStore((s) => s.profile.role);
  const theme = useAppStore((s) => s.profile.theme);
  const isOnline = useAppStore((s) => s.isOnline);
  const updateDailyRates = useAppStore((s) => s.updateDailyRates);
  const deleteRateHistoryEntry = useAppStore((s) => s.deleteRateHistoryEntry);
  const refreshLiveRates = useAppStore((s) => s.refreshLiveRates);

  const [buyPrice, setBuyPrice] = useState(
    shop.buyPrice24kXof > 0 ? String(shop.buyPrice24kXof) : ''
  );
  const [sellPrice, setSellPrice] = useState(
    shop.sellPrice24kXof > 0 ? String(shop.sellPrice24kXof) : ''
  );
  const [worldGold, setWorldGold] = useState(
    shop.worldGoldUsdOz > 0 ? String(shop.worldGoldUsdOz) : ''
  );
  const [usdToXof, setUsdToXof] = useState(String(shop.usdToXof));
  const [eurToXof, setEurToXof] = useState(String(shop.eurToXof));
  const [marginPct, setMarginPct] = useState(String(shop.marginPercent));
  const [alertThreshold, setAlertThreshold] = useState(
    shop.alertThresholdXof > 0 ? String(shop.alertThresholdXof) : ''
  );
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [fetching, setFetching] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmDeleteRateId, setConfirmDeleteRateId] = useState<string | null>(null);
  const savedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
    };
  }, []);

  useEffect(() => {
    setBuyPrice(shop.buyPrice24kXof > 0 ? String(shop.buyPrice24kXof) : '');
    setSellPrice(shop.sellPrice24kXof > 0 ? String(shop.sellPrice24kXof) : '');
    setWorldGold(shop.worldGoldUsdOz > 0 ? String(shop.worldGoldUsdOz) : '');
    setUsdToXof(String(shop.usdToXof));
    setEurToXof(String(shop.eurToXof));
    setMarginPct(String(shop.marginPercent));
    setAlertThreshold(shop.alertThresholdXof > 0 ? String(shop.alertThresholdXof) : '');
  }, [
    shop.buyPrice24kXof,
    shop.sellPrice24kXof,
    shop.worldGoldUsdOz,
    shop.usdToXof,
    shop.eurToXof,
    shop.marginPercent,
    shop.alertThresholdXof,
  ]);

  const canEditRates = hasPermission(role, 'canEditRates');
  const canDeleteRecords = hasPermission(role, 'canDeleteRecords');

  const handleFetchWorld = async () => {
    if (!canEditRates) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setErrorMsg(
        "Hors ligne : impossible d'actualiser le cours mondial. Saisissez vos prix manuellement."
      );
      return;
    }
    setFetching(true);
    setErrorMsg(null);
    const fetched = await refreshLiveRates();
    const latest = useAppStore.getState().shop;
    if (!fetched || fetched.isOfflineFallback) {
      setErrorMsg(
        "Hors ligne : impossible d'actualiser le cours mondial. Saisissez vos prix manuellement."
      );
      setFetching(false);
      return;
    }

    setWorldGold(latest.worldGoldUsdOz > 0 ? String(latest.worldGoldUsdOz) : '');
    setUsdToXof(String(latest.usdToXof));
    setEurToXof(String(latest.eurToXof));

    if (latest.worldGoldUsdOz > 0 && latest.usdToXof > 0) {
      const rawM = parseLocaleNumber(marginPct);
      const m = Number.isFinite(rawM) ? rawM : 0;
      setBuyPrice(String(computeWorldGramPriceXof(latest.worldGoldUsdOz, latest.usdToXof, m, 'buy')));
      setSellPrice(String(computeWorldGramPriceXof(latest.worldGoldUsdOz, latest.usdToXof, m, 'sell')));
    }
    setFetching(false);
  };

  const handleApplyWorldMargin = () => {
    const rawW = parseLocaleNumber(worldGold);
    const rawU = parseLocaleNumber(usdToXof);
    const w = Number.isFinite(rawW) && rawW > 0 ? rawW : shop.worldGoldUsdOz;
    const u = Number.isFinite(rawU) && rawU > 0 ? rawU : shop.usdToXof;
    if (w <= 0 || u <= 0) return;
    const rawM = parseLocaleNumber(marginPct);
    const m = Number.isFinite(rawM) ? rawM : 0;
    setBuyPrice(String(computeWorldGramPriceXof(w, u, m, 'buy')));
    setSellPrice(String(computeWorldGramPriceXof(w, u, m, 'sell')));
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditRates) return;
    setErrorMsg(null);

    const parsedBuyVal = parseLocaleNumber(buyPrice);
    const parsedSellVal = parseLocaleNumber(sellPrice);
    const parsedBuy = Number.isFinite(parsedBuyVal) ? parsedBuyVal : 0;
    const parsedSell = Number.isFinite(parsedSellVal) ? parsedSellVal : 0;
    if (parsedBuy <= 0 || parsedSell <= 0) {
      setErrorMsg("Veuillez saisir vos prix d'achat et de vente 24K (supérieurs à 0).");
      return;
    }

    const parsedWorld = parseLocaleNumber(worldGold);
    const parsedUsd = parseLocaleNumber(usdToXof);
    const parsedEur = parseLocaleNumber(eurToXof);
    const parsedMargin = parseLocaleNumber(marginPct);
    const parsedThresh = parseLocaleNumber(alertThreshold);

    updateDailyRates({
      buyPrice24kXof: parsedBuy,
      sellPrice24kXof: parsedSell,
      worldGoldUsdOz: Number.isFinite(parsedWorld) && parsedWorld >= 0 ? parsedWorld : 0,
      usdToXof: Number.isFinite(parsedUsd) && parsedUsd > 0 ? parsedUsd : shop.usdToXof,
      eurToXof: Number.isFinite(parsedEur) && parsedEur > 0 ? parsedEur : shop.eurToXof,
      marginPercent: Number.isFinite(parsedMargin) ? parsedMargin : 0,
      alertThresholdXof: Number.isFinite(parsedThresh) && parsedThresh >= 0 ? parsedThresh : 0,
    });
    setSavedNotice(true);
    if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
    savedTimerRef.current = setTimeout(() => setSavedNotice(false), 2500);
  };

  const chartPoints = rateHistory
    .filter((r) => r.buyPrice24kXof > 0 && r.sellPrice24kXof > 0)
    .slice(-12);
  const allPrices = chartPoints.flatMap((r) => [r.buyPrice24kXof, r.sellPrice24kXof]);
  const minP = allPrices.length ? Math.max(0, Math.min(...allPrices) - 1000) : 0;
  const maxP = allPrices.length ? Math.max(...allPrices) + 1000 : 0;
  const span = Math.max(1000, maxP - minP);

  const toCoords = (vals: number[]) =>
    vals
      .map((v, idx) => {
        const x = chartPoints.length > 1 ? (idx / (chartPoints.length - 1)) * 560 + 20 : 300;
        const y = 140 - ((v - minP) / span) * 110;
        return `${x},${y}`;
      })
      .join(' ');

  const lang = useAppStore((s) => s.profile.preferredLang);
  const buyNum = parseLocaleNumber(buyPrice);
  const sellNum = parseLocaleNumber(sellPrice);
  const validBuyNum = Number.isFinite(buyNum) ? buyNum : 0;
  const validSellNum = Number.isFinite(sellNum) ? sellNum : 0;
  const spreadXof = validSellNum - validBuyNum;
  const thresholdExceeded =
    shop.alertThresholdXof > 0 &&
    (shop.sellPrice24kXof >= shop.alertThresholdXof ||
      shop.buyPrice24kXof >= shop.alertThresholdXof);

  return (
    <div className="space-y-3">
      {thresholdExceeded && (
        <div className="animate-pop-in p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 flex items-center gap-2.5">
          <Bell className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
          <p className="text-xs sm:text-sm font-bold text-amber-950 dark:text-amber-200">
            {lang === 'bm'
              ? `Kɔlɔsili : Bi sɔngɔ (${formatXof(shop.sellPrice24kXof)}/g) tɛmɛna dan kan (${formatXof(shop.alertThresholdXof)}/g)`
              : lang === 'en'
              ? `Price alert: 24K sell rate (${formatXof(shop.sellPrice24kXof)}/g) reached your threshold (${formatXof(shop.alertThresholdXof)}/g)`
              : `Alerte cours : le prix 24K (${formatXof(shop.sellPrice24kXof)}/g) atteint votre seuil (${formatXof(shop.alertThresholdXof)}/g)`}
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
        <form
          onSubmit={handleSave}
          className="lg:col-span-6 p-3.5 sm:p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-950 dark:text-white leading-tight">
                Prix du jour (Or 24K par gramme)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Ces prix servent de raccourci rapide dans la calculatrice et les achats.
              </p>
            </div>
            {!canEditRates && (
              <span className="flex items-center gap-1 text-xs font-semibold text-amber-800 dark:text-amber-400 shrink-0">
                <Lock className="w-3.5 h-3.5" />
                {t(lang, 'roleElevatedRequired')}
              </span>
            )}
          </div>

          {errorMsg && (
            <div className="px-3 py-2 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs sm:text-sm font-semibold text-red-800 dark:text-red-200">
              {errorMsg}
            </div>
          )}

          {savedNotice && (
            <div className="animate-pop-in px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs sm:text-sm font-semibold text-emerald-800 dark:text-emerald-200">
              Prix du jour enregistrés.
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                Prix d&apos;achat 24K (FCFA / g)
              </label>
              <input
                type="number"
                inputMode="decimal"
                min="1"
                disabled={!canEditRates}
                value={buyPrice}
                onChange={(e) => setBuyPrice(e.target.value)}
                placeholder="Ex : 45000"
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:focus:border-amber-400 dark:focus:ring-amber-400/20 focus:outline-none bg-white dark:bg-slate-800 font-mono text-base font-bold text-amber-800 dark:text-amber-400 disabled:opacity-60 transition-colors"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                Prix de vente 24K (FCFA / g)
              </label>
              <input
                type="number"
                inputMode="decimal"
                min="1"
                disabled={!canEditRates}
                value={sellPrice}
                onChange={(e) => setSellPrice(e.target.value)}
                placeholder="Ex : 47000"
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:focus:border-amber-400 dark:focus:ring-amber-400/20 focus:outline-none bg-white dark:bg-slate-800 font-mono text-base font-bold text-emerald-700 dark:text-emerald-400 disabled:opacity-60 transition-colors"
              />
            </div>
          </div>

          <p className="text-xs sm:text-sm font-mono text-slate-600 dark:text-slate-400">
            Marge achat / vente :{' '}
            <strong className="text-slate-950 dark:text-white">
              {validBuyNum > 0 && validSellNum > 0 ? `${formatXof(spreadXof)} / g` : '—'}
            </strong>
          </p>

          {/* Collapsible World Spot + FX + Alert */}
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setShowAdvanced(!showAdvanced)}
              className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white"
            >
              {showAdvanced ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              <span>Cours mondial (USD), devises &amp; alerte de prix</span>
            </button>

            {showAdvanced && (
              <div className="animate-page-enter mt-2.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                    <Globe className="w-4 h-4 text-amber-700 dark:text-amber-400" />
                    <span>Cours mondial &amp; devises</span>
                  </div>
                  <button
                    type="button"
                    disabled={!canEditRates || !isOnline || fetching}
                    onClick={handleFetchWorld}
                    className="min-h-[36px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 text-slate-800 dark:text-slate-200 disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${fetching ? 'animate-spin' : ''}`} />
                    {isOnline ? 'Actualiser' : 'Hors ligne'}
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1">
                      Or (USD/oz)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      disabled={!canEditRates}
                      value={worldGold}
                      onChange={(e) => setWorldGold(e.target.value)}
                      placeholder="Optionnel"
                      className="w-full min-h-[38px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1">
                      1 USD → XOF
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      disabled={!canEditRates}
                      value={usdToXof}
                      onChange={(e) => setUsdToXof(e.target.value)}
                      className="w-full min-h-[38px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1">
                      1 EUR → XOF
                    </label>
                    <input
                      type="number"
                      step="0.001"
                      disabled={!canEditRates}
                      value={eurToXof}
                      onChange={(e) => setEurToXof(e.target.value)}
                      className="w-full min-h-[38px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1">
                      Marge (%)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      disabled={!canEditRates}
                      value={marginPct}
                      onChange={(e) => setMarginPct(e.target.value)}
                      className="w-full min-h-[38px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm font-bold"
                    />
                  </div>
                </div>

                {canEditRates && (
                  <button
                    type="button"
                    onClick={handleApplyWorldMargin}
                    className="text-xs font-semibold text-amber-800 dark:text-amber-400 underline"
                  >
                    Calculer depuis le cours mondial ± marge
                  </button>
                )}

                <div>
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    <Bell className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                    <span>Alerte si vente dépasse (FCFA/g)</span>
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    disabled={!canEditRates}
                    value={alertThreshold}
                    onChange={(e) => setAlertThreshold(e.target.value)}
                    placeholder="Seuil optionnel"
                    className="w-full min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono font-bold text-sm"
                  />
                </div>
              </div>
            )}
          </div>

          {canEditRates && (
            <button
              type="submit"
              className="w-full min-h-[42px] rounded-xl bg-indigo-600 hover:bg-indigo-700 dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-slate-950 font-bold text-sm shadow-xs transition-all active:scale-[0.98]"
            >
              Enregistrer les prix du jour
            </button>
          )}
        </form>

        {/* Right: Carat Reference Table + Evolution Chart */}
        <div className="lg:col-span-6 space-y-3">
          <div className="card-hover-lift p-3.5 sm:p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <h3 className="text-sm font-bold text-slate-950 dark:text-white mb-1.5">
              Grille par carat (selon vos prix du jour)
            </h3>
            {shop.buyPrice24kXof <= 0 && shop.sellPrice24kXof <= 0 && (
              <p className="text-xs text-amber-800 dark:text-amber-400 mb-1.5">
                Enregistrez vos prix 24K pour afficher votre grille personnalisée.
              </p>
            )}
            <div className="overflow-x-auto">
              <table className="w-full text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                    <th className="py-1.5 pr-2 text-left font-semibold whitespace-nowrap">Carat</th>
                    <th className="py-1.5 px-2 text-right font-semibold whitespace-nowrap">Densité</th>
                    <th className="py-1.5 px-2 text-right font-semibold whitespace-nowrap">Achat / g</th>
                    <th className="py-1.5 pl-2 text-right font-semibold whitespace-nowrap">Vente / g</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                  {INTERNATIONAL_GOLD_DENSITY_BAREME.filter((r) =>
                    [24, 22, 21, 18, 14, 10].includes(r.carat)
                  ).map((row) => (
                    <tr key={row.carat}>
                      <td className="py-1.5 pr-2 font-sans font-bold text-slate-950 dark:text-white whitespace-nowrap">
                        {row.label} <span className="text-xs font-normal text-slate-500">({row.thousandths}‰)</span>
                      </td>
                      <td className="py-1.5 px-2 text-right text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {row.density.toFixed(2)}
                      </td>
                      <td className="py-1.5 px-2 text-right font-semibold text-amber-800 dark:text-amber-400 whitespace-nowrap">
                        {shop.buyPrice24kXof > 0
                          ? formatXof(Math.round((shop.buyPrice24kXof * row.carat) / 24))
                          : '—'}
                      </td>
                      <td className="py-1.5 pl-2 text-right font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                        {shop.sellPrice24kXof > 0
                          ? formatXof(Math.round((shop.sellPrice24kXof * row.carat) / 24))
                          : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="card-hover-lift p-3.5 sm:p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between mb-1.5">
              <h3 className="text-sm font-bold text-slate-950 dark:text-white">
                Évolution du prix 24K
              </h3>
              <span className="text-xs text-slate-500">Vente (vert) · Achat (ambre)</span>
            </div>

            {chartPoints.length === 0 ? (
              <p className="py-6 text-center text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                Aucun tarif enregistré. Vos prix enregistrés traceront l&apos;évolution ici.
              </p>
            ) : (
              <>
                <svg viewBox="0 0 600 165" className="w-full h-36 overflow-visible">
                  <line x1="20" y1="30" x2="580" y2="30" stroke="currentColor" className="text-slate-200 dark:text-slate-800" strokeDasharray="4 4" />
                  <line x1="20" y1="85" x2="580" y2="85" stroke="currentColor" className="text-slate-200 dark:text-slate-800" strokeDasharray="4 4" />
                  <line x1="20" y1="140" x2="580" y2="140" stroke="currentColor" className="text-slate-200 dark:text-slate-800" />
                  {chartPoints.length > 1 && (
                    <>
                      <polyline
                        className="animate-chart-stroke"
                        fill="none"
                        stroke={theme === 'dark' ? '#2dd496' : '#059662'}
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        points={toCoords(chartPoints.map((c) => c.sellPrice24kXof))}
                      />
                      <polyline
                        className="animate-chart-stroke"
                        fill="none"
                        stroke={theme === 'dark' ? '#f4b728' : '#c27d06'}
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        points={toCoords(chartPoints.map((c) => c.buyPrice24kXof))}
                      />
                    </>
                  )}
                  {chartPoints.map((c, idx) => {
                    const x = chartPoints.length > 1 ? (idx / (chartPoints.length - 1)) * 560 + 20 : 300;
                    const ySell = 140 - ((c.sellPrice24kXof - minP) / span) * 110;
                    const yBuy = 140 - ((c.buyPrice24kXof - minP) / span) * 110;
                    return (
                      <g key={c.id} className="animate-pop-in">
                        <circle cx={x} cy={ySell} r="4" fill={theme === 'dark' ? '#2dd496' : '#059662'} />
                        <circle cx={x} cy={yBuy} r="4" fill={theme === 'dark' ? '#f4b728' : '#c27d06'} />
                      </g>
                    );
                  })}
                </svg>
                <div className="flex justify-between text-xs font-mono text-slate-500 mt-1">
                  <span>Min : {formatXof(minP)}</span>
                  <span>Max : {formatXof(maxP)}</span>
                </div>
              </>
            )}

            {rateHistory.length > 0 && (
              <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Tarifs enregistrés ({rateHistory.length})
                  </h4>
                </div>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-56 overflow-y-auto">
                  {[...rateHistory].reverse().map((entry) => {
                    const parsedDate = new Date(entry.recordedAt);
                    const dateLabel = Number.isNaN(parsedDate.getTime())
                      ? entry.recordedAt
                      : parsedDate.toLocaleString('fr-FR', {
                          day: '2-digit',
                          month: '2-digit',
                          year: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                        });
                    return (
                      <div
                        key={entry.id}
                        className="py-2 flex items-center justify-between gap-2 text-xs sm:text-sm"
                      >
                        <div className="min-w-0">
                          <p className="font-mono font-bold text-slate-900 dark:text-white truncate">
                            Achat {formatXof(entry.buyPrice24kXof)} · Vente{' '}
                            {formatXof(entry.sellPrice24kXof)}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {dateLabel}
                          </p>
                        </div>
                        {canDeleteRecords && (
                          <div className="flex items-center gap-1.5 shrink-0">
                            {confirmDeleteRateId === entry.id ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    deleteRateHistoryEntry(entry.id);
                                    setConfirmDeleteRateId(null);
                                  }}
                                  className="min-h-[32px] px-2.5 rounded-lg bg-red-700 text-white text-xs font-bold"
                                >
                                  {t(lang, 'confirm')}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteRateId(null)}
                                  className="min-h-[32px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300"
                                >
                                  {t(lang, 'cancel')}
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteRateId(entry.id)}
                                aria-label={t(lang, 'deleteLabel')}
                                className="min-h-[32px] px-2.5 rounded-lg border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 text-xs font-semibold flex items-center gap-1"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>{t(lang, 'deleteLabel')}</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
