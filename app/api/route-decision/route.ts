type FeeEstimate = {
  fastestFee: number;
  halfHourFee: number;
  hourFee: number;
  economyFee: number;
  minimumFee: number;
};

const FALLBACK_FEES: FeeEstimate = {
  fastestFee: 20,
  halfHourFee: 15,
  hourFee: 10,
  economyFee: 5,
  minimumFee: 1,
};

const MAX_REQUEST_BYTES = 4096;
const RECIPIENT_PATTERN = /^[^\s@]+@[^\s@]+$/;

const LIGHTNING_THRESHOLD_SATS = 100_000;
const ONCHAIN_ACCEPTABLE_SAT_VB = 10;

async function fetchFees(): Promise<{ fees: FeeEstimate; source: "live" | "fallback" }> {
  const sources = [
    "https://mempool.space/api/v1/fees/recommended",
    "https://mempool.ninja/api/v1/fees/recommended",
  ];

  for (const source of sources) {
    try {
      const response = await fetch(source, {
        headers: { accept: "application/json" },
        signal: AbortSignal.timeout(3500),
      });
      if (!response.ok) continue;
      const fees = await response.json() as FeeEstimate;
      if ([fees.fastestFee, fees.halfHourFee, fees.hourFee].every((fee) => Number.isFinite(fee) && fee > 0)) {
        return { fees, source: "live" };
      }
    } catch {
      // The Rust router also fails safely to conservative fees when every oracle is unavailable.
    }
  }

  return { fees: FALLBACK_FEES, source: "fallback" };
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin !== null && origin !== new URL(request.url).origin) {
    return Response.json({ error: "This request must come from the same site." }, { status: 403 });
  }

  const contentType = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (contentType !== "application/json") {
    return Response.json({ error: "Send an application/json request." }, { status: 415 });
  }

  try {
    const reader = request.body?.getReader();
    if (!reader) {
      return Response.json({ error: "The route request could not be read." }, { status: 400 });
    }

    const bytes = new Uint8Array(MAX_REQUEST_BYTES);
    let length = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      if (length + value.byteLength > MAX_REQUEST_BYTES) {
        await reader.cancel();
        return Response.json({ error: "The route request is too large." }, { status: 413 });
      }
      bytes.set(value, length);
      length += value.byteLength;
    }

    const body: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, length)));
    if (typeof body !== "object" || body === null || Array.isArray(body)) {
      return Response.json({ error: "The route request could not be read." }, { status: 400 });
    }

    const { recipient: rawRecipient, amountSats: rawAmount } = body as { recipient?: unknown; amountSats?: unknown };
    const recipient = typeof rawRecipient === "string" ? rawRecipient.trim() : "";
    const amountSats = typeof rawAmount === "number" ? rawAmount : Number.NaN;

    if (recipient.length > 320 || !RECIPIENT_PATTERN.test(recipient)) {
      return Response.json({ error: "Enter a valid human-readable recipient." }, { status: 400 });
    }
    if (!Number.isSafeInteger(amountSats) || amountSats < 1 || amountSats > 2_100_000_000_000_000) {
      return Response.json({ error: "Enter a valid amount in sats." }, { status: 400 });
    }

    // Mirrors crates/satspath-router/src/router.rs for the demo profile,
    // whose available methods are Lightning, on-chain and Ark.
    if (amountSats < LIGHTNING_THRESHOLD_SATS) {
      return Response.json({
        rail: "LIGHTNING",
        reason: `Below the ${LIGHTNING_THRESHOLD_SATS.toLocaleString("en-US")} sat threshold, Lightning wins before on-chain fees are checked.`,
        eta: "instant",
        amountSats,
        feeRateSatVb: null,
        feeSource: "not-needed",
      });
    }

    const { fees, source } = await fetchFees();
    // Normal urgency uses hourFee. The reference router adds a 10% safety margin.
    const selectedFeeRate = Math.ceil(fees.hourFee * 1.1);

    if (selectedFeeRate <= ONCHAIN_ACCEPTABLE_SAT_VB) {
      return Response.json({
        rail: "ON-CHAIN",
        reason: `Lightning is above its small-payment threshold. The normal on-chain rate is ${selectedFeeRate} sat/vB, so on-chain is acceptable.`,
        eta: "about 1 hour",
        amountSats,
        feeRateSatVb: selectedFeeRate,
        feeSource: source,
      });
    }

    return Response.json({
      rail: "ARK",
      reason: `Lightning is above its small-payment threshold and ${selectedFeeRate} sat/vB is over the on-chain comfort limit. Ark becomes the fallback.`,
      eta: "near-instant round",
      amountSats,
      feeRateSatVb: selectedFeeRate,
      feeSource: source,
    });
  } catch {
    return Response.json({ error: "The route request could not be read." }, { status: 400 });
  }
}
