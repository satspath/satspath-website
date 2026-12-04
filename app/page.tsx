"use client";

import { useEffect, useRef, useState } from "react";

import { SOURCE_URL as github } from "../lib/site";
const docs = {
  protocol: `${github}/blob/main/docs/protocol.md`,
  resolvers: `${github}/blob/main/docs/resolvers.md`,
  threatModel: `${github}/blob/main/docs/threat_model.md`,
  implementations: `${github}/blob/main/docs/implementations.md`,
};

const rails = [
  { name: "LIGHTNING", status: "live" },
  { name: "ON-CHAIN", status: "live" },
  { name: "ARK", status: "preview" },
  { name: "BOLT 12", status: "roadmap" },
  { name: "CASHU", status: "roadmap" },
  { name: "LIQUID", status: "roadmap" },
];

type RouteDecision = {
  rail: "LIGHTNING" | "ON-CHAIN" | "ARK";
  reason: string;
  eta: string;
  amountSats: number;
  feeRateSatVb: number | null;
  feeSource: "live" | "fallback" | "not-needed";
};

function NetworkCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext("2d");
    if (!context) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    let animation = 0;
    let width = 0;
    let height = 0;
    const nodes = Array.from({ length: 34 }, (_, index) => ({
      x: ((index * 83) % 997) / 997,
      y: ((index * 157 + 61) % 991) / 991,
      r: index % 7 === 0 ? 2.2 : 1.1,
      pulse: (index % 11) / 11,
    }));

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const scale = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.floor(width * scale);
      canvas.height = Math.floor(height * scale);
      context.setTransform(scale, 0, 0, scale, 0, 0);
    };

    const draw = () => {
      context.clearRect(0, 0, width, height);
      const time = reduced ? 0 : frame / 90;
      for (let i = 0; i < nodes.length; i += 1) {
        const a = nodes[i];
        const ax = a.x * width;
        const ay = a.y * height + Math.sin(time + a.pulse * 8) * 5;
        for (let j = i + 1; j < nodes.length; j += 1) {
          const b = nodes[j];
          const bx = b.x * width;
          const by = b.y * height + Math.sin(time + b.pulse * 8) * 5;
          const distance = Math.hypot(ax - bx, ay - by);
          if (distance < Math.min(width, height) * 0.23) {
            context.beginPath();
            context.moveTo(ax, ay);
            context.lineTo(bx, by);
            context.strokeStyle = `rgba(255, 39, 64, ${0.12 * (1 - distance / 260)})`;
            context.lineWidth = 0.7;
            context.stroke();
          }
        }
        context.beginPath();
        context.arc(ax, ay, a.r, 0, Math.PI * 2);
        context.fillStyle = a.r > 2 ? "rgba(255,54,75,.78)" : "rgba(244,239,231,.28)";
        context.fill();
      }
      frame += 1;
      animation = requestAnimationFrame(draw);
    };

    resize();
    window.addEventListener("resize", resize);
    draw();
    return () => {
      window.removeEventListener("resize", resize);
      cancelAnimationFrame(animation);
    };
  }, []);

  return <canvas ref={canvasRef} className="network-canvas" aria-hidden="true" />;
}

function Intro({ onSkip }: { onSkip: () => void }) {
  return (
    <div className="intro" aria-label="SatsPath introduction">
      <div className="intro-noise" />
      <div className="intro-mark" aria-hidden="true">
        <span className="intro-eye intro-eye-left" />
        <span className="intro-eye intro-eye-right" />
        <span className="intro-beam intro-beam-left" />
        <span className="intro-beam intro-beam-right" />
      </div>
      <p className="intro-word">SATSPATH</p>
      <p className="intro-sub">ONE IDENTITY. EVERY PATH.</p>
      <button className="skip-intro" onClick={onSkip}>
        Skip intro <span aria-hidden="true">↗</span>
      </button>
    </div>
  );
}

