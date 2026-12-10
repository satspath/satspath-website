import type { Metadata } from "next";
import { buildPageMetadata, SITE_DESCRIPTION, SITE_NAME, SITE_URL, SOURCE_URL } from "../lib/site";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  ...buildPageMetadata("SatsPath | Bitcoin Payment Discovery and Routing", SITE_DESCRIPTION, "/"),
  other: {
    "codex-preview": "development",
  },
};

const structuredData = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: SITE_NAME,
  url: SITE_URL,
  description: SITE_DESCRIPTION,
  inLanguage: "en",
  about: { "@type": "Thing", name: "SatsPath Bitcoin payment discovery protocol", url: SOURCE_URL },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
      </head>
      <body>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, "\\u003c") }}
        />
        {children}
      </body>
    </html>
  );
}
