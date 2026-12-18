# SatsPath Website

The public landing page for [SatsPath](https://github.com/satspath/satspath): a transport-neutral Bitcoin payment discovery and routing protocol.

**Canonical site:** https://satspath.com

## What this website explains

SatsPath lets people share one human-readable Bitcoin identity while wallets discover a compatible payment path across Lightning, on-chain Bitcoin, Ark, and future rails.

The landing page includes:

- the hooded-figure artwork as the hero, recoloured to the brand orange, with the headline projected into its laser frame through a 3D entrance and a live mainnet pulse (block height and fee rate);
- a 3D "map" that tilts upright on scroll: payment paths converge into one identity and fan out to the rail the policy picks;
- exploded 3D layers that show the concrete artefact of each pipeline stage;
- a scroll-lit manifesto and the five-stage resolve → verify → discover → route → hand-off pipeline;
- an interactive safe-preview route console with a Three.js route explorer (loaded on demand) that lights the chosen rail, and shows which rails were considered and why;
- rail statuses taken from the protocol repository's capability matrix;
- protocol, threat-model, conformance and implementation links.

## Interactive route preview

The demo mirrors the current reference routing policy in `crates/satspath-router/src/router.rs`:

1. Lightning is preferred below 100,000 sats when available.
2. Larger payments evaluate the normal on-chain fee rate with a 10% safety margin.
3. On-chain is selected at 10 sat/vB or less.
4. Ark is used as the fallback when on-chain fees exceed that limit.
5. Conservative fallback fees are used if every fee oracle is unavailable.

The preview uses a clearly labeled test profile. It does not resolve a production identity, create an invoice, display a payment QR, sign transactions, broadcast payments, or custody funds.

## Run locally

Requirements:

- Node.js 22.13 or newer
- npm

```bash
npm install
npm run dev
```

Then open the local URL shown by Vite.

Useful checks:

```bash
npm run lint
npm run build
```

## Important files

- `app/page.tsx` — landing-page content and interactions
- `app/globals.css` — visual system, animation, and responsive layout
- `app/api/route-decision/route.ts` — safe-preview route policy and fee lookup
- `app/components/PathField.tsx` — the animated path map canvas
- `app/components/RouteScene.tsx` — the 3D route explorer in the router demo
- `app/api/network/route.ts` — read-only block height and fee pulse (mempool.space, cached 30 s)

## Relationship to the protocol

This repository contains the website only. Protocol types, cryptography, resolvers, the Rust router, daemon, CLI, and SDK live in [satspath/satspath](https://github.com/satspath/satspath).

> Hackathon software. Do not use the prototype with real funds.
