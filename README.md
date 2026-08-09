# SatsPath Website

The public landing page for [SatsPath](https://github.com/Truja503/satspath): a transport-neutral Bitcoin payment discovery and routing protocol.

**Live site:** https://satspath.rodrigodiazgt7.chatgpt.site

## What this website explains

SatsPath lets people share one human-readable Bitcoin identity while wallets discover a compatible payment path across Lightning, on-chain Bitcoin, Ark, and future rails.

The landing page includes:

- a cinematic laser-network hero;
- a simple explanation of the identity and routing model;
- current, preview, and roadmap rail labels;
- an interactive safe-preview route decision;
- protocol, resolver, threat-model, and implementation links.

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
- `public/satspath-hero.png` — production hero artwork

## Relationship to the protocol

This repository contains the website only. Protocol types, cryptography, resolvers, the Rust router, daemon, CLI, and SDK live in [Truja503/satspath](https://github.com/Truja503/satspath).

> Hackathon software. Do not use the prototype with real funds.
