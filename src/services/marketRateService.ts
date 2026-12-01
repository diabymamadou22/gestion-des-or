export interface FetchedMarketRates {
  usdToXof: number;
  eurToXof: number;
  worldGoldUsdOz: number;
  fetchedAt: string;
  source: string;
  isOfflineFallback?: boolean;
}

const RATE_CACHE_KEY = 'sanugold_cached_market_rates_v1';

export function getCachedMarketRates(): FetchedMarketRates | null {
  try {
    const raw = localStorage.getItem(RATE_CACHE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as FetchedMarketRates;
  } catch {
    return null;
  }
}

async function fetchWithTimeout(url: string, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchLiveMarketRates(
  fallbackWorldGoldUsdOz = 0
): Promise<FetchedMarketRates> {
  const cached = getCachedMarketRates();
  let usdToXof = cached?.usdToXof && cached.usdToXof > 0 ? cached.usdToXof : 608;
  const eurToXof = 655.957; // Official BCEAO fixed peg EUR -> XOF
  let worldGoldUsdOz =
    fallbackWorldGoldUsdOz > 0
      ? fallbackWorldGoldUsdOz
      : cached?.worldGoldUsdOz && cached.worldGoldUsdOz > 0
      ? cached.worldGoldUsdOz
      : 0;
  const sources: string[] = [];

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      usdToXof,
      eurToXof,
      worldGoldUsdOz,
      fetchedAt: cached?.fetchedAt || new Date().toISOString(),
      source: 'Cache local hors ligne',
      isOfflineFallback: true,
    };
  }

  try {
    const fxRes = await fetchWithTimeout('https://open.er-api.com/v6/latest/EUR', 6000);
    if (fxRes.ok) {
      const data = (await fxRes.json()) as { rates?: Record<string, number> };
      const usdPerEur = data?.rates?.USD;
      if (typeof usdPerEur === 'number' && usdPerEur > 0) {
        usdToXof = Number((eurToXof / usdPerEur).toFixed(2));
        sources.push('BCEAO / OpenER FX');
      }
    }
  } catch {
    // Offline or timeout fallback
  }

  try {
    const goldRes = await fetchWithTimeout('https://api.gold-api.com/price/XAU', 5000);
    if (goldRes.ok) {
      const goldData = (await goldRes.json()) as { price?: number };
      if (typeof goldData?.price === 'number' && goldData.price > 500) {
        worldGoldUsdOz = Number(goldData.price.toFixed(2));
        sources.push('XAU Spot Live');
      }
    }
  } catch {
    // Fallback to last cached spot price if unavailable
  }

  const isOfflineFallback = sources.length === 0;
  const result: FetchedMarketRates = {
    usdToXof,
    eurToXof,
    worldGoldUsdOz,
    fetchedAt: isOfflineFallback
      ? cached?.fetchedAt || new Date().toISOString()
      : new Date().toISOString(),
    source: isOfflineFallback ? 'Cache local hors ligne' : sources.join(' + '),
    isOfflineFallback,
  };

  if (!isOfflineFallback) {
    try {
      localStorage.setItem(RATE_CACHE_KEY, JSON.stringify(result));
    } catch {
      // Ignore storage quota issues
    }
  }

  return result;
}
