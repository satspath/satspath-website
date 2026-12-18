// Public Bitcoin network pulse for the homepage: chain tip and recommended fees.
// Read-only, no user input. Falls back to `null` values when every source is down.

const SOURCES = ["https://mempool.space/api", "https://mempool.ninja/api"];

async function getJson<T>(url: string): Promise<T | null> {
  try {
    const response = await fetch(url, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(3000) });
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

export async function GET() {
  for (const base of SOURCES) {
    const [height, fees] = await Promise.all([
      getJson<number>(`${base}/blocks/tip/height`),
      getJson<{ fastestFee: number; hourFee: number; economyFee: number }>(`${base}/v1/fees/recommended`),
    ]);
    if (Number.isSafeInteger(height) && fees && Number.isFinite(fees.hourFee)) {
      return Response.json({
        height,
        fees: { fastest: fees.fastestFee, hour: fees.hourFee, economy: fees.economyFee },
        source: "live",
      });
    }
  }
  return Response.json({ height: null, fees: null, source: "unavailable" });
}
