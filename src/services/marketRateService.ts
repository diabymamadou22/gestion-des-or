export interface FetchedMarketRates {
  usdToXof: number;
  eurToXof: number;
  worldGoldUsdOz: number;
  fetchedAt: string;
  source: string;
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

export async function fetchLiveMarketRates(
  fallbackWorldGoldUsdOz = 2650
): Promise<FetchedMarketRates> {
  let usdToXof = 608;
  const eurToXof = 655.957; // Official BCEAO fixed peg EUR -> XOF
  let worldGoldUsdOz = fallbackWorldGoldUsdOz;
  const sources: string[] = [];

  try {
    const fxRes = await fetch('https://open.er-api.com/v6/latest/EUR', {
      signal: AbortSignal.timeout(6000),
    });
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
    const goldRes = await fetch('https://api.gold-api.com/price/XAU', {
      signal: AbortSignal.timeout(5000),
    });
    if (goldRes.ok) {
      const goldData = (await goldRes.json()) as { price?: number };
      if (typeof goldData?.price === 'number' && goldData.price > 500) {
        worldGoldUsdOz = Number(goldData.price.toFixed(2));
        sources.push('XAU Spot Live');
      }
    }
  } catch {
    // Fallback to last cached spot price if unavailable
    const cached = getCachedMarketRates();
    if (cached?.worldGoldUsdOz) {
      worldGoldUsdOz = cached.worldGoldUsdOz;
    }
  }

  const result: FetchedMarketRates = {
    usdToXof,
    eurToXof,
    worldGoldUsdOz,
    fetchedAt: new Date().toISOString(),
    source: sources.length > 0 ? sources.join(' + ') : 'Cache local hors ligne',
  };

  try {
    localStorage.setItem(RATE_CACHE_KEY, JSON.stringify(result));
  } catch {
    // Ignore storage quota issues
  }

  return result;
}
