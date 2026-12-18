"use client";

import { useEffect, useState } from "react";

import { guidePaths } from "../lib/guide-paths";
import { SOURCE_URL as github } from "../lib/site";
import { PathField } from "./components/PathField";
import { RouteScene } from "./components/RouteScene";
import { Layers, Mark, Ticker, useParallax, useReveal, useScrollVar, useTilt, useTypeCycle } from "./components/ui";

const docs = {
  protocol: `${github}/blob/main/docs/protocol.md`,
  threatModel: `${github}/blob/main/docs/threat_model.md`,
  implementations: `${github}/blob/main/docs/implementations.md`,
  capabilities: `${github}/blob/main/docs/README.md`,
  quickstart: `${github}/blob/main/docs/SDK_QUICKSTART.md`,
  demo: `${github}/blob/main/examples/demo_flow.md`,
};

// Status labels follow the capability matrix in satspath/docs/README.md.
const rails = [
  { name: "Lightning", status: "Implemented", tone: "on", uri: "BOLT11 · LNURL", note: "Invoice fetched and validated for payee key, network, amount and expiry before handoff." },
  { name: "On-chain", status: "Implemented", tone: "on", uri: "bitcoin:<addr>?amount=", note: "Network-checked BIP-21 with multi-source fee consensus and exact 8-decimal amounts." },
  { name: "Silent Payments", status: "Experimental", tone: "exp", uri: "bitcoin:[<addr>]?sp=", note: "Checked against all 28 official BIP-352 vector groups. Host wallet keeps the ECDH." },
  { name: "Ark", status: "Preview", tone: "pre", uri: "bitcoin:?ark=<addr>", note: "BIP-321 receive with a pinned ASP key. Execution stays gated until live interop is proven." },
  { name: "BOLT12", status: "Receive only", tone: "pre", uri: "bitcoin:?lno=<offer>", note: "Offers, blinded paths and TLV Merkle signatures parsed. Payment execution fails closed." },
] as const;

const transports = ["HTTPS well-known", "Nostr NIP-05", "BIP-353 DNSSEC", "Server-to-server"];

const pipeline = [
  { k: "Resolve", t: "A name goes in.", d: "alice@example.com is looked up across HTTPS, Nostr and BIP-353 DNS, with conflict and downgrade checks between sources.", m: "HTTPS / NOSTR / BIP-353 / S2S",
    layers: ["https://example.com/.well-known", "nostr · NIP-05", "₿alice.user._bitcoin-payment"] },
  { k: "Verify", t: "Signatures, not promises.", d: "The profile is checked against its identity key, its expiry and its inclusion in an append-only transparency log. Anything invalid yields no route.", m: "BIP-340 SCHNORR · RFC 6962",
    layers: ["merkle inclusion ✓", "expires 2027-01-17 ✓", "schnorr sig ✓ valid"] },
  { k: "Discover", t: "Every way to get paid.", d: "Lightning, BOLT12, on-chain, Silent Payments and Ark pointers are read from the signed profile, then filtered by what the sender’s wallet supports.", m: "CAPABILITY DESCRIPTORS",
    layers: ["ark1qq4…x9h", "sp1qqw…3kz", "lnurl · alice@example.com"] },
  { k: "Route", t: "Policy picks the path.", d: "Amount, live fee consensus and priority decide the rail. Thresholds are explicit and auditable, not a black box.", m: "MULTI-SOURCE FEE CONSENSUS",
    layers: ["amount · 250,000 sats", "fee · 2 sat/vB ≤ 10", "→ on-chain"] },
  { k: "Hand off", t: "Your wallet takes it from here.", d: "SatsPath emits a validated BIP-21 / BIP-321 URI or BOLT11 invoice. The host wallet confirms, signs and broadcasts.", m: "0 SPENDING KEYS HELD",
    layers: ["wallet signs & broadcasts", "user confirms", "bitcoin:bc1q…?amount=0.0025"] },
];

const aliases = ["alice@satspath.com", "₿maria@lightning.lat", "satoshi@example.org", "you@yourdomain.com"];

type RailKey = "LIGHTNING" | "ON-CHAIN" | "ARK";

type RouteDecision = {
  rail: RailKey;
  reason: string;
  eta: string;
  amountSats: number;
  feeRateSatVb: number | null;
  feeSource: "live" | "fallback" | "not-needed";
};

type Network = { height: number | null; fees: { fastest: number; hour: number; economy: number } | null; source: string };

const presets = [21_000, 99_000, 250_000, 1_000_000];

