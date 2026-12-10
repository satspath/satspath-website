import { guidePaths } from "../../lib/guide-paths";
import { SOURCE_URL } from "../../lib/site";

export const guides = [
  {
    path: guidePaths.identity,
    title: "What is a Bitcoin payment identity?",
    description: "Learn how a readable name can point to a signed Bitcoin payment profile, what the signature proves, and why domain verification matters.",
    sections: [
      {
        title: "A readable name with several ways to pay",
        body: "A SatsPath identity looks like alice@example.com. A compatible client can look up that name and retrieve a profile with public receive instructions. Alice can share the same name with two people whose wallets support different payment methods. Each wallet can use the instructions it understands.",
      },
      {
        title: "What a signed payment profile contains",
        body: "A profile contains the recipient alias, an identity public key, payment methods and validity timestamps. A secp256k1 Schnorr signature binds those fields to the identity key. If a resolver changes a receive pointer or an expiry time, the signature check fails. The public profile contains instructions for receiving payments. Wallet spending keys stay with the wallet.",
      },
      {
        title: "A valid signature and a verified name answer different questions",
        body: "The signature proves that the profile was signed by the holder of its identity key. To establish that alice@example.com is authorized by example.com, the client also needs evidence that ties the name to that key, such as publication through a trusted HTTPS or DNSSEC-backed resolver. If the name binding matters to your application, check that evidence before accepting a payment destination.",
      },
    ],
    source: { label: "Read the SatsPath protocol specification", url: `${SOURCE_URL}/blob/main/docs/protocol.md` },
  },
  {
    path: guidePaths.discovery,
    title: "How Bitcoin payment discovery works",
    description: "See how a SatsPath resolver finds a signed payment profile and how clients verify receive instructions delivered over different transports.",
    sections: [
      {
        title: "From a name to a payment profile",
        body: "When a user enters alice@example.com, the resolver looks up the identifier and returns the associated signed profile. The client checks that the profile matches the identifier, verifies the signature and rejects expired data before considering the listed methods. A lookup failure or an invalid profile gives the client no usable route.",
      },
      {
        title: "Different transports can deliver the same profile",
        body: "A client can read a profile from a local file during development or discover it through a network resolver. HTTPS, DNS and optional peer-to-peer integrations have different publication and trust models. The payment profile and its signature can be verified independently of how the client received it. Support for each transport depends on the implementation.",
      },
      {
        title: "Discovery ends where the wallet takes over",
        body: "Once verification is complete, a client can ask for a route that matches an amount and its supported payment methods. The resulting instructions can guide a handoff to a compatible wallet. The wallet still checks the payment details and handles approval and execution.",
      },
    ],
    source: { label: "Read the SatsPath resolver documentation", url: `${SOURCE_URL}/blob/main/docs/resolvers.md` },
  },
  {
    path: guidePaths.routing,
    title: "Bitcoin payment routing across Lightning, on-chain and Ark",
    description: "Understand how SatsPath compares payment methods using a verified profile, wallet compatibility, amount and fee policy.",
    sections: [
      {
        title: "Start with the recipient and the wallet",
        body: "A recipient can advertise several receive methods in a signed profile. The sender can use only the methods that both sides support and that the current integration can hand off safely. If a wallet supports on-chain payments only, a Lightning pointer in the profile does not make Lightning available to that wallet.",
      },
      {
        title: "How the route demo makes a decision",
        body: "The homepage demo uses a test profile. For payments below 100,000 sats, it selects Lightning. For larger amounts, it checks the estimated on-chain fee rate, including a safety margin. When that rate is 10 sat/vB or less, it selects on-chain Bitcoin. Above that limit, it shows Ark as the fallback. These thresholds describe the demo policy and can differ across applications.",
      },
      {
        title: "A route is a preview of the payment path",
        body: "A routing decision describes the available path under the current policy. It does not reserve a fee rate or complete a transfer. The demo illustrates Ark as a preview, and actual handoff support depends on the wallet and integration. Review the final amount, destination and fee in the wallet before approving a payment.",
      },
    ],
    source: { label: "Check support in the implementation guide", url: `${SOURCE_URL}/blob/main/docs/implementations.md` },
  },
];