export default function Home() {
  const [showIntro, setShowIntro] = useState(true);
  const [resolveState, setResolveState] = useState<"idle" | "resolving" | "resolved" | "error">("idle");
  const [recipient, setRecipient] = useState("rodrigo@satspath.dev");
  const [amount, setAmount] = useState("21,000 sats");
  const [decision, setDecision] = useState<RouteDecision | null>(null);
  const [resolveError, setResolveError] = useState("");
  const [scrollProgress, setScrollProgress] = useState(0);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      const reducedTimer = window.setTimeout(() => setShowIntro(false), 0);
      return () => window.clearTimeout(reducedTimer);
    }
    const timer = window.setTimeout(() => setShowIntro(false), 3200);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    const update = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      setScrollProgress(max > 0 ? window.scrollY / max : 0);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);

  const resolvePath = async () => {
    if (resolveState === "resolving") return;

    const amountSats = Number(amount.replace(/[^0-9]/g, ""));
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

    try {
      const [response] = await Promise.all([
        fetch("/api/route-decision", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ recipient: recipient.trim(), amountSats }),
        }),
        new Promise((resolve) => window.setTimeout(resolve, 900)),
      ]);
      const payload = await response.json() as RouteDecision & { error?: string };
      if (!response.ok) throw new Error(payload.error || "The route could not be selected.");
      setDecision(payload);
      setResolveState("resolved");
    } catch (error) {
      setResolveError(error instanceof Error ? error.message : "The route could not be selected.");
      setResolveState("error");
    }
  };

  return (
    <main>
      {showIntro && <Intro onSkip={() => setShowIntro(false)} />}

      <nav className="signal-menu" aria-label="Primary navigation">
        <a className="mini-brand" href="#top" aria-label="SatsPath home">
          <span className="brand-signal" /> SP
        </a>
        <div className="signal-links">
          <a href="#how">How it works</a>
          <a href="#verify">Verify</a>
          <a href="#journal">Blog</a>
          <a className="signal-cta" href={github} target="_blank" rel="noreferrer">
            Use SDK <span aria-hidden="true">↗</span>
          </a>
        </div>
      </nav>

      <aside className="scroll-meter" aria-hidden="true">
        <div className="meter-track">
          <i style={{ height: `${Math.max(4, scrollProgress * 100)}%` }} />
        </div>
      </aside>

      <section className="hero" id="top">
        <div className="hero-image" aria-hidden="true" />
        <NetworkCanvas />
        <div className="hero-vignette" aria-hidden="true" />

        <div className="laser-cta">
          <div className="laser-corner laser-tl" />
          <div className="laser-corner laser-br" />
          <span className="cta-kicker">SATSPATH / BITCOIN PAYMENT DISCOVERY</span>
          <h1>
            ONE IDENTITY.<br />
            <em>EVERY PATH.</em>
          </h1>
          <p className="cta-lead">
            Share one human-readable Bitcoin identity. Let wallets discover a verified,
            compatible way to pay across the Bitcoin rails of today and tomorrow.
          </p>
          <div className="cta-alias">
            <span>YOUR BITCOIN IDENTITY</span>
            <strong>you@yourdomain.com</strong>
          </div>
          <p className="cta-explainer">
            Not a wallet. Not another rail. A signed map to Lightning, on-chain,
            Ark and the payment paths still to come—without touching your funds.
          </p>
          <div className="cta-actions">
            <a href="#how">See how it works <span aria-hidden="true">↓</span></a>
            <a href={github} target="_blank" rel="noreferrer">Use SDK <span aria-hidden="true">↗</span></a>
          </div>
        </div>

        <div className="hero-proof">
          <span className="proof-dot" />
          <p><strong>Open prototype</strong><br />Do not use with real funds</p>
        </div>

        <a className="scroll-call" href="#friction">
          <span>SCROLL TO RESOLVE</span>
          <i aria-hidden="true" />
        </a>
      </section>

      <section className="friction section-pad" id="friction">
        <div className="laser-thread thread-a" aria-hidden="true" />
        <p className="section-label">THE FRICTION</p>
        <h2>
          Bitcoin keeps evolving.<br />
          <span>People shouldn&apos;t have to memorize it.</span>
        </h2>
        <div className="friction-grid">
          <p className="lead-copy">
            More rails can mean better speed, privacy and cost. But to most people,
            more rails simply means more decisions—and more ways to get lost.
          </p>
          <div className="friction-stats">
            <div><b>ONE</b><span>identity to share</span></div>
            <div><b>∞</b><span>payment paths to discover</span></div>
          </div>
        </div>

        <div className="rail-field" aria-label="Current and future payment rails">
          <div className="identity-core">
            <span>VERIFIED IDENTITY</span>
            <strong>alice@domain.com</strong>
            <i>signed profile</i>
          </div>
          {rails.map((rail, index) => (
            <div className={`rail rail-${index + 1}`} key={rail.name}>
              <strong>{rail.name}</strong>
              <i>{rail.status}</i>
            </div>
          ))}
        </div>
        <p className="rail-caption">
          Live, preview and roadmap rails are clearly labeled. SatsPath is designed to
          grow with Bitcoin—not pretend every integration is finished today.
        </p>
      </section>

      <section className="how section-pad" id="how">
        <NetworkCanvas />
        <div className="how-heading">
          <p className="section-label">THE RESOLUTION</p>
          <h2>Complex under the hood.<br /><span>One simple action for humans.</span></h2>
        </div>

        <div className="flow-line" role="list" aria-label="How SatsPath works">
          <article role="listitem">
            <span>01</span>
            <h3>Share an identity</h3>
            <p>A readable name replaces the ritual of asking which address or rail to use.</p>
          </article>
          <article role="listitem">
            <span>02</span>
            <h3>Verify the profile</h3>
            <p>SatsPath resolves public payment methods and checks the owner&apos;s signature.</p>
          </article>
          <article role="listitem">
            <span>03</span>
            <h3>Choose a path</h3>
            <p>A compatible route is selected from the receiver&apos;s available methods.</p>
          </article>
          <article role="listitem">
            <span>04</span>
            <h3>Your wallet pays</h3>
            <p>SatsPath hands off the result. It never needs your wallet seed or spending keys.</p>
          </article>
        </div>

        <div className="resolver-demo">
          <div className="demo-topline">
            <span>PATH ROUTER / SAFE PREVIEW</span>
            <i><b /> REFERENCE POLICY</i>
          </div>
          <div className="demo-inputs">
            <label>
              <span>RECIPIENT</span>
              <input value={recipient} onChange={(event) => setRecipient(event.target.value)} aria-label="Recipient identifier" autoComplete="off" />
            </label>
            <label>
              <span>AMOUNT</span>
              <input value={amount} onChange={(event) => setAmount(event.target.value)} aria-label="Payment amount" inputMode="numeric" autoComplete="off" />
            </label>
            <button onClick={resolvePath} disabled={resolveState === "resolving"}>
              {resolveState === "resolving" ? "Routing…" : decision ? "Route again" : "Choose path"}
              <span aria-hidden="true">→</span>
            </button>
          </div>

          <div className={`route-result state-${resolveState}${decision ? ` rail-${decision.rail.toLowerCase().replace("-", "")}` : ""}`} aria-live="polite">
            {resolveState === "idle" && (
              <div className="idle-message">
                <span aria-hidden="true" />
                <p>Change the amount and let the current SatsPath policy choose the path.</p>
                <small>Try 21,000 or 250,000 sats</small>
              </div>
            )}
            {resolveState === "resolving" && (
              <div className="scanning">
                <span>Loading the test receive profile</span><span>Reading live fee conditions when required</span><span>Applying the SatsPath route policy</span>
              </div>
            )}
            {resolveState === "resolved" && decision && (
              <div className="decision-shell">
                <div className="decision-path">
                  <div className="resolved-person">
                    <span className="avatar">{recipient.trim().charAt(0).toUpperCase()}</span>
                    <p><b>{recipient.trim().toLowerCase()}</b><small>test profile · LN + on-chain + Ark</small></p>
                  </div>
                  <div className="route-laser"><i /><span>policy match</span><i /></div>
                  <div className="resolved-rail">
                    <small>PAY USING</small>
                    <b>{decision.rail}</b>
                    <span>{decision.amountSats.toLocaleString("en-US")} sats · {decision.eta}</span>
                  </div>
                </div>
                <div className="decision-detail">
                  <p>{decision.reason}</p>
                  <div>
                    <span>REFERENCE ROUTER</span>
                    {decision.feeRateSatVb !== null && <span>{decision.feeRateSatVb} SAT/VB</span>}
                    <span>{decision.feeSource === "live" ? "LIVE FEES" : decision.feeSource === "fallback" ? "SAFE FALLBACK" : "NO FEE LOOKUP NEEDED"}</span>
                  </div>
                </div>
              </div>
            )}
            {resolveState === "error" && (
              <div className="route-error"><b>NO ROUTE</b><p>{resolveError}</p></div>
            )}
          </div>
          <p className="demo-disclaimer">Interactive test profile. The route is computed from the current SatsPath reference policy and live network fees when needed. It does not resolve a production identity, create an invoice or move funds.</p>
        </div>
      </section>

      <section className="verify section-pad" id="verify">
        <div className="verify-glow" aria-hidden="true" />
        <div className="verify-title">
          <p className="section-label">THE PROOF</p>
          <h2>DON&apos;T TRUST.<br /><span>VERIFY.</span></h2>
        </div>
        <p className="verify-intro">
          Simplicity without verifiability is just another black box. SatsPath keeps its
          protocol, assumptions and current limits open for inspection.
        </p>

        <div className="security-grid">
          <article><span>⌁</span><h3>Signed profiles</h3><p>Payment methods are bound to an identity key with secp256k1 signatures.</p></article>
          <article><span>⊘</span><h3>Fail closed</h3><p>An invalid or expired signature produces no route—not a risky best guess.</p></article>
          <article><span>◌</span><h3>Public data only</h3><p>Profiles expose payment instructions, not wallet seeds or spending keys.</p></article>
          <article><span>↗</span><h3>Wallet handoff</h3><p>SatsPath resolves and routes. Your wallet remains responsible for payment.</p></article>
        </div>
        <div className="verify-actions">
          <a href={docs.protocol} target="_blank" rel="noreferrer">Read the protocol <span>↗</span></a>
          <a href={docs.threatModel} target="_blank" rel="noreferrer">Inspect the threat model <span>↗</span></a>
        </div>
      </section>

      <section className="journal section-pad" id="journal">
        <div className="journal-head">
          <div>
            <p className="section-label">FIELD NOTES / BLOG</p>
            <h2>The cryptographic truth,<br /><span>in public.</span></h2>
          </div>
          <p>Updates, protocol decisions and explanations for the people who want to look beneath the interface.</p>
        </div>
        <div className="article-grid">
          <a href={docs.protocol} target="_blank" rel="noreferrer">
            <span className="article-meta">PROTOCOL</span>
            <h3>Why signed payment profiles matter</h3>
            <p>The trust boundary behind a human-readable Bitcoin identity.</p>
            <i>Read note ↗</i>
          </a>
          <a href={docs.resolvers} target="_blank" rel="noreferrer">
            <span className="article-meta">RESOLUTION</span>
            <h3>Discovery without one central registry</h3>
            <p>How multiple transports can carry the same verifiable profile.</p>
            <i>Read note ↗</i>
          </a>
          <a href={docs.threatModel} target="_blank" rel="noreferrer">
            <span className="article-meta">SECURITY</span>
            <h3>What SatsPath can—and cannot—protect</h3>
            <p>A threat model is more useful than a promise. Read the current limits.</p>
            <i>Read note ↗</i>
          </a>
        </div>
      </section>

      <section className="final-call">
        <NetworkCanvas />
        <div className="final-orbit orbit-one" aria-hidden="true" />
        <div className="final-orbit orbit-two" aria-hidden="true" />
        <p className="section-label">THE NEXT PATH</p>
        <h2>STOP SHARING RAILS.<br /><span>START SHARING IDENTITY.</span></h2>
        <p>One readable name. Verifiable payment options. Wallet sovereignty intact.</p>
        <div className="final-actions">
          <a className="primary-button" href={github} target="_blank" rel="noreferrer">Use the SDK <span>↗</span></a>
          <a className="text-button" href={docs.implementations} target="_blank" rel="noreferrer">Explore implementations <span>→</span></a>
        </div>
        <div className="closing-line">
          <span>SATSPATH / OPEN PROTOCOL</span>
          <span>MIT OR APACHE-2.0</span>
          <a href={github} target="_blank" rel="noreferrer">GITHUB ↗</a>
        </div>
      </section>
    </main>
  );
}