function considered(decision: RouteDecision) {
  const fee = decision.feeRateSatVb;
  const lines: { rail: string; verdict: string; chosen: boolean }[] = [];
  lines.push(
    decision.rail === "LIGHTNING"
      ? { rail: "Lightning", verdict: "Under 100,000 sats — fastest and cheapest", chosen: true }
      : { rail: "Lightning", verdict: "Over the 100,000 sat small-payment threshold", chosen: false },
  );
  lines.push(
    decision.rail === "LIGHTNING"
      ? { rail: "On-chain", verdict: "Not evaluated — no fee lookup needed", chosen: false }
      : decision.rail === "ON-CHAIN"
        ? { rail: "On-chain", verdict: `${fee} sat/vB is within the 10 sat/vB limit`, chosen: true }
        : { rail: "On-chain", verdict: `${fee} sat/vB exceeds the 10 sat/vB limit`, chosen: false },
  );
  lines.push(
    decision.rail === "ARK"
      ? { rail: "Ark", verdict: "Fallback while on-chain fees are high", chosen: true }
      : { rail: "Ark", verdict: "Held in reserve as the fallback", chosen: false },
  );
  return lines;
}

export default function Home() {
  useReveal();
  useTilt();
  const heroRef = useParallax<HTMLElement>();
  const mapRef = useScrollVar<HTMLElement>("--p");
  const manifestoRef = useScrollVar<HTMLElement>("--p");
  const pipelineRef = useScrollVar<HTMLElement>("--p");
  const alias = useTypeCycle(aliases);

  const [activeRail, setActiveRail] = useState(0);
  const [network, setNetwork] = useState<Network | null>(null);
  const [scrolled, setScrolled] = useState(false);

  const [resolveState, setResolveState] = useState<"idle" | "resolving" | "resolved" | "error">("idle");
  const [recipient, setRecipient] = useState("rodrigo@satspath.dev");
  const [amount, setAmount] = useState("21,000 sats");
  const [decision, setDecision] = useState<RouteDecision | null>(null);
  const [resolveError, setResolveError] = useState("");
  const [traceStep, setTraceStep] = useState(0);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => setActiveRail((r) => (r + 1) % rails.length), 2800);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const load = () =>
      fetch("/api/network")
        .then((r) => r.json() as Promise<Network>)
        .then((data) => !cancelled && setNetwork(data))
        .catch(() => undefined);
    load();
    const timer = window.setInterval(load, 60_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const amountSats = Number(amount.replace(/[^0-9]/g, ""));
  const policyPosition = Number.isFinite(amountSats) && amountSats > 0
    ? Math.min(100, Math.max(0, ((Math.log10(amountSats) - 3) / 4) * 100))
    : 0;

  const resolvePath = async () => {
    if (resolveState === "resolving") return;
    if (!recipient.trim() || !recipient.includes("@")) {
      setResolveError("Enter a human-readable recipient such as name@domain.com.");
      setResolveState("error");
      return;
    }
    if (!Number.isSafeInteger(amountSats) || amountSats < 1) {
      setResolveError("Enter a valid amount greater than zero.");
      setResolveState("error");
      return;
    }

    setResolveState("resolving");
    setDecision(null);
    setResolveError("");
    setTraceStep(0);
    const steps = [260, 620, 980].map((ms, i) => window.setTimeout(() => setTraceStep(i + 1), ms));

    try {
      const [response] = await Promise.all([
        fetch("/api/route-decision", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ recipient: recipient.trim(), amountSats }),
        }),
        new Promise((resolve) => window.setTimeout(resolve, 1200)),
      ]);
      const payload = (await response.json()) as RouteDecision & { error?: string };
      if (!response.ok) throw new Error(payload.error || "The route could not be selected.");
      setDecision(payload);
      setResolveState("resolved");
    } catch (error) {
      steps.forEach((s) => window.clearTimeout(s));
      setResolveError(error instanceof Error ? error.message : "The route could not be selected.");
      setResolveState("error");
    }
  };

  const trace = [
    "Load signed test profile",
    "Verify BIP-340 signature & expiry",
    amountSats >= 100_000 ? "Read live fee consensus" : "Check amount against policy",
  ];

  const manifesto =
    "Lightning addresses. BOLT12 offers. Silent payments. Ark. Bitcoin keeps growing new rails — and every one asks the payer to know which to use. SatsPath asks one question instead: who are you paying?";

  return (
    <main>
      <div className="grain" aria-hidden="true" />

      <header className={`nav${scrolled ? " is-scrolled" : ""}`}>
        <a className="brand appear" style={{ "--d": "0.05s" } as React.CSSProperties} href="#top" aria-label="SatsPath home">
          <Mark />
          <span>SatsPath</span>
        </a>
        <nav className="nav-links appear" style={{ "--d": "0.15s" } as React.CSSProperties} aria-label="Primary navigation">
          <a href="#how">Protocol</a>
          <a href="#router">Router</a>
          <a href="#rails">Rails</a>
          <a href="#verify">Verify</a>
          <a href="#journal">Guides</a>
        </nav>
        <a className="btn btn-light btn-sm appear" style={{ "--d": "0.25s" } as React.CSSProperties} href={github} target="_blank" rel="noreferrer">
          Use the SDK <span className="btn-arrow" aria-hidden="true">↗</span>
        </a>
      </header>

      {/* ───────────────── HERO ───────────────── */}
      <section className="hero" id="top" ref={heroRef}>
        <div className="hero-stage">
          <div className="hero-art" aria-hidden="true" />
          <i className="hero-eye hero-eye-l" aria-hidden="true" />
          <i className="hero-eye hero-eye-r" aria-hidden="true" />

          <div className="hero-frame">
            <span className="frame-scan" aria-hidden="true" />
            <div className="frame-inner">
              <div className="frame-top project" style={{ "--d": "0.9s" } as React.CSSProperties}>
                <span className="frame-alias">
                  <span className="dot" />
                  <span>{alias}<i className="caret" aria-hidden="true" /></span>
                </span>
                <span className="eyebrow">Open protocol</span>
              </div>
              <h1>
                <span className="line project" style={{ "--d": "1.05s" } as React.CSSProperties}>One name.</span>
                <span className="line project" style={{ "--d": "1.2s" } as React.CSSProperties}><em>Every</em> path.</span>
              </h1>
              <p className="lede project" style={{ "--d": "1.38s" } as React.CSSProperties}>
                Share one human-readable Bitcoin identity. SatsPath resolves it, verifies the signature
                and hands your wallet the right rail — without ever touching your keys.
              </p>
              <div className="hero-actions project" style={{ "--d": "1.52s" } as React.CSSProperties}>
                <a className="btn btn-light" href="#router">Try the router <span className="btn-arrow" aria-hidden="true">→</span></a>
                <a className="btn btn-glass" href={docs.protocol} target="_blank" rel="noreferrer">Read the protocol <span aria-hidden="true">↗</span></a>
              </div>
            </div>
          </div>
        </div>
        <div className="hero-fade" aria-hidden="true" />

        <div className="hero-strip appear" style={{ "--d": "1.8s" } as React.CSSProperties}>
          <span><b>BIP-340</b> signed profiles</span>
          <span><b>5</b> rails · <b>4</b> transports</span>
          <span><b>0</b> spending keys held</span>
          <span className="pulse">
            <i className={network?.source === "live" ? "live" : ""} />
            {network?.height ? (
              <>Block <Ticker value={network.height.toLocaleString("en-US")} /> · <Ticker value={String(network.fees?.hour ?? "–")} /> sat/vB</>
            ) : (
              <>Bitcoin mainnet pulse</>
            )}
          </span>
        </div>
      </section>

      {/* ───────────────── MANIFESTO ───────────────── */}
      <section className="manifesto" id="friction" ref={manifestoRef}>
        <p className="label" data-reveal>[ 01 ] The friction</p>
        <p className="manifesto-text" aria-label={manifesto}>
          {manifesto.split(" ").map((word, i, all) => (
            <span
              key={i}
              aria-hidden="true"
              className={/^(who|paying\?)$/.test(word) ? "accent" : undefined}
              style={{ "--w": i / all.length } as React.CSSProperties}
            >
              {word}{" "}
            </span>
          ))}
        </p>
        <div className="manifesto-foot" data-reveal>
          <div><b>1</b><span>identity to share</span></div>
          <div><b>∞</b><span>paths to discover</span></div>
          <div><b>0</b><span>rails to memorize</span></div>
        </div>
      </section>

      {/* ───────────────── MAP (3D) ───────────────── */}
      <section className="map" id="map" ref={mapRef}>
        <div className="section-head">
          <p className="label" data-reveal>[ 02 ] The map</p>
          <h2 data-reveal>Every path converges<br />on <em>one name.</em></h2>
          <p className="muted" data-reveal>
            Senders arrive from any wallet. SatsPath gathers them into one verified identity, then fans
            out to whichever rail the receiver supports and the policy prefers — right now it is choosing{" "}
            <b className="map-now">{rails[activeRail].name}</b>.
          </p>
        </div>
        <div className="map-stage">
          <div className="map-plane">
            <PathField active={activeRail} rails={rails.length} />
            <div className="field-identity">
              <span className="eyebrow">Verified identity</span>
              <strong>{alias}<i className="caret" aria-hidden="true" /></strong>
            </div>
            <ul className="field-rails" aria-label="Payment rails">
              {rails.map((rail, index) => (
                <li key={rail.name} className={index === activeRail ? "is-active" : ""} style={{ "--i": index } as React.CSSProperties}>
                  <b>{rail.name}</b>
                  <span className={`tag tag-${rail.tone}`}>{rail.status}</span>
                </li>
              ))}
            </ul>
            <span className="map-caption map-caption-l">Any sender · any wallet</span>
            <span className="map-caption map-caption-r">Receiver’s rails</span>
          </div>
        </div>
      </section>

      {/* ───────────────── PIPELINE ───────────────── */}
      <section className="pipeline" id="how" ref={pipelineRef}>
        <div className="pipeline-head">
          <p className="label" data-reveal>[ 03 ] The resolution</p>
          <h2 data-reveal>Complex under the hood.<br /><em>One action</em> for humans.</h2>
          <p className="muted" data-reveal>
            Five deterministic stages between a name and a payment. Each one can fail closed — and
            each one is open source.
          </p>
          <a className="link-arrow" href={docs.capabilities} target="_blank" rel="noreferrer" data-reveal>
            Capability matrix <span aria-hidden="true">↗</span>
          </a>
        </div>
        <ol className="pipeline-steps">
          <span className="pipeline-rail" aria-hidden="true"><i /></span>
          {pipeline.map((step, i) => (
            <li key={step.k} data-reveal="flip">
              <span className="step-index">0{i + 1}</span>
              <div>
                <p className="step-key">{step.k}</p>
                <h3>{step.t}</h3>
                <p>{step.d}</p>
                <code>{step.m}</code>
              </div>
              <Layers items={step.layers} />
            </li>
          ))}
        </ol>
      </section>

      {/* ───────────────── ROUTER ───────────────── */}
      <section className="router" id="router">
        <div className="section-head">
          <p className="label" data-reveal>[ 04 ] Path router</p>
          <h2 data-reveal>Watch the policy <em>decide.</em></h2>
          <p className="muted" data-reveal>
            The same thresholds as <code>satspath-router</code>, running against live mempool fees.
            Change the amount and route again.
          </p>
        </div>

        <div className="console" data-reveal="rise">
          <div className="console-top">
            <span><Mark size={14} /> satspath / route-preview</span>
            <span className="console-status"><i /> Reference policy</span>
          </div>

          <div className="console-body">
            <div className="console-input">
              <label>
                <span className="label">Recipient</span>
                <input value={recipient} onChange={(event) => setRecipient(event.target.value)} aria-label="Recipient identifier" autoComplete="off" spellCheck={false} />
              </label>
              <label>
                <span className="label">Amount</span>
                <input value={amount} onChange={(event) => setAmount(event.target.value)} aria-label="Payment amount" inputMode="numeric" autoComplete="off" />
              </label>
              <div className="chips" role="group" aria-label="Amount presets">
                {presets.map((p) => (
                  <button key={p} type="button" className={amountSats === p ? "is-on" : ""} onClick={() => setAmount(`${p.toLocaleString("en-US")} sats`)}>
                    {p >= 1_000_000 ? "1M" : `${p / 1000}k`}
                  </button>
                ))}
              </div>

              <div className="policy-map" aria-hidden="true">
                <div className="policy-track">
                  <span className="zone zone-ln">Lightning</span>
                  <span className="zone zone-oc">On-chain or Ark</span>
                  <i className="policy-mark" style={{ left: "50%" }}><b>100k</b></i>
                  <i className="policy-thumb" style={{ left: `${policyPosition}%` }} />
                </div>
                <div className="policy-scale"><span>1k</span><span>10k</span><span>100k</span><span>1M</span><span>10M</span></div>
              </div>

              <button className="btn btn-accent route-btn" onClick={resolvePath} disabled={resolveState === "resolving"}>
                {resolveState === "resolving" ? "Routing…" : decision ? "Route again" : "Choose path"}
                <span className="btn-arrow" aria-hidden="true">→</span>
              </button>
            </div>

            <div className={`console-output state-${resolveState}`} aria-live="polite">
              <RouteScene state={resolveState} rail={decision?.rail ?? null} />
              {resolveState === "idle" && (
                <div className="output-idle">
                  <p>Pick an amount and let the policy choose.</p>
                  <small>Drag across the scene · try 21k, then 250k sats</small>
                </div>
              )}

              {resolveState === "resolving" && (
                <ol className="trace">
                  {trace.map((line, i) => (
                    <li key={line} className={traceStep > i ? "done" : traceStep === i ? "run" : ""}>
                      <i aria-hidden="true" />
                      <span>{line}</span>
                      <small>{traceStep > i ? "ok" : traceStep === i ? "…" : ""}</small>
                    </li>
                  ))}
                </ol>
              )}

              {resolveState === "resolved" && decision && (
                <div className="decision">
                  <div className="decision-head">
                    <span className="avatar">{recipient.trim().charAt(0).toUpperCase()}</span>
                    <p><b>{recipient.trim().toLowerCase()}</b><small>test profile · Lightning + on-chain + Ark</small></p>
                    <span className="tag tag-on">Signature valid</span>
                  </div>
                  <div className="decision-rail">
                    <span className="label">Pay using</span>
                    <strong>{decision.rail === "ON-CHAIN" ? "On-chain" : decision.rail === "ARK" ? "Ark" : "Lightning"}</strong>
                    <span className="decision-meta">
                      {decision.amountSats.toLocaleString("en-US")} sats · {decision.eta}
                      {decision.feeRateSatVb !== null && <> · <Ticker value={String(decision.feeRateSatVb)} /> sat/vB</>}
                    </span>
                  </div>
                  <ul className="considered">
                    {considered(decision).map((c) => (
                      <li key={c.rail} className={c.chosen ? "chosen" : ""}>
                        <b>{c.rail}</b><span>{c.verdict}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="decision-reason">{decision.reason}</p>
                  <div className="decision-tags">
                    <span>Reference router</span>
                    <span>{decision.feeSource === "live" ? "Live fees" : decision.feeSource === "fallback" ? "Safe fallback fees" : "No fee lookup needed"}</span>
                  </div>
                </div>
              )}

              {resolveState === "error" && (
                <div className="route-error"><span className="tag tag-err">No route</span><p>{resolveError}</p></div>
              )}
            </div>
          </div>
          <p className="console-foot">
            Interactive test profile. The route is computed from the current SatsPath reference policy and live network fees when needed.
            It does not resolve a production identity, create an invoice or move funds.
          </p>
        </div>
      </section>

      {/* ───────────────── RAILS ───────────────── */}
      <section className="rails" id="rails">
        <div className="section-head">
          <p className="label" data-reveal>[ 05 ] Rails</p>
          <h2 data-reveal>Built to grow <em>with Bitcoin.</em></h2>
          <p className="muted" data-reveal>
            Every status below comes straight from the repository’s capability matrix. Nothing is
            labeled finished before the tests say so.
          </p>
        </div>
        <div className="bento">
          {rails.map((rail, i) => (
            <article key={rail.name} className={`cell cell-${i}`} data-reveal="flip" data-tilt="5" style={{ "--i": i } as React.CSSProperties}>
              <div className="cell-top">
                <span className="step-index">0{i + 1}</span>
                <span className={`tag tag-${rail.tone}`}>{rail.status}</span>
              </div>
              <h3>{rail.name}</h3>
              <p>{rail.note}</p>
              <code>{rail.uri}</code>
            </article>
          ))}
          <article className="cell cell-transport" data-reveal="flip" data-tilt="2" style={{ "--i": 5 } as React.CSSProperties}>
            <div className="cell-top"><span className="step-index">∴</span><span className="tag">Transports</span></div>
            <h3>One profile, any route in.</h3>
            <ul>
              {transports.map((t) => <li key={t}>{t}</li>)}
            </ul>
          </article>
        </div>
      </section>

      {/* ───────────────── VERIFY ───────────────── */}
      <section className="verify" id="verify">
        <div className="verify-copy">
          <p className="label" data-reveal>[ 06 ] The proof</p>
          <h2 className="verify-title" data-reveal>Don&apos;t trust.<br /><em>Verify.</em></h2>
          <p className="muted" data-reveal>
            Simplicity without verifiability is just another black box. The protocol, its threat
            model and its current limits are open for inspection — including what isn&apos;t done yet.
          </p>
          <div className="audit" data-reveal>
            <span className="tag tag-exp">Audit status</span>
            <p>Internal test suites and adversarial simulations pass. No independent third-party audit yet — do not use with real funds.</p>
          </div>
          <div className="verify-actions" data-reveal>
            <a className="btn btn-light" href={docs.protocol} target="_blank" rel="noreferrer">Read the protocol <span aria-hidden="true">↗</span></a>
            <a className="btn btn-glass" href={docs.threatModel} target="_blank" rel="noreferrer">Inspect the threat model <span aria-hidden="true">↗</span></a>
          </div>
        </div>

        <div className="verify-side">
          <div className="terminal" data-reveal="right" data-tilt="4">
            <div className="terminal-top"><i /><i /><i /><span>~/satspath</span></div>
            <pre>
              <code>
                <span className="c"># build the reference CLI</span>{"\n"}
                <span className="p">$</span> cargo build -p satspath-cli{"\n"}
                <span className="p">$</span> satspath register alice@example.com{"\n"}
                <span className="p">$</span> satspath show alice@example.com{"\n"}
                <span className="p">$</span> satspath encode alice@example.com 21000{"\n"}
                {"\n"}
                <span className="c"># run the protocol conformance vectors</span>{"\n"}
                <span className="p">$</span> cargo test -p satspath-conformance{"\n"}
                <span className="o">SKIP never becomes PASS.</span>
              </code>
            </pre>
          </div>
          <div className="invariants">
            {[
              ["Signed profiles", "Payment methods bound to an identity key with BIP-340 Schnorr signatures."],
              ["Fail closed", "Invalid, expired or conflicting data produces no route — never a risky guess."],
              ["Keys stay home", "Profiles carry public instructions only. Seeds and spending keys never leave the wallet."],
              ["Transparent log", "Append-only RFC 6962 Merkle log detects split views and rollbacks."],
            ].map(([t, d], i) => (
              <article key={t} data-reveal="flip" style={{ "--i": i } as React.CSSProperties}>
                <h3>{t}</h3>
                <p>{d}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* ───────────────── GUIDES ───────────────── */}
      <section className="journal" id="journal">
        <div className="section-head row">
          <div>
            <p className="label" data-reveal>[ 07 ] Field guides</p>
            <h2 data-reveal>Bitcoin payment guides</h2>
          </div>
          <p className="muted" data-reveal>Learn how a readable Bitcoin identity lets wallets find, verify and choose a payment method.</p>
        </div>
        <div className="guides">
          {[
            [guidePaths.identity, "Identity", "What is a Bitcoin payment identity?", "See what a signed profile contains and how a wallet can verify a readable name."],
            [guidePaths.discovery, "Discovery", "How Bitcoin payment discovery works", "Follow the lookup from a recipient name to verified payment instructions."],
            [guidePaths.routing, "Routing", "Routing across Lightning, on-chain and Ark", "See how wallet compatibility, payment amount and fees shape the routing decision."],
          ].map(([href, kicker, title, body], i) => (
            <a key={href} href={href} className="guide" data-reveal="flip" data-tilt="7" style={{ "--i": i } as React.CSSProperties}>
              <span className="label">0{i + 1} / {kicker}</span>
              <h3>{title}</h3>
              <p>{body}</p>
              <span className="guide-go">Read guide <span aria-hidden="true">→</span></span>
            </a>
          ))}
        </div>
      </section>

      {/* ───────────────── FINAL ───────────────── */}
      <section className="final">
        <p className="label" data-reveal>[ 08 ] The next path</p>
        <h2 data-reveal>Stop sharing rails.<br /><em>Start sharing identity.</em></h2>
        <div className="final-actions" data-reveal>
          <a className="btn btn-accent" href={github} target="_blank" rel="noreferrer">Use the SDK <span className="btn-arrow" aria-hidden="true">↗</span></a>
          <a className="btn btn-glass" href={docs.implementations} target="_blank" rel="noreferrer">Explore implementations <span aria-hidden="true">→</span></a>
        </div>
        <p className="wordmark" aria-hidden="true">SatsPath</p>
        <footer className="footer">
          <span><Mark size={14} /> SatsPath — open protocol</span>
          <span>MIT or Apache-2.0</span>
          <a href={docs.quickstart} target="_blank" rel="noreferrer">SDK quickstart ↗</a>
          <a href={github} target="_blank" rel="noreferrer">GitHub ↗</a>
        </footer>
      </section>
    </main>
  );
}
